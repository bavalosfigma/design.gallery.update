import "../css/tokens.css";
import "../css/layout.css";
import "../css/panel.css";
import "../css/canvas.css";
import "../css/views.css";
import "../css/gallery.css";
import "../css/lightbox.css";
import "../css/thoughts.css";
import "../css/playground.css";
import "../css/community.css";
import "../css/team-list.css";
import site from "../content/site.json";
import team from "../content/team.json";
import { slugify } from "./slug.js";
import { shortName } from "./names.js";
import { escapeHtml } from "./html.js";
import { publicUrl } from "./public-url.js";
import { renderContributorPage } from "./views.js";
import { isTeamPhoto, personHrefForSlug } from "./people.js";
import { createLightbox } from "./lightbox.js";
import { initPanelInfiniteScroll, syncPanelLoop } from "./panel-loop.js";
import { clockWidgetHtml, initPanelClocks } from "./panel-clock.js";
import { wireframesWidgetHtml, initPanelWireframes } from "./panel-wireframes.js";
import { alumniWidgetHtml, initPanelAlumni } from "./panel-alumni.js";
import { historyBlockHtml, initPanelHistory } from "./panel-history.js";
import { initPanelHistoryWireframe } from "./panel-history-wireframe.js";
import { initPanelMotion } from "./panel-motion.js";
import { initPanelDotmotion } from "./panel-dotmotion.js";
import { initPanelGlyph } from "./panel-glyph.js";
import { initPanelHalftone } from "./panel-halftone.js";
import { initPanelTimeline } from "./panel-timeline.js";
import { initCanvasStudio } from "./canvas-studio.js";
import { createCanvasStages } from "./canvas-stages.js";
import { initAgentation } from "./agentation.js";
import { initPanelMusic } from "./panel-music.js";
import { motionTo, prefersReducedMotion } from "./motion-ui.js";
import { initThoughts } from "./thoughts.js";
import { initPlayground } from "./playground.js";
import { initCommunity } from "./community.js";
import { listenForClicks, playClick, playCloseClick } from "./click.js";
import { syncPersonCanvasBackground } from "./person-backgrounds.js";
import { initTeamList } from "./team-list.js";

const LOADER_MIN_MS = 600;
const loaderShownAt = performance.now();
let loaderHidden = null;

function hideLoader() {
  if (loaderHidden) return loaderHidden;
  const loader = document.querySelector("#app-loader");
  if (!loader) return (loaderHidden = Promise.resolve());
  if (prefersReducedMotion()) {
    loader.remove();
    return (loaderHidden = Promise.resolve());
  }
  const wait = Math.max(0, LOADER_MIN_MS - (performance.now() - loaderShownAt));
  loaderHidden = new Promise((resolve) => setTimeout(resolve, wait))
    .then(() => motionTo(loader, { opacity: 0 }, { duration: 0.4, ease: "easeOut" }).finished)
    .catch(() => {})
    .then(() => loader.remove());
  return loaderHidden;
}

const app = document.querySelector("#app");
const panelShell = document.querySelector("#panel-shell");
const panelTab = document.querySelector(".panel-tab");
const panelClose = document.querySelector(".panel-close");
const panelRoot = document.querySelector("#panel");
const panelAbout = document.querySelector("#panel-about");
const panelRoute = document.querySelector("#panel-route");
const navRoot = document.querySelector("#nav");
const headerRoot = document.querySelector("#site-header");
const logoMark = document.querySelector(".site-logo__mark");

if (logoMark) logoMark.src = publicUrl("logo.svg");

function syncNavHeight() {
  if (!headerRoot) return;
  document.documentElement.style.setProperty(
    "--site-nav-height",
    `${headerRoot.getBoundingClientRect().height}px`
  );
}

if (headerRoot) {
  syncNavHeight();
  new ResizeObserver(syncNavHeight).observe(headerRoot);
}

const works = site.grid;
const allItems = [...works, ...team];
const itemsById = new Map(allItems.map((item) => [item.id, item]));
let wallCategory = "all";
let shownCategory = "";
let collectionShown = Promise.resolve();
let aboutScroll = null;
let stack = [];

function contributorForSlug(slug) {
  const profile = site.contributors[slug];
  if (profile) return profile;

  const match = allItems.find((item) => slugify(item.by) === slug);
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
  return {
    uploads: works.filter((item) => slugify(item.by) === slug),
    teamPhotos: team.filter((item) => slugify(item.by) === slug),
  };
}

function parseRoute() {
  const raw = location.hash.replace(/^#/, "").trim();
  const path = raw.startsWith("/") ? raw : `/${raw}`;
  const parts = path.split("/").filter(Boolean);

  if (parts[0] === "team" && parts[1]) return { name: "work", category: `${PERSON_PREFIX}${parts[1]}` };
  if (parts[0] === "team") return { name: "work", category: TEAM_SLUG };
  if (parts.length === 0 || parts[0] === "work") {
    const category = parts[1] ? normalizeCategorySlug(parts[1]) : "all";
    return { name: "work", category };
  }
  if (parts[0] === "i" && parts[1]) return { name: "item", id: parts[1] };
  if (parts[0] === "c" && parts[1]) return { name: "contributor", slug: parts[1] };
  return { name: "work", category: "all" };
}

const TEAM_SLUG = "team-photos";
const PERSON_PREFIX = "person:";

function personSlugFor(category) {
  return category?.startsWith(PERSON_PREFIX) ? category.slice(PERSON_PREFIX.length) : null;
}

function workHash() {
  if (wallCategory === TEAM_SLUG) return "#/team";
  const person = personSlugFor(wallCategory);
  if (person) return personHrefForSlug(person);
  return wallCategory === "all" ? "#/work" : `#/work/${wallCategory}`;
}

function isWallHash(hash) {
  return hash === "#/team" || hash.startsWith("#/work");
}

const FILTER_TAGS = new Set(["inspiration", "work", "play"]);
const FILTER_OPTIONS_EXPOSED = true;

function filterLabelForSlug(slug) {
  return site.categories?.find((entry) => entry.slug === slug)?.label ?? slug;
}

function normalizeCategorySlug(categorySlug) {
  if (categorySlug === "archive") return "inspiration";
  if (categorySlug === "team") return "play";
  if (categorySlug === "thoughts") return "all";
  return categorySlug;
}

function gridForCategory(categorySlug) {
  if (categorySlug === TEAM_SLUG) return team;
  const person = personSlugFor(categorySlug);
  if (person) return itemsForContributor(person).uploads;
  const slug = normalizeCategorySlug(categorySlug);
  if (slug === "all") return works;
  const category = site.categories?.find((entry) => entry.slug === slug);
  if (!category?.folder) return works;
  return works.filter((item) => item.folder === category.folder);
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
    const name = contributorForSlug(slug)?.name;
    return `← ${name ? shortName(name) : "Back"}`;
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
      if (widget.type === "wireframes") return wireframesWidgetHtml(widget.color);
      if (widget.type === "alumni") {
        return `<div class="panel-divider" aria-hidden="true"></div>${alumniWidgetHtml(
          widget.color,
          panel.alumni ?? [],
          site.contributors,
          panel.alumniIntro
        )}`;
      }
      return `<div class="panel-widget panel-widget--${escapeHtml(widget.color)}"></div>`;
    })
    .join("");

  const divider = `<div class="panel-divider" aria-hidden="true"></div>`;
  const history = historyBlockHtml(panel);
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
      ${heroTitle}
    </section>
    ${divider}
    <section class="panel-block panel-block--intro">
      <p>${escapeHtml(panel.intro)}</p>
    </section>
    ${divider}
    ${history}
    ${history ? divider : ""}
    <a class="panel-block panel-block--cta"${applyAttr}>
      <span class="panel-cta__label">${escapeHtml(panel.applyLabel)}</span>
    </a>
    ${divider}
    <div class="panel-widgets">${widgets}</div>
    ${divider}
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
  initPanelMotion(panelRoot);
  initPanelHalftone(panelRoot);
  initPanelTimeline(panelRoot);
}

function syncPanelTab(closed) {
  if (!panelTab) return;
  panelTab.setAttribute("aria-expanded", closed ? "false" : "true");
  panelTab.setAttribute("aria-label", closed ? "Open drawer" : "Close drawer");
}

function setPanelClosed(closed) {
  syncPanelTab(closed);
  if (panelShell) panelShell.style.transform = "";
  app.classList.toggle("panel-closed", closed);
}

function renderNav(activeCategory) {
  if (!navRoot) return;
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
  panelRoot.setAttribute("aria-label", "Panel");
  if (panelRoute) panelRoute.hidden = true;
  if (panelAbout) panelAbout.hidden = false;
  if (aboutScroll == null) syncPanelLoop(panelRoot);
  else panelRoot.scrollTop = aboutScroll;
}

function showRoute(html, label) {
  if (panelRoot.dataset.mode === "about") aboutScroll = panelRoot.scrollTop;
  panelRoot.dataset.mode = "route";
  panelRoot.setAttribute("aria-label", label);
  if (panelAbout) panelAbout.hidden = true;
  if (panelRoute) {
    panelRoute.hidden = false;
    panelRoute.replaceChildren();
  }
  panelRoot.scrollTop = 0;
}

function collectionOptions(category) {
  if (category === TEAM_SLUG) return { maxHeight: 300, plain: true };
  const person = personSlugFor(category);
  if (!person) return {};
  return { organized: true, empty: { label: "No uploads yet" } };
}

function leavePersonFilter() {
  playCloseClick();
  const index = stack.findLastIndex(isWallHash);
  const target = index >= 0 ? stack[index] : "#/team";
  stack = index >= 0 ? stack.slice(0, index + 1) : [target];
  if ((location.hash || "#/work") === target) renderRoute();
  else location.hash = target;
}

function closeLightbox() {
  const home = workHash();
  const index = stack.lastIndexOf(home);
  stack = index >= 0 ? stack.slice(0, index + 1) : [home];
  if ((location.hash || "#/work") === home) renderRoute();
  else location.hash = home;
}

const lightbox = createLightbox(document.querySelector("#lightbox"), {
  onClose: closeLightbox,
});

const canvas = createCanvasStages(document.querySelector("#canvas-stages"), {
  onOpenItem(id) {
    const next = `#/i/${id}`;
    if ((location.hash || "#/work") === next) return;
    location.hash = next;
  },
  onOpenPerson(slug) {
    const next = personHrefForSlug(slug);
    if ((location.hash || "#/work") === next) return;
    location.hash = next;
  },
  onClear() {
    const home = workHash();
    if ((location.hash || "#/work") !== home) location.hash = home;
  },
  onIntroReady: hideLoader,
});

const canvasRoot = document.querySelector("#canvas");
const timelineToggle = document.querySelector("#canvas-timeline-toggle");
const showCursors = initCanvasStudio(canvasRoot, canvas, itemsById, team);
const teamList = initTeamList({
  section: document.querySelector("#team-list"),
  people: team,
  contributorForSlug,
  galleryWorks: works,
});
/** @type {"photos" | "wall" | "table"} */
let teamLayout = "photos";
const TEAM_LAYOUT_CYCLE = ["photos", "wall", "table"];
window.addEventListener("blur", () => canvas.current?.cancelInteraction());

function onTeamWall() {
  return parseRoute().name === "work" && wallCategory === TEAM_SLUG && !personSlugFor(wallCategory);
}

function syncTeamLayout({ coverTransition = false } = {}) {
  const teamWall = onTeamWall();
  const listLayout = teamLayout === "wall" || teamLayout === "table";
  const showList = (teamWall && listLayout) || coverTransition;
  if (showList) teamList.setMode(teamLayout);
  teamList.setVisible(showList);
  if (teamWall) canvasRoot.dataset.teamLayout = teamLayout;
  else if (!coverTransition) delete canvasRoot.dataset.teamLayout;

  syncTeamLayoutKeybind();
}

function settleTeamLayoutAfterPersonNav() {
  teamList.setVisible(false);
  delete canvasRoot.dataset.teamLayout;
}

function toggleTeamLayout() {
  if (!onTeamWall()) return;
  const index = TEAM_LAYOUT_CYCLE.indexOf(teamLayout);
  teamLayout = TEAM_LAYOUT_CYCLE[(index + 1) % TEAM_LAYOUT_CYCLE.length];
  syncTeamLayout();
  showCursors(cursorRoomForRoute(parseRoute()));
}

function cursorRoomForRoute(route) {
  const person = personSlugFor(wallCategory);
  if (route.name !== "work" || person) return null;
  if (wallCategory === TEAM_SLUG && teamLayout !== "photos") return null;
  const category = site.categories?.find((entry) => entry.slug === wallCategory);
  return wallCategory === TEAM_SLUG ? TEAM_SLUG : category?.slug ?? "all";
}

function renderRoute() {
  const route = parseRoute();
  const previousCategory = wallCategory;
  if (route.name === "work") {
    const person = personSlugFor(route.category);
    if (person && !contributorForSlug(person)) {
      location.hash = "#/team";
      return;
    }
    wallCategory = route.category || "all";
    const inTeam = (slug) => slug === TEAM_SLUG || Boolean(personSlugFor(slug));
    if (wallCategory === TEAM_SLUG && !inTeam(previousCategory)) setPanelClosed(true);
  }

  const category = site.categories?.find((entry) => entry.slug === wallCategory);
  const person = personSlugFor(wallCategory);
  const catLabel =
    wallCategory === TEAM_SLUG
      ? "Team"
      : person
        ? shortName(contributorForSlug(person)?.name ?? "Team")
        : category?.label ?? "All";
  renderNav(wallCategory);
  syncModeNav();

  const coverTextLayoutExit =
    teamLayout !== "photos" && route.name === "work" && Boolean(personSlugFor(wallCategory));

  if (shownCategory !== wallCategory) {
    collectionShown = canvas.show(wallCategory, gridForCategory(wallCategory), collectionOptions(wallCategory));
    shownCategory = wallCategory;
  }

  if (coverTextLayoutExit) {
    syncTeamLayout({ coverTransition: true });
    collectionShown.finally(settleTeamLayoutAfterPersonNav);
  } else {
    syncTeamLayout();
  }
  showCursors(cursorRoomForRoute(route));

  if (route.name === "work") {
    document.title = wallCategory === "all" ? "Figma.Design — Gallery" : `Figma.Design — ${catLabel}`;
    canvas.setFocus({ selectedId: null, relatedIds: [] });
    lightbox.hide({ fade: wallCategory !== previousCategory });
    showAbout();
    syncCanvasFilterUi();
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
    setPanelClosed(true);
    const uploads = isTeamPhoto(item) ? itemsForContributor(slugify(item.by)).uploads : [];
    lightbox.show(item, contributor, uploads);
    syncCanvasFilterUi();
    return;
  }

  if (route.name === "contributor") {
    const contributor = contributorForSlug(route.slug);
    if (!contributor) {
      location.hash = workHash();
      return;
    }
    const { uploads, teamPhotos } = itemsForContributor(route.slug);
    document.title = `${shortName(contributor.name)} — Figma.Design`;
    canvas.setFocus({
      selectedId: null,
      relatedIds: [...uploads, ...teamPhotos].map((item) => item.id),
      ensureVisible: true,
    });
    lightbox.hide();
    showRoute(renderContributorPage(contributor, uploads, backLabel()), shortName(contributor.name));
    setPanelClosed(false);
  }
  syncCanvasFilterUi();
}

document.querySelector('.canvas__mode-btn[data-mode="gallery"]')?.addEventListener("click", () => {
  setPanelClosed(false);
});

panelTab?.addEventListener("click", () => {
  setPanelClosed(!app.classList.contains("panel-closed"));
});

panelClose?.addEventListener("click", () => {
  setPanelClosed(true);
});

panelRoute?.addEventListener("click", (event) => {
  if (!event.target.closest("[data-back-link]")) return;
  event.preventDefault();
  if (parseRoute().name === "contributor") playCloseClick();
  goBack();
});

const thoughts = initThoughts({
  app,
  section: document.querySelector("#thoughts"),
  drawer: document.querySelector("#article-drawer"),
});
const sections = {
  thoughts,
  playground: initPlayground({ section: document.querySelector("#playground") }),
  community: initCommunity({ section: document.querySelector("#community") }),
};

function openSection(name) {
  const next = sections[name];
  if (!next) return;
  closeSection();
  setPanelClosed(true);
  app.dataset.section = name;
  next.open();
  const chip = document.querySelector("#canvas-section-chip");
  const label = document.querySelector(`[data-more="${name}"]`)?.textContent ?? name;
  document.querySelector("#canvas-section-chip-label").textContent = label;
  chip.setAttribute("aria-label", `Close ${label}`);
  chip.hidden = false;
}

function closeSection() {
  const current = sections[app.dataset.section];
  if (!current) return;
  current.close();
  delete app.dataset.section;
  document.querySelector("#canvas-section-chip").hidden = true;
}

function leaveSection() {
  playCloseClick();
  closeSection();
  setPanelClosed(false);
  clearWallFilter({ sound: false });
}

document.querySelector("#canvas-section-chip").addEventListener("click", (event) => {
  event.stopPropagation();
  leaveSection();
});

function isSectionOpen() {
  return Boolean(sections[app.dataset.section]);
}

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !isSectionOpen()) return;
  event.stopImmediatePropagation();
  if (thoughts.isArticleOpen()) thoughts.closeArticle();
  else leaveSection();
});

window.addEventListener("hashchange", () => {
  canvas.current?.cancelInteraction();
  closeSection();
  syncStackFromBrowser();
  renderRoute();
});

window.addEventListener("keydown", (event) => {
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || !event.shiftKey) return;
  const node = event.target;
  if (node instanceof Element && node.closest("input, textarea, select, [contenteditable='true']")) return;

  if (event.code === "Digit1") {
    event.preventDefault();
    panelRoot.classList.toggle("is-grid");
  }

  if (event.code === "KeyO") {
    event.preventDefault();
    document.documentElement.classList.toggle("is-outlines");
  }

  if (event.code === "Digit2") {
    event.preventDefault();
    moreRevealed = !moreRevealed;
    syncCanvasFilterUi();
  }

  if (event.code === "Digit3") {
    event.preventDefault();
    document.documentElement.classList.toggle("is-custom-bg");
    syncPersonCanvasBackground();
  }

  if (event.code === "KeyA" && !lightbox.isVisible()) {
    event.preventDefault();
    canvas.toggleOrganized();
    syncTimelineToggle();
  }

  if (event.code === "KeyT" && !event.defaultPrevented && canToggleTimeline()) {
    event.preventDefault();
    toggleTimeline();
  }

  if (event.key === "?" && !lightbox.isVisible()) {
    event.preventDefault();
    setKeysOpen(!isKeysOpen());
  }
});

window.addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target.closest("input, textarea, select, [data-glyph], [data-wireframe]")) return;
  if (event.code === "Digit2" && !event.shiftKey && !lightbox.isVisible()) {
    const route = parseRoute();
    if (route.name === "work" && wallCategory === TEAM_SLUG && !personSlugFor(wallCategory) && !isSectionOpen()) {
      event.preventDefault();
      toggleTeamLayout();
      return;
    }
  }
  if (event.key === "Escape" && isKeysOpen()) {
    event.preventDefault();
    setKeysOpen(false);
    return;
  }
  const route = parseRoute();
  if (event.key === "Escape" && route.name !== "work" && !lightbox.isClosing()) {
    event.preventDefault();
    if (lightbox.isVisible()) {
      playCloseClick();
      closeLightbox();
    } else {
      if (route.name === "contributor") playCloseClick();
      goBack();
    }
    return;
  }
  if (event.key === "Escape" && personSlugFor(route.category) && !lightbox.isVisible() && !lightbox.isClosing()) {
    event.preventDefault();
    leavePersonFilter();
    return;
  }
  if (lightbox.isVisible()) return;
  const target = isSectionOpen() ? sections[app.dataset.section] : canvas;
  if (!target.nudge) return;
  const step = event.shiftKey ? 140 : 64;
  if (event.key === "ArrowLeft") {
    target.nudge(step, 0);
    event.preventDefault();
  } else if (event.key === "ArrowRight") {
    target.nudge(-step, 0);
    event.preventDefault();
  } else if (event.key === "ArrowUp") {
    target.nudge(0, step);
    event.preventDefault();
  } else if (event.key === "ArrowDown") {
    target.nudge(0, -step);
    event.preventDefault();
  }
});

if (!location.hash) {
  location.replace("#/work");
  stack = ["#/work"];
} else if (location.hash.startsWith("#/work") || location.hash.startsWith("#/team")) {
  stack = [location.hash];
} else {
  stack = ["#/work", location.hash];
}

function clearWallFilter({ sound = true } = {}) {
  if (sound) playCloseClick();
  setFilterMenuOpen(false, { sound: false });
  const hash = "#/work";
  if ((location.hash || "#/work") !== hash) location.hash = hash;
  else renderRoute();
}

function syncModeNav() {
  const mode = wallCategory === TEAM_SLUG || personSlugFor(wallCategory) ? "team" : "gallery";
  for (const link of document.querySelectorAll(".canvas__mode-btn[data-mode]")) {
    if (link.dataset.mode === mode) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}

function syncCanvasFilterUi() {
  syncTimelineToggle();
  const person = personSlugFor(wallCategory);
  const personChip = document.querySelector("#canvas-person-chip");
  const personChipLabel = document.querySelector("#canvas-person-chip-label");
  if (person) app.dataset.personPage = person;
  else delete app.dataset.personPage;
  syncPersonCanvasBackground();
  for (const link of document.querySelectorAll(".canvas__mode-btn[data-mode]")) {
    link.hidden = Boolean(person);
  }
  const more = document.querySelector("#canvas-more");
  if (more) {
    more.hidden = !moreRevealed || Boolean(person);
    if (more.hidden) {
      setMoreMenuOpen(false);
      closeSection();
    }
  }
  if (personChip && personChipLabel) {
    personChip.hidden = !person;
    if (person) {
      const name = shortName(contributorForSlug(person)?.name ?? person);
      personChipLabel.textContent = name;
      personChip.setAttribute("aria-label", `Remove ${name} filter`);
    }
  }

  const personInfo = document.querySelector("#canvas-person-info");
  if (personInfo) {
    personInfo.hidden = !person;
    const contributor = person ? contributorForSlug(person) : null;
    personInfo.innerHTML = contributor
      ? [
          ["Role", contributor.role],
          ["Lives in", contributor.livesIn],
          ["Currently Listening", contributor.listening],
          ["Favorite Movie", contributor.favoriteMovie],
        ]
          .map(
            ([label, value]) =>
              `<div class="canvas__person-fact"><dt>${label}</dt><dd>${escapeHtml(value ?? "—")}</dd></div>`
          )
          .join("")
      : "";
  }

  const wrap = document.querySelector(".canvas__filter-wrap");
  if (wrap) wrap.hidden = Boolean(person);
  const menu = document.querySelector("#canvas-filter-menu");
  const chip = document.querySelector("#canvas-filter-chip");
  const chipLabel = document.querySelector("#canvas-filter-chip-label");
  const toggle = document.querySelector("#canvas-filter-toggle");
  if (!menu || !chip || !chipLabel || !toggle) return;

  const filtered = FILTER_TAGS.has(wallCategory);
  chip.hidden = !filtered;
  if (FILTER_OPTIONS_EXPOSED) {
    toggle.hidden = true;
    menu.hidden = Boolean(person) || filtered;
  } else {
    toggle.hidden = filtered;
  }
  if (person && isFilterMenuOpen(menu)) setFilterMenuOpen(false, { sound: false });
  if (filtered) {
    const label = filterLabelForSlug(wallCategory);
    chipLabel.textContent = label;
    chip.setAttribute("aria-label", `Remove ${label} filter`);
  }
}

const FILTER_MENU_CLOSE_MS = 400;
let filterMenuCloseTimer = 0;

function isFilterMenuOpen(menu) {
  return !menu.hidden && !menu.classList.contains("is-closing");
}

function setFilterMenuOpen(open, { sound = true } = {}) {
  const menu = document.querySelector("#canvas-filter-menu");
  const toggle = document.querySelector("#canvas-filter-toggle");
  const icon = document.querySelector("#canvas-filter-icon");
  if (!menu || !toggle) return;
  if (FILTER_OPTIONS_EXPOSED) {
    const person = personSlugFor(wallCategory);
    const active = FILTER_TAGS.has(wallCategory);
    menu.hidden = Boolean(person) || active;
    toggle.setAttribute("aria-expanded", menu.hidden ? "false" : "true");
    return;
  }
  const wasOpen = isFilterMenuOpen(menu);
  if (wasOpen && !open && sound) playCloseClick();
  clearTimeout(filterMenuCloseTimer);
  if (open) {
    menu.classList.remove("is-closing");
    menu.hidden = false;
  } else if (wasOpen && !prefersReducedMotion()) {
    menu.classList.add("is-closing");
    filterMenuCloseTimer = setTimeout(() => {
      menu.hidden = true;
      menu.classList.remove("is-closing");
    }, FILTER_MENU_CLOSE_MS);
  } else {
    menu.hidden = true;
    menu.classList.remove("is-closing");
  }
  toggle.setAttribute("aria-expanded", open ? "true" : "false");
  if (icon) icon.textContent = open ? "−" : "+";
}

function initCanvasFilter() {
  const wrap = document.querySelector(".canvas__filter-wrap");
  const menu = document.querySelector("#canvas-filter-menu");
  const toggle = document.querySelector("#canvas-filter-toggle");
  const chip = document.querySelector("#canvas-filter-chip");
  if (!wrap || !menu || !toggle || !chip) return;

  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    const opening = !isFilterMenuOpen(menu);
    setFilterMenuOpen(opening, { sound: false });
    if (opening) playClick();
    else playCloseClick();
  });

  menu.addEventListener("click", (event) => {
    const tag = event.target.closest("[data-filter]");
    if (!tag) return;
    const slug = tag.dataset.filter;
    if (!FILTER_TAGS.has(slug)) return;
    const hash = `#/work/${slug}`;
    if ((location.hash || "#/work") !== hash) location.hash = hash;
    else renderRoute();
    if (!FILTER_OPTIONS_EXPOSED) setFilterMenuOpen(false, { sound: false });
  });

  chip.addEventListener("click", (event) => {
    event.stopPropagation();
    clearWallFilter();
  });

  document.querySelector("#canvas-person-chip")?.addEventListener("click", (event) => {
    event.stopPropagation();
    leavePersonFilter();
  });

  document.addEventListener("click", (event) => {
    if (FILTER_OPTIONS_EXPOSED) return;
    if (!isFilterMenuOpen(menu)) return;
    if (wrap.contains(event.target)) return;
    setFilterMenuOpen(false);
  });

  document.addEventListener("keydown", (event) => {
    if (FILTER_OPTIONS_EXPOSED) return;
    if (event.key === "Escape" && isFilterMenuOpen(menu)) setFilterMenuOpen(false);
  });

  syncCanvasFilterUi();
}

let moreRevealed = false;

function setMoreMenuOpen(open) {
  const menu = document.querySelector("#canvas-more-menu");
  const toggle = document.querySelector("#canvas-more-toggle");
  const icon = document.querySelector("#canvas-more-icon");
  if (!menu || !toggle) return;
  menu.hidden = !open;
  toggle.setAttribute("aria-expanded", open ? "true" : "false");
  if (icon) icon.textContent = open ? "−" : "+";
}

function initCanvasMore() {
  const wrap = document.querySelector("#canvas-more");
  const menu = document.querySelector("#canvas-more-menu");
  const toggle = document.querySelector("#canvas-more-toggle");
  if (!wrap || !menu || !toggle) return;

  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    setMoreMenuOpen(menu.hidden);
  });

  menu.addEventListener("click", (event) => {
    const item = event.target.closest("[data-more]");
    if (!item) return;
    setMoreMenuOpen(false);
    openSection(item.dataset.more);
  });

  for (const link of document.querySelectorAll(".canvas__mode-btn[data-mode]")) {
    link.addEventListener("click", closeSection);
  }

  document.addEventListener("click", (event) => {
    if (!menu.hidden && !wrap.contains(event.target)) setMoreMenuOpen(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !menu.hidden) setMoreMenuOpen(false);
  });
}

function isKeysOpen() {
  return document.querySelector("#canvas-keys-list")?.hidden === false;
}

function setKeysOpen(open, { sound = true } = {}) {
  const list = document.querySelector("#canvas-keys-list");
  const toggle = document.querySelector("#canvas-keys-toggle");
  if (!list || !toggle) return;
  const wasOpen = !list.hidden;
  if (wasOpen && !open && sound) playCloseClick();
  list.hidden = !open;
  toggle.setAttribute("aria-expanded", open ? "true" : "false");
}

function syncTimelineToggle() {
  timelineToggle.parentElement.hidden = wallCategory === TEAM_SLUG || Boolean(personSlugFor(wallCategory));
  timelineToggle.setAttribute("aria-pressed", String(Boolean(canvas.current?.isTimeline())));
}

function syncTeamLayoutKeybind() {
  const toggle = document.querySelector("#canvas-team-layout-toggle");
  if (!toggle) return;
  const teamWall = onTeamWall();
  toggle.parentElement.hidden = !teamWall;
  toggle.setAttribute("aria-pressed", teamWall && teamLayout !== "photos" ? "true" : "false");
}

function canToggleTimeline() {
  return !timelineToggle.parentElement.hidden && !isSectionOpen() && !lightbox.isVisible() &&
    !app.classList.contains("is-intro") && !app.inert;
}

function toggleTimeline() {
  canvas.current?.toggleTimeline();
  syncTimelineToggle();
  setKeysOpen(false, { sound: false });
}

function initCanvasKeys() {
  const wrap = document.querySelector(".canvas__keys");
  const toggle = document.querySelector("#canvas-keys-toggle");
  if (!wrap || !toggle) return;

  timelineToggle.addEventListener("click", () => {
    if (!canToggleTimeline()) return;
    toggleTimeline();
    toggle.focus({ preventScroll: true });
  });

  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    const opening = !isKeysOpen();
    setKeysOpen(opening, { sound: false });
    if (opening) playClick();
    else playCloseClick();
  });

  document.addEventListener(
    "pointerdown",
    (event) => {
      if (isKeysOpen() && !wrap.contains(event.target)) setKeysOpen(false);
    },
    true
  );
}

renderRoute();
collectionShown.finally(() => {
  hideLoader();
  app.classList.remove("is-intro");
});
initCanvasFilter();
initCanvasMore();
initCanvasKeys();
initPanelHistoryWireframe(panelRoot);
initPanelMusic(panelRoot);
initPanelDotmotion(panelRoot);
initPanelClocks(panelRoot);
initPanelHalftone(panelRoot);
initPanelTimeline(panelRoot);
const releaseGlyph = initPanelGlyph(panelRoot);
window.addEventListener("pagehide", releaseGlyph);
initAgentation();
listenForClicks();
