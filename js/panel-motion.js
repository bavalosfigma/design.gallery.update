import { EASE, motionTo, prefersReducedMotion } from "./motion-ui.js";

const TILT = 24.05;
const YAW = 45;

function lineTransform(sign, on) {
  if (!on) return "rotateX(0deg) rotateY(0deg) translate3d(0px, 0px, 0px) scale(1)";
  const yaw = sign * -YAW;
  const x = sign * 12;
  const y = sign * -6;
  return `rotateX(${TILT}deg) rotateY(${yaw}deg) translate3d(${x}px, ${y}px, 36px) scale(1.22)`;
}

function bindPop(el, sign) {
  const play = (on) => {
    if (prefersReducedMotion()) return;
    motionTo(el, { transform: lineTransform(sign, on) }, { duration: 0.55, ease: EASE });
  };
  return play;
}

export function initPanelMotion(root) {
  root.querySelectorAll(".panel-block--hero").forEach((block) => {
    const lines = [...block.querySelectorAll(".panel-hero-title__line")];
    if (lines.length < 2) return;
    const play = (on) => {
      lines.forEach((line, index) => bindPop(line, index === 0 ? 1 : -1)(on));
    };
    block.addEventListener("pointerenter", () => play(true));
    block.addEventListener("pointerleave", () => play(false));
    block.addEventListener("focusin", () => play(true));
    block.addEventListener("focusout", (event) => {
      if (!block.contains(event.relatedTarget)) play(false);
    });
  });

  root.querySelectorAll("a.panel-block--cta").forEach((link) => {
    const label = link.querySelector(".panel-cta__label");
    if (!label) return;
    const play = bindPop(label, 1);
    link.addEventListener("pointerenter", () => play(true));
    link.addEventListener("pointerleave", () => play(false));
    link.addEventListener("focus", () => play(true));
    link.addEventListener("blur", () => play(false));
  });
}
