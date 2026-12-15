import { animate } from "motion";
import { EASE, motionStyles, stopMotion } from "./motion-ui.js";
import { keystrokes, NOTE_CHARACTER_LIMIT } from "./designer-note.js";
import { ui3Cursors } from "./ui3-cursors.js";
import { shortName } from "./names.js";

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
const percent = (value) => value + "%";

export function visitorReply(item) {
  const text = item.detailVisit?.reply;
  return typeof text === "string" ? Array.from(text.trim()).slice(0, NOTE_CHARACTER_LIMIT).join("") : "";
}

function visitors(host, item) {
  const credited = (item.team ?? []).filter((name) => name && name !== item.by).map(shortName);
  const names = [...new Set([...credited, "Gallery guest", "Studio guest"])];
  const used = new Set([host.querySelector(".designer-guide")?.dataset.color]);
  return names.slice(0, 2).map((name) => {
    let slot = [...name].reduce((sum, letter) => sum + letter.codePointAt(0), 0) % 7;
    let color = ui3Cursors.colorFor(slot.toString(16).padStart(2, "0"));
    while (used.has(color)) {
      slot = (slot + 1) % 7;
      color = ui3Cursors.colorFor(slot.toString(16).padStart(2, "0"));
    }
    used.add(color);
    const visitor = ui3Cursors.create("artwork-visitor", name, color, "DEFAULT");
    visitor.anchor = document.createElement("span");
    visitor.anchor.className = "artwork-visitor-anchor";
    visitor.field = visitor.anchor;
    visitor.anchor.append(visitor.node);
    host.append(visitor.anchor);
    return visitor;
  });
}

function setPoint(node, x, y) {
  node.style.left = percent(x);
  node.style.top = percent(y);
}

function travel(visitor, frames, options) {
  const flight = motionStyles(visitor.anchor, frames, options);
  visitor.flight = flight;
  if (visitor.anchor.hasAttribute("data-visiting")) flight.pause();
  const done = () => { if (visitor.flight === flight) visitor.flight = null; };
  flight.finished.then(done, done);
  return flight;
}

function arrive(visitor, point, fromLeft, delay) {
  const [x, y] = point;
  const edge = fromLeft ? 1 : 99;
  travel(visitor, {
    left: [edge, x + (edge - x) * 0.13, x].map(percent),
    top: [clamp(y + (fromLeft ? 12 : -10), 5, 95), y - 2, y].map(percent),
    opacity: [0, 1, 1],
  }, { duration: 0.65, delay, times: [0, 0.7, 1], ease: EASE });
}

// Only the cursor moves. Compute its loops in photograph pixels so a narrow
// portrait and a wide landscape can both have a tight, round gesture.
function circleGeometry(host, focus, turns) {
  const { width, height } = host.getBoundingClientRect();
  if (!width || !height) return null;
  const radius = Math.min(37, Math.min(width, height) * 0.105);
  const rx = radius;
  const ry = radius * 0.84;
  const cx = clamp(width * focus[0] / 100, rx + 2, width - rx - 2);
  const cy = clamp(height * focus[1] / 100, ry + 2, height - ry - 2);
  function pointAt(fraction) {
    const lap = Math.PI * 2 * turns * fraction;
    const angle = -0.69 + lap + 0.09 * Math.sin(lap);
    const radius = 1 + 0.045 * Math.sin(3 * angle + 0.7) + 0.027 * Math.cos(5 * angle) + 0.055 * Math.sin(1.4 * lap);
    const x = cx + Math.cos(angle) * rx * radius;
    const y = cy + (Math.sin(angle) * radius + Math.cos(2 * angle) * 0.06) * ry;
    return [100 * clamp(x, 1, width - 1) / width, 100 * clamp(y, 1, height - 1) / height];
  }
  return {
    pointAt, start: pointAt(0),
    rest: [clamp((cx + rx * 1.14) * 100 / width, 3, 97), clamp((cy + ry * 0.65) * 100 / height, 3, 97)],
  };
}

function fitReply(visitor, message, reply, host, focus) {
  const { node, flag } = visitor;
  const current = message.textContent;
  message.textContent = reply;
  flag.style.width = "";
  const width = flag.offsetWidth, height = flag.offsetHeight;
  message.textContent = current;
  const tip = node.getBoundingClientRect();
  const lead = document.querySelector(".designer-note.speaking:not([hidden]) .cursor-flag")?.getBoundingClientRect();
  const box = host.getBoundingClientRect();
  const fx = box.x + box.width * (focus?.[0] ?? 50) / 100;
  const fy = box.y + box.height * (focus?.[1] ?? 50) / 100;
  const options = [];
  for (const above of [false, true]) {
    for (const left of [false, true]) {
      const naturalX = left ? tip.x - 6 - width : tip.x + 10;
      const naturalY = above ? tip.y - 5 - height : tip.y + 14;
      const x = clamp(naturalX, 8, innerWidth - width - 8);
      const y = clamp(naturalY, 8, innerHeight - height - 8);
      const overlap = lead ? Math.max(0, Math.min(x + width, lead.right) - Math.max(x, lead.left)) *
        Math.max(0, Math.min(y + height, lead.bottom) - Math.max(y, lead.top)) : 0;
      const coversFocus = fx >= x - 12 && fx <= x + width + 12 && fy >= y - 12 && fy <= y + height + 12;
      options.push({ x, y, left, above, cost: overlap + (coversFocus ? 1800 : 0) +
        6 * (Math.abs(x - naturalX) + Math.abs(y - naturalY)) });
    }
  }
  const best = options.reduce((a, b) => a.cost <= b.cost ? a : b);
  node.toggleAttribute("data-left", best.left);
  node.toggleAttribute("data-above", best.above);
  Object.assign(flag.style, { left: best.x - tip.x + "px", top: best.y - tip.y + "px", right: "auto", bottom: "auto", width: width + "px" });
}

export function showArtworkVisitors(host, item) {
  const [speaker, pointer] = visitors(host, item);
  const region = host.closest(".lightbox") || host;
  const homes = [speaker, pointer];
  region.artworkVisitors = homes;
  const reply = visitorReply(item);
  const target = item.detailVisit?.focus;
  const focus = Array.isArray(target) && target.length === 2 && target.every(Number.isFinite)
    ? target.map((n) => clamp(n, 0, 100)) : null;
  const message = document.createElement("span");
  message.className = "cursor-chat";
  speaker.flag.append(message);
  speaker.node.dataset.role = "reply";
  pointer.node.dataset.role = "circle";

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const lifetime = new AbortController();
  const timers = new Set();
  const turns = 3 + String(item.id).length % 2;
  let shape, progress = 0, drawing, phase = "waiting", started = false, speaking = false;
  const speakerPoint = [(focus?.[0] ?? 54) < 44 ? 73 : 24, (focus?.[1] ?? 55) < 54 ? 73 : 28];
  const staging = [(focus?.[0] ?? 58) < 50 ? 71 : 79, (focus?.[1] ?? 60) > 52 ? 76 : 35];

  function after(ms, run) {
    const id = setTimeout(() => { timers.delete(id); if (!lifetime.signal.aborted) run(); }, ms);
    timers.add(id);
  }

  function quiet() {
    speaking = false;
    speaker.node.classList.remove("speaking");
    speaker.node.removeAttribute("data-typing");
    speaker.flag.removeAttribute("style");
    message.textContent = "";
    orient(speaker);
  }

  function orient({node, flag}) {
    const tip = node.getBoundingClientRect();
    node.toggleAttribute("data-left", tip.x + flag.offsetWidth + 12 > innerWidth - 8);
    node.toggleAttribute("data-above", tip.y + flag.offsetHeight + 14 > innerHeight - 8);
  }

  function draw(value) {
    progress = value;
    if (!shape) return;
    setPoint(pointer.anchor, ...shape.pointAt(value));
    orient(pointer);
  }

  function measure() {
    shape = focus && circleGeometry(host, focus, turns);
    if (shape && phase === "drawing") draw(progress);
    if (shape && phase === "settled") setPoint(pointer.anchor, ...shape.rest);
    orient(pointer);
    if (speaker.node.classList.contains("speaking")) fitReply(speaker, message, reply, host, focus);
    else orient(speaker);
  }

  function circle() {
    if (!shape || phase !== "waiting" || reduced.matches) return;
    phase = "approaching";
    const approach = travel(pointer, {left: percent(shape.start[0]), top: percent(shape.start[1])}, {duration: 0.28, ease: EASE});
    approach.finished.then(() => {
      if (lifetime.signal.aborted || reduced.matches || phase !== "approaching") return;
      phase = "drawing";
      drawing = animate(0, 1, { duration: turns * 0.29, ease: "linear", onUpdate: draw,
        onComplete: () => {
          if (lifetime.signal.aborted || reduced.matches || !shape) return;
          phase = "settling";
          const settle = travel(pointer, {left: percent(shape.rest[0]), top: percent(shape.rest[1])}, {duration: 0.25, ease: EASE});
          settle.finished.then(() => { if (!lifetime.signal.aborted) { phase = "settled"; measure(); } }, () => {});
        },
      });
      if (pointer.anchor.hasAttribute("data-visiting")) drawing.pause();
    }, () => {});
  }

  function conversation() {
    if (started || reduced.matches) return;
    started = true;
    if (!reply) { circle(); return; }
    speaking = true;
    speaker.node.classList.toggle("speaking", !speaker.anchor.hasAttribute("data-visiting"));
    speaker.node.setAttribute("data-typing", "");
    if (speaker.node.classList.contains("speaking")) fitReply(speaker, message, reply, host, focus);
    const strokes = keystrokes(reply);
    let index = 0;
    function type() {
      if (speaker.anchor.hasAttribute("data-visiting")) { after(100, type); return; }
      const key = strokes[index++];
      message.textContent = key.text;
      if (index < strokes.length) after(key.wait, type);
      else {
        speaker.node.removeAttribute("data-typing");
        after(120, circle);
        after(2100, quiet);
      }
    }
    type();
  }

  function whenLeadQuiet() {
    if (started || reduced.matches) return;
    if (host.querySelector("[data-explaining]") && document.querySelector(".designer-note[data-typing]:not([hidden])")) {
      after(150, whenLeadQuiet);
    } else conversation();
  }

  function stopActivity() {
    for (const id of timers) clearTimeout(id);
    timers.clear();
    drawing?.stop();
    for (const home of homes) { stopMotion(home.anchor); home.flight = null; }
  }

  for (const home of homes) {
    home.onVisit = (away) => {
      if (lifetime.signal.aborted) return;
      if (away) home.flight?.pause();
      else home.flight?.play();
      if (home === pointer && phase === "drawing") {
        if (away) drawing?.pause();
        else drawing?.play();
      }
      if (home === speaker && speaking) {
        speaker.node.classList.toggle("speaking", !away);
        if (away) speaker.flag.removeAttribute("style");
        else fitReply(speaker, message, reply, host, focus);
      }
      if (!away && !home.node.classList.contains("speaking")) orient(home);
    };
  }

  function staticVisit() {
    stopActivity();
    phase = "settled";
    started = true;
    setPoint(speaker.anchor, ...speakerPoint);
    setPoint(pointer.anchor, ...(shape?.rest ?? staging));
    speaker.anchor.style.opacity = pointer.anchor.style.opacity = "1";
    speaker.node.removeAttribute("data-typing");
    if (reply) {
      speaking = true;
      speaker.node.classList.toggle("speaking", !speaker.anchor.hasAttribute("data-visiting"));
      message.textContent = reply;
      after(2500, quiet);
    }
    measure();
  }

  setPoint(speaker.anchor, ...speakerPoint);
  setPoint(pointer.anchor, ...staging);
  measure();
  const observer = new ResizeObserver(measure);
  observer.observe(host);
  if (reduced.matches) staticVisit();
  else {
    arrive(speaker, speakerPoint, speakerPoint[0] < 50, 0.08);
    arrive(pointer, staging, false, 0.35);
    host.addEventListener("designer-note-typed", () => after(180, conversation), {once: true, signal: lifetime.signal});
    // Pointer dismissal or an absent lead note still allows the visit to finish.
    const leadTime = keystrokes(item.clickInsight || "").reduce((sum, key) => sum + key.wait + 9, 0);
    after(Math.max(1050, leadTime + 850), whenLeadQuiet);
  }
  reduced.addEventListener("change", () => { if (reduced.matches) staticVisit(); }, {signal: lifetime.signal});

  return () => {
    lifetime.abort();
    observer.disconnect();
    stopActivity();
    for (const home of homes) {
      home.partner?.dock();
      home.anchor.remove();
    }
    if (region.artworkVisitors === homes) delete region.artworkVisitors;
  };
}
