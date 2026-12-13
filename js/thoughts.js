import { escapeHtml } from "./html.js";

const ARTICLES = [
  {
    id: "frames-all-the-way-down",
    kicker: "Essay · 6 min",
    title: "Frames all the way down: notes on designing the container before the content",
    byline: "Design Systems",
    body: [
      "Every product starts as a rectangle. Before there is a button, a headline, or a single pixel of brand color, there is a frame waiting to be filled. We spent a quarter studying how teams decide what that first rectangle should be, and the answer was almost never the one written in the brief.",
      "The strongest teams treated the container as a hypothesis. They drew it loosely, filled it with real words as early as possible, and let the content push back on the edges. The weakest treated the frame as a contract and spent weeks negotiating with it.",
      "What we learned is simple to say and hard to practice: the frame is a question, not an answer. Draw it lightly, then let the work tell you where the walls belong.",
    ],
  },
  {
    id: "the-quiet-hour",
    kicker: "Field notes · 4 min",
    title: "The quiet hour: why our best critiques happen after everyone stops presenting",
    byline: "Brand Studio",
    body: [
      "Critique has a rhythm. The first thirty minutes are performance: slides, rationale, carefully sequenced reveals. The useful part usually begins when the presenter sits down and the room goes quiet.",
      "We started protecting that silence on purpose. Ten minutes, no talking, everyone leaving comments directly on the canvas. The volume of feedback doubled, and the loudest voice in the room stopped deciding the outcome.",
      "The quiet hour is now a fixture on our calendar. It is the least glamorous ritual we have and, by a wide margin, the most productive.",
    ],
  },
  {
    id: "a-grid-is-a-promise",
    kicker: "Craft · 8 min",
    title: "A grid is a promise you make to the next person who opens the file",
    byline: "Product Design",
    body: [
      "Nobody admires a grid for its own sake. Its value shows up months later, when someone you have never met opens your file at eleven at night and can tell, at a glance, where the next thing should go.",
      "We audited two hundred files across the org and found that the ones with clear, boring, consistent grids were edited three times as often as the clever ones. Clarity invites collaboration. Cleverness invites a fresh start.",
      "So we made a small pledge: fewer columns, named spacing, and no exceptions without a note explaining why. It is less exciting than it sounds, which is exactly the point.",
    ],
  },
  {
    id: "color-we-almost-shipped",
    kicker: "Retrospective · 5 min",
    title: "The color we almost shipped, and what a single green taught us about restraint",
    byline: "Marketing Design",
    body: [
      "For three weeks the launch page was a vivid, unapologetic green. It tested well in isolation, looked heroic on a billboard mockup, and made every screenshot pop in the review deck.",
      "Then we put it next to the rest of the product. Suddenly everything else looked tired. The green was not wrong; it was lonely. A color system is a conversation, and we had given one voice a megaphone.",
      "We kept the green, but we gave it a job instead of a stage. It now marks the one moment on the page that matters most, and it works harder for being rare.",
    ],
  },
];

function cardHtml(article) {
  return `
    <li>
      <button type="button" class="thoughts__card" data-article="${article.id}">
        <span class="thoughts__kicker">${escapeHtml(article.kicker)}</span>
        <span class="thoughts__title">${escapeHtml(article.title)}</span>
        <span class="thoughts__byline">${escapeHtml(article.byline)}</span>
      </button>
    </li>`;
}

function articleHtml(article) {
  const paragraphs = article.body.map((text) => `<p>${escapeHtml(text)}</p>`).join("");
  return `
    <p class="article-drawer__kicker">${escapeHtml(article.kicker)}</p>
    <h2 class="article-drawer__title" id="article-drawer-title" tabindex="-1">${escapeHtml(article.title)}</h2>
    <p class="article-drawer__byline">${escapeHtml(article.byline)}</p>
    <div class="article-drawer__body">${paragraphs}</div>`;
}

export function initThoughts({ app, section, drawer }) {
  const list = section.querySelector(".thoughts__cards");
  const content = drawer.querySelector(".article-drawer__content");
  const closeBtn = drawer.querySelector(".article-drawer__close");
  let lastCard = null;

  list.innerHTML = ARTICLES.map(cardHtml).join("");

  function isArticleOpen() {
    return app.classList.contains("is-article-open");
  }

  function openArticle(id, card) {
    const article = ARTICLES.find((entry) => entry.id === id);
    if (!article) return;
    lastCard = card ?? null;
    content.innerHTML = articleHtml(article);
    drawer.scrollTop = 0;
    drawer.inert = false;
    drawer.setAttribute("aria-hidden", "false");
    app.classList.add("is-article-open");
    for (const el of list.querySelectorAll("[data-article]")) {
      el.setAttribute("aria-pressed", el.dataset.article === id ? "true" : "false");
    }
    content.querySelector("#article-drawer-title")?.focus({ preventScroll: true });
  }

  function closeArticle() {
    if (!isArticleOpen()) return;
    app.classList.remove("is-article-open");
    drawer.inert = true;
    drawer.setAttribute("aria-hidden", "true");
    for (const el of list.querySelectorAll("[data-article]")) el.setAttribute("aria-pressed", "false");
    lastCard?.focus({ preventScroll: true });
    lastCard = null;
  }

  function open() {
    section.hidden = false;
    section.scrollTop = 0;
  }

  function close() {
    closeArticle();
    section.hidden = true;
  }

  list.addEventListener("click", (event) => {
    const card = event.target.closest("[data-article]");
    if (!card) return;
    if (isArticleOpen() && card.getAttribute("aria-pressed") === "true") closeArticle();
    else openArticle(card.dataset.article, card);
  });

  closeBtn?.addEventListener("click", closeArticle);

  section.addEventListener("click", (event) => {
    if (isArticleOpen() && !event.target.closest("[data-article]")) closeArticle();
  });

  drawer.inert = true;

  return { open, close, isArticleOpen, closeArticle };
}
