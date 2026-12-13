function hashString(value) {
  let h = 2166136261;
  const text = String(value);
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function overlaps(a, b, gap) {
  const dx = a.x + a.w / 2 - (b.x + b.w / 2);
  const dy = a.y + a.h / 2 - (b.y + b.h / 2);
  const overlapX = (a.w + b.w) / 2 + gap - Math.abs(dx);
  const overlapY = (a.h + b.h) / 2 + gap - Math.abs(dy);
  if (overlapX <= 0 || overlapY <= 0) return null;
  return { dx, overlapX, overlapY };
}

function separated(pieces, gap, iterations, maxStep) {
  for (let n = 0; n < iterations; n++) {
    let hit = false;
    for (let i = 0; i < pieces.length; i++) {
      for (let j = i + 1; j < pieces.length; j++) {
        const a = pieces[i];
        const b = pieces[j];
        const hitBox = overlaps(a, b, gap);
        if (!hitBox) continue;
        hit = true;
        let dx = a.x + a.w / 2 - (b.x + b.w / 2);
        let dy = a.y + a.h / 2 - (b.y + b.h / 2);
        const dist = Math.hypot(dx, dy);
        if (dist < 0.5) {
          const dir = mulberry32(hashString(`${a.id}\0${b.id}`))() * Math.PI * 2;
          dx = Math.cos(dir);
          dy = Math.sin(dir);
        } else {
          dx /= dist;
          dy /= dist;
        }
        const step = Math.min(maxStep, Math.min(hitBox.overlapX, hitBox.overlapY) / 2 + 0.35);
        a.x += dx * step;
        a.y += dy * step;
        b.x -= dx * step;
        b.y -= dy * step;
      }
    }
    if (!hit) break;
  }
}

/**
 * Clear space kept between piece boxes, before tilt.
 * Positive so neighbors sit apart instead of stacking on each other.
 */
export const PIECE_GAP = 96;

function pieceSize(rand) {
  return 220 + Math.round(rand() * 60);
}

function pieceTilt(rand) {
  const roll = rand();
  const sign = rand() < 0.5 ? -1 : 1;
  if (roll < 0.08) return sign * Math.round(rand() * 2);
  if (roll > 0.78) return sign * (11 + Math.round(rand() * 7));
  return sign * (5 + Math.round(rand() * 6));
}

/** Center distance at which two boxes just stop overlapping along ang. */
function axisClearance(anchor, piece, ang) {
  const cos = Math.abs(Math.cos(ang));
  const sin = Math.abs(Math.sin(ang));
  const needX = cos < 0.05 ? Infinity : (anchor.w + piece.w) / 2 / cos;
  const needY = sin < 0.05 ? Infinity : (anchor.h + piece.h) / 2 / sin;
  return Math.min(needX, needY);
}

/**
 * Drop pieces the way a messy file gets pasted: most land near something
 * already on the canvas, some get tossed farther, a few land in the open.
 * Sizes, tilts, and positions are seeded by id so a set always scatters
 * the same way. Nothing pulls neighbors back into even rows.
 */
export function layoutPieces(items, options = {}) {
  const gap = options.gap ?? PIECE_GAP;
  const margin = options.margin ?? 88;
  const maxHeight = options.maxHeight ?? Infinity;

  const pieces = items
    .map((item) => {
      const rand = mulberry32(hashString(item.id));
      let w = pieceSize(rand);
      const guess = 0.58 + rand() * 0.55;
      const ratio = item.width > 0 && item.height > 0 ? item.height / item.width : guess;
      let h = Math.round(w * ratio);
      if (h > maxHeight) {
        h = maxHeight;
        w = Math.round(maxHeight / ratio);
      }
      return {
        id: item.id,
        x: 0,
        y: 0,
        w,
        h,
        rot: pieceTilt(rand),
        z: 1 + Math.floor(rand() * 16),
      };
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  if (!pieces.length) {
    return { pieces, width: margin * 2, height: margin * 2 };
  }

  const area = pieces.reduce((sum, piece) => sum + piece.w * piece.h, 0);
  const span = Math.sqrt(area);
  const fieldW = Math.max(1280, Math.round(span * 1.15));
  const fieldH = Math.max(980, Math.round(span * 0.95));
  const seed =
    pieces.reduce((h, piece) => Math.imul(h ^ hashString(piece.id), 16777619), 0x6a11e7) >>> 0;
  const rng = mulberry32(seed);

  const first = pieces[0];
  first.x = fieldW * 0.46 - first.w / 2;
  first.y = fieldH * 0.42 - first.h / 2;

  const fits = (piece, count) => {
    for (let j = 0; j < count; j++) {
      if (overlaps(piece, pieces[j], gap)) return false;
    }
    return true;
  };

  for (let i = 1; i < pieces.length; i++) {
    const piece = pieces[i];
    const roll = rng();
    if (roll < 0.12) {
      let parked = false;
      for (let attempt = 0; attempt < 28; attempt++) {
        piece.x = margin + rng() * Math.max(1, fieldW - piece.w - margin * 2);
        piece.y = margin + rng() * Math.max(1, fieldH - piece.h - margin * 2);
        if (fits(piece, i)) {
          parked = true;
          break;
        }
      }
      if (parked) continue;
    }

    const anchor = pieces[Math.floor(rng() * i)];
    const ang = rng() * Math.PI * 2;
    const clear = axisClearance(anchor, piece, ang);
    let extra;
    if (roll < 0.34) extra = 96 + rng() * 180;
    else if (rng() < 0.4) extra = gap + rng() * 28;
    else extra = gap * 0.5 + rng() * rng() * 72;

    let parked = false;
    for (let step = 0; step < 16; step++) {
      const reach = clear + extra + step * 28;
      piece.x = anchor.x + anchor.w / 2 + Math.cos(ang) * reach - piece.w / 2;
      piece.y = anchor.y + anchor.h / 2 + Math.sin(ang) * reach - piece.h / 2;
      if (fits(piece, i)) {
        parked = true;
        break;
      }
    }
    if (!parked) {
      const reach = clear + extra + 240;
      piece.x = anchor.x + anchor.w / 2 + Math.cos(ang) * reach - piece.w / 2;
      piece.y = anchor.y + anchor.h / 2 + Math.sin(ang) * reach - piece.h / 2;
    }
  }

  separated(pieces, gap, 360, 16);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const piece of pieces) {
    minX = Math.min(minX, piece.x);
    minY = Math.min(minY, piece.y);
    maxX = Math.max(maxX, piece.x + piece.w);
    maxY = Math.max(maxY, piece.y + piece.h);
  }

  const shiftX = minX < margin ? margin - minX : 0;
  const shiftY = minY < margin ? margin - minY : 0;
  for (const piece of pieces) {
    piece.x = Math.round(piece.x + shiftX);
    piece.y = Math.round(piece.y + shiftY);
  }

  return {
    pieces,
    width: Math.round(maxX + shiftX + margin),
    height: Math.round(maxY + shiftY + margin),
  };
}

/** Equal cells, five across, with a shared 1px rule where neighbors meet. */
export const GRID_COLS = 5;

export function layoutGrid(items, { cellW, cellH, margin = 32, line = 1, gap = 0, cols = GRID_COLS } = {}) {
  const strideX = line > 0 ? cellW - line : cellW + gap;
  const strideY = line > 0 ? cellH - line : cellH + gap;
  const rows = Math.max(1, Math.ceil(items.length / cols));
  const pieces = items.map((item, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    return {
      id: item.id,
      x: margin + col * strideX,
      y: margin + row * strideY,
      w: cellW,
      h: cellH,
      rot: 0,
      z: 1,
    };
  });
  const width =
    margin * 2 + (line > 0 ? cols * cellW - (cols - 1) * line : cols * cellW + (cols - 1) * gap);
  const height =
    margin * 2 + (line > 0 ? rows * cellH - (rows - 1) * line : rows * cellH + (rows - 1) * gap);
  return { pieces, rows, cols, width, height, cellW, cellH, margin, line, gap };
}

export function relaxMeasured(pieces, gap = PIECE_GAP, iterations = 140) {
  if (pieces.length < 2) return;
  separated(pieces, gap, iterations, 12);
  let minX = Infinity;
  let minY = Infinity;
  for (const piece of pieces) {
    minX = Math.min(minX, piece.x);
    minY = Math.min(minY, piece.y);
  }
  const dx = minX < 72 ? 72 - minX : 0;
  const dy = minY < 72 ? 72 - minY : 0;
  if (!dx && !dy) return;
  for (const piece of pieces) {
    piece.x += dx;
    piece.y += dy;
  }
}

export function maxOverlap(pieces, gap = 0) {
  let worst = 0;
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const hit = overlaps(pieces[i], pieces[j], gap);
      if (hit) worst = Math.max(worst, Math.min(hit.overlapX, hit.overlapY));
    }
  }
  return worst;
}
