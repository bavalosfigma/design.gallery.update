// All camera coordinates are in world units. Keep the point under the
// cursor (or moving pinch midpoint) fixed as the scale changes.
export function createZoom(root, { screen, bounds, camera, set, cancelPan, busy }) {
  const app = root.closest(".app");
  const enabled = () => root.classList.contains("is-active") && !root.classList.contains("is-organized");
  const touches = new Map();
  let pinch = null;

  function change(factor, anchor, origin = anchor) {
    const { width, height } = screen();
    if (!width || !height) return;
    const area = bounds();
    const fit = Math.min(width / (area.maxX - area.minX), height / (area.maxY - area.minY));
    const minimum = Math.max(.03, Math.min(.16, fit * .8));
    const { x, y, scale } = camera();
    const next = Math.max(minimum, Math.min(4, scale * factor));
    set(next, x + anchor.x / next - origin.x / scale, y + anchor.y / next - origin.y / scale);
  }

  function relative(event) {
    const box = root.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  function wheel(event) {
    if (!enabled()) return false;
    const isPinch = event.ctrlKey || event.metaKey;
    if (!isPinch && (event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY))) return false;
    event.preventDefault();
    if (!busy() && !pinch) {
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? screen().height : 1);
      change(Math.exp(-pixels * (isPinch ? .009 : .0025)), relative(event));
    }
    return true;
  }

  function fingers() {
    const [a, b] = touches.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)) };
  }

  // The second finger can land on the edge of the drawer handle.
  function begin(event) {
    if (event.pointerType !== "touch" || !enabled() || touches.size >= 2) return;
    if (!touches.size && !root.contains(event.target)) return;
    touches.set(event.pointerId, relative(event));
    if (touches.size !== 2) return;
    cancelPan();
    for (const id of touches.keys()) root.setPointerCapture(id);
    pinch = fingers();
    event.stopImmediatePropagation();
  }
  app.addEventListener("pointerdown", begin, true);
  root.addEventListener("pointermove", (event) => {
    if (!touches.has(event.pointerId)) return;
    touches.set(event.pointerId, relative(event));
    if (!pinch) return;
    const next = fingers();
    change(next.span / pinch.span, next, pinch);
    pinch = next;
    event.stopImmediatePropagation();
  }, true);

  function end(event) {
    if (!touches.delete(event.pointerId)) return;
    pinch = null;
  }
  root.addEventListener("pointerup", end, true);
  root.addEventListener("pointercancel", end, true);
  root.addEventListener("lostpointercapture", end, true);

  // Safari trackpads can send gesture events instead of ctrl-wheel.
  let previous = 1;
  for (const type of ["gesturestart", "gesturechange"]) {
    root.addEventListener(type, (event) => {
      if (!enabled()) return;
      event.preventDefault();
      if (pinch || busy() || !(event.scale > 0)) return;
      if (type === "gesturestart") previous = 1;
      change(event.scale / previous, relative(event));
      previous = event.scale;
    }, { passive: false });
  }

  function interrupt() {
    for (const id of touches.keys()) {
      if (root.hasPointerCapture(id)) root.releasePointerCapture(id);
    }
    touches.clear();
    pinch = null;
  }

  return {
    wheel, interrupt,
    destroy() {
      interrupt();
      app.removeEventListener("pointerdown", begin, true);
    },
  };
}
