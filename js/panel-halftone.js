// Halftone multiply stack: grayscale photo + transparent ink dots on yellow.

const VERT = `#version 300 es
out vec2 vUv;
void main() {
  vec2 c = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vUv = c * 0.5 + 0.5;
  gl_Position = vec4(c, 0.0, 1.0);
}
`;

const FRAG = `#version 300 es
precision highp float;

uniform sampler2D uTex;
uniform float uPitch;

in vec2 vUv;
out vec4 fragColor;

const vec3 INK = vec3(0.28, 0.26, 0.22);

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

float halftone(vec2 frag, float pitch, float angle, float tone) {
  float c = cos(angle);
  float s = sin(angle);
  vec2 g = mat2(c, -s, s, c) * frag / pitch;
  vec2 cell = fract(g) - 0.5;
  float dist = length(cell);
  float radius = (1.0 - tone) * 0.48;
  float edge = 0.035;
  return 1.0 - smoothstep(radius - edge, radius + edge, dist);
}

void main() {
  vec3 src = texture(uTex, vec2(vUv.x, 1.0 - vUv.y)).rgb;
  float L = luma(src);

  L = clamp(L * 1.18 + 0.14, 0.0, 1.0);
  float levels = 5.0;
  L = floor(L * levels + 0.5) / levels;
  L = clamp(L, 0.0, 1.0);

  vec2 frag = gl_FragCoord.xy;
  float coarse = halftone(frag, uPitch, 0.65, L);
  float fine = halftone(frag, uPitch * 0.58, -0.4, L);
  float ink = max(coarse, fine * 0.58 * step(0.18, 1.0 - L)) * 0.62;

  if (ink < 0.02) discard;

  float a = ink * 0.72;
  fragColor = vec4(INK * a, a);
}
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(log || "shader failed");
  }
  return shader;
}

function createProgram(gl) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG);
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(log || "program failed");
  }
  return program;
}

const timelineRenderers = new WeakMap();

function syncTimelineHalftoneSize(wrap, img) {
  const slide = wrap.closest(".panel-timeline__slide");
  if (!slide || !img.naturalWidth) return false;

  const maxH = Number.parseFloat(getComputedStyle(wrap).maxHeight);
  if (!Number.isFinite(maxH) || maxH <= 0) return false;

  const maxW = slide.clientWidth;
  if (!maxW) return false;

  const ar = img.naturalWidth / img.naturalHeight;
  let h = maxH;
  let w = h * ar;
  if (w > maxW) {
    w = maxW;
    h = w / ar;
  }

  wrap.style.aspectRatio = "";
  wrap.style.width = `${Math.round(w)}px`;
  wrap.style.height = `${Math.round(h)}px`;
  return true;
}

export function mountHalftoneImage(img) {
  if (img.dataset.halftoneReady === "1" || img.closest(".panel-halftone")) return () => {};

  const wrap = document.createElement("div");
  wrap.className = "panel-halftone";
  img.parentNode.insertBefore(wrap, img);
  wrap.appendChild(img);
  img.classList.add("panel-halftone__img");

  const canvas = document.createElement("canvas");
  canvas.className = "panel-halftone__canvas";
  canvas.setAttribute("aria-hidden", "true");
  wrap.insertBefore(canvas, img);

  let gl;
  let program;
  let texture;
  let uPitch;
  let ready = false;
  let released = false;
  const pitchPx = 2.25;
  let releaseRender = () => {};

  function render() {
    if (!ready || !gl || !texture || !img.naturalWidth) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = wrap.clientWidth;
    const cssH = wrap.clientHeight || cssW * (img.naturalHeight / img.naturalWidth);
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1f(uPitch, pitchPx * dpr);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function uploadTexture() {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  }

  async function boot() {
    if (ready) {
      render();
      return;
    }
    if (!wrap.isConnected || !wrap.clientWidth) return;

    try {
      if (img.decode) await img.decode();
    } catch {
      /* image may still paint */
    }
    if (released || ready || !img.naturalWidth) return;

    gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
    });
    if (!gl) return;

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    program = createProgram(gl);
    texture = gl.createTexture();
    uPitch = gl.getUniformLocation(program, "uPitch");
    const uTex = gl.getUniformLocation(program, "uTex");
    gl.useProgram(program);
    gl.uniform1i(uTex, 0);

    if (!syncTimelineHalftoneSize(wrap, img)) {
      wrap.style.aspectRatio = `${img.naturalWidth} / ${img.naturalHeight}`;
    }
    uploadTexture();
    ready = true;
    render();

    img.dataset.halftoneReady = "1";
    wrap.classList.add("is-halftone-ready");

    if (wrap.closest(".panel-timeline__slide")) timelineRenderers.set(wrap, render);

    const ro = new ResizeObserver(() => {
      syncTimelineHalftoneSize(wrap, img);
      render();
    });
    ro.observe(wrap);
    const slide = wrap.closest(".panel-timeline__slide");
    if (slide) ro.observe(slide);
    releaseRender = () => ro.disconnect();
  }

  const whenVisible = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) boot();
    },
    { root: null, threshold: 0 }
  );
  whenVisible.observe(wrap);

  const roSize = new ResizeObserver(() => boot());
  roSize.observe(wrap);
  img.addEventListener("load", () => boot(), { once: true });
  boot();

  return () => {
    released = true;
    timelineRenderers.delete(wrap);
    whenVisible.disconnect();
    roSize.disconnect();
    releaseRender();
    if (gl && texture) gl.deleteTexture(texture);
    if (gl && program) gl.deleteProgram(program);
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    img.classList.remove("panel-halftone__img");
    img.removeAttribute("data-halftone-ready");
    wrap.replaceWith(img);
  };
}

export function remeasureTimelineHalftones(root) {
  root.querySelectorAll(".panel-timeline__slide .panel-halftone").forEach((wrap) => {
    const img = wrap.querySelector(".panel-halftone__img");
    const render = timelineRenderers.get(wrap);
    if (!img?.naturalWidth || !render) return;
    syncTimelineHalftoneSize(wrap, img);
    render();
  });
}

export function initPanelHalftone(root) {
  const releases = [...root.querySelectorAll("[data-halftone]")].map(mountHalftoneImage);
  return () => {
    for (const release of releases) release();
  };
}