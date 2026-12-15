import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { WebSocket, WebSocketServer } from "ws";
import { LEASE_MS, cursorPoint, highFive, visitor } from "../js/cursor-contact.js";
import { locationLabel } from "../js/location-label.js";
import { createObjectRelay } from "./objects.js";

function parseUpdate({ room, point }) {
  if (typeof room !== "string" || !/^(?:[\w:-]{1,160}|artwork\/[\w.-]{1,250})$/.test(room)) return;
  const safe = cursorPoint(room, point);
  if (safe !== undefined) return { room, point: safe };
}

function send(socket, payload) {
  if (socket.readyState !== WebSocket.OPEN) return;
  if (socket.bufferedAmount > 64 * 1024) return socket.terminate();
  socket.send(JSON.stringify(payload));
}

export function attachCursors(httpServer, allowedOrigin) {
  // Whole-gallery gestures can include every print in a single message.
  const relay = new WebSocketServer({ noServer: true, maxPayload: 24 * 1024 });
  const clients = relay.clients;
  const objects = createObjectRelay(send);

  function upgrade(req, socket, head) {
    // Vite's HMR socket shares this HTTP server.
    if (req.url !== "/api/cursors") return;
    const origin = allowedOrigin || (req.socket.encrypted ? "https://" : "http://") + req.headers.host;
    if (req.headers.origin !== origin || clients.size >= 64) return socket.destroy();
    relay.handleUpgrade(req, socket, head, connect);
  }

  function publish(socket, point) {
    const { id, room, location } = socket;
    if (!point && !socket.point) return;
    socket.point = point;
    const now = Date.now();
    const message = { id, room, point: visitor(point), location };
    const highFives = [];
    for (const peer of clients) {
      if (peer === socket || peer.room !== room) continue;
      send(peer, message);
      if (point && (!peer.point || now - peer.updated >= LEASE_MS)) continue;
      const event = highFive(socket, peer, now);
      if (event) highFives.push(event);
    }
    // Send the palm update first so each browser can find both hands.
    if (highFives.length) {
      for (const peer of clients) {
        if (peer.room === room) send(peer, { room, serverTime: now, highFives });
      }
    }
  }

  function connect(socket) {
    socket.id = randomBytes(12).toString("hex");
    socket.alive = true;
    send(socket, { self: socket.id });
    socket.on("pong", () => { socket.alive = true; });
    socket.on("error", () => socket.terminate());
    socket.on("close", () => {
      objects.leave(socket);
      publish(socket, null);
    });

    let windowStart = Date.now();
    let cursors = 0;
    let actions = 0;
    socket.on("message", (data, binary) => {
      if (socket.readyState !== WebSocket.OPEN) return;
      if (binary) return socket.terminate();
      const now = Date.now();
      if (now - windowStart >= 1000) {
        windowStart = now;
        cursors = 0;
        actions = 0;
      }
      let message;
      try {
        message = JSON.parse(data);
      } catch {
        return socket.terminate();
      }
      if (!message || typeof message !== "object") return socket.terminate();
      if (message.action !== undefined && message.point === undefined) {
        if (++actions > 40 || !objects.receive(socket, message, now)) socket.terminate();
        return;
      }
      if (++cursors > 40 || data.length > 1024) return socket.terminate();
      const update = parseUpdate(message);
      if (!update) return socket.terminate();

      const { room, point } = update;
      if (room !== socket.room) {
        objects.leave(socket);
        publish(socket, null);
        socket.room = room;
        for (const peer of clients) {
          if (peer !== socket && peer.room === room && peer.point && now - peer.updated < LEASE_MS) {
            send(socket, { room, id: peer.id, point: visitor(peer.point), location: peer.location });
          }
        }
      }
      // A visitor may share a label for moves without sharing a city on their pointer.
      const label = message.location !== undefined ? message.location : message.point?.city;
      if (label !== undefined) socket.location = locationLabel(label);
      if (point && message.point.city === undefined) point.city = socket.location ?? null;
      socket.updated = now;
      publish(socket, point);
    });
  }

  // A motionless pointer expires even if its owner is still watching.
  let ticks = 0;
  const sweep = setInterval(() => {
    objects.sweep(Date.now());
    const ping = ++ticks % 10 === 0;
    for (const socket of clients) {
      if (socket.point && Date.now() - socket.updated >= LEASE_MS) publish(socket, null);
      if (!ping) continue;
      if (!socket.alive) socket.terminate();
      else if (socket.readyState === WebSocket.OPEN) {
        socket.alive = false;
        socket.ping();
      }
    }
  }, 1000);
  sweep.unref();

  function close() {
    clearInterval(sweep);
    httpServer.off("upgrade", upgrade);
    httpServer.off("close", close);
    for (const socket of clients) socket.terminate();
    relay.close();
  }
  httpServer.on("upgrade", upgrade);
  httpServer.once("close", close);
  return close;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = createServer((req, res) => res.writeHead(404).end());
  server.on("upgrade", (req, socket) => {
    if (req.url !== "/api/cursors") socket.destroy();
  });
  attachCursors(server, process.env.CURSOR_ORIGIN);
  server.listen(Number(process.env.PORT || 8787));
}
