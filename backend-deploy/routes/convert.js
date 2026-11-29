import { Router } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { writeFile, readFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 300 * 1024 * 1024 }, // 300 MB
});

// Laufzeit-Check, welche Formate sharp AUSGEBEN kann
function getSupportedOutputs() {
  const f = sharp.format;
  const CANDIDATES = [
    {
      canonical: 'tiff',
      aliases: ['tiff', 'tif'],
      mime: 'image/tiff',
      available: !!f.tiff?.output,
      encoder: (p) => p.tiff({ compression: 'lzw' }),
    },
    {
      canonical: 'png',
      aliases: ['png'],
      mime: 'image/png',
      available: !!f.png?.output,
      encoder: (p) => p.png(),
    },
    {
      canonical: 'jpeg',
      aliases: ['jpeg', 'jpg'],
      mime: 'image/jpeg',
      available: !!f.jpeg?.output,
      encoder: (p) => p.jpeg({ quality: 90 }),
    },
    {
      canonical: 'webp',
      aliases: ['webp'],
      mime: 'image/webp',
      available: !!f.webp?.output,
      encoder: (p) => p.webp({ quality: 90 }),
    },
    {
      canonical: 'avif',
      aliases: ['avif'],
      mime: 'image/avif',
      // sharp führt AVIF nicht als eigenes Format, sondern als Alias der HEIF-Ausgabe
      available: !!(f.avif?.output || f.heif?.output),
      // quality: 1–100 vom Frontend, sonst 50 (bei AVIF etwa JPEG 80)
      encoder: (p, quality) => p.avif({ quality: quality ?? 50 }),
    },
    {
      canonical: 'heif',
      aliases: ['heif', 'heic'],
      mime: 'image/heif',
      available: !!f.heif?.output,
      encoder: (p) => p.heif({ compression: 'av1', quality: 90 }),
    },
    {
      canonical: 'gif',
      aliases: ['gif'],
      mime: 'image/gif',
      available: !!f.gif?.output,
      encoder: (p) => p.gif(),
    }, // Einzelbild
  ];
  const supported = CANDIDATES.filter((c) => c.available);
  const aliasMap = new Map();
  for (const c of supported) for (const a of c.aliases) aliasMap.set(a, c.canonical);
  const canonicalMap = new Map(supported.map((c) => [c.canonical, c]));
  return { supported, aliasMap, canonicalMap };
}

const OUTPUTS = getSupportedOutputs();

// ---------------------------------------------------------------------------
// SVG-Konvertierung via VTracer (farbige Vektorisierung, MIT-Lizenz)
// Pipeline: Input → sharp (Alpha auf deckend/durchsichtig) → VTracer → SVG
//
// VTracer läuft über sein offizielles Python-Paket in einer eigenen Umgebung:
//   python3 -m venv /opt/vtracer && /opt/vtracer/bin/pip install vtracer
// Anderer Ort: Umgebungsvariable VTRACER_PYTHON auf den Python-Pfad setzen.
// ---------------------------------------------------------------------------

const VTRACER_PYTHON = process.env.VTRACER_PYTHON || '/opt/vtracer/bin/python';

// Einstellungen an Logos mit Schrift und Kurven geprüft (siehe PR): Kanten
// folgen dem Original, Kantenglättung erzeugt keine Fransen-Ebenen.
const VTRACER_SCRIPT = `
import sys, vtracer
vtracer.convert_image_to_svg_py(
    sys.argv[1], sys.argv[2],
    colormode='color', hierarchical='stacked', mode='spline',
    filter_speckle=4, color_precision=6, layer_difference=32,
    corner_threshold=60, length_threshold=4.0, max_iterations=10,
    splice_threshold=45, path_precision=2,
)
`;

/**
 * Führt einen Shell-Befehl aus und gibt stdout/stderr zurück
 */
function runCommand(cmd, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: 30000, ...options }, (error, stdout, stderr) => {
      if (error) {
        const failure = new Error(
          `${cmd} fehlgeschlagen: ${error.message}${stderr ? ' – ' + stderr : ''}`
        );
        // true, wenn der Prozess wegen des Zeitlimits beendet wurde
        failure.timedOut = error.killed === true;
        reject(failure);
      } else {
        resolve({ stdout, stderr });
      }
    });
  });
}

/**
 * Macht halbdurchsichtige Kantenpixel deckend oder ganz durchsichtig.
 * Sonst legt VTracer für die Kantenglättung eigene, ausgefranste Farbebenen an.
 * @param {Buffer} inputBuffer
 * @returns {Promise<Buffer>} PNG
 */
async function prepareForTracing(inputBuffer) {
  const { data, info } = await sharp(inputBuffer)
    .rotate()
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let i = 3; i < data.length; i += 4) data[i] = data[i] >= 128 ? 255 : 0;
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .png()
    .toBuffer();
}

/**
 * Konvertiert ein Rasterbild in ein farbiges SVG (echte Pfade, kein eingebettetes Bild)
 * @param {Buffer} inputBuffer - Das Eingabebild als Buffer
 * @returns {Promise<Buffer>} - SVG als Buffer
 */
async function convertToSVG(inputBuffer) {
  const id = randomUUID();
  const tmp = tmpdir();
  const inputPath = path.join(tmp, `vtracer-${id}.png`);
  const svgPath = path.join(tmp, `vtracer-${id}.svg`);

  try {
    await writeFile(inputPath, await prepareForTracing(inputBuffer));
    await runCommand(VTRACER_PYTHON, ['-c', VTRACER_SCRIPT, inputPath, svgPath], {
      timeout: 60000,
    });
    return await readFile(svgPath);
  } finally {
    // Temp-Dateien aufräumen (Fehler ignorieren)
    await Promise.allSettled([unlink(inputPath), unlink(svgPath)]);
  }
}

/**
 * Prüft ob VTracer verfügbar ist
 */
async function checkVtracerAvailable() {
  try {
    await runCommand(VTRACER_PYTHON, ['-c', 'import vtracer']);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// RAW-Kamera-Format-Unterstützung via dcraw
// Unterstützte Formate: CR2, CR3, NEF, ARW, DNG, RAF, ORF, RW2, PEF, X3F
// Pipeline: RAW-Datei → dcraw (→ TIFF/PPM stdout) → sharp (→ Zielformat)
// Voraussetzung: apt install dcraw
// ---------------------------------------------------------------------------

const RAW_EXTENSIONS = new Set([
  'cr2',
  'cr3',
  'nef',
  'arw',
  'dng',
  'raf',
  'orf',
  'rw2',
  'pef',
  'x3f',
]);

/**
 * Erkennt ob eine Datei ein RAW-Kameraformat ist (anhand der Dateiendung)
 */
function isRawFile(originalname) {
  const ext = path
    .extname(originalname || '')
    .slice(1)
    .toLowerCase();
  return RAW_EXTENSIONS.has(ext);
}

/**
 * Konvertiert eine RAW-Kameradatei zu einem Buffer via dcraw
 * dcraw -c   = Ausgabe auf stdout
 * dcraw -w   = Kamera-Weißabgleich verwenden
 * dcraw -T   = TIFF statt PPM ausgeben (16-bit wenn möglich)
 * dcraw -q 3 = Beste Demosaicing-Qualität (AHD)
 */
async function convertRawToBuffer(rawBuffer, originalname) {
  const id = randomUUID();
  const ext = path.extname(originalname || '.raw').toLowerCase();
  const inputPath = path.join(tmpdir(), `raw-${id}${ext}`);

  try {
    await writeFile(inputPath, rawBuffer);

    const { stdout } = await runCommand('dcraw', ['-c', '-w', '-T', '-q', '3', inputPath], {
      encoding: 'buffer',
      maxBuffer: 300 * 1024 * 1024,
    });

    return Buffer.from(stdout);
  } finally {
    await unlink(inputPath).catch(() => {});
  }
}

/**
 * Prüft ob dcraw verfügbar ist
 */
async function checkDcrawAvailable() {
  try {
    await runCommand('dcraw', ['-v']);
    return true;
  } catch {
    return false;
  }
}

// Verfügbarkeit beim Start prüfen
let vtracerAvailable = false;
let dcrawAvailable = false;

checkVtracerAvailable().then((available) => {
  vtracerAvailable = available;
  console.log(
    available
      ? '✅ VTracer gefunden – farbige SVG-Vektorisierung aktiviert'
      : `⚠️ VTracer nicht gefunden (${VTRACER_PYTHON}) – SVG-Konvertierung nicht verfügbar`
  );
});

checkDcrawAvailable().then((available) => {
  dcrawAvailable = available;
  console.log(
    available
      ? '✅ dcraw gefunden – RAW-Kameraformate (CR2, NEF, ARW, DNG …) aktiviert'
      : '⚠️ dcraw nicht gefunden – RAW-Konvertierung nicht verfügbar (apt install dcraw)'
  );
});

// ---------------------------------------------------------------------------
// API-Routen
// ---------------------------------------------------------------------------

// GET /api/formats  (Frontend-Gesundheitscheck + Format-Info)
router.get('/formats', (_req, res) => {
  res.json({
    status: 'ok',
    inputs: {
      browser: ['jpeg', 'png', 'webp', 'gif', 'bmp', 'svg'],
      backend: [
        'tiff',
        ...(dcrawAvailable
          ? ['cr2', 'cr3', 'nef', 'arw', 'dng', 'raf', 'orf', 'rw2', 'pef', 'x3f']
          : []),
      ],
    },
    features: {
      svg: vtracerAvailable,
      raw: dcrawAvailable,
    },
  });
});

// GET /api/convert-image/formats
router.get('/convert-image/formats', (_req, res) => {
  const formats = OUTPUTS.supported.map((c) => ({
    format: c.canonical,
    mime: c.mime,
    aliases: c.aliases,
  }));

  if (vtracerAvailable) {
    formats.push({ format: 'svg', mime: 'image/svg+xml', aliases: ['svg'] });
  }

  res.json({ outputs: formats });
});

/**
 * Qualität aus dem Formularfeld `quality`: das Frontend sendet 0–1 (Editor) oder
 * 1–100. Liefert 1–100 oder undefined (dann gilt der Standard des Formats).
 */
function parseQuality(raw) {
  const value = Number(raw);
  if (raw === undefined || raw === '' || !Number.isFinite(value) || value <= 0) return undefined;
  const percent = value <= 1 ? value * 100 : value;
  return Math.min(100, Math.max(1, Math.round(percent)));
}

// POST /api/convert-image  (FormData: image=<Datei>, format|to=<ziel>, quality=<optional>)
router.post('/convert-image', upload.single('image'), async (req, res) => {
  try {
    if (!req.file)
      return res.status(400).json({ error: "No file uploaded. Expected field 'image'." });

    const requestedRaw = String(req.body.format || req.body.to || 'tiff').toLowerCase();
    const base = path.parse(req.file.originalname || 'image').name;

    // SVG-Sonderbehandlung: farbige Vektorisierung mit VTracer
    if (requestedRaw === 'svg') {
      if (!vtracerAvailable) {
        return res.status(501).json({
          error: 'SVG-Konvertierung nicht verfügbar. VTracer ist auf dem Server nicht installiert.',
        });
      }

      try {
        const svgBuffer = await convertToSVG(req.file.buffer);
        res.setHeader('Content-Type', 'image/svg+xml');
        res.setHeader('Content-Disposition', `attachment; filename="${base}.svg"`);
        return res.send(svgBuffer);
      } catch (e) {
        console.error('SVG-Konvertierung fehlgeschlagen:', e);
        // Technische Details (Befehlszeile) bleiben im Log, nicht in der Antwort
        if (e.timedOut) {
          return res.status(422).json({
            error:
              'Das Bild ist für die SVG-Vektorisierung zu groß oder zu detailreich. Bitte verkleinern Sie es oder wählen Sie ein anderes Format.',
          });
        }
        return res.status(500).json({ error: 'SVG-Konvertierung fehlgeschlagen.' });
      }
    }

    // RAW-Kameraformate via dcraw dekodieren
    let inputBuffer = req.file.buffer;
    if (isRawFile(req.file.originalname)) {
      if (!dcrawAvailable) {
        return res.status(501).json({
          error:
            'RAW-Konvertierung nicht verfügbar. dcraw ist nicht installiert. (apt install dcraw)',
        });
      }
      try {
        inputBuffer = await convertRawToBuffer(req.file.buffer, req.file.originalname);
      } catch (e) {
        console.error('RAW-Dekodierung fehlgeschlagen:', e);
        return res.status(500).json({ error: 'RAW-Dekodierung fehlgeschlagen: ' + e.message });
      }
    }

    // Standard-Konvertierung über sharp
    const canonical = OUTPUTS.aliasMap.get(requestedRaw);
    if (!canonical) {
      const available = OUTPUTS.supported.map((c) => c.canonical).join(', ');
      const extra = vtracerAvailable ? ', svg' : '';
      return res.status(400).json({
        error: `Unsupported target format '${requestedRaw}'. Available: ${available}${extra}`,
      });
    }

    const cfg = OUTPUTS.canonicalMap.get(canonical);
    const outBuf = await cfg.encoder(sharp(inputBuffer), parseQuality(req.body.quality)).toBuffer();
    res.setHeader('Content-Type', cfg.mime);
    res.setHeader('Content-Disposition', `attachment; filename="${base}.${cfg.canonical}"`);
    res.send(outBuf);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Conversion failed' });
  }
});

export default router;
