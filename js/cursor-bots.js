import { addDesignerCursor, removeDesignerCursor } from "./canvas-cursor.js";
import { slugify } from "./slug.js";

// City labels from the gallery’s contributors and Work in Progress directory.
const cities = ["San Francisco", "London", "Portland", "Berlin", "Toronto", "Dublin", "New York", "Austin"];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Quiet visits borrow the same UI3 reader as an intentional hover. An author
// arriving on the same piece takes ownership, including during a high-five.
export function designerVisits(stage, layer, itemsById, team) {
  const visits = new Map();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let guests = 0;
  let timer;
  let previous;

  function remove(piece) {
    const visit = visits.get(piece);
    clearTimeout(visit.timeout);
    visits.delete(piece);
    if (piece.designerCursor === visit.home) removeDesignerCursor(piece);
  }

  function arrive() {
    timer = null;
    if (!stage.isConnected || stage.inert) return;
    if (stage.matches(".is-panning, .is-swapping, .is-revealing, .is-holding")) return schedule();
    const view = layer.getBoundingClientRect();
    const choices = [];
    const occupied = new Set([previous]);
    let hasDesigner = false;
    for (const [piece, visit] of visits) {
      if (piece.designerCursor !== visit.home) {
        remove(piece);
        continue;
      }
      occupied.add(visit.name);
      hasDesigner ||= visit.designer;
    }
    for (const label of layer.querySelectorAll(".cursor-location")) occupied.add(label.textContent);
    for (const piece of stage.querySelectorAll(".piece")) {
      if (piece.designerCursor || piece.matches(":hover, :focus-visible, .is-back, .is-held, .is-remote-held")) continue;
      const box = piece.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      if (x < 55 || x > view.right - 55 || y < 80 || y > view.bottom - 65) continue;
      const item = itemsById.get(piece.dataset.itemId);
      if (!item) continue;
      const designers = [item.by, ...(item.team ?? [])].filter((name) => team.has(name) && !occupied.has(name));
      choices.push({ piece, designers, box });
    }
    if (!choices.length) return schedule();

    const credited = choices.filter(({ designers }) => designers.length);
    const designer = !hasDesigner && credited.length > 0 && Math.random() < 0.2;
    const { piece, designers, box } = pick(designer ? credited : choices);
    const name = pick(designer ? designers : cities.filter((city) => !occupied.has(city)));
    previous = name;
    const media = piece.querySelector(".piece__media");
    addDesignerCursor(media, { id: slugify(name), name }, piece, media.querySelector(":scope > img"));
    const home = piece.designerCursor;
    home.node.dataset.bot = "";
    home.enter({ x: box.left, y: box.top + box.height / 2 });
    function leave() {
      const visit = visits.get(piece);
      if (visit?.home !== home) return;
      if (piece.designerCursor === home && home.field.hasAttribute("data-visiting")) {
        visit.timeout = setTimeout(leave, 600);
        return;
      }
      remove(piece);
      schedule();
    }
    visits.set(piece, { name, designer, home, timeout: setTimeout(leave, 11000 + Math.random() * 4000) });
    schedule();
  }

  function schedule() {
    const limit = reduced.matches ? 0 : Math.max(0, 2 - guests);
    while (visits.size > limit) remove(visits.keys().next().value);
    if (visits.size === limit) {
      clearTimeout(timer);
      timer = null;
    } else if (!timer) {
      timer = setTimeout(arrive, visits.size ? 3600 + Math.random() * 1600 : 2400);
    }
  }

  function reframe() {
    const view = layer.getBoundingClientRect();
    for (const [piece, { home }] of visits) {
      const box = piece.getBoundingClientRect();
      if (piece.designerCursor !== home || box.right < 0 || box.left > view.right ||
          box.bottom < 0 || box.top > view.bottom) remove(piece);
    }
    schedule();
  }

  reduced.addEventListener("change", schedule);
  schedule();
  return {
    reframe,
    update(count) {
      guests = count;
      schedule();
    },
    close() {
      clearTimeout(timer);
      for (const piece of visits.keys()) remove(piece);
      reduced.removeEventListener("change", schedule);
    },
  };
}
