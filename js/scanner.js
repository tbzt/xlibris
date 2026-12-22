// Lecture de codes-barres : BarcodeDetector natif, sinon polyfill zxing-wasm chargé à la demande.

import { expandUpcE } from './isbn.js';

const PONYFILL_URL = 'https://cdn.jsdelivr.net/npm/barcode-detector@3.2.6/dist/es/ponyfill.min.js';
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
const SCAN_INTERVAL_MS = 150;

let detectorPromise = null;

async function createDetector() {
  if ('BarcodeDetector' in globalThis) {
    const supported = await globalThis.BarcodeDetector.getSupportedFormats();
    if (supported.includes('ean_13')) return { detector: new globalThis.BarcodeDetector({ formats: FORMATS }), native: true };
  }
  const { BarcodeDetector } = await import(PONYFILL_URL);
  return { detector: new BarcodeDetector({ formats: FORMATS }), native: false };
}

/** Détecteur partagé ; le polyfill (≈ 1 Mo) n'est téléchargé qu'une fois et seulement si nécessaire. */
export function getDetector() {
  detectorPromise ??= createDetector().catch((error) => {
    detectorPromise = null;
    throw new Error(`Lecteur de code-barres indisponible (${error.message}).`);
  });
  return detectorPromise;
}

/** Valeur d'un code lu : un UPC-E est développé en UPC-A (S50) ; certains lecteurs l'ont déjà fait. */
export const valueOfBarcode = ({ format, rawValue }) => (format === 'upc_e' && expandUpcE(rawValue)) || rawValue;

/** Premier code lu sur une image (photo, canvas, ImageBitmap) ; null si aucun. */
export async function detectCode(source) {
  const { detector } = await getDetector();
  const [barcode] = await detector.detect(source);
  return barcode ? valueOfBarcode(barcode) : null;
}

export const hasCamera = () => Boolean(navigator.mediaDevices?.getUserMedia);

/**
 * Filme avec la caméra arrière dans video et appelle onCode(code) à chaque nouveau code lu.
 * Un même code n'est signalé qu'une fois tant qu'il reste dans le champ (puis de nouveau après repeatMs).
 * Retourne une fonction d'arrêt.
 */
export async function startCamera(video, onCode, { repeatMs = 3000 } = {}) {
  const { detector } = await getDetector();
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
    audio: false,
  });
  video.srcObject = stream;
  video.setAttribute('playsinline', '');
  video.muted = true;
  await video.play();

  let stopped = false;
  let timer = 0;
  let last = { code: null, at: 0 };
  const tick = async () => {
    if (stopped) return;
    if (video.readyState >= 2) {
      try {
        const [barcode] = await detector.detect(video);
        const now = Date.now();
        if (barcode) {
          const code = valueOfBarcode(barcode);
          const isNew = code !== last.code || now - last.at > repeatMs;
          last = { code, at: now }; // tant que le code reste visible, pas de répétition
          if (isNew) onCode(code);
        }
      } catch {
        // image incomplète pendant la mise au point : on retente au tour suivant
      }
    }
    if (!stopped) timer = setTimeout(tick, SCAN_INTERVAL_MS);
  };
  tick();

  return () => {
    stopped = true;
    clearTimeout(timer);
    for (const track of stream.getTracks()) track.stop();
    video.srcObject = null;
  };
}
