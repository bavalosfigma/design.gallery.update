import { animate, cancelFrame, frame } from "motion";

export { cancelFrame, frame };

/** ease-out quint — keep in sync with `--ease-out-quint` in tokens.css */
export const EASE_OUT_QUINT = [0.22, 1, 0.36, 1];
export const EASE = EASE_OUT_QUINT;

export function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const active = new WeakMap();

export function motionTo(target, keyframes, options = {}) {
  if (target?.nodeType) active.get(target)?.stop();
  const controls = animate(target, keyframes, options);
  if (target?.nodeType) {
    active.set(target, controls);
    const clear = () => {
      if (active.get(target) === controls) active.delete(target);
    };
    controls.finished?.then(clear, clear);
  }
  return controls;
}

export function stopMotion(target) {
  const controls = active.get(target);
  if (!controls) return;
  active.delete(target);
  controls.stop();
}
