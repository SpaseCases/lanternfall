// M10: keeps saved towns in the browser (IndexedDB: a grown town is over a megabyte, too much for five in
// localStorage). Cards and towns are apart, so the list opens without reading every town. The store can be
// blocked or wiped at any time; the caller says so and the game goes on without it.

import type { TownCard } from '../game/saves.ts';

const CARDS = 'cards';
const TOWNS = 'towns';

function open(): Promise<IDBDatabase> {
  return new Promise((done, fail) => {
    const r = indexedDB.open('lanternfall', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore(CARDS, { keyPath: 'slot' });
      r.result.createObjectStore(TOWNS);
    };
    r.onsuccess = () => done(r.result);
    r.onerror = () => fail(r.error ?? new Error('storage refused'));
    r.onblocked = () => fail(new Error('storage busy'));
  });
}

let db: Promise<IDBDatabase> | null = null;

/** Runs `work` in one transaction: all of it is kept, or none. */
async function run<T>(mode: IDBTransactionMode, work: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T | undefined> {
  db ??= open();
  let d: IDBDatabase;
  try {
    d = await db;
  } catch (e) {
    db = null; // asked again next time
    throw e;
  }
  return new Promise((done, fail) => {
    const t = d.transaction([CARDS, TOWNS], mode);
    const r = work(t);
    t.oncomplete = () => done(r?.result);
    t.onabort = t.onerror = () => fail(t.error ?? new Error('storage failed'));
    // Sent off now, not when the page next has time: the page may be closing.
    if (mode === 'readwrite') t.commit?.();
  });
}

export async function listTowns(): Promise<TownCard[]> {
  return (await run<TownCard[]>('readonly', (t) => t.objectStore(CARDS).getAll() as IDBRequest<TownCard[]>)) ?? [];
}
export const readTown = (slot: number): Promise<string | undefined> => run<string>('readonly', (t) => t.objectStore(TOWNS).get(slot) as IDBRequest<string>);
export async function writeTown(card: TownCard, text: string): Promise<void> {
  await run('readwrite', (t) => {
    t.objectStore(CARDS).put(card);
    t.objectStore(TOWNS).put(text, card.slot);
  });
}
export async function writeCard(card: TownCard): Promise<void> {
  await run('readwrite', (t) => void t.objectStore(CARDS).put(card));
}
export async function deleteTown(slot: number): Promise<void> {
  await run('readwrite', (t) => {
    t.objectStore(CARDS).delete(slot);
    t.objectStore(TOWNS).delete(slot);
  });
}
