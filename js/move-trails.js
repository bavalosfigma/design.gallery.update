import "../css/move-trails.css";

// Keep the assignment identical to canvas-cursors.js, including after rejoining.
const colors = ["007BE5", "14AE5C", "667799", "FF24BD", "9747FF", "F24822", "FFCD29"];
const verbs = { drop: "Moved", flip: "Flipped", fan: "Fanned out", undo: "Undo", redo: "Redo", reset: "Reset" };
const clock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const radians = degrees => degrees * Math.PI / 180;
const centerX = p => p.x + p.w / 2;
const centerY = p => p.y + p.h / 2;

function samePile(a, b) {
  if (a.by !== b.by || a.at !== b.at || a.kind !== b.kind) return false;
  // A fan starts as a pile and ends spread apart. A board-wide reset can
  // share its timestamp without belonging to the same pile.
  const near = (x, y) => Math.abs(x) < (a.w + b.w) * .42 && Math.abs(y) < (a.h + b.h) * .42;
  return near(centerX(a) - centerX(b), centerY(a) - centerY(b)) ||
    near(a.fromX + a.w/2 - b.fromX - b.w/2, a.fromY + a.h/2 - b.fromY - b.h/2);
}

function groupsFor(records, hover) {
  // Prefer the piece being inspected, otherwise the most recent upper print.
  records.sort((a, b) => (b.id === hover) - (a.id === hover) || b.at - a.at || b.z - a.z);
  const groups = [];
  for (const record of records) {
    const group = groups.find(g => samePile(g.record, record));
    if (group) group.count++;
    else groups.push({ record, count: 1 });
  }
  return groups;
}

// The server knows the two resting poses, so draw a direct displacement.
// End the arrow just outside the rotated print, leaving its artwork clear.
function trace(p, scale, compact) {
  const dx = (p.fromX ?? p.x) - p.x;
  const dy = (p.fromY ?? p.y) - p.y;
  const distance = Math.hypot(dx, dy);
  const frame = (x, y, style) => `<rect class="${style}" x="${-p.w/2}" y="${-p.h/2}" width="${p.w}" height="${p.h}" transform="translate(${x} ${y}) rotate(${p.rot || 0})"/>`;
  let drawing = frame(0, 0, "move-trail__now");
  if (distance * scale < 3) return drawing;
  if (!compact) drawing += frame(dx, dy, "move-trail__before");
  const angle = Math.atan2(dy, dx);
  const local = angle - radians(p.rot || 0);
  const edge = Math.min(p.w / (2 * Math.abs(Math.cos(local))), p.h / (2 * Math.abs(Math.sin(local))));
  const end = edge + 5 / scale;
  if ((distance - end) * scale > 14) {
    drawing += `<g transform="rotate(${angle * 180 / Math.PI})">
      <path class="move-trail__line" d="M${distance} 0H${end}"/>
      <circle cx="${distance}" cy="0" r="${3/scale}" fill="white"/>
      <path d="M7 -4L0 0L7 4" transform="translate(${end} 0) scale(${1/scale})" stroke-width="1.5"/>
    </g>`;
  }
  return drawing;
}

function addFlag(node, p, self, count, compact) {
  const flag = document.createElement("span");
  flag.className = "move-trail__flag";
  const name = document.createElement("span");
  name.textContent = p.by === self ? "You" : "Guest " + p.by.slice(-4).toUpperCase();
  flag.append(name);
  if (!compact) {
    const info = document.createElement("span");
    info.textContent = (verbs[p.kind] || "Moved") + " · " + clock.format(p.at);
    flag.append(info);
  }
  if (count > 1) {
    const total = document.createElement("span");
    total.textContent = "×" + count;
    flag.append(total);
  }
  node.append(flag);
}

// A partially visible work may have its top edge outside the viewport or
// behind the panel. Keep the inspected flag reachable on the visible side.
function fitFlag(node, piece, scale) {
  const flag = node.lastElementChild;
  const bounds = flag.getBoundingClientRect();
  const right = document.querySelector("#panel-shell")?.getBoundingClientRect().left ?? innerWidth;
  const top = document.querySelector(".site-nav")?.getBoundingClientRect().bottom ?? 0;
  const left = Math.max(6, Math.min(bounds.left, right - bounds.width - 6));
  flag.style.left = (left - bounds.left) / scale + "px";
  if (bounds.top < top + 6) {
    const below = piece.getBoundingClientRect().bottom + 6;
    const y = Math.min(innerHeight - bounds.height - 6, Math.max(top + 6, below));
    flag.style.marginTop = (y - bounds.top) / scale + "px";
  }
}

export function createTrails(root) {
  const world = root.querySelector(".canvas__world");
  const layer = document.createElement("div");
  layer.className = "move-trails";
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;
  let history = [];
  let self, all, hover, controller;
  let scale = 1;
  const pieces = new Map();

  function paint(enter = false) {
    if ((!all && !hover) || root.matches(".is-holding, .is-organized")) {
      layer.remove();
      return;
    }
    const visible = history.filter(p => {
      const piece = pieces.get(p.id);
      return (all || p.id === hover) && piece && !piece.matches(".is-held, .is-remote-held, .is-zoomed");
    });
    if (!visible.length) {
      layer.remove();
      return;
    }
    const groups = groupsFor(visible, hover);
    const labels = [];
    const focus = groups[0].record.id === hover;
    const fragment = document.createDocumentFragment();
    for (const {record: p, count} of groups) {
      const active = p.id === hover;
      const compact = !active && scale < .65;
      const color = colors[parseInt(p.by.slice(0, 2), 16) % colors.length] || colors[0];
      const x = centerX(p), y = centerY(p);
      const node = document.createElement("div");
      node.className = "move-trail";
      node.style.transform = `translate(${x}px,${y}px)`;
      node.style.color = "#" + color;
      node.style.setProperty("--trail-ink", ["FFCD29", "14AE5C", "FF24BD"].includes(color) ? "#111" : "#fff");
      node.toggleAttribute("data-muted", focus && !active);
      node.toggleAttribute("data-compact", compact);
      node.innerHTML = `<svg aria-hidden="true" width="1" height="1">${trace(p, scale, compact)}</svg>`;

      const a = radians(p.rot || 0);
      const half = (p.w * Math.abs(Math.sin(a)) + p.h * Math.abs(Math.cos(a))) / 2;
      const top = y - half;
      const width = compact ? 107 : 225;
      if (!labels.some(label => Math.abs(label.x - x) * scale < width && Math.abs(label.top - top) * scale < 29)) {
        addFlag(node, p, self, count, compact);
        node.style.setProperty("--trail-top", -half + "px");
        labels.push({ x, top });
      }
      // Draw the hovered group last, above any crossing paths.
      fragment.prepend(node);
    }
    layer.toggleAttribute("data-enter", enter);
    layer.replaceChildren(fragment);
    if (!layer.parentNode) world.append(layer);
    if (focus) fitFlag(layer.lastElementChild, pieces.get(hover), scale);
  }

  function setHover(target) {
    const piece = target?.closest?.(".piece[data-item-id]");
    const id = piece && world.contains(piece) ? piece.dataset.itemId : null;
    if (hover === id) return;
    // The first commit for this work can arrive *after* pointer capture ends.
    const changed = pieces.has(hover) || pieces.has(id);
    hover = id;
    if (changed) paint(pieces.has(id));
  }

  // The canvas captures the pointer on press. After release the event target
  // may still be the stage, even with the pointer directly above a print.
  function follow(event) {
    if (event.isPrimary === false) return;
    if (event.pointerType === "touch" || event.buttons || event.type === "pointerdown" ||
        event.type === "pointercancel" || event.type === "pointerleave") setHover(null);
    else if (event.type === "pointerover") setHover(event.target);
    else setHover(document.elementFromPoint(event.clientX, event.clientY));
  }

  // Drag packets can add the held class repeatedly without changing its
  // value. Repaint only at pickup and release, not on every incoming frame.
  const observer = new MutationObserver(changes => {
    if (changes.some(({ target, oldValue }) => target.className !== oldValue)) paint();
  });

  function clear() {
    controller?.abort();
    controller = null;
    observer.disconnect();
    pieces.clear();
    history = [];
    hover = null;
    layer.replaceChildren();
    layer.remove();
  }

  function render(records, guest, showAll) {
    if (!records.length || root.classList.contains("is-organized")) return clear();
    history = records;
    self = guest;
    all = showAll;
    scale = Number(world.style.getPropertyValue("--canvas-scale")) || 1;
    if (!controller) {
      controller = new AbortController();
      const options = { signal: controller.signal, passive: true };
      for (const type of ["pointerover", "pointerleave", "pointerdown", "pointerup", "pointercancel", "lostpointercapture"]) {
        root.addEventListener(type, follow, options);
      }
      if (matchMedia("(any-hover: hover)").matches) hover = world.querySelector(".piece:hover")?.dataset.itemId;
    }
    observer.disconnect();
    pieces.clear();
    const watch = { attributes: true, attributeFilter: ["class"], attributeOldValue: true };
    observer.observe(root, watch);
    const ids = new Set(records.map(p => p.id));
    for (const piece of world.querySelectorAll(".piece[data-item-id]")) {
      if (!ids.has(piece.dataset.itemId)) continue;
      pieces.set(piece.dataset.itemId, piece);
      observer.observe(piece, watch);
    }
    paint();
  }

  return { render, clear };
}
