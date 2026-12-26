import type { Opportunity } from "../domain/types";
const database = "jobshield";
function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = (e) => {
      if (e.oldVersion < 1) {
        const store = request.result.createObjectStore("jobs", {
          keyPath: "id",
        });
        for (const key of ["updatedAt", "stage"]) store.createIndex(key, key);
      }
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(Error("Close other AuthenticateJobs tabs and retry."));
    request.onsuccess = () => resolve(request.result);
  });
}
export async function jobs(change?: Opportunity | string) {
  const db = await open();
  try {
    return await new Promise<Opportunity[]>((resolve, reject) => {
      const tx = db.transaction("jobs", change ? "readwrite" : "readonly");
      const store = tx.objectStore("jobs");
      let list: IDBRequest<Opportunity[]>;
      const refresh = () => {
        list = store.index("updatedAt").getAll();
      };
      if (change === "clear") store.clear();
      else if (typeof change === "string") store.delete(change);
      else if (change) {
        // Compare the previous event in this transaction so a stale tab cannot
        // restore a deleted job or replace another tab's newer warnings.
        const read = store.get(change.id);
        read.onsuccess = () => {
          const latest: Opportunity | undefined = read.result;
          if (latest?.entries.at(-1)?.id !== change.entries.at(-2)?.id) {
            reject(new Error("stale"));
            tx.abort();
          } else {
            store.put(change);
            refresh();
          }
        };
      }
      if (typeof change !== "object") refresh();
      tx.oncomplete = () => resolve(list.result.reverse());
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export function download(name: string, data: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
