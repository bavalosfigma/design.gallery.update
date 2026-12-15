export function firstName(name) {
  return name.trim().split(/\s+/)[0] ?? name;
}

export function shortName(name) {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return name.trim();
  return `${parts[0]} ${parts[parts.length - 1].charAt(0)}.`;
}
