import { ui3Cursors } from "./canvas-cursor.js";
import { artworkFrame } from "./designer-note.js";
import { joinCursorRoom } from "./cursor-room.js";
import { createCursorChat, displayChat } from "./cursor-chat.js";
import { designerVisits } from "./cursor-bots.js";

function mediaFrame(piece) {
  const image = artworkFrame(piece.querySelector(".piece__media"));
  return image && { ...image, width: 2 * image.halfW, height: 2 * image.halfH };
}

export function initCanvasStudio(root, camera, { layer, peers, highFives }, itemsById, roster) {
  const team = new Set(roster.map((person) => person.by));
  const app = root.closest(".app");
  const mobile = matchMedia("(max-width: 760px)");
  const lightbox = document.querySelector("#lightbox");
  const artworkHost = lightbox.querySelector(".lightbox__guide-host");
  const artworkLayer = document.createElement("div");
  artworkLayer.className = "studio-artwork-peers";
  artworkLayer.setAttribute("aria-hidden", "true");
  artworkHost.append(artworkLayer);
  const pointer = { x: 0, y: 0, active: false };
  let collection, connection, shownRoom, visits;
  let frame, timer, settled, last = 0;
  let away = false;

  const chat = createCursorChat(() => Boolean(localPresence(geometry())), schedule);

  function geometry() {
    if (document.hidden || away || app.classList.contains("is-intro")) return null;
    if (!lightbox.hidden) {
      if (artworkHost.hidden || !artworkHost.dataset.studioArtwork) return null;
      const overlay = artworkLayer.getBoundingClientRect();
      if (!overlay.width || !overlay.height) return null;
      const room = "artwork/" + artworkHost.dataset.studioArtwork;
      return { room, space: room, layer: artworkLayer, overlay, width: overlay.width, height: overlay.height };
    }
    if (app.inert || app.dataset.section || !collection || (mobile.matches && !app.classList.contains("panel-closed"))) return null;
    const surface = camera.getStudioSurface();
    if (!surface) return null;
    const overlay = layer.getBoundingClientRect();
    return { ...surface, room: collection, layer, root: root.getBoundingClientRect(), overlay, width: overlay.width, height: overlay.height };
  }

  function localPresence(view) {
    if (!pointer.active || !view) return null;
    const target = document.elementFromPoint(pointer.x, pointer.y);
    if (view.layer === artworkLayer) {
      if (!target?.matches(".lightbox__image") || !lightbox.contains(target)) return null;
      const x = (pointer.x - view.overlay.left) / view.width;
      const y = (pointer.y - view.overlay.top) / view.height;
      if (x < 0 || x > 1 || y < 0 || y > 1) return null;
      return { space: view.space, x, y, palm: highFives.presence() && { width: view.width, height: view.height } };
    }
    if (view.revealing || !root.contains(target) || target.closest("[data-canvas-control], [inert]")) return null;
    const px = pointer.x - view.root.left, py = pointer.y - view.root.top;
    if (px < 0 || px > view.width || py < 0 || py > view.height) return null;
    const position = {
      space: view.space, x: px / view.scale - view.panX, y: py / view.scale - view.panY,
    };
    const palm = highFives.presence() && { width: view.scale, height: view.scale };
    // A second address follows the artwork when its gallery moves between a
    // category grid and the wall. Use the media slot, excluding grid captions.
    const piece = !view.holding && target.closest(".piece:not(.is-back, .is-remote-held)");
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
      } else if (palm) { palm.workWidth = art.width; palm.workHeight = art.height; }
    }
    return { ...position, palm };
  }

  function project(position, view) {
    if (!view || !view.overlay.width || !view.overlay.height) return null;
    if (view.layer === artworkLayer) {
      if (position.space !== view.space) return null;
      return { x: position.x * view.width, y: position.y * view.height };
    }
    let x, y;
    if (view.revealing) return null;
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
      entry.visitor = p ? { ...raw, x: p.x / view.overlay.width, y: p.y / view.overlay.height }
        : { ...raw, region: "away", raised: false };
      highFives.updatePeer(node, entry.visitor);
      if (!p) { entry.motion = null; continue; }
      node.toggleAttribute("data-left", p.x > view.width - (raw.chat ? 260 : 180));
      node.toggleAttribute("data-above", p.y > view.height - (raw.chat ? 128 : 55));
      if (!reposition && motion && motion.x === p.x && motion.y === p.y) continue;
      const dx = motion ? p.x - motion.x : 0, dy = motion ? p.y - motion.y : 0;
      const distance = Math.hypot(dx, dy);
      const interval = motion ? now - motion.at : 0;
      // Original studio interpolation preserves stops and turns between samples.
      const continuing = motion && interval < 420 && dx * motion.dx + dy * motion.dy > .76 * distance * Math.hypot(motion.dx, motion.dy);
      const duration = !motion || reposition ? 0 : Math.min(raw.raised ? 125 : 260, Math.max(55, interval * .94), 90 + distance * 1.2);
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
      const { node, label } = ui3Cursors.create("studio-pointer studio-peer", point.location || "", color, point.tool);
      node.dataset.peer = id;
      view.layer.append(node);
      entry = { node, color, label, motion: null };
      peers.set(id, entry);
      visits?.update(peers.size);
    }
    if (point.chat !== entry.raw?.chat || point.typing !== entry.raw?.typing) {
      displayChat(entry.node, point.chat, point.typing);
    }
    entry.raw = point;
    entry.label.textContent = point.location || "";
    ui3Cursors.paint(entry.node, entry.color, point.tool);
    renderPeers(view, false, [entry]);
  }

  function impact(snapshot) {
    const view = geometry();
    if (!view || view.room !== snapshot.room) return;
    const impacts = [];
    for (const event of snapshot.highFives) {
      const [a, b] = event.points.map(point => project(point, view));
      if (a && b) impacts.push({ ...event, x: (a.x + b.x) / (2 * view.overlay.width), y: (a.y + b.y) / (2 * view.overlay.height) });
    }
    highFives.receive({ ...snapshot, highFives: impacts }, 0, view.layer);
  }

  function reset() {
    for (const { node } of peers.values()) node.remove();
    peers.clear();
    visits?.update(0);
  }

  function enterView(view) {
    if (shownRoom === view?.room) return;
    chat.close();
    connection?.close();
    visits?.close();
    visits = connection = null;
    reset();
    shownRoom = view?.room;
    if (!view) return;
    if (view.layer === layer) {
      visits = designerVisits(root.querySelector(".canvas__stage.is-active"), layer, itemsById, team);
    }
    connection = joinCursorRoom(shownRoom, {
      identify(id) {
        document.documentElement.dataset.cursorColor = ui3Cursors.colorFor(id);
        document.dispatchEvent(new Event("studio-color"));
      },
      objects: view.layer === layer && ["all", "inspiration", "work", "play"].includes(collection)
        ? camera.current.objects : null,
      receive, impact, reset,
    });
  }

  function publish() {
    timer = null;
    const view = geometry();
    enterView(view);
    if (!connection) return;
    last = performance.now();
    const point = localPresence(view);
    const data = document.documentElement.dataset;
    connection.send(point && { ...point, tool: data.cursorTool || "DEFAULT", city: data.cursorLocation || null, ...chat.presence() });
    if (point?.palm) timer = setTimeout(publish, 1000);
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
    schedule();
  }

  function hidePointer() {
    if (!pointer.active) return;
    pointer.active = false;
    chat.close();
    schedule();
  }

  const tracking = { capture: true, passive: true };
  for (const type of ["pointermove", "pointerdown", "pointerup"]) document.addEventListener(type, follow, tracking);
  document.addEventListener("pointerout", event => { if (!event.relatedTarget) hidePointer(); }, tracking);
  document.addEventListener("pointerup", event => { if (event.pointerType === "touch") hidePointer(); }, tracking);
  document.addEventListener("pointercancel", hidePointer, tracking);
  window.addEventListener("blur", hidePointer);
  for (const event of ["studio-palm", "studio-tool", "studio-location"]) document.addEventListener(event, schedule);

  function reproject() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const view = geometry();
      enterView(view);
      renderPeers(view, true);
      schedule();
    });
  }

  function cameraMoved() {
    reproject();
    clearTimeout(settled);
    settled = setTimeout(() => {
      visits?.reframe();
      reproject();
    }, 550);
  }
  root.addEventListener("gallery-camera", cameraMoved);
  root.addEventListener("gallery-layout-motion", cameraMoved);
  const observer = new MutationObserver(reproject);
  observer.observe(app, { attributes: true, attributeFilter: ["inert", "class", "data-section"] });
  observer.observe(lightbox, { attributes: true, attributeFilter: ["hidden"] });
  observer.observe(artworkHost, { attributes: true, attributeFilter: ["hidden", "data-studio-artwork"] });
  const resize = new ResizeObserver(reproject);
  resize.observe(artworkHost);
  resize.observe(layer);

  function leave() {
    clearTimeout(timer);
    clearTimeout(settled);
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
