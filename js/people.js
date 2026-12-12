import team from "../content/team.json";
import { slugify } from "./slug.js";

const teamPhotoBySlug = new Map(team.map((item) => [slugify(item.by), item]));

export function isTeamPhoto(item) {
  return item.folder === "team_photos";
}

export function teamPhotoForSlug(slug) {
  return teamPhotoBySlug.get(slug) ?? null;
}

export function personHrefForSlug(slug) {
  return `#/team/${slug}`;
}

export function personHref(name) {
  return personHrefForSlug(slugify(name));
}
