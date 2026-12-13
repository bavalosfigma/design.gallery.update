/** Longest edge of canvas thumbnails, enough for the largest grid cell on a 2x screen. */
export const THUMB_MAX = 800;

/** Public path of the generated thumbnail for a public image path. */
export function thumbPath(image) {
  const normalized = String(image).replace(/^\//, "");
  return `thumbs/${normalized.replace(/\.[^./]+$/, "")}.webp`;
}
