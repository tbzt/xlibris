// Lecteur de texte (S172) : tesseract.js, sur l'appareil. Rien n'est envoyé ; seul le lecteur se télécharge, au premier usage (environ 4,7 Mo,
// français compris), puis sw.js le garde. Toutes les adresses sont épinglées, celles que la bibliothèque choisirait elle-même comprises.

import { CHANNELS, GOOD_ENOUGH, LAYOUTS, cleanRead, cropOf, defaultLayout, greyOf, passesFor, scoreOf, spreadOf, stretched } from './page-text.js';

const CDN = 'https://cdn.jsdelivr.net/npm/';
const LIBRARY = `${CDN}tesseract.js@7.0.0/dist/tesseract.esm.min.js`;
const PATHS = {
  workerPath: `${CDN}tesseract.js@7.0.0/dist/worker.min.js`,
  corePath: `${CDN}tesseract.js-core@7.0.0`, // le dossier : le lecteur y prend le moteur que ce processeur sait faire tourner
  langPath: `${CDN}@tesseract.js-data/fra@1.0.0/4.0.0_best_int`,
  cacheMethod: 'none', // sw.js le garde déjà ; sans quoi il ouvrirait sa propre base
};
const LOAD_MS = 120_000; // un réseau lent
const READ_MS = 90_000; // un passage

const late = (promise, delay, message) => {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), delay); })]).finally(() => clearTimeout(timer));
};

let engine = null; // promesse du lecteur prêt
let listener = null; // avancement du passage en cours
let failed = () => {}; // la bibliothèque n'annonce certaines pannes (langue introuvable) que par errorHandler

async function start() {
  const { default: library } = await import(LIBRARY);
  const broken = new Promise((_, reject) => { failed = (reason) => reject(new Error(String(reason?.message ?? reason))); });
  broken.catch(() => {});
  return Promise.race([library.createWorker('fra', 1, { ...PATHS, logger: (event) => listener?.(event), errorHandler: (reason) => failed(reason) }), broken]);
}
/** Le lecteur, chargé une fois. Un échec se retente. */
function ready() {
  engine ??= late(start(), LOAD_MS, 'délai dépassé').catch((error) => {
    engine = null;
    console.warn('Lecteur de texte :', error);
    throw new Error(navigator.onLine ? 'Le lecteur de texte ne se charge pas. Réessayez dans un instant : la photo est gardée.' : 'Hors ligne : le lecteur de texte n\'est pas encore sur cet appareil. La photo est gardée, relisez-la au retour du réseau.');
  });
  return engine;
}
/** Rend la mémoire du lecteur, une fois la relecture finie. */
export function closeReader() {
  engine?.then((worker) => worker.terminate()).catch(() => {});
  engine = null;
}

/** Photo → image à l'endroit (l'orientation de l'appareil appliquée). Lève une erreur lisible. */
export async function openPhoto(blob) {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Image illisible : choisissez une photo JPEG ou PNG.');
  }
}

const canvasOf = (width, height) => Object.assign(document.createElement('canvas'), { width, height });
/** La photo tournée de n quarts de tour à droite. maxSide : réduite pour l'écran ; sinon en pleine résolution. */
export function turned(bitmap, quarters = 0, maxSide = Infinity) {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const [width, height] = [Math.round(bitmap.width * scale), Math.round(bitmap.height * scale)];
  const canvas = quarters % 2 ? canvasOf(height, width) : canvasOf(width, height);
  const context = canvas.getContext('2d');
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((quarters * Math.PI) / 2);
  context.drawImage(bitmap, -width / 2, -height / 2, width, height);
  return canvas;
}

/** Combien de points de chaque valeur, canal par canal. */
function countsOf(data) {
  const counts = Object.fromEntries(CHANNELS.map((name) => [name, new Array(256).fill(0)]));
  const step = Math.max(1, Math.floor(data.length / 4 / 200_000)) * 4; // 200 000 points suffisent
  for (let index = 0; index < data.length; index += step) {
    const [r, g, b] = [data[index], data[index + 1], data[index + 2]];
    counts.gris[greyOf(r, g, b)] += 1;
    counts.rouge[r] += 1;
    counts.vert[g] += 1;
    counts.bleu[b] += 1;
  }
  return counts;
}

/** L'image d'un passage : un seul canal, contraste étiré, texte sombre sur clair. */
function imageOf(source, pass) {
  const image = new ImageData(source.width, source.height);
  const levels = Array.from({ length: 256 }, (_, value) => stretched(value, pass));
  const rank = CHANNELS.indexOf(pass.canal) - 1; // -1 : gris
  for (let index = 0; index < source.data.length; index += 4) {
    const value = levels[rank < 0 ? greyOf(source.data[index], source.data[index + 1], source.data[index + 2]) : source.data[index + rank]];
    image.data[index] = value;
    image.data[index + 1] = value;
    image.data[index + 2] = value;
    image.data[index + 3] = 255;
  }
  const canvas = canvasOf(source.width, source.height);
  canvas.getContext('2d').putImageData(image, 0, 0);
  return canvas;
}
const wordsOf = (blocks) => (blocks ?? []).flatMap(({ paragraphs }) => paragraphs.flatMap(({ lines }) => lines.flatMap(({ words }) => words)));

/**
 * Lit une zone de la photo. Trois passages au plus : gris, puis les canaux où le texte se détache le mieux ; le meilleur est gardé.
 * tours : quarts de tour ; zone : sur la photo tournée, null pour toute la page ; disposition : clé de LAYOUTS ; onStep(phrase).
 * → { texte, confiance, passages, duree } (duree en millisecondes, chargement du lecteur non compris).
 */
export async function readPage(bitmap, { tours = 0, zone = null, disposition = defaultLayout(zone), onStep = () => {} } = {}) {
  onStep('Ouverture du lecteur de texte…');
  listener = ({ status, progress }) => { if (/loading/.test(status) && progress < 1) onStep('Chargement du lecteur de texte, la première fois seulement…'); };
  const worker = await ready();
  const begun = performance.now();
  const page = turned(bitmap, tours);
  const { sx, sy, sw, sh, width, height } = cropOf(zone, page.width, page.height);
  const cut = canvasOf(width, height);
  const context = cut.getContext('2d', { willReadFrequently: true });
  context.drawImage(page, sx, sy, sw, sh, 0, 0, width, height);
  const source = context.getImageData(0, 0, width, height);
  const counts = countsOf(source.data);
  const passes = passesFor(Object.fromEntries(CHANNELS.map((name) => [name, spreadOf(counts[name])])));
  let best = null;
  let passages = 0;
  try {
    await worker.setParameters({ tessedit_pageseg_mode: LAYOUTS[disposition].psm, preserve_interword_spaces: '0' });
    for (const pass of passes) {
      passages += 1;
      listener = ({ status, progress }) => { if (status === 'recognizing text') onStep(`Lecture, passage ${passages} : ${Math.round(progress * 100)} %`); };
      const { data } = await late(worker.recognize(imageOf(source, pass), {}, { text: true, blocks: true }), READ_MS, 'délai dépassé');
      const read = { texte: cleanRead(data.text), confiance: data.confidence ?? 0, score: scoreOf(wordsOf(data.blocks)) };
      if (!best || read.score > best.score) best = read;
      if (read.texte && read.confiance >= GOOD_ENOUGH) break;
    }
  } catch (error) {
    console.warn('Lecture de la page :', error);
    closeReader(); // un lecteur en panne ne sert plus
    if (!best?.texte) throw new Error('La lecture a échoué. Entourez une zone plus petite, ou réessayez : la photo est gardée.');
  } finally {
    listener = null;
  }
  return { texte: best.texte, confiance: Math.round(best.confiance), passages, duree: Math.round(performance.now() - begun) };
}
