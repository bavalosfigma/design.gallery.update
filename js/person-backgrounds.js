import chloeWaterfall from "../assets/backgrounds/chloe-waterfall.jpg";
import desktopAstronaut from "../assets/backgrounds/desktop-astronaut.jpg";
import desktopBeach from "../assets/backgrounds/desktop-beach.jpg";
import desktopBlueAbstract from "../assets/backgrounds/desktop-blue-abstract.jpg";
import desktopClouds from "../assets/backgrounds/desktop-clouds.jpg";
import desktopFish from "../assets/backgrounds/desktop-fish.jpg";
import desktopGalaxy from "../assets/backgrounds/desktop-galaxy.jpg";
import desktopItCanWait from "../assets/backgrounds/desktop-it-can-wait.png";
import desktopOrb from "../assets/backgrounds/desktop-orb.jpg";
import lucasSky from "../assets/backgrounds/lucas-sky.jpg";
import tarynSunset from "../assets/backgrounds/taryn-sunset.jpg";

const DESKTOP_BACKGROUNDS = [
  chloeWaterfall,
  desktopAstronaut,
  desktopBeach,
  desktopBlueAbstract,
  desktopClouds,
  desktopFish,
  desktopGalaxy,
  desktopItCanWait,
  desktopOrb,
  lucasSky,
  tarynSunset,
];

function hashString(value) {
  let h = 2166136261;
  const text = String(value);
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function desktopBackgroundForSlug(slug) {
  if (!slug) return null;
  return DESKTOP_BACKGROUNDS[hashString(slug) % DESKTOP_BACKGROUNDS.length];
}

export function syncPersonCanvasBackground() {
  const canvas = document.querySelector("#canvas");
  if (!canvas) return;
  const person = document.querySelector("#app")?.dataset.personPage;
  const enabled = document.documentElement.classList.contains("is-custom-bg");
  if (!person || !enabled) {
    canvas.style.background = "";
    return;
  }
  const url = desktopBackgroundForSlug(person);
  canvas.style.background = url ? `url("${url}") center / cover no-repeat` : "";
}