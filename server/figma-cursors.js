import { createHash } from "node:crypto";
import { LEASE_MS, cursorPoint } from "../js/cursor-contact.js";

const prefix = "gallery-cursor-v1-";

// A function invocation can land on any instance. Keep one replaceable state
// per tab in Payload's private KV collection, never a transcript or a profile.
export async function exchangeCursors(payload, update) {
  const { token, room, point, leave } = update ?? {};
  if (typeof token !== "string" || !/^[a-f0-9-]{36}$/.test(token) ||
      typeof room !== "string" || !/^(?:[\w:-]{1,160}|artwork\/[\w.-]{1,250})$/.test(room)) return;
  const self = createHash("sha256").update(token).digest("hex").slice(0, 32);
  const key = prefix + self;
  if (leave === true) {
    await payload.kv.delete(key);
    return { self };
  }
  const now = Date.now();
  let publish;
  if (point === null) publish = payload.kv.delete(key);
  else if (point !== undefined) {
    const safe = cursorPoint(room, point);
    if (!safe) return;
    // The Content API deep-merges JSON objects. Replace the state atomically
    // so omitted chat, city, palm and artwork fields really disappear.
    publish = payload.kv.set(key, { room, point: JSON.stringify(safe), at: now });
  }

  // A read without a point watches the room without renewing the pointer.
  const [snapshot] = await Promise.all([
    payload.db.find({
      collection: "payload-kv", req: {}, limit: 128, pagination: false,
      where: { key: { contains: prefix } }, select: { key: true, data: true },
    }),
    publish,
  ]);
  const peers = [];
  const stale = [];
  for (const row of snapshot.docs) {
    if (row.key === key || !row.key.startsWith(prefix)) continue;
    const id = row.key.slice(prefix.length);
    if (!/^[a-f0-9]{32}$/.test(id)) continue;
    const { room: otherRoom, point: other, at } = row.data;
    if (typeof other !== "string" || now - at >= LEASE_MS) {
      // Normal exits delete immediately. Sweep abandoned tabs on subsequent requests.
      if (stale.length < 4) stale.push(payload.kv.delete(row.key));
    } else if (otherRoom === room && peers.length < 64) {
      peers.push({ id, point: JSON.parse(other), at });
    }
  }
  await Promise.allSettled(stale);
  return { self, peers, serverTime: now };
}
