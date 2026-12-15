import { magneticOffset } from "./magnets.js";
import { createTrails } from "./move-trails.js";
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

// Commit only the touched works. An undo on one desk must never restore a
// whole-board snapshot over someone else's changes.
export function objectHandling(root, { pieces, camera, place, onConflict }) {
  const elements = new Map();
  const base = new Map();
  const committed = new Map();
  const remote = new Map();
  const mine = new Set();
  const history = [];
  const future = [];
  const trails = createTrails(root);
  let ready = false;
  let held = null;
  let self = "local";
  let send;
  let magnets = false;
  let feedbackTimer;
  let showAll = false;
  const code = piece => piece.item.code;
  const element = piece => elements.get(piece.id);
  const front = () => Math.max(...pieces().map(piece => piece.z)) + 1;
  const pose = piece => ({ code: code(piece), x: piece.x, y: piece.y, z: piece.z, back: !!piece.back });
  const locked = piece => element(piece).classList.contains("is-remote-held");
  const lookup = key => pieces().find(piece => code(piece) === key);
  const own = id => id === self || mine.has(id);

  function side(piece) {
    const el = element(piece);
    const back = !!piece.back;
    el.classList.toggle("is-back", back);
    el.querySelector(".piece__caption").inert = !back;
    el.querySelector(".piece__flip").setAttribute("aria-pressed", String(back));
  }

  function contacts() {
    const all = pieces();
    for (const piece of all) {
      const onTop = all.some(other => piece.z > other.z && overlaps(piece, other));
      element(piece).classList.toggle("is-stacked", onTop);
    }
  }

  function trace() {
    if (!ready || !root.matches(".is-active:not(.is-organized)")) return trails.clear();
    const records = [];
    for (const item of committed.values()) {
      const piece = lookup(item.code);
      if (!piece || item.kind === "reset") continue;
      const { id, w, h, rot } = piece;
      records.push({ ...item, id, w, h, rot, by: own(item.by) ? self : item.by });
    }
    trails.render(records, self, showAll);
  }

  function controls() {
    if (!root.matches(".is-active")) return;
    for (const [name, enabled, label] of [
      ["trails", showAll, showAll ? "Hide last moves" : "Show last moves"],
      ["magnet", magnets, magnets ? "Magnetism on" : "Magnetism off"],
    ]) {
      const button = document.querySelector('[data-object-edit="' + name + '"]');
      button.textContent = label;
      button.setAttribute("aria-pressed", String(enabled));
    }
    const toggle = document.querySelector("#canvas-magnet");
    toggle.setAttribute("aria-pressed", String(magnets));
    toggle.title = magnets ? "Turn magnetism off (G)" : "Turn magnetism on (G)";
    document.querySelector("#object-connection").textContent = send ? "Live" : "Local";
  }

  function apply(piece, state, tween = false) {
    const el = element(piece);
    const moved = piece.x !== state.x || piece.y !== state.y;
    const { x, y, z, back } = state;
    Object.assign(piece, { x, y, z, back });
    el.style.setProperty("--piece-z", z);
    side(piece);
    if (moved) place(el, piece, tween);
  }

  // Temporary drags are overlays on top of the last drop. On disconnect,
  // cancellation or expiry the committed positions are still available.
  function reconcile(tween = false) {
    if (!ready) return;
    const preview = new Map();
    for (const group of remote.values()) {
      for (const state of group) preview.set(state.code, state);
    }
    for (const piece of pieces()) {
      if (held?.group.includes(piece)) continue;
      const key = code(piece);
      const moving = preview.get(key);
      const el = element(piece);
      const landing = !moving && locked(piece);
      el.classList.toggle("is-remote-held", !!moving);
      const state = moving || committed.get(key) || base.get(key);
      if (state) apply(piece, state, tween && !moving && !landing);
    }
    contacts();
    trace();
  }

  function invalidate(keys) {
    for (const list of [history, future]) {
      for (let i = list.length - 1; i >= 0; i--) {
        if (list[i].before.some(p => keys.has(p.code))) list.splice(i, 1);
      }
    }
  }

  function receive(event) {
    const { id, action, pieces: changes } = event;
    if (action === "sync" || action === "reject") {
      if (action === "reject" && held) onConflict();
      if (action === "sync") committed.clear();
      remote.clear();
      for (const drag of event.held) if (drag.id !== self) remote.set(drag.id, drag.pieces);
      invalidate(new Set(changes.filter(p => !own(p.by)).map(p => p.code)));
      for (const state of changes) committed.set(state.code, state);
      reconcile();
      return;
    }
    if (action === "drag") {
      if (id === self) return;
      if (held && changes.some(p => held.group.includes(lookup(p.code)))) onConflict();
      remote.set(id, changes);
      if (ready) {
        for (const state of changes) {
          const piece = lookup(state.code);
          if (!piece) continue;
          element(piece).classList.add("is-remote-held");
          apply(piece, state);
        }
      }
      return;
    }
    if (action === "cancel" || action === "drop") remote.delete(id);
    if (id !== self) invalidate(new Set(changes.map(p => p.code)));
    for (const state of changes) committed.set(state.code, state);
    reconcile(id !== self);
  }

  function publish(action, after, before) {
    const now = Date.now();
    const updates = after.map((state, i) => ({ ...state, fromX: before[i].x, fromY: before[i].y }));
    for (const state of updates) committed.set(state.code, { ...state, kind: action, at: now, by: self });
    send?.(action, updates);
    contacts();
    trace();
  }

  function record(action, before, group) {
    const after = group.map(pose);
    history.push({ before, after });
    if (history.length > 60) history.shift();
    future.length = 0;
    publish(action, after, before);
  }

  function edit(action) {
    if (action === "trails" || action === "magnet") {
      if (action === "trails") showAll = !showAll;
      else {
        magnets = !magnets;
        // Let the pointer stay still while switching attraction on or off.
        if (held) move(held.current);
        const hint = document.querySelector("#magnet-feedback");
        hint.textContent = magnets ? "Magnetism on · Drag near another piece" : "Magnetism off · Place freely";
        hint.hidden = false;
        clearTimeout(feedbackTimer);
        feedbackTimer = setTimeout(() => { hint.hidden = true; }, 2300);
      }
      controls();
      trace();
      return;
    }
    if (held || !ready) return;
    if (action === "reset") {
      const group = pieces().filter(p => {
        const last = committed.get(code(p));
        return last && own(last.by) && last.kind !== "reset" && !locked(p);
      });
      if (!group.length) return;
      const before = group.map(pose);
      for (const piece of group) apply(piece, base.get(code(piece)), true);
      record(action, before, group);
      return;
    }
    const undo = action === "undo";
    const list = undo ? history : future;
    const entry = list.at(-1);
    if (!entry) return;
    const states = undo ? entry.before : entry.after;
    const group = states.map(p => lookup(p.code));
    if (group.some(locked)) return;
    (undo ? future : history).push(list.pop());
    const before = group.map(pose);
    group.forEach((piece, i) => apply(piece, states[i], true));
    publish(action, states, before);
  }

  function fan(piece) {
    if (held || !ready) return;
    const group = pileAt(piece, pieces());
    if (group.length < 2 || group.some(locked)) return;
    const before = group.map(pose);
    const cx = piece.x + piece.w / 2;
    const cy = piece.y + piece.h / 2;
    const stride = Math.min(108, 880 / group.length);
    let z = front();
    group.forEach((member, i) => {
      const delta = i - (group.length - 1) / 2;
      const bend = delta * 2 / (group.length - 1);
      apply(member, { x: cx + stride * delta - member.w / 2, y: cy + 46 * bend ** 2 - member.h / 2, z: z++, back: member.back }, true);
    });
    record("fan", before, group);
    playClick();
  }

  function flip(piece, sound = true) {
    if (locked(piece)) return;
    const before = pose(piece);
    if (!held) {
      piece.z = front();
      element(piece).style.setProperty("--piece-z", piece.z);
    }
    piece.back = !piece.back;
    side(piece);
    if (!held) record("flip", [before], [piece]);
    else shareDrag();
    if (sound) (piece.back ? playClick : playCloseClick)();
  }

  function shareDrag() {
    if (!held || !send) return;
    clearTimeout(held.update);
    const delay = held.lastSent + 50 - performance.now();
    if (delay > 1) {
      held.update = setTimeout(shareDrag, delay);
      return;
    }
    held.lastSent = performance.now();
    send("drag", held.group.map((piece, i) => ({
      ...pose(piece), fromX: held.before[i].x, fromY: held.before[i].y,
    })));
    held.update = setTimeout(shareDrag, 2000);
  }

  function lift(piece, point, together, keyboard = false, bypass = false) {
    const group = together ? pileAt(piece, pieces()) : [piece];
    if (group.some(locked)) return false;
    const start = camera();
    const origins = group.map(({ x, y }) => ({ x, y }));
    held = { piece, group, start, point, origins, keyboard, bypass, lastSent: -Infinity,
      before: group.map(pose), lastX: point.x, time: performance.now(), ignored: new Set() };
    for (const other of pieces()) {
      if (group.includes(other) || overlaps(piece, other)) held.ignored.add(other);
    }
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
    return true;
  }

  function move(point) {
    if (!held) return;
    const view = camera();
    let dx = point.x - held.point.x + held.start.x - view.x;
    let dy = point.y - held.point.y + held.start.y - view.y;
    if (dx || dy || held.target) {
      const { piece, group, ignored } = held;
      const origin = held.origins[group.indexOf(piece)];
      const raw = { ...piece, x: origin.x + dx, y: origin.y + dy };
      for (const old of ignored) {
        if (!group.includes(old) && !overlaps(raw, old)) ignored.delete(old);
      }
      const snap = magnets && !held.bypass
        ? magneticOffset(raw, pieces().filter(p => !ignored.has(p) && !locked(p)), held.target?.id, view.scale)
        : null;
      if (snap?.id !== held.target?.id) {
        if (held.target) element(held.target).classList.remove("is-magnet");
        held.target = snap && pieces().find(p => p.id === snap.id);
        element(piece).classList.toggle("is-snapped", !!held.target);
        if (held.target) {
          element(held.target).classList.add("is-magnet");
          playClick();
        }
      }
      dx += snap?.dx ?? 0;
      dy += snap?.dy ?? 0;
    }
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
      el.style.setProperty("--tilt", (held.tilt + swing) + "deg");
    });
    shareDrag();
    clearTimeout(held.settle);
    held.settle = setTimeout(() => {
      for (const member of held.group) element(member).style.setProperty("--tilt", held.tilt + "deg");
    }, 70);
  }

  function release(cancel = false) {
    if (!held) return;
    const { group, before, settle, update, target } = held;
    clearTimeout(settle);
    clearTimeout(update);
    held = null;
    root.classList.remove("is-holding");
    if (target) element(target).classList.remove("is-magnet");
    for (const member of group) element(member).classList.remove("is-held", "is-snapped");
    if (cancel) {
      group.forEach((piece, i) => apply(piece, before[i], true));
      send?.("cancel", []);
      return;
    }
    record("drop", before, group);
    if (!prefersReducedMotion()) playCloseClick();
  }

  return {
    bind(els) {
      elements.clear();
      for (const el of els) elements.set(el.dataset.itemId, el);
    },
    activate() {
      ready = !root.matches(".is-organized, .is-plain") && pieces().length > 0;
      if (!ready) return trails.clear();
      if (!base.size) for (const piece of pieces()) base.set(code(piece), pose(piece));
      controls();
      reconcile();
    },
    connect(id, write) {
      self = id;
      mine.add(self);
      send = write;
      controls();
    },
    disconnect() {
      send = null;
      remote.clear();
      if (root.matches(".is-active")) {
        controls();
        reconcile();
      }
    },
    get held() { return held; },
    get changed() { return !!(history.length || future.length); },
    edit, flip, lift, move, release, receive, fan, trace, locked, controls,
    destroy: () => trails.clear(),
  };
}
