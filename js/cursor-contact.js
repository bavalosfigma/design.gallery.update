// The relay and same-browser windows share the original studio's hit testing.
export const LEASE_MS = 12_000;
const TOOLS = new Set(["DEFAULT", "PEN", "HAND", "HAND_CLOSED", "CLICK", "TEXT"]);

export function cursorText(value) {
  if (typeof value !== "string") return "";
  // Allow international text and emoji, but no embedded control or direction overrides.
  return Array.from(value.replace(/[\p{Cc}\p{Cs}\u2028-\u202e\u2066-\u2069]/gu, "")).slice(0, 52).join("");
}

function cursorCity(value) {
  if (typeof value !== "string") return null;
  const city = value.trim();
  return city.length <= 100 && /\p{L}/u.test(city) && !/[\p{C}<>]/u.test(city) ? city : null;
}

function finitePoint(point) {
  return [point.x, point.y].every((n) => Number.isFinite(n) && Math.abs(n) <= 1_000_000);
}

// Copy only the fields used for projecting and animating the cursor.
// A null point means the visitor is watching. Undefined indicates invalid input.
export function cursorPoint(room, point) {
  if (point === null) return null;
  if (!point || !finitePoint(point)) return;
  const { x, y, space, work, tool } = point;
  if (typeof space !== "string" || !TOOLS.has(tool)) return;
  if (room.startsWith("artwork/")) {
    if (space !== room || work != null || x < 0 || x > 1 || y < 0 || y > 1) return;
  } else if (!/^[\w:-]{1,160}$/.test(space)) return;
  if (work != null && (!finitePoint(work) || typeof work.id !== "string" || !/^[\w.-]{1,250}$/.test(work.id))) return;

  const chat = cursorText(point.chat);
  let palm = null;
  if (point.palm) {
    const { width, height, workWidth, workHeight } = point.palm;
    const dims = work ? [width, height, workWidth, workHeight] : [width, height];
    if (!dims.every((n) => Number.isFinite(n) && n > 0 && n <= 32768)) return;
    palm = { width, height, workWidth, workHeight };
  }
  return {
    space, x, y, tool, palm, city: cursorCity(point.city),
    ...(chat && { chat, typing: point.typing === true }),
    work: work ? { id: work.id, x: work.x, y: work.y } : null,
  };
}

function position({ space, x, y, work }) {
  return { space, x, y, work };
}

export function visitor(point) {
  return point && {
    ...position(point), tool: point.tool, location: point.city,
    ...(point.chat && { chat: point.chat, typing: point.typing }),
    region: "poster", raised: Boolean(point.palm),
  };
}

function touching(p, q) {
  if (!p?.palm || !q?.palm) return false;
  const sameWall = p.space === q.space;
  if (!sameWall && (!p.work || p.work.id !== q.work?.id)) return false;
  // The smaller display scale sets the original 80 CSS-pixel contact radius.
  const dx = sameWall ? (p.x - q.x) * Math.min(p.palm.width, q.palm.width)
    : (p.work.x - q.work.x) * Math.min(p.palm.workWidth, q.palm.workWidth);
  const dy = sameWall ? (p.y - q.y) * Math.min(p.palm.height, q.palm.height)
    : (p.work.y - q.work.y) * Math.min(p.palm.workHeight, q.palm.workHeight);
  return dx * dx + dy * dy < 6400;
}

// Only the first contact claps. Fingers must separate before the next one.
// Weak keys release contact history when either visitor disconnects.
const pairs = new WeakMap();
export function highFive(me, peer, now) {
  const [a, b] = me.id < peer.id ? [me, peer] : [peer, me];
  const previous = pairs.get(a)?.get(b);
  if (!touching(a.point, b.point)) {
    if (previous) previous.touching = false;
    return;
  }
  if (previous?.room === me.room && (previous.touching || now - previous.at < 850)) return;
  if (!pairs.has(a)) pairs.set(a, new WeakMap());
  pairs.get(a).set(b, { room: me.room, touching: true, at: now });
  return { a: a.id, b: b.id, at: now, points: [position(a.point), position(b.point)] };
}
