import data from "../data/employers.json";
export const directory = data.records;
export const names = (e: (typeof directory)[number]) => [e.name, ...e.aliases];
export const search = (q: string) =>
  directory.filter((e) =>
    names(e).some((n) => n.toLowerCase().includes(q.trim().toLowerCase())),
  );
