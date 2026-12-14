import { publicUrl } from "./public-url.js";
import { prefersReducedMotion } from "./motion-ui.js";

// Matches the wave's viewBox in index.html.
const WAVE_W = 200;
const WAVE_H = 24;
const WAVE_STEPS = 80;
const WAVE_AMP = 7;
const WAVE_CYCLES = 3;

const PLAY_ICON = `<path d="M4 2.5v11l9.5-5.5z" fill="currentColor"/>`;
const PAUSE_ICON = `<path d="M3.5 2.5h3.25v11H3.5zM9.25 2.5h3.25v11H9.25z" fill="currentColor"/>`;

let audio = null;
let amp = 0;
let phase = 0;
let frameId = 0;
let lastT = 0;

function wavePath(amplitude, offset) {
  const mid = WAVE_H / 2;
  let d = "";
  for (let i = 0; i <= WAVE_STEPS; i++) {
    const t = i / WAVE_STEPS;
    const x = t * WAVE_W;
    const envelope = Math.sin(t * Math.PI);
    const y = mid + amplitude * envelope * Math.sin(t * WAVE_CYCLES * Math.PI * 2 + offset);
    d += `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return d;
}

function players() {
  return document.querySelectorAll(".panel-music");
}

function paintWaves() {
  const d = wavePath(amp, phase);
  for (const path of document.querySelectorAll(".panel-music__wave path")) {
    path.setAttribute("d", d);
  }
}

function tick(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const playing = audio && !audio.paused;
  const target = playing ? WAVE_AMP : 0;
  amp += (target - amp) * Math.min(1, dt * 8);
  if (playing) phase -= dt * 4;
  if (!playing && amp < 0.05) {
    amp = 0;
    paintWaves();
    frameId = 0;
    return;
  }
  paintWaves();
  frameId = requestAnimationFrame(tick);
}

function syncPlayers() {
  const playing = Boolean(audio && !audio.paused);
  for (const player of players()) {
    const toggle = player.querySelector(".panel-music__toggle");
    const icon = toggle?.querySelector("svg");
    if (!toggle || !icon) continue;
    player.classList.toggle("is-playing", playing);
    toggle.setAttribute("aria-pressed", playing ? "true" : "false");
    toggle.setAttribute(
      "aria-label",
      toggle.getAttribute("aria-label").replace(/^(Play|Pause) /, playing ? "Pause " : "Play ")
    );
    icon.innerHTML = playing ? PAUSE_ICON : PLAY_ICON;
  }
  if (prefersReducedMotion()) {
    cancelAnimationFrame(frameId);
    frameId = 0;
    amp = playing ? WAVE_AMP : 0;
    phase = 0;
    paintWaves();
    return;
  }
  if (!frameId) {
    lastT = performance.now();
    frameId = requestAnimationFrame(tick);
  }
}

function ensureAudio(src) {
  if (audio) return audio;
  audio = new Audio(src);
  audio.loop = true;
  audio.preload = "none";
  audio.volume = 0.45;
  audio.addEventListener("play", syncPlayers);
  audio.addEventListener("pause", syncPlayers);
  audio.addEventListener("error", syncPlayers);
  return audio;
}

export function initPanelMusic(root) {
  if (!root) return;
  syncPlayers();
  if (root.dataset.musicReady === "1") return;
  root.dataset.musicReady = "1";
  root.addEventListener("click", (event) => {
    const toggle = event.target.closest(".panel-music__toggle");
    if (!toggle) return;
    const player = toggle.closest(".panel-music");
    const track = ensureAudio(publicUrl(player.dataset.musicSrc));
    if (track.paused) track.play().catch(syncPlayers);
    else track.pause();
  });
}
