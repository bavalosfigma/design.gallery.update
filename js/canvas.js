import { publicUrl } from "./public-url.js";
import { escapeHtml } from "./html.js";
import { shortName } from "./names.js";
import { isTeamPhoto, personHrefForSlug } from "./people.js";
import { slugify } from "./slug.js";
import { thumbPath } from "./thumb-path.js";
import { GRID_COLS, PIECE_GAP, layoutGrid, layoutPieces, relaxMeasured } from "./canvas-layout.js";
import { animate } from "motion";
import { playClick } from "./click.js";
import { EASE, motionTo, prefersReducedMotion, stopMotion } from "./motion-ui.js";
import { createZoom } from "./canvas-zoom.js";
import { layoutTimeline, drawTimeline } from "./canvas-timeline.js";

const DRAG_THRESHOLD = 6;
const GRID_MIN_CELL = 168;
const GRID_GAP = 8;
const SWAP_SHIFT = 24;
const SWAP_STAGGER = 0.025;
const SWAP_STAGGER_MAX = 0.3;
// A stalled request shouldn't leave the loader up forever.
const INTRO_LOAD_TIMEOUT = 20000;

export function createGalleryCanvas(
  root,
  { onOpenItem, onOpenPerson, onClear, onIntroReady, onIntroProgress, loadTimeout = INTRO_LOAD_TIMEOUT },
) {
  const world = root.querySelector(".canvas__world");
  const organizeBtn = root.querySelector(".canvas__organize");
  let pieces = [];
  let items = [];
  let organized = false;
  let panX = 0;
  let panY = 0;
  let scale = 1;
  let scatter = null;
  let timeline = null;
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
  let panFlight = null;
  let swallowClick = false;
  let userMoved = false;
  let refitToken = 0;
  let swapToken = 0;
  let collection = {};
  let hasRendered = false;
  const zoom = createZoom(root, {
    screen: screenSize,
    bounds: contentBounds,
    camera: () => ({ x: panX, y: panY, scale }),
    busy: () => tracking || root.closest(".app").matches("[inert], [data-section]"),
    allowZoom: () => !timeline && !collection.plain,
    cancelPan,
    set(next, x, y) {
      stopInertia();
      userMoved = true;
      scale = next;
      setPan(x, y);
    },
  });

  function syncTimelineMode() {
    root.classList.toggle("is-timeline", Boolean(timeline));
  }

  // The grid sizes to where the drawer will come to rest, not where it is mid-slide.
  // On mobile the open drawer covers the whole canvas, so the grid keeps its closed width.
  function restingViewWidth(view) {
    const shell = document.querySelector("#panel-shell");
    const app = shell?.closest(".app");
    if (!shell || !app) return view.width;
    const peek = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--panel-peek")) || 0;
    const open = !app.classList.contains("panel-closed");
    const overlay = matchMedia("(max-width: 760px)").matches;
    const covered = open && !overlay ? shell.offsetWidth : peek;
    return Math.max(0, view.width - covered);
  }

  function screenSize() {
    const view = root.getBoundingClientRect();
    if (organized || timeline) return { width: restingViewWidth(view), height: view.height };
    const panel = document.querySelector("#panel");
    let width = view.width;
    if (panel) {
      // While the intro holds the drawer off-screen, frame the wall as if it were open.
      const panelLeft = panel.closest(".app.is-intro:not(.panel-closed)")
        ? view.right - panel.offsetWidth
        : panel.getBoundingClientRect().left;
      width = Math.max(0, Math.min(view.right, panelLeft) - view.left);
    }
    return { width, height: view.height };
  }

  function viewSize() {
    const { width, height } = screenSize();
    return { width: width / scale, height: height / scale };
  }

  function contentBounds() {
    if (timeline) return timeline.bounds;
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
    const slopX = organized ? 0 : slop;
    return { minX: minX - slopX, minY: minY - slop, maxX: maxX + slopX, maxY: maxY + slop };
  }

  function panLimits() {
    const view = viewSize();
    const bounds = contentBounds();
    const pad = 36;
    const padX = organized ? 0 : pad;
    const padBottom = organized ? 72 : pad;
    let minX = view.width - padX - bounds.maxX;
    let maxX = padX - bounds.minX;
    let minY = view.height - padBottom - bounds.maxY;
    let maxY = pad - bounds.minY;
    if (minX > maxX) {
      const locked = (view.width - (bounds.maxX - bounds.minX)) / 2 - bounds.minX;
      minX = locked;
      maxX = locked;
    }
    if (minY > maxY) {
      const locked = (view.height - (bounds.maxY - bounds.minY)) / 2 - bounds.minY;
      minY = locked;
      maxY = locked;
    }
    return { minX, maxX, minY, maxY };
  }

  function clampPan(x, y) {
    const { minX, maxX, minY, maxY } = panLimits();
    return {
      x: Math.min(maxX, Math.max(minX, x)),
      y: Math.min(maxY, Math.max(minY, y)),
    };
  }

  function notifyCamera() {
    if (!root.inert) root.dispatchEvent(new Event("gallery-camera", { bubbles: true }));
  }

  function paint() {
    world.style.setProperty("--canvas-scale", scale);
    world.style.transform = `scale(${scale}) translate3d(${panX}px, ${panY}px, 0)`;
    notifyCamera();
  }

  function setPan(x, y) {
    const clamped = clampPan(x, y);
    panX = clamped.x;
    panY = clamped.y;
    paint();
  }

  function stopPanFlight() {
    panFlight?.stop();
    panFlight = null;
  }

  function stopInertia() {
    stopPanFlight();
    vx = 0;
    vy = 0;
  }

  function startInertia() {
    const speed = timeline ? Math.abs(vx) : Math.hypot(vx, vy);
    if (prefersReducedMotion() || speed <= 0.8) return;
    stopPanFlight();
    const limits = panLimits();
    const glideSpeed = 62.5;
    let x = panX;
    let y = panY;
    const glide = (origin, velocity, min, max, write) =>
      animate(origin, origin, {
        type: "inertia",
        velocity: velocity * glideSpeed,
        power: 0.15,
        timeConstant: 150,
        restDelta: 0.4,
        modifyTarget: (value) => Math.min(max, Math.max(min, value)),
        onUpdate: write,
      });
    const ax = glide(panX, vx, limits.minX, limits.maxX, (value) => {
      x = value;
      setPan(x, timeline ? panY : y);
    });
    if (timeline) {
      panFlight = { stop: () => ax.stop() };
      return;
    }
    const ay = glide(panY, vy, limits.minY, limits.maxY, (value) => {
      y = value;
      setPan(x, y);
    });
    panFlight = {
      stop() {
        ax.stop();
        ay.stop();
      },
    };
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
    const view = screenSize();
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
    if (shift > 0.5) setPan(panX + shift / scale, panY);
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

  function panToPiece(piece, tween) {
    const view = viewSize();
    const targetX = view.width / 2 - (piece.x + piece.w / 2);
    const targetY = view.height / 2 - (piece.y + piece.h / 2);
    const clamped = clampPan(targetX, targetY);
    if (!tween || prefersReducedMotion()) {
      stopInertia();
      setPan(clamped.x, clamped.y);
      return;
    }
    stopPanFlight();
    const state = { x: panX, y: panY };
    panFlight = animate(
      state,
      { x: clamped.x, y: clamped.y },
      {
        duration: 0.42,
        ease: (t) => 1 - (1 - t) ** 3,
        onUpdate: () => setPan(state.x, state.y),
      }
    );
  }

  function syncOrganizedPiece(el) {
    const media = el.querySelector(".piece__media");
    const img = media?.querySelector("img");
    if (media) {
      media.style.minHeight = "";
      media.style.height = "";
    }
    if (img) {
      img.style.width = "";
      img.style.height = "";
      img.style.transform = "";
    }
  }

  function applyPiece(el, piece, tween = false) {
    el.style.setProperty("--piece-z", String(piece.z || 1));
    const rot = piece.rot || 0;
    const transform = `translate3d(${Math.round(piece.x)}px, ${Math.round(piece.y)}px, 0) rotate(${rot}deg)`;
    const width = `${Math.round(piece.w)}px`;
    if (organized) {
      const boxHeight = `${Math.round(piece.h)}px`;
      stopMotion(el);
      syncOrganizedPiece(el);
      el.style.width = width;
      el.style.height = boxHeight;
      if (tween && !prefersReducedMotion()) {
        motionTo(el, { transform }, { duration: 0.52, ease: EASE });
      } else {
        el.style.transform = transform;
      }
      return;
    }

    syncOrganizedPiece(el);
    const nextHeight = "";
    if (!tween || prefersReducedMotion()) {
      stopMotion(el);
      el.style.width = width;
      el.style.height = nextHeight;
      el.style.transform = transform;
      return;
    }
    stopMotion(el);
    el.style.height = "";
    motionTo(el, { width, transform }, { duration: 0.52, ease: EASE });
  }

  function gridMetrics() {
    const view = viewSize();
    const fit = Math.floor((view.width + GRID_GAP) / (GRID_MIN_CELL + GRID_GAP));
    const cols = Math.max(1, Math.min(GRID_COLS, fit));
    const cellW = Math.floor((view.width - (cols - 1) * GRID_GAP) / cols);
    return { cellW, cellH: cellW, margin: 0, line: 0, gap: GRID_GAP, cols };
  }

  function bindPieces(laid) {
    const byId = new Map(items.map((item) => [item.id, item]));
    pieces = laid.pieces.map((piece) => ({ ...piece, item: byId.get(piece.id) }));
  }

  function pieceElements() {
    return [...world.querySelectorAll(".piece")];
  }

  function pieceById(id) {
    return pieces.find((entry) => entry.id === id);
  }

  function paintPieces(tween = false) {
    for (const el of pieceElements()) {
      stopMotion(el);
      const piece = pieceById(el.dataset.itemId);
      if (piece) applyPiece(el, piece, tween);
    }
  }

  function clearPieceHovers() {
    for (const img of world.querySelectorAll(".piece__media > img")) {
      stopMotion(img);
      img.style.transform = "";
    }
  }

  function syncOrganizeButton(tween = false) {
    root.classList.toggle("is-organized", organized);
    if (!organizeBtn) return;
    const wasOn = organizeBtn.getAttribute("aria-pressed") === "true";
    organizeBtn.setAttribute("aria-pressed", organized ? "true" : "false");
    const knob = organizeBtn.querySelector(".canvas__organize-knob");
    if (!knob) return;
    const keyframes = {
      x: organized ? 12 : 0,
      backgroundColor: organized ? "#000000" : "#bdbdbd",
    };
    if (!tween || wasOn === organized || prefersReducedMotion()) {
      stopMotion(knob);
      knob.style.transform = `translateX(${keyframes.x}px)`;
      knob.style.backgroundColor = keyframes.backgroundColor;
      return;
    }
    motionTo(knob, keyframes, { duration: 0.16, ease: "linear" });
  }

  function frameOrganized() {
    const rootBox = root.getBoundingClientRect();
    const header = document.querySelector("#site-header");
    const headerBottom = header ? header.getBoundingClientRect().bottom - rootBox.top : 0;
    setPan(0, headerBottom + 12);
  }

  function fitScatterHeights() {
    let changed = false;
    for (const piece of pieces) {
      const img = world.querySelector(`.piece[data-item-id="${CSS.escape(piece.id)}"] img`);
      if (!img || !(img.naturalWidth > 0)) continue;
      const next = Math.max(1, Math.round(piece.w * (img.naturalHeight / img.naturalWidth)));
      if (Math.abs(next - piece.h) > 1) {
        piece.h = next;
        changed = true;
      }
    }
    if (changed) relaxMeasured(pieces, PIECE_GAP, 160);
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
    if (token !== refitToken || userMoved || organized) return;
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

  function placeCollection({ animate = false, frame = "keep", layout } = {}) {
    if (!items.length) return;
    const tween = animate && !prefersReducedMotion();
    const onScreen = tween
      ? new Map(pieces.map((piece) => [piece.id, { x: (piece.x + panX) * scale, y: (piece.y + panY) * scale, w: piece.w * scale, rot: piece.rot || 0 }]))
      : null;
    // Preserve the original view when leaving an alternate layout.
    const resume = layout ?? (!organized && scatter);
    scale = resume ? resume.scale : 1;
    if (resume) {
      pieces = resume.pieces;
      userMoved = true;
    } else {
      bindPieces(organized ? layoutGrid(items, gridMetrics()) : layoutPieces(items, { maxHeight: collection.maxHeight }));
      if (!organized) fitScatterHeights();
    }
    syncOrganizeButton(animate);
    paintPieces(false);
    if (resume) setPan(resume.panX, resume.panY);
    else if (frame === "grid") frameOrganized();
    else if (frame === "scatter") frameAll();
    else setPan(panX, panY);
    if (onScreen) {
      tweenFromScreen(onScreen);
      root.dispatchEvent(new CustomEvent("gallery-layout-motion", { bubbles: true, detail: { duration: 520 } }));
    }
  }

  // The pan jumps to the new framing at once, so each piece starts from where it sat on screen
  // under the old pan rather than from its old world position.
  function tweenFromScreen(onScreen) {
    for (const el of pieceElements()) {
      const piece = pieceById(el.dataset.itemId);
      const start = onScreen.get(el.dataset.itemId);
      if (!piece || !start) continue;
      const from = `translate3d(${Math.round(start.x / scale - panX)}px, ${Math.round(start.y / scale - panY)}px, 0) rotate(${start.rot}deg)`;
      const to = `translate3d(${Math.round(piece.x)}px, ${Math.round(piece.y)}px, 0) rotate(${piece.rot || 0}deg)`;
      motionTo(
        el,
        { transform: [from, to], width: [`${Math.round(start.w / scale)}px`, `${Math.round(piece.w)}px`] },
        { duration: 0.52, ease: EASE }
      );
    }
  }

  function renderPieces(nextItems) {
    items = nextItems;
    let empty = root.querySelector(".canvas__empty");
    if (!items.length) {
      pieces = [];
      world.replaceChildren();
      if (!empty) {
        empty = document.createElement("div");
        empty.className = "canvas__empty";
        root.appendChild(empty);
      }
      const { image, alt = "", label = "Nothing in this section." } = collection.empty ?? {};
      const cutout = image
        ? `<img class="canvas__empty-image" src="${publicUrl(image)}" alt="${escapeHtml(alt)}" draggable="false" />`
        : "";
      empty.innerHTML = `${cutout}<p class="canvas__empty-label">${escapeHtml(label)}</p>`;
      empty.hidden = false;
      syncOrganizeButton();
      return;
    }
    if (empty) empty.hidden = true;

    const metrics = organized ? gridMetrics() : null;
    const laid = organized ? layoutGrid(items, metrics) : layoutPieces(items, { maxHeight: collection.maxHeight });
    bindPieces(laid);
    world.replaceChildren();

    const fragment = document.createDocumentFragment();
    for (const piece of pieces) {
      const item = piece.item;
      const personSlug = slugify(item.by);
      const el = document.createElement("article");
      el.className = "piece";
      el.dataset.itemId = item.id;
      el.tabIndex = 0;
      const teamPhoto = isTeamPhoto(item);
      el.setAttribute(
        "aria-label",
        teamPhoto
          ? `${shortName(item.by)}: ${item.title}. Activate to open.`
          : `${item.title}, submitted by ${shortName(item.by)}. Activate to open.`
      );
      const description = item.description
        ? `<p class="piece__desc">${escapeHtml(item.description)}</p>`
        : "";
      const mediaHeight = organized ? "" : ` style="min-height:${piece.h}px"`;
      el.innerHTML = `
        <div class="piece__media"${mediaHeight}>
          <img src="${publicUrl(thumbPath(item.image))}" alt="${escapeHtml(item.title)}" draggable="false" decoding="async" />
        </div>
        <div class="piece__caption">
          <p class="piece__title">${escapeHtml(item.title)}</p>
          ${description}
          <p class="piece__by">${teamPhoto ? "" : "Submitted by "}<a data-person="${personSlug}" href="${personHrefForSlug(personSlug)}" draggable="false">${escapeHtml(shortName(item.by))}</a></p>
        </div>
      `;
      applyPiece(el, piece);
      const img = el.querySelector("img");
      img.addEventListener("error", () => (img.src = publicUrl(item.image)), { once: true });
      el.addEventListener("pointerenter", () => {
        if (
          organized ||
          root.classList.contains("is-panning") ||
          el.classList.contains("is-landing") ||
          el.classList.contains("is-zoomed") ||
          !el.contains(img) ||
          prefersReducedMotion()
        ) {
          return;
        }
        motionTo(img, { scale: 1.05 }, { duration: 0.22, ease: [0.33, 1, 0.68, 1] });
      });
      el.addEventListener("pointerleave", () => {
        if (prefersReducedMotion() || el.classList.contains("is-zoomed") || !el.contains(img)) return;
        motionTo(img, { scale: 1 }, { duration: 0.22, ease: [0.33, 1, 0.68, 1] });
      });
      fragment.appendChild(el);
    }
    world.appendChild(fragment);
    syncOrganizeButton();
    syncSelection();
    if (organized) frameOrganized();
    else frameAll();

    const token = ++refitToken;
    userMoved = false;
    if (organized) return;
    const images = [...world.querySelectorAll(".piece__media > img")];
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

  // Pieces in view, ordered top-to-bottom then left-to-right so the stagger reads as a wave.
  function piecesInView() {
    const rootBox = root.getBoundingClientRect();
    const view = screenSize();
    const inView = [];
    for (const el of pieceElements()) {
      const box = el.getBoundingClientRect();
      const left = box.left - rootBox.left;
      const top = box.top - rootBox.top;
      if (left + box.width < 0 || top + box.height < 0 || left > view.width || top > view.height) continue;
      inView.push({ el, top, left });
    }
    inView.sort((a, b) => a.top - b.top || a.left - b.left);
    return inView.map((entry) => entry.el);
  }

  function pieceLayers(el) {
    return el.querySelectorAll(":scope > .piece__media, :scope > .piece__caption");
  }

  function swapDelay(index) {
    return Math.min(index * SWAP_STAGGER, SWAP_STAGGER_MAX);
  }

  function animatePiecesOut() {
    const runs = piecesInView().map((el, index) =>
      animate(
        pieceLayers(el),
        { opacity: 0, y: SWAP_SHIFT },
        { duration: 0.22, ease: [0.4, 0, 1, 1], delay: swapDelay(index) * 0.5 }
      )
    );
    return Promise.all(runs.map((run) => run.finished)).catch(() => {});
  }

  function hidePieces() {
    for (const el of pieceElements()) {
      for (const layer of pieceLayers(el)) {
        layer.style.opacity = "0";
        layer.style.transform = `translateY(${SWAP_SHIFT}px)`;
      }
    }
  }

  function animatePiecesIn() {
    const visible = new Set();
    const runs = piecesInView().map((el, index) => {
      visible.add(el);
      return animate(
        pieceLayers(el),
        { opacity: [0, 1], y: [SWAP_SHIFT, 0] },
        { duration: 0.46, ease: EASE, delay: swapDelay(index) }
      );
    });
    for (const el of pieceElements()) {
      if (visible.has(el)) continue;
      for (const layer of pieceLayers(el)) {
        layer.style.opacity = "";
        layer.style.transform = "";
      }
    }
    return Promise.all(runs.map((run) => run.finished)).catch(() => {});
  }

  function piecesLoaded(timeout) {
    const images = pieceElements()
      .map((el) => el.querySelector("img"))
      .filter(Boolean);
    let loaded = images.filter((img) => img.complete).length;
    onIntroProgress?.(loaded, images.length);
    const pending = images
      .filter((img) => !img.complete)
      .map(
        (img) =>
          new Promise((resolve) => {
            const settle = () => {
              loaded += 1;
              onIntroProgress?.(loaded, images.length);
              resolve();
            };
            img.addEventListener("load", settle, { once: true });
            img.addEventListener("error", settle, { once: true });
          })
      );
    const cap = new Promise((resolve) => setTimeout(resolve, timeout));
    return Promise.race([Promise.all(pending), cap]);
  }

  async function swapCollection(nextItems, options) {
    const token = ++swapToken;
    const intro = !hasRendered;
    const animated = !prefersReducedMotion();
    if (animated && !intro && pieceElements().length) {
      root.classList.add("is-swapping");
      await animatePiecesOut();
      if (token !== swapToken) return;
    }
    collection = options;
    organized = Boolean(options.organized);
    root.classList.toggle("is-plain", Boolean(options.plain));
    renderPieces(nextItems);
    hasRendered = true;
    root.classList.remove("is-swapping");
    if (intro) {
      if (animated) hidePieces();
      await piecesLoaded(loadTimeout);
      if (token !== swapToken) return;
      await onIntroReady?.();
    }
    if (!animated) return;
    await animatePiecesIn();
  }

  function toggleTimeline(animate = true) {
    if (!items.length || collection.plain) return;
    cancelInteraction();
    clearPieceHovers();
    refitToken += 1;
    if (timeline) {
      const { previous, line } = timeline;
      timeline = null;
      syncTimelineMode();
      line.remove();
      organized = previous.organized;
      placeCollection({ animate, layout: previous });
      return;
    }

    const aspects = new Map();
    for (const el of pieceElements()) {
      const img = el.querySelector("img");
      if (img?.naturalHeight) aspects.set(el.dataset.itemId, img.naturalWidth / img.naturalHeight);
    }
    timeline = layoutTimeline(items, aspects);
    timeline.previous = { organized, pieces, panX, panY, scale };
    timeline.line = drawTimeline(world, timeline);
    organized = false;
    syncTimelineMode();
    zoom.interrupt();
    const view = screenSize();
    const fit = Math.min(1.1, view.width / 410, Math.max(0.6, (view.height - 128) / 434));
    placeCollection({ animate, layout: { pieces: timeline.pieces, panX: 52, panY: 0, scale: fit } });
  }

  function setOrganized(next, animate = true) {
    if (timeline) toggleTimeline(false);
    if (next === organized) return;
    cancelInteraction();
    if (next) scatter = { pieces, panX, panY, scale };
    organized = next;
    refitToken += 1;
    userMoved = false;
    stopInertia();
    clearPieceHovers();
    if (!items.length) {
      syncOrganizeButton(animate);
      return;
    }
    placeCollection({ animate, frame: organized ? "grid" : "scatter" });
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
      playClick();
      openPiece(piece.dataset.itemId);
      return;
    }
    onClear();
  }

  function openPiece(id) {
    const item = pieceById(id)?.item;
    if (item && isTeamPhoto(item)) onOpenPerson(slugify(item.by));
    else onOpenItem(id);
  }

  organizeBtn?.addEventListener("click", () => {
    setOrganized(!organized);
  });

  function cancelPan() {
    tracking = false;
    root.classList.remove("is-panning");
    if (pointerId != null && root.hasPointerCapture(pointerId)) root.releasePointerCapture(pointerId);
    pointerId = null;
    stopInertia();
  }

  function cancelInteraction() {
    cancelPan();
    zoom.interrupt();
  }

  root.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || tracking || !event.isPrimary) return;
    swallowClick = false;
    if (event.target.closest(".canvas__organize, .canvas__mode, .canvas__filter-wrap, .canvas__keys")) return;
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
    // The grid scrolls with the wheel like a page; only touch drags it.
    if (organized && event.pointerType === "mouse") return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    if (!moved) {
      moved = true;
      userMoved = true;
      root.classList.add("is-panning");
      clearPieceHovers();
    }
    const now = performance.now();
    const dt = Math.max(8, now - lastT);
    vx = ((event.clientX - lastX) / dt) * 16 / scale;
    vy = timeline ? 0 : ((event.clientY - lastY) / dt) * 16 / scale;
    vx = Math.max(-70, Math.min(70, vx));
    if (!timeline) vy = Math.max(-70, Math.min(70, vy));
    lastX = event.clientX;
    lastY = event.clientY;
    lastT = now;
    if (timeline) setPan(panStartX + dx / scale, panY);
    else setPan(panStartX + dx / scale, panStartY + dy / scale);
  });

  function endPointer(event) {
    if (!tracking || (event.pointerId !== undefined && event.pointerId !== pointerId)) return;
    if (event.type !== "pointerup") {
      cancelPan();
      return;
    }
    tracking = false;
    pointerId = null;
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
  root.addEventListener("lostpointercapture", endPointer);

  root.addEventListener(
    "click",
    (event) => {
      if (!swallowClick || event.detail === 0) return;
      swallowClick = false;
      event.preventDefault();
      event.stopPropagation();
    },
    true
  );

  root.addEventListener("dragstart", (event) => event.preventDefault());

  root.addEventListener("focusin", (event) => {
    if (!timeline || !event.target.matches(".piece:focus-visible")) return;
    const piece = pieceById(event.target.dataset.itemId);
    if (piece && !isVisible(piece, 0)) panToPiece(piece, true);
  });

  root.addEventListener(
    "wheel",
    (event) => {
      if (timeline) {
        event.preventDefault();
        stopInertia();
        userMoved = true;
        const scroll = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? screenSize().width : 1;
        const delta = (event.deltaX + event.deltaY) * scroll;
        setPan(panX - delta / scale, panY);
        return;
      }
      if (zoom.wheel(event) || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      stopInertia();
      userMoved = true;
      setPan(panX - event.deltaX / scale, panY - event.deltaY / scale);
    },
    { passive: false }
  );

  root.addEventListener("keydown", (event) => {
    const piece = event.target.closest?.(".piece");
    if (!piece) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openPiece(piece.dataset.itemId);
    }
  });

  const resize = new ResizeObserver(() => {
    if (organized && items.length) {
      placeCollection({ animate: false, frame: userMoved ? "keep" : "grid" });
      return;
    }
    setPan(panX, panY);
    if (!userMoved) revealFromLeftEdge();
  });
  resize.observe(root);

  const drawer = new MutationObserver(() => {
    if (!organized || !items.length) return;
    if (pieces[0]?.w === gridMetrics().cellW) return;
    placeCollection({ animate: true, frame: "keep" });
  });
  const app = root.closest(".app");
  if (app) drawer.observe(app, { attributes: true, attributeFilter: ["class"] });

  return {
    cancelInteraction,
    toggleTimeline,
    isTimeline() { return Boolean(timeline); },
    setCollection(items, options = {}) {
      stopInertia();
      return swapCollection(items, options);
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
      if (timeline) setPan(panX + dx / scale, panY);
      else setPan(panX + dx / scale, panY + dy / scale);
    },
    toggleOrganized() {
      setOrganized(!organized);
    },
    setOrganized(next, { animate = true } = {}) {
      setOrganized(Boolean(next), animate);
    },
    getStudioSurface() {
      if (!pieces.length) return null;
      return {
        panX, panY, scale, space: timeline ? "timeline" : organized ? "grid-" + pieces[0].w : "scatter",
      };
    },
    isOrganized() {
      return organized;
    },
    destroy() {
      swapToken += 1;
      refitToken += 1;
      stopInertia();
      zoom.destroy();
      resize.disconnect();
      drawer.disconnect();
    },
  };
}
