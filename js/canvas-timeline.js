import chronology from "../content/chronology.json" with { type: "json" };

// Keep year-only dates at their original precision. Codes break ties and
// keep undated works in a stable order across visitors and filters.
export function layoutTimeline(items, aspects = new Map()) {
  const entries = items.map(item => ({ item, ...chronology[item.code] }));
  entries.sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") ||
    a.item.code.localeCompare(b.item.code));

  const pieces = [];
  const labels = [];
  let cursor = 0;
  let previousYear;
  for (const { item, date, kind, source } of entries) {
    const year = date?.slice(0, 4) || "Undated";
    const first = year !== previousYear;
    if (first && previousYear) cursor += date ? 104 : 210;

    const aspect = aspects.get(item.id) || 1;
    const w = Math.round(258 * Math.min(aspect, 1));
    const h = Math.round(w / aspect);
    const width = Math.max(176, w);
    pieces.push({ item, id: item.id, x: cursor + (width - w) / 2, y: 270 - h, w, h, rot: 0 });
    const detail = date ? kind + " " + date : "Date unknown";
    labels.push({ x: cursor, year: first ? year : "", code: item.code, detail, source });
    cursor += width + 48;
    previousYear = year;
  }
  return { pieces, labels, bounds: { minX: -20, minY: 0, maxX: cursor, maxY: 420 } };
}

export function drawTimeline(world, timeline) {
  const line = document.createElement("div");
  line.className = "canvas-timeline";
  line.style.width = timeline.bounds.maxX + "px";
  for (const { x, year, code, detail, source } of timeline.labels) {
    const entry = document.createElement("div");
    entry.className = "timeline-entry";
    entry.style.left = x + "px";
    const heading = document.createElement("strong");
    heading.textContent = year;
    const stamp = document.createElement("span");
    stamp.textContent = detail;
    if (source) stamp.title = source;
    entry.append(heading, stamp, code);
    line.append(entry);
  }
  world.append(line);
  return line;
}
