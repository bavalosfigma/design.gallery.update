const ENTER = 48;
const EXIT = 62;
const DEG = Math.PI / 180;

// Work in the moving print's axes. The usual stagger follows the bottom
// print, but a larger top print may need a little more travel on one axis.
function stagger(moving, target) {
  const angle = (moving.rot ?? 0) * DEG;
  const delta = (target.rot ?? 0) * DEG - angle;
  const c = Math.cos(delta);
  const s = Math.sin(delta);
  const scale = Math.min(1, Math.min(moving.w, moving.h, target.w, target.h) / 96);
  let x = (14 * c - 10 * s) * scale;
  let y = (14 * s + 10 * c) * scale;

  // Project the bottom print onto the upper one's axes. Expose 8px on the
  // easier side, limiting the extra jump for very different paper sizes.
  const width = target.w * Math.abs(c) + target.h * Math.abs(s);
  const height = target.w * Math.abs(s) + target.h * Math.abs(c);
  const extraX = (moving.w - width) / 2 + 8 * scale - Math.abs(x);
  const extraY = (moving.h - height) / 2 + 8 * scale - Math.abs(y);
  if (extraX > 0 && extraY > 0) {
    if (extraX <= extraY) x += Math.sign(x || 1) * Math.min(extraX, 24);
    else y += Math.sign(y || 1) * Math.min(extraY, 24);
  }
  return {
    x: x * Math.cos(angle) - y * Math.sin(angle),
    y: x * Math.sin(angle) + y * Math.cos(angle),
  };
}

// Always measure from the raw pointer-driven position, never the snapped one.
export function magneticOffset(moving, targets, latchedId = null) {
  const x = moving.x + moving.w / 2;
  const y = moving.y + moving.h / 2;
  let best = null;
  let nearest = Infinity;
  for (const target of targets) {
    if (target.id === moving.id) continue;
    const dx = target.x + target.w / 2 - x;
    const dy = target.y + target.h / 2 - y;
    const distance = dx * dx + dy * dy;
    const held = latchedId != null && target.id === latchedId;
    if (distance > (held ? EXIT : ENTER) ** 2) continue;
    const z = target.z ?? 0;
    if (held || !best || z > best.z || (z === best.z && distance <= nearest)) {
      best = { target, dx, dy, z };
      nearest = distance;
      if (held) break;
    }
  }
  if (!best) return null;
  const offset = stagger(moving, best.target);
  return { id: best.target.id, dx: best.dx + offset.x, dy: best.dy + offset.y };
}
