import { describe, expect, it } from 'vitest';
import { openPdf, PdfOpenError } from '@/lib/pdf/pdfDocument';
import { encodePdfPage } from '@/lib/pdf/pdfExport';
import pdfUrl from '../fixtures/zwei-seiten.pdf?url';
import protectedUrl from '../fixtures/passwort.pdf?url';

async function fetchBlob(url: string): Promise<Blob> {
  return (await fetch(url)).blob();
}

/** Liest einen Pixel aus dem gerenderten Canvas. */
function pixel(canvas: HTMLCanvasElement, x: number, y: number): number[] {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('kein 2D-Kontext');
  return Array.from(ctx.getImageData(x, y, 1, 1).data);
}

describe('PDF zu Bild (pdf.js im Browser)', () => {
  it('liest Seitenzahl und Seitenmaße (A4 hoch, A4 quer)', async () => {
    const pdf = await openPdf(await fetchBlob(pdfUrl));
    try {
      expect(pdf.pageCount).toBe(2);
      const first = await pdf.pageSize(1);
      const second = await pdf.pageSize(2);
      expect(Math.round(first.widthPt)).toBe(595);
      expect(Math.round(first.heightPt)).toBe(842);
      expect(second.widthPt).toBeGreaterThan(second.heightPt);
    } finally {
      await pdf.destroy();
    }
  });

  it('rendert die Seite in der gewählten Auflösung auf weißem Grund', async () => {
    const pdf = await openPdf(await fetchBlob(pdfUrl));
    try {
      const canvas = await pdf.renderPage(1, 144);
      expect([canvas.width, canvas.height]).toEqual([1191, 1684]);
      // Rotes Quadrat unten links (72–216 pt), sonst weißes Papier
      expect(pixel(canvas, 288, 1684 - 288)).toEqual([255, 0, 0, 255]);
      expect(pixel(canvas, 1000, 100)).toEqual([255, 255, 255, 255]);

      const thumb = await pdf.renderThumbnail(2, 200);
      expect(thumb.width).toBe(200);
      expect(thumb.height).toBeLessThan(200);
    } finally {
      await pdf.destroy();
    }
  });

  it('schreibt JPG und PNG mit DPI-Angabe', async () => {
    const pdf = await openPdf(await fetchBlob(pdfUrl));
    try {
      const canvas = await pdf.renderPage(1, 72);
      const jpg = new Uint8Array(await (await encodePdfPage(canvas, 'jpg', 300)).arrayBuffer());
      expect([jpg[0], jpg[1]]).toEqual([0xff, 0xd8]);
      // JFIF: Einheit Zoll, 300 × 300
      expect(jpg[13]).toBe(1);
      expect((jpg[14] << 8) | jpg[15]).toBe(300);

      const png = await encodePdfPage(canvas, 'png', 150);
      expect(png.type).toBe('image/png');
      const text = new TextDecoder('latin1').decode(await png.arrayBuffer());
      expect(text).toContain('pHYs');
    } finally {
      await pdf.destroy();
    }
  });

  it('meldet fehlendes und falsches Passwort und öffnet mit dem richtigen', async () => {
    const blob = await fetchBlob(protectedUrl);
    await expect(openPdf(blob)).rejects.toMatchObject({ code: 'password' });
    await expect(openPdf(blob, 'falsch')).rejects.toMatchObject({ code: 'wrong-password' });
    const pdf = await openPdf(blob, 'geheim');
    expect(pdf.pageCount).toBe(1);
    await pdf.destroy();
  });

  it('meldet Dateien, die keine PDF sind', async () => {
    const error = await openPdf(new Blob(['keine pdf'])).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(PdfOpenError);
    expect((error as PdfOpenError).code).toBe('invalid');
  });
});
