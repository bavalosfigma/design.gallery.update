import { onCursorChatStart, startScriptedChat } from "./scripted-chat.js";
import {
  addDesignerCursor, removeDesignerCursor, artworkProximity, NOTE_ENTER_RADIUS, NOTE_LEAVE_RADIUS,
} from "./canvas-cursor.js";
import { slugify } from "./slug.js";
import { shortName } from "./names.js";

export function addAuthorGuide(host, item, region = host, insight = item?.insight) {
  if (!host || !item) return;
  addDesignerCursor(host, {
    id: slugify(item.by), name: shortName(item.by), insight,
  }, region, host.querySelector(":scope > img") || host);
  return region.designerCursor;
}

const artworkFor = (work) => work?.querySelector(".piece__media, .contributor__thumb");
const LINGER_MS = 450;
const LINGER_RADIUS = 8;

export function createCollectionGuides(root, itemsById, { wall = false } = {}) {
  const workSelector = wall ? ".canvas__stage.is-active .piece[data-item-id]:not(.is-back, .is-held, .is-remote-held)" : "[data-item-id]:not([inert])";
  let active = null;
  let author = null;
  let focusedWork = null;
  let pointer = null;
  let frame = 0;
  let leaveTimer = 0;
  let linger = null;

  // The wall lends an individual piece to high-fives. A profile lends its current thumbnail.
  function region() { return wall ? active : root; }
  // A quiet hover can share a piece with an independent ambient visitor.
  function releaseAuthor() {
    if (author && region()?.designerCursor === author) removeDesignerCursor(region());
    author = null;
  }
  onCursorChatStart(releaseAuthor);

  function cancelLeave() {
    clearTimeout(leaveTimer);
    leaveTimer = 0;
  }

  function cancelLinger() {
    if (linger) clearTimeout(linger.timer);
    linger = null;
  }

  function clear() {
    cancelLeave();
    releaseAuthor();
    active = null;
  }

  function reset() {
    cancelLinger();
    pointer = null;
    focusedWork = null;
    cancelAnimationFrame(frame);
    frame = 0;
    clear();
  }

  function show(work, point, { speak = true, pinned = false } = {}) {
    cancelLinger();
    cancelLeave();
    // Remember even silent choices until the visitor actually leaves this work.
    if (active !== work) {
      clear();
      active = work;
      const item = itemsById.get(work.dataset.itemId);
      if (speak && startScriptedChat(item?.insight)) {
        author = addAuthorGuide(artworkFor(work), item, region());
      }
    }
    if (!speak && !author) {
      author = addAuthorGuide(artworkFor(work), itemsById.get(work.dataset.itemId), region(), "");
    }
    author?.enter(point);
    if (speak) author?.explain(point, { pinned });
    return region();
  }

  function waitForLinger(work) {
    if (linger?.work === work && Math.hypot(pointer.x - linger.x, pointer.y - linger.y) <= LINGER_RADIUS) {
      if (linger.ready) show(work, pointer);
      return;
    }
    cancelLinger();
    const candidate = { work, x: pointer.x, y: pointer.y, ready: false };
    linger = candidate;
    candidate.timer = setTimeout(() => {
      candidate.ready = true;
      schedule();
    }, LINGER_MS);
  }

  function visibleArea() {
    const viewport = wall ? root.querySelector(".studio-overlay") : root.closest(".panel");
    return (viewport || root).getBoundingClientRect();
  }

  function nearest(point, radius, target) {
    const area = visibleArea();
    let best = radius;
    let nearestWork = null;
    const hit = target?.closest(workSelector);
    if (hit && root.contains(hit) && itemsById.has(hit.dataset.itemId) &&
        artworkProximity(artworkFor(hit), point)?.distance === 0) return hit;

    for (const work of root.querySelectorAll(workSelector)) {
      if (!itemsById.has(work.dataset.itemId)) continue;
      const artwork = artworkFor(work);
      if (!artwork) continue;
      const box = artwork.getBoundingClientRect();
      if (box.width === 0 || box.height === 0 || box.bottom <= area.top || box.top >= area.bottom ||
          box.right <= area.left || box.left >= area.right) continue;
      if (point.x < box.left - best || point.x > box.right + best ||
          point.y < box.top - best || point.y > box.bottom + best) continue;
      const distance = artworkProximity(artwork, point)?.distance;
      if (distance <= best && (distance < best || work === hit || !nearestWork)) {
        nearestWork = work;
        best = distance;
      }
    }
    return nearestWork;
  }

  function update() {
    frame = 0;
    if (author?.field.hasAttribute("data-visiting")) return;
    if (focusedWork && !pointer) {
      const box = artworkFor(focusedWork)?.getBoundingClientRect();
      const area = visibleArea();
      if (box && box.bottom > area.top && box.top < area.bottom && box.right > area.left && box.left < area.right) {
        show(focusedWork, { x: box.left, y: box.top + box.height / 2 }, { pinned: true });
      }
      return;
    }
    if (!pointer) return;
    const target = document.elementFromPoint(pointer.x, pointer.y);
    if (!root.contains(target) || target.closest("[inert], [data-canvas-control]") ||
        target.closest(".is-panning, .is-revealing, .is-holding")) return reset();
    const work = nearest(pointer, NOTE_ENTER_RADIUS, target);
    if (work) {
      if (!wall || work === active) return show(work, pointer);
      if (active) clear();
      return waitForLinger(work);
    }
    cancelLinger();
    const home = author;
    if (!home) return clear();
    home.explain(pointer);
    if (artworkProximity(home.artwork, pointer)?.distance <= NOTE_LEAVE_RADIUS) cancelLeave();
    else if (!leaveTimer) leaveTimer = setTimeout(() => {
      leaveTimer = 0;
      if (!author?.field.hasAttribute("data-visiting")) clear();
    }, 170);
  }

  function schedule() {
    if ((pointer || focusedWork) && !frame) frame = requestAnimationFrame(update);
  }

  function follow(event) {
    if (!event.isPrimary || event.pointerType === "touch" || event.buttons) return;
    if (focusedWork) author?.dismiss();
    focusedWork = null;
    pointer = { x: event.clientX, y: event.clientY };
    schedule();
  }
  root.addEventListener("pointerover", follow, { passive: true });
  root.addEventListener("pointermove", follow, { passive: true });
  root.addEventListener("pointerleave", reset);
  root.addEventListener("pointerdown", reset, { passive: true });
  root.addEventListener("focusin", (event) => {
    const work = event.target.closest(workSelector);
    if (!work || !itemsById.has(work.dataset.itemId) || !event.target.matches(":focus-visible")) return;
    cancelLinger();
    pointer = null;
    focusedWork = work;
    schedule();
  });
  root.addEventListener("focusout", (event) => {
    if (focusedWork && !focusedWork.contains(event.relatedTarget)) reset();
  });
  root.addEventListener("keydown", (event) => { if (event.key === "Escape") reset(); });
  root.addEventListener("gallery-camera", () => {
    cancelLinger();
    schedule();
  });
  root.closest(".panel")?.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("blur", reset);
  document.addEventListener("visibilitychange", () => { if (document.hidden) reset(); });

  return {
    reset,
    refresh() {
      cancelLinger();
      if (focusedWork && (!focusedWork.isConnected || focusedWork.inert)) focusedWork = null;
      if (!active?.isConnected || active.inert) clear();
      schedule();
    },
    ensureGuideAt(x, y) {
      const point = { x, y };
      const work = nearest(point, Infinity);
      return work && show(work, point, { speak: false });
    },
  };
}
