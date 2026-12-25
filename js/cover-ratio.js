// Vrai rapport largeur / hauteur des couvertures (S68). Le format de la catégorie sert en attendant l'image ; une fois vue,
// ses proportions sont retenues sur l'appareil : la fois suivante, rien ne bouge et rien n'est rogné.

import { boxRatio, contentBox, isPadded } from './cover-url.js';
import { coverRatio } from './spine.js';

const KEY = 'bibliotheque.formats';
const MAX = 4000;
const [NARROW, WIDE] = [0.45, 1.6]; // au-delà : bandeau ou image fautive, on garde le format de la catégorie

let known = null;
function read() {
  if (known) return known;
  try {
    known = new Map(Object.entries(JSON.parse(localStorage.getItem(KEY)) ?? {}));
  } catch {
    known = new Map();
  }
  return known;
}

const keyOf = (item) => (item.manuel?.photoCouverture ? `photo:${item.id}` : item.meta.couvertureUrl ?? '');

export function trueRatio(item) {
  const ratio = Number(read().get(keyOf(item)));
  return ratio >= NARROW && ratio <= WIDE ? ratio : coverRatio(item);
}

// --- Images de boutique entourées de blanc (Philibert) : la couverture seule est montrée ---

const BOX_KEY = 'bibliotheque.marges'; // { adresse: [haut, droite, bas, gauche] en %, ou [] }
const SIDE = 512; // px, copie mesurée
const canCrop = () => globalThis.CSS?.supports?.('object-view-box', 'inset(1%)') ?? false; // absent de Firefox : seul le rapport y rogne, au centre
let boxes = null;
function readBoxes() {
  if (boxes) return boxes;
  try {
    boxes = new Map(Object.entries(JSON.parse(localStorage.getItem(BOX_KEY)) ?? {}));
  } catch {
    boxes = new Map();
  }
  return boxes;
}

const measuring = new Map(); // adresse → promesse
/** Mesure une image, une fois pour toutes ; rejetée hors ligne : elle sera mesurée la fois suivante. */
function measure(url, remember) {
  if (!measuring.has(url)) {
    measuring.set(url, new Promise((resolve, reject) => {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => {
        const [width, height] = [SIDE, Math.max(1, Math.round((SIDE * image.naturalHeight) / image.naturalWidth))];
        const canvas = Object.assign(document.createElement('canvas'), { width, height });
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.drawImage(image, 0, 0, width, height);
        let box = contentBox(context.getImageData(0, 0, width, height).data, width, height);
        let ratio = boxRatio(box, width, height);
        if (ratio < NARROW || ratio > WIDE) [box, ratio] = [null, width / height];
        const known = readBoxes();
        known.set(url, box ? [box.top, box.right, box.bottom, box.left].map((part) => Math.round(part * 1000) / 10) : []);
        while (known.size > MAX) known.delete(known.keys().next().value);
        if (!remember) return resolve();
        try {
          localStorage.setItem(BOX_KEY, JSON.stringify(Object.fromEntries(known)));
        } catch { /* stockage plein : mesurée de nouveau à la prochaine ouverture */ }
        keep(url, Math.round(ratio * 100) / 100);
        resolve();
      };
      image.onerror = () => {
        measuring.delete(url);
        reject(new Error('image illisible'));
      };
      image.src = url;
    }));
  }
  return measuring.get(url);
}

/**
 * Montre la couverture sans le blanc qui l'entoure. Déjà mesurée : aussitôt ; sinon après chargement, et l'image émet « measured »
 * pour que la vue reprenne ses proportions (trueRatio). remember : false sur la page publique, qui ne garde rien chez le visiteur.
 */
export function cropPadding(image, url, { remember = true } = {}) {
  if (!isPadded(url)) return;
  const apply = () => {
    const box = readBoxes().get(url);
    if (box?.length && canCrop()) image.style.setProperty('object-view-box', `inset(${box.map((part) => `${part}%`).join(' ')})`);
  };
  if (readBoxes().has(url)) {
    apply();
    return;
  }
  image.addEventListener('load', () => {
    measure(url, remember).then(() => {
      apply();
      image.dispatchEvent(new Event('measured'));
    }).catch(() => {});
  }, { once: true });
}

let pending = 0;
/** Retient les proportions d'une image chargée (rien si elles sont déjà connues ou improbables) ; à relire par trueRatio. */
export function learnRatio(item, { naturalWidth, naturalHeight }) {
  if (!naturalWidth || !naturalHeight) return;
  if (isPadded(item.meta.couvertureUrl) && !item.manuel?.photoCouverture) return; // mesurée sans ses marges (cropPadding)
  const ratio = Math.round((naturalWidth / naturalHeight) * 100) / 100;
  keep(keyOf(item), ratio);
}

function keep(key, ratio) {
  if (!key || ratio < NARROW || ratio > WIDE || Number(read().get(key)) === ratio) return;
  known.delete(key);
  known.set(key, ratio);
  while (known.size > MAX) known.delete(known.keys().next().value); // les plus anciennes
  clearTimeout(pending);
  pending = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(known)));
    } catch { /* stockage plein ou refusé : elles seront relues */ }
  }, 500);
}
