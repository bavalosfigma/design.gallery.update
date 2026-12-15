import { visitorLocation, locationUpdates } from "./visitor-location.js";

// The relay assigns transient identities. Only a display label goes on the wire.
export function joinCursorRoom(room, { identify, receive, reset, objects }) {
  const endpoint = import.meta.env.CURSOR_ENDPOINT;
  if (!endpoint) return localRoom(room, identify, receive);

  let socket;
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
      socket.send(JSON.stringify({ room, point, location: visitorLocation }));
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
        identify(message.self);
        write(Date.now() - lastMove < 12000 ? current : null);
        if (objects) {
          objects.connect(message.self, share);
          share("sync");
        }
      } else if (message?.room === room) {
        if (message.action) objects?.receive(message);
        else receive(message.id, message.point, message.location);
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

  const relabel = () => write(Date.now() - lastMove < 12000 ? current : null);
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
function localRoom(room, identify, receive) {
  const id = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, "0");
  identify(id);
  let channel;
  try {
    channel = new BroadcastChannel("gallery:" + location.pathname + ":" + room);
  } catch {
    // Some private browsing modes disallow same-origin channels.
  }
  if (channel) channel.onmessage = ({ data }) => receive(data.id, data.point, data.location);
  function send(point) {
    channel?.postMessage({ id, point, location: visitorLocation });
  }
  return {
    send,
    close() {
      send(null);
      channel?.close();
    },
  };
}
