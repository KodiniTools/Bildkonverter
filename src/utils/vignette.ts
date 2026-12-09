import { context2d } from './canvas2d';

type Ctx = CanvasRenderingContext2D;
type VignetteSource = HTMLImageElement | HTMLCanvasElement;

/**
 * Zeichnet die Vignette (radialer Verlauf zu den Rändern) über das Rechteck.
 * Gleiche Formel für das Hauptbild (ganzer Canvas) und für Collage-Ebenen.
 * @param strength Reglerwert 0..100
 */
export function drawVignette(
  ctx: Ctx,
  x: number,
  y: number,
  width: number,
  height: number,
  strength: number
): void {
  if (strength <= 0 || width <= 0 || height <= 0) return;
  const s = strength / 100;
  const cx = x + width / 2;
  const cy = y + height / 2;
  const radius = Math.max(width / 2, height / 2) * (1.5 - s * 0.5);

  const gradient = ctx.createRadialGradient(cx, cy, radius * 0.3, cx, cy, radius);
  gradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
  gradient.addColorStop(0.5, `rgba(0, 0, 0, ${s * 0.3})`);
  gradient.addColorStop(1, `rgba(0, 0, 0, ${s * 0.8})`);

  ctx.save();
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, width, height);
  ctx.restore();
}

// Letztes Ergebnis je Quelle, damit die Vorschau nicht bei jedem Zeichnen
// einen neuen Canvas in Bildgröße anlegt
const _vignetted = new WeakMap<VignetteSource, { strength: number; canvas: HTMLCanvasElement }>();

/**
 * Quelle mit eingebackener Vignette (Collage-Ebene). Durchsichtige Stellen
 * bleiben durchsichtig (z. B. nach „Hintergrund entfernen“).
 * @returns die Quelle selbst, wenn keine Vignette aktiv ist
 */
export function withVignette(source: VignetteSource, strength: number): VignetteSource {
  if (!strength || strength <= 0) return source;
  const w = ('naturalWidth' in source ? source.naturalWidth : 0) || source.width;
  const h = ('naturalHeight' in source ? source.naturalHeight : 0) || source.height;
  if (!w || !h) return source;

  const hit = _vignetted.get(source);
  if (hit && hit.strength === strength && hit.canvas.width === w && hit.canvas.height === h) {
    return hit.canvas;
  }

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = context2d(off);
  octx.drawImage(source, 0, 0, w, h);
  octx.globalCompositeOperation = 'source-atop';
  drawVignette(octx, 0, 0, w, h, strength);
  _vignetted.set(source, { strength, canvas: off });
  return off;
}
