/**
 * Übernahme von Dateien aus der Dropzone der KodiniTools-Startseite.
 *
 * Die Startseite (Repo Kodinitools-Home, src/islands/dropzone/handoff.ts) legt die gewählten
 * Bilder in der IndexedDB `kodinitools-handoff`, Store `files` ab und öffnet
 * `/bildkonverter/editor?source=startseite` (eine Datei) bzw. `/bildkonverter/batch?source=startseite`
 * (mehrere). Datensatz je Datei: { id, name, blob, mimeType, source, sharedAt }.
 *
 * Gelesen werden nur Einträge der Startseite, die höchstens 10 Minuten alt sind. Danach wird der
 * Store geleert, damit ein Neuladen nichts erneut übernimmt. Nichts verlässt den Browser.
 */

export const HOME_HANDOFF_SOURCE = 'startseite';
export const HOME_HANDOFF_DB = 'kodinitools-handoff';
export const HOME_HANDOFF_STORE = 'files';
/** Ältere Einträge (z. B. abgebrochener Seitenwechsel) werden verworfen. */
export const HOME_HANDOFF_MAX_AGE_MS = 10 * 60 * 1000;

interface HandoffRecord {
  name?: unknown;
  blob?: unknown;
  mimeType?: unknown;
  source?: unknown;
  sharedAt?: unknown;
}

/** Kommt der Aufruf aus der Startseiten-Dropzone? */
export function isHomeHandoff(source: unknown): boolean {
  return source === HOME_HANDOFF_SOURCE;
}

function openDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    // Version 1 wie auf der Startseite; der Store entsteht, wer zuerst öffnet.
    const req = factory.open(HOME_HANDOFF_DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(HOME_HANDOFF_STORE)) {
        req.result.createObjectStore(HOME_HANDOFF_STORE, { keyPath: 'id', autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('indexedDB.open failed'));
  });
}

/**
 * Liest die übergebenen Dateien genau einmal und leert den Store.
 * @returns Dateien in der Reihenfolge der Startseite; leer, wenn nichts (Gültiges) vorliegt.
 */
export async function takeHomeHandoff(
  factory: IDBFactory = indexedDB,
  now: number = Date.now()
): Promise<File[]> {
  const db = await openDb(factory);
  try {
    const records = await new Promise<HandoffRecord[]>((resolve, reject) => {
      const tx = db.transaction(HOME_HANDOFF_STORE, 'readwrite');
      const store = tx.objectStore(HOME_HANDOFF_STORE);
      const all = store.getAll();
      let rows: HandoffRecord[] = [];
      all.onsuccess = () => {
        rows = all.result as HandoffRecord[];
        store.clear();
      };
      tx.oncomplete = () => resolve(rows);
      tx.onerror = () => reject(tx.error ?? new Error('transaction failed'));
      tx.onabort = () => reject(tx.error ?? new Error('transaction aborted'));
    });
    return records.flatMap((r) => {
      if (r.source !== HOME_HANDOFF_SOURCE || !(r.blob instanceof Blob)) return [];
      if (typeof r.sharedAt !== 'number' || now - r.sharedAt > HOME_HANDOFF_MAX_AGE_MS) return [];
      if (r.blob.size === 0) return [];
      const name = typeof r.name === 'string' && r.name ? r.name : 'bild';
      const type = typeof r.mimeType === 'string' && r.mimeType ? r.mimeType : r.blob.type;
      return [new File([r.blob], name, { type, lastModified: r.sharedAt })];
    });
  } finally {
    db.close();
  }
}
