import site from "../content/site.json";
import { publicUrl } from "./public-url.js";
import { suppressNextPanelResizeAdjust } from "./panel-loop.js";
import { historyWireframeHtml, initPanelHistoryWireframe } from "./panel-history-wireframe.js";

function historyEntries() {
  return site.panel?.history ?? [];
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function figureHtml(entry) {
  const alt = escapeHtml(entry.alt ?? "");
  const desc = escapeHtml(entry.description ?? "");
  return `<figure class="history-figure">
    <div class="history-figure__media">
      <img class="history-figure__img" src="${escapeHtml(encodeURI(publicUrl(entry.image)))}" alt="${alt}" decoding="async" />
    </div>
    <figcaption class="history-figure__caption">${desc}</figcaption>
  </figure>`;
}

export function historyBlockHtml(panel) {
  const entries = panel.history ?? [];
  if (!entries.length) return "";

  const activeEntry = entries[entries.length - 1];
  const defaultYear = String(activeEntry.year);

  const navHtml = entries
    .map((entry) => {
      const year = String(entry.year);
      const selected = year === defaultYear;
      return `<button type="button" class="history-year" role="tab" data-year="${year}" aria-selected="${selected ? "true" : "false"}">${year}</button>`;
    })
    .join("");

  const intro = escapeHtml(
    panel.historyIntro ??
      "Since 2012, Figma has grown from a browser-based experiment into the platform where millions of designers and teams create together. These snapshots trace a few milestones along the way."
  );
  const introMarkup = intro
    ? `<p class="history-intro">${intro}</p>`
    : "";

  return `<section class="panel-block panel-block--history" data-panel-history data-active-year="${defaultYear}">
    <p class="history-title">History</p>
    ${introMarkup}
    ${historyWireframeHtml()}
    <div class="history-body">
      <div class="history-panel" role="tabpanel" aria-live="polite">${figureHtml(activeEntry)}</div>
    </div>
    <div class="history-nav" role="tablist" aria-label="History">${navHtml}</div>
  </section>`;
}

function updateHistoryBlock(block, year, entries) {
  const entry = entries.find((e) => String(e.year) === String(year));
  if (!entry) return;

  block.dataset.activeYear = String(year);

  block.querySelectorAll(".history-year").forEach((btn) => {
    const on = btn.dataset.year === String(year);
    btn.setAttribute("aria-selected", on ? "true" : "false");
  });

  const panel = block.querySelector(".history-panel");
  if (panel) panel.innerHTML = figureHtml(entry);

  const selectedBtn = block.querySelector(`.history-year[data-year="${year}"]`);
  scrollYearInStrip(selectedBtn);
}

function scrollYearInStrip(btn) {
  const nav = btn?.closest(".history-nav");
  if (!nav) return;
  const navRect = nav.getBoundingClientRect();
  const btnRect = btn.getBoundingClientRect();
  if (btnRect.left < navRect.left) nav.scrollLeft -= navRect.left - btnRect.left;
  else if (btnRect.right > navRect.right) nav.scrollLeft += btnRect.right - navRect.right;
}

function visibleYearButton(root, year) {
  const buttons = [...root.querySelectorAll(`.history-year[data-year="${year}"]`)];
  const rootRect = root.getBoundingClientRect();
  return (
    buttons.find((btn) => {
      const rect = btn.getBoundingClientRect();
      return rect.bottom > rootRect.top && rect.top < rootRect.bottom;
    }) ?? buttons.at(-1)
  );
}

function pinScrollAnchor(root, anchor, anchorTop) {
  if (!anchor || anchorTop == null) return;
  suppressNextPanelResizeAdjust();
  const drift = anchor.getBoundingClientRect().top - anchorTop;
  if (Math.abs(drift) > 1) root.scrollTop += drift;
}

function whenImagesSettle(root, callback) {
  const images = [...root.querySelectorAll(".history-figure__img")].filter((img) => !img.complete);
  if (!images.length) {
    callback();
    return;
  }
  let pending = images.length;
  const done = () => {
    pending -= 1;
    if (pending === 0) callback();
  };
  for (const img of images) {
    img.addEventListener("load", done, { once: true });
    img.addEventListener("error", done, { once: true });
  }
}

function applyHistoryYear(root, year) {
  const entries = historyEntries();
  const anchor = visibleYearButton(root, year);
  const anchorTop = anchor?.getBoundingClientRect().top ?? null;
  suppressNextPanelResizeAdjust();
  root.querySelectorAll("[data-panel-history]").forEach((block) => {
    updateHistoryBlock(block, year, entries);
  });
  pinScrollAnchor(root, anchor, anchorTop);
  whenImagesSettle(root, () => {
    requestAnimationFrame(() => pinScrollAnchor(root, anchor, anchorTop));
  });
}

function nextHistoryYear(currentYear) {
  const entries = historyEntries();
  if (!entries.length) return null;
  const idx = entries.findIndex((e) => String(e.year) === String(currentYear));
  const next = entries[(idx + 1) % entries.length];
  return String(next.year);
}

export function initPanelHistory(root) {
  initPanelHistoryWireframe(root);

  root.querySelectorAll("[data-panel-history]").forEach((block) => {
    const year = block.dataset.activeYear;
    scrollYearInStrip(block.querySelector(`.history-year[data-year="${year}"]`));
  });

  root.addEventListener("click", (e) => {
    const block = e.target.closest("[data-panel-history]");
    if (!block) return;

    const yearBtn = e.target.closest(".history-year");
    if (yearBtn) {
      applyHistoryYear(root, yearBtn.dataset.year);
      return;
    }

    if (e.target.closest(".history-figure__img, .history-panel")) {
      const year = nextHistoryYear(block.dataset.activeYear);
      if (year) applyHistoryYear(root, year);
    }
  });
}