import test from "node:test";
import assert from "node:assert/strict";
import { magneticOffset } from "../js/magnets.js";

function piece(id, cx = 0, cy = 0, w = 240, h = 160, rot = 0, z = 1) {
  return Object.freeze({ id, x: cx - w / 2, y: cy - h / 2, w, h, rot, z });
}

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);
}

test("empty space and the lifted print itself never attract", () => {
  const moving = piece("print");
  assert.equal(magneticOffset(moving, []), null);
  assert.equal(magneticOffset(moving, [{ ...moving }], moving.id), null);
});

test("a typical print snaps within a 95px circle at normal zoom", () => {
  const target = piece("base", -100, 83, 380, 250, 15);
  assert.equal(magneticOffset(piece("new", -5, 83), [target]).id, "base");
  assert.equal(magneticOffset(piece("new", -32, 151), [target]), null);
  assert.equal(magneticOffset(piece("new", -4.9, 83), [target]), null);
});

test("split preview reaches farther and immediately lands in the same stack", () => {
  const target = piece("base");
  const moving = piece("new", -125);
  assert.equal(magneticOffset(moving, [target]), null);
  assert.deepEqual(magneticOffset(moving, [target], null, .57), { id: "base", dx: 139, dy: 10 });
  assert.equal(magneticOffset(piece("new", -126), [target], null, .57), null);
});

test("zoom keeps capture and release distinct even at the camera limits", () => {
  const target = piece("base");
  for (const [scale, capture, release] of [[.03, 150, 180], [.16, 150, 180], [2, 47.5, 59.375], [4, 36, 45]]) {
    const snap = (x, latch = null) => magneticOffset(piece("new", x), [target], latch, scale);
    assert.equal(snap(capture).id, "base");
    assert.equal(snap(capture + .125), null);
    assert.equal(snap(release, "base").id, "base");
    assert.equal(snap(release + .125, "base"), null);
  }
});

test("the smaller print adjusts the reach, with a ceiling for oversized pieces", () => {
  const large = piece("large", 0, 0, 420, 560);
  const small = piece("small", 93, 0, 64, 96);
  assert.equal(magneticOffset(large, [small]), null);
  assert.equal(magneticOffset(small, [large]), null);
  assert.equal(magneticOffset(large, [piece("other", 100, 0, 470, 350)]).id, "other");
  assert.equal(magneticOffset(large, [piece("other", 101, 0, 470, 350)]), null);
});

test("different approaches give the same landing, including fractional coordinates", () => {
  const target = piece("base", -17.5, 92.25, 265, 199);
  for (const [x, y] of [[-22, 63], [8, 122], [-17.5, 92.25]]) {
    const snap = magneticOffset(piece("new", x, y, 123, 147), [target]);
    close(x + snap.dx, -17.5 + 14);
    close(y + snap.dy, 92.25 + 10);
  }
});

test("topmost eligible print wins, breaking equal z ties by proximity", () => {
  const moving = piece("new");
  const bottom = piece("bottom");
  const top = { ...piece("top", 76), z: 9 };
  const farther = { ...piece("far", 90), z: 9 };
  const outside = { ...piece("outside", 96), z: 10 };
  const targets = [bottom, top, farther, outside];
  assert.equal(magneticOffset(moving, targets).id, "top");
  assert.equal(magneticOffset(moving, targets.reverse()).id, "top");
});

test("a latch resists jitter and releases or hands off beyond the outer radius", () => {
  const base = piece(0);
  const other = { ...piece("other", 118), z: 12 };
  assert.equal(magneticOffset(piece("new", 110), [base]), null);
  assert.equal(magneticOffset(piece("new", 118), [other, base], 0).id, 0);
  assert.equal(magneticOffset(piece("new", 119), [base], 0), null);
  assert.equal(magneticOffset(piece("new", 119), [other, base], 0).id, "other");
  assert.equal(magneticOffset(piece("new", 118), [other], 0).id, "other");
});

test("stagger follows the base rotation without changing either print", () => {
  for (const angle of [90, -90, 12, -17, 360]) {
    const top = piece("moving", 10, -29, 200, 130, -12);
    const base = piece("base", 0, 0, 260, 240, angle);
    const { dx, dy } = magneticOffset(top, [base]);
    const radians = angle * Math.PI / 180;
    close(10 + dx, 14 * Math.cos(radians) - 10 * Math.sin(radians));
    close(-29 + dy, 14 * Math.sin(radians) + 10 * Math.cos(radians));
  }
});

test("a larger moving print leaves an exposed edge even in a rotated stack", () => {
  const base = piece("base", 0, 0, 220, 130, -33);
  const top = piece("top", 0, 0, 280, 200, -33);
  const { dx, dy } = magneticOffset(top, [base]);
  const radians = -33 * Math.PI / 180;
  close(dx * Math.cos(radians) + dy * Math.sin(radians), 38);
  close(-dx * Math.sin(radians) + dy * Math.cos(radians), 10);
});

test("extreme size differences do not send a print flying", () => {
  const giant = piece("large", 0, 0, 870, 1230, 79);
  const base = piece("small", 0, 0, 110, 100, -9);
  const { dx, dy } = magneticOffset(giant, [base]);
  assert.ok(Math.hypot(dx, dy) < 48);
});
