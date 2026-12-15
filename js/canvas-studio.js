import "../css/canvas-cursor.css";
import "../css/high-fives.css";
import { createHighFives } from "./high-fives.js";
import { cursorAsset, ui3Cursors } from "./ui3-cursors.js";
import { locationLabel } from "./location-label.js";
import { artworkFrame } from "./designer-note.js";
import { joinCursorRoom } from "./cursor-room.js";
import { designerVisits } from "./cursor-bots.js";

function mediaFrame(piece) {
  const image = artworkFrame(piece.querySelector(".piece__media"));
  return image && { ...image, width: 2 * image.halfW, height: 2 * image.halfH };
}

export function initCanvasStudio(root, camera, itemsById, team) {
  const layer = document.createElement("div");
  layer.className = "studio-overlay";
  layer.setAttribute("aria-hidden", "true");
  root.append(layer);
  const peers = new Map();
  // Use only the time-zone label, without requesting device coordinates.
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const city = locationLabel(zone?.split("/").pop().replaceAll("_", " "));
  const viewer = ui3Cursors.create("viewer-pointer", "you", "000000", "DEFAULT");
  viewer.node.hidden = true;
  layer.append(viewer.node);
  for (const path of ["ui3/HAND/000000.png", "ui3/HAND_CLOSED/000000.png", "cursor-click-ui3.svg"]) {
    new Image().src = cursorAsset(path);
  }
  const app = root.closest(".app");
  const mobile = matchMedia("(max-width: 760px)");
  const lightbox = document.querySelector("#lightbox");
  const pointer = { x: 0, y: 0, active: false, mouse: false, buttons: 0 };
  let collection, connection, shownRoom, visits;
  let frame, timer, last = 0;
  let away = false;

  function geometry() {
    if (document.hidden || away || app.classList.contains("is-intro")) return null;
    if (!lightbox.hidden) return null;
    if (app.inert || app.dataset.section || !collection || (mobile.matches && !app.classList.contains("panel-closed"))) return null;
    const surface = camera.getStudioSurface();
    if (!surface) return null;
    const overlay = layer.getBoundingClientRect();
    if (!overlay.width || !overlay.height) return null;
    return { ...surface, room: collection, root: root.getBoundingClientRect(), overlay, width: overlay.width, height: overlay.height };
  }

  function targetAtPointer(view) {
    if (!pointer.active || !view) return null;
    if (pointer.x < view.overlay.left || pointer.y < view.overlay.top ||
        pointer.x >= view.overlay.right || pointer.y >= view.overlay.bottom) return null;
    const target = document.elementFromPoint(pointer.x, pointer.y);
    return target?.closest(".canvas__stage.is-active") && root.contains(target) ? target : null;
  }

  // Keep the local arrow at screen size. Only suppress the system pointer
  // once its replacement has loaded and is over an eligible canvas.
  function viewerTool(target) {
    if (target.closest(".is-panning") || pointer.buttons === 1) return "HAND_CLOSED";
    if (target.closest("a[href]")) return "CLICK";
    return target.closest(".piece, .is-organized") ? "DEFAULT" : "HAND";
  }

  function paintViewer(view) {
    const target = targetAtPointer(view);
    const visible = pointer.mouse && viewer.icon.naturalWidth > 0 && !!target;
    viewer.node.hidden = !visible;
    root.toggleAttribute("data-viewer", visible);
    if (!visible) return;
    ui3Cursors.paint(viewer.node, "000000", viewerTool(target));
    const x = pointer.x - view.overlay.left, y = pointer.y - view.overlay.top;
    viewer.node.toggleAttribute("data-left", x > view.width - 58);
    viewer.node.toggleAttribute("data-above", y > view.height - 40);
    viewer.node.style.transform = `translate(${x}px,${y}px)`;
  }
  viewer.icon.addEventListener("load", () => paintViewer(geometry()));

  function localPresence(view) {
    const target = targetAtPointer(view);
    if (!target) return null;
    const px = pointer.x - view.root.left, py = pointer.y - view.root.top;
    const position = {
      space: view.space, x: px / view.scale - view.panX, y: py / view.scale - view.panY,
    };
    // A second address follows the artwork when its gallery moves between a
    // category grid and the wall. Use the media slot, excluding grid captions.
    const piece = target.closest(".piece");
    const art = piece && mediaFrame(piece);
    if (art) {
      const dx = pointer.x - art.cx, dy = pointer.y - art.cy;
      position.work = {
        id: piece.dataset.itemId,
        x: 0.5 + (dx * art.c + dy * art.s) / art.width,
        y: 0.5 + (-dx * art.s + dy * art.c) / art.height,
      };
      if (position.work.x < 0 || position.work.x > 1 || position.work.y < 0 || position.work.y > 1) {
        delete position.work;
      }
    }
    // Relay contact distances are in screen pixels, including across layouts.
    if (highFives.presence()) {
      position.palm = { width: view.scale, height: view.scale };
      if (position.work) {
        position.palm.workWidth = art.width;
        position.palm.workHeight = art.height;
      }
    }
    return { ...position, tool: "DEFAULT", city };
  }

  function project(position, view) {
    if (!view || !view.overlay.width || !view.overlay.height) return null;
    let x, y;
    if (position.work) {
      const work = position.work;
      const piece = root.querySelector(`.canvas__stage.is-active .piece[data-item-id="${CSS.escape(work.id)}"]:not([inert])`);
      const art = piece && mediaFrame(piece);
      if (!art) return null;
      const dx = (work.x - 0.5) * art.width, dy = (work.y - 0.5) * art.height;
      x = art.cx + dx * art.c - dy * art.s;
      y = art.cy + dx * art.s + dy * art.c;
    } else {
      if (view.space !== position.space) return null;
      x = view.root.left + (view.panX + position.x) * view.scale;
      y = view.root.top + (view.panY + position.y) * view.scale;
    }
    if (x < view.root.left || x > view.root.left + view.width || y < view.root.top || y > view.root.top + view.height) return null;
    return { x: x - view.overlay.left, y: y - view.overlay.top };
  }

  function renderPeers(view, reposition = false, entries = peers.values()) {
    const now = performance.now();
    for (const entry of entries) {
      const { node, raw, motion } = entry;
      const p = project(raw, view);
      node.hidden = !p;
      entry.visitor = p ? { raised: raw.raised, x: p.x / view.width } : { raised: false };
      highFives.updatePeer(node, entry.visitor);
      if (!p) { entry.motion = null; continue; }
      node.toggleAttribute("data-left", p.x > view.width - node.lastElementChild.offsetWidth - 18);
      node.toggleAttribute("data-above", p.y > view.height - 40);
      if (!reposition && motion && motion.x === p.x && motion.y === p.y) continue;
      const dx = motion ? p.x - motion.x : 0, dy = motion ? p.y - motion.y : 0;
      const distance = Math.hypot(dx, dy);
      const interval = motion ? now - motion.at : 0;
      // Original studio interpolation preserves stops and turns between samples.
      const continuing = motion && interval < 420 && dx * motion.dx + dy * motion.dy > .76 * distance * Math.hypot(motion.dx, motion.dy);
      const duration = !motion || reposition ? 0 : Math.min(260, Math.max(55, interval * .94), 90 + distance * 1.2);
      node.style.setProperty("--peer-travel", Math.round(duration) + "ms");
      node.style.setProperty("--peer-ease", continuing ? "linear" : "cubic-bezier(.18,.62,.36,1)");
      node.style.transform = `translate(${p.x}px,${p.y}px)`;
      entry.motion = { ...p, dx, dy, at: now };
    }
  }

  function receive(id, point) {
    let entry = peers.get(id);
    if (!point) {
      entry?.node.remove();
      peers.delete(id);
      visits?.update(peers.size);
      return;
    }
    const view = geometry();
    if (!view || view.room !== shownRoom) return;
    if (!entry) {
      const color = ui3Cursors.colorFor(id);
      const { node, label } = ui3Cursors.create("studio-pointer studio-peer", "", color, "DEFAULT");
      node.dataset.peer = id;
      layer.append(node);
      entry = { node, label, motion: null };
      peers.set(id, entry);
      visits?.update(peers.size);
    }
    entry.raw = point;
    entry.label.textContent = locationLabel(point.location) || "";
    renderPeers(view, false, [entry]);
  }

  function impact(snapshot) {
    const view = geometry();
    if (!view || view.room !== snapshot.room) return;
    // Follow the same point on the artwork in each visitor's own camera.
    const highFiveEvents = [];
    for (const event of snapshot.highFives) {
      const [a, b] = event.points.map(point => project(point, view));
      if (!a || !b) continue;
      highFiveEvents.push({ ...event, x: (a.x + b.x) / (2 * view.width), y: (a.y + b.y) / (2 * view.height) });
    }
    highFives.receive({ ...snapshot, highFives: highFiveEvents }, 0);
  }

  function reset() {
    for (const { node } of peers.values()) node.remove();
    peers.clear();
    visits?.update(0);
  }

  function enterView(view) {
    if (shownRoom === view?.room) return;
    highFives.exit();
    connection?.close();
    visits?.close();
    visits = connection = null;
    reset();
    shownRoom = view?.room;
    if (!view) return;
    const world = root.querySelector(".canvas__stage.is-active .canvas__world");
    visits = designerVisits({
      world, itemsById, team,
      viewport: () => layer.getBoundingClientRect(),
      create(label) {
        const used = new Set([...layer.children].map(node => node.dataset.color));
        const colors = ui3Cursors.palette.filter(color => !used.has(color));
        const color = colors[Math.floor(Math.random() * colors.length)] || ui3Cursors.palette[0];
        const { node } = ui3Cursors.create("studio-visitor", label, color, "DEFAULT");
        layer.append(node);
        return node;
      },
    });
    connection = joinCursorRoom(shownRoom, { receive, reset, impact });
  }

  function publish() {
    timer = null;
    const view = geometry();
    enterView(view);
    if (!connection) return;
    last = performance.now();
    const point = localPresence(view);
    connection.send(point);
    // Keep a still hand visible until the visitor releases it.
    if (point?.palm && !timer) timer = setTimeout(publish, 1000);
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(publish, Math.max(0, last + 50 - performance.now()));
  }

  function follow(event) {
    if (!event.isPrimary) return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.active = true;
    pointer.mouse = event.pointerType === "mouse";
    pointer.buttons = event.buttons;
    paintViewer(geometry());
    schedule();
  }

  function hidePointer() {
    if (!pointer.active) return;
    pointer.active = false;
    paintViewer(null);
    schedule();
  }

  const tracking = { capture: true, passive: true };
  for (const type of ["pointermove", "pointerdown", "pointerup"]) document.addEventListener(type, follow, tracking);
  document.addEventListener("pointerout", event => { if (!event.relatedTarget) hidePointer(); }, tracking);
  document.addEventListener("pointerup", event => { if (event.pointerType === "touch") hidePointer(); }, tracking);
  document.addEventListener("pointercancel", hidePointer, tracking);
  window.addEventListener("blur", hidePointer);

  const highFives = createHighFives(root, layer, peers, (x, y) => {
    if (!peers.size) return visits?.nearest(x, y);
  }, schedule);

  function reproject() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const view = geometry();
      enterView(view);
      paintViewer(view);
      renderPeers(view, true);
      visits?.reframe();
      schedule();
    });
  }

  root.addEventListener("gallery-camera", reproject);
  root.addEventListener("gallery-layout-motion", ({ detail }) => {
    const until = performance.now() + detail.duration;
    function followLayout() {
      reproject();
      if (performance.now() < until) requestAnimationFrame(followLayout);
    }
    followLayout();
  });
  const observer = new MutationObserver(reproject);
  observer.observe(app, { attributes: true, attributeFilter: ["inert", "class", "data-section"] });
  observer.observe(lightbox, { attributes: true, attributeFilter: ["hidden"] });
  const resize = new ResizeObserver(reproject);
  resize.observe(layer);

  function leave() {
    clearTimeout(timer);
    paintViewer(null);
    pointer.active = false;
    enterView(null);
  }
  window.addEventListener("pagehide", () => { away = true; leave(); });
  window.addEventListener("pageshow", () => { away = false; reproject(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) leave(); else reproject(); });
  return (room) => {
    collection = room;
    reproject();
  };
}
