import team from "../content/team.json";
import { slugify } from "./slug.js";

const teamPhotoBySlug = new Map(team.map((item) => [slugify(item.by), item]));

export function isTeamPhoto(item) {
  return item.folder === "team_photos";
}

export function personHrefForSlug(slug) {
  const photo = teamPhotoBySlug.get(slug);
  return photo ? `#/i/${photo.id}` : `#/c/${slug}`;
}

export function personHref(name) {
  return personHrefForSlug(slugify(name));
}
