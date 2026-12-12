import { animate } from "motion";
import { EASE, prefersReducedMotion } from "./motion-ui.js";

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

export function initPanelClocks(root) {
  if (intervalId) clearInterval(intervalId);
  root.querySelectorAll("[data-panel-clock]:empty").forEach((slot) => {
    slot.innerHTML = CLOCK_MARKUP;
    const svg = slot.querySelector(".panel-clock");
    if (slot.dataset.timezone) svg.dataset.timezone = slot.dataset.timezone;
    if (slot.dataset.city) svg.dataset.city = slot.dataset.city;
    const readout = slot.closest("figure")?.querySelector("[data-clock-time]");
    if (readout) timeReadouts.set(svg, readout);
  });
  const tick = () => {
    const now = new Date();
    root.querySelectorAll(".panel-clock").forEach((svg) => {
      updateClockHands(svg, now);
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
  intervalId = setInterval(tick, 1000);
}