export function corroborated(ids: string[]) {
  return ["domain", "documents", "pressure"].every((id) => ids.includes(id));
}
