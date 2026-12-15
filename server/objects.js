import site from "../content/site.json" with { type: "json" };

const HOLD_MS = 6_000;
const EMPTY_MS = 30 * 60_000;
const LIFT = new Set(["drag", "drop", "flip", "fan"]);
const RESTORE = new Set(["undo", "redo", "reset"]);
const codesByRoom = new Map(site.categories.map(({ slug, folder }) => [
  slug,
  new Set(site.grid.filter((item) => slug === "all" || item.folder === folder).map((item) => item.code)),
]));

const coordinate = (value) => Number.isFinite(value) && Math.abs(value) <= 1e6;

function readPieces(room, input) {
  const allowed = codesByRoom.get(room);
  if (!Array.isArray(input) || !input.length || input.length > allowed.size) return;
  const seen = new Set();
  const pieces = [];
  for (const item of input) {
    if (!item || !allowed.has(item.code) || seen.has(item.code)) return;
    const { code, x, y, z, back, fromX, fromY } = item;
    if (!coordinate(x) || !coordinate(y) || typeof back !== "boolean") return;
    if (!Number.isInteger(z) || z < 0 || z > 1e9) return;
    if (fromX !== undefined && !coordinate(fromX)) return;
    if (fromY !== undefined && !coordinate(fromY)) return;
    seen.add(code);
    pieces.push({ code, x, y, z, back, fromX, fromY });
  }
  return pieces;
}

// Check the entire pile before changing any claims. Its layers stay reserved
// through every drag update and the drop, even if a second pile is lifted.
function prepare(board, id, action, pieces) {
  const held = (action === "drag" || action === "drop") && board.held.get(id);
  if (held) {
    const pile = new Map(held.event.pieces.map((piece) => [piece.code, piece]));
    if (pile.size !== pieces.length || pieces.some((piece) => !pile.has(piece.code))) return false;
    for (const piece of pieces) {
      const prior = pile.get(piece.code);
      piece.z = prior.z;
      piece.fromX = prior.fromX ?? piece.fromX;
      piece.fromY = prior.fromY ?? piece.fromY;
    }
    pieces.sort((a, b) => a.z - b.z);
    return true;
  }

  const codes = new Set(pieces.map((piece) => piece.code));
  let top = 16;
  for (const claim of board.held.values()) {
    for (const pose of claim.event.pieces) {
      if (codes.has(pose.code)) return false;
      top = Math.max(top, pose.z);
    }
  }
  if (LIFT.has(action)) {
    for (const pose of board.pieces.values()) top = Math.max(top, pose.z);
    pieces.sort((a, b) => a.z - b.z);
    for (const piece of pieces) piece.z = ++top;
  }
  return true;
}

function heldEvents(board) {
  return Array.from(board.held.values(), (claim) => claim.event);
}

export function createObjectRelay(send) {
  const boards = new Map();

  function broadcast(board, event) {
    for (const peer of board.peers) send(peer, event);
  }

  function cancel(board, id) {
    board.held.delete(id);
    broadcast(board, { room: board.room, action: "cancel", id, pieces: [] });
  }

  function leave(socket) {
    const board = boards.get(socket.room);
    if (!board?.peers.has(socket)) return;
    if (board.held.has(socket.id)) cancel(board, socket.id);
    board.peers.delete(socket);
    if (!board.peers.size) board.expires = Date.now() + EMPTY_MS;
  }

  function sweep(now) {
    for (const board of boards.values()) {
      if (now >= board.expires) boards.delete(board.room);
      for (const [id, claim] of board.held) {
        if (now >= claim.expires) cancel(board, id);
      }
    }
  }

  function receive(socket, { room, action, pieces: input }, now) {
    if (room !== socket.room || !codesByRoom.has(room)) return false;
    sweep(now);
    const { id } = socket;
    let board = boards.get(room);
    if (action === "sync") {
      if (!board) {
        board = { room, peers: new Set(), pieces: new Map(), held: new Map() };
        boards.set(room, board);
      }
      board.expires = Infinity;
      board.peers.add(socket);
      send(socket, { room, action, pieces: [...board.pieces.values()], held: heldEvents(board) });
      return true;
    }
    if (!board?.peers.has(socket)) return false;
    if (action === "cancel") {
      cancel(board, id);
      return true;
    }
    if (!LIFT.has(action) && !RESTORE.has(action)) return false;
    const pieces = readPieces(room, input);
    if (!pieces) return false;
    if (!prepare(board, id, action, pieces)) {
      const current = pieces.map((piece) => board.pieces.get(piece.code)).filter(Boolean);
      send(socket, { room, action: "reject", pieces: current, held: heldEvents(board) });
      return true;
    }

    const event = { room, action, id, pieces };
    if (action === "drag") {
      board.held.set(id, { event, expires: now + HOLD_MS });
    } else {
      if (action === "drop") board.held.delete(id);
      for (const piece of pieces) {
        const old = board.pieces.get(piece.code);
        piece.fromX = old?.x ?? piece.fromX ?? piece.x;
        piece.fromY = old?.y ?? piece.fromY ?? piece.y;
        Object.assign(piece, { by: id, at: now, kind: action, location: socket.location });
        board.pieces.set(piece.code, piece);
      }
    }
    broadcast(board, event);
    return true;
  }

  return { receive, leave, sweep };
}
