import { playSecret } from "./canvas-secret.js";

// A camera belongs to the viewer. Only the objects underneath it travel
// across the wire. Pan and piece positions are both in unscaled world units.
export function createZoom(root, { screen, camera, set, bounds, cancel, busy }) {
  const active = () => root.classList.contains("is-active") && !root.classList.contains("is-organized");
  const touches = new Map();
  let pinch;
  let surprise;
  let timer;

  function dismiss(immediate = false) {
    clearTimeout(timer);
    timer = null;
    if (!surprise) return false;
    surprise(immediate);
    surprise = null;
    root.classList.remove("is-revealing");
    return true;
  }

  function interrupt() {
    dismiss(true);
    pinch = null;
    touches.clear();
  }

  function minimum() {
    const { width, height } = screen();
    const area = bounds();
    const fit = Math.min(width / (area.maxX - area.minX), height / (area.maxY - area.minY));
    return Math.max(.03, Math.min(.16, Math.floor(fit * 80) / 100));
  }

  function change(value, anchor, origin = anchor) {
    const { x, y, scale } = camera();
    const min = minimum();
    const next = Math.max(min, Math.min(4, value));
    if (next > min) dismiss(true);
    set(next, x + anchor.x / next - origin.x / scale, y + anchor.y / next - origin.y / scale);
    // Don't restart the countdown for every wheel tick at the limit. A new
    // pinch can still arm it again after a tap cancelled the first attempt.
    if (next === min && !timer && !surprise && root.dataset.collection === "all") {
      timer = setTimeout(() => {
        timer = null;
        if (!active() || busy() || document.hidden || !screen().width || !root.querySelector(".piece__media img")) return;
        root.classList.add("is-revealing");
        surprise = playSecret(root, screen());
      }, 3500);
    }
  }

  function framePreview() {
    if (!active() || busy()) return;
    const { width, height } = screen();
    change(.57, { x: width / 2, y: height / 2 });
  }

  function relative(event) {
    const box = root.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  function wheel(event) {
    if (!active()) return false;
    const pinchWheel = event.ctrlKey || event.metaKey;
    // Leave sideways scrolling and wheel movement during a lift to the pan handler.
    if (!pinchWheel && (busy() || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY))) return false;
    event.preventDefault();
    if (busy()) return true;
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? screen().height : 1);
    change(camera().scale * Math.exp(-pixels * (pinchWheel ? .009 : .0025)), relative(event));
    return true;
  }

  function fingers() {
    const [a, b] = touches.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)) };
  }

  // A pinch starts on the canvas, but the second finger may land on the
  // edge of the drawer handle. Bring both touches onto the same stage.
  const app = root.closest(".app");
  function begin(event) {
    if (!active()) return;
    if (!root.contains(event.target) && !(touches.size === 1 && event.pointerType === "touch")) return;
    if (dismiss()) event.stopImmediatePropagation();
    if (event.pointerType !== "touch") return;
    touches.set(event.pointerId, relative(event));
    if (touches.size !== 2) return;
    cancel();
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
    change(camera().scale * next.span / pinch.span, next, pinch);
    pinch = next;
    event.stopImmediatePropagation();
  }, true);
  for (const type of ["pointerup", "pointercancel"]) {
    root.addEventListener(type, (event) => {
      touches.delete(event.pointerId);
      if (!pinch) return;
      if (touches.size < 2) pinch = null;
      event.stopImmediatePropagation();
    }, true);
  }
  // Safari trackpads send gesture events in place of ctrl-wheel.
  let previous = 1;
  for (const type of ["gesturestart", "gesturechange"]) {
    root.addEventListener(type, (event) => {
      if (!active()) return;
      event.preventDefault();
      if (pinch || busy()) return;
      if (type === "gesturestart") previous = 1;
      change(camera().scale * event.scale / previous, relative(event));
      previous = event.scale;
    }, { passive: false });
  }
  function destroy() {
    interrupt();
    app.removeEventListener("pointerdown", begin, true);
  }
  return { framePreview, wheel, interrupt, dismiss, destroy };
}
