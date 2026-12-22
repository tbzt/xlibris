// Vrai rapport largeur / hauteur des couvertures (S68). Le format de la catégorie sert en attendant l'image ; une fois vue,
// ses proportions sont retenues sur l'appareil : la fois suivante, rien ne bouge et rien n'est rogné.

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

let pending = 0;
/** Retient les proportions d'une image chargée (rien si elles sont déjà connues ou improbables) ; à relire par trueRatio. */
export function learnRatio(item, { naturalWidth, naturalHeight }) {
  if (!naturalWidth || !naturalHeight) return;
  const ratio = Math.round((naturalWidth / naturalHeight) * 100) / 100;
  const key = keyOf(item);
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
