import { animate, cancelFrame, frame } from "motion";
import { animate as animateStyles } from "motion/mini";

export { cancelFrame, frame };

/** ease-out quint — keep in sync with `--ease-out-quint` in tokens.css */
export const EASE_OUT_QUINT = [0.22, 1, 0.36, 1];
export const EASE = EASE_OUT_QUINT;

export function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const active = new WeakMap();

export function motionTo(target, keyframes, options = {}) {
  return trackedAnimation(animate, target, keyframes, options);
}

// Native style animations commit their current frame synchronously on stop.
// The wall can safely apply a new resting pose in the same event.
export function motionStyles(element, keyframes, options) {
  return trackedAnimation(animateStyles, element, keyframes, options);
}

function trackedAnimation(run, target, keyframes, options) {
  if (target?.nodeType) active.get(target)?.stop();
  const controls = run(target, keyframes, options);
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
