// @vitest-environment node
/**
 * Übernahme aus der Dropzone der Startseite: nur Einträge der Startseite, höchstens 10 Minuten
 * alt, einmalig (Store danach leer); Parameter verschwindet aus der Adresse.
 */
import { describe, expect, it, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import {
  HOME_HANDOFF_DB,
  HOME_HANDOFF_MAX_AGE_MS,
  HOME_HANDOFF_STORE,
  isHomeHandoff,
  takeHomeHandoff,
} from '@/lib/core/homeHandoff';
import { receiveHomeHandoff } from '@/composables/useHomeHandoff';
import type { RouteLocationNormalizedLoaded } from 'vue-router';

const NOW = 1_000_000_000;

/** Schreibt Datensätze so, wie die Startseite es tut (src/islands/dropzone/handoff.ts). */
function seed(factory: IDBFactory, rows: Record<string, unknown>[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = factory.open(HOME_HANDOFF_DB, 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore(HOME_HANDOFF_STORE, { keyPath: 'id', autoIncrement: true });
    req.onsuccess = () => {
      const tx = req.result.transaction(HOME_HANDOFF_STORE, 'readwrite');
      rows.forEach((r) => tx.objectStore(HOME_HANDOFF_STORE).put(r));
      tx.oncomplete = () => {
        req.result.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
    req.onerror = () => reject(req.error);
  });
}

const png = () => new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
const row = (over: Record<string, unknown> = {}) => ({
  name: 'foto.png',
  blob: png(),
  mimeType: 'image/png',
  source: 'startseite',
  sharedAt: NOW - 1000,
  ...over,
});

describe('takeHomeHandoff', () => {
  it('liefert die Dateien der Startseite mit Name und Typ und leert den Store', async () => {
    const factory = new IDBFactory();
    await seed(factory, [row(), row({ name: 'b.jpg', mimeType: 'image/jpeg' })]);
    const files = await takeHomeHandoff(factory, NOW);
    expect(files.map((f) => [f.name, f.type])).toEqual([
      ['foto.png', 'image/png'],
      ['b.jpg', 'image/jpeg'],
    ]);
    expect(files[0]?.size).toBe(4);
    expect(await takeHomeHandoff(factory, NOW)).toEqual([]);
  });

  it('verwirft fremde Quellen, alte, leere und kaputte Einträge', async () => {
    const factory = new IDBFactory();
    await seed(factory, [
      row({ source: 'audiokonverter' }),
      row({ sharedAt: NOW - HOME_HANDOFF_MAX_AGE_MS - 1 }),
      row({ blob: new Blob([]) }),
      row({ blob: 'kein blob' }),
      row({ name: 'ok.webp', mimeType: '' }),
    ]);
    const files = await takeHomeHandoff(factory, NOW);
    expect(files.map((f) => f.name)).toEqual(['ok.webp']);
    expect(files[0]?.type).toBe('image/png');
  });

  it('legt die Datenbank an, wenn die Startseite noch nie geschrieben hat', async () => {
    expect(await takeHomeHandoff(new IDBFactory(), NOW)).toEqual([]);
  });

  it('erkennt nur ?source=startseite', () => {
    expect(isHomeHandoff('startseite')).toBe(true);
    expect(isHomeHandoff('audiokonverter')).toBe(false);
    expect(isHomeHandoff(['startseite'])).toBe(false);
    expect(isHomeHandoff(undefined)).toBe(false);
  });
});

describe('receiveHomeHandoff', () => {
  const route = (query: Record<string, string>) =>
    ({ query, hash: '' }) as unknown as RouteLocationNormalizedLoaded;

  it('ohne Parameter: nichts lesen, Adresse unverändert', async () => {
    const replace = vi.fn(() => Promise.resolve());
    const take = vi.fn(async () => [] as File[]);
    expect(await receiveHomeHandoff(route({ lang: 'en' }), { replace } as never, take)).toEqual({
      status: 'none',
    });
    expect(take).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it('liest die Dateien und entfernt nur source aus der Adresse', async () => {
    const replace = vi.fn(() => Promise.resolve());
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    const res = await receiveHomeHandoff(
      route({ source: 'startseite', lang: 'en' }),
      { replace } as never,
      async () => [file]
    );
    expect(res).toEqual({ status: 'ok', files: [file] });
    expect(replace).toHaveBeenCalledWith({ query: { lang: 'en' }, hash: '' });
  });

  it('Lesefehler: status error, Parameter trotzdem entfernt', async () => {
    const replace = vi.fn(() => Promise.resolve());
    const res = await receiveHomeHandoff(
      route({ source: 'startseite' }),
      { replace } as never,
      async () => {
        throw new Error('blocked');
      }
    );
    expect(res).toEqual({ status: 'error' });
    expect(replace).toHaveBeenCalledTimes(1);
  });
});
