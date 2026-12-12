const SHAPE_SIZE = 271.325;

const SOURCES = [
  {
    key: "blocks",
    label: "Blocks",
    viewBox: [300, 300],
    d: "M141.245 77.7548H195.735V43.4695H268.592V116.326H211.041V150.612H195.735V186.735H253.103V227.143H300.246V300H227.388V259.592H171.245V223.469H81.8575V281.632H9V208.775H45.1226V150.612H56.1435V131.021H-0.5V58.1632H81.8575V0H141.245V77.7548Z",
  },
  {
    key: "star",
    label: "Star",
    viewBox: [300, 300],
    d: "M109.509 27.2036C124.318 -9.06787 175.681 -9.06786 190.49 27.2036L207.405 68.6343C211.848 79.5156 220.484 88.1516 231.365 92.5942L272.796 109.509C309.068 124.318 309.068 175.682 272.796 190.491L231.365 207.406C220.484 211.848 211.848 220.484 207.405 231.366L190.49 272.796C175.681 309.068 124.318 309.068 109.509 272.796L92.5939 231.366C88.1513 220.484 79.5161 211.848 68.6349 207.406L27.2043 190.491C-9.06756 175.682 -9.06829 124.319 27.2033 109.509L68.634 92.5942C79.5153 88.1516 88.1513 79.5156 92.5939 68.6343L109.509 27.2036Z",
  },
  {
    key: "spark",
    label: "Spark",
    viewBox: [133, 133],
    d: "M84.8428 0C120.135 0 140.533 29.7731 130.402 66.5C120.272 103.227 83.4495 133 48.1572 133C12.865 133 -7.53273 103.227 2.59766 66.5C12.7281 29.7731 49.5505 0.000104046 84.8428 0ZM80.6865 14.9775C76.7661 28.0888 68.2304 41.1103 55.8506 51.1201L55.877 51.1582C43.5065 61.1604 29.5783 66.29 16.9014 66.5986C29.4105 66.8976 40.5086 72.0406 47.3613 82.043C54.2087 92.0377 55.5624 105.048 52.2354 118.151C56.1411 105.04 64.6817 92.0254 77.0615 82.0156L77.0352 81.9775C89.4055 71.9754 103.329 66.8391 116.011 66.5381C103.496 66.2316 92.4035 61.0961 85.5508 51.0938C78.6981 41.0914 77.35 28.0886 80.6865 14.9775Z",
  },
  {
    key: "flower",
    label: "Flower",
    viewBox: [133, 129],
    d: "M66.5006 0C79.498 0 88.8493 12.5477 85.1921 25.08L76.4246 55.1215C76.4945 55.1511 76.5621 55.1884 76.6254 55.2346C76.6886 55.2808 76.7448 55.3338 76.7943 55.3913L102.52 37.7303C113.251 30.3626 128.017 35.4218 132.033 47.8426C136.05 60.2634 127.063 73.0774 114.071 73.4551L82.9286 74.3595C82.9223 74.4358 82.9075 74.5123 82.8832 74.5875C82.859 74.6623 82.8259 74.7323 82.7866 74.7976L107.453 93.9242C117.742 101.903 117.517 117.577 107.002 125.253C96.4869 132.93 81.5816 128.302 77.2095 116.003L66.7288 86.5208C66.6551 86.5381 66.5788 86.5478 66.5006 86.5478C66.4221 86.5478 66.3453 86.5382 66.2712 86.5208L55.7905 116.003C51.4184 128.302 36.5131 132.93 25.998 125.253C15.4831 117.577 15.2577 101.903 25.5473 93.9242L50.2129 74.7976C50.1737 74.7324 50.141 74.6622 50.1168 74.5875C50.0926 74.5126 50.0778 74.4364 50.0714 74.3604L18.9285 73.4551C5.93661 73.0774 -3.04981 60.2634 0.966586 47.8426C4.98297 35.4218 19.7487 30.3627 30.4803 37.7303L56.2053 55.3917C56.2549 55.334 56.3112 55.2809 56.3746 55.2346C56.4381 55.1883 56.5058 55.1507 56.5759 55.1211L47.8092 25.08C44.152 12.5477 53.5033 6.94308e-06 66.5006 0Z",
  },
];

// Absolute M/L/H/V/C/Z only — the shape files are exported that way.
function pathSegments(d) {
  const tokens = d.match(/[MLHVCZ]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi);
  const segments = [];
  let i = 0;
  let command;
  let point = [0, 0];
  let start = [0, 0];
  const next = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[A-Z]/i.test(tokens[i])) command = tokens[i++].toUpperCase();
    if (command === "M") {
      point = start = [next(), next()];
      command = "L";
    } else if (command === "L" || command === "H" || command === "V") {
      const end = command === "L" ? [next(), next()] : command === "H" ? [next(), point[1]] : [point[0], next()];
      segments.push({ from: point, controls: [], to: end });
      point = end;
    } else if (command === "C") {
      const c1 = [next(), next()];
      const c2 = [next(), next()];
      const end = [next(), next()];
      segments.push({ from: point, controls: [c1, c2], to: end });
      point = end;
    } else if (command === "Z") {
      point = start;
    }
  }
  return segments;
}

function pointAt({ from, controls, to }, t) {
  if (!controls.length) return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  const [c1, c2] = controls;
  const m = 1 - t;
  const blend = (k) => m * m * m * from[k] + 3 * m * m * t * c1[k] + 3 * m * t * t * c2[k] + t * t * t * to[k];
  return [blend(0), blend(1)];
}

function buildModel({ label, viewBox: [width, height], d }) {
  const scale = SHAPE_SIZE / Math.max(width, height);
  const transform = [scale, 0, 0, scale, (-width / 2) * scale, (-height / 2) * scale];
  const place = ([x, y]) => [x * scale + transform[4], y * scale + transform[5]];
  const rails = [];
  let radius = 0;
  for (const segment of pathSegments(d)) {
    const [fx, fy] = place(segment.from);
    const [tx, ty] = place(segment.to);
    if (Math.hypot(tx - fx, ty - fy) < 2) continue;
    rails.push([fx, fy]);
    if (segment.controls.length) {
      const steps = Math.min(4, Math.max(2, Math.round(Math.hypot(tx - fx, ty - fy) / 45)));
      for (let k = 1; k < steps; k++) rails.push(place(pointAt(segment, k / steps)));
    }
    for (let k = 0; k <= 16; k++) radius = Math.max(radius, Math.hypot(...place(pointAt(segment, k / 16))));
  }
  return { label, radius, shapes: [{ d, transform, rails }] };
}

const MODELS = Object.fromEntries(SOURCES.map((source) => [source.key, buildModel(source)]));

const DEFAULT_SETTINGS = {
  pitch: 12.14,
  yaw: -51.81,
  roll: -9,
  depth: 86,
  weight: 1,
  color: "#000000",
};

function shapePaths(model) {
  return model.shapes.map((shape) => `<path vector-effect="non-scaling-stroke" d="${shape.d}"/>`).join("");
}

function wireframeSvgShell(model) {
  return `<svg class="panel-history-wireframe__svg" style="display:block;width:100%;height:auto;overflow:visible" xmlns="http://www.w3.org/2000/svg" width="320" height="320" role="img" aria-label="3D wireframe" fill="none" stroke="#000000" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">
  <g data-rear>${shapePaths(model)}</g>
  <path vector-effect="non-scaling-stroke" data-rails/>
  <g data-front>${shapePaths(model)}</g>
</svg>`;
}

function projectWireframe(shapes, { pitch, yaw, roll, depth }) {
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const [x, y, z] = [pitch, yaw, roll].map(radians);
  const [cx, cy, cz] = [x, y, z].map(Math.cos);
  const [sx, sy, sz] = [x, y, z].map(Math.sin);
  const a = cz * cy;
  const b = sz * cy;
  const c = cz * sy * sx - sz * cx;
  const d = sz * sy * sx + cz * cx;
  const dx = ((cz * sy * cx + sz * sx) * depth) / 2;
  const dy = ((sz * sy * cx - cz * sx) * depth) / 2;
  const num = (value) => Number(value.toFixed(9));
  const back = depth > 0 && Math.hypot(dx, dy) > 0.000001;
  const matrix = (shape, side) => {
    const [u, v, w, t, i, j] = shape.transform;
    const values = [
      a * u + c * v,
      b * u + d * v,
      a * w + c * t,
      b * w + d * t,
      a * i + c * j + side * dx,
      b * i + d * j + side * dy,
    ];
    return `matrix(${values.map(num).join(" ")})`;
  };
  const rails = back
    ? shapes
        .flatMap((shape) =>
          shape.rails.map(([rx, ry]) => {
            const px = a * rx + c * ry;
            const py = b * rx + d * ry;
            return `M${num(px - dx)} ${num(py - dy)} L${num(px + dx)} ${num(py + dy)}`;
          })
        )
        .join(" ")
    : "";
  return { back, matrix, rails };
}

function maxWidthViewBox(radius, depth) {
  const half = Math.hypot(radius, depth / 2) + 1.5;
  return `${-half} ${-half} ${2 * half} ${2 * half}`;
}

function makePainter(svg) {
  const frontGroup = svg.querySelector("[data-front]");
  const rear = svg.querySelector("[data-rear]");
  const rails = svg.querySelector("[data-rails]");
  let front;
  let backPaths;
  let depth;
  let current;

  return (settings, model) => {
    if (current !== model) {
      if (current) {
        frontGroup.innerHTML = shapePaths(model);
        rear.innerHTML = shapePaths(model);
      }
      front = frontGroup.querySelectorAll("path");
      backPaths = rear.querySelectorAll("path");
      depth = undefined;
      current = model;
    }
    const { shapes, radius } = model;
    if (depth !== settings.depth) {
      depth = settings.depth;
      svg.setAttribute("viewBox", maxWidthViewBox(radius, depth));
    }
    const projection = projectWireframe(shapes, settings);
    svg.setAttribute("stroke", settings.color);
    svg.setAttribute("stroke-width", settings.weight);
    rear.setAttribute("display", projection.back ? "inline" : "none");
    rails.setAttribute("display", projection.back ? "inline" : "none");
    rails.setAttribute("d", projection.rails);
    shapes.forEach((shape, index) => {
      front[index].setAttribute("transform", projection.matrix(shape, -1));
      if (projection.back) backPaths[index].setAttribute("transform", projection.matrix(shape, 1));
    });
  };
}

function makeSpin(step) {
  let enabled = false;
  let frame = null;
  let previous = null;
  let timer;
  const holds = new Set();

  function schedule() {
    if (enabled && !holds.size) {
      if (frame === null) frame = requestAnimationFrame(tick);
    } else {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      previous = null;
    }
  }

  function tick(now) {
    frame = null;
    if (previous !== null) step(Math.min(now - previous, 50) * 0.018);
    previous = now;
    schedule();
  }

  function hold(reason, active) {
    if (active) holds.add(reason);
    else holds.delete(reason);
    schedule();
  }

  return {
    setEnabled(value) {
      enabled = value;
      schedule();
    },
    hold,
    defer() {
      hold("manual", true);
      clearTimeout(timer);
      timer = setTimeout(() => hold("manual", false), 850);
    },
  };
}

function wrapAngle(angle) {
  return ((((angle + 180) % 360) + 360) % 360) - 180;
}

function bindRotation(target, change, hold) {
  let drag;

  target.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drag) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    target.setPointerCapture(event.pointerId);
    hold(true);
    target.classList.add("dragging");
  });

  target.addEventListener("pointermove", (event) => {
    if (drag?.id !== event.pointerId) return;
    change(-(event.clientY - drag.y) * 0.65, (event.clientX - drag.x) * 0.65, false);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });

  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
    target.addEventListener(name, (event) => {
      if (drag?.id !== event.pointerId) return;
      drag = undefined;
      target.classList.remove("dragging");
      hold(false);
    });
  }

  target.addEventListener("keydown", (event) => {
    const direction = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
    if (!direction) return;
    event.preventDefault();
    const step = event.shiftKey ? 15 : 5;
    change(direction[0] * step, direction[1] * step, true);
  });
}

function pickerHtml(selected) {
  const buttons = SOURCES.map(
    ({ key, label, viewBox: [width, height], d }) =>
      `<button type="button" class="panel-history-wireframe__option" data-wireframe-model="${key}" aria-pressed="${key === selected}" aria-label="${label}" title="${label}">
        <svg viewBox="0 0 ${width} ${height}" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="${d}"/></svg>
      </button>`
  ).join("");
  return `<div class="panel-history-wireframe__picker" role="group" aria-label="Wireframe shape">${buttons}</div>`;
}

const READOUT_HTML = `<div class="panel-history-wireframe__readout" aria-hidden="true">
  <dl class="panel-history-wireframe__stat panel-history-wireframe__stat--tl">
    <div><dt>OBJ</dt><dd data-readout="obj"></dd></div>
    <div><dt>VTX</dt><dd data-readout="vertices"></dd></div>
  </dl>
  <dl class="panel-history-wireframe__stat panel-history-wireframe__stat--bl">
    <div><dt>X</dt><dd data-readout="pitch"></dd></div>
    <div><dt>Y</dt><dd data-readout="yaw"></dd></div>
    <div><dt>Z</dt><dd data-readout="roll"></dd></div>
  </dl>
</div>`;

function formatAngle(degrees) {
  const sign = degrees < 0 ? "−" : "+";
  return `${sign}${Math.abs(degrees).toFixed(2).padStart(6, "0")}°`;
}

function makeReadout(root) {
  const fields = Object.fromEntries(
    [...root.querySelectorAll("[data-readout]")].map((el) => [el.dataset.readout, el])
  );

  return (settings, model) => {
    const vertices = model.shapes.reduce((total, shape) => total + shape.rails.length * 2, 0);
    fields.obj.textContent = model.label.toUpperCase();
    fields.vertices.textContent = String(vertices).padStart(3, "0");
    fields.pitch.textContent = formatAngle(settings.pitch);
    fields.yaw.textContent = formatAngle(settings.yaw);
    fields.roll.textContent = formatAngle(settings.roll);
  };
}

function mountWireframe(widget) {
  let modelKey = "blocks";
  widget.innerHTML = `<div class="panel-history-wireframe__body">
    <div class="panel-history-wireframe" data-wireframe tabindex="0" role="group" aria-label="Interactive 3D wireframe. Drag or use arrow keys to rotate.">${wireframeSvgShell(MODELS[modelKey])}${READOUT_HTML}${pickerHtml(modelKey)}</div>
  </div>`;

  const target = widget.querySelector("[data-wireframe]");
  const svg = target.querySelector("svg");
  const settings = { ...DEFAULT_SETTINGS };
  const paintModel = makePainter(svg);
  const updateReadout = makeReadout(target);
  const paint = (next) => {
    paintModel(next, MODELS[modelKey]);
    updateReadout(next, MODELS[modelKey]);
  };

  const spin = makeSpin((yaw) => {
    settings.yaw = wrapAngle(settings.yaw + yaw);
    paint(settings);
  });

  const picker = widget.querySelector(".panel-history-wireframe__picker");
  for (const name of ["pointerdown", "keydown"]) picker.addEventListener(name, (event) => event.stopPropagation());

  const options = widget.querySelectorAll("[data-wireframe-model]");
  options.forEach((option) => {
    option.addEventListener("click", () => {
      modelKey = option.dataset.wireframeModel;
      options.forEach((other) => other.setAttribute("aria-pressed", String(other === option)));
      paint(settings);
    });
  });

  bindRotation(
    target,
    (pitch, yaw, keyboard) => {
      if (keyboard) spin.defer();
      settings.pitch = wrapAngle(settings.pitch + pitch);
      settings.yaw = wrapAngle(settings.yaw + yaw);
      paint(settings);
    },
    (active) => spin.hold("drag", active)
  );

  paint(settings);
  spin.setEnabled(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

export function historyWireframeHtml() {
  return `<div class="panel-history-shape panel-history-wireframe-widget" data-history-wireframe></div>`;
}

export function initPanelHistoryWireframe(root) {
  root.querySelectorAll("[data-history-wireframe]:not([data-history-wireframe-bound])").forEach((widget) => {
    widget.dataset.historyWireframeBound = "true";
    mountWireframe(widget);
  });
}