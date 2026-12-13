import { animate } from "motion";
import { layoutPieces } from "./canvas-layout.js";
import { prefersReducedMotion } from "./motion-ui.js";

const PLACEHOLDER_COUNT = 12;
const DRAG_THRESHOLD = 6;

export function initCommunity({ section }) {
  const world = section.querySelector(".community__world");
  const items = Array.from({ length: PLACEHOLDER_COUNT }, (_, i) => ({ id: `community-${i + 1}` }));
  const { pieces } = layoutPieces(items);

  world.replaceChildren(
    ...pieces.map((piece) => {
      const el = document.createElement("li");
      el.className = "community__piece";
      el.style.setProperty("--piece-z", String(piece.z || 1));
      el.style.width = `${piece.w}px`;
      el.style.height = `${piece.h}px`;
      el.style.transform = `translate3d(${piece.x}px, ${piece.y}px, 0) rotate(${piece.rot}deg)`;
      return el;
    }),
  );

  const bounds = pieces.reduce(
    (box, piece) => ({
      minX: Math.min(box.minX, piece.x - 72),
      minY: Math.min(box.minY, piece.y - 72),
      maxX: Math.max(box.maxX, piece.x + piece.w + 72),
      maxY: Math.max(box.maxY, piece.y + piece.h + 72),
    }),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  );

  let panX = 0;
  let panY = 0;
  let tracking = false;
  let moved = false;
  let pointerId = null;
  let startX = 0;
  let startY = 0;
  let panStartX = 0;
  let panStartY = 0;
  let vx = 0;
  let vy = 0;
  let lastX = 0;
  let lastY = 0;
  let lastT = 0;
  let flight = null;

  function panLimits() {
    const view = section.getBoundingClientRect();
    const pad = 36;
    let minX = view.width - pad - bounds.maxX;
    let maxX = pad - bounds.minX;
    let minY = view.height - pad - bounds.maxY;
    let maxY = pad - bounds.minY;
    if (minX > maxX) minX = maxX = (view.width - (bounds.maxX - bounds.minX)) / 2 - bounds.minX;
    if (minY > maxY) minY = maxY = (view.height - (bounds.maxY - bounds.minY)) / 2 - bounds.minY;
    return { minX, maxX, minY, maxY };
  }

  function setPan(x, y) {
    const { minX, maxX, minY, maxY } = panLimits();
    panX = Math.min(maxX, Math.max(minX, x));
    panY = Math.min(maxY, Math.max(minY, y));
    world.style.transform = `translate3d(${panX}px, ${panY}px, 0)`;
  }

  function stopInertia() {
    flight?.stop();
    flight = null;
    vx = 0;
    vy = 0;
  }

  function startInertia() {
    if (prefersReducedMotion() || Math.hypot(vx, vy) <= 0.8) return;
    const limits = panLimits();
    let x = panX;
    let y = panY;
    const glide = (origin, velocity, min, max, write) =>
      animate(origin, origin, {
        type: "inertia",
        velocity: velocity * 62.5,
        power: 0.15,
        timeConstant: 150,
        restDelta: 0.4,
        modifyTarget: (value) => Math.min(max, Math.max(min, value)),
        onUpdate: write,
      });
    const ax = glide(panX, vx, limits.minX, limits.maxX, (value) => {
      x = value;
      setPan(x, y);
    });
    const ay = glide(panY, vy, limits.minY, limits.maxY, (value) => {
      y = value;
      setPan(x, y);
    });
    flight = {
      stop() {
        ax.stop();
        ay.stop();
      },
    };
  }

  function center() {
    const view = section.getBoundingClientRect();
    setPan(
      (view.width - (bounds.maxX - bounds.minX)) / 2 - bounds.minX,
      (view.height - (bounds.maxY - bounds.minY)) / 2 - bounds.minY,
    );
  }

  section.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    tracking = true;
    moved = false;
    pointerId = event.pointerId;
    startX = lastX = event.clientX;
    startY = lastY = event.clientY;
    panStartX = panX;
    panStartY = panY;
    lastT = performance.now();
    stopInertia();
    section.setPointerCapture(event.pointerId);
  });

  section.addEventListener("pointermove", (event) => {
    if (!tracking || event.pointerId !== pointerId) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    if (!moved) {
      moved = true;
      section.classList.add("is-panning");
    }
    const now = performance.now();
    const dt = Math.max(8, now - lastT);
    vx = Math.max(-70, Math.min(70, ((event.clientX - lastX) / dt) * 16));
    vy = Math.max(-70, Math.min(70, ((event.clientY - lastY) / dt) * 16));
    lastX = event.clientX;
    lastY = event.clientY;
    lastT = now;
    setPan(panStartX + dx, panStartY + dy);
  });

  function endPointer(event) {
    if (!tracking || event.pointerId !== pointerId) return;
    tracking = false;
    section.classList.remove("is-panning");
    if (section.hasPointerCapture?.(event.pointerId)) section.releasePointerCapture(event.pointerId);
    if (moved) startInertia();
  }

  section.addEventListener("pointerup", endPointer);
  section.addEventListener("pointercancel", endPointer);
  section.addEventListener("dragstart", (event) => event.preventDefault());

  section.addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey) return;
      event.preventDefault();
      stopInertia();
      setPan(panX - event.deltaX, panY - event.deltaY);
    },
    { passive: false },
  );

  new ResizeObserver(() => {
    if (!section.hidden) setPan(panX, panY);
  }).observe(section);

  return {
    open() {
      section.hidden = false;
      stopInertia();
      center();
    },
    close() {
      stopInertia();
      section.hidden = true;
    },
    nudge(dx, dy) {
      stopInertia();
      setPan(panX + dx, panY + dy);
    },
  };
}
