import fs from 'fs';
import path from 'path';
import type { Plugin } from 'vite';

/** Ordner aus pdfjs-dist, die pdf.js zur Laufzeit nachlädt (Schriften, Zeichentabellen, Decoder, Farbprofile). */
const FOLDERS = ['cmaps', 'standard_fonts', 'wasm', 'iccs'] as const;
/** Pfad unterhalb von `base`, unter dem die Ordner ausgeliefert werden (siehe src/lib/pdf/pdfDocument.ts). */
const PUBLIC_DIR = 'pdfjs';

const MIME: Record<string, string> = {
  '.wasm': 'application/wasm',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
};

/**
 * Liefert die Laufzeit-Dateien von pdf.js unter `<base>pdfjs/…` aus:
 * im Dev- und Vorschau-Server direkt aus node_modules, im Build als Kopie in
 * `<outDir>/pdfjs`. So passen sie immer zur installierten pdf.js-Version und
 * müssen nicht im Repo liegen.
 */
export function pdfjsAssets(): Plugin {
  const source = path.resolve(process.cwd(), 'node_modules/pdfjs-dist');
  let outDir = 'dist';
  let base = '/';

  const serve = (
    url: string | undefined,
    res: {
      setHeader(name: string, value: string): void;
      end(data: Buffer): void;
    }
  ): boolean => {
    const prefix = `${base}${PUBLIC_DIR}/`;
    const pathname = decodeURIComponent((url ?? '').split('?')[0]);
    if (!pathname.startsWith(prefix)) return false;
    const relative = pathname.slice(prefix.length);
    const file = path.resolve(source, relative);
    const allowed = FOLDERS.some((folder) => file.startsWith(path.join(source, folder) + path.sep));
    if (!allowed || !fs.existsSync(file) || !fs.statSync(file).isFile()) return false;
    res.setHeader('Content-Type', MIME[path.extname(file)] ?? 'application/octet-stream');
    res.end(fs.readFileSync(file));
    return true;
  };

  return {
    name: 'bildkonverter:pdfjs-assets',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
      base = config.base;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!serve(req.url, res)) next();
      });
    },
    closeBundle() {
      if (!fs.existsSync(outDir)) return;
      for (const folder of FOLDERS) {
        fs.cpSync(path.join(source, folder), path.join(outDir, PUBLIC_DIR, folder), {
          recursive: true,
        });
      }
    },
  };
}
