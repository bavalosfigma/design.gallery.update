import "../css/canvas-cursors.css";
import { joinCursorRoom } from "./cursor-room.js";
import { designerVisits } from "./cursor-bots.js";

const sprites = import.meta.glob("../assets/cursors/*/*.png", { eager: true, import: "default", query: "?no-inline" });
const palette = ["007BE5", "14AE5C", "667799", "FF24BD", "9747FF", "F24822", "FFCD29"];
const sprite = (tool, color) => sprites[`../assets/cursors/${tool}/${color}.png`];
const colorFor = (id) => palette[parseInt(id.slice(0, 2), 16) % palette.length];

function setLocalCursor(stage, color) {
  for (const [name, tool] of [["arrow", "DEFAULT"], ["hand", "HAND"], ["grip", "HAND_CLOSED"]]) {
    const url = sprite(tool, color);
    stage.style.setProperty("--cursor-" + name, `image-set(url("${url}") 2x) 17 15, auto`);
  }
}

function cursor(layer, label, color) {
  const node = document.createElement("span");
  node.className = "gallery-cursor";
  node.dataset.color = color;
  node.style.setProperty("--cursor-color", "#" + color);
  const icon = new Image();
  icon.alt = "";
  icon.src = sprite("DEFAULT", color);
  const flag = document.createElement("span");
  flag.className = "gallery-cursor__flag";
  flag.textContent = label;
  node.append(icon, flag);
  layer.append(node);
  return node;
}

function orient(node, x, y, view) {
  node.toggleAttribute("data-left", x > view.right - node.lastElementChild.offsetWidth - 18);
  node.toggleAttribute("data-above", y > view.bottom - 40);
}

// Measure the image inside the grid padding, including hover scale and tilt.
function imageFrame(piece) {
  const image = piece?.querySelector(".piece__media img");
  if (!image?.offsetWidth || !image.offsetHeight) return null;
  const { a, b } = new DOMMatrixReadOnly(getComputedStyle(piece).transform);
  const box = image.getBoundingClientRect();
  const scale = box.width / (Math.abs(a) * image.offsetWidth + Math.abs(b) * image.offsetHeight);
  return {
    cx: box.left + box.width / 2, cy: box.top + box.height / 2,
    w: image.offsetWidth * scale, h: image.offsetHeight * scale, a, b,
  };
}

// Blank space is shared only between compatible layouts.
function gridWidth(world) {
  if (!world.parentElement.classList.contains("is-organized")) return 0;
  return world.querySelector(".piece")?.offsetWidth ?? 0;
}

function locate(world, target, x, y, tool) {
  const piece = target.closest(".piece");
  const frame = imageFrame(piece);
  if (frame) {
    const { cx, cy, w, h, a, b } = frame;
    const u = 0.5 + ((x - cx) * a + (y - cy) * b) / w;
    const v = 0.5 + ((y - cy) * a - (x - cx) * b) / h;
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
      return { work: piece.dataset.itemId, tool, x: u, y: v };
    }
  }
  const origin = world.getBoundingClientRect();
  return { x: x - origin.left, y: y - origin.top, gridWidth: gridWidth(world), tool };
}

function project(world, point, origin) {
  if (!point.work) return point.gridWidth === gridWidth(world) ? point : null;
  const piece = world.querySelector(`.piece[data-item-id="${CSS.escape(point.work)}"]`);
  const frame = imageFrame(piece);
  if (!frame) return null;
  const { cx, cy, w, h, a, b } = frame;
  const dx = (point.x - 0.5) * w;
  const dy = (point.y - 0.5) * h;
  return { x: cx - origin.left + dx * a - dy * b, y: cy - origin.top + dx * b + dy * a };
}

function watchStage(stage, roomName, itemsById, team) {
  const world = stage.querySelector(".canvas__world");
  const layer = document.createElement("div");
  layer.className = "canvas-cursors";
  layer.setAttribute("aria-hidden", "true");
  world.append(layer);
  const peers = new Map();
  const panel = document.querySelector("#panel-shell");
  const viewport = () => ({ right: panel.getBoundingClientRect().left, bottom: innerHeight });
  let ownColor = palette[0];
  setLocalCursor(stage, ownColor);
  const bots = designerVisits({
    world, itemsById, team, viewport,
    create(label, x, y) {
      const used = new Set([...layer.children].map((node) => node.dataset.color));
      const colors = palette.filter((color) => color !== ownColor && !used.has(color));
      const node = cursor(layer, label, colors[Math.floor(Math.random() * colors.length)]);
      orient(node, x, y, viewport());
      return node;
    },
  });

  function paint({ node, point }) {
    const origin = world.getBoundingClientRect();
    const p = project(world, point, origin);
    node.hidden = !p;
    if (!p) return;
    if (node.dataset.tool !== point.tool) {
      node.dataset.tool = point.tool;
      node.firstElementChild.src = sprite(point.tool, node.dataset.color);
    }
    orient(node, p.x + origin.left, p.y + origin.top, viewport());
    node.style.transform = `translate(${p.x}px, ${p.y}px)`;
  }

  function receive(id, point) {
    let peer = peers.get(id);
    clearTimeout(peer?.expiry);
    if (!point) {
      peer?.node.remove();
      peers.delete(id);
      bots.update(peers.size);
      return;
    }
    if (!peer) {
      const node = cursor(layer, "Guest " + id.slice(-4).toUpperCase(), colorFor(id));
      node.dataset.live = "";
      peer = { node };
      peers.set(id, peer);
      bots.update(peers.size);
    }
    peer.point = point;
    peer.expiry = setTimeout(() => receive(id, null), 12000);
    paint(peer);
  }

  const room = joinCursorRoom(roomName, {
    identify(id) {
      ownColor = colorFor(id);
      setLocalCursor(stage, ownColor);
    },
    receive,
    reset: () => peers.forEach((_, id) => receive(id, null)),
  });

  const controller = new AbortController();
  const options = { signal: controller.signal, passive: true };
  let pointer;
  let timer;
  let lastSent = 0;

  function hide() {
    clearTimeout(timer);
    timer = null;
    if (pointer) room.send(null);
    pointer = null;
  }

  function publish() {
    timer = null;
    const { x, y } = pointer;
    const hit = document.elementFromPoint(x, y);
    if (!stage.contains(hit)) return hide();
    const tool = stage.classList.contains("is-panning") ? "HAND_CLOSED"
      : hit.closest(".piece") || stage.classList.contains("is-organized") ? "DEFAULT" : "HAND";
    lastSent = performance.now();
    room.send(locate(world, hit, x, y, tool));
  }

  function follow(event) {
    if (!event.isPrimary) return;
    if (event.type === "pointerup" && event.pointerType === "touch") return hide();
    pointer = { x: event.clientX, y: event.clientY };
    schedule();
  }

  function schedule() {
    if (pointer && !timer) timer = setTimeout(publish, Math.max(0, lastSent + 50 - performance.now()));
  }

  for (const type of ["pointermove", "pointerdown", "pointerup"]) stage.addEventListener(type, follow, options);
  for (const type of ["pointerleave", "pointercancel"]) stage.addEventListener(type, hide, options);
  window.addEventListener("blur", hide, options);

  // The layer pans with the world. Also update the point under a stationary
  // mouse during wheel/keyboard pans and after a responsive layout settles.
  let organized = stage.classList.contains("is-organized");
  let reflow;
  function reframe() {
    clearTimeout(reflow);
    reflow = setTimeout(() => {
      peers.forEach(paint);
      bots.reframe();
      schedule();
    }, 550); // The gallery animates tile widths for 520 ms.
  }
  const layout = new MutationObserver((changes) => {
    const next = stage.classList.contains("is-organized");
    if (next !== organized || changes.some((change) => change.target !== stage)) reframe();
    organized = next;
    if (changes.some((change) => change.target === world)) schedule();
  });
  layout.observe(world, { attributes: true, attributeFilter: ["style"] });
  layout.observe(stage, { attributes: true, attributeFilter: ["class"] });
  layout.observe(stage.closest(".app"), { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("resize", reframe, options);

  return () => {
    controller.abort();
    layout.disconnect();
    clearTimeout(reflow);
    clearTimeout(timer);
    room.close();
    bots.close();
    peers.forEach((peer) => clearTimeout(peer.expiry));
    layer.remove();
  };
}

export function initCanvasCursors(root, itemsById, roster) {
  const app = root.closest(".app");
  const team = new Set(roster.map((person) => person.by));
  const mobile = matchMedia("(max-width: 760px)");
  let current;
  let close;
  let roomName;

  function sync() {
    const covered = app.inert || app.dataset.section || app.classList.contains("is-intro")
      || (mobile.matches && !app.classList.contains("panel-closed"));
    const stage = document.hidden || covered ? null : root.querySelector(".canvas__stage.is-active");
    if (stage === current) return;
    close?.();
    current = stage;
    close = stage && watchStage(stage, roomName, itemsById, team);
  }

  new MutationObserver(sync).observe(app, { attributes: true, attributeFilter: ["inert", "data-section", "class"] });
  mobile.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pagehide", () => {
    close?.();
    close = current = null;
  });
  window.addEventListener("pageshow", sync);
  return (room) => {
    roomName = room;
    sync();
  };
}
