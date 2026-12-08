import { firstName } from "./names.js";
import { slugify } from "./slug.js";

const RANGES = [
  { id: "a-d", label: "A–D", from: "A", to: "D" },
  { id: "e-h", label: "E–H", from: "E", to: "H" },
  { id: "i-l", label: "I–L", from: "I", to: "L" },
  { id: "m-p", label: "M–P", from: "M", to: "P" },
  { id: "q-t", label: "Q–T", from: "Q", to: "T" },
  { id: "u-z", label: "U–Z", from: "U", to: "Z" },
];

function directoryLetter(name) {
  const parts = name.trim().split(/\s+/);
  const key = parts.length > 1 ? parts[parts.length - 1] : parts[0];
  return key[0]?.toUpperCase() ?? "";
}

function letterInRange(letter, from, to) {
  if (!letter) return false;
  return letter >= from && letter <= to;
}

function groupByLetter(names) {
  const map = new Map();
  for (const name of names) {
    const letter = directoryLetter(name);
    if (!letter) continue;
    if (!map.has(letter)) map.set(letter, []);
    map.get(letter).push(name);
  }
  for (const list of map.values()) {
    list.sort((a, b) => a.localeCompare(b));
  }
  return map;
}

function rangeHasNames(byLetter, range) {
  for (const [letter] of byLetter) {
    if (letterInRange(letter, range.from, range.to)) return true;
  }
  return false;
}

function lettersInRange(range) {
  const letters = [];
  for (let code = range.from.charCodeAt(0); code <= range.to.charCodeAt(0); code++) {
    letters.push(String.fromCharCode(code));
  }
  return letters;
}

function nameItemHtml(name, contributorSlugs) {
  const slug = slugify(name);
  const label = firstName(name);
  if (contributorSlugs?.has(slug)) {
    return `<li><a href="#/c/${slug}">${label}</a></li>`;
  }
  return `<li>${label}</li>`;
}

function listHtmlForRange(byLetter, range, contributorSlugs) {
  const letters = lettersInRange(range).filter((L) => byLetter.has(L));
  if (!letters.length) {
    return '<p class="panel-alumni__empty">—</p>';
  }

  const parts = [];
  for (const L of letters) {
    const names = byLetter
      .get(L)
      .map((name) => nameItemHtml(name, contributorSlugs))
      .join("");
    parts.push(`<section class="panel-alumni__group">
      <h3 class="panel-alumni__heading">${L}</h3>
      <ul class="panel-alumni__names">${names}</ul>
    </section>`);
  }
  return parts.join("");
}

const DEFAULT_INTRO =
  "Figma wouldn't be where it is today without some of the most talented people in the design world. We want to thank everyone who has been a part of making Figma what it is today.";

export function alumniWidgetHtml(color, title, names, contributors, intro = DEFAULT_INTRO) {
  const byLetter = groupByLetter(names);
  const rangesHtml = RANGES.map((range) => {
    const has = rangeHasNames(byLetter, range);
    const disabled = has ? "" : ' disabled aria-disabled="true"';
    return `<button type="button" class="panel-alumni__range" role="tab" data-range="${range.id}"${disabled}>${range.label}</button>`;
  }).join("");

  const namesAttr = JSON.stringify(names).replace(/"/g, "&quot;");
  const contributorsAttr = JSON.stringify(Object.keys(contributors ?? {})).replace(
    /"/g,
    "&quot;"
  );
  const defaultRange = RANGES.find((r) => rangeHasNames(byLetter, r))?.id ?? RANGES[0].id;
  const slugSet = new Set(Object.keys(contributors ?? {}));
  const initialRange = RANGES.find((r) => r.id === defaultRange) ?? RANGES[0];
  const initialList = listHtmlForRange(byLetter, initialRange, slugSet);

  return `<div class="panel-widget panel-widget--${color} panel-widget--alumni" data-panel-alumni data-alumni-names="${namesAttr}" data-contributor-slugs="${contributorsAttr}" data-default-range="${defaultRange}">
  <div class="panel-alumni">
    <p class="panel-section-title panel-alumni__title">${title}</p>
    <p class="panel-alumni__intro">${intro}</p>
    <div class="panel-alumni__index" role="tablist" aria-label="Name ranges">${rangesHtml}</div>
    <div class="panel-alumni__list" role="tabpanel"><div class="panel-alumni__columns">${initialList}</div></div>
  </div>
</div>`;
}

function setActiveRange(widget, rangeId) {
  const names = JSON.parse(widget.getAttribute("data-alumni-names"));
  const slugs = new Set(JSON.parse(widget.getAttribute("data-contributor-slugs") || "[]"));
  const byLetter = groupByLetter(names);
  const range = RANGES.find((r) => r.id === rangeId) ?? RANGES[0];
  const columns = widget.querySelector(".panel-alumni__columns");
  if (columns) columns.innerHTML = listHtmlForRange(byLetter, range, slugs);

  widget.querySelectorAll(".panel-alumni__range").forEach((btn) => {
    const on = btn.dataset.range === rangeId;
    btn.setAttribute("aria-selected", on ? "true" : "false");
  });
  widget.dataset.activeRange = rangeId;
}

export function initPanelAlumni(root) {
  root.querySelectorAll("[data-panel-alumni]").forEach((widget) => {
    const defaultRange = widget.dataset.defaultRange;
    if (defaultRange) setActiveRange(widget, defaultRange);

    widget.querySelector(".panel-alumni__index")?.addEventListener("click", (e) => {
      const btn = e.target.closest(".panel-alumni__range:not([disabled])");
      if (!btn) return;
      setActiveRange(widget, btn.dataset.range);
    });
  });
}