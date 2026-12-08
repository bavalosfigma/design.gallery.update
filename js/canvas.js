import { firstName } from "./names.js";
import { publicUrl } from "./public-url.js";
import { slugify } from "./slug.js";
import { escapeHtml } from "./html.js";
import { PIECE_GAP, layoutPieces, relaxMeasured } from "./canvas-layout.js";

const DRAG_THRESHOLD = 6;
const CAPTION_ESTIMATE = 72;

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function createGalleryCanvas(root, { onOpenItem, onOpenPerson, onClear }) {
  const world = root.querySelector("#canvas-world");
  let pieces = [];
  let panX = 0;
  let panY = 0;
  let selectedId = null;
  let relatedIds = new Set();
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
  let inertiaId = 0;
  let swallowClick = false;
  let userMoved = false;
  let refitToken = 0;

  function viewSize() {
    const view = root.getBoundingClientRect();
    const panel = document.querySelector("#panel");
    let width = view.width;
    if (panel) {
      const panelBox = panel.getBoundingClientRect();
      width = Math.max(0, Math.min(view.right, panelBox.left) - view.left);
    }
    return { width, height: view.height };
  }

  function contentBounds() {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const piece of pieces) {
      minX = Math.min(minX, piece.x);
      minY = Math.min(minY, piece.y);
      maxX = Math.max(maxX, piece.x + piece.w);
      maxY = Math.max(maxY, piece.y + piece.h);
    }
    if (!pieces.length) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
    const slop = 72;
    return { minX: minX - slop, minY: minY - slop, maxX: maxX + slop, maxY: maxY + slop };
  }

  function clampPan(x, y) {
    const view = viewSize();
    const bounds = contentBounds();
    const pad = 36;
    let nextX = x;
    let nextY = y;

    const minX = view.width - pad - bounds.maxX;
    const maxX = pad - bounds.minX;
    const minY = view.height - pad - bounds.maxY;
    const maxY = pad - bounds.minY;

    if (minX > maxX) nextX = (view.width - (bounds.maxX - bounds.minX)) / 2 - bounds.minX;
    else nextX = Math.min(maxX, Math.max(minX, nextX));

    if (minY > maxY) nextY = (view.height - (bounds.maxY - bounds.minY)) / 2 - bounds.minY;
    else nextY = Math.min(maxY, Math.max(minY, nextY));

    return { x: nextX, y: nextY };
  }

  function paint() {
    world.style.transform = `translate3d(${panX}px, ${panY}px, 0)`;
  }

  function setPan(x, y) {
    const clamped = clampPan(x, y);
    panX = clamped.x;
    panY = clamped.y;
    paint();
  }

  function stopInertia() {
    if (inertiaId) cancelAnimationFrame(inertiaId);
    inertiaId = 0;
    vx = 0;
    vy = 0;
  }

  function startInertia() {
    if (prefersReducedMotion()) return;
    const step = () => {
      vx *= 0.9;
      vy *= 0.9;
      if (Math.hypot(vx, vy) < 0.35) {
        inertiaId = 0;
        return;
      }
      setPan(panX + vx, panY + vy);
      inertiaId = requestAnimationFrame(step);
    };
    inertiaId = requestAnimationFrame(step);
  }

  function frameAll() {
    const view = viewSize();
    const bounds = contentBounds();
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2;
    let focus = null;
    let best = Infinity;
    for (const piece of pieces) {
      const dx = piece.x + piece.w / 2 - cx;
      const dy = piece.y + piece.h / 2 - cy;
      const dist = dx * dx + dy * dy;
      if (dist < best) {
        best = dist;
        focus = piece;
      }
    }
    if (!focus) {
      setPan(0, 0);
      return;
    }
    setPan(view.width / 2 - (focus.x + focus.w / 2), view.height / 2 - (focus.y + focus.h / 2));
    revealFromLeftEdge();
  }

  // Nudge the framed wall right so a work sitting in view is not sliced
  // by the left edge. Pieces that only peek in from the top or bottom stay put.
  function revealFromLeftEdge() {
    const view = viewSize();
    const pad = 28;
    const rootBox = root.getBoundingClientRect();
    let shift = 0;
    for (const el of world.querySelectorAll(".piece")) {
      const box = el.getBoundingClientRect();
      const left = box.left - rootBox.left;
      const right = box.right - rootBox.left;
      const top = box.top - rootBox.top;
      const bottom = box.bottom - rootBox.top;
      const visibleH = Math.min(bottom, view.height) - Math.max(top, 0);
      if (visibleH < Math.min(box.height * 0.55, view.height * 0.22)) continue;
      if (left < pad && right > pad) shift = Math.max(shift, pad - left);
    }
    if (shift > 0.5) setPan(panX + shift, panY);
  }

  function pieceBox(piece) {
    return {
      left: panX + piece.x,
      top: panY + piece.y,
      right: panX + piece.x + piece.w,
      bottom: panY + piece.y + piece.h,
    };
  }

  function isVisible(piece, margin = 20) {
    const view = viewSize();
    const box = pieceBox(piece);
    return (
      box.left >= margin &&
      box.top >= margin &&
      box.right <= view.width - margin &&
      box.bottom <= view.height - margin
    );
  }

  function panToPiece(piece, animate) {
    const view = viewSize();
    const targetX = view.width / 2 - (piece.x + piece.w / 2);
    const targetY = view.height / 2 - (piece.y + piece.h / 2);
    const clamped = clampPan(targetX, targetY);
    if (!animate || prefersReducedMotion()) {
      setPan(clamped.x, clamped.y);
      return;
    }
    stopInertia();
    const fromX = panX;
    const fromY = panY;
    const start = performance.now();
    const duration = 420;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      setPan(fromX + (clamped.x - fromX) * eased, fromY + (clamped.y - fromY) * eased);
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function applyPiece(el, piece) {
    el.style.width = `${piece.w}px`;
    el.style.setProperty("--piece-z", String(piece.z || 1));
    const rot = piece.rot || 0;
    el.style.transform = `translate3d(${piece.x}px, ${piece.y}px, 0) rotate(${rot}deg)`;
  }

  function syncSelection() {
    root.classList.toggle("has-selection", Boolean(selectedId) || relatedIds.size > 0);
    for (const el of world.querySelectorAll(".piece")) {
      const id = el.dataset.itemId;
      const selected = id === selectedId;
      const related = relatedIds.has(id);
      el.classList.toggle("is-selected", selected);
      el.classList.toggle("is-related", related && !selected);
      if (selected) el.setAttribute("aria-current", "true");
      else el.removeAttribute("aria-current");
    }
  }

  function measureAndRefit(token) {
    if (token !== refitToken || userMoved) return;
    for (const media of world.querySelectorAll(".piece__media")) {
      media.style.minHeight = "";
    }
    let changed = false;
    for (const el of world.querySelectorAll(".piece")) {
      const piece = pieces.find((entry) => entry.id === el.dataset.itemId);
      if (!piece) continue;
      const height = el.offsetHeight;
      if (height > 0 && Math.abs(height - piece.h) > 8) {
        piece.h = height;
        changed = true;
      }
    }
    if (changed) {
      relaxMeasured(pieces, PIECE_GAP, 120);
      for (const el of world.querySelectorAll(".piece")) {
        const piece = pieces.find((entry) => entry.id === el.dataset.itemId);
        if (piece) applyPiece(el, piece);
      }
    }
    const focusId = selectedId || relatedIds.values().next().value;
    const focus = pieces.find((entry) => entry.id === focusId);
    if (focus) panToPiece(focus, false);
    else frameAll();
  }

  function renderPieces(items) {
    let empty = root.querySelector(".canvas__empty");
    if (!items.length) {
      pieces = [];
      world.replaceChildren();
      if (!empty) {
        empty = document.createElement("p");
        empty.className = "canvas__empty";
        empty.textContent = "Nothing in this section.";
        root.appendChild(empty);
      }
      empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;

    const laid = layoutPieces(items);
    const byId = new Map(items.map((item) => [item.id, item]));
    pieces = laid.pieces.map((piece) => ({ ...piece, item: byId.get(piece.id) }));
    world.replaceChildren();

    const fragment = document.createDocumentFragment();
    for (const piece of pieces) {
      const item = piece.item;
      const personSlug = slugify(item.by);
      const el = document.createElement("article");
      el.className = "piece";
      el.dataset.itemId = item.id;
      el.tabIndex = 0;
      el.setAttribute(
        "aria-label",
        `${item.title}, submitted by ${item.by}. Activate to open.`
      );
      const imageHeight = Math.max(80, piece.h - CAPTION_ESTIMATE);
      el.innerHTML = `
        <div class="piece__media" style="min-height:${imageHeight}px">
          <img src="${publicUrl(item.image)}" alt="${escapeHtml(item.title)}" draggable="false" decoding="async" />
        </div>
        <p class="piece__title">${escapeHtml(item.title)}</p>
        <p class="piece__by">Submitted by <a data-person="${personSlug}" href="#/c/${personSlug}" draggable="false">${escapeHtml(firstName(item.by))}</a></p>
      `;
      applyPiece(el, piece);
      fragment.appendChild(el);
    }
    world.appendChild(fragment);
    syncSelection();
    frameAll();

    const token = ++refitToken;
    userMoved = false;
    const images = [...world.querySelectorAll("img")];
    let pending = images.length;
    const finish = () => {
      pending -= 1;
      if (pending <= 0) measureAndRefit(token);
    };
    if (!images.length) return;
    for (const img of images) {
      if (img.complete) finish();
      else {
        img.addEventListener("load", finish, { once: true });
        img.addEventListener("error", finish, { once: true });
      }
    }
  }

  function activate(target) {
    if (!target || !root.contains(target)) {
      onClear();
      return;
    }
    const person = target.closest("[data-person]");
    if (person) {
      onOpenPerson(person.dataset.person);
      return;
    }
    const piece = target.closest("[data-item-id]");
    if (piece) {
      onOpenItem(piece.dataset.itemId);
      return;
    }
    onClear();
  }

  root.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    if (!root.contains(event.target)) return;
    tracking = true;
    moved = false;
    pointerId = event.pointerId;
    startX = lastX = event.clientX;
    startY = lastY = event.clientY;
    panStartX = panX;
    panStartY = panY;
    lastT = performance.now();
    vx = 0;
    vy = 0;
    stopInertia();
    root.setPointerCapture(event.pointerId);
  });

  root.addEventListener("pointermove", (event) => {
    if (!tracking || event.pointerId !== pointerId) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    if (!moved) {
      moved = true;
      userMoved = true;
      root.classList.add("is-panning");
    }
    const now = performance.now();
    const dt = Math.max(8, now - lastT);
    vx = ((event.clientX - lastX) / dt) * 16;
    vy = ((event.clientY - lastY) / dt) * 16;
    vx = Math.max(-70, Math.min(70, vx));
    vy = Math.max(-70, Math.min(70, vy));
    lastX = event.clientX;
    lastY = event.clientY;
    lastT = now;
    setPan(panStartX + dx, panStartY + dy);
  });

  function endPointer(event) {
    if (!tracking || (event.pointerId !== undefined && event.pointerId !== pointerId)) return;
    tracking = false;
    root.classList.remove("is-panning");
    if (root.hasPointerCapture?.(event.pointerId)) {
      root.releasePointerCapture(event.pointerId);
    }
    if (moved) {
      swallowClick = true;
      if (Math.hypot(vx, vy) > 0.8) startInertia();
      return;
    }
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    swallowClick = true;
    activate(hit);
  }

  root.addEventListener("pointerup", endPointer);
  root.addEventListener("pointercancel", endPointer);

  root.addEventListener(
    "click",
    (event) => {
      if (!swallowClick) return;
      swallowClick = false;
      event.preventDefault();
      event.stopPropagation();
    },
    true
  );

  root.addEventListener("dragstart", (event) => event.preventDefault());

  root.addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey) return;
      event.preventDefault();
      stopInertia();
      userMoved = true;
      setPan(panX - event.deltaX, panY - event.deltaY);
    },
    { passive: false }
  );

  root.addEventListener("keydown", (event) => {
    const piece = event.target.closest?.(".piece");
    if (!piece) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onOpenItem(piece.dataset.itemId);
    }
  });

  const resize = new ResizeObserver(() => {
    setPan(panX, panY);
    if (!userMoved) revealFromLeftEdge();
  });
  resize.observe(root);

  return {
    setCollection(items) {
      stopInertia();
      renderPieces(items);
    },
    setFocus({ selectedId: nextSelected = null, relatedIds: nextRelated = [], ensureVisible = false } = {}) {
      selectedId = nextSelected;
      relatedIds = new Set(nextRelated);
      syncSelection();
      if (!ensureVisible) return;
      const targetId = nextSelected || nextRelated[0];
      const piece = pieces.find((entry) => entry.id === targetId);
      if (piece && !isVisible(piece)) panToPiece(piece, true);
    },
    nudge(dx, dy) {
      userMoved = true;
      stopInertia();
      setPan(panX + dx, panY + dy);
    },
  };
}
