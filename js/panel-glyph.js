import { mountGlyph } from "./glyph/clay.js";
import { glyph } from "./glyph/glyph.js";

/** Mount each clay glyph once its canvas is in the document and has a size. */
export function initPanelGlyph(root) {
  const releases = [...root.querySelectorAll("[data-glyph]")].map(mountWhenSized);
  return () => {
    for (const release of releases) release();
  };
}

function mountWhenSized(canvas) {
  canvas.style.background = glyph.background;

  let release = () => {};
  let started = false;
  const observer = new ResizeObserver(start);

  function start() {
    if (started) return;
    if (!canvas.isConnected || !canvas.clientWidth || !canvas.clientHeight) return;
    started = true;
    observer.disconnect();
    release = mountGlyph(canvas, glyph) ?? (() => {});
  }

  observer.observe(canvas);
  start();

  return () => {
    observer.disconnect();
    release();
    release = () => {};
  };
}
