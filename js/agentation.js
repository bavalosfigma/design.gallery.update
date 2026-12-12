let visible = false;
let root = null;
let host = null;
let mounting = null;

function isTyping(event) {
  const node = event.composedPath?.()[0] ?? event.target;
  if (!(node instanceof Element)) return false;
  const tag = node.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    node.isContentEditable ||
    Boolean(node.closest("input, textarea, select, [contenteditable='true']"))
  );
}

async function mount() {
  const [{ createElement }, { createRoot }, { Agentation }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("agentation"),
  ]);
  if (!visible || root) return;
  host = document.createElement("div");
  host.id = "agentation-root";
  document.body.appendChild(host);
  root = createRoot(host);
  root.render(
    createElement(Agentation, {
      appName: "Figma.Design Gallery",
      useHashLocation: true,
    })
  );
}

function unmount() {
  root?.unmount();
  root = null;
  host?.remove();
  host = null;
}

function toggle() {
  visible = !visible;
  if (!visible) {
    unmount();
    return;
  }
  if (root || mounting) return;
  mounting = mount().finally(() => {
    mounting = null;
    if (!visible) unmount();
  });
}

export function initAgentation() {
  if (!import.meta.env.DEV) return;

  window.addEventListener("keydown", (event) => {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.code !== "Digit2" || !event.shiftKey) return;
    if (isTyping(event)) return;
    event.preventDefault();
    toggle();
  });
}
