import test from "node:test";
import assert from "node:assert/strict";
import { createZoom } from "../js/canvas-zoom.js";

function setup() {
  const app = new EventTarget();
  const captured = new Set();
  const classes = new Set(["is-active"]);
  const root = Object.assign(new EventTarget(), {
    closest: () => app,
    contains: () => true,
    classList: { contains: name => classes.has(name) },
    getBoundingClientRect: () => ({ left: 18, top: 36 }),
    setPointerCapture: id => captured.add(id),
    hasPointerCapture: id => captured.has(id),
    releasePointerCapture: id => captured.delete(id),
  });
  let camera = { x: -124, y: 61, scale: 1 };
  const zoom = createZoom(root, {
    screen: () => ({ width: 800, height: 600 }),
    bounds: () => ({ minX: 0, maxX: 8000, minY: 0, maxY: 2000 }),
    camera: () => camera,
    set: (scale, x, y) => { camera = { x, y, scale }; },
    cancelPan() {},
    busy: () => false,
  });
  const worldAt = (x, y) => [x / camera.scale - camera.x, y / camera.scale - camera.y];
  const wheel = (dy, dx = 0) => zoom.wheel({
    clientX: 318, clientY: 236, deltaY: dy, deltaX: dx, preventDefault() {},
  });
  function touch(type, pointerId, x) {
    const target = type === "pointerdown" ? app : root;
    target.dispatchEvent(Object.assign(new Event(type), {
      pointerType: "touch", pointerId, clientX: x + 18, clientY: 236,
    }));
  }
  return { zoom, classes, captured, wheel, worldAt, touch, scale: () => camera.scale };
}

test("wheel zoom keeps the work under the pointer and stops at both limits", () => {
  const { wheel, worldAt, scale } = setup();
  const initial = worldAt(300, 200);
  assert.equal(wheel(-120), true);
  assert.ok(scale() > 1);
  worldAt(300, 200).forEach((p, i) => assert.ok(Math.abs(p - initial[i]) < 1e-6));
  wheel(-9000);
  assert.equal(scale(), 4);
  wheel(9000);
  assert.ok(Math.abs(scale() - .08) < 1e-6);
  const minimum = scale();
  wheel(120);
  assert.equal(scale(), minimum);
});

test("horizontal scroll, grid scrolling and inactive collections do not zoom", () => {
  const { classes, wheel, scale } = setup();
  assert.equal(wheel(2, 96), false);
  classes.add("is-organized");
  assert.equal(wheel(-120), false);
  classes.clear();
  assert.equal(wheel(120), false);
  assert.equal(scale(), 1);
});

test("a moving pinch anchors at its midpoint and cancels on navigation", () => {
  const { touch, worldAt, zoom, captured, scale } = setup();
  const initial = worldAt(300, 200);
  touch("pointerdown", 1, 200);
  touch("pointerdown", 2, 400);
  touch("pointermove", 2, 600);
  assert.equal(scale(), 2);
  assert.deepEqual(worldAt(400, 200), initial);
  zoom.interrupt();
  assert.equal(captured.size, 0);
  touch("pointermove", 1, 340);
  assert.equal(scale(), 2);
});
