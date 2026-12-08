const base = import.meta.env.BASE_URL;

/** Root-relative public asset path (works locally and on GitHub Pages). */
export function publicUrl(path) {
  const normalized = String(path).replace(/^\//, "");
  return `${base}${normalized}`;
}