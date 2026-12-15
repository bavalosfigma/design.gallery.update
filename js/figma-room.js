import { LEASE_MS, cursorPoint, highFive, visitor } from "./cursor-contact.js";

// Figma Cloud serves request/response functions. Coalesce pointer samples
// while a snapshot is in flight and back off when there is nothing to send.
export function joinFigmaRoom(room, { identify, receive, reset, impact }) {
  const token = crypto.randomUUID();
  const peers = new Map();
  const me = { room };
  let timer, pending, inFlight, closed, visible;
  let nextSend = 0, retry = 0, lastUpdate = 0;

  function request(fields, keepalive = false) {
    return fetch("/api/cursors", {
      method: "POST", headers: { "Content-Type": "application/json", "X-Gallery-Cursor": "1" },
      body: JSON.stringify({ token, room, ...fields }),
      keepalive, priority: "high", cache: "no-store", redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
  }

  function show({ self, peers: snapshot, serverTime }) {
    if (me.id !== self) {
      me.id = self;
      identify(self);
    }
    const current = new Set();
    const highFives = [];
    for (const { id, point, at } of snapshot) {
      const peer = peers.get(id) || { id, room };
      current.add(id);
      if (peer.at !== at) {
        Object.assign(peer, { point, at });
        peers.set(id, peer);
        receive(id, visitor(point));
      }
      const clap = highFive(me, peer, serverTime);
      if (clap) highFives.push(clap);
    }
    for (const id of peers.keys()) {
      if (!current.has(id)) {
        peers.delete(id);
        receive(id, null);
      }
    }
    if (highFives.length) {
      // Both clients need to sample the contact. Keep the meeting point
      // published through the clap animation before sending the next move.
      nextSend = Date.now() + 700;
      impact({ self, room, serverTime, highFives });
    }
  }

  function schedule() {
    if (closed || inFlight) return;
    clearTimeout(timer);
    const watchDelay = me.point?.palm ? 75 : peers.size || visible ? 260 : 1250;
    const idle = pending === undefined ? watchDelay : 0;
    timer = setTimeout(sync, Math.max(idle, nextSend - Date.now(), retry));
  }

  async function sync() {
    inFlight = true;
    const point = pending;
    pending = undefined;
    nextSend = Date.now() + 135;
    if (point !== undefined) {
      me.point = point;
      visible = Boolean(point);
    }
    if (Date.now() - lastUpdate >= LEASE_MS) {
      me.point = null;
      visible = false;
    }
    try {
      const response = await request({ point });
      if (!response.ok) throw Error("Cursor exchange unavailable");
      const data = await response.json();
      if (!closed) show(data);
      retry = 0;
    } catch {
      if (!closed) {
        if (pending === undefined && Date.now() - lastUpdate < LEASE_MS) pending = point;
        retry = Math.min(10_000, retry * 2 || 1000);
        peers.clear();
        reset();
      }
    } finally {
      inFlight = false;
      if (closed && point) leave();
      else schedule();
    }
  }

  function leave() {
    request({ leave: true }, true).catch(() => {});
  }

  schedule();
  return {
    send(point) {
      if (closed || (!point && !visible && !pending)) return;
      lastUpdate = Date.now();
      pending = cursorPoint(room, point);
      if (!point) nextSend = 0;
      schedule();
    },
    close() {
      closed = true;
      clearTimeout(timer);
      if (visible) leave();
    },
  };
}
