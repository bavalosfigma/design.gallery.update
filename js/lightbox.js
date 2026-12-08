import { publicUrl } from "./public-url.js";
import { renderItemDetails } from "./views.js";

const ZOOM_MS = 560;
const ZOOM = `${ZOOM_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function sourceImage(id) {
  return document.querySelector(
    `.piece[data-item-id="${CSS.escape(id)}"] .piece__media img`
  );
}

function clearZoomed() {
  for (const piece of document.querySelectorAll(".piece.is-zoomed")) {
    piece.classList.remove("is-zoomed");
  }
}

function boxOf(img) {
  if (!img) return null;
  const rect = img.getBoundingClientRect();
  if (rect.width > 8 && rect.height > 8) {
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  }
  return null;
}

function aspectOf(img, box) {
  if (img?.naturalWidth > 0 && img.naturalHeight > 0) return img.naturalWidth / img.naturalHeight;
  if (box?.width > 0 && box.height > 0) return box.width / box.height;
  return 4 / 3;
}

export function createLightbox(root, { onClose }) {
  const image = root.querySelector(".lightbox__image");
  const details = root.querySelector(".lightbox__details");
  const app = document.querySelector("#app");
  const header = document.querySelector("#site-header");

  let token = 0;
  let currentId = null;
  let phase = "closed";
  let hideTimer = 0;

  function setBackgroundInactive(inactive) {
    for (const el of [app, header]) {
      if (!el) continue;
      el.inert = inactive;
      if (inactive) el.setAttribute("aria-hidden", "true");
      else el.removeAttribute("aria-hidden");
    }
  }

  function focusables() {
    return [...root.querySelectorAll("a[href], button:not([disabled])")];
  }

  function fit(aspect) {
    const headerBottom = header?.getBoundingClientRect().bottom ?? 0;
    const topLimit = Math.max(28, headerBottom + 16);
    const infoHeight = details.getBoundingClientRect().height;
    const bottomLimit = infoHeight + 20 + 36;
    const maxW = Math.max(120, window.innerWidth - 80);
    const maxH = Math.max(80, window.innerHeight - topLimit - bottomLimit);
    const safeAspect = aspect > 0 ? aspect : 1;
    let width = maxW;
    let height = width / safeAspect;
    if (height > maxH) {
      height = maxH;
      width = height * safeAspect;
    }
    return {
      left: (window.innerWidth - width) / 2,
      top: topLimit + (maxH - height) / 2,
      width,
      height,
    };
  }

  function applyBox(box) {
    image.style.left = `${box.left}px`;
    image.style.top = `${box.top}px`;
    image.style.width = `${box.width}px`;
    image.style.height = `${box.height}px`;
  }

  function resetImage() {
    image.style.transition = "";
    image.style.transform = "";
    image.style.left = "";
    image.style.top = "";
    image.style.width = "";
    image.style.height = "";
  }

  function layoutBox() {
    const parsed = {
      left: parseFloat(image.style.left),
      top: parseFloat(image.style.top),
      width: parseFloat(image.style.width),
      height: parseFloat(image.style.height),
    };
    if ([parsed.left, parsed.top, parsed.width, parsed.height].every(Number.isFinite) && parsed.width > 0) {
      return parsed;
    }
    const rect = image.getBoundingClientRect();
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  }

  function zoomTransform(from, dest) {
    const scale = from.width / dest.width;
    const dx = from.left + from.width / 2 - (dest.left + dest.width / 2);
    const dy = from.top + from.height / 2 - (dest.top + dest.height / 2);
    return `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`;
  }

  function finishClose(my, id) {
    if (my !== token) return;
    window.clearTimeout(hideTimer);
    const restoreFocus = root.contains(document.activeElement);
    const followedLink = Boolean(document.activeElement?.closest?.("a[href]"));
    clearZoomed();
    root.classList.remove("is-open", "is-fade");
    root.hidden = true;
    resetImage();
    currentId = null;
    phase = "closed";
    setBackgroundInactive(false);
    if (restoreFocus && !followedLink && id) {
      document
        .querySelector(`.piece[data-item-id="${CSS.escape(id)}"]`)
        ?.focus({ preventScroll: true });
    }
  }

  function openFrom(item, my) {
    if (my !== token) return;
    const from = boxOf(sourceImage(item.id));
    const aspect = aspectOf(sourceImage(item.id) || image, from);
    const dest = fit(aspect);
    const motion = !prefersReducedMotion() && from;

    image.style.transition = "none";
    applyBox(dest);

    if (motion) {
      image.style.transform = zoomTransform(from, dest);
      clearZoomed();
      sourceImage(item.id)?.closest(".piece")?.classList.add("is-zoomed");
      void image.offsetWidth;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (my !== token) return;
          image.style.transition = `transform ${ZOOM}`;
          image.style.transform = "translate3d(0, 0, 0) scale(1)";
          root.classList.add("is-open");
          phase = "open";
        });
      });
      return;
    }

    image.style.transform = "translate3d(0, 0, 0) scale(1)";
    clearZoomed();
    if (from) sourceImage(item.id)?.closest(".piece")?.classList.add("is-zoomed");
    root.classList.add("is-open");
    phase = "open";
  }

  function show(item, contributor, backLabel) {
    if (currentId === item.id && phase === "open") return;
    const my = ++token;
    window.clearTimeout(hideTimer);

    currentId = item.id;
    phase = "opening";
    details.innerHTML = renderItemDetails(item, contributor, backLabel);
    root.setAttribute("aria-label", item.title);
    root.classList.remove("is-fade");

    const nextSrc = sourceImage(item.id)?.currentSrc || publicUrl(item.image);
    if (image.src !== nextSrc) image.src = nextSrc;

    root.hidden = false;
    setBackgroundInactive(true);

    const start = () => openFrom(item, my);
    if (image.complete && image.naturalWidth > 0) start();
    else {
      image.addEventListener("load", start, { once: true });
      image.addEventListener("error", start, { once: true });
    }

    root.querySelector("[data-back-link]")?.focus({ preventScroll: true });
  }

  function hide() {
    if (root.hidden || phase === "closed" || phase === "closing") return;
    const my = ++token;
    const id = currentId;
    if (!root.classList.contains("is-open")) {
      finishClose(my, id);
      return;
    }
    phase = "closing";
    root.classList.remove("is-open");

    const from = id ? boxOf(sourceImage(id)) : null;
    const dest = layoutBox();
    const motion = !prefersReducedMotion() && from && dest.width > 8;

    if (!motion) {
      if (!prefersReducedMotion() && !from) {
        root.classList.add("is-fade");
        image.style.transition = "opacity 320ms ease";
        hideTimer = window.setTimeout(() => finishClose(my, id), 360);
        return;
      }
      finishClose(my, id);
      return;
    }

    image.style.transition = `transform ${ZOOM}`;
    image.style.transform = zoomTransform(from, dest);
    hideTimer = window.setTimeout(() => finishClose(my, id), ZOOM_MS + 40);
  }

  function requestClose() {
    if (phase === "closing" || phase === "closed") return;
    onClose();
  }

  root.addEventListener("click", (event) => {
    if (event.target.closest("[data-back-link]")) {
      event.preventDefault();
      requestClose();
      return;
    }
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
    if (phase !== "open" || !currentId) return;
    const aspect = aspectOf(image, null);
    image.style.transition = "none";
    applyBox(fit(aspect));
    image.style.transform = "translate3d(0, 0, 0) scale(1)";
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
