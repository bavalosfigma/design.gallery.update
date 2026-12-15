import { motionTo, stopMotion } from "./motion-ui.js";
import { contributors } from "../content/site.json";
import { shortName } from "./names.js";

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const translate = (x, y) => `translate(${x}px, ${y}px)`;

// These visits stay local. The photo list also contains stand-ins, so use
// named contributors with profiles and a credit in the gallery.
export function designerVisits({ world, itemsById, team, create, viewport }) {
  const roster = new Set(team.map(({ by }) => by));
  const credits = new Set();
  for (const item of itemsById.values()) {
    if (!item.code) continue;
    credits.add(item.by);
    for (const name of item.team ?? []) credits.add(name);
  }
  const designers = Object.values(contributors)
    .filter(({ name, livesIn }) => roster.has(name) && credits.has(name) && name.includes(" ") && livesIn)
    .map(({ name, livesIn }) => ({ name, city: livesIn.split(",")[0].trim() }));
  const visits = new Set();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let peers = 0;
  let timer;
  let previous;
  let arrivals = 0;

  function candidates(view) {
    const choices = [];
    const occupied = [...visits];
    for (const piece of world.querySelectorAll(".piece:not([hidden])")) {
      const box = piece.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      if (x < 62 || x > view.right - 62 || y < 88 || y > view.bottom - 86) continue;
      if (piece.matches(":hover, :focus-visible")) continue;
      if (occupied.some((v) => v.piece === piece || Math.hypot(v.x - x, v.y - y) < 170)) continue;
      if (document.elementFromPoint(x, y)?.closest(".piece") !== piece) continue;
      choices.push({ piece, x, y, size: Math.min(box.width, box.height) });
    }
    return choices;
  }

  function position(visit, box) {
    const point = visit.piece.getBoundingClientRect();
    visit.x = point.left + point.width / 2;
    visit.y = point.top + point.height / 2;
    visit.node.toggleAttribute("data-left", visit.x > box.right - visit.node.lastElementChild.offsetWidth - 36);
    visit.node.toggleAttribute("data-above", visit.y > box.bottom - 52);
    visit.anchor.style.left = visit.x - box.left + "px";
    visit.anchor.style.top = visit.y - box.top + "px";
  }

  function arrive() {
    timer = null;
    const view = viewport();
    const options = candidates(view);
    const visit = pick(options.filter(({ piece }) => piece !== previous)) ?? pick(options);
    if (!visit) return schedule();

    const item = itemsById.get(visit.piece.dataset.itemId);
    const available = designers.filter(({ city }) => ![...visits].some((v) => v.city === city));
    const credited = available.filter(({ name }) => name === item?.by || item?.team?.includes(name));
    const { name, city } = pick(credited) ?? pick(available) ?? pick(designers);
    // Keep the first two visits city-only. Occasionally introduce a name.
    const label = ++arrivals % 4 === 3 ? shortName(name) : city;
    previous = visit.piece;
    const node = create(label);
    node.dataset.bot = "";
    node.title = "Simulated visit · " + label;
    // Keep the reading position on the artwork while the cursor flies
    // over to return a high-five. Resume the visit when it docks.
    const anchor = document.createElement("span");
    anchor.className = "studio-visit-anchor";
    anchor.dataset.color = node.dataset.color;
    node.before(anchor);
    anchor.append(node);
    visit.anchor = anchor;
    visit.node = node;
    visit.city = city;
    visits.add(visit);
    position(visit, view);

    // Animate small offsets around the artwork. The anchor follows pan and
    // zoom independently, so labels stay at screen size.
    const reach = Math.min(32, visit.size / 5);
    const side = Math.random() < 0.5 ? -1 : 1;
    const start = translate(side * reach * 1.5, reach);
    const focus = translate(side * reach, reach * 0.4);
    const detail = translate(-side * reach * 0.65, -reach);
    const end = translate(-side * reach, -reach * 0.4);
    const flight = motionTo(anchor, {
      transform: [start, focus, focus, detail, detail, end],
      opacity: [0, 1, 1, 1, 1, 1],
    }, {
      duration: 7 + Math.random() * 3,
      times: [0, 0.12, 0.38, 0.54, 0.85, 1],
      ease: [0.22, 0.6, 0.3, 1],
    });
    anchor.designerCursor = {
      node, anchor, field: anchor,
      onVisit(active) {
        if (active) flight.pause();
        else if (visits.has(visit)) {
          position(visit, viewport());
          flight.play();
        }
      },
    };
    flight.finished.then(() => {
      if (visits.delete(visit)) {
        anchor.remove();
        schedule();
      }
    }, () => {});
    schedule();
  }

  function remove(visit) {
    visits.delete(visit);
    visit.anchor.designerCursor.partner?.dock();
    stopMotion(visit.anchor);
    visit.anchor.remove();
  }

  function schedule() {
    const capacity = viewport().right < 560 ? 1 : 2;
    const limit = reduced.matches || !designers.length ? 0 : Math.max(0, capacity - peers);
    while (visits.size > limit) remove(visits.values().next().value);
    if (visits.size === limit) {
      clearTimeout(timer);
      timer = null;
    } else if (!timer) {
      timer = setTimeout(arrive, visits.size ? 2100 + Math.random() * 1200 : 1100);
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
    nearest(x, y) {
      let nearest, distance = Infinity;
      for (const { anchor } of visits) {
        const tip = anchor.getBoundingClientRect();
        const d = Math.hypot(tip.x - x, tip.y - y);
        if (d < distance) { nearest = anchor; distance = d; }
      }
      return nearest;
    },
    update(count) {
      peers = count;
      schedule();
    },
    reframe() {
      const view = viewport();
      for (const visit of visits) {
        position(visit, view);
        if (visit.piece.hidden || visit.x < 40 || visit.x > view.right - 40 ||
            visit.y < 48 || visit.y > view.bottom - 46) remove(visit);
      }
      schedule();
    },
    close() {
      clear();
      reduced.removeEventListener("change", schedule);
    },
  };
}
