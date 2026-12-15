import { motionTo, stopMotion } from "./motion-ui.js";

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const translate = (x, y) => `translate(${x}px, ${y}px)`;

// Visits are local to the viewer. Pick a credited designer and a visible piece
// together, so visitors can actually see what the cursor is looking at.
export function designerVisits({ world, itemsById, team, create, viewport }) {
  const visits = new Set();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let peers = 0;
  let timer;
  let previous;

  function candidates(view) {
    const choices = [];
    const occupied = [...visits];
    for (const piece of world.querySelectorAll(".piece")) {
      const box = piece.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      if (x < 55 || x > view.right - 55 || y < 80 || y > view.bottom - 65) continue;
      if (occupied.some((visit) => visit.piece === piece)) continue;

      const item = itemsById.get(piece.dataset.itemId);
      const names = [item.by, ...(item.team ?? [])].filter(
        (name) => team.has(name) && !occupied.some((visit) => visit.name === name)
      );
      if (names.length) choices.push({ piece, name: pick(names), x, y, width: box.width });
    }
    return choices;
  }

  function arrive() {
    timer = null;
    const view = viewport();
    const options = candidates(view);
    const fresh = options.filter((entry) => entry.name !== previous);
    const visit = pick(fresh.length ? fresh : options);
    if (!visit) return;

    const { piece, name, x, y } = visit;
    previous = name;
    const node = create(name + " · Bot", x, y);
    node.dataset.bot = "";
    visit.node = node;
    visits.add(visit);
    const origin = node.parentElement.getBoundingClientRect();
    const homeX = x - origin.left;
    const homeY = y - origin.top;
    const edge = (x < view.right / 2 ? -100 : view.right + 30) - origin.left;
    const reach = Math.min(42, visit.width / 5, piece.getBoundingClientRect().height / 5);
    const start = translate(edge, homeY + (Math.random() - 0.5) * 180);
    const focus = translate(homeX - reach, homeY + reach * 0.4);
    const detail = translate(homeX + reach, homeY - reach);
    const pause = translate(homeX + reach * 0.7, homeY - reach * 0.6);
    const end = translate(homeX + 6, homeY + reach);
    const flight = motionTo(node, {
      transform: [start, focus, focus, detail, pause, pause, end, end],
      opacity: [0, 1, 1, 1, 1, 1, 1, 0],
    }, {
      duration: 8 + Math.random() * 5,
      times: [0, 0.12, 0.32, 0.42, 0.47, 0.72, 0.84, 1],
      ease: [0.22, 0.6, 0.3, 1],
    });
    flight.finished.then(() => {
      if (visits.delete(visit)) {
        node.remove();
        schedule();
      }
    }, () => {});
    schedule();
  }

  function remove(visit) {
    visits.delete(visit);
    stopMotion(visit.node);
    visit.node.remove();
  }

  function schedule() {
    const limit = reduced.matches ? 0 : Math.max(0, 2 - peers);
    while (visits.size > limit) remove(visits.values().next().value);
    if (visits.size === limit) {
      clearTimeout(timer);
      timer = null;
    } else if (!timer) {
      timer = setTimeout(arrive, visits.size ? 2400 + Math.random() * 2200 : 1100);
    }
  }

  function clear() {
    clearTimeout(timer);
    timer = null;
    visits.forEach(remove);
  }

  reduced.addEventListener("change", schedule);
  schedule();
  return {
    update(count) {
      peers = count;
      schedule();
    },
    reframe() {
      const view = viewport();
      for (const visit of visits) {
        const box = visit.piece.getBoundingClientRect();
        if (box.right < 0 || box.left > view.right || box.bottom < 0 || box.top > view.bottom ||
            Math.abs(box.width - visit.width) > 1) remove(visit);
      }
      schedule();
    },
    close() {
      clear();
      reduced.removeEventListener("change", schedule);
    },
  };
}
