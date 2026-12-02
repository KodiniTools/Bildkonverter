import { expect, test } from '@playwright/test';
import { collectPageErrors, imageFile, prepare, uploadImages } from './helpers';

/**
 * Rechtes Panel: Reiter Bild / Text / Formen. Der Reiter folgt dem, was auf
 * dem Canvas angeklickt wird.
 */
test('Reiter des rechten Panels folgen der Auswahl auf dem Canvas', async ({ page }) => {
  const errors = collectPageErrors(page);
  await prepare(page, 'de');
  await page.goto('./editor');
  await uploadImages(page, [imageFile('a.png', 600, 400)]);
  await expect(page.getByText('600 × 400px')).toBeVisible();

  const tab = (name: string) =>
    page.getByRole('tablist', { name: 'Einstellungen' }).getByRole('tab', { name, exact: true });
  const canvas = page.locator('canvas').first();
  /** Klick auf eine Stelle des Bildes (Anteil der Canvas-Fläche) */
  const clickCanvas = async (fx: number, fy: number) => {
    const box = (await canvas.boundingBox())!;
    await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
  };

  // Start: Bild-Einstellungen, Text- und Formen-Einstellungen sind zu
  await expect(tab('Bild')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Zuschneiden', exact: true })).toBeVisible();
  await expect(page.locator('.text-list-section')).toBeHidden();

  // Text hinzufügen → Text-Einstellungen
  await page.getByRole('button', { name: 'Text hinzufügen (T)' }).click();
  await expect(tab('Text')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.text-section textarea')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Zuschneiden', exact: true })).toBeHidden();

  // Klick auf das Bild (oben links, kein Text) → Bild-Einstellungen
  await clickCanvas(0.1, 0.1);
  await expect(tab('Bild')).toHaveAttribute('aria-selected', 'true');

  // Klick auf den Text (Mitte) → wieder Text-Einstellungen
  await clickCanvas(0.5, 0.53);
  await expect(tab('Text')).toHaveAttribute('aria-selected', 'true');

  // Reiter von Hand wechseln, Form einfügen, dann Bild und wieder Form anklicken
  await tab('Formen').click();
  await expect(tab('Formen')).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Rechteck hinzufügen', exact: true }).click();
  await clickCanvas(0.05, 0.05);
  await expect(tab('Bild')).toHaveAttribute('aria-selected', 'true');
  // knapp über dem Text (der in der Bildmitte beginnt) liegt nur die Form
  await clickCanvas(0.5, 0.42);
  await expect(tab('Formen')).toHaveAttribute('aria-selected', 'true');

  // Pfeiltasten wechseln den Reiter
  await tab('Formen').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(tab('Text')).toHaveAttribute('aria-selected', 'true');

  expect(errors).toEqual([]);
});
