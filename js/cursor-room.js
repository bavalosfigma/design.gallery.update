import { visitorLocation, locationUpdates } from "./visitor-location.js";
import { LEASE_MS, cursorPoint, highFive, visitor } from "./cursor-contact.js";
import { joinFigmaRoom } from "./figma-room.js";

// The relay assigns transient identities. No names or simulated cursors go on the wire.
export function joinCursorRoom(room, { identify = () => {}, receive, reset, impact = () => {}, objects }) {
  if (import.meta.env.MODE === "cms") return joinFigmaRoom(room, { identify, receive, reset, impact });
  const endpoint = import.meta.env.CURSOR_ENDPOINT;
  if (!endpoint) return localRoom(room, identify, receive, impact);

  let socket;
  let self;
  let retry;
  let delay = 1000;
  let closed = false;
  let current = null;
  let lastMove = 0;

  function send(point) {
    current = point;
    lastMove = Date.now();
    write(point);
  }

  function write(point) {
    if (socket?.readyState === WebSocket.OPEN && socket.bufferedAmount < 8192) {
      socket.send(JSON.stringify({ room, point, location: objects ? visitorLocation : undefined }));
    }
  }

  function share(action, pieces) {
    if (socket?.readyState !== WebSocket.OPEN) return;
    if (action === "drag" && socket.bufferedAmount > 32768) return;
    socket.send(JSON.stringify({ room, action, pieces }));
  }

  function connect() {
    try {
      socket = new WebSocket(endpoint);
    } catch {
      // An invalid or blocked endpoint should never block the gallery.
      return;
    }
    socket.onmessage = ({ data }) => {
      if (closed) return;
      let message;
      try {
        message = JSON.parse(data);
      } catch {
        return;
      }
      if (message?.self) {
        delay = 1000;
        self = message.self;
        identify(self);
        write(Date.now() - lastMove < LEASE_MS ? current : null);
        if (objects) {
          objects.connect(self, share);
          share("sync");
        }
      } else if (message?.room === room) {
        if (message.action) objects?.receive(message);
        else if (message.highFives) impact({ self, ...message });
        else receive(message.id, message.point);
      }
    };
    socket.onclose = () => {
      if (closed) return;
      objects?.disconnect();
      reset();
      retry = setTimeout(connect, delay);
      delay = Math.min(30000, delay * 2);
    };
  }

  const relabel = () => write(Date.now() - lastMove < LEASE_MS ? current : null);
  locationUpdates.addEventListener("change", relabel);
  connect();
  return {
    send,
    close() {
      closed = true;
      locationUpdates.removeEventListener("change", relabel);
      objects?.disconnect();
      clearTimeout(retry);
      socket?.close();
    },
  };
}

// Unconfigured GitHub Pages builds can still share between visible windows.
function localRoom(room, identify, receive, impact) {
  const id = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, "0");
  identify(id);
  let channel;
  try {
    channel = new BroadcastChannel("gallery:" + location.pathname + ":" + room);
  } catch {
    // Some private browsing modes disallow same-origin channels.
  }
  const visitors = new Map();

  function update(key, point) {
    const me = visitors.get(key) || { id: key, room };
    clearTimeout(me.expiry);
    if (!point) {
      visitors.delete(key);
      if (key !== id) receive(key, null);
      return;
    }
    me.point = point;
    me.expiry = setTimeout(() => update(key, null), LEASE_MS);
    visitors.set(key, me);
    if (key !== id) receive(key, visitor(point));

    const serverTime = Date.now();
    const highFives = [];
    for (const peer of visitors.values()) {
      if (peer === me) continue;
      const event = highFive(me, peer, serverTime);
      if (event) highFives.push(event);
    }
    if (highFives.length) impact({ self: id, room, serverTime, highFives });
  }

  if (channel) channel.onmessage = ({ data }) => {
    if (typeof data?.id !== "string" || !/^[0-9a-f]{8}$/.test(data.id) || data.id === id) return;
    const point = cursorPoint(room, data.point);
    if (point !== undefined) update(data.id, point);
  };
  return {
    send(point) {
      if (!channel) return;
      const safe = cursorPoint(room, point);
      if (safe === undefined) return;
      channel.postMessage({ id, point: safe });
      update(id, safe);
    },
    close() {
      for (const peer of visitors.values()) clearTimeout(peer.expiry);
      channel?.postMessage({ id, point: null });
      channel?.close();
    },
  };
}
