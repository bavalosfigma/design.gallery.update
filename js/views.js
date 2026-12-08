import { firstName } from "./names.js";
import { publicUrl } from "./public-url.js";
import { slugify } from "./slug.js";
import { escapeHtml } from "./html.js";

export function renderItemDetails(item, contributor, backLabel) {
  const personSlug = slugify(item.by);
  const name = firstName(contributor?.name ?? item.by);
  const team =
    item.team && item.team.length
      ? `<p class="lightbox__line">Team: ${item.team.map((member) => escapeHtml(member)).join(", ")}</p>`
      : "";
  const description = item.description
    ? `<p class="lightbox__line">${escapeHtml(item.description)}</p>`
    : "";

  return `
    <button type="button" class="back-link" data-back-link>${escapeHtml(backLabel)}</button>
    <h2 class="lightbox__line" id="lightbox-title">${escapeHtml(item.title)}</h2>
    <p class="lightbox__line">
      Submitted by
      <a href="#/c/${personSlug}">${escapeHtml(name)}</a>
    </p>
    ${team}
    ${description}
  `;
}

export function renderContributorPage(contributor, items, backLabel) {
  const avatar = contributor.avatar
    ? `<img class="contributor__avatar" src="${publicUrl(contributor.avatar)}" alt="" />`
    : `<div class="contributor__avatar contributor__avatar--placeholder" aria-hidden="true">${escapeHtml(contributor.name.charAt(0))}</div>`;

  const works = items.length
    ? items
        .map(
          (item) => `
        <li>
          <a class="contributor__work" href="#/i/${item.id}">
            <img src="${publicUrl(item.image)}" alt="" />
            <span>
              <span class="contributor__work-title">${escapeHtml(item.title)}</span>
              <span class="contributor__work-meta">${escapeHtml(item.code ?? "")}</span>
            </span>
          </a>
        </li>`
        )
        .join("")
    : `<li><p class="contributor__empty">No uploads yet.</p></li>`;

  return `
    <article class="contributor">
      <button type="button" class="back-link" data-back-link>${escapeHtml(backLabel)}</button>
      <header class="contributor__header">
        <div class="contributor__profile">
          ${avatar}
          <div class="contributor__identity">
            <p class="contributor__name">${escapeHtml(contributor.name)}</p>
            <p class="contributor__role">${escapeHtml(contributor.role)}</p>
          </div>
        </div>
        <dl class="contributor__facts">
          <div class="contributor__fact">
            <dt class="contributor__fact-label">Lives in</dt>
            <dd class="contributor__fact-value">${escapeHtml(contributor.livesIn)}</dd>
          </div>
          <div class="contributor__fact">
            <dt class="contributor__fact-label">Currently Listening</dt>
            <dd class="contributor__fact-value">${escapeHtml(contributor.listening)}</dd>
          </div>
          <div class="contributor__fact">
            <dt class="contributor__fact-label">Favorite Movie</dt>
            <dd class="contributor__fact-value">${escapeHtml(contributor.favoriteMovie)}</dd>
          </div>
        </dl>
      </header>
      <section class="contributor__mentions">
        <h2 class="contributor__mentions-title">Uploaded</h2>
        <ul class="contributor__works">${works}</ul>
      </section>
    </article>
  `;
}
