import clickUrl from "../assets/click.wav";
import { prefersReducedMotion } from "./motion-ui.js";

const click = new Audio(clickUrl);
click.preload = "auto";
click.volume = 0.5;

let audioCtx = null;
let closeBuffer = null;
let decodePromise = null;

function reverseBuffer(ctx, buffer) {
  const reversed = ctx.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const src = buffer.getChannelData(channel);
    const dst = reversed.getChannelData(channel);
    for (let i = 0; i < src.length; i++) dst[i] = src[src.length - 1 - i];
  }
  return reversed;
}

function ensureCloseBuffer() {
  if (decodePromise) return decodePromise;
  decodePromise = (async () => {
    const response = await fetch(clickUrl);
    const data = await response.arrayBuffer();
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx = new Ctx();
    const decoded = await audioCtx.decodeAudioData(data);
    closeBuffer = reverseBuffer(audioCtx, decoded);
  })().catch(() => {});
  return decodePromise;
}

ensureCloseBuffer();

export function playClick() {
  if (prefersReducedMotion()) return;
  click.currentTime = 0;
  const played = click.play();
  if (played) played.catch(() => {});
}

export function playCloseClick() {
  if (prefersReducedMotion()) return;
  void (async () => {
    try {
      await ensureCloseBuffer();
      if (!audioCtx || !closeBuffer) return;
      await audioCtx.resume();
      const source = audioCtx.createBufferSource();
      source.buffer = closeBuffer;
      source.playbackRate.value = 0.72;
      const gain = audioCtx.createGain();
      gain.gain.value = 0.5;
      source.connect(gain);
      gain.connect(audioCtx.destination);
      source.start();
    } catch {
      // Fall back to a normal click if Web Audio is unavailable.
      playClick();
    }
  })();
}

function controlFrom(event) {
  const node = event.target instanceof Element ? event.target : event.target?.parentElement;
  if (!node) return null;
  return node.closest(
    "a[href], button, .lightbox__scrim, [data-lightbox-close], [role='button'], [role='link']",
  );
}

function isTypingTarget(event) {
  const node = event.target;
  if (!(node instanceof Element)) return false;
  return Boolean(node.closest("input, textarea, select, [contenteditable='true']"));
}

// Same as design.workspace: links, buttons, and modal backdrops. Canvas pieces are handled in canvas.js.
export function listenForClicks() {
  document.addEventListener("click", (event) => {
    if (isTypingTarget(event)) return;
    const control = controlFrom(event);
    if (!control) return;
    if (control.matches(":disabled") || control.getAttribute("aria-disabled") === "true") return;
    if (
      control.closest(
        "[data-lightbox-close], #canvas-person-chip, #canvas-filter-chip, #canvas-section-chip, #canvas-filter-toggle, #canvas-keys-toggle",
      )
    ) {
      return;
    }
    playClick();
  });
}