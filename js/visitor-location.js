import { locationLabel } from "./location-label.js";

// The time zone supplies a suggested label, never a precise position.
// Both panes share sessionStorage, so keep their overrides independent.
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const suggestion = locationLabel(zone?.split("/").pop().replaceAll("_", " ")) || "Remote";
const pane = new URLSearchParams(location.search).has("together") ? window.name : "solo";
const key = "gallery:location:" + pane;
export let visitorLocation = suggestion;
export const locationUpdates = new EventTarget();

try {
  visitorLocation = locationLabel(sessionStorage.getItem(key)) || suggestion;
} catch { /* Storage is optional in an embedded gallery. */ }

export function initVisitorLocation() {
  const label = document.querySelector("#location-label");
  const field = document.querySelector("#location-edit");
  label.textContent = visitorLocation;
  field.placeholder = suggestion;
  label.addEventListener("click", () => {
    label.hidden = true;
    field.hidden = false;
    field.value = visitorLocation;
    field.focus();
    field.select();
  });
  field.addEventListener("keydown", event => {
    if (event.isComposing || !["Enter", "Escape"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape") field.value = visitorLocation;
    field.blur();
    label.focus();
  });
  field.addEventListener("blur", () => {
    field.hidden = true;
    label.hidden = false;
    const next = field.value.trim() ? locationLabel(field.value) : suggestion;
    if (!next || next === visitorLocation) return;
    label.textContent = visitorLocation = next;
    try {
      if (next === suggestion) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, next);
    } catch { /* Keep the in-memory label for this visit. */ }
    locationUpdates.dispatchEvent(new Event("change"));
  });
}
