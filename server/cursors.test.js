import assert from "node:assert/strict";
import { on, once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { WebSocket } from "ws";
import { attachCursors } from "./cursors.js";

const point = { x: 0.4, y: 0.5, work: "team-310", tool: "HAND" };

async function start(t, allowedOrigin) {
  const server = createServer();
  const stop = attachCursors(server, allowedOrigin);
  t.after(() => {
    stop();
    server.close();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const host = "127.0.0.1:" + server.address().port;
  return async (origin = "http://" + host) => {
    const socket = new WebSocket("ws://" + host + "/api/cursors", { origin });
    const messages = on(socket, "message");
    const read = async () => JSON.parse((await messages.next()).value[0]);
    const { self } = await read();
    assert.match(self, /^[0-9a-f]+$/);
    return { id: self, socket, read, send: (data) => socket.send(JSON.stringify(data)) };
  };
}

test("shares current peers, isolates rooms and clears departed cursors", { timeout: 3000 }, async (t) => {
  const connect = await start(t);
  const a = await connect();
  const b = await connect();
  const room = "person:leo";
  a.send({ room, point: { ...point, name: "ignored" }, id: "spoof" });
  b.send({ room, point: null });
  assert.deepEqual(await b.read(), { room, point, id: a.id });

  b.send({ room, point });
  assert.deepEqual(await a.read(), { room, point, id: b.id });
  const blank = { x: -90, y: 380, tool: "HAND_CLOSED", gridWidth: 215 };
  b.send({ room, point: blank });
  assert.deepEqual(await a.read(), { room, id: b.id, point: blank });
  b.send({ room: "all", point });
  assert.deepEqual(await a.read(), { room, point: null, id: b.id });
  b.send({ room: "all", point: { x: -90, y: 380, tool: "HAND_CLOSED" } });
  b.send({ room, point });
  assert.deepEqual(await a.read(), { room, point, id: b.id });
  a.send({ room, point: null });
  assert.deepEqual(await b.read(), { room, point, id: a.id });
  assert.deepEqual(await b.read(), { room, point: null, id: a.id });
  b.socket.close();
  assert.deepEqual(await a.read(), { room, point: null, id: b.id });
});

test("rejects other origins, invalid points and arbitrary rooms", { timeout: 3000 }, async (t) => {
  const origin = "https://gallery.example";
  const connect = await start(t, origin);
  await assert.rejects(connect());
  for (const data of [
    { room: "all", point: { ...point, x: 2 } },
    { room: "all", point: { ...point, tool: "BOT" } },
    { room: "all", point: { ...point, y: null } },
    { room: "all", point: { x: 4, y: 5, tool: "DEFAULT", gridWidth: -1 } },
    { room: "../", point },
  ]) {
    const peer = await connect(origin);
    peer.send(data);
    await once(peer.socket, "close");
  }
});

test("an idle cursor expires while the visitor stays connected", { timeout: 3000 }, async (t) => {
  const connect = await start(t);
  const watcher = await connect();
  const visitor = await connect();
  const room = "all";
  watcher.send({ room, point: null });
  visitor.send({ room, point });
  assert.deepEqual(await watcher.read(), { room, id: visitor.id, point });
  const later = Date.now() + 12_001;
  t.mock.method(Date, "now", () => later);
  assert.deepEqual(await watcher.read(), { room, id: visitor.id, point: null });
  visitor.send({ room, point });
  assert.deepEqual(await watcher.read(), { room, id: visitor.id, point });
});
