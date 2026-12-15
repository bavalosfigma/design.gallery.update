// Each lobe is a little contact sheet. The gallery keeps its own coordinates,
// rotations, stacking order and flipped cards while these temporary prints fly.
const lobes = [
  [0, 0, "#f24e1e", "50% 0 0 50%"],
  [1, 0, "#ff7262", "0 50% 50% 0"],
  [0, 1, "#a259ff", "50% 0 0 50%"],
  [1, 1, "#1abcfe", "50%"],
  [0, 2, "#0acf83", "50% 0 50% 50%"],
];
const active = new WeakMap();
const px = n => n + "px";
const ease = "cubic-bezier(.22,.72,.23,1)";

function layer(parent, style) {
  const el = document.createElement("div");
  Object.assign(el.style, { position: "absolute", inset: "0", pointerEvents: "none" }, style);
  parent.append(el);
  return el;
}

function pose(x, y, angle) {
  return `translate3d(${x}px,${y}px,0) translate(-50%, -50%) rotate(${angle}deg)`;
}

function transformOf(el) {
  const transform = getComputedStyle(el).transform;
  return new DOMMatrixReadOnly(transform === "none" ? undefined : transform);
}

// Use the rendered centre but the unrotated dimensions. Measuring again on
// exit lets the gallery choose a different camera for the trip home.
function home({ source, x, y }, scale) {
  const bounds = source.getBoundingClientRect();
  const matrix = transformOf(source.closest(".piece"));
  const angle = Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
  return {
    transform: pose(bounds.left + bounds.width / 2 - x, bounds.top + bounds.height / 2 - y, angle),
    width: px(source.offsetWidth * scale),
    height: px(source.offsetHeight * scale),
  };
}

function zoom(world) {
  const matrix = transformOf(world);
  return Math.hypot(matrix.a, matrix.b);
}

// 74 prints make four 15-photo sheets and a 14-photo circle. Vary the
// shorter rows so the tiny cropped corners still show a generous image.
function slots(count, size, index) {
  const rows = Math.max(1, Math.round(Math.sqrt(count)));
  const h = size / rows;
  const gap = Math.max(1, size * .009);
  const cells = [];
  for (let r = 0; r < rows; r++) {
    const rank = 2 * Math.min(r, rows - 1 - r) + Number(r >= rows / 2);
    const short = (rows - count % rows) % rows;
    const omit = short === 1 && index % 2 ? r === rows - 1 : rank < short;
    const cols = Math.ceil(count / rows) - Number(omit);
    const w = size / cols;
    for (let c = 0; c < cols; c++) {
      cells.push({ x: (c + .5) * w, y: (r + .5) * h, w: w - gap, h: h - gap });
    }
  }
  return cells;
}

export function playSecret(root, { width, height }) {
  active.get(root)?.(true);
  const world = root.querySelector(".canvas__world");
  const images = [...world.querySelectorAll(".piece.is-object .piece__media > img")];
  if (images.length < 5 || !width || !height) return () => {};

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const visibility = world.style.visibility;
  const scale = zoom(world);
  const pitch = Math.min(width * .43, height * .268);
  const seam = Math.max(1.5, pitch * .014);
  const size = pitch - seam;
  const group = layer(root, { width: px(width), height: px(height), overflow: "hidden" });
  group.className = "canvas__secret";
  group.setAttribute("aria-hidden", "true");
  const sheets = [];
  const prints = [];
  const animations = [];
  let closing = false;
  let removed = false;

  function animate(el, frames, options) {
    const animation = el.animate(frames, options);
    animations.push(animation);
    return animation;
  }

  lobes.forEach(([col, row, color, radius], index) => {
    const x = (width - pitch * 2 + seam) / 2 + col * pitch;
    const y = (height - pitch * 3 + seam) / 2 + row * pitch;
    const clip = `inset(0 round ${radius})`;
    const sheet = layer(group, {
      inset: "auto", left: px(x), top: px(y), width: px(size), height: px(size),
      clipPath: clip, isolation: "isolate",
    });
    const stock = layer(sheet, { background: color });
    // Deal out images across the five shapes, giving the round blue lobe
    // the last pick so it gets the smallest number of prints.
    const order = [0, 1, 2, 4, 3][index];
    const batch = images.filter((_, n) => n % 5 === order);
    slots(batch.length, size, index).forEach((slot, i) => {
      const source = batch[i];
      const image = new Image();
      image.src = source.currentSrc || source.src;
      image.alt = "";
      const target = { transform: pose(slot.x, slot.y, 0), width: px(slot.w), height: px(slot.h) };
      Object.assign(image.style, {
        position: "absolute", left: "0", top: "0", objectFit: "cover",
        background: "#fafafa", borderRadius: px(size * .009), ...target,
      });
      sheet.append(image);
      prints.push({ image, source, x, y, target, slot, index });
    });
    // A translucent two-pass wash retains the actual photographic detail.
    const tint = layer(sheet, { background: color, mixBlendMode: "color", opacity: ".86" });
    const glaze = layer(sheet, { background: color, opacity: ".33" });
    sheets.push({ sheet, stock, tint, glaze, clip });
  });

  if (!still) {
    const starts = prints.map(print => home(print, scale));
    prints.forEach(({ image, target, slot, index }, i) => {
      const side = i % 2 ? -1 : 1;
      const delay = index * 47 + (i * 71) % 137;
      const dx = (slot.x - size / 2) * .095;
      const dy = (slot.y - size / 2) * .095;
      animate(image, [
        { ...starts[i], easing: "cubic-bezier(.36,.04,.16,1)" },
        { ...target, offset: .73, transform: pose(slot.x - dx, slot.y - dy, side * 7), easing: ease },
        { ...target, offset: .89, transform: pose(slot.x + dx * .3, slot.y + dy * .3, -side * 3) },
        target,
      ], { duration: 850, delay, fill: "backwards" });
    });
    sheets.forEach(({ sheet, stock, tint, glaze, clip }, i) => {
      const delay = 665 + i * 47;
      // Never clip incoming photos to the logo until they have arrived.
      sheet.style.clipPath = "none";
      animate(sheet, { clipPath: ["inset(-28% round 0%)", clip] },
        { delay, duration: 285, easing: ease, fill: "forwards" });
      for (const pass of [stock, tint, glaze]) {
        animate(pass, { opacity: [0, Number(pass.style.opacity || 1)] },
          { delay, duration: 365, fill: "backwards" });
      }
      const tilt = i % 2 ? -1.7 : 1.7;
      animate(sheet, { transform: ["rotate(0deg)", `rotate(${tilt}deg)`, `rotate(${-tilt * .45}deg)`, "rotate(0deg)"] },
        { delay: delay + 265, duration: 525, easing: "ease-in-out" });
    });
  }
  world.style.visibility = "hidden";

  function remove() {
    if (removed) return;
    removed = true;
    for (const animation of animations) animation.cancel();
    world.style.visibility = visibility;
    group.remove();
    active.delete(root);
  }

  function close(immediate = false) {
    if (removed) return;
    if (immediate || still || !root.isConnected) return remove();
    if (closing) return;
    closing = true;
    const currentScale = zoom(world);
    const ends = prints.map(print => home(print, currentScale));
    // Freeze the actual frame on an early reversal, including the stagger.
    // Clear old clip-path effects before the photos leave their sheets.
    const states = animations.map(animation => {
      const el = animation.effect.target;
      const css = getComputedStyle(el);
      const fields = el.tagName === "IMG" ? ["transform", "width", "height"]
        : el.parentNode === group ? ["clipPath", "transform"] : ["opacity"];
      return [el, Object.fromEntries(fields.map(key => [key, css[key]]))];
    });
    for (const animation of animations) animation.cancel();
    animations.length = 0;
    for (const [el, style] of states) Object.assign(el.style, style);
    for (const { sheet, stock, tint, glaze } of sheets) {
      for (const pass of [stock, tint, glaze]) {
        animate(pass, { opacity: 0 }, { duration: 155, fill: "forwards" });
      }
      if (sheet.style.clipPath !== "none") {
        animate(sheet, { clipPath: "inset(-28% round 0%)", transform: "none" },
          { duration: 135, easing: ease, fill: "forwards" }).onfinish = event => {
            sheet.style.clipPath = "none";
            sheet.style.transform = "none";
            event.target.cancel();
          };
      }
    }
    const returns = prints.map(({ image }, i) =>
      animate(image, [ends[i]], { duration: 490, delay: 85 + i * 37 % 130, easing: ease, fill: "forwards" }));
    Promise.allSettled(returns.map(a => a.finished)).then(remove);
  }

  active.set(root, close);
  return close;
}
