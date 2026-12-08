function hourTicks() {
  return Array.from({ length: 12 }, (_, i) => {
    const rad = ((i * 30 - 90) * Math.PI) / 180;
    const x1 = 50 + 40 * Math.cos(rad);
    const y1 = 50 + 40 * Math.sin(rad);
    const x2 = 50 + 46 * Math.cos(rad);
    const y2 = 50 + 46 * Math.sin(rad);
    const n = (v) => v.toFixed(2);
    return `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="#000"/>`;
  }).join("");
}

const CLOCK_MARKUP = `<svg class="panel-clock" viewBox="0 0 100 100" role="img" aria-label="Clock">
  <circle cx="50" cy="50" r="46" fill="#fff" stroke="#000"/>
  ${hourTicks()}
  <g data-hand="hour" transform="rotate(0 50 50)">
    <line x1="50" y1="50" x2="50" y2="32" stroke="#000" stroke-linecap="square"/>
  </g>
  <g data-hand="minute" transform="rotate(0 50 50)">
    <line x1="50" y1="50" x2="50" y2="24" stroke="#000" stroke-linecap="square"/>
  </g>
  <g data-hand="second" transform="rotate(0 50 50)">
    <line x1="50" y1="52" x2="50" y2="20" stroke="#000" stroke-linecap="square"/>
  </g>
  <circle class="panel-clock__cap" cx="50" cy="50" r="1.5" fill="#000"/>
</svg>`;

function formatCurrentTime(date) {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function clockWidgetHtml(color) {
  const time = formatCurrentTime(new Date());
  return `<div class="panel-widget panel-widget--${color} panel-widget--clock"><span class="panel-section-title panel-clock__title" aria-live="polite">${time}</span>${CLOCK_MARKUP}</div>`;
}

let intervalId = null;

function updateClockHands(svg, now) {
  const sec = now.getSeconds();
  const min = now.getMinutes();
  const hr = now.getHours() % 12;

  svg.querySelector('[data-hand="second"]')?.setAttribute(
    "transform",
    `rotate(${sec * 6} 50 50)`
  );
  svg.querySelector('[data-hand="minute"]')?.setAttribute(
    "transform",
    `rotate(${min * 6 + sec * 0.1} 50 50)`
  );
  svg.querySelector('[data-hand="hour"]')?.setAttribute(
    "transform",
    `rotate(${hr * 30 + min * 0.5} 50 50)`
  );
}

export function initPanelClocks(root) {
  if (intervalId) clearInterval(intervalId);
  const tick = () => {
    const now = new Date();
    const time = formatCurrentTime(now);
    root.querySelectorAll(".panel-widget--clock").forEach((widget) => {
      const title = widget.querySelector(".panel-clock__title");
      if (title) title.textContent = time;
      const svg = widget.querySelector(".panel-clock");
      if (svg) updateClockHands(svg, now);
    });
  };
  tick();
  intervalId = setInterval(tick, 1000);
}