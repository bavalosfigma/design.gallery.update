const SHAPES = [
  {
    id: "cube",
    label: "Cube",
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 4],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ],
    verts: [
      [-1, -1, -1],
      [1, -1, -1],
      [1, 1, -1],
      [-1, 1, -1],
      [-1, -1, 1],
      [1, -1, 1],
      [1, 1, 1],
      [-1, 1, 1],
    ],
  },
  {
    id: "pyramid",
    label: "Pyramid",
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [0, 4],
      [1, 4],
      [2, 4],
      [3, 4],
    ],
    verts: [
      [-1, -0.85, -1],
      [1, -0.85, -1],
      [1, -0.85, 1],
      [-1, -0.85, 1],
      [0, 1, 0],
    ],
  },
];

const MAX_EDGES = Math.max(...SHAPES.map((s) => s.edges.length));

const TILT_X = 0.42;
const SPIN_MS = 0.00055;
const DRAG_ROT_Y = 0.014;
const DRAG_TILT = 0.006;
const TILT_MIN = -0.15;
const TILT_MAX = 1.05;
const CLICK_MOVE_PX = 6;

const sceneStates = new WeakMap();
let activeScenes = new Set();
let rafId = null;
let lastTick = 0;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function rotateY([x, y, z], angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [x * c + z * s, y, -x * s + z * c];
}

function rotateX([x, y, z], angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [x, y * c - z * s, y * s + z * c];
}

function project([x, y, z], ox, oy, scale) {
  return {
    x: ox + (x - z) * scale * 0.92,
    y: oy + (x + z) * scale * 0.46 - y * scale * 0.92,
  };
}

function transformVerts(verts, rotY, tiltX) {
  return verts.map((v) => rotateX(rotateY(v, rotY), tiltX));
}

function projectVerts(rot3d, ox = 50, oy = 50, scale = 24) {
  return rot3d.map((p) => project(p, ox, oy, scale));
}

function getShape(state) {
  return SHAPES[state.shapeIndex] ?? SHAPES[0];
}

function wireframesSvg() {
  const lines = Array.from({ length: MAX_EDGES }, () => "<line/>").join("");
  return `<svg class="panel-wireframes__scene" viewBox="0 0 100 100" role="img" aria-label="Wireframe shape. Click to change shape. Drag to spin.">
    <g class="panel-wireframes__shape">${lines}</g>
  </svg>`;
}

function updateScene(svg, state) {
  const shape = getShape(state);
  const rot3d = transformVerts(shape.verts, state.rotY, state.tiltX);
  const points = projectVerts(rot3d);
  const lines = svg.querySelectorAll(".panel-wireframes__shape line");

  lines.forEach((line, i) => {
    const edge = shape.edges[i];
    if (!edge) {
      line.setAttribute("visibility", "hidden");
      return;
    }
    line.setAttribute("visibility", "visible");
    const [a, b] = edge;
    line.setAttribute("x1", points[a].x.toFixed(2));
    line.setAttribute("y1", points[a].y.toFixed(2));
    line.setAttribute("x2", points[b].x.toFixed(2));
    line.setAttribute("y2", points[b].y.toFixed(2));
  });

  const aria = `Wireframe ${shape.label.toLowerCase()}. Click to change shape. Drag to spin.`;
  svg.setAttribute("aria-label", aria);
}

function setShapeTitle(widget, state) {
  const title = widget?.querySelector(".panel-wireframes__title");
  if (title) title.textContent = getShape(state).label;
}

function cycleShape(svg, widget) {
  const state = sceneStates.get(svg);
  if (!state) return;
  state.shapeIndex = (state.shapeIndex + 1) % SHAPES.length;
  setShapeTitle(widget, state);
  updateScene(svg, state);
}

function getSceneState(svg) {
  let state = sceneStates.get(svg);
  if (!state) {
    state = {
      shapeIndex: 0,
      rotY: 0,
      tiltX: TILT_X,
      dragging: false,
      pointerId: null,
      lastX: 0,
      lastY: 0,
      downX: 0,
      downY: 0,
      moved: false,
    };
    sceneStates.set(svg, state);
  }
  return state;
}

function bindShapeControls(svg) {
  const host = svg.closest(".panel-wireframes") ?? svg;
  const widget = svg.closest(".panel-widget--wireframes");

  const onPointerDown = (event) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    const state = getSceneState(svg);
    state.dragging = false;
    state.moved = false;
    state.pointerId = event.pointerId;
    state.downX = event.clientX;
    state.downY = event.clientY;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    svg.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event) => {
    const state = sceneStates.get(svg);
    if (!state || event.pointerId !== state.pointerId) return;

    const dxTotal = event.clientX - state.downX;
    const dyTotal = event.clientY - state.downY;
    if (
      !state.moved &&
      Math.hypot(dxTotal, dyTotal) > CLICK_MOVE_PX
    ) {
      state.moved = true;
      state.dragging = true;
      host.classList.add("is-dragging");
    }

    if (!state.dragging) return;

    const dx = event.clientX - state.lastX;
    const dy = event.clientY - state.lastY;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    state.rotY += dx * DRAG_ROT_Y;
    state.tiltX = clamp(state.tiltX + dy * DRAG_TILT, TILT_MIN, TILT_MAX);
    updateScene(svg, state);
    event.preventDefault();
  };

  const endPointer = (event) => {
    const state = sceneStates.get(svg);
    if (!state || event.pointerId !== state.pointerId) return;

    if (!state.moved) {
      cycleShape(svg, widget);
    }

    state.dragging = false;
    state.pointerId = null;
    host.classList.remove("is-dragging");
    try {
      svg.releasePointerCapture(event.pointerId);
    } catch {
      /* already released */
    }
  };

  svg.addEventListener("pointerdown", onPointerDown);
  svg.addEventListener("pointermove", onPointerMove);
  svg.addEventListener("pointerup", endPointer);
  svg.addEventListener("pointercancel", endPointer);
}

function tick(now) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const dt = lastTick ? Math.min(now - lastTick, 48) : 0;
  lastTick = now;

  activeScenes.forEach((svg) => {
    const state = sceneStates.get(svg);
    if (!state) return;
    if (!state.dragging && !reduced) {
      state.rotY += dt * SPIN_MS;
    }
    updateScene(svg, state);
  });

  if (activeScenes.size > 0) {
    rafId = requestAnimationFrame(tick);
  }
}

function titleMarkup(label, fallback) {
  const text = label ?? fallback;
  return `<span class="panel-section-title panel-wireframes__title">${text}</span>`;
}

export function wireframesWidgetHtml(color, label) {
  return `<div class="panel-widget panel-widget--${color} panel-widget--wireframes">
    ${titleMarkup(label, "Cube")}
    <div class="panel-wireframes">${wireframesSvg()}</div>
  </div>`;
}

export function initPanelWireframes(root) {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = null;
  lastTick = 0;
  activeScenes = new Set();

  root.querySelectorAll(".panel-wireframes__scene").forEach((svg) => {
    const state = getSceneState(svg);
    const widget = svg.closest(".panel-widget--wireframes");
    setShapeTitle(widget, state);
    activeScenes.add(svg);
    bindShapeControls(svg);
    updateScene(svg, state);
  });

  if (activeScenes.size > 0) {
    rafId = requestAnimationFrame(tick);
  }
}