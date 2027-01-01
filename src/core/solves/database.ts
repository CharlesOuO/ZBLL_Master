import type { Solve } from './solve';

const STORE = 'solves';
let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('zbll-lab', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' }).createIndex('timestamp', 'timestamp');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((e) => {
    opening = null;
    throw e;
  });
  return opening;
}

/** Resolves once the change is stored, not just requested. */
async function write(change: (store: IDBObjectStore) => void): Promise<void> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    change(tx.objectStore(STORE));
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const putSolve = (solve: Solve) => write((s) => s.put(solve));
/** Swaps the whole list in one transaction: either all of it is stored or nothing changes. */
export const replaceSolves = (solves: Solve[]) =>
  write((s) => {
    s.clear();
    for (const solve of solves) s.put(solve);
  });
export const removeSolve = (id: string) => write((s) => s.delete(id));

/** All solves, oldest first. */
export async function readSolves(): Promise<Solve[]> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE).objectStore(STORE).index('timestamp').getAll();
    request.onsuccess = () => resolve(request.result as Solve[]);
    request.onerror = () => reject(request.error);
  });
}
