import { cancelFrame, frame } from "./motion-ui.js";

let looping = false;
let resizeObserver = null;
let scrollRoot = null;
let onScroll = null;
let instances = [];

function place(state) {
  const { panel, container } = state;
  const top = panel.scrollTop;
  const height = panel.clientHeight;
  if (state.placedTop !== top) {
    container.style.top = `${top}px`;
    state.placedTop = top;
  }
  if (state.placedHeight !== height) {
    container.style.height = `${height}px`;
    state.placedHeight = height;
  }
}

function measure(state) {
  place(state);
  const { el, container } = state;
  const box = el.getBoundingClientRect();
  state.maxX = Math.max(0, container.clientWidth - box.width);
  state.maxY = Math.max(0, container.clientHeight - box.height);
}

function apply(state) {
  state.el.style.transform = `translate(${state.x}px, ${state.y}px)`;
}

function randomSpeed() {
  const speed = 0.55 + Math.random() * 0.85;
  const angle = Math.random() * Math.PI * 2;
  return {
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
  };
}

function spawn(state) {
  measure(state);
  const { vx, vy } = randomSpeed();
  state.vx = vx;
  state.vy = vy;
  state.x = state.maxX > 0 ? Math.random() * state.maxX : 0;
  state.y = state.maxY > 0 ? Math.random() * state.maxY : 0;
  apply(state);
}

function step(state) {
  measure(state);
  state.x += state.vx;
  state.y += state.vy;

  if (state.x <= 0) {
    state.x = 0;
    state.vx = Math.abs(state.vx);
    state.vy *= 0.92 + Math.random() * 0.16;
  } else if (state.x >= state.maxX) {
    state.x = state.maxX;
    state.vx = -Math.abs(state.vx);
    state.vy *= 0.92 + Math.random() * 0.16;
  }

  if (state.y <= 0) {
    state.y = 0;
    state.vy = Math.abs(state.vy);
    state.vx *= 0.92 + Math.random() * 0.16;
  } else if (state.y >= state.maxY) {
    state.y = state.maxY;
    state.vy = -Math.abs(state.vy);
    state.vx *= 0.92 + Math.random() * 0.16;
  }

  apply(state);
}

function onFrame() {
  for (const state of instances) step(state);
}

function stopLoop() {
  if (looping) cancelFrame(onFrame);
  looping = false;
  resizeObserver?.disconnect();
  resizeObserver = null;
  if (scrollRoot && onScroll) scrollRoot.removeEventListener("scroll", onScroll);
  scrollRoot = null;
  onScroll = null;
  instances = [];
}

export function initPanelBouncingTitles(root) {
  stopLoop();

  const container = root.querySelector(":scope > .panel-welcome");
  const el = container?.querySelector(".hero-label");
  if (!container || !el) return;

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }

  const state = {
    el,
    container,
    panel: root,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    maxX: 0,
    maxY: 0,
    placedTop: -1,
    placedHeight: -1,
  };
  spawn(state);
  instances.push(state);

  onScroll = () => place(state);
  scrollRoot = root;
  root.addEventListener("scroll", onScroll, { passive: true });

  resizeObserver = new ResizeObserver(() => {
    measure(state);
    state.x = Math.min(state.x, state.maxX);
    state.y = Math.min(state.y, state.maxY);
    apply(state);
  });
  resizeObserver.observe(root);

  looping = true;
  frame.update(onFrame, true);
}