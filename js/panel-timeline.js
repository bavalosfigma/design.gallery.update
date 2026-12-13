import { remeasureTimelineHalftones } from "./panel-halftone.js";
import { EASE, motionTo, prefersReducedMotion, stopMotion } from "./motion-ui.js";

const OFFSET = 108;

const SHIFT = { "far-left": -2, left: -1, center: 0, right: 1, "far-right": 2 };

function transformFor(position) {
  return `translate(-50%, 0) translateX(${SHIFT[position] * OFFSET}%)`;
}

function positionFor(offset) {
  if (offset === 0) return "center";
  if (offset === -1) return "left";
  if (offset === 1) return "right";
  return null;
}

function setSlidePosition(slide, position, { immediate = false } = {}) {
  const from = slide.dataset.pos in SHIFT ? transformFor(slide.dataset.pos) : null;
  slide.dataset.pos = position;
  slide.setAttribute("aria-hidden", position === "center" ? "false" : "true");
  const caption = slide.querySelector(".panel-timeline__caption");
  if (caption) caption.hidden = position !== "center";

  const transform = transformFor(position);

  if (immediate || prefersReducedMotion()) {
    stopMotion(slide);
    slide.style.transform = transform;
    return Promise.resolve();
  }

  // Motion caches the last animated transform, so start from the slide's real position.
  const keyframes = from ? [from, transform] : transform;
  const controls = motionTo(slide, { transform: keyframes }, { duration: 0.7, ease: EASE });
  return Promise.resolve(controls.finished).catch(() => {});
}

function animateFromInstant(slide, position) {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve(setSlidePosition(slide, position)));
    });
  });
}

function initCarousel(root) {
  const slides = [...root.querySelectorAll(".panel-timeline__slide")];
  if (!slides.length) return () => {};

  const len = slides.length;
  let index = 0;

  // Signed distance from the active slide around the loop, e.g. -1 / 0 / 1 / 2 for four slides.
  const offsetOf = (i, from) => {
    let d = (i - from + len) % len;
    if (d > len / 2) d -= len;
    return d;
  };

  let busy = false;
  let queued = 0;

  const go = (next, dir = 0) => {
    const prevIndex = index;
    index = (next + len) % len;

    const moves = slides.map((slide, i) => {
      const pos = positionFor(offsetOf(i, index));

      if (!dir) return setSlidePosition(slide, pos ?? "far-right", { immediate: true });

      const prevOffset = offsetOf(i, prevIndex);
      const wasVisible = positionFor(prevOffset) !== null;

      if (pos) {
        if (wasVisible && offsetOf(i, index) === prevOffset - dir) {
          return setSlidePosition(slide, pos);
        }
        setSlidePosition(slide, dir > 0 ? "far-right" : "far-left", { immediate: true });
        return animateFromInstant(slide, pos);
      }
      return setSlidePosition(slide, dir > 0 ? "far-left" : "far-right", { immediate: !wasVisible });
    });

    root.dataset.slide = String(index);
    return Promise.all(moves).then(() => {
      remeasureTimelineHalftones(root);
    });
  };

  const step = (dir) => {
    if (busy) {
      queued = dir;
      return;
    }
    busy = true;
    go(index + dir, dir).then(() => {
      busy = false;
      const pending = queued;
      queued = 0;
      if (pending) step(pending);
    });
  };

  const prev = root.querySelector("[data-timeline-prev]");
  const next = root.querySelector("[data-timeline-next]");
  const onPrev = () => step(-1);
  const onNext = () => step(1);
  const onKeydown = (event) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      onPrev();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      onNext();
    }
  };

  prev?.addEventListener("click", onPrev);
  next?.addEventListener("click", onNext);
  root.addEventListener("keydown", onKeydown);

  go(0);

  return () => {
    prev?.removeEventListener("click", onPrev);
    next?.removeEventListener("click", onNext);
    root.removeEventListener("keydown", onKeydown);
    delete root.dataset.timelineReady;
  };
}

export function initPanelTimeline(root) {
  const releases = [...root.querySelectorAll("[data-panel-timeline]")]
    .filter((el) => el.dataset.timelineReady !== "1")
    .map((el) => {
      el.dataset.timelineReady = "1";
      return initCarousel(el);
    });
  return () => {
    for (const release of releases) release();
  };
}