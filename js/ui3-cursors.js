// Figma's UI3 multiplayer sprites are rendered at half their exported size.
const images = import.meta.glob('../assets/cursors/**/*.{png,svg}', {
  eager: true, import: 'default', query: '?url&no-inline',
});

export function cursorAsset(path) {
  return images['../assets/cursors/' + path];
}

export const ui3Cursors = (() => {
  const palette = ['007BE5','14AE5C','667799','FF24BD','9747FF','F24822','FFCD29'];
  function colorFor(id) {
    return palette[parseInt(id.slice(0,2),16) % palette.length];
  }
  function paint(node, color, tool) {
    if (node.dataset.color === color && node.dataset.tool === tool) return;
    node.dataset.color = color;
    node.dataset.tool = tool;
    node.style.setProperty('--cursor-color','#' + color);
    const path = tool === 'CLICK' ? 'cursor-click-ui3.svg' : tool === 'TEXT' ? 'cursor-text.svg' : 'ui3/' + tool + '/' + color + '.png';
    node.firstElementChild.src = cursorAsset(path);
  }
  function create(kind, place, color, tool) {
    const node = document.createElement('span');
    node.className = 'ui3-cursor ' + kind;
    node.setAttribute('aria-hidden','true');
    const icon = new Image();
    icon.alt = '';
    icon.draggable = false;
    const flag = document.createElement('span');
    flag.className = 'cursor-flag';
    const label = document.createElement('span');
    label.className = 'cursor-location';
    label.textContent = place;
    flag.append(label);
    node.append(icon,flag);
    paint(node,color,tool);
    return {node,icon,flag,label};
  }
  return {create,paint,colorFor};
})();

export function initViewerCursor(canvasRoot) {
  const root = document.documentElement;
  const hostDocument = document;
  const hostRoot = root;
  const viewer = ui3Cursors.create('viewer-pointer', hostRoot.dataset.cursorLocation || '',
    hostRoot.dataset.cursorColor || '007BE5','DEFAULT');
  const {node,icon,flag,label} = viewer;
  node.inert = true;
  node.hidden = true;
  document.body.append(node);

  function updateCity() { label.textContent = hostRoot.dataset.cursorLocation || ''; }
  function updateColor() { ui3Cursors.paint(node,hostRoot.dataset.cursorColor || '007BE5',node.dataset.tool); }
  hostDocument.addEventListener('studio-location',updateCity);
  hostDocument.addEventListener('studio-color',updateColor);
  window.addEventListener('pagehide', event => {
    if (!event.persisted) {
      hostDocument.removeEventListener('studio-location',updateCity);
      hostDocument.removeEventListener('studio-color',updateColor);
    }
  });
  function syncNativeCursor() {
    root.toggleAttribute('data-ui3-pointer', !node.hidden && icon.complete && icon.naturalWidth > 0);
  }
  icon.addEventListener('load',syncNativeCursor);
  icon.addEventListener('error',syncNativeCursor);
  let holding = false;
  function hide() {
    holding = false;
    node.hidden = true;
    syncNativeCursor();
  }
  const grabbable = '[draggable="true"]:not(img)';
  function toolAt(event) {
    const target = event.target;
    if (!(target instanceof Element)) return 'DEFAULT';
    if (!event.buttons) holding = false;
    const canvas = canvasRoot.contains(target) && !target.closest('[data-canvas-control]');
    if (canvas && (canvasRoot.classList.contains('is-panning') || !target.closest('button,a'))) return event.buttons === 1 ? 'HAND_CLOSED' : 'HAND';
    if (event.type === 'pointerdown' && event.button === 0 && target.closest(grabbable)) holding = true;
    if (holding) return 'HAND_CLOSED';
    if (target.closest(grabbable)) return 'HAND';
    if (target.closest('.vector-letter')) return 'PEN';
    if (target.closest('textarea,input:not([type=range]),[contenteditable=true]')) return 'TEXT';
    if (target.closest('a[href],button:not(:disabled),select,summary')) return 'CLICK';
    return 'DEFAULT';
  }
  function follow(event) {
    if (event.pointerType !== 'mouse') return hide();
    const tool = toolAt(event);
    const was = node.dataset.tool;
    ui3Cursors.paint(node,hostRoot.dataset.cursorColor || '007BE5',tool);
    root.dataset.cursorTool = tool;
    if (tool !== was) document.dispatchEvent(new Event('studio-tool'));
    const modal = document.querySelector('dialog:modal');
    const host = modal || document.body;
    if (node.parentNode !== host) host.append(node);
    let x = event.clientX, y = event.clientY;
    if (modal && getComputedStyle(modal).translate !== 'none') {
      const bounds = modal.getBoundingClientRect();
      x -= bounds.left + modal.clientLeft;
      y -= bounds.top + modal.clientTop;
    }
    node.toggleAttribute('data-left',event.clientX > innerWidth - flag.offsetWidth - 18);
    node.toggleAttribute('data-above',event.clientY > innerHeight - flag.offsetHeight - 20);
    node.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    node.hidden = false;
    syncNativeCursor();
  }
  for (const type of ['pointermove','pointerdown','pointerup']) {
    document.addEventListener(type,follow,{passive:true,capture:true});
  }
  document.addEventListener('pointercancel',hide,true);
  document.addEventListener('pointerout',event => { if (!event.relatedTarget) hide(); });
  document.addEventListener('keydown',event => {
    if (node.classList.contains('speaking')) {
      node.hidden = false;
      syncNativeCursor();
      return;
    }
    if (event.key.toLowerCase() === 'h' && !event.ctrlKey && !event.metaKey && !event.altKey &&
        !event.shiftKey && node.hasAttribute('data-high-five-area')) return;
    hide();
  },true);
  document.addEventListener('close',hide,true);
  document.addEventListener('visibilitychange',() => { if (document.hidden) hide(); });
  window.addEventListener('blur',hide);
}
