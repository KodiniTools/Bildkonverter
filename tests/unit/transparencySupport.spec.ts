import { describe, expect, it } from 'vitest';
import { supportsTransparency } from '@/utils/formatInfo';

describe('Transparenz beim Export', () => {
  it('gilt für PNG, WebP und AVIF', () => {
    expect(['png', 'webp', 'avif', 'PNG'].every(supportsTransparency)).toBe(true);
  });
  it('gilt nicht für Formate ohne Alphakanal im Editor-Export', () => {
    expect(['jpg', 'jpeg', 'bmp', 'pdf', 'tiff', 'gif'].some(supportsTransparency)).toBe(false);
  });
});
