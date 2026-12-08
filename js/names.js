export function firstName(name) {
  return name.trim().split(/\s+/)[0] ?? name;
}