import { cursorText } from "./cursor-contact.js";

// Share only the current bubble. Nothing is appended to a transcript.
export function displayChat(node, text, typing = false) {
  const flag = node.querySelector(".cursor-flag");
  let message = flag.querySelector("span.cursor-chat");
  node.classList.toggle("speaking", Boolean(text));
  node.toggleAttribute("data-typing", Boolean(text) && typing);
  if (!text) {
    message?.remove();
    return;
  }
  if (!message) {
    message = document.createElement("span");
    message.className = "cursor-chat";
    message.dir = "auto";
    flag.append(message);
  }
  if (message.textContent !== text) message.textContent = text;
}

export function createCursorChat(canChat, schedule) {
  const viewer = document.querySelector(".viewer-pointer");
  const flag = viewer.querySelector(".cursor-flag");
  const field = document.createElement("textarea");
  field.rows = 1;
  field.dir = "auto";
  field.className = "cursor-chat";
  field.placeholder = "Type live…";
  field.setAttribute("aria-label", "Live cursor chat. Others see you type. Enter to finish, Escape to clear.");
  field.autocomplete = "off";
  field.spellcheck = false;
  let text = "";
  let previous;
  let timeout;

  function fit() {
    const { left, top } = viewer.getBoundingClientRect();
    viewer.toggleAttribute("data-left", left > innerWidth - flag.offsetWidth - 18);
    viewer.toggleAttribute("data-above", top > innerHeight - flag.offsetHeight - 20);
  }

  function close(linger = false) {
    if (!field.isConnected && !text) return;
    clearTimeout(timeout);
    if (!linger || !text.trim()) text = "";
    const focused = document.activeElement === field;
    field.removeEventListener("blur", cancel);
    field.remove();
    field.value = "";
    viewer.inert = true;
    viewer.setAttribute("aria-hidden", "true");
    displayChat(viewer, text);
    document.documentElement.toggleAttribute("data-cursor-chat", Boolean(text));
    if (text) timeout = setTimeout(() => close(), 4000);
    fit();
    schedule();
    if (focused && previous?.isConnected) previous.focus({ preventScroll: true });
    previous = null;
  }

  function edit() {
    clearTimeout(timeout);
    text = cursorText(field.value);
    if (field.value !== text) field.value = text;
    if (!CSS.supports("field-sizing", "content")) {
      field.style.height = "auto";
      field.style.height = field.scrollHeight + "px";
    }
    fit();
    schedule();
    timeout = setTimeout(() => close(), 10_000);
  }

  window.addEventListener("keydown", (event) => {
    if (field.isConnected) {
      // Keep gallery shortcuts, including H and Escape, out of the editor.
      event.stopImmediatePropagation();
      if (event.isComposing) return;
      if (event.key === "Escape" || event.key === "Enter") {
        event.preventDefault();
        close(event.key === "Enter");
      }
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
        event.target.isContentEditable || event.target.closest?.("input, textarea, select, [role=textbox]")) return;
    if (event.key === "Escape" && text) {
      event.stopImmediatePropagation();
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== "\\" || event.repeat || !canChat()) return;
    event.preventDefault();
    previous = document.activeElement;
    displayChat(viewer, "");
    document.documentElement.setAttribute("data-cursor-chat", "");
    viewer.inert = false;
    viewer.removeAttribute("aria-hidden");
    viewer.classList.add("speaking");
    field.addEventListener("blur", cancel);
    flag.append(field);
    field.focus({ preventScroll: true });
    edit();
  }, true);

  field.addEventListener("input", event => { if (!event.isComposing) edit(); });
  field.addEventListener("compositionend", edit);
  function cancel() { close(); }
  window.addEventListener("pointerdown", cancel, true);
  window.addEventListener("blur", cancel);
  return {
    close,
    presence: () => text ? { chat: text, typing: field.isConnected } : {},
  };
}
