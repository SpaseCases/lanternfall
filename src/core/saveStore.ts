// M10: keeps saved towns in the browser (IndexedDB: a grown town is over a megabyte, too much for five in
// localStorage). Cards and towns are apart, so the list opens without reading every town. The store can be
// blocked or wiped at any time; the caller says so and the game goes on without it.

import { NewerTown, type Fits, type TownCard } from '../game/saves.ts';
import { clearStored, readStored, writeStored } from './storage.ts';

const CARDS = 'cards';
const TOWNS = 'towns';

function open(): Promise<IDBDatabase> {
  return new Promise((done, fail) => {
    const r = indexedDB.open('lanternfall', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore(CARDS, { keyPath: 'slot' });
      r.result.createObjectStore(TOWNS);
    };
    r.onsuccess = () => {
      r.result.onversionchange = () => r.result.close(); // 12b: another tab is erasing everything
      done(r.result);
    };
    r.onerror = () => fail(r.error ?? new Error('storage refused'));
    r.onblocked = () => fail(new Error('storage busy'));
  });
}

let db: Promise<IDBDatabase> | null = null;
/** 12b: everything is being erased; nothing may be saved again before the page is left. */
let erased = false;

/** Every town, setting and remembered choice, gone: as on a first visit. Load the page afresh after it. */
export async function eraseAll(): Promise<void> {
  erased = true; // or leaving the page would save the open town again
  (await db?.catch(() => null))?.close();
  await new Promise<void>((done, fail) => {
    const r = indexedDB.deleteDatabase('lanternfall');
    r.onsuccess = () => done();
    r.onerror = () => fail(r.error ?? new Error('storage refused'));
  });
  clearStored();
  sessionStorage.clear();
}

/** Runs `work` in one transaction: all of it is kept, or none. */
async function run<T>(mode: IDBTransactionMode, work: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T | undefined> {
  if (erased) throw new Error('storage erased');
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
  });
}

export async function listTowns(): Promise<TownCard[]> {
  return (await run<TownCard[]>('readonly', (t) => t.objectStore(CARDS).getAll() as IDBRequest<TownCard[]>)) ?? [];
}
export const readCard = (slot: number): Promise<TownCard | undefined> => run<TownCard>('readonly', (t) => t.objectStore(CARDS).get(slot) as IDBRequest<TownCard>);

/** A town and its card as they are at one moment: another tab may save between two reads. */
export async function readKept(slot: number): Promise<{ card: TownCard | undefined; text: string | undefined }> {
  let card: IDBRequest<TownCard> | undefined;
  const text = await run<string>('readonly', (t) => {
    card = t.objectStore(CARDS).get(slot) as IDBRequest<TownCard>;
    return t.objectStore(TOWNS).get(slot) as IDBRequest<string>;
  });
  return { card: card?.result, text };
}

/**
 * 26: looks at the card a slot keeps and, if `fits` allows it, changes the slot, all in one transaction,
 * or two tabs could still pass each other. Throws NewerTown, with nothing written, if it doesn't.
 */
async function change(slot: number, fits: Fits, work: (t: IDBTransaction, kept: TownCard | undefined) => void): Promise<void> {
  let refused: NewerTown | null = null;
  await run('readwrite', (t) => {
    const r = t.objectStore(CARDS).get(slot) as IDBRequest<TownCard | undefined>;
    r.onsuccess = () => {
      if (fits(r.result)) work(t, r.result);
      else refused = new NewerTown(r.result);
      t.commit?.(); // sent off now, not when the page next has time: it may be closing
    };
  });
  if (refused) throw refused;
}

/** `keepName`: the kept town's name stays, as it may have been renamed in another tab. */
export const writeTown = (card: TownCard, text: string, fits: Fits, keepName = false): Promise<void> =>
  change(card.slot, fits, (t, kept) => {
    t.objectStore(CARDS).put(keepName && kept ? { ...card, name: kept.name } : card);
    t.objectStore(TOWNS).put(text, card.slot);
  });

/** Only the name: the rest of the card may be newer than the one on the screen. */
export const renameTown = (slot: number, name: string): Promise<void> =>
  change(slot, (kept) => kept !== undefined, (t, kept) => void t.objectStore(CARDS).put({ ...kept!, name }));

export const deleteTown = (slot: number, fits: Fits): Promise<void> =>
  change(slot, fits, (t) => {
    t.objectStore(CARDS).delete(slot);
    t.objectStore(TOWNS).delete(slot);
  });

/** 26: asks the browser to keep the data, once. A no changes nothing. */
export function askToKeep(): void {
  if (readStored('persist')) return;
  writeStored('persist', 'asked');
  const storage = globalThis.navigator?.storage;
  void storage?.persisted?.().then((kept) => kept || storage.persist()).catch(() => {});
}
