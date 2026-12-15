import { playSecret } from "./canvas-secret.js";
import { prefersReducedMotion } from "./motion-ui.js";

// A camera belongs to the viewer. Only the objects underneath it travel
// across the wire. Pan and piece positions are both in unscaled world units.
export function createZoom(root, { screen, camera, set, bounds, cancel, busy }) {
  const output = document.querySelector("[data-zoom='reset']");
  const active = () => root.classList.contains("is-active") && !root.classList.contains("is-organized");
  const touches = new Map();
  let pinch;
  let animation;
  let surprise;
  let timer;
  let goal;

  function update() {
    if (!active()) return;
    output.textContent = Math.round(camera().scale * 100) + "%";
  }

  function dismiss(immediate = false) {
    clearTimeout(timer);
    timer = null;
    if (!surprise) return false;
    surprise(immediate);
    surprise = null;
    root.classList.remove("is-revealing");
    return true;
  }

  function stop() {
    cancelAnimationFrame(animation);
    goal = null;
  }

  function interrupt() {
    stop();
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
    update();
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

  function step(action) {
    if (!active() || busy()) return;
    const { width, height } = screen();
    const center = { x: width / 2, y: height / 2 };
    const initial = camera().scale;
    const target = action === "reset" ? 1 : action === "fit" ? minimum()
      : Math.min(4, Math.max(minimum(), (goal ?? initial) * (action === "in" ? 1.33 : 1 / 1.33)));
    stop();
    if (prefersReducedMotion()) return change(target, center);
    goal = target;
    const start = performance.now();
    function tick(now) {
      const t = Math.min(1, Math.max(0, (now - start) / 220));
      change(t === 1 ? target : initial + (target - initial) * (1 - (1 - t) ** 3), center);
      if (t < 1) animation = requestAnimationFrame(tick);
      else goal = null;
    }
    animation = requestAnimationFrame(tick);
  }

  function key(event) {
    if (!active() || event.altKey || event.ctrlKey || event.metaKey) return false;
    if (event.key === "Escape" && dismiss()) return true;
    const action = { "+": "in", "=": "in", "-": "out", "_": "out", "0": "reset" }[event.key];
    if (!action) return false;
    step(action);
    return true;
  }

  function relative(event) {
    const box = root.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  function wheel(event) {
    if (!active() || !(event.ctrlKey || event.metaKey)) return false;
    event.preventDefault();
    if (busy()) return true;
    stop();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
    change(camera().scale * Math.exp(-pixels * .009), relative(event));
    return true;
  }

  function fingers() {
    const [a, b] = touches.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)) };
  }

  // Capture the second finger before the single-pointer drag handler. A
  // pinch cancels any pending long press and never clicks on release.
  root.addEventListener("pointerdown", (event) => {
    if (!active()) return;
    stop();
    if (dismiss()) {
      event.stopImmediatePropagation();
      return;
    }
    if (event.pointerType !== "touch") return;
    touches.set(event.pointerId, relative(event));
    if (touches.size !== 2) return;
    cancel();
    for (const id of touches.keys()) root.setPointerCapture(id);
    pinch = fingers();
    event.stopImmediatePropagation();
  }, true);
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
      stop();
      change(camera().scale * event.scale / previous, relative(event));
      previous = event.scale;
    }, { passive: false });
  }
  return { step, key, wheel, interrupt, update, dismiss };
}
