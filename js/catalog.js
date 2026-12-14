import localSite from "../content/site.json";
import localTeam from "../content/team.json";
import { setPreviews } from "./thumb-path.js";

// Load one consistent snapshot before the canvas and team index initialize.
// Static previews and GitHub Pages have no dependency on a running CMS.
export let site = localSite;
export let team = localTeam;

if (import.meta.env.MODE === "cms") {
  try {
    const response = await fetch("/api/gallery", { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`Gallery API returned ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data.grid) || !Array.isArray(data.team) || !data.contributors || !data.previews) {
      throw new Error("Incomplete gallery response");
    }

    for (const section of ["intro", "philosophy", "history", "positions"]) {
      const className = section === "history" ? "history-depth" : section;
      const body = document.querySelector(`.panel-v01__${className} > .panel-intro__body`);
      if (body && data.about?.[section]) body.textContent = data.about[section];
    }
    site = { ...localSite, grid: data.grid, contributors: data.contributors };
    team = data.team;
    setPreviews(data.previews);
  } catch (error) {
    console.warn("Using the bundled gallery because Payload could not load.", error);
  }
}
