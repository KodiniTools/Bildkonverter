import type { RouteLocationNormalizedLoaded, Router } from 'vue-router';
import { isHomeHandoff, takeHomeHandoff } from '@/lib/core/homeHandoff';
import { logger } from '@/utils/logger';

export type HomeHandoffResult =
  /** Kein Aufruf aus der Startseite. */
  | { status: 'none' }
  /** Übernahme gelesen (Liste kann leer sein, z. B. abgelaufen). */
  | { status: 'ok'; files: File[] }
  /** IndexedDB nicht lesbar. */
  | { status: 'error' };

/**
 * Liest bei `?source=startseite` die Dateien aus der Startseiten-Dropzone und entfernt den
 * Parameter aus der Adresse, damit ein Neuladen nichts erneut übernimmt.
 */
export async function receiveHomeHandoff(
  route: RouteLocationNormalizedLoaded,
  router: Pick<Router, 'replace'>,
  take: () => Promise<File[]> = () => takeHomeHandoff()
): Promise<HomeHandoffResult> {
  if (!isHomeHandoff(route.query.source)) return { status: 'none' };
  const query = { ...route.query };
  delete query.source;
  let result: HomeHandoffResult;
  try {
    result = { status: 'ok', files: await take() };
  } catch (err) {
    logger.error('Übernahme von der Startseite fehlgeschlagen:', err);
    result = { status: 'error' };
  }
  await router.replace({ query, hash: route.hash }).catch(() => undefined);
  return result;
}
