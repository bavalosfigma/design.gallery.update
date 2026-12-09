import { animate, cancelFrame, frame } from "motion";

export { cancelFrame, frame };

export const EASE = [0.22, 1, 0.36, 1];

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
