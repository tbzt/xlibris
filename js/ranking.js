// Classement des résultats d'une recherche par titre (S50), le même pour toutes les sources. Fonctions pures.
//
// Chaque source notait ses propres résultats sur sa propre échelle (BnF jusqu'à 0,6, Open Library jusqu'à 0,5) : le tri
// favorisait une source, pas un bon résultat. Et la gamme ne comptait pas : un supplément de « Shadowrun » qui ne porte
// pas ce mot dans son titre obtenait zéro.

import { normalize } from './search.js';

const wordsOf = (text) => normalize(String(text ?? '')).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const key = (text) => wordsOf(text).join(' ');

/**
 * Pertinence d'une fiche pour le texte cherché, de 0 à 1,5 : part des mots retrouvés (titre, auteurs, gamme, série,
 * éditeur, tome…) ; un titre exact gagne un demi-point, un titre qui porte tous les mots un quart.
 */
export function relevance({ meta }, text) {
  const words = wordsOf(text);
  if (!words.length) return 0;
  const { titre, sousTitre, titreOriginal, auteurs = [], serie, gamme, edition, collection, editeur, tome } = meta;
  const title = new Set(wordsOf([titre, sousTitre].filter(Boolean).join(' ')));
  const all = new Set(wordsOf([titre, sousTitre, titreOriginal, ...auteurs, serie, gamme, edition, collection, editeur, tome].filter(Boolean).join(' ')));
  // Un mot de quatre lettres ou plus peut n'être qu'un début (« cthulh ») ; un mot court doit être entier.
  const has = (set, word) => set.has(word) || (word.length >= 4 && [...set].some((other) => other.startsWith(word)));
  const share = words.filter((word) => has(all, word)).length / words.length;
  if (key(titre) === words.join(' ')) return share + 0.5;
  return share + (words.every((word) => has(title, word)) ? 0.25 : 0);
}

/**
 * Candidats de toutes les sources, du plus pertinent au moins pertinent. À égalité : l'ordre donné par chaque source,
 * les sources alternant (le premier de chacune, puis le deuxième…).
 */
export function rankCandidates(candidates, text) {
  const seen = new Map();
  return candidates
    .map((candidate) => {
      const place = seen.get(candidate.source) ?? 0;
      seen.set(candidate.source, place + 1);
      return { candidate, place, score: relevance(candidate.fields, text) };
    })
    .sort((a, b) => b.score - a.score || a.place - b.place)
    .map(({ candidate }) => candidate);
}
