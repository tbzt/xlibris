// Lecture de codes-barres : BarcodeDetector natif, sinon polyfill zxing-wasm chargé à la demande.

import { expandUpcE, isPeriodical } from './isbn.js';
import { addOnOf, joinPress, preferPress } from './press-code.js';

const PONYFILL_URL = 'https://cdn.jsdelivr.net/npm/barcode-detector@3.2.6/dist/es/ponyfill.min.js';
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
// S171 : le numéro d'un magazine est dans une extension que BarcodeDetector ne lit pas. zxing-wasm, que le polyfill charge déjà, la lit.
const ADD_ON_READER_URL = 'https://cdn.jsdelivr.net/npm/zxing-wasm@3.1.9/dist/es/reader/index.js';
const ADD_ON_MS = 2000; // lecture ; le premier chargement (≈ 1 Mo) a son propre délai
const ADD_ON_LOAD_MS = 4000;
const ADD_ON_WIDTH = 1920;
const AWAY_MS = 600;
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

let addOnReader = null;
/** Lecteur d'extensions, chargé une fois, au premier code de presse (ou d'avance : startCamera, press). */
function loadAddOnReader() {
  addOnReader ??= import(ADD_ON_READER_URL).then(async ({ prepareZXingModule, readBarcodes }) => {
    await prepareZXingModule({ fireImmediately: true });
    return readBarcodes;
  }).catch((error) => { addOnReader = null; throw error; });
  return addOnReader;
}

/** Pixels de l'image, réduite au besoin : une photo de téléphone n'apprend rien de plus en grand. */
function pixelsOf(source) {
  const [width, height] = [source.videoWidth ?? source.width, source.videoHeight ?? source.height];
  const scale = Math.min(1, ADD_ON_WIDTH / Math.max(width, height));
  const canvas = new OffscreenCanvas(Math.round(width * scale), Math.round(height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}
const late = (ms) => new Promise((resolve) => { setTimeout(resolve, ms, null); });

/**
 * Extension d'un code de presse, relue sur l'image jusqu'à la trouver ; null si elle ne se lit pas (hors ligne la première fois, numéro hors du
 * cadre) : le numéro se demande alors. once : une seule image, pour une photo. going() : false arrête.
 */
async function readAddOn(source, ean, { once = false, going = () => true } = {}) {
  try {
    const readBarcodes = await Promise.race([loadAddOnReader(), late(ADD_ON_LOAD_MS)]);
    if (!readBarcodes) return null;
    const end = Date.now() + ADD_ON_MS;
    do {
      const found = addOnOf(await readBarcodes(pixelsOf(source), { formats: ['EAN13'], eanAddOnSymbol: 'Read' }), ean);
      if (found || once || !going()) return found;
      await late(SCAN_INTERVAL_MS);
    } while (Date.now() < end && going());
  } catch {
    // lecteur absent ou image incomplète : l'extension manque, le code reste
  }
  return null;
}

/** Code lu sur une image (photo, canvas, ImageBitmap) ; null si aucun. Celui d'un magazine l'emporte, son extension à la suite (S171). */
export async function detectCode(source) {
  const { detector } = await getDetector();
  const code = preferPress((await detector.detect(source)).map(valueOfBarcode));
  return code && isPeriodical(code) ? joinPress({ ean: code, extension: await readAddOn(source, code, { once: true }) }) : code;
}

export const hasCamera = () => Boolean(navigator.mediaDevices?.getUserMedia);

/**
 * Filme avec la caméra arrière dans video et appelle onCode(code) à chaque nouveau code lu.
 * Un même code n'est signalé qu'une fois tant qu'il reste dans le champ (puis de nouveau après repeatMs).
 * S171 : un code de magazine est donné avec son extension (« 3781548805957 03370 ») quand elle se lit ; onPress() prévient pendant cette
 * lecture ; press : la bibliothèque a des magazines, le lecteur se charge d'avance.
 * Retourne une fonction d'arrêt.
 */
export async function startCamera(video, onCode, { repeatMs = 3000, onPress = () => {}, press = false } = {}) {
  const { detector } = await getDetector();
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
    audio: false,
  });
  video.srcObject = stream;
  video.setAttribute('playsinline', '');
  video.muted = true;
  await video.play();

  if (press) loadAddOnReader().catch(() => {}); // sans réseau : le numéro se demandera

  let stopped = false;
  let timer = 0;
  let last = { code: null, at: 0, extension: null };
  const tick = async () => {
    if (stopped) return;
    if (video.readyState >= 2) {
      try {
        const code = preferPress((await detector.detect(video)).map(valueOfBarcode));
        const now = Date.now();
        if (code) {
          const isNew = code !== last.code || now - last.at > repeatMs;
          const away = now - last.at > AWAY_MS;
          last = { ...last, code, at: now }; // tant que le code reste visible, pas de répétition
          if (!isPeriodical(code)) {
            if (isNew) onCode(code);
          } else if (isNew || away) { // deux numéros au même prix ont le même code : après une absence, même courte, l'extension tranche
            if (isNew) onPress();
            const extension = await readAddOn(video, code, { once: !isNew, going: () => !stopped });
            if (stopped) return;
            const other = extension && extension !== last.extension;
            last = { code, at: Date.now(), extension: isNew ? extension : extension ?? last.extension };
            if (isNew || other) onCode(joinPress({ ean: code, extension }));
          }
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
