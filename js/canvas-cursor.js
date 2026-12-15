import '../css/canvas-cursor.css';
import '../css/high-fives.css';
import { initViewerCursor, ui3Cursors } from './ui3-cursors.js';
import { initCursorCity } from './cursor-city.js';
import { createHighFives } from './high-fives.js';
import { attachDesignerNote, trackGuideLayout } from './designer-note.js';

export { ui3Cursors };
export { artworkProximity, NOTE_ENTER_RADIUS, NOTE_LEAVE_RADIUS, NOTE_CHARACTER_LIMIT } from './designer-note.js';

// One reading pointer belongs to its work or designer, even while it leaves for a high five.
export function addDesignerCursor(host, person, region = host, artwork = host) {
  removeDesignerCursor(region);
  const seed = Array.from(person.id).reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const color = person.color || ui3Cursors.colorFor((seed % 256).toString(16).padStart(2, '0'));
  const {node} = ui3Cursors.create('designer-guide', person.name, color, 'DEFAULT');
  const field = document.createElement('span');
  field.className = 'designer-cursor-field';
  field.setAttribute('aria-hidden', 'true');
  field.style.setProperty('--guide-period', (8 + seed % 5) + 's');
  const anchor = document.createElement('span');
  anchor.className = 'designer-reading-point';
  anchor.append(node);
  field.append(anchor);
  const plane = document.createElement('span');
  plane.className = 'designer-artwork-plane';
  plane.append(field);
  region.setAttribute('data-designer-inspiration', '');
  region.designerCursor = {node, field, anchor, plane};
  host.classList.add('designer-cursor-host');
  host.append(plane);
  attachDesignerNote(region.designerCursor, artwork, person);
  return field;
}

export function removeDesignerCursor(region) {
  const home = region.designerCursor;
  if (!home) return;
  home.dispose();
  home.partner?.dock();
  home.plane.parentElement?.classList.remove('designer-cursor-host');
  home.plane.remove();
  region.removeAttribute('data-designer-inspiration');
  delete region.designerCursor;
}

export function initCanvasCursor(root, {ensureGuideAt} = {}) {
  initViewerCursor(root);
  initCursorCity();
  trackGuideLayout(root);
  const layer = document.createElement('div');
  layer.className = 'studio-overlay';
  layer.setAttribute('aria-hidden', 'true');
  root.append(layer);
  const peers = new Map();
  const highFives = createHighFives(root, layer, peers, ensureGuideAt, () => {
    document.dispatchEvent(new Event('studio-palm'));
  });
  return {layer, peers, highFives};
}
