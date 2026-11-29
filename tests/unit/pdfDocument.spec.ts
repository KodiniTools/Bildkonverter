import { describe, expect, it } from 'vitest';
import {
  isPdfFile,
  PDF_MAX_PIXELS,
  PDF_MAX_SIDE,
  pdfPageFilename,
  pdfRenderSize,
} from '@/lib/pdf/pdfDocument';

const A4 = { widthPt: 595.28, heightPt: 841.89 };
const A0 = { widthPt: 2383.94, heightPt: 3370.39 };

describe('pdfRenderSize', () => {
  it('rechnet Punkt in Pixel um (72 Punkt = 1 Zoll)', () => {
    expect(pdfRenderSize(A4, 72)).toEqual({ width: 595, height: 842, dpi: 72, reduced: false });
    expect(pdfRenderSize(A4, 300)).toMatchObject({ width: 2480, height: 3508, reduced: false });
  });

  it('senkt die Auflösung, wenn die Seite sonst zu groß würde, und sagt es', () => {
    const size = pdfRenderSize(A0, 600);
    expect(size.reduced).toBe(true);
    expect(size.dpi).toBeLessThan(600);
    expect(size.width * size.height).toBeLessThanOrEqual(PDF_MAX_PIXELS);
    expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(PDF_MAX_SIDE);
    // Maße passen zur tatsächlich verwendeten Auflösung
    expect(size.width).toBe(Math.round((A0.widthPt / 72) * size.dpi));
  });

  it('lässt kleine Seiten unverändert', () => {
    expect(pdfRenderSize(A4, 600).reduced).toBe(false);
  });
});

describe('pdfPageFilename', () => {
  it('hängt die Seitenzahl an und füllt mit Nullen auf', () => {
    expect(pdfPageFilename('Bericht.PDF', 3, 7, 'jpg', 'seite')).toBe('Bericht-seite-3.jpg');
    expect(pdfPageFilename('bericht.pdf', 3, 120, 'png', 'page')).toBe('bericht-page-003.png');
    expect(pdfPageFilename('.pdf', 1, 1, 'webp', 'seite')).toBe('pdf-seite-1.webp');
  });
});

describe('isPdfFile', () => {
  it('erkennt PDFs an Typ oder Endung', () => {
    expect(isPdfFile({ name: 'a.PDF', type: '' })).toBe(true);
    expect(isPdfFile({ name: 'a', type: 'application/pdf' })).toBe(true);
    expect(isPdfFile({ name: 'a.jpg', type: 'image/jpeg' })).toBe(false);
  });
});
