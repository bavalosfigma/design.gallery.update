import site from "../content/site.json";
import { publicUrl } from "./public-url.js";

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
    <img class="history-figure__img" src="${escapeHtml(encodeURI(publicUrl(entry.image)))}" alt="${alt}" width="400" height="300" decoding="async" />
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

  const title = escapeHtml(panel.historyTitle ?? "History");
  const intro = escapeHtml(
    panel.historyIntro ??
      "Since 2012, Figma has grown from a browser-based experiment into the platform where millions of designers and teams create together. These snapshots trace a few milestones along the way."
  );
  const introMarkup = intro
    ? `<p class="history-intro">${intro}</p>`
    : "";

  return `<section class="panel-block panel-block--history" data-panel-history data-active-year="${defaultYear}">
    <h2 class="panel-section-title history-title">${title}</h2>
    ${introMarkup}
    <div class="history-body">
      <div class="history-panel" role="tabpanel" aria-live="polite">${figureHtml(activeEntry)}</div>
    </div>
    <div class="history-nav" role="tablist" aria-label="${title}">${navHtml}</div>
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
  selectedBtn?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
}

function applyHistoryYear(root, year) {
  const entries = historyEntries();
  root.querySelectorAll("[data-panel-history]").forEach((block) => {
    updateHistoryBlock(block, year, entries);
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
  root.querySelectorAll("[data-panel-history]").forEach((block) => {
    const year = block.dataset.activeYear;
    block
      .querySelector(`.history-year[data-year="${year}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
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