import { playClick, playCloseClick } from "./click.js";
import { prefersReducedMotion, stopMotion } from "./motion-ui.js";

const radians = (degrees) => degrees * Math.PI / 180;
const clamp = (n, min, max) => Math.max(min, Math.min(n, max));

// A pile is a connected set of overlapping prints. Test the two local axes
// of BOTH rectangles, so even a rotated corner can be tucked under a print.
function overlaps(a, b) {
  const dx = b.x + b.w / 2 - a.x - a.w / 2;
  const dy = b.y + b.h / 2 - a.y - a.h / 2;
  if (Math.hypot(dx, dy) >= (Math.hypot(a.w, a.h) + Math.hypot(b.w, b.h)) / 2) return false;
  const radius = (piece, axis) => {
    const angle = radians(piece.rot) - axis;
    return (piece.w * Math.abs(Math.cos(angle)) + piece.h * Math.abs(Math.sin(angle))) / 2;
  };
  for (const piece of [a, b]) {
    for (const axis of [radians(piece.rot), radians(piece.rot + 90)]) {
      const distance = Math.abs(dx * Math.cos(axis) + dy * Math.sin(axis));
      if (distance + 4 >= radius(a, axis) + radius(b, axis)) return false;
    }
  }
  return true;
}

function pileAt(piece, pieces) {
  const pile = new Set([piece]);
  for (const member of pile) {
    for (const other of pieces) {
      if (!pile.has(other) && overlaps(member, other)) pile.add(other);
    }
  }
  return [...pile].sort((a, b) => a.z - b.z);
}

export function prepareObject(el) {
  el.classList.add("is-object");
  el.setAttribute("aria-keyshortcuts", "F M");
  const grip = document.createElement("div");
  grip.className = "piece__grip";
  const turn = document.createElement("div");
  turn.className = "piece__turn";
  const caption = el.querySelector(".piece__caption");
  caption.inert = true;
  turn.append(el.querySelector(".piece__media"), caption);
  const flip = document.createElement("button");
  flip.type = "button";
  flip.className = "piece__flip";
  flip.title = "Flip over (F)";
  flip.setAttribute("aria-label", "Flip over");
  flip.setAttribute("aria-pressed", "false");
  flip.tabIndex = -1;
  flip.innerHTML = `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
    <path d="M6 6V3h8v3M6 14v3h8v-3M14 7l3 3-3 3M17 10H7a4 4 0 0 1-4-4"/>
  </svg>`;
  grip.append(turn, flip);
  el.append(grip);
}

// One interaction history per scattered canvas. The gallery still owns the
// layout and camera. Moving a piece updates the same geometry used by both.
export function objectHandling(root, { pieces, camera, place }) {
  let held = null;
  let home = null;
  const history = [];
  const future = [];
  const elements = new Map();
  const element = (piece) => elements.get(piece.id);
  const front = () => Math.max(...pieces().map((piece) => piece.z)) + 1;
  const snapshot = () => pieces().map(({ x, y, z, back }) => ({ x, y, z, back }));

  function checkpoint(state = snapshot()) {
    home ??= state;
    history.push(state);
    if (history.length > 60) history.shift();
    future.length = 0;
  }

  function syncSide(piece) {
    const el = element(piece);
    const back = Boolean(piece.back);
    el.classList.toggle("is-back", back);
    el.querySelector(".piece__caption").inert = !back;
    el.querySelector(".piece__flip").setAttribute("aria-pressed", String(back));
  }

  function contacts() {
    const all = pieces();
    for (const piece of all) {
      const onTop = all.some((other) => piece.z > other.z && overlaps(piece, other));
      element(piece).classList.toggle("is-stacked", onTop);
    }
  }

  function restore(state) {
    pieces().forEach((piece, i) => {
      const moved = piece.x !== state[i].x || piece.y !== state[i].y;
      Object.assign(piece, state[i]);
      element(piece).style.setProperty("--piece-z", piece.z);
      syncSide(piece);
      if (moved) place(element(piece), piece, true);
    });
    contacts();
  }

  function edit(action) {
    if (held || !home) return;
    if (action === "reset") {
      checkpoint();
      restore(home);
      return;
    }
    const undo = action === "undo";
    const state = (undo ? history : future).pop();
    if (!state) return;
    (undo ? future : history).push(snapshot());
    restore(state);
  }

  function flip(piece, sound = true) {
    if (!held) {
      checkpoint();
      piece.z = front();
      element(piece).style.setProperty("--piece-z", piece.z);
      contacts();
    }
    piece.back = !piece.back;
    syncSide(piece);
    if (sound) (piece.back ? playClick : playCloseClick)();
  }

  function lift(piece, point, together, keyboard = false) {
    const group = together ? pileAt(piece, pieces()) : [piece];
    const start = camera();
    const origins = group.map(({ x, y }) => ({ x, y }));
    held = { piece, group, start, point, origins, keyboard, before: snapshot(), lastX: point.x, time: performance.now() };
    root.classList.add("is-holding");
    let z = front();
    for (const member of group) {
      member.z = z++;
      const el = element(member);
      const img = el.querySelector("img");
      stopMotion(img);
      img.style.transform = "";
      const dx = point.x - start.x - member.x - member.w / 2;
      const dy = point.y - start.y - member.y - member.h / 2;
      const angle = radians(-member.rot);
      const x = dx * Math.cos(angle) - dy * Math.sin(angle);
      const y = dx * Math.sin(angle) + dy * Math.cos(angle);
      // Every member rotates about the same grab point, even in a stack.
      el.style.setProperty("--grip", `${x + member.w / 2}px ${y + member.h / 2}px`);
      el.style.setProperty("--piece-z", member.z);
      el.classList.add("is-held");
      if (piece === member) held.tilt = clamp(-x / member.w * 9, -4, 4);
    }
    move(point);
  }

  function move(point) {
    if (!held) return;
    const view = camera();
    const dx = point.x - held.point.x + held.start.x - view.x;
    const dy = point.y - held.point.y + held.start.y - view.y;
    const now = performance.now();
    const swing = clamp((point.x - held.lastX) * 2 / Math.max(12, now - held.time), -5, 5);
    held.lastX = point.x;
    held.time = now;
    held.current = point;
    held.group.forEach((member, index) => {
      member.x = held.origins[index].x + dx;
      member.y = held.origins[index].y + dy;
      const el = element(member);
      place(el, member);
      el.style.setProperty("--tilt", `${held.tilt + swing}deg`);
    });
    // As the hand comes to rest the trailing edge catches up.
    clearTimeout(held.settle);
    held.settle = setTimeout(() => {
      for (const member of held.group) element(member).style.setProperty("--tilt", `${held.tilt}deg`);
    }, 70);
  }

  function release(cancel = false) {
    if (!held) return;
    const { group, before, settle } = held;
    clearTimeout(settle);
    held = null;
    root.classList.remove("is-holding");
    for (const member of group) element(member).classList.remove("is-held");
    if (cancel) {
      restore(before);
      return;
    }
    checkpoint(before);
    contacts();
    if (!prefersReducedMotion()) playCloseClick();
  }

  return {
    bind(els) {
      elements.clear();
      for (const el of els) elements.set(el.dataset.itemId, el);
    },
    get held() { return held; },
    get changed() { return Boolean(home); },
    edit, flip, lift, move, release,
  };
}
