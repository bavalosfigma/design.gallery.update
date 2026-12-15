import { createGalleryCanvas } from "./canvas.js";

const MAX_STAGES = 8;
// After the intro, a new collection waits briefly for its images before revealing.
const STAGE_LOAD_TIMEOUT = 1200;

/** One canvas per collection, kept alive so returning to it is instant and keeps its pan and layout. */
export function createCanvasStages(root, { onOpenItem, onOpenPerson, onClear, onIntroReady }) {
  const stages = new Map();
  let active = null;
  let preferOrganized = false;
  let introPending = true;
  let clock = 0;

  function createStage(key, options) {
    const el = document.createElement("div");
    el.className = "canvas__stage";
    el.dataset.collection = key;
    el.innerHTML = '<div class="canvas__world"></div>';
    root.appendChild(el);
    const canvas = createGalleryCanvas(el, {
      onOpenItem,
      onOpenPerson,
      onClear,
      onIntroReady: introPending ? onIntroReady : undefined,
      loadTimeout: introPending ? undefined : STAGE_LOAD_TIMEOUT,
    });
    introPending = false;
    const stage = { key, el, canvas, options, used: 0 };
    stages.set(key, stage);
    return stage;
  }

  function setActive(stage, on) {
    if (!on && !stage.el.inert) {
      stage.canvas.cancelInteraction();
      stage.canvas.zoom.interrupt();
    }
    stage.el.classList.toggle("is-active", on);
    stage.el.inert = !on;
    if (on) stage.canvas.objects.controls();
  }

  function prune() {
    if (stages.size <= MAX_STAGES) return;
    const oldest = [...stages.values()]
      .filter((stage) => stage !== active)
      .sort((a, b) => a.used - b.used);
    for (const stage of oldest.slice(0, stages.size - MAX_STAGES)) {
      stage.canvas.destroy();
      stage.el.remove();
      stages.delete(stage.key);
    }
  }

  return {
    get current() { return active?.canvas; },
    show(key, items, options = {}) {
      let stage = stages.get(key);
      const fresh = !stage;
      if (fresh) stage = createStage(key, options);
      stage.used = ++clock;
      active = stage;
      for (const other of stages.values()) setActive(other, other === stage);
      prune();
      if (!fresh) {
        if (stage.options.organized === undefined) stage.canvas.setOrganized(preferOrganized, { animate: false });
        return Promise.resolve();
      }
      return stage.canvas.setCollection(items, { ...options, organized: options.organized ?? preferOrganized });
    },
    getStudioSurface() {
      return active?.canvas.getStudioSurface();
    },
    setFocus(focus) {
      active?.canvas.setFocus(focus);
    },
    nudge(dx, dy) {
      active?.canvas.nudge(dx, dy);
    },
    cancelInteraction() {
      active?.canvas.cancelInteraction();
    },
    handleKey(event) {
      return active?.canvas.handleKey(event);
    },
    edit(action) {
      active?.canvas.edit(action);
    },
    toggleOrganized() {
      if (!active) return;
      active.canvas.toggleOrganized();
      if (active.options.organized === undefined) preferOrganized = active.canvas.isOrganized();
    },
  };
}
