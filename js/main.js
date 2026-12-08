import "../css/tokens.css";
import "../css/layout.css";
import "../css/panel.css";
import "../css/canvas.css";
import "../css/views.css";
import "../css/gallery.css";
import "../css/lightbox.css";
import site from "../content/site.json";
import { slugify } from "./slug.js";
import { escapeHtml } from "./html.js";
import { publicUrl } from "./public-url.js";
import { renderContributorPage } from "./views.js";
import { createLightbox } from "./lightbox.js";
import { initPanelInfiniteScroll, syncPanelLoop } from "./panel-loop.js";
import { clockWidgetHtml, initPanelClocks } from "./panel-clock.js";
import { wireframesWidgetHtml, initPanelWireframes } from "./panel-wireframes.js";
import { alumniWidgetHtml, initPanelAlumni } from "./panel-alumni.js";
import { historyBlockHtml, initPanelHistory } from "./panel-history.js";
import { initPanelBouncingTitles } from "./panel-bouncing-titles.js";
import { createGalleryCanvas } from "./canvas.js";

const app = document.querySelector("#app");
const panelRoot = document.querySelector("#panel");
const panelAbout = document.querySelector("#panel-about");
const panelRoute = document.querySelector("#panel-route");
const navRoot = document.querySelector("#nav");
const headerRoot = document.querySelector("#site-header");
const logoMark = document.querySelector(".site-logo__mark");

if (logoMark) logoMark.src = publicUrl("logo.svg");

function syncNavHeight() {
  document.documentElement.style.setProperty(
    "--site-nav-height",
    `${headerRoot.getBoundingClientRect().height}px`
  );
}

syncNavHeight();
new ResizeObserver(syncNavHeight).observe(headerRoot);

const itemsById = new Map(site.grid.map((item) => [item.id, item]));
let wallCategory = "all";
let shownCategory = "";
let aboutScroll = null;
let stack = [];

function contributorForSlug(slug) {
  const profile = site.contributors[slug];
  if (profile) return profile;

  const match = site.grid.find((item) => slugify(item.by) === slug);
  if (!match) return null;

  return {
    name: match.by,
    role: "Designer",
    livesIn: "—",
    listening: "—",
    favoriteMovie: "—",
  };
}

function itemsForContributor(slug) {
  return site.grid.filter((item) => slugify(item.by) === slug);
}

function parseRoute() {
  const raw = location.hash.replace(/^#/, "").trim();
  const path = raw.startsWith("/") ? raw : `/${raw}`;
  const parts = path.split("/").filter(Boolean);

  if (parts.length === 0 || parts[0] === "work") {
    return { name: "work", category: parts[1] || "all" };
  }
  if (parts[0] === "i" && parts[1]) return { name: "item", id: parts[1] };
  if (parts[0] === "c" && parts[1]) return { name: "contributor", slug: parts[1] };
  return { name: "work", category: "all" };
}

function workHash() {
  return wallCategory === "all" ? "#/work" : `#/work/${wallCategory}`;
}

function gridForCategory(categorySlug) {
  if (categorySlug === "all") return site.grid;
  const category = site.categories?.find((entry) => entry.slug === categorySlug);
  if (!category?.folder) return site.grid;
  return site.grid.filter((item) => item.folder === category.folder);
}

function syncStackFromBrowser() {
  const hash = location.hash || "#/work";
  if (stack[stack.length - 1] === hash) return;
  const earlier = stack.lastIndexOf(hash);
  if (earlier >= 0) stack = stack.slice(0, earlier + 1);
  else stack.push(hash);
}

function backLabel() {
  const prev = stack[stack.length - 2] || "#/work";
  if (prev.startsWith("#/c/")) {
    const slug = prev.split("/")[2];
    return `← ${contributorForSlug(slug)?.name ?? "Back"}`;
  }
  if (prev.startsWith("#/i/")) return "← Back";
  return "← About";
}

function goBack() {
  if (stack.length > 1) stack.pop();
  const target = stack[stack.length - 1] || "#/work";
  if ((location.hash || "#/work") === target) renderRoute();
  else location.hash = target;
}

function panelSegmentHtml(panel, { includeApplyId } = {}) {
  const widgets = panel.widgets
    .map((widget) => {
      if (widget.type === "clock") return clockWidgetHtml(widget.color);
      if (widget.type === "wireframes") return wireframesWidgetHtml(widget.color, widget.label);
      if (widget.type === "alumni") {
        return alumniWidgetHtml(
          widget.color,
          panel.alumniTitle ?? "Alumni",
          panel.alumni ?? [],
          site.contributors,
          panel.alumniIntro
        );
      }
      const label = widget.label
        ? `<span class="panel-section-title">${escapeHtml(widget.label)}</span>`
        : "";
      return `<div class="panel-widget panel-widget--${escapeHtml(widget.color)}">${label}</div>`;
    })
    .join("");

  const applyAttr = includeApplyId ? ' href="#apply" id="apply"' : ' href="#apply"';
  const heroLines = String(panel.title)
    .split(/\.+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const heroTitle =
    heroLines.length >= 2
      ? `<h1 class="panel-hero-title">${heroLines
          .map((line) => `<span class="panel-hero-title__line">${escapeHtml(line)}</span>`)
          .join("")}</h1>`
      : `<h1 class="panel-hero-title">${escapeHtml(panel.title)}</h1>`;

  return `
    <section class="panel-block panel-block--hero">
      <h2 class="panel-section-title hero-label">${escapeHtml(panel.heroTitle ?? "Welcome")}</h2>
      ${heroTitle}
    </section>
    <section class="panel-block panel-block--intro">
      <h2 class="panel-section-title intro-label">${escapeHtml(panel.introLabel ?? "About")}</h2>
      <p>${escapeHtml(panel.intro)}</p>
    </section>
    ${historyBlockHtml(panel)}
    <a class="panel-block panel-block--cta"${applyAttr}>
      <span class="panel-cta__label">${escapeHtml(panel.applyLabel)}</span>
    </a>
    <div class="panel-widgets">${widgets}</div>
  `;
}

function renderPanel(panel) {
  const segment = panelSegmentHtml(panel, { includeApplyId: true });
  panelAbout.innerHTML = `
    <div class="panel__segments">
      <div class="panel__segment">${segment}</div>
      <div class="panel__segment" aria-hidden="true">${panelSegmentHtml(panel)}</div>
    </div>
  `;
  initPanelInfiniteScroll(panelRoot);
  initPanelClocks(panelRoot);
  initPanelWireframes(panelRoot);
  initPanelAlumni(panelRoot);
  initPanelHistory(panelRoot);
  initPanelBouncingTitles(panelRoot);
}

function renderNav(activeCategory) {
  const categories = site.categories ?? [{ slug: "all", label: "All" }];
  navRoot.innerHTML = categories
    .map((category) => {
      const href = category.slug === "all" ? "#/work" : `#/work/${category.slug}`;
      const current = category.slug === activeCategory ? ' aria-current="page"' : "";
      return `<li><a href="${href}"${current}>${escapeHtml(category.label)}</a></li>`;
    })
    .join("");
}

function showAbout() {
  panelRoot.dataset.mode = "about";
  panelRoot.setAttribute("aria-label", "About");
  panelRoute.hidden = true;
  panelAbout.hidden = false;
  if (aboutScroll == null) syncPanelLoop(panelRoot);
  else panelRoot.scrollTop = aboutScroll;
}

function showRoute(html, label) {
  if (panelRoot.dataset.mode === "about") aboutScroll = panelRoot.scrollTop;
  panelRoot.dataset.mode = "route";
  panelRoot.setAttribute("aria-label", label);
  panelAbout.hidden = true;
  panelRoute.hidden = false;
  panelRoute.innerHTML = html;
  panelRoot.scrollTop = 0;
}

const lightbox = createLightbox(document.querySelector("#lightbox"), {
  onClose() {
    goBack();
  },
});

const canvas = createGalleryCanvas(document.querySelector("#canvas"), {
  onOpenItem(id) {
    const next = `#/i/${id}`;
    if ((location.hash || "#/work") === next) return;
    location.hash = next;
  },
  onOpenPerson(slug) {
    const next = `#/c/${slug}`;
    if ((location.hash || "#/work") === next) return;
    location.hash = next;
  },
  onClear() {
    const home = workHash();
    if ((location.hash || "#/work") !== home) location.hash = home;
  },
});

function renderRoute() {
  const route = parseRoute();
  if (route.name === "work") wallCategory = route.category || "all";

  const category = site.categories?.find((entry) => entry.slug === wallCategory);
  const catLabel = category?.label ?? "All";
  renderNav(wallCategory);

  if (shownCategory !== wallCategory) {
    canvas.setCollection(gridForCategory(wallCategory));
    shownCategory = wallCategory;
  }

  if (route.name === "work") {
    document.title = wallCategory === "all" ? "Figma.Design — Gallery" : `Figma.Design — ${catLabel}`;
    canvas.setFocus({ selectedId: null, relatedIds: [] });
    lightbox.hide();
    showAbout();
    app.classList.remove("panel-closed");
    return;
  }

  if (route.name === "item") {
    const item = itemsById.get(route.id);
    if (!item) {
      location.hash = workHash();
      return;
    }
    const contributor = contributorForSlug(slugify(item.by));
    document.title = `${item.title} — Figma.Design`;
    if (panelRoot.dataset.mode === "about") aboutScroll = panelRoot.scrollTop;
    canvas.setFocus({ selectedId: item.id, relatedIds: [], ensureVisible: false });
    app.classList.add("panel-closed");
    lightbox.show(item, contributor, backLabel());
    return;
  }

  if (route.name === "contributor") {
    const contributor = contributorForSlug(route.slug);
    if (!contributor) {
      location.hash = workHash();
      return;
    }
    const items = itemsForContributor(route.slug);
    document.title = `${contributor.name} — Figma.Design`;
    canvas.setFocus({
      selectedId: null,
      relatedIds: items.map((item) => item.id),
      ensureVisible: true,
    });
    lightbox.hide();
    showRoute(renderContributorPage(contributor, items, backLabel()), contributor.name);
    app.classList.remove("panel-closed");
  }
}

renderPanel(site.panel);

panelRoute.addEventListener("click", (event) => {
  if (!event.target.closest("[data-back-link]")) return;
  event.preventDefault();
  goBack();
});

window.addEventListener("hashchange", () => {
  syncStackFromBrowser();
  renderRoute();
});

window.addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target.closest("input, textarea, select")) return;
  if (event.key === "Escape" && parseRoute().name !== "work" && !lightbox.isClosing()) {
    event.preventDefault();
    goBack();
    return;
  }
  if (lightbox.isVisible()) return;
  const step = event.shiftKey ? 140 : 64;
  if (event.key === "ArrowLeft") {
    canvas.nudge(step, 0);
    event.preventDefault();
  } else if (event.key === "ArrowRight") {
    canvas.nudge(-step, 0);
    event.preventDefault();
  } else if (event.key === "ArrowUp") {
    canvas.nudge(0, step);
    event.preventDefault();
  } else if (event.key === "ArrowDown") {
    canvas.nudge(0, -step);
    event.preventDefault();
  }
});

if (!location.hash) {
  location.replace("#/work");
  stack = ["#/work"];
} else if (location.hash.startsWith("#/work")) {
  stack = [location.hash];
} else {
  stack = ["#/work", location.hash];
}

renderRoute();
