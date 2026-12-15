import { shortName } from "./names.js";
import { isTeamPhoto, personHref } from "./people.js";
import { publicUrl } from "./public-url.js";
import { thumbPath } from "./thumb-path.js";
import { escapeHtml } from "./html.js";

function personLink(name) {
  return `<a href="${personHref(name)}">${escapeHtml(shortName(name))}</a>`;
}

function renderPersonDetails(item, contributor, uploads) {
  const name = shortName(contributor?.name ?? item.by);
  const thumbs = uploads
    .map(
      (upload) => `
      <li>
        <a class="lightbox__thumb" href="#/i/${upload.id}" title="${escapeHtml(upload.title)}">
          <img src="${publicUrl(thumbPath(upload.image))}" alt="${escapeHtml(upload.title)}" draggable="false" />
        </a>
      </li>`
    )
    .join("");
  const uploaded = uploads.length
    ? `<ul class="lightbox__thumbs" aria-label="Uploaded">${thumbs}</ul>`
    : "";

  return `
    <div class="lightbox__meta">
      <h2 class="lightbox__line" id="lightbox-title" tabindex="-1">${escapeHtml(name)}</h2>
      <p class="lightbox__line">${escapeHtml(item.title)}</p>
      ${uploaded}
    </div>
  `;
}

export function renderItemDetails(item, contributor, uploads = []) {
  if (isTeamPhoto(item)) return renderPersonDetails(item, contributor, uploads);

  const credits =
    item.team && item.team.length
      ? `<p class="lightbox__line">Credits: ${item.team.map((name) => escapeHtml(shortName(name))).join(", ")}</p>`
      : "";
  const description = item.description
    ? `<p class="lightbox__line lightbox__description">“${escapeHtml(item.description)}”</p>`
    : "";

  return `
    <div class="lightbox__head">
      <h2 class="lightbox__line" id="lightbox-title" tabindex="-1">${escapeHtml(item.title)}</h2>
      ${description}
    </div>
    <div class="lightbox__meta">
      <p class="lightbox__line">
        Submitted by
        ${personLink(contributor?.name ?? item.by)}
      </p>
      ${credits}
    </div>
  `;
}

export function renderContributorPage(contributor, items, backLabel) {
  const avatar = contributor.avatar
    ? `<img class="contributor__avatar" src="${publicUrl(thumbPath(contributor.avatar))}" alt="" />`
    : `<div class="contributor__avatar contributor__avatar--placeholder" aria-hidden="true">${escapeHtml(contributor.name.charAt(0))}</div>`;

  const works = items.length
    ? items
        .map(
          (item) => `
        <li>
          <a class="contributor__work" href="#/i/${item.id}">
            <img src="${publicUrl(thumbPath(item.image))}" alt="" />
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
            <p class="contributor__name">${escapeHtml(shortName(contributor.name))}</p>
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
