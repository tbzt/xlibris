// Mode Vérifier par titre (S20) : réponse tirée de la copie locale, sur toutes les bibliothèques. Fonctions pures.
//
// « cartographe 3 » ou « cartographe t3 » : les mots cherchent la série ou le titre, le nombre le tome.
// La réponse donne aussi l'état de la série : tomes possédés, en wishlist, manquants.

import { verdictAcross } from './libraries.js';
import { filterItems, normalize } from './search.js';
import { seriesHoldings, tomeNumber } from './series.js';

const TOME_WORD = /^(?:t|tome)\.?$/;

/** Sépare le texte cherché : { words (texte), tome (nombre ou null) }. */
export function parseTitleQuery(text) {
  const raw = normalize(text).split(/\s+/).filter(Boolean);
  let tome = null;
  const words = [];
  for (const word of raw) {
    if (TOME_WORD.test(word)) continue;
    const number = /^(?:t(?:ome)?\.?)?\d{1,3}$/.test(word) ? tomeNumber(word) : null;
    if (number != null && tome == null) tome = number;
    else words.push(word);
  }
  return { words, tome };
}

/**
 * Verdict par titre. groups : [{ library, items }], la bibliothèque affichée en premier.
 * Retour : verdict (comme pour un code) + series (état des séries reconnues) + total (volumes trouvés).
 */
export function verdictByTitle(groups, text) {
  const { words, tome } = parseTitleQuery(text);
  if (!words.length) return { kind: 'invalide', text: 'Indiquez au moins un mot du titre.', found: [], series: [], total: 0 };
  const query = words.join(' ');
  // Avec un numéro : le tome de ce numéro, ou un titre qui contient ce nombre (« Les 4 filles… »).
  const matchesOf = (items) => {
    const candidates = filterItems(items, { query });
    if (tome == null) return candidates;
    const literal = new Set(filterItems(items, { query: normalize(text) }));
    return candidates.filter((item) => tomeNumber(item.meta.tome) === tome || literal.has(item));
  };
  const verdict = verdictAcross(groups, matchesOf);
  const all = groups.flatMap(({ items }) => items);
  const series = seriesHoldings(all, filterItems(all, { query }));
  return { ...verdict, series, total: verdict.found.length, tome };
}
