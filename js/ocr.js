// Lecteur de texte (S172) : tesseract.js, sur l'appareil. Rien n'est envoyé ; seul le lecteur se télécharge, au premier usage (environ 4,7 Mo,
// français compris), puis sw.js le garde. Toutes les adresses sont épinglées, celles que la bibliothèque choisirait elle-même comprises.

import { addInk, printed } from './page-ink.js';
import { CHANNELS, DEFAULT_LAYOUT, GOOD_ENOUGH, LAYOUTS, POOR, cropOf, greyOf, passesFor, scoreOf, spreadOf, stretched, strokeOf, sureLines, withTitles } from './page-text.js';

const CDN = 'https://cdn.jsdelivr.net/npm/';
const LIBRARY = `${CDN}tesseract.js@7.0.0/dist/tesseract.esm.min.js`;
const PATHS = {
  workerPath: `${CDN}tesseract.js@7.0.0/dist/worker.min.js`,
  corePath: `${CDN}tesseract.js-core@7.0.0`, // le dossier : le lecteur y prend le moteur que ce processeur sait faire tourner
  langPath: `${CDN}@tesseract.js-data/fra@1.0.0/4.0.0_best_int`,
  cacheMethod: 'none', // sw.js le garde déjà ; sans quoi il ouvrirait sa propre base
};
const LOAD_MS = 120_000; // un réseau lent
const SCATTERED = 1.1; // en mots épars, les colonnes s'entremêlent : il faut nettement plus de texte pour le préférer
const LARGE_SIDE = 700; // px : une page réduite, pour ses grandes lettres
const LARGE_STROKE = 40;
const IDLE_MS = 60_000;
const READ_MS = 90_000; // un passage

const late = (promise, delay, message) => {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), delay); })]).finally(() => clearTimeout(timer));
};

let engine = null; // promesse du lecteur prêt
let listener = null; // avancement du passage en cours
let queue = Promise.resolve(); // une lecture à la fois : le lecteur n'a qu'un réglage
let idle = 0; // le lecteur rend sa mémoire quand plus rien n'est à lire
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
/** Rend la mémoire du lecteur. */
function closeReader() {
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
const breathe = () => new Promise((resolve) => { setTimeout(resolve); }); // l'écran reste vivant entre deux calculs
/** L'image du premier passage : l'encre seule, sans papier, ombre ni aplat. r : demi-largeur du plus gros trait gardé, en points. */
async function inkImage(source, dark, r) {
  const { width, height, data } = source;
  const ink = new Uint8Array(width * height);
  for (let rank = 0; rank < 3; rank += 1) {
    const channel = new Uint8Array(ink.length);
    for (let index = 0; index < ink.length; index += 1) channel[index] = dark ? 255 - data[index * 4 + rank] : data[index * 4 + rank];
    addInk(ink, channel, width, height, r);
    await breathe();
  }
  const grey = printed(ink, width, height, r);
  const image = new ImageData(width, height);
  for (let index = 0; index < grey.length; index += 1) image.data.set([grey[index], grey[index], grey[index], 255], index * 4);
  const canvas = canvasOf(width, height);
  canvas.getContext('2d').putImageData(image, 0, 0);
  return canvas;
}
/** La même page en petit : les lettres d'un grand titre y ont la taille d'un texte. */
async function largeImage(cut, dark) {
  const small = turned(cut, 0, LARGE_SIDE);
  return inkImage(small.getContext('2d').getImageData(0, 0, small.width, small.height), dark, LARGE_STROKE);
}
/** Hauteur d'une ligne, en part de la page : le titre est ce qui est écrit le plus gros. */
const heightOf = (words, height) => {
  const sizes = words.filter(({ confidence }) => confidence >= 60).map(({ bbox }) => bbox.y1 - bbox.y0).sort((a, b) => a - b);
  return (sizes[Math.floor(sizes.length / 2)] ?? 0) / height;
};
const linesIn = (blocks) => (blocks ?? []).flatMap(({ paragraphs }) => paragraphs.flatMap(({ lines }) => lines.map(({ words }) => words)));

/**
 * Lit une zone de la photo : l'encre seule (js/page-ink.js), relue en mots épars si le premier passage hésite, puis la photo telle quelle si rien
 * n'en sort. Le meilleur passage est gardé.
 * tours : quarts de tour ; zone : sur la photo tournée, null pour toute la page ; disposition : clé de LAYOUTS ; onStep(phrase).
 * titres : lire aussi les grandes lettres, que l'encre seule écarte comme des images (couverture, page de titre).
 * → { texte, lignes: [{ texte, taille }], confiance, passages, duree } (taille : part de la hauteur ; duree en millisecondes, chargement non compris).
 */
export function readPage(bitmap, options = {}) {
  clearTimeout(idle);
  const mine = queue.then(() => readNow(bitmap, options));
  queue = mine.catch(() => {}).then(() => {
    clearTimeout(idle);
    idle = setTimeout(closeReader, IDLE_MS);
  });
  return mine;
}
async function readNow(bitmap, { tours = 0, zone = null, disposition = DEFAULT_LAYOUT, titres = false, onStep = () => {} } = {}) {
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
  const spreads = Object.fromEntries(CHANNELS.map((name) => [name, spreadOf(counts[name])]));
  let best = null;
  let passages = 0;
  const recognize = async (image, layout) => {
    passages += 1;
    listener = ({ status, progress }) => { if (status === 'recognizing text') onStep(`Lecture, passage ${passages} : ${Math.round(progress * 100)} %`); };
    await worker.setParameters({ tessedit_pageseg_mode: LAYOUTS[layout].psm, preserve_interword_spaces: '0' });
    const { data } = await late(worker.recognize(image, {}, { text: true, blocks: true }), READ_MS, 'délai dépassé');
    const lines = linesIn(data.blocks);
    const lignes = lines.map((words) => ({ texte: sureLines([words]), taille: heightOf(words, image.height) })).filter(({ texte }) => texte);
    return { texte: sureLines(lines), lignes, confiance: data.confidence ?? 0, score: scoreOf(lines.flat()) };
  };
  const pass = async (image, layout) => {
    const read = await recognize(image, layout);
    if (!best || read.score > best.score * (layout === 'epars' ? SCATTERED : 1)) best = read;
  };
  const settled = (level) => best.texte && best.confiance >= level;
  try {
    onStep('Préparation de la page…');
    await breathe();
    const ink = await inkImage(source, spreads.gris.sombre, strokeOf(Math.min(page.width, page.height), width / sw));
    await pass(ink, disposition);
    if (!settled(GOOD_ENOUGH) && disposition !== 'epars') await pass(ink, 'epars');
    if (!settled(POOR)) {
      for (const plain of passesFor(spreads)) {
        await pass(imageOf(source, plain), disposition);
        if (settled(GOOD_ENOUGH)) break;
      }
    }
    if (titres) best = withTitles(best, await recognize(await largeImage(cut, spreads.gris.sombre), 'epars'));
  } catch (error) {
    console.warn('Lecture de la page :', error);
    closeReader(); // un lecteur en panne ne sert plus
    if (!best?.texte) throw new Error('La lecture a échoué. Entourez une zone plus petite, ou réessayez : la photo est gardée.');
  } finally {
    listener = null;
  }
  return { texte: best.texte, lignes: best.lignes, confiance: Math.round(best.confiance), passages, duree: Math.round(performance.now() - begun) };
}
