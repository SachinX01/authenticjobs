// Combinations that are High concern even though each part is moderate.
// Each rule ID is one observation, so a combination never counts the same
// evidence twice.
const asks = ["documents", "pressure", "process", "promise", "fee", "secret"];
// Resolving any of these breaks a combination in the tracker.
export const combinable = ["domain", "impersonation", ...asks];
export function corroborated(ids: string[]) {
  return (
    ["domain", "documents", "pressure"].every((id) => ids.includes(id)) ||
    // A message posing as a large employer that also asks for something.
    (ids.includes("impersonation") && asks.some((id) => ids.includes(id)))
  );
}
