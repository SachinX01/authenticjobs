import data from "../data/employers.json" with { type: "json" };
export const directory = data.records;
export const names = (e: (typeof directory)[number]) => [e.name, ...e.aliases];
const generic = new Set(
  "group india limited ltd pvt private company companies the and of industries technologies technology services solutions".split(" "),
);
const words = (s: string) =>
  s.toLowerCase().replace(/[^\p{L}\p{N}&]+/gu, " ").split(" ").filter((w) => w && !generic.has(w));
// Exact name or alias, if any.
export const resolve = (q: string) =>
  directory.find((e) => names(e).some((n) => n.toLowerCase() === q.trim().toLowerCase()));
// Records that share every distinctive word of the query, for example
// "Tata" -> Tata Consultancy Services and Tata Steel. Used to ask which
// employer is meant before research.
export function similar(q: string) {
  const w = words(q);
  if (!w.length || resolve(q)) return [];
  return directory.filter((e) =>
    names(e).some((n) => {
      const nw = words(n);
      return w.every((x) => nw.includes(x));
    }),
  );
}
export const search = (q: string) =>
  directory.filter((e) =>
    names(e).some((n) => n.toLowerCase().includes(q.trim().toLowerCase())),
  );
