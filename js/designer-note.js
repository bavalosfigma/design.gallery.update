import { motionTo, stopMotion } from './motion-ui.js';

export const NOTE_ENTER_RADIUS = 88;
export const NOTE_LEAVE_RADIUS = 132;
export const NOTE_CHARACTER_LIMIT = 52;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function pieceTransform(piece) {
  const transform = piece && getComputedStyle(piece).transform;
  return transform && transform !== 'none' ? new DOMMatrixReadOnly(transform) : null;
}

// During layout flights keep the mounted readers upright on their rotating cards.
export function trackGuideLayout(wall) {
  let until = 0, frame = 0;
  function paint(now) {
    for (const region of wall.querySelectorAll("[data-designer-inspiration]")) {
      region.designerCursor?.syncTransform();
    }
    frame = now < until ? requestAnimationFrame(paint) : 0;
  }
  wall.addEventListener('gallery-layout-motion', ({detail}) => {
    until = performance.now() + detail.duration + 32;
    if (!frame) paint(performance.now());
  });
}

export function artworkFrame(artwork) {
  if (!artwork) return null;
  const image = artwork.matches('img') ? artwork : artwork.querySelector(':scope > img');
  const element = image || artwork;
  const box = element.getBoundingClientRect();
  const width = element.offsetWidth, height = element.offsetHeight;
  if (!width || !height || !box.width || !box.height) return null;
  const matrix = pieceTransform(element.closest('.piece'));
  const angle = matrix ? Math.atan2(matrix.b, matrix.a) : 0;
  const c = Math.cos(angle), s = Math.sin(angle);
  const scale = box.width / (Math.abs(c) * width + Math.abs(s) * height);
  let halfW = width * scale / 2;
  let halfH = height * scale / 2;
  if (image?.naturalWidth && image.naturalHeight && getComputedStyle(image).objectFit === 'contain') {
    const fit = Math.min(halfW / image.naturalWidth, halfH / image.naturalHeight);
    halfW = image.naturalWidth * fit;
    halfH = image.naturalHeight * fit;
  }
  return {cx: box.left + box.width / 2, cy: box.top + box.height / 2, c, s, halfW, halfH};
}

// Return the nearest point on the four image edges, excluding any object-fit matte.
// Positions and distances are in viewport pixels for both rotated and zoomed works.
export function artworkProximity(artwork, point) {
  if (!point) return null;
  const frame = artworkFrame(artwork);
  if (!frame) return null;
  const {cx, cy, c, s, halfW, halfH} = frame;
  const dx = point.x - cx, dy = point.y - cy;
  const px = dx*c + dy*s, py = dy*c - dx*s;
  let x = clamp(px, -halfW, halfW), y = clamp(py, -halfH, halfH);
  const distance = Math.hypot(px - x, py - y);
  if (distance === 0) {
    if (halfW - Math.abs(px) < halfH - Math.abs(py)) x = px < 0 ? -halfW : halfW;
    else y = py < 0 ? -halfH : halfH;
  }
  return { x: cx + x*c - y*s, y: cy + x*s + y*c, distance };
}

// Preserve the WIP reading path within the photograph itself, including beside profile captions.
function fitReadingPlane(home, artwork) {
  const frame = artworkFrame(artwork);
  const host = home.plane.parentElement;
  if (!host || !frame || !host.offsetWidth || !host.offsetHeight) return;
  const box = host.getBoundingClientRect();
  const {cx, cy, c, s, halfW, halfH} = frame;
  const dx = cx - (box.left + box.width / 2), dy = cy - (box.top + box.height / 2);
  const scale = box.width / (Math.abs(c)*host.offsetWidth + Math.abs(s)*host.offsetHeight);
  if (!scale) return;
  const left = host.offsetWidth / 2 + (c*dx + s*dy - halfW) / scale;
  const top = host.offsetHeight / 2 + (c*dy - s*dx - halfH) / scale;
  Object.assign(home.plane.style, {
    left: `${left}px`, top: `${top}px`, width: `${2*halfW / scale}px`, height: `${2*halfH / scale}px`,
  });
}

export function keystrokes(line) {
  if (typeof line !== 'string' || !line.trim()) return [];
  const chars = Array.from(line).slice(0, NOTE_CHARACTER_LIMIT);
  let seed = chars.reduce((hash, char) => (Math.imul(hash, 31) + char.codePointAt(0)) >>> 0, 1);
  function between(low, high) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return low + (high - low) * seed / 0x100000000;
  }

  // A slip replaces an interior letter. After one more keystroke the writer
  // notices, erases both, and continues from the untouched authored line.
  const candidates = [];
  for (let i = 4; i < chars.length - 2; i++) {
    if (/^[a-z]{3}$/.test(chars.slice(i - 1, i + 2).join(''))) candidates.push(i);
  }
  const slipAt = candidates.length && between(0, 1) < .28
    ? candidates[Math.floor(between(0, candidates.length))] : -1;
  const strokes = [];
  let prefix = '', wordPace = 0;
  for (let i = 0; i < chars.length; i++) {
    const char = chars[i];
    if (!i || /\s/.test(chars[i - 1])) wordPace = between(26, 48);
    if (i === slipAt) {
      const row = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].find(keys => keys.includes(char));
      const at = row.indexOf(char);
      const neighbors = [row[at - 1], row[at + 1]].filter(Boolean);
      const slipped = prefix + neighbors[Math.floor(between(0, neighbors.length))];
      strokes.push(
        {text:slipped, wait:between(50, 80)},
        {text:slipped + chars[i + 1], wait:between(150, 225)},
        {text:slipped, wait:between(55, 80)},
        {text:prefix, wait:between(70, 105)}
      );
    }
    prefix += char;
    let wait = wordPace * between(.74, 1.18);
    if (/\s/.test(char)) wait = between(48, 88) + (between(0, 1) < .14 ? between(55, 110) : 0);
    if (/[,.!?;:—]/.test(char)) wait = between(90, 165);
    strokes.push({text:prefix, wait});
  }
  return strokes;
}

function createNote() {
  const note = document.createElement('span');
  note.className = 'ui3-cursor speaking designer-note';
  note.setAttribute('aria-hidden', 'true');
  note.hidden = true;
  note.innerHTML = '<span class="cursor-flag"><span class="cursor-location"></span><span class="cursor-chat"></span></span>';
  document.body.append(note);
  const flag = note.firstElementChild;
  const label = flag.firstElementChild;
  const message = flag.lastElementChild;
  let active = null, point = null, pinned = false, frame = 0;
  let strokes = [], stroke = 0, nextStroke = 0, leftAt = 0;

  function quiet() {
    active?.node.removeAttribute('data-explaining');
    active?.field.removeAttribute('data-explaining');
    note.hidden = true;
    note.removeAttribute('data-typing');
    message.textContent = '';
    leftAt = 0;
  }

  function dismiss(home) {
    if (home && home !== active) return;
    cancelAnimationFrame(frame);
    frame = 0;
    quiet();
    active = point = null;
    pinned = false;
  }

  function beginSpeech(now) {
    active.field.setAttribute('data-explaining', '');
    active.node.setAttribute('data-explaining', '');
    note.dataset.color = active.node.dataset.color;
    note.style.setProperty('--cursor-color', active.node.style.getPropertyValue('--cursor-color'));
    label.textContent = active.name;
    stroke = 0;
    nextStroke = now + 36;
    note.hidden = false;
  }

  function type(now) {
    if (stroke >= strokes.length) return;
    if (reduced.matches) {
      message.textContent = active.insight;
      stroke = strokes.length;
    } else if (now >= nextStroke) {
      const key = strokes[stroke++];
      message.textContent = key.text;
      nextStroke = now + key.wait;
    }
    const typing = stroke < strokes.length;
    note.toggleAttribute('data-typing', typing);
    if (!typing) active.field.dispatchEvent(new Event('designer-note-typed', {bubbles:true}));
  }

  function tick(now) {
    frame = 0;
    const {field, artwork, node} = active;
    if (!field.isConnected || field.closest('[inert], [hidden]') || field.hasAttribute('data-visiting')) return dismiss();
    const area = artwork.getBoundingClientRect();
    if (!area.width || !area.height || area.bottom <= 0 || area.top >= innerHeight ||
        area.right <= 0 || area.left >= innerWidth) return dismiss();
    const distance = pinned ? 0 : artworkProximity(artwork, point)?.distance ?? Infinity;
    if (distance <= NOTE_ENTER_RADIUS) {
      leftAt = 0;
      if (note.hidden && !field.hasAttribute('data-entering')) beginSpeech(now);
    } else if (distance > NOTE_LEAVE_RADIUS) {
      if (!leftAt) leftAt = now;
      else if (now - leftAt > 160) return dismiss();
    } else leftAt = 0;
    if (!note.hidden) {
      type(now);
      if (active?.field !== field || frame) return;
      const tip = node.getBoundingClientRect();
      const left = tip.x + Math.min(240, innerWidth * .64) + 10 > innerWidth - 8;
      const above = tip.y + 100 > innerHeight - 8;
      const x = left ? tip.x - flag.offsetWidth - 6 : tip.x + 10;
      const y = above ? tip.y - flag.offsetHeight - 5 : tip.y + 14;
      note.toggleAttribute('data-flip', left);
      note.toggleAttribute('data-above', above);
      note.style.transform = `translate3d(${clamp(x, 8, innerWidth - flag.offsetWidth - 8)}px,${clamp(y, 8, innerHeight - flag.offsetHeight - 8)}px,0)`;
    }
    frame = requestAnimationFrame(tick);
  }

  function explain(home, nextPoint, force) {
    if (!home.insight || home.field.hasAttribute('data-visiting')) return;
    if (active !== home) {
      dismiss();
      active = home;
      strokes = home.strokes;
    }
    point = nextPoint;
    pinned ||= force;
    if (!frame) frame = requestAnimationFrame(tick);
  }
  document.addEventListener('keydown', event => { if (event.key === 'Escape') dismiss(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) dismiss(); });
  window.addEventListener('blur', () => dismiss());
  window.addEventListener('pagehide', () => dismiss());
  return {explain, dismiss};
}

let sharedNote;
export function attachDesignerNote(home, artwork, person) {
  home.artwork = artwork;
  home.strokes = keystrokes(person.insight);
  home.insight = home.strokes.at(-1)?.text || '';
  home.name = person.name;
  let entered = false, flight = null;
  const piece = home.field.closest('.piece');
  const wall = piece?.closest('#canvas');
  let lastScale, lastAngle;
  home.syncTransform = () => {
    const matrix = pieceTransform(piece);
    const scale = matrix ? Math.hypot(matrix.a, matrix.b) : 1;
    const angle = matrix ? Math.atan2(matrix.b, matrix.a) : 0;
    if (piece && scale !== lastScale && scale > 0) {
      home.field.style.setProperty('--cursor-inverse-card-scale', 1 / scale);
      lastScale = scale;
    }
    if (piece && angle !== lastAngle) {
      home.field.style.setProperty('--cursor-reading-rotation', `${-angle}rad`);
      lastAngle = angle;
    }
    return {scale, angle};
  };
  const fit = () => {
    fitReadingPlane(home, artwork);
    return home.syncTransform();
  };
  const observer = new ResizeObserver(fit);
  observer.observe(artwork);
  observer.observe(home.plane.parentElement);
  artwork.addEventListener('load', fit, true);

  home.enter = point => {
    if (entered || home.field.hasAttribute('data-visiting') || !home.field.getClientRects().length) return;
    const {scale, angle} = fit();
    const tip = home.node.getBoundingClientRect();
    const edge = artworkProximity(artwork, point || tip);
    if (!edge) return;
    entered = true;
    if (reduced.matches) return;
    const inverseZoom = parseFloat(getComputedStyle(home.field).getPropertyValue('--cursor-inverse-zoom')) || 1;
    const dx = edge.x - tip.x, dy = edge.y - tip.y;
    const x = (dx * Math.cos(angle) + dy * Math.sin(angle)) * inverseZoom / scale;
    const y = (dy * Math.cos(angle) - dx * Math.sin(angle)) * inverseZoom / scale;
    home.field.setAttribute('data-entering', '');
    const from = `translate3d(${x}px,${y}px,0)`;
    home.field.style.transform = from;
    const entrance = {transform:[from, 'translate3d(0px,0px,0)']};
    if (wall) {
      home.field.style.opacity = '0';
      entrance.opacity = [0, 1];
    }
    const controls = motionTo(home.field, entrance, {
      duration:.32, ease:[.23,.01,.2,1],
    });
    flight = controls;
    const finish = () => {
      if (flight !== controls) return;
      home.field.removeAttribute('data-entering');
      home.field.style.removeProperty('transform');
      home.field.style.removeProperty('opacity');
      flight = null;
    };
    controls.finished.then(finish, finish);
  };
  home.explain = (point, {pinned = false} = {}) => {
    if (home.insight) (sharedNote ||= createNote()).explain(home, point, pinned);
  };
  home.dismiss = () => {
    if (flight) {
      flight = null;
      stopMotion(home.field);
      home.field.removeAttribute('data-entering');
      home.field.style.removeProperty('transform');
      home.field.style.removeProperty('opacity');
    }
    sharedNote?.dismiss(home);
  };
  home.dispose = () => {
    observer.disconnect();
    artwork.removeEventListener('load', fit, true);
    home.dismiss();
  };
}
