import { escapeHtml } from "./html.js";
import { publicUrl } from "./public-url.js";
import { thumbPath } from "./thumb-path.js";
import { slugify } from "./slug.js";
import { personHrefForSlug } from "./people.js";
import { mountHalftoneImage } from "./panel-halftone.js";

function shortName(fullName) {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length < 2) return fullName.trim();
  return `${parts[0]} ${parts[parts.length - 1].charAt(0)}.`;
}

export function initTeamList({ section, people, contributorForSlug }) {
  const rows = section.querySelector(".team-list__rows");

  const entries = people
    .map((item) => {
      const slug = slugify(item.by);
      const contributor = contributorForSlug(slug);
      return {
        slug,
        name: shortName(item.by),
        role: contributor?.role ?? "—",
        livesIn: contributor?.livesIn ?? "—",
        image: publicUrl(thumbPath(contributor?.avatar || item.image)),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  rows.innerHTML = entries
    .map(
      (entry, index) => `
        <li>
          <a class="team-list__row" href="${personHrefForSlug(entry.slug)}" data-image="${escapeHtml(entry.image)}">
            <span class="team-list__index">${String(index + 1).padStart(2, "0")}</span>
            <span class="team-list__name">
              <span class="team-list__name-text">${escapeHtml(entry.name)}</span>
              <span class="team-list__avatar" aria-hidden="true"></span>
            </span>
            <span class="team-list__role">${escapeHtml(entry.role)}</span>
            <span class="team-list__place">${escapeHtml(entry.livesIn)}</span>
          </a>
        </li>`
    )
    .join("");

  // One halftone at a time: browsers cap the number of live WebGL contexts.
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

  return {
    setVisible(visible) {
      if (section.hidden === !visible) return;
      section.hidden = !visible;
      if (!visible) preview(null);
      else section.scrollTop = 0;
    },
  };
}
