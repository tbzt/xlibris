// Vrai rapport largeur / hauteur des couvertures (S68). Le format de la catégorie sert en attendant l'image ; une fois vue,
// ses proportions sont retenues sur l'appareil : la fois suivante, rien ne bouge et rien n'est rogné.

import { contentRatio, isPadded } from './cover-url.js';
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

/**
 * Image de boutique entourée de blanc : ses proportions sont celles de la couverture, sans les marges ; object-fit la rogne à ce
 * rapport. Mesurée une fois sur une petite copie ; illisible (hors ligne), elle sera mesurée la fois suivante.
 */
const measuring = new Set();
const SIDE = 128; // px
function measurePadded(url) {
  if (read().has(url) || measuring.has(url)) return;
  measuring.add(url);
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = SIDE;
    canvas.height = Math.max(1, Math.round((SIDE * image.naturalHeight) / image.naturalWidth));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    keep(url, Math.round(contentRatio(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height) * 100) / 100);
  };
  image.onerror = () => measuring.delete(url);
  image.src = url;
}

let pending = 0;
/** Retient les proportions d'une image chargée (rien si elles sont déjà connues ou improbables) ; à relire par trueRatio. */
export function learnRatio(item, { naturalWidth, naturalHeight }) {
  if (!naturalWidth || !naturalHeight) return;
  if (isPadded(item.meta.couvertureUrl) && !item.manuel?.photoCouverture) {
    measurePadded(item.meta.couvertureUrl);
    return;
  }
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
