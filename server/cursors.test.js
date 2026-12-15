import assert from "node:assert/strict";
import { on, once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { WebSocket } from "ws";
import site from "../content/site.json" with { type: "json" };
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

const print = { code: "FD 025", x: -50.25, y: 60, z: 9, back: false };
const second = { ...print, code: "FD 026", z: 2 };

async function join(peer, room = "all") {
  peer.send({ room, point: null });
  peer.send({ room, action: "sync" });
  return peer.read();
}

test("normalized city labels follow cursors and reach late arrivals", { timeout: 3000 }, async (t) => {
  const connect = await start(t);
  const room = "all";
  const watcher = await connect();
  const visitor = await connect();
  await join(watcher);
  visitor.send({ room, point: null, location: "  Sa\u0303o\u00a0  Paulo  " });
  visitor.send({ room, point: { ...point, location: "ignored" } });
  const expected = { room, id: visitor.id, point, location: "São Paulo" };
  assert.deepEqual(await watcher.read(), expected);
  const late = await connect();
  late.send({ room, point: null });
  assert.deepEqual(await late.read(), expected);
  for (const location of ["St. John’s, NL", "東京 (UTC+09:00)", "America/Los_Angeles", "𠮷".repeat(48)]) {
    visitor.send({ room, point, location });
    assert.deepEqual(await watcher.read(), { ...expected, location });
  }
  visitor.send({ room, point: null, location: "Zürich" });
  assert.deepEqual(await watcher.read(), { ...expected, point: null, location: "Zürich" });
});

test("unsafe or oversized labels are omitted without disrupting cursors", { timeout: 3000 }, async (t) => {
  const connect = await start(t);
  const room = "all";
  const watcher = await connect();
  const visitor = await connect();
  await join(watcher);
  visitor.send({ room, point: null, location: "Tokyo" });
  for (const location of [
    "Paris\u202E", "A\u2066B\u2069", "L\u0000A", "New\nYork", "\tLondon", "Rome\u200B",
    "A\u034FB", "<b>Rome</b>", "𠮷".repeat(49), "   ", "---", 23, ["Oslo"], null,
  ]) {
    visitor.send({ room, point, location });
    assert.deepEqual(await watcher.read(), { room, id: visitor.id, point });
  }
});

test("each commit retains the socket label at that moment and ignores spoofed provenance", { timeout: 3000 }, async (t) => {
  const connect = await start(t);
  const room = "all";
  const a = await connect();
  const b = await connect();
  a.send({ room, point: null, location: "Tāmaki Makaurau" });
  await join(a);
  await join(b);
  const pieces = [print, second].map((piece) => ({ ...piece, location: "spoof" }));
  a.send({ room, action: "drop", pieces, location: "spoof" });
  const drop = await a.read();
  assert.deepEqual(await b.read(), drop);
  for (const piece of drop.pieces) assert.equal(piece.location, "Tāmaki Makaurau");
  a.send({ room, point: null, location: "Seoul" });
  assert.deepEqual((await join(a)).pieces, drop.pieces);
  assert.deepEqual((await join(await connect())).pieces, drop.pieces);
  b.send({ room, action: "flip", pieces: [pieces[0]] });
  assert.equal("location" in (await a.read()).pieces[0], false);
});

test("only opted-in peers share commits and late arrivals see the current board", { timeout: 3000 }, async (t) => {
  const connect = await start(t);
  const room = "all";
  const a = await connect();
  const legacy = await connect();
  const other = await connect();
  assert.deepEqual(await join(a), { room, action: "sync", pieces: [], held: [] });
  legacy.send({ room, point: null });
  await join(other, "inspiration");

  const before = Date.now();
  a.send({ room, action: "drop", id: "spoof", pieces: [
    { ...print, fromX: 0, fromY: -4, by: "spoof", at: 1, kind: "fan", extra: "ignored" },
  ] });
  const drop = await a.read();
  const { at } = drop.pieces[0];
  assert.ok(at >= before && at <= Date.now());
  assert.deepEqual(drop, {
    room, action: "drop", id: a.id,
    pieces: [{ ...print, z: 17, fromX: 0, fromY: -4, by: a.id, at, kind: "drop" }],
  });
  a.send({ room, action: "flip", pieces: [{ ...print, back: true }] });
  const flip = await a.read();
  assert.deepEqual(flip.pieces, [{
    ...print, z: 18, back: true, fromX: print.x, fromY: print.y, by: a.id, at: flip.pieces[0].at, kind: "flip",
  }]);
  assert.deepEqual(await join(await connect()), { room, action: "sync", pieces: flip.pieces, held: [] });
  assert.deepEqual(await join(other, "inspiration"), { room: "inspiration", action: "sync", pieces: [], held: [] });
  a.send({ room, point });
  assert.deepEqual(await legacy.read(), { room, id: a.id, point });
});

test("claims are atomic and a pile keeps its layers through concurrent drag, refresh and drop", { timeout: 3000 }, async (t) => {
  const connect = await start(t);
  const room = "all";
  const a = await connect();
  const b = await connect();
  await join(a);
  await join(b);
  const third = { ...print, code: "FD 027" };
  a.send({ room, action: "drop", pieces: [print] });
  const initial = await a.read();
  assert.deepEqual(await b.read(), initial);

  a.send({ room, action: "drag", pieces: [print, second] });
  const drag = await a.read();
  assert.deepEqual(drag, {
    room, action: "drag", id: a.id, pieces: [{ ...second, z: 18 }, { ...print, z: 19 }],
  });
  assert.deepEqual(await b.read(), drag);
  assert.deepEqual(await join(await connect()), { room, action: "sync", pieces: initial.pieces, held: [drag] });
  for (const action of ["drag", "drop", "flip", "reset", "undo", "redo", "fan"]) {
    b.send({ room, action, pieces: [third, print] });
    assert.deepEqual(await b.read(), { room, action: "reject", pieces: initial.pieces, held: [drag] });
  }
  b.send({ room, action: "drag", pieces: [third] });
  const other = await b.read();
  assert.deepEqual(other.pieces, [{ ...third, z: 20 }]);
  assert.deepEqual(await a.read(), other);

  const moved = [{ ...print, x: 56, z: 0 }, { ...second, x: 35, z: 28 }];
  for (const action of ["drag", "drop"]) {
    a.send({ room, action, pieces: moved });
    const next = await a.read();
    assert.deepEqual(await b.read(), next);
    assert.equal(next.action, action);
    assert.deepEqual(next.pieces.map(({ code, x, z }) => [code, x, z]), [[second.code, 35, 18], [print.code, 56, 19]]);
  }
  assert.deepEqual((await join(b)).held, [other]);
  b.send({ room, action: "cancel" });
  assert.deepEqual(await a.read(), { room, action: "cancel", id: b.id, pieces: [] });
  await b.read();
  b.send({ room, action: "fan", pieces: [second, print] });
  assert.deepEqual((await a.read()).pieces.map((piece) => piece.z), [20, 21]);
  for (const action of ["undo", "redo", "reset"]) {
    b.send({ room, action, pieces: [print, second] });
    const event = await a.read();
    assert.equal(event.action, action);
    assert.deepEqual(event.pieces.map((piece) => piece.z), [print.z, second.z]);
  }
});

test("a renewed hold survives cursor clearing, then expires or releases on exit", { timeout: 3000 }, async (t) => {
  const connect = await start(t);
  const room = "all";
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const watcher = await connect();
  await join(watcher);
  for (const exit of ["timeout", "change", "disconnect"]) {
    const peer = await connect();
    await join(peer);
    const move = { room, action: "drag", pieces: [print] };
    peer.send(move);
    assert.equal((await watcher.read()).action, "drag");
    now += 5000;
    peer.send({ room, point: null });
    peer.send(move);
    assert.equal((await watcher.read()).action, "drag");
    now += 2000;
    assert.equal((await join(watcher)).held.length, 1);
    if (exit === "timeout") now += 4001;
    if (exit === "change") peer.send({ room: "work", point: null });
    if (exit === "disconnect") peer.socket.close();
    assert.deepEqual(await watcher.read(), { room, action: "cancel", id: peer.id, pieces: [] });
    assert.deepEqual(await join(watcher), { room, action: "sync", pieces: [], held: [] });
  }
});

test("the last committed pose survives an empty room for 30 minutes", { timeout: 3000 }, async (t) => {
  const connect = await start(t);
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const a = await connect();
  await join(a);
  a.send({ room: "all", action: "drop", pieces: [print] });
  const { pieces } = await a.read();
  await join(a, "play");
  now += 29 * 60_000;
  const b = await connect();
  assert.deepEqual((await join(b)).pieces, pieces);
  await join(b, "work");
  now += 30 * 60_000;
  assert.deepEqual((await join(await connect())).pieces, []);
});

test("whole-gallery gestures and cursors each have room for 20 updates per second", { timeout: 3000 }, async (t) => {
  const connect = await start(t);
  const a = await connect();
  const room = "all";
  await join(a);
  const pieces = site.grid.map(({ code }, z) => ({ ...print, code, z, fromX: 45.1, fromY: -1 }));
  for (let i = 0; i < 20; i++) {
    a.send({ room, point });
    a.send({ room, action: "drag", pieces });
    assert.equal((await a.read()).pieces.length, pieces.length);
  }
  a.send({ room, action: "drop", pieces });
  const drop = await a.read();
  assert.equal(drop.pieces.length, pieces.length);
  assert.deepEqual((await join(a)).pieces, drop.pieces);
});

test("rejects malformed or unauthorized object messages before touching state", { timeout: 3000 }, async (t) => {
  const connect = await start(t);
  for (const pieces of [
    [], [print, print], [print, null], [print, { ...second, back: 1 }], [{ ...print, code: "FD 999" }],
    [{ ...print, x: "45" }], [{ ...print, fromY: 1e7 }], [{ ...print, z: 3.5 }],
  ]) {
    const peer = await connect();
    await join(peer);
    peer.send({ room: "all", action: "drop", pieces });
    await once(peer.socket, "close");
  }
  for (const [room, message] of [
    ["all", { room: "all", action: "drop", pieces: [print] }],
    ["all", { room: "work", action: "sync" }],
    ["person:leo", { room: "person:leo", action: "sync" }],
  ]) {
    const peer = await connect();
    peer.send({ room, point: null });
    peer.send(message);
    await once(peer.socket, "close");
  }
  const peer = await connect();
  await join(peer, "play");
  peer.send({ room: "play", action: "drop", pieces: [print] });
  await once(peer.socket, "close");
  assert.deepEqual((await join(await connect())).pieces, []);
});
