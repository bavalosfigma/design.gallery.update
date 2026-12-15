// Wall and detail share one cooldown per browsing session.
const KEY = "gallery:last-scripted-chat";
let lastChat = 0;
try {
  lastChat = Number(sessionStorage.getItem(KEY)) || 0;
} catch { /* Keep the cooldown in memory when storage is unavailable. */ }

export function startScriptedChat(line) {
  if (!line || document.hidden || document.documentElement.hasAttribute("data-cursor-chat")) return false;
  const now = Date.now();
  if (now - lastChat < 45_000 || Math.random() >= 1 / 8) return false;
  lastChat = now;
  try {
    sessionStorage.setItem(KEY, String(now));
  } catch { /* The in-memory cooldown still applies. */ }
  return true;
}

export function onCursorChatStart(stopScript) {
  const root = document.documentElement;
  new MutationObserver(() => {
    if (root.hasAttribute("data-cursor-chat")) stopScript();
  }).observe(root, { attributes: true, attributeFilter: ["data-cursor-chat"] });
}
