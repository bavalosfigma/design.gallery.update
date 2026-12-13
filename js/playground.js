const INK = "#000000";
const MIN_WIDTH = 2;
const MAX_WIDTH = 16;
// How far the brush has to travel in one event (px) before it thins to MIN_WIDTH.
const THIN_SPEED = 40;
const WIDTH_EASE = 0.25;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function targetWidth(sample, distance) {
  if (sample.pointerType === "pen" && sample.pressure > 0) {
    return MIN_WIDTH + (MAX_WIDTH - MIN_WIDTH) * sample.pressure;
  }
  const t = clamp(distance / THIN_SPEED, 0, 1);
  return MAX_WIDTH - (MAX_WIDTH - MIN_WIDTH) * t;
}

export function initPlayground({ section }) {
  const surface = section.querySelector(".playground__surface");
  const clearBtn = section.querySelector(".playground__clear");
  const ctx = surface.getContext("2d");
  let stroke = null;

  // Resizing a canvas wipes it, so the old pixels are carried over through a copy.
  function fit() {
    const rect = surface.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = window.devicePixelRatio || 1;
    const width = Math.round(rect.width * dpr);
    const height = Math.round(rect.height * dpr);
    if (surface.width === width && surface.height === height) return;
    const copy = document.createElement("canvas");
    copy.width = surface.width;
    copy.height = surface.height;
    if (copy.width && copy.height) copy.getContext("2d").drawImage(surface, 0, 0);
    surface.width = width;
    surface.height = height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (copy.width && copy.height) ctx.drawImage(copy, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = INK;
    ctx.fillStyle = INK;
  }

  function point(event) {
    const rect = surface.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  surface.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    surface.setPointerCapture(event.pointerId);
    const start = point(event);
    const width = targetWidth(event, 0);
    stroke = { id: event.pointerId, last: start, mid: start, width };
    ctx.beginPath();
    ctx.arc(start.x, start.y, width / 2, 0, Math.PI * 2);
    ctx.fill();
  });

  // Each segment curves through the midpoints between samples, and its width eases toward a
  // speed-based target so the stroke swells and tapers like a loaded brush.
  surface.addEventListener("pointermove", (event) => {
    if (!stroke || event.pointerId !== stroke.id) return;
    const samples = event.getCoalescedEvents?.() ?? [event];
    for (const sample of samples) {
      const next = point(sample);
      const distance = Math.hypot(next.x - stroke.last.x, next.y - stroke.last.y);
      if (distance < 0.5) continue;
      const mid = { x: (stroke.last.x + next.x) / 2, y: (stroke.last.y + next.y) / 2 };
      stroke.width += (targetWidth(sample, distance) - stroke.width) * WIDTH_EASE;
      ctx.lineWidth = stroke.width;
      ctx.beginPath();
      ctx.moveTo(stroke.mid.x, stroke.mid.y);
      ctx.quadraticCurveTo(stroke.last.x, stroke.last.y, mid.x, mid.y);
      ctx.stroke();
      stroke.last = next;
      stroke.mid = mid;
    }
  });

  function endStroke(event) {
    if (stroke && event.pointerId === stroke.id) stroke = null;
  }
  surface.addEventListener("pointerup", endStroke);
  surface.addEventListener("pointercancel", endStroke);

  function clear() {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, surface.width, surface.height);
    ctx.restore();
  }

  clearBtn?.addEventListener("click", clear);

  new ResizeObserver(fit).observe(surface);

  return {
    open() {
      section.hidden = false;
      fit();
      clear();
    },
    close() {
      stroke = null;
      section.hidden = true;
    },
  };
}
