import { onCursorChatStart, startScriptedChat } from "./scripted-chat.js";
import { playCloseClick } from "./click.js";
import { motionTo, prefersReducedMotion, stopMotion } from "./motion-ui.js";
import { publicUrl } from "./public-url.js";
import { renderItemDetails } from "./views.js";
import { artworkProximity, NOTE_ENTER_RADIUS } from "./canvas-cursor.js";
import { showArtworkVisitors, visitorReply } from "./artwork-visitors.js";

const ZOOM_MS = 0.56;
const EASE = [0.22, 1, 0.36, 1];
const REST = "translate3d(0px, 0px, 0) rotate(0deg) scale(1, 1)";

const landingClears = new WeakMap();

function sourceImage(id) {
  return document.querySelector(
    `.canvas__stage.is-active .piece[data-item-id="${CSS.escape(id)}"] .piece__media > img`
  );
}

function rotationOf(el) {
  if (!el) return 0;
  const transform = getComputedStyle(el).transform;
  if (!transform || transform === "none") return 0;
  const matrix = new DOMMatrix(transform);
  return (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI;
}

function visualScale(el) {
  const transform = getComputedStyle(el).transform;
  if (!transform || transform === "none") return { sx: 1, sy: 1 };
  const matrix = new DOMMatrix(transform);
  return {
    sx: Math.hypot(matrix.a, matrix.b) || 1,
    sy: Math.hypot(matrix.c, matrix.d) || 1,
  };
}

// The bitmap drawn inside the element, after object-fit. Grid cells letterbox
// the picture inside a shared frame; the zoom has to leave from that picture.
function paintedSize(img, elementW, elementH) {
  const fit = getComputedStyle(img).objectFit;
  const naturalW = img.naturalWidth;
  const naturalH = img.naturalHeight;
  const contain = fit === "contain" || fit === "scale-down";
  if (contain && naturalW > 0 && naturalH > 0 && elementW > 0 && elementH > 0) {
    const scale = Math.min(elementW / naturalW, elementH / naturalH);
    return { width: naturalW * scale, height: naturalH * scale };
  }
  return { width: elementW, height: elementH };
}

function sourcePose(img) {
  const piece = img.closest(".piece");
  if (!piece) return null;
  const rect = img.getBoundingClientRect();
  const scale = visualScale(img);
  const elementW = img.offsetWidth * scale.sx;
  const elementH = img.offsetHeight * scale.sy;
  if (elementW < 8 || elementH < 8 || rect.width < 8 || rect.height < 8) return null;
  const painted = paintedSize(img, elementW, elementH);
  const zoom = Number(piece.closest(".canvas__world").style.getPropertyValue("--canvas-scale")) || 1;
  return {
    cx: rect.left + rect.width / 2,
    cy: rect.top + rect.height / 2,
    width: painted.width * zoom,
    height: painted.height * zoom,
    rotation: rotationOf(piece),
  };
}

// Grid cells pad the picture and never upscale the thumbnail, so the landing
// size has to come from the padded box and the thumbnail's own pixels.
function slotPose(piece, img, thumb) {
  const media = piece.querySelector(".piece__media");
  if (!media) return null;
  const rect = media.getBoundingClientRect();
  const elementW = media.offsetWidth;
  const elementH = media.offsetHeight;
  if (elementW < 8 || elementH < 8 || rect.width < 8 || rect.height < 8) return null;
  const organized = Boolean(piece.closest(".canvas__stage.is-organized"));
  const zoom = Number(piece.closest(".canvas__world").style.getPropertyValue("--canvas-scale")) || 1;
  let width = elementW * zoom;
  let height = elementH * zoom;
  const naturalW = thumb?.width || img.naturalWidth;
  const naturalH = thumb?.height || img.naturalHeight;
  if (organized && naturalW > 0 && naturalH > 0) {
    const style = getComputedStyle(media);
    const boxW = media.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const boxH = media.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const scale = Math.min(1, boxW / naturalW, boxH / naturalH);
    width = naturalW * scale;
    height = naturalH * scale;
  }
  return {
    cx: rect.left + rect.width / 2,
    cy: rect.top + rect.height / 2,
    width,
    height,
    rotation: rotationOf(piece),
  };
}

function poseTransform(pose, dest) {
  const dx = pose.cx - (dest.left + dest.width / 2);
  const dy = pose.cy - (dest.top + dest.height / 2);
  const sx = pose.width / dest.width;
  const sy = pose.height / dest.height;
  return `translate3d(${dx}px, ${dy}px, 0) rotate(${pose.rotation}deg) scale(${sx}, ${sy})`;
}

function pairTransforms(from, to) {
  const left = !from || from === "none" ? REST : from;
  const right = !to || to === "none" ? REST : to;
  if (left.startsWith("matrix") === right.startsWith("matrix")) return [left, right];
  return [new DOMMatrix(left).toString(), new DOMMatrix(right).toString()];
}

function disarmLanding(piece) {
  if (!piece) return;
  const clear = landingClears.get(piece);
  if (clear) {
    piece.removeEventListener("pointerleave", clear);
    window.removeEventListener("pointermove", clear, true);
    landingClears.delete(piece);
  }
  piece.classList.remove("is-landing");
}

function armLanding(piece) {
  disarmLanding(piece);
  piece.classList.add("is-landing");
  const clear = (event) => {
    if (event.type === "pointerleave" || !piece.contains(event.target)) disarmLanding(piece);
  };
  landingClears.set(piece, clear);
  piece.addEventListener("pointerleave", clear);
  window.addEventListener("pointermove", clear, true);
}

export function createLightbox(root, { onClose, addGuide, removeGuide }) {
  const details = root.querySelector(".lightbox__details");
  const guideHost = root.querySelector(".lightbox__guide-host");
  const app = document.querySelector("#app");
  const header = document.querySelector("#site-header");

  let token = 0;
  let currentId = null;
  let currentItem = null;
  let removeVisitors = null;
  let phase = "closed";
  let parked = null;
  let activationPoint = null;

  function endVisit() {
    removeVisitors?.();
    removeVisitors = null;
    removeGuide?.(root);
    root.removeAttribute("aria-description");
  }
  onCursorChatStart(endVisit);

  // A quiet artwork still answers an explicit high five.
  document.addEventListener("studio-palm", () => {
    if (phase !== "open" || root.designerCursor) return;
    if (document.querySelector('.viewer-pointer[data-high-five-area="detail"][data-palm-raised]')) {
      addGuide?.(guideHost, currentItem, root, "");
    }
  });

  document.addEventListener("pointerdown", (event) => {
    activationPoint = { x: event.clientX, y: event.clientY };
  }, { capture: true, passive: true });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") activationPoint = null;
  }, true);

  function approach(point, pinned = false) {
    const home = root.designerCursor;
    if (phase !== "open" || !home || home.field.hasAttribute("data-visiting")) return;
    const near = artworkProximity(guideHost, point)?.distance <= NOTE_ENTER_RADIUS;
    if (pinned || near || home.field.hasAttribute("data-explaining")) home.explain(point, { pinned });
  }
  root.addEventListener("pointermove", (event) => {
    if (!event.isPrimary || event.pointerType === "touch" || event.buttons) return;
    const point = { x: event.clientX, y: event.clientY };
    if (phase === "opening") { activationPoint = point; return; }
    if (phase !== "open") return;
    if (event.target.closest(".lightbox__details")) root.designerCursor?.dismiss();
    else approach(point);
  }, { passive: true });
  root.addEventListener("pointerleave", () => root.designerCursor?.dismiss());
  root.addEventListener("click", (event) => {
    if (event.target.closest(".lightbox__image")) approach({ x: event.clientX, y: event.clientY }, true);
  });

  function setBackgroundInactive(inactive) {
    for (const el of [app, header]) {
      if (!el) continue;
      el.inert = inactive;
      if (inactive) el.setAttribute("aria-hidden", "true");
      else el.removeAttribute("aria-hidden");
    }
  }

  function chromeLayers() {
    return [
      [root.querySelector(".lightbox__scrim"), 0.42],
      [details, 0.24],
    ];
  }

  function snapChrome() {
    for (const [el] of chromeLayers()) {
      if (!el) continue;
      stopMotion(el);
      el.style.opacity = "0";
    }
  }

  function fadeChrome(open) {
    for (const [el, duration] of chromeLayers()) {
      if (!el) continue;
      const opacity = open ? 1 : 0;
      if (prefersReducedMotion()) {
        stopMotion(el);
        el.style.opacity = String(opacity);
        continue;
      }
      motionTo(el, { opacity }, { duration, ease: "easeOut" });
    }
  }

  function focusables() {
    return [...root.querySelectorAll("a[href], button:not([disabled])")];
  }

  function fit(aspect) {
    const pad = 40;
    const maxW = Math.max(120, window.innerWidth - pad * 2);
    const maxH = Math.max(80, Math.min(window.innerHeight * 0.6, window.innerHeight - pad * 2));
    const safeAspect = aspect > 0 ? aspect : 1;
    let width = maxW;
    let height = width / safeAspect;
    if (height > maxH) {
      height = maxH;
      width = height * safeAspect;
    }
    return {
      left: (window.innerWidth - width) / 2,
      top: (window.innerHeight - height) / 2,
      width,
      height,
    };
  }

  function applyBox(img, box) {
    for (const el of [img, guideHost]) {
      el.style.left = `${box.left}px`;
      el.style.top = `${box.top}px`;
      el.style.width = `${box.width}px`;
      el.style.height = `${box.height}px`;
    }
  }

  function layoutBox(img) {
    return {
      left: parseFloat(img.style.left),
      top: parseFloat(img.style.top),
      width: parseFloat(img.style.width),
      height: parseFloat(img.style.height),
    };
  }

  function restoreParked() {
    if (!parked) return;
    const { img, media, hold, piece, thumbSrc, fallback } = parked;
    parked = null;
    if (thumbSrc && img.src !== thumbSrc) img.src = thumbSrc;
    stopMotion(img);
    for (const anim of img.getAnimations()) anim.cancel();
    if (fallback || !media?.isConnected || !hold?.isConnected) {
      img.remove();
      piece?.classList.remove("is-zoomed");
      return;
    }
    piece.classList.remove("is-zoomed");
    img.classList.remove("lightbox__image");
    img.removeAttribute("style");
    media.replaceChild(img, hold);
    const restored = img;
    requestAnimationFrame(() => {
      if (!restored.isConnected || restored.classList.contains("lightbox__image")) return;
      restored.style.transform = "";
      restored.style.opacity = "";
    });
    armLanding(piece);
  }

  // Swapping back to an undecoded thumbnail paints one empty frame on landing.
  function warmThumb() {
    if (!parked?.thumbSrc || parked.thumbWarm) return;
    const loader = new Image();
    loader.src = parked.thumbSrc;
    parked.thumbWarm = loader.decode().catch(() => {});
  }

  function settleNow() {
    if (!parked) return;
    stopMotion(parked.img);
    restoreParked();
  }

  // The canvas shows a small thumbnail; swap in the original once it is decoded.
  function showFullSize(img, fullSrc) {
    const full = new URL(fullSrc, location.href).href;
    if (img.src === full) return;
    const loader = new Image();
    loader.src = full;
    loader
      .decode()
      .then(() => {
        if (parked?.img === img) img.src = full;
      })
      .catch(() => {});
  }

  function park(img, aspect, fullSrc) {
    const thumbSrc = img.src;
    const thumb = { width: img.naturalWidth, height: img.naturalHeight };
    const media = img.parentElement;
    const piece = img.closest(".piece");
    disarmLanding(piece);
    stopMotion(img);
    piece.classList.add("is-zoomed");
    const background = getComputedStyle(img).backgroundColor;
    const organized = Boolean(piece.closest(".canvas__stage.is-organized"));
    const hold = document.createElement("div");
    hold.className = "piece__hold";
    hold.setAttribute("aria-hidden", "true");
    if (organized) hold.style.cssText = "width:100%;height:100%;";
    else hold.style.height = `${img.offsetHeight}px`;
    media.replaceChild(hold, img);
    img.classList.add("lightbox__image");
    img.style.backgroundColor = background;
    root.insertBefore(img, details);
    parked = { img, media, hold, piece, aspect, thumbSrc, thumb, fallback: false };
    showFullSize(img, fullSrc);
    return img;
  }

  function fly(img, from, to, my, done) {
    const [start, end] = pairTransforms(from, to);
    img.style.transform = start;
    if (prefersReducedMotion()) {
      stopMotion(img);
      img.style.transform = end;
      done();
      return;
    }
    let settled = false;
    const finish = () => {
      if (settled || my !== token) return;
      settled = true;
      img.style.transform = end;
      done();
    };
    const controls = motionTo(img, { transform: [start, end] }, {
      duration: ZOOM_MS,
      ease: EASE,
      onComplete: finish,
    });
    controls.finished?.then(finish, () => {});
  }

  function place(img, dest, transform) {
    img.style.transition = "none";
    img.style.transformOrigin = "center center";
    img.style.objectFit = "fill";
    applyBox(img, dest);
    img.style.transform = transform;
  }

  function finishClose(my, id) {
    if (my !== token) return;
    const restoreFocus = root.contains(document.activeElement);
    const followedLink = Boolean(document.activeElement?.closest?.("a[href]"));
    restoreParked();
    guideHost.hidden = true;
    root.classList.remove("is-open", "is-fade");
    snapChrome();
    details.innerHTML = "";
    root.hidden = true;
    currentId = null;
    currentItem = null;
    phase = "closed";
    setBackgroundInactive(false);
    if (restoreFocus && !followedLink && id) {
      document
        .querySelector(`.canvas__stage.is-active .piece[data-item-id="${CSS.escape(id)}"]`)
        ?.focus({ preventScroll: true });
    }
  }

  function finishOpen() {
    if (phase === "open") return;
    phase = "open";
    // Keep the live presence layer available on every artwork.
    guideHost.hidden = false;
    if (startScriptedChat(currentItem.clickInsight)) {
      addGuide?.(guideHost, currentItem, root, currentItem.clickInsight);
      const description = [currentItem.clickInsight, visitorReply(currentItem)].filter(Boolean).join(" ");
      root.setAttribute("aria-description", description);
      const box = guideHost.getBoundingClientRect();
      const point = activationPoint ?? { x: box.left, y: box.top + box.height / 2 };
      root.designerCursor?.enter(point);
      approach(point, true);
      removeVisitors = showArtworkVisitors(guideHost, currentItem);
    }
    root.dispatchEvent(new Event("gallery-detail-ready"));
  }

  function openFrom(item, my) {
    if (my !== token) return;
    const source = sourceImage(item.id);
    if (source && !source.complete) {
      const retry = () => openFrom(item, my);
      source.addEventListener("load", retry, { once: true });
      source.addEventListener("error", retry, { once: true });
      return;
    }

    const pose = source ? sourcePose(source) : null;
    root.hidden = false;
    const aspect = pose
      ? pose.width / pose.height
      : item.width && item.height
        ? item.width / item.height
        : 4 / 3;
    const dest = fit(aspect);

    let img;
    if (source) {
      img = park(source, aspect, publicUrl(item.image));
    } else {
      img = document.createElement("img");
      img.className = "lightbox__image";
      img.alt = item.alt || item.title;
      img.draggable = false;
      img.src = publicUrl(item.image);
      root.insertBefore(img, details);
      parked = { img, media: null, hold: null, piece: null, aspect, fallback: true };
    }

    const from = pose ? poseTransform(pose, dest) : REST;
    const shouldFly = Boolean(pose) && !prefersReducedMotion();
    place(img, dest, shouldFly ? from : REST);
    root.classList.add("is-open");
    fadeChrome(true);
    setBackgroundInactive(true);

    if (!shouldFly) {
      finishOpen();
      return;
    }

    phase = "opening";
    fly(img, from, REST, my, () => {
      if (my !== token) return;
      finishOpen();
    });
  }

  function show(item, contributor, uploads = []) {
    if (currentId === item.id && parked && phase === "open") return;
    const my = ++token;

    if (currentId === item.id && parked?.img && (phase === "opening" || phase === "closing")) {
      phase = "opening";
      root.hidden = false;
      root.classList.add("is-open");
      fadeChrome(true);
      stopMotion(parked.img);
      parked.img.style.opacity = "";
      const from = getComputedStyle(parked.img).transform || REST;
      fly(parked.img, from, REST, my, () => {
        if (my !== token) return;
        finishOpen();
      });
      return;
    }

    settleNow();
    endVisit();
    currentId = item.id;
    currentItem = item;
    guideHost.dataset.studioArtwork = item.id;
    phase = "opening";
    guideHost.hidden = true;
    details.innerHTML = renderItemDetails(item, contributor, uploads);
    root.setAttribute("aria-label", item.title);
    root.classList.remove("is-fade");
    openFrom(item, my);
    root.querySelector("#lightbox-title")?.focus({ preventScroll: true });
  }

  function hide({ fade = false } = {}) {
    if (phase === "closed" || phase === "closing") return;
    endVisit();
    const my = ++token;
    const id = currentId;
    if (root.hidden || !parked?.img || !root.classList.contains("is-open")) {
      finishClose(my, id);
      return;
    }

    phase = "closing";
    guideHost.hidden = true;
    root.classList.remove("is-open");
    fadeChrome(false);
    warmThumb();

    const img = parked.img;
    if (fade) {
      if (prefersReducedMotion()) {
        finishClose(my, id);
        return;
      }
      let settled = false;
      const finish = () => {
        if (settled || my !== token) return;
        settled = true;
        finishClose(my, id);
      };
      const controls = motionTo(img, { opacity: 0 }, { duration: 0.32, ease: "easeOut", onComplete: finish });
      controls.finished?.then(finish, () => {});
      return;
    }

    const piece = parked.piece;
    const dest = layoutBox(img);
    const slot = piece ? slotPose(piece, img, parked.thumb) : null;
    const shouldFly =
      !prefersReducedMotion() &&
      slot &&
      Number.isFinite(dest.width) &&
      dest.width > 8;

    if (!shouldFly) {
      finishClose(my, id);
      return;
    }

    const from = getComputedStyle(img).transform || img.style.transform || REST;
    fly(img, from, poseTransform(slot, dest), my, () => finishClose(my, id));
  }

  function requestClose() {
    if (phase === "closing" || phase === "closed") return;
    playCloseClick();
    onClose();
  }

  root.addEventListener("click", (event) => {
    if (event.target.closest("[data-lightbox-close]")) requestClose();
  });

  root.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || root.hidden) return;
    const items = focusables();
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  window.addEventListener("resize", () => {
    if ((phase !== "open" && phase !== "opening") || !parked?.img || !parked.aspect) return;
    stopMotion(parked.img);
    for (const anim of parked.img.getAnimations()) anim.cancel();
    applyBox(parked.img, fit(parked.aspect));
    parked.img.style.transform = REST;
    if (phase === "opening") finishOpen();
  });

  return {
    show,
    hide,
    isVisible() {
      return !root.hidden;
    },
    isClosing() {
      return phase === "closing";
    },
  };
}
