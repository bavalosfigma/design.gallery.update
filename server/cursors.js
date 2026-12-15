import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { WebSocket, WebSocketServer } from "ws";
import { locationLabel } from "../js/location-label.js";
import { createObjectRelay } from "./objects.js";

const LEASE_MS = 12_000;
const TOOLS = new Set(["DEFAULT", "HAND", "HAND_CLOSED"]);

// Identity comes from the connection, never from the point.
function parseUpdate({ room, point }) {
  if (typeof room !== "string" || !/^[\w:-]{1,160}$/.test(room)) return;
  if (point === null) return { room, point };
  if (typeof point !== "object") return;

  const { x, y, tool, work } = point;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !TOOLS.has(tool)) return;
  if (work !== undefined) {
    if (typeof work !== "string" || !/^[\w.-]{1,200}$/.test(work)) return;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    return { room, point: { x, y, tool, work } };
  }
  const gridWidth = point.gridWidth ?? 0;
  if (!Number.isInteger(gridWidth) || gridWidth < 0 || gridWidth > 32768) return;
  if (Math.abs(x) > 1e6 || Math.abs(y) > 1e6) return;
  return { room, point: { x, y, tool, gridWidth } };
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
    for (const peer of clients) {
      if (peer !== socket && peer.room === room) send(peer, { id, room, point, location });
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
          if (peer !== socket && peer.room === room && peer.point) {
            send(socket, { room, id: peer.id, point: peer.point, location: peer.location });
          }
        }
      }
      if (message.location !== undefined) socket.location = locationLabel(message.location);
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
