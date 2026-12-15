// A visitor-supplied label is optional. Drop invalid labels without
// interrupting an otherwise valid cursor or gesture.
export function locationLabel(value) {
  if (typeof value !== "string") return;
  const label = value.normalize("NFC").replace(/\p{Zs}+/gu, " ");
  if (/[^\p{L}\p{M}\p{Nd} .,'’·:/_()+−‐‑–-]/u.test(label) || /\p{Default_Ignorable_Code_Point}/u.test(label)) return;
  const text = label.trim();
  if (/\p{L}/u.test(text) && [...text].length <= 48) return text;
}
