import { escapeHtml } from "./html.js";
import { publicUrl } from "./public-url.js";
import { thumbPath } from "./thumb-path.js";
import { slugify } from "./slug.js";
import { personHrefForSlug } from "./people.js";
import { shortName } from "./names.js";
import { mountHalftoneImage } from "./panel-halftone.js";

const TILT_ANGLES = [-4, 3, -2, 2, -3, 4];

function hashSlug(slug) {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rebusImageForSlug(slug, uploadsBySlug, galleryWorks) {
  const uploads = uploadsBySlug.get(slug) ?? [];
  const pool = uploads.length ? uploads : galleryWorks;
  if (!pool.length) return null;
  const item = pool[hashSlug(slug) % pool.length];
  return publicUrl(thumbPath(item.image));
}

function tiltForSlug(slug) {
  return TILT_ANGLES[hashSlug(slug) % TILT_ANGLES.length];
}

export function initTeamList({ section, people, contributorForSlug, galleryWorks }) {
  const wall = section.querySelector(".team-list__wall");
  const rows = section.querySelector(".team-list__rows");

  const uploadsBySlug = new Map();
  for (const work of galleryWorks) {
    const slug = slugify(work.by);
    const list = uploadsBySlug.get(slug);
    if (list) list.push(work);
    else uploadsBySlug.set(slug, [work]);
  }

  const entries = [...people]
    .map((item) => {
      const slug = slugify(item.by);
      const contributor = contributorForSlug(slug);
      return {
        slug,
        name: item.by.trim(),
        short: shortName(item.by),
        role: contributor?.role ?? "—",
        livesIn: contributor?.livesIn ?? "—",
        image: publicUrl(thumbPath(contributor?.avatar || item.image)),
        wallImage: rebusImageForSlug(slug, uploadsBySlug, galleryWorks),
        wallTilt: tiltForSlug(slug),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  wall.innerHTML = entries
    .map((entry, index) => {
      const name = `<a class="team-list__name" href="${personHrefForSlug(entry.slug)}">${escapeHtml(entry.name)}</a>`;
      if (index >= entries.length - 1) return name;
      if (!entry.wallImage) return name;
      const photo = `<span class="team-list__inline-photo" style="--team-photo-tilt:${entry.wallTilt}deg" aria-hidden="true"><img src="${escapeHtml(entry.wallImage)}" alt="" decoding="async" draggable="false" /></span>`;
      return `${name}${photo}`;
    })
    .join("");

  rows.innerHTML = entries
    .map(
      (entry, index) => `
        <li>
          <a class="team-list__row" href="${personHrefForSlug(entry.slug)}" data-image="${escapeHtml(entry.image)}">
            <span class="team-list__index">${String(index + 1).padStart(2, "0")}</span>
            <span class="team-list__row-name">
              <span class="team-list__row-name-text">${escapeHtml(entry.short)}</span>
              <span class="team-list__avatar" aria-hidden="true"></span>
            </span>
            <span class="team-list__role">${escapeHtml(entry.role)}</span>
            <span class="team-list__place">${escapeHtml(entry.livesIn)}</span>
          </a>
        </li>`
    )
    .join("");

  let activeRow = null;
  let release = () => {};

  function preview(row) {
    if (row === activeRow) return;
    release();
    release = () => {};
    activeRow?.querySelector(".team-list__avatar")?.replaceChildren();
    activeRow = row;
    if (!row) return;
    const img = new Image();
    img.alt = "";
    img.decoding = "async";
    img.src = row.dataset.image;
    row.querySelector(".team-list__avatar").append(img);
    release = mountHalftoneImage(img);
  }

  rows.addEventListener("pointerover", (event) => {
    if (event.pointerType !== "mouse") return;
    preview(event.target.closest(".team-list__row"));
  });
  rows.addEventListener("pointerleave", () => preview(null));
  rows.addEventListener("focusin", (event) => preview(event.target.closest(".team-list__row")));
  rows.addEventListener("focusout", (event) => {
    if (!rows.contains(event.relatedTarget)) preview(null);
  });

  let mode = "wall";

  return {
    setMode(next) {
      mode = next;
      wall.hidden = next !== "wall";
      rows.hidden = next !== "table";
      section.dataset.teamListMode = next;
    },
    setVisible(visible) {
      if (section.hidden === !visible) return;
      section.hidden = !visible;
      if (!visible) {
        preview(null);
        return;
      }
      this.setMode(mode);
      section.scrollTop = 0;
    },
  };
}