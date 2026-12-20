// Genre d'un volume (S22) : roman, essai, poésie… pour les livres ; genre Discogs pour la musique. Fonctions pures.
//
// Livres, notices BnF (docs/samples/bnf-cadre-classement.txt) :
//   1. zone 686 $a, cadre de classement de la Bibliographie nationale française (liste officielle de la BnF) :
//      801 Poésie, 802 Théâtre, 803 Romans, 804 Essais littéraires, 809 Jeunesse, 920 Biographies… ;
//      les anciens codes (83, 823…), absents de la liste, sont ignorés ;
//   2. sinon, zone 105 $a (manuel UNIMARC, zone 105) : position 11 « genre littéraire », position 12 « biographie ».
//      La BnF code « a » (fiction) des textes littéraires en général (Les Fleurs du mal) : ce code seul ne dit rien.
// Musique : champs genre et style des résultats Discogs (docs/samples/discogs-search-*.json), en anglais comme chez Discogs.
// Le genre reste une saisie libre : ces listes ne sont que des propositions.

// Une bande dessinée (805) ou un jeu (793) ne reçoit pas de genre : son type le dit déjà.
import { isMusicType } from './catalog.js';
const CLASSIFICATION = {
  800: 'Critique littéraire', 801: 'Poésie', 802: 'Théâtre', 803: 'Roman', 804: 'Essai', 809: 'Jeunesse', 920: 'Biographie',
};
const NO_GENRE_CLASSES = ['793', '805'];
const LITERARY = { b: 'Théâtre', c: 'Essai', d: 'Humour', e: 'Lettres', f: 'Nouvelles', g: 'Poésie', h: 'Discours', i: 'Livret' };
const BIOGRAPHY = ['a', 'b', 'c'];

/** Genres proposés pour les livres, BD, comics et JdR (en plus de ceux déjà utilisés). */
export const BOOK_GENRES = [
  'Roman', 'Nouvelles', 'Poésie', 'Théâtre', 'Essai', 'Documentaire', 'Biographie', 'Jeunesse', 'Album jeunesse',
  'Humour', 'Critique littéraire', 'Pratique', 'Beau livre', 'Policier', 'Science-fiction', 'Fantasy',
];

/**
 * Genre d'après le cadre de classement (codes 686, dans l'ordre de la notice), ou null.
 * Les autres classes de la liste officielle (sciences, arts, histoire…) donnent « Documentaire ».
 */
export function genreFromClassification(codes = []) {
  for (const raw of codes) {
    const code = raw?.trim();
    if (!/^\d{3}$/.test(code)) continue; // ancien cadre (« 83 », « 1 ») : hors liste
    if (NO_GENRE_CLASSES.includes(code)) return null;
    if (CLASSIFICATION[code]) return CLASSIFICATION[code];
    if (code[0] !== '8') return 'Documentaire';
  }
  return null;
}

/**
 * Genre d'après le code 105 $a d'une notice UNIMARC, ou null. Une bande dessinée (« t » en nature du contenu)
 * n'en reçoit pas. « a » (fiction, posé sur la littérature en général), « y » et « z » ne disent rien d'utile.
 */
export function genreFromUnimarc(coded) {
  if (typeof coded !== 'string' || coded.length < 12) return null;
  if (coded.slice(4, 8).includes('t')) return null;
  const literary = LITERARY[coded[11]];
  if (literary) return literary;
  return BIOGRAPHY.includes(coded[12]) ? 'Biographie' : null;
}

/** Genre d'une notice BnF : cadre de classement d'abord, zone 105 ensuite. */
export function genreFromBnf({ classification, coded }) {
  const fromClass = genreFromClassification(classification);
  if (fromClass) return fromClass;
  // Une BD ou un jeu classé comme tel : pas de genre, même si la zone 105 en propose un.
  if ((classification ?? []).some((code) => NO_GENRE_CLASSES.includes(code?.trim()))) return null;
  return genreFromUnimarc(coded);
}

/** Genre (le premier, le plus large : « Electronic », « Rock ») et styles d'un résultat Discogs. */
export function genreFromDiscogs(result) {
  const genre = result?.genre?.find((value) => typeof value === 'string' && value.trim()) ?? null;
  const styles = [...new Set((result?.style ?? []).filter((value) => typeof value === 'string' && value.trim()))];
  return { genre, styles: styles.length ? styles : null };
}

/** Genres déjà utilisés dans la collection, puis les propositions, sans doublon (casse ignorée), pour un type. */
export function genreSuggestions(items, type) {
  const music = isMusicType(type);
  const used = items.filter((item) => isMusicType(item.type) === music)
    .map(({ meta }) => meta?.genre?.trim()).filter(Boolean);
  const seen = new Set();
  return [...used, ...(music ? [] : BOOK_GENRES)].filter((value) => {
    const key = value.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
