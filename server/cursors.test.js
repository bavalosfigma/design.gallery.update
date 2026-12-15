import assert from "node:assert/strict";
import { on, once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { WebSocket } from "ws";
import { attachCursors } from "./cursors.js";

const position = { x: 850, y: 400, space: "scatter", work: { id: "team-310", x: 0.4, y: 0.5 } };
const point = { ...position, tool: "HAND" };
const visible = { ...point, region: "poster", raised: false, location: null };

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
  assert.deepEqual(await b.read(), { room, point: visible, id: a.id });

  b.send({ room, point });
  assert.deepEqual(await a.read(), { room, point: visible, id: b.id });
  const blank = { x: -90, y: 380, tool: "HAND_CLOSED", space: "grid-215" };
  b.send({ room, point: blank });
  assert.deepEqual(await a.read(), { room, id: b.id, point: { ...visible, ...blank, work: null } });
  b.send({ room: "all", point });
  assert.deepEqual(await a.read(), { room, point: null, id: b.id });
  b.send({ room: "all", point: blank });
  b.send({ room, point });
  assert.deepEqual(await a.read(), { room, point: visible, id: b.id });
  a.send({ room, point: null });
  assert.deepEqual(await b.read(), { room, point: visible, id: a.id });
  assert.deepEqual(await b.read(), { room, point: null, id: a.id });
  b.socket.close();
  assert.deepEqual(await a.read(), { room, point: null, id: b.id });
});

test("rejects other origins, invalid points and arbitrary rooms", { timeout: 3000 }, async (t) => {
  const origin = "https://gallery.example";
  const connect = await start(t, origin);
  await assert.rejects(connect());
  for (const data of [
    { room: "artwork/cat", point: { space: "artwork/cat", x: 2, y: 0.3, tool: "HAND" } },
    { room: "all", point: { ...point, tool: "BOT" } },
    { room: "all", point: { ...point, y: null } },
    { room: "all", point: { ...point, palm: { width: 1, height: 0 } } },
    { room: "all", point: { ...point, work: { id: "../", x: 0, y: 0 } } },
    { room: "artwork/cat", point },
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
  assert.deepEqual(await watcher.read(), { room, id: visitor.id, point: visible });
  const later = Date.now() + 12_001;
  t.mock.method(Date, "now", () => later);
  assert.deepEqual(await watcher.read(), { room, id: visitor.id, point: null });
  visitor.send({ room, point });
  assert.deepEqual(await watcher.read(), { room, id: visitor.id, point: visible });
});

test("shares one impact across layouts, only for raised palms on the same work", { timeout: 3000 }, async (t) => {
  const connect = await start(t);
  const a = await connect();
  const b = await connect();
  const room = "all";
  const palm = { width: 1, height: 1, workWidth: 200, workHeight: 300 };
  a.send({ room, point: { ...point, palm, city: " Berlin " } });
  b.send({ room, point: null });
  assert.deepEqual(await b.read(), { room, point: { ...visible, raised: true, location: "Berlin" }, id: a.id });

  const grid = { ...position, space: "grid-220", x: 100, y: 100 };
  b.send({ room, point: { ...grid, tool: "HAND", palm, work: { ...point.work, id: "other" } } });
  assert.equal((await a.read()).point.work.id, "other");
  b.send({ room, point: { ...grid, tool: "HAND", palm } });
  assert.equal((await a.read()).point.raised, true);
  const clap = await a.read();
  assert.deepEqual(await b.read(), clap);
  assert.equal(clap.highFives.length, 1);
  const event = clap.highFives[0];
  assert.deepEqual([event.a, event.b], [a.id, b.id].sort());
  assert.deepEqual(event.points, event.a === a.id ? [position, grid] : [grid, position]);

  // Holding still must not start another animation.
  b.send({ room, point: { ...grid, tool: "HAND", palm } });
  b.send({ room, point: null });
  assert.equal((await a.read()).point.raised, true);
  assert.equal((await a.read()).point, null);
});

test("claps only inside the original 80px radius on an open artwork", { timeout: 3000 }, async (t) => {
  const connect = await start(t);
  const a = await connect();
  const b = await connect();
  const room = "artwork/team-310";
  const hand = { x: 0.5, y: 0.5, tool: "PEN", space: room, palm: { width: 640, height: 480 } };
  a.send({ room, point: hand });
  b.send({ room, point: null });
  assert.equal((await b.read()).point.raised, true);
  b.send({ room, point: { ...hand, x: 0.625 } });
  b.send({ room, point: { ...hand, x: 0.62 } });
  assert.equal((await a.read()).point.x, 0.625);
  assert.equal((await a.read()).point.x, 0.62);
  const clap = await a.read();
  assert.equal(clap.highFives.length, 1);
  assert.equal(clap.room, room);
  assert.deepEqual(clap, await b.read());
});

test("live chat is bounded, editable, and cleared with the current cursor", { timeout: 3000 }, async (t) => {
  const connect = await start(t);
  const a = await connect();
  const b = await connect();
  const room = "all";
  b.send({ room, point: null });
  const chat = "h👋".repeat(26);
  a.send({ room, point: { ...point, chat: "\u0000\u202E" + chat + "extra", typing: true } });
  assert.deepEqual(await b.read(), { room, id: a.id, point: { ...visible, chat, typing: true } });
  a.send({ room, point: { ...point, chat: "hi <3", typing: false } });
  assert.deepEqual(await b.read(), { room, id: a.id, point: { ...visible, chat: "hi <3", typing: false } });
  a.send({ room, point });
  assert.deepEqual(await b.read(), { room, id: a.id, point: visible });
  const late = await connect();
  late.send({ room, point: null });
  assert.deepEqual(await late.read(), { room, id: a.id, point: visible });
  a.send({ room, point: { ...point, chat: { html: "no" }, typing: true } });
  assert.deepEqual(await b.read(), { room, id: a.id, point: visible });
});

test("Figma Cloud shares just the latest state across requests and expires abandoned tabs", async (t) => {
  const { exchangeCursors } = await import("./figma-cursors.js");
  const rows = new Map([["keep-this", { untouched: true }]]);
  const client = () => ({
    kv: {
      set(key, value) {
        const prior = rows.get(key);
        if (prior && typeof value.point === "object") Object.assign(value, { point: { ...prior.point, ...value.point } });
        rows.set(key, value);
      },
      delete: (key) => rows.delete(key),
    },
    db: { find: () => ({ docs: [...rows].map(([key, data]) => ({ key, data })) }) },
  });
  const room = "artwork/print";
  const position = { x: 0.2, y: 0.5, space: room, tool: "HAND" };
  const token = crypto.randomUUID();
  const watcher = { room, token: crypto.randomUUID() };
  const read = (args = watcher) => exchangeCursors(client(), args);
  const tell = (point) => read({ room, token, point });

  assert.equal(await tell({ ...position, x: 2 }), undefined);
  assert.equal(await read({ ...watcher, token: "invalid" }), undefined);
  assert.equal(rows.size, 1);
  const { self } = await tell({ ...position, chat: "hi", typing: true });
  assert.notEqual(self, token);
  await tell({ ...position, chat: "hello", typing: false });
  assert.equal(rows.size, 2);
  const snapshot = await read();
  assert.equal(snapshot.peers.length, 1);
  assert.equal(snapshot.peers[0].id, self);
  assert.equal(snapshot.peers[0].point.chat, "hello");
  assert.equal(JSON.stringify(snapshot).includes(token), false);
  assert.equal((await read({ ...watcher, room: "all" })).peers.length, 0);
  await tell(position);
  assert.equal((await read()).peers[0].point.chat, undefined);
  await tell(null);
  assert.equal((await read()).peers.length, 0);
  await tell(position);
  await read({ token, room, leave: true });
  assert.equal(rows.size, 1);

  await tell(position);
  const later = Date.now() + 12_001;
  t.mock.method(Date, "now", () => later);
  assert.equal((await read()).peers.length, 0);
  assert.deepEqual([...rows.keys()], ["keep-this"]);
});
