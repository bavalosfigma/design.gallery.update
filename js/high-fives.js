import { cursorAsset } from './ui3-cursors.js';

// Move the actual pointer out of the artwork while its reading animation holds its place.
function designerHighFivePartner(region, home, layer, reduced) {
  const {node, anchor, field} = home;
  let flight = null, target = null, phase = 'reading', side = 1;
  const available = () => (region.designerCursor === home || region.artworkVisitors?.includes(home)) &&
    !region.closest('[inert], [hidden]') && field.isConnected && field.getClientRects().length > 0;
  const translate = p => 'translate3d('+p.x+'px,'+p.y+'px,0)';
  function stopFlight() {
    if (flight) { flight.onfinish = null; flight.cancel(); flight = null; }
  }
  function fly(to, arrived) {
    const from = node.getBoundingClientRect();
    stopFlight();
    node.style.transform = translate(to);
    const dx = to.x-from.x, dy = to.y-from.y, distance = Math.hypot(dx,dy);
    if (reduced.matches || distance < 2) { arrived?.(); return; }
    const bend = Math.min(30,distance*.12)*side;
    const path = [0,.25,.5,.75,1].map(t => {
      const arc = Math.sin(Math.PI*t)*bend/distance;
      return {offset:t, transform:translate({x:from.x+dx*t-dy*arc,y:from.y+dy*t+dx*arc})};
    });
    flight = node.animate(path,{duration:Math.min(760,160+distance*.58),easing:'cubic-bezier(.32,.02,.21,1)'});
    flight.onfinish = () => { flight = null; arrived?.(); };
  }
  function dock() {
    if (phase === 'reading') return;
    stopFlight();
    anchor.append(node);
    node.style.removeProperty('transform');
    node.removeAttribute('data-left'); node.removeAttribute('data-above');
    anchor.style.removeProperty('width');
    field.removeAttribute('data-visiting');
    phase='reading'; target=null;
    home.onVisit?.(false);
  }
  function offerHighFive(hand) {
    if (!available()) { dock(); return null; }
    if (!hand) {
      if (phase !== 'reading' && phase !== 'returning') {
        phase='returning'; target=null;
        fly(anchor.getBoundingClientRect(),dock);
      }
      return null;
    }
    if (phase === 'reading') {
      const at=node.getBoundingClientRect();
      home.dismiss?.();
      anchor.style.width=anchor.getBoundingClientRect().width+'px';
      field.setAttribute('data-visiting','');
      layer.append(node);
      node.style.transform=translate(at);
      home.onVisit?.(true);
      side=at.x<hand.x ? -1 : 1;
    }
    if (phase !== 'clapping') {
      const at=node.getBoundingClientRect(), flag=node.querySelector('.cursor-flag');
      node.toggleAttribute('data-left', at.x+flag.offsetWidth+12>innerWidth);
      node.toggleAttribute('data-above', at.y+flag.offsetHeight+16>innerHeight);
      const next={x:Math.max(5,Math.min(innerWidth-5,hand.x+side*19)),y:hand.y+2};
      if (!target || Math.hypot(next.x-target.x,next.y-target.y)>14) {
        phase='approaching'; target=next; fly(next);
      }
    }
    return node;
  }
  function holdForClap(guide) {
    if (guide !== node || phase !== 'approaching') return false;
    const at=node.getBoundingClientRect();
    stopFlight(); node.style.transform=translate(at);
    phase='clapping'; return true;
  }
  return {region, layer, available, offerHighFive, holdForClap, dock};
}

// FigJam's raised hand rides above the existing cursor. Claps between visitors
// come from the shared studio room; a guide can also answer a local invitation.
export function createHighFives(root, layer, peers, ensureGuideAt, onChange) {
  let stage = null;
  const viewer = document.querySelector('.viewer-pointer');
  const status = document.createElement('span');
  status.id = 'high-five-status';
  status.className = 'sr-only';
  status.setAttribute('role', 'status');
  document.body.append(status);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const designerLayer = document.createElement('div');
  designerLayer.className = 'designer-high-fives';
  designerLayer.setAttribute('aria-hidden','true');
  document.body.append(designerLayer);
  const spriteUrl = path => cursorAsset('high-five/' + path);

  // Borrow the nearest reading pointer, including quiet-time visitors.
  // Room peers and claps use wall-local coordinates; author flights use viewport coordinates.
  let wallPartner = null;
  function partnerFor(region, home = region?.designerCursor) {
    if (!home || !region.contains(home.field)) return null;
    return home.partner ||= designerHighFivePartner(region, home, designerLayer, reduced);
  }
  function visibleGuide(bounds, hand) {
    let nearest, best = Infinity;
    for (const region of root.querySelectorAll('[data-designer-inspiration]')) {
      if (!region.designerCursor || region.closest('[inert]')) continue;
      const tip = region.designerCursor.anchor.getBoundingClientRect();
      if (tip.x < bounds.left || tip.x > bounds.right || tip.y < bounds.top || tip.y > bounds.bottom) continue;
      const distance = Math.hypot(tip.x - hand.x, tip.y - hand.y);
      if (distance < best) { best = distance; nearest = region; }
    }
    return nearest;
  }
  const wallStage = {
    region: root, layer, networked: true,
    available: () => !viewer.hidden && !root.closest("[inert], [data-section]") && !document.querySelector('#lightbox:not([hidden])'),
    offerHighFive(point) {
      if (!point) {
        wallPartner?.offerHighFive(null);
        return null;
      }
      const bounds = layer.getBoundingClientRect();
      const hand = {x:bounds.left + point.x, y:bounds.top + point.y};
      if (!wallPartner?.available() || !wallPartner.region.designerCursor.field.hasAttribute('data-visiting')) {
        const region = visibleGuide(bounds, hand) || ensureGuideAt?.(hand.x, hand.y);
        const next = partnerFor(region);
        if (wallPartner !== next) wallPartner?.dock();
        wallPartner = next;
      }
      return wallPartner?.offerHighFive(hand) || null;
    },
    holdForClap: node => wallPartner?.holdForClap(node),
    dock() { wallPartner?.dock(); wallPartner = null; },
  };
  const detail = document.querySelector('#lightbox');
  let detailPartner = null;
  function nearestDetail(hand, distance = Infinity) {
    let nearest = null;
    for (const home of [detail.designerCursor, ...(detail.artworkVisitors || [])]) {
      if (!home?.field.getClientRects().length || !home.node.isConnected) continue;
      if (home.field.classList.contains('artwork-visitor-anchor') && Number(getComputedStyle(home.field).opacity) < 0.1) continue;
      const tip = home.node.getBoundingClientRect();
      const span = Math.hypot(tip.left - hand.x, tip.top - hand.y);
      if (span < distance) { distance = span; nearest = home; }
    }
    return nearest;
  }
  function aimDetail(hand, preferred) {
    const next = partnerFor(detail, preferred || nearestDetail(hand));
    if (next !== detailPartner) detailPartner?.dock();
    detailPartner = next;
  }
  const detailStage = {
    region: detail, layer: designerLayer, networked: true,
    available: () => detail && !detail.hidden && detail.querySelector('.lightbox__guide-host')?.hidden === false,
    aim: aimDetail,
    offerHighFive(hand) {
      if (hand && !detailPartner?.available()) aimDetail(hand);
      return detailPartner?.offerHighFive(hand) || null;
    },
    holdForClap: node => detailPartner?.holdForClap(node),
    dock() { detailPartner?.dock(); detailPartner = null; },
  };
  const waveX = new WeakMap(), seen = new Map(), inFlight = new WeakMap();
  let x = 0, y = 0, mouseKnown = false, inside = false, raised = false, hold = false;
  let holdTimer = 0, frame = 0, expires = 0;
  let wiggle = null;
  let guide = null, invitedAt = 0, checkedAt = 0, returnAt = 0;
  let invitationAnswered = false, shaking = false;
  let raisedAt = 0;

  function element(tag, className) {
    const node = document.createElement(tag);
    node.className = className;
    return node;
  }
  function image(path, className = '') {
    const img = element('img', className);
    img.alt = '';
    img.draggable = false;
    img.src = spriteUrl(path);
    return img;
  }
  function color(node) { return node === viewer ? 'FFFFFF' : node.dataset.color; }
  function prepare(node) {
    const existing = node.querySelector('.high-five-wave img');
    const sprite = 'hand-' + color(node) + '.png';
    if (existing) {
      if (existing.getAttribute('src') !== spriteUrl(sprite)) existing.src = spriteUrl(sprite);
      return;
    }
    const palm = element('span', 'high-five-palm');
    const wave = element('span', 'high-five-wave');
    wave.append(image(sprite));
    palm.append(wave);
    node.querySelector('.cursor-flag').before(palm);
  }
  function show(node, up) {
    if (up) prepare(node);
    node.toggleAttribute('data-palm-raised', up);
    if (!up) node.removeAttribute('data-palm-idle');
  }
  function orient(node, nextX) {
    const previous = waveX.get(node);
    if (previous !== undefined && Math.abs(nextX - previous) <= 2) return;
    if (previous !== undefined) node.toggleAttribute('data-wave-right', nextX > previous);
    waveX.set(node, nextX);
  }
  prepare(viewer);

  function raise(now) {
    expires = now + 6000;
    viewer.removeAttribute('data-palm-idle');
    if (raised) return;
    raised = true;
    raisedAt = now;
    show(viewer, true);
    onChange();
    wake();
  }
  function changeGuide(next, now) {
    if (guide === next) return;
    if (guide) show(guide, false);
    guide = next;
    invitedAt = now;
  }
  function releaseGuide() {
    stage?.offerHighFive(null);
    changeGuide(null, 0);
    returnAt = 0;
  }
  function reset() {
    clearTimeout(holdTimer);
    hold = false;
    wiggle = null;
    releaseGuide();
    invitationAnswered = shaking = false;
    if (!raised) return;
    raised = false;
    show(viewer, false);
    onChange();
  }
  function exit() {
    inside = false;
    viewer.removeAttribute('data-over-poster');
    viewer.removeAttribute('data-high-five-area');
    reset();
    if (stage?.dock) {
      stage.dock();
      stage.layer.querySelectorAll('.header-clap').forEach(effect=>effect.remove());
      if (stage === detailStage) detail.querySelectorAll('.studio-artwork-peers > .header-clap').forEach(effect=>effect.remove());
    }
    stage = null;
    cancelAnimationFrame(frame);
    frame = 0;
  }

  // Count deliberate turns at input frequency, including turns between frames.
  function trackWiggle({clientX:px, clientY:py, timeStamp:at}) {
    // Remember a cursor the wiggle actually starts on. A guest can complete
    // half a circle before the third reversal confirms the invitation.
    const start = () => ({
      edge:px, edgeY:py, originX:px, originY:py, at, direction:0, turns:[],
      home:stage === detailStage ? nearestDetail({x:px,y:py}, 26) : null,
    });
    if (!wiggle || at-wiggle.at > 270) { wiggle=start(); shaking=false; return; }
    wiggle.at=at;
    const dx=px-wiggle.edge, dy=py-wiggle.edgeY;
    if (Math.abs(dy)>Math.max(13, Math.abs(dx)*1.35)) { wiggle=start(); shaking=false; return; }
    const direction=Math.sign(dx);
    if (wiggle.home && Math.hypot(px-wiggle.originX,py-wiggle.originY)>54) wiggle.home=null;
    if (!direction || (direction!==wiggle.direction && Math.abs(dx)<8)) return;
    if (wiggle.direction && wiggle.direction!==direction) {
      wiggle.turns=wiggle.turns.filter(t => at-t<600);
      if (!wiggle.turns.length && !wiggle.home && stage === detailStage) {
        wiggle.home=nearestDetail({x:px,y:py},26);
        wiggle.originX=px; wiggle.originY=py;
      }
      wiggle.turns.push(at);
      if (wiggle.turns.length>=3) {
        if (!shaking && !returnAt) {
          invitationAnswered=false;
          stage?.aim?.({x:px,y:py},wiggle.home);
          if (raised) onChange();
        }
        shaking=true;
        raise(performance.now());
      }
    }
    wiggle.direction=direction;
    wiggle.edge=px;
    wiggle.edgeY=py;
  }

  function palmOffset(node, center) {
    const palm = node.querySelector('.high-five-wave');
    const box = (palm || node).getBoundingClientRect();
    const transform = palm && getComputedStyle(palm).transform;
    const matrix = transform && transform !== 'none' ? new DOMMatrixReadOnly(transform) : null;
    return {
      x:box.left + box.width / 2 - center.x, y:box.top + box.height / 2 - center.y,
      angle:matrix ? Math.atan2(matrix.b, matrix.a) : 0
    };
  }
  function pose(x, y, angle = 0, scale = 1) {
    return 'translate(' + x + 'px,' + y + 'px) rotate(' + angle + 'rad) scale(' + scale + ')';
  }
  function animateHand(effect, node, center, right, rear, startedAt) {
    const hand = image('hand-' + color(node) + '.png', 'clap-hand' + (rear ? ' is-rear' : ''));
    const start = palmOffset(node, center);
    const wind = right ? 1 : -1, side = rear ? 1 : -1;
    const impact = pose(side * 10, 0, 0, 2);
    effect.append(hand);
    inFlight.set(node, (inFlight.get(node) || 0) + 1);
    // Separate labels when two hands meet, keeping the left label on screen.
    const roomOnLeft = node.getBoundingClientRect().left > node.querySelector('.cursor-flag').offsetWidth + 12;
    node.dataset.clapping = !right && roomOnLeft ? 'left' : 'right';
    function finish() {
      hand.remove();
      const count = inFlight.get(node) - 1;
      inFlight.set(node, count);
      if (!count) node.removeAttribute('data-clapping');
    }
    if (reduced.matches) {
      hand.style.transform = pose(side * 9, 0, 0, 1.18);
      setTimeout(finish, 300);
      return;
    }
    const settleAt = startedAt + 1000 * 38/60;
    function returnToCursor(now) {
      const t = Math.max(0, Math.min(1, (now - settleAt) / 200));
      if (t >= 1 || !node.isConnected || !effect.isConnected) return finish();
      const u = Math.sin(t * 2.1) / Math.sin(2.1) * (1 - t) + t;
      const destination = palmOffset(node, effect.getBoundingClientRect());
      hand.style.transform = pose(side * 10 * (1-u) + destination.x * u, destination.y * u, destination.angle * u, 2-u);
      requestAnimationFrame(returnToCursor);
    }
    if (performance.now() >= settleAt) { returnToCursor(performance.now()); return; }
    const animation = hand.animate([
      {offset:0, transform:pose(start.x, start.y, start.angle), easing:'cubic-bezier(.26,.32,.12,1)'},
      {offset:12/38, transform:pose(wind * 90, 70, wind, .9), easing:'cubic-bezier(.16,.5,.47,1.25)'},
      {offset:16/38, transform:impact, easing:'steps(1,end)'},
      {offset:17/38, transform:pose(side * 10 + 6.26, -2.47, 0, 2), easing:'steps(1,end)'},
      {offset:19/38, transform:pose(side * 10 + 1.66, -4.96, 0, 2), easing:'steps(1,end)'},
      {offset:20/38, transform:impact}, {offset:1, transform:impact}
    ], {duration:1000 * 38/60, fill:'forwards'});
    animation.currentTime = Math.max(0, performance.now() - startedAt);
    animation.onfinish = () => {
      hand.style.transform = impact;
      animation.cancel();
      requestAnimationFrame(returnToCursor);
    };
  }
  function clap(first, second, px, py, age = 0, surface = wallStage) {
    const bounds = surface.layer.getBoundingClientRect();
    const effect = element('div', 'header-clap');
    effect.setAttribute('aria-hidden', 'true');
    effect.style.left = px + 'px';
    effect.style.top = (py - 38) + 'px';
    effect.style.setProperty('--impact-delay', (300 - age) + 'ms');
    surface.layer.append(effect);
    const center = {x:bounds.left + px, y:bounds.top + py - 38};
    const firstOnRight = first.getBoundingClientRect().left >= second.getBoundingClientRect().left;
    const firstInRear = first === viewer || (second !== viewer && firstOnRight);
    const startedAt = performance.now() - age;
    animateHand(effect, first, center, firstOnRight, firstInRear, startedAt);
    animateHand(effect, second, center, !firstOnRight, !firstInRear, startedAt);
    if (!reduced.matches) {
      effect.append(element('span','clap-disc'), element('span','clap-sparkle'));
      for (let i = 0; i < 6; i++) {
        const star = element('span','clap-star'), angle = Math.random() * 2 * Math.PI;
        star.style.setProperty('--dx', Math.cos(angle) * 360 + 'px');
        star.style.setProperty('--dy', Math.sin(angle) * 360 + 'px');
        star.style.setProperty('--size', .3 + .3 * Math.random());
        star.append(image('star.png'));
        effect.append(star);
      }
    }
    setTimeout(() => effect.remove(), reduced.matches ? 320 : 1320 - age);
    if (first === viewer || second === viewer) {
      if (raised) raise(performance.now());
      status.textContent = 'High five!';
      setTimeout(() => { if (!viewer.hasAttribute('data-clapping')) status.textContent = ''; }, 1000);
    }
  }
  function meetGuide(now) {
    if (returnAt) {
      if (now < returnAt) return;
      releaseGuide();
    }
    if (invitationAnswered) return;
    const bounds = stage.layer.getBoundingClientRect();
    const point = {x:x - bounds.left, y:y - bounds.top};
    const realHandNearby = stage.networked && [...peers.values()].some(({visitor, node}) => {
      // Give a nearby visitor one round trip on the request-based relay
      // before a scripted designer answers the invitation.
      const waiting = import.meta.env.MODE === "cms" && now - raisedAt < 850;
      if (node.hidden || (!visitor?.raised && !waiting)) return false;
      const tip = node.getBoundingClientRect();
      return Math.hypot(tip.x - x, tip.y - y) < 172;
    });
    changeGuide(stage.offerHighFive(realHandNearby ? null : point), now);
    if (!guide || now - invitedAt < 180) return;
    show(guide, true);
    const tip = guide.getBoundingClientRect();
    guide.toggleAttribute('data-wave-right', x >= tip.x);
    if (Math.hypot(x - tip.x, y - tip.y) >= 48 || now - invitedAt < 420 || !stage.holdForClap(guide)) return;
    invitationAnswered = true;
    onChange();
    returnAt = now + (reduced.matches ? 320 : 850);
    clap(viewer, guide, (x + tip.x)/2 - bounds.left, (y + tip.y)/2 - bounds.top, 0, stage);
  }
  function tick(now) {
    frame = 0;
    if (!inside || document.hidden) return;
    if (stage.available && !stage.available()) { exit(); return; }
    if (raised) {
      if (!hold && now >= expires) { reset(); return; }
      viewer.toggleAttribute('data-palm-idle', !hold && expires - now < 3000);
      if (now - checkedAt >= 100) { checkedAt = now; meetGuide(now); }
    }
    if (raised) wake();
  }
  function wake() { if (!frame) frame = requestAnimationFrame(tick); }
  function stageAt(target) {
    if (!target || target.closest?.('[inert], [data-canvas-control]')) return null;
    if (root.contains(target) && wallStage.available()) return wallStage;
    if (detail?.contains(target) && detailStage.available()) return detailStage;
    return partnerFor(target.closest?.('[data-designer-inspiration]'));
  }
  function enter(next) {
    if (stage && stage !== next) exit();
    stage = next;
    inside = true;
    viewer.toggleAttribute('data-over-poster', stage === wallStage);
    viewer.dataset.highFiveArea = stage === wallStage ? 'canvas' : stage === detailStage ? 'detail' : 'designer';
  }
  function pointerAt(event) {
    mouseKnown = event.pointerType === 'mouse';
    if (mouseKnown) { x = event.clientX; y = event.clientY; }
    const next = stageAt(event.target);
    if (!next || !mouseKnown || event.buttons || document.hidden) {
      if (inside) exit();
      return;
    }
    enter(next);
    orient(viewer, x);
    if (viewer.classList.contains('speaking')) return;
    for (const sample of event.getCoalescedEvents?.() || []) trackWiggle(sample);
    trackWiggle(event);
  }
  document.addEventListener('pointermove', pointerAt, {passive:true, capture:true});
  document.addEventListener('pointerup', pointerAt, {passive:true, capture:true});
  detail?.addEventListener('gallery-detail-ready', () => {
    if (mouseKnown && !viewer.hidden && stageAt(document.elementFromPoint(x,y)) === detailStage) enter(detailStage);
  });
  root.addEventListener('pointerleave', () => { if (stage === wallStage) exit(); });
  window.addEventListener('hashchange', exit);
  document.addEventListener('pointerdown', exit, true);
  document.addEventListener('pointercancel', exit, true);
  document.addEventListener('pointerout',event => { if (!event.relatedTarget && inside) exit(); },true);
  document.addEventListener('keydown', event => {
    // Navigation can put a new canvas under a stationary cursor.
    if (!inside && mouseKnown && !viewer.hidden && event.key.toLowerCase() === 'h' &&
        !root.querySelector('.is-panning') && stageAt(document.elementFromPoint(x,y)) === wallStage) {
      enter(wallStage);
    }
    if (!inside) return;
    if (event.key.toLowerCase() !== 'h' || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
        event.target.closest?.('input,textarea,select,[contenteditable="true"]')) { reset(); return; }
    if (hold || event.repeat) return;
    hold = true;
    if (!returnAt) { invitationAnswered = false; stage?.aim?.({x,y}); }
    holdTimer = setTimeout(() => { if (inside && hold) raise(performance.now()); }, 500);
  }, true);
  document.addEventListener('keyup', event => { if (event.key.toLowerCase() === 'h' && hold) reset(); }, true);
  window.addEventListener('scroll', () => {
    if (inside && stageAt(document.elementFromPoint(x,y)) !== stage) exit();
  }, {passive:true,capture:true});
  window.addEventListener('blur', exit);
  window.addEventListener('pagehide', exit);
  document.addEventListener('visibilitychange', () => { if (document.hidden) exit(); });

  function updatePeer(node, visitor) {
    const up = visitor.region !== 'away' && Boolean(visitor.raised);
    show(node, up);
    if (up) orient(node, visitor.x * node.parentElement.clientWidth);
  }
  function receive(snapshot, transit, peerLayer = layer) {
    const nodeFor = id => id === snapshot.self ? viewer : peers.get(id)?.node;
    if (!peerLayer) return;
    const bounds = peerLayer.getBoundingClientRect();
    for (const event of snapshot.highFives || []) {
      const key = event.a + '/' + event.b;
      if ((seen.get(key) || 0) >= event.at) continue;
      seen.set(key, event.at);
      const age = Math.max(0, snapshot.serverTime - event.at + transit);
      if (age >= 850) continue;
      const a = nodeFor(event.a), b = nodeFor(event.b);
      if (!a || !b || a.hidden || b.hidden || document.hidden || !bounds.height || bounds.bottom <= 0 || bounds.top >= innerHeight) continue;
      if (a === viewer || b === viewer) {
        const activeSurface = stage === wallStage ? peerLayer === layer :
          stage === detailStage && detail.contains(peerLayer);
        if (!activeSurface || invitationAnswered) continue;
        invitationAnswered = true;
        onChange();
        if (!returnAt) releaseGuide();
      }
      clap(a, b, event.x * bounds.width, event.y * bounds.height, age, {layer:peerLayer});
    }
    for (const [key, at] of seen) if (at < snapshot.serverTime - 2000) seen.delete(key);
  }
  function presence() {
    return raised && !invitationAnswered && stage?.networked ? {width:stage.layer.clientWidth, height:stage.layer.clientHeight} : null;
  }
  return {presence, updatePeer, receive, exit};
}
