const SHAPES = "circle, ellipse, path, rect, polygon, polyline, line, use, text, image";
const DEFINITIONS = "defs, clipPath, mask, marker, pattern, symbol";

function randomForDot(index) {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function initEmbed(embed) {
  const svg = embed.querySelector(".dotmotion-frame > svg");
  const slider = embed.querySelector(".dotmotion-control");
  if (!svg) return;

  const pieces = [...svg.querySelectorAll(SHAPES)].filter((shape) => !shape.closest(DEFINITIONS));
  const { width, height } = svg.viewBox.baseVal;
  if (width > 0 && height > 0) svg.style.aspectRatio = `${width} / ${height}`;
  const shortSide = Math.min(width, height);
  const offsetRange = shortSide > 0 ? (50 * shortSide) / 720 : 50;

  pieces.forEach((piece, index) => {
    piece.classList.add("dotmotion-piece");
    piece.style.setProperty("--dotmotion-dx", `${(randomForDot(index + 5) - 0.5) * offsetRange}px`);
    piece.style.setProperty("--dotmotion-dy", `${(randomForDot(index + 900) - 0.5) * offsetRange}px`);
    piece.style.setProperty("--dotmotion-delay", `${(-randomForDot(index) * 0.3 * 1.2).toFixed(4)}s`);
  });

  if (!slider) return;
  const readout = embed.querySelector(".dotmotion-readout__value");
  const updateIntensity = () => {
    svg.style.setProperty("--dotmotion-strength", slider.valueAsNumber / 100);
    if (!readout) return;
    const min = Number(slider.min);
    const max = Number(slider.max);
    readout.value = `${Math.round(((slider.valueAsNumber - min) / (max - min)) * 100)}%`;
  };
  slider.addEventListener("input", updateIntensity);
  updateIntensity();

  // The 1px ticks blur unless the track starts on a whole device pixel.
  const snapToPixel = () => {
    slider.style.translate = "";
    const { left, top } = slider.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const dx = (Math.round(left * ratio) - left * ratio) / ratio;
    const dy = (Math.round(top * ratio) - top * ratio) / ratio;
    slider.style.translate = `${dx}px ${dy}px`;
  };
  new ResizeObserver(snapToPixel).observe(embed);
}

export function initPanelDotmotion(root) {
  root.querySelectorAll(".dotmotion-embed").forEach(initEmbed);
}
