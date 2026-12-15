import test from "node:test";
import assert from "node:assert/strict";
import { layoutTimeline } from "../js/canvas-timeline.js";
import site from "../content/site.json" with { type: "json" };
import chronology from "../content/chronology.json" with { type: "json" };

test("the timeline places each work once, in chronological order", () => {
  const { pieces, labels } = layoutTimeline(site.grid);
  assert.deepEqual(pieces.map(p => p.id).sort(), site.grid.map(item => item.id).sort());
  assert.deepEqual(labels.map(label => label.code), pieces.map(p => p.item.code));
  const dates = labels.map(({ code }) => chronology[code].date);
  assert.deepEqual(dates, [...dates].sort());
  for (const { code, detail, source } of labels) {
    const { date, kind } = chronology[code];
    assert.match(date, /^\d{4}(-\d{2}){0,2}$/);
    assert.equal(detail, kind + " " + date);
    if (!source) assert.equal(kind, "Sample date");
  }
  assert.deepEqual(layoutTimeline([...site.grid].reverse()).labels, labels);
});

test("new works without dates stay at the end until added to the chronology", () => {
  const added = { id: "new", code: "FD 999" };
  const { labels } = layoutTimeline([added, ...site.grid]);
  assert.equal(labels.at(-1).code, added.code);
  assert.equal(labels.at(-1).year, "Undated");
});

test("filtered works keep their aspect ratios and fit within a single strip", () => {
  const items = site.grid.filter(item => item.folder === "images_archive");
  const aspects = new Map(items.map((item, i) => [item.id, i % 2 ? 0.5 : 2]));
  const { pieces, bounds, labels } = layoutTimeline(items, aspects);
  assert.ok(pieces.length > 1);
  assert.equal(pieces.length, items.length);
  let right = bounds.minX;
  for (const [i, piece] of pieces.entries()) {
    assert.ok(piece.x > right);
    assert.equal(piece.w / piece.h, aspects.get(piece.id));
    assert.equal(piece.y + piece.h, 270);
    assert.ok(piece.y >= bounds.minY && piece.x >= labels[i].x);
    right = piece.x + piece.w;
  }
  assert.ok(right <= bounds.maxX);
});
