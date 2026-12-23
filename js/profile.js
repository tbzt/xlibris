// Ex-libris (S78, S80) : la marque du propriétaire collée dans un livre, en guise d'avatar. Composé dans js/exlibris.js ; jamais de
// photo. Vu des membres de ses bibliothèques. Fonctions pures.

import { DEVICE_MAX, FRAMES, LETTERINGS, MOTIFS, ORNAMENTS, PAPERS } from './exlibris.js';

export { MOTIFS };
export const PROFILE_NAME_MAX = 40;
export const COLORS = ['Bordeaux', 'Sapin', 'Bleu nuit', 'Ocre', 'Prune', 'Ardoise', 'Terre', 'Pétrole'];
/** Couleur stable d'une personne qui n'a rien choisi. */
const colorOf = (text) => [...text].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)) % 9973, 7) % COLORS.length;

const oneOf = (choices, value, fallback) => (Object.hasOwn(choices, value ?? '') ? value : fallback);

/** Ex-libris lisible : { nom, motif, couleur, cadre, ornement, lettrage, papier, devise }, complété par des valeurs stables. */
export function cleanProfile(raw, name = '') {
  const nom = (typeof raw?.nom === 'string' ? raw.nom : '').replace(/\s+/g, ' ').trim().slice(0, PROFILE_NAME_MAX) || name;
  const from = raw?.exlibris ?? raw;
  return {
    nom,
    motif: oneOf(MOTIFS, from?.motif, 'livre'),
    couleur: Number.isInteger(from?.couleur) && from.couleur >= 0 && from.couleur < COLORS.length ? from.couleur : colorOf(nom),
    cadre: oneOf(FRAMES, from?.cadre, 'double'),
    ornement: oneOf(ORNAMENTS, from?.ornement, 'losange'),
    lettrage: oneOf(LETTERINGS, from?.lettrage, 'elzevir'),
    papier: oneOf(PAPERS, from?.papier, 'teinte'),
    devise: (typeof from?.devise === 'string' ? from.devise : '').replace(/\s+/g, ' ').trim().slice(0, DEVICE_MAX),
  };
}

/** « Camille Dupont » → « CD » ; deux lettres au plus. */
export function initials(name) {
  const words = String(name ?? '').split(/[\s\-'’]+/).filter((word) => /\p{L}/u.test(word));
  return [words[0], words.length > 1 ? words.at(-1) : ''].map((word) => (word ?? '').match(/\p{L}/u)?.[0] ?? '').join('').toLocaleUpperCase('fr');
}
