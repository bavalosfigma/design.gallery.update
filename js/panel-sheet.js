import { mobileMedia } from "./breakpoints.js";

const DRAG_SLOP = 6;
const FLICK_SPEED = 0.5;
const SNAP_SHARE = 0.3;

function currentOffset(shell, axis) {
  const transform = getComputedStyle(shell).transform;
  if (!transform || transform === "none") return 0;
  const matrix = new DOMMatrix(transform);
  return axis === "y" ? matrix.m42 : matrix.m41;
}

/** Drag the mobile drawer from its handles and snap it open or closed on release. */
export function initPanelSheet({ app, shell, handles, axis, setClosed }) {
  if (!shell || !handles.length) return;

  const point = (event) => (axis === "y" ? event.clientY : event.clientX);
  const size = () => (axis === "y" ? shell.offsetHeight : shell.offsetWidth);
  const rest = () => parseFloat(getComputedStyle(shell).getPropertyValue("--drawer-rest")) || 0;
  const closedOffset = () => size() - rest();
  const place = (offset) => {
    shell.style.transform = axis === "y" ? `translateY(${offset}px)` : `translateX(${offset}px)`;
  };

  let drag = null;
  let swallowClick = false;

  const onDown = (event) => {
    if (!mobileMedia.matches || event.button !== 0) return;
    drag = {
      id: event.pointerId,
      origin: point(event),
      startOffset: currentOffset(shell, axis),
      startClosed: app.classList.contains("panel-closed"),
      offset: 0,
      lastPoint: point(event),
      lastTime: event.timeStamp,
      speed: 0,
      moved: false,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const onMove = (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const delta = point(event) - drag.origin;
    if (!drag.moved) {
      if (Math.abs(delta) < DRAG_SLOP) return;
      drag.moved = true;
      shell.style.transition = "none";
    }
    const dt = Math.max(1, event.timeStamp - drag.lastTime);
    drag.speed = (point(event) - drag.lastPoint) / dt;
    drag.lastPoint = point(event);
    drag.lastTime = event.timeStamp;
    drag.offset = Math.min(closedOffset(), Math.max(0, drag.startOffset + delta));
    place(drag.offset);
  };

  const onUp = (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const { moved, speed, startClosed, offset, startOffset } = drag;
    drag = null;
    if (!moved) return;
    swallowClick = true;

    const travelled = (offset - startOffset) / size();
    let closed = startClosed;
    if (speed > FLICK_SPEED) closed = true;
    else if (speed < -FLICK_SPEED) closed = false;
    else if (startClosed && travelled < -SNAP_SHARE) closed = false;
    else if (!startClosed && travelled > SNAP_SHARE) closed = true;

    shell.style.transition = "";
    void shell.offsetWidth;
    setClosed(closed);
  };

  for (const handle of handles) {
    handle.addEventListener("pointerdown", onDown);
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", onUp);
    handle.addEventListener(
      "click",
      (event) => {
        if (!swallowClick) return;
        swallowClick = false;
        event.stopImmediatePropagation();
        event.preventDefault();
      },
      true
    );
  }
}
