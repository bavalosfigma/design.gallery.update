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

test("the capture zone is circular and measured between centers in world pixels", () => {
  const target = piece("base", -100, 83, 380, 250, 15);
  assert.equal(magneticOffset(piece("new", -52, 83), [target]).id, "base");
  assert.equal(magneticOffset(piece("new", -65, 118), [target]), null);
  assert.equal(magneticOffset(piece("new", -51.9, 83), [target]), null);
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
  const top = { ...piece("top", 36), z: 9 };
  const farther = { ...piece("far", 44), z: 9 };
  const outside = { ...piece("outside", 49), z: 10 };
  const targets = [bottom, top, farther, outside];
  assert.equal(magneticOffset(moving, targets).id, "top");
  assert.equal(magneticOffset(moving, targets.reverse()).id, "top");
});

test("a latch resists jitter and releases or hands off beyond the outer radius", () => {
  const base = piece(0);
  const other = { ...piece("other", 62), z: 12 };
  assert.equal(magneticOffset(piece("new", 55), [base]), null);
  assert.equal(magneticOffset(piece("new", 62), [other, base], 0).id, 0);
  assert.equal(magneticOffset(piece("new", 62.1), [base], 0), null);
  assert.equal(magneticOffset(piece("new", 63), [other, base], 0).id, "other");
  assert.equal(magneticOffset(piece("new", 62), [other], 0).id, "other");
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
