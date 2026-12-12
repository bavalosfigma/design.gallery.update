import { animate } from "motion";
import { EASE, motionTo, prefersReducedMotion, stopMotion } from "./motion-ui.js";

const CLOCK_CITIES = [
  ["San Francisco", "America/Los_Angeles"],
  ["New York", "America/New_York"],
  ["Seattle", "America/Los_Angeles"],
  ["London", "Europe/London"],
  ["Berlin", "Europe/Berlin"],
  ["Paris", "Europe/Paris"],
  ["Dublin", "Europe/Dublin"],
  ["Tokyo", "Asia/Tokyo"],
  ["Singapore", "Asia/Singapore"],
  ["Bengaluru", "Asia/Kolkata"],
  ["Sydney", "Australia/Sydney"],
  ["Tel Aviv", "Asia/Jerusalem"],
  ["São Paulo", "America/Sao_Paulo"],
];

function hourTicks() {
  return Array.from({ length: 12 }, (_, i) => {
    const rad = ((i * 30 - 90) * Math.PI) / 180;
    const x1 = 50 + 40 * Math.cos(rad);
    const y1 = 50 + 40 * Math.sin(rad);
    const x2 = 50 + 46 * Math.cos(rad);
    const y2 = 50 + 46 * Math.sin(rad);
    const n = (v) => v.toFixed(2);
    return `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="#000"/>`;
  }).join("");
}

const CLOCK_MARKUP = `<svg class="panel-clock" viewBox="0 0 100 100" role="img" aria-label="Clock">
  <circle cx="50" cy="50" r="46" fill="#fff" stroke="#000"/>
  ${hourTicks()}
  <g data-hand="hour" transform="rotate(0 50 50)">
    <line x1="50" y1="50" x2="50" y2="32" stroke="#000" stroke-linecap="square"/>
  </g>
  <g data-hand="minute" transform="rotate(0 50 50)">
    <line x1="50" y1="50" x2="50" y2="24" stroke="#000" stroke-linecap="square"/>
  </g>
  <g data-hand="second" transform="rotate(0 50 50)">
    <line x1="50" y1="52" x2="50" y2="20" stroke="#000" stroke-linecap="square"/>
  </g>
  <circle class="panel-clock__cap" cx="50" cy="50" r="1.5" fill="#000"/>
</svg>`;

export function clockWidgetHtml(color) {
  return `<div class="panel-widget panel-widget--${color} panel-widget--clock">${CLOCK_MARKUP}</div>`;
}

let intervalId = null;
const handStates = new WeakMap();

function spinHand(hand, next) {
  if (!hand) return;
  let state = handStates.get(hand);
  if (!state) {
    state = { angle: next, shown: next, controls: null };
    handStates.set(hand, state);
    hand.setAttribute("transform", `rotate(${next} 50 50)`);
    return;
  }
  let target = next;
  if (next < state.shown) target = next + 360 * (Math.floor(state.angle / 360) + 1);
  else target = next + 360 * Math.floor(state.angle / 360);
  state.shown = next;
  state.controls?.stop();
  const from = state.angle;
  if (prefersReducedMotion() || Math.abs(target - from) < 0.01) {
    state.angle = target;
    hand.setAttribute("transform", `rotate(${target} 50 50)`);
    return;
  }
  state.controls = animate(from, target, {
    duration: 0.45,
    ease: EASE,
    onUpdate(value) {
      state.angle = value;
      hand.setAttribute("transform", `rotate(${value} 50 50)`);
    },
  });
}

const zoneFormats = new Map();

function zoneFormat(timeZone) {
  if (!zoneFormats.has(timeZone)) {
    zoneFormats.set(timeZone, {
      parts: new Intl.DateTimeFormat("en-US", {
        timeZone,
        hourCycle: "h23",
        hour: "numeric",
        minute: "numeric",
        second: "numeric",
      }),
      label: new Intl.DateTimeFormat(undefined, { timeZone, hour: "numeric", minute: "2-digit" }),
    });
  }
  return zoneFormats.get(timeZone);
}

function timeIn(now, timeZone) {
  if (!timeZone) return { hr: now.getHours(), min: now.getMinutes(), sec: now.getSeconds() };
  const parts = Object.fromEntries(
    zoneFormat(timeZone).parts.formatToParts(now).map(({ type, value }) => [type, Number(value)]),
  );
  return { hr: parts.hour, min: parts.minute, sec: parts.second };
}

function updateClockHands(svg, now) {
  const time = timeIn(now, svg.dataset.timezone);
  const sec = time.sec;
  const min = time.min;
  const hr = time.hr % 12;
  spinHand(svg.querySelector('[data-hand="second"]'), sec * 6);
  spinHand(svg.querySelector('[data-hand="minute"]'), min * 6 + sec * 0.1);
  spinHand(svg.querySelector('[data-hand="hour"]'), hr * 30 + min * 0.5);
}

const timeReadouts = new WeakMap();
const localLabel = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
let tickNow = null;

function clockCarouselHtml() {
  const slides = CLOCK_CITIES.map(
    ([city, timeZone], i) =>
      `<li class="panel-v01__clock" data-clock-slide${i ? " hidden" : ""}>
        <div data-panel-clock data-timezone="${timeZone}" data-city="${city}"></div>
      </li>`,
  ).join("");
  const captions = CLOCK_CITIES.map(
    ([city], i) =>
      `<p class="panel-v01__clock-caption" data-clock-caption${i ? "" : " data-active"}>
        <span class="panel-intro__body panel-v01__clock-city">${city}</span>
        <time class="panel-v01__clock-time" data-clock-time></time>
      </p>`,
  ).join("");
  return `<ul class="panel-v01__clock-track">${slides}</ul>
    <div class="panel-v01__clock-nav">
      <button type="button" class="panel-v01__clock-arrow" data-clock-prev aria-label="Previous city">←</button>
      <div class="panel-v01__clock-captions" aria-live="polite">${captions}</div>
      <button type="button" class="panel-v01__clock-arrow" data-clock-next aria-label="Next city">→</button>
    </div>`;
}

function initClockCarousel(el) {
  el.innerHTML = clockCarouselHtml();
  const track = el.querySelector(".panel-v01__clock-track");
  const slides = [...el.querySelectorAll("[data-clock-slide]")];
  const captions = [...el.querySelectorAll("[data-clock-caption]")];
  slides.forEach((slide, i) => {
    const readout = captions[i].querySelector("[data-clock-time]");
    slide.querySelector("[data-panel-clock]").clockReadout = readout;
  });
  let index = 0;
  const exits = new Map();

  const step = (dir) => {
    const from = index;
    index = (index + dir + slides.length) % slides.length;
    const outgoing = slides[from];
    const incoming = slides[index];

    slides.forEach((slide) => {
      stopMotion(slide);
      slide.hidden = slide !== outgoing && slide !== incoming;
    });
    captions[from].removeAttribute("data-active");
    captions[index].setAttribute("data-active", "");
    tickNow?.();

    if (prefersReducedMotion()) {
      outgoing.hidden = true;
      return;
    }

    // Park clocks just past the drawer's edge so they slide in from out of sight.
    const drawer = (el.closest("aside") ?? document.documentElement).getBoundingClientRect();
    const rect = track.getBoundingClientRect();
    const offRight = drawer.right - rect.left;
    const offLeft = drawer.left - rect.right;
    const transition = { duration: 0.7, ease: EASE };

    motionTo(incoming, { x: [dir > 0 ? offRight : offLeft, 0] }, transition);
    exits.delete(incoming);
    const exit = motionTo(outgoing, { x: dir > 0 ? offLeft : offRight }, transition);
    exits.set(outgoing, exit);
    Promise.resolve(exit.finished).then(
      () => {
        if (exits.get(outgoing) !== exit) return;
        exits.delete(outgoing);
        outgoing.hidden = true;
      },
      () => {},
    );
  };

  el.querySelector("[data-clock-prev]").addEventListener("click", () => step(-1));
  el.querySelector("[data-clock-next]").addEventListener("click", () => step(1));
  el.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      step(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      step(1);
    }
  });
}

export function initPanelClocks(root) {
  if (intervalId) clearInterval(intervalId);
  root.querySelectorAll("[data-clock-carousel]:empty").forEach(initClockCarousel);
  root.querySelectorAll("[data-panel-clock]:empty").forEach((slot) => {
    slot.innerHTML = CLOCK_MARKUP;
    const svg = slot.querySelector(".panel-clock");
    if (slot.dataset.timezone) svg.dataset.timezone = slot.dataset.timezone;
    if (slot.dataset.city) svg.dataset.city = slot.dataset.city;
    const readout =
      slot.clockReadout ?? slot.closest("figure")?.querySelector("[data-clock-time]");
    if (readout) timeReadouts.set(svg, readout);
  });
  const tick = () => {
    const now = new Date();
    root.querySelectorAll(".panel-clock").forEach((svg) => {
      if (!svg.closest("[hidden]")) updateClockHands(svg, now);
      const { timezone, city } = svg.dataset;
      const time = (timezone ? zoneFormat(timezone).label : localLabel).format(now);
      svg.setAttribute("aria-label", `${city ?? "Local"} time: ${time}`);
      const readout = timeReadouts.get(svg);
      if (readout && readout.textContent !== time) {
        readout.textContent = time;
        readout.dateTime = now.toISOString();
      }
    });
  };
  tick();
  tickNow = tick;
  intervalId = setInterval(tick, 1000);
}