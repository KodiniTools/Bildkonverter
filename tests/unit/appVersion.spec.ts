// @vitest-environment node
/**
 * Die Version steht an mehreren Stellen. package.json bestimmt den Release-Tag der
 * Windows-App (desktop-v<Version>), der Rest muss dazu passen.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(resolve(process.cwd(), file), 'utf8');
const { version } = JSON.parse(read('package.json')) as { version: string };

describe('App-Version', () => {
  it('hat das Format X.Y.Z (MSI und Release-Tag verlangen es)', () => {
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it.each([
    ['package-lock.json', `"version": "${version}"`],
    ['src-tauri/Cargo.toml', `version = "${version}"`],
    ['src-tauri/Cargo.lock', `name = "bildkonverter-desktop"\nversion = "${version}"`],
    ['src/views/AboutView.vue', `>v${version}<`],
    ['src/main.ts', `'${version}'`],
  ])('%s nennt dieselbe Version', (file, expected) => {
    expect(read(file).replace(/\r\n/g, '\n')).toContain(expected);
  });
});
