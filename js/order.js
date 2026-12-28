// Classement (S138) : l'ordre des volumes au sein d'une catégorie, le même sur l'étagère, au mur et au Catalogue. Fonctions pures.
//
// Comme chez un libraire : les livres (romans, essais, poésie…) au nom de famille de l'auteur, puis série ou titre ; les BD, comics, mangas et
// livres-jeux à la série, ou au titre d'un volume seul ; les jeux de rôle à la gamme, puis à l'édition ; les disques à l'artiste, puis à
// l'année ; le reste au titre. Un article en tête ne compte jamais : « La Horde du Contrevent » se cherche à H.

import { categoryOf, isMusicType } from './catalog.js';

const collator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
const plain = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
/** Signatures qui ne nomment personne : le volume se range à son titre. */
export const NOBODY = new Set(['collectif', 'anonyme', 'divers', 'various', 'various artists', 'staff', 'inconnu', 'auteurs divers']);

/**
 * Nom de classement d'un artiste : sans article en tête (The Beatles → Beatles, Les Rita Mitsouko → Rita Mitsouko),
 * comme chez un disquaire. Prénom et nom gardés dans l'ordre donné par la source (aucune règle sûre pour les inverser).
 */
export const artistSortName = (name = '') => name.trim().replace(/^(?:(?:the|les|le|la)\s+|l['’]\s*)(?=\S)/i, '').trim() || name;

const ARTICLE = /^(?:(?:les|le|la|une|un|the)\s+|l['’]\s*)(?=\S)/i;
/** Titre de classement : sans guillemets ni article en tête. « A » et « An » ne sont des articles que pour un volume en anglais. */
export function filingTitle(title, langue) {
  const text = String(title ?? '').trim().replace(/^[^\p{L}\p{N}]+/u, '');
  return text.replace(ARTICLE, '').replace(/^en/i.test(langue ?? '') ? /^an?\s+(?=\S)/i : /^$/, '').trim() || String(title ?? '').trim();
}

// Particules qui ouvrent un nom de famille : « Ursula K. Le Guin » se range à L, « Honoré de Balzac » à B, « Joachim du Bellay » à D.
const JOINED = new Set(['le', 'la', 'du', 'des', 'van', 'von', 'mac', 'mc', 'saint', 'del', 'della', 'di', 'da']);
/** Coupe un nom de personne : { prenom, famille }. « Gibson, William » est déjà coupé. Un nom d'un seul mot, ou d'artiste, reste entier. */
export function splitPerson(name, whole = false) {
  const [last, first, more] = String(name).split(',').map((part) => part.trim());
  if (!whole && last && first && more === undefined) return { prenom: first, famille: last };
  const parts = String(name).trim().split(/\s+/);
  if (whole || parts.length < 2) return { prenom: '', famille: parts.join(' ') };
  let at = parts.length - 1;
  const end = at > 1 && /^(?:jr|sr)\.?$/i.test(parts[at]) ? at : parts.length; // « Kurt Vonnegut Jr. » : le suffixe suit le prénom
  if (end < parts.length) at -= 1;
  while (at > 1 && JOINED.has(plain(parts[at - 1]))) at -= 1;
  return { prenom: [...parts.slice(0, at), ...parts.slice(end)].join(' '), famille: parts.slice(at, end).join(' ') };
}

/** Auteur qui range un livre : { famille, prenom }, ou null (collectif, anonyme, sans auteur). */
export function authorOf({ meta }) {
  const name = meta?.auteurs?.find((nom) => nom?.trim());
  return name && !NOBODY.has(plain(name)) ? splitPerson(name) : null;
}

const ROMAN = { i: 1, v: 5, x: 10, l: 50, c: 100 };
/** Rang d'un tome : « 3 », « T. 3 », « III » ; Infinity sans numéro ou pour un hors-série, rangé après les tomes numérotés. */
function tomeRank(tome) {
  const text = plain(tome).replace(/^(?:tome|volume|vol\.?|t\.?|n°|#)\s*(?=[\divxlc])/, '');
  if (/^\d/.test(text)) return parseFloat(text.replace(',', '.'));
  if (!/^[ivxlc]+$/.test(text)) return Infinity;
  return [...text].reduce((sum, letter, index) => sum + (ROMAN[letter] < ROMAN[text[index + 1]] ? -ROMAN[letter] : ROMAN[letter]), 0);
}

const byAuthor = ({ type }) => type === 'livre';
const seriesKey = (item) => (byAuthor(item) && item.meta.serie?.trim() ? plain(item.meta.serie) : null);
const authorKey = (head) => (head ? plain(`${head.famille}|${head.prenom}`) : '');

/** Une série de livres reste entière, au nom de l'auteur qui en a signé le plus de volumes : Map série → { head, mixed }. */
function seriesHeads(items) {
  const votes = new Map();
  for (const item of items) {
    const serie = seriesKey(item);
    if (!serie) continue;
    if (!votes.has(serie)) votes.set(serie, new Map());
    const head = authorOf(item);
    const vote = votes.get(serie).get(authorKey(head)) ?? { head, count: 0 };
    votes.get(serie).set(authorKey(head), { head: vote.head, count: vote.count + 1 });
  }
  return new Map([...votes].map(([serie, found]) => {
    const known = [...found].filter(([, { head }]) => head).sort(([a, x], [b, y]) => y.count - x.count || collator.compare(a, b));
    return [serie, { head: known[0]?.[1].head ?? null, mixed: known.length > 1 }];
  }));
}

/** Ce qui range un volume : { nom, tete, mixed, key }. nom : ce dont la première lettre compte ; tete : l'auteur retenu, livres seulement. */
function filing(item, heads) {
  const { type, meta } = item;
  const { rank } = categoryOf(item);
  const titre = filingTitle(meta.titre, meta.langue);
  const annee = meta.annee ?? 9999;
  if (isMusicType(type)) {
    const artist = artistSortName(meta.auteurs?.[0] ?? '');
    return { nom: artist || titre, tete: null, mixed: false, key: [rank, artist ? 0 : 1, artist, annee, meta.titre ?? ''] };
  }
  const { head = authorOf(item), mixed = false } = heads?.get(seriesKey(item)) ?? {};
  const tete = byAuthor(item) ? head : null;
  const serie = meta.serie?.trim();
  const gamme = meta.gamme?.trim();
  const range = Boolean(gamme && (type === 'jdr' || !serie)); // rangé par gamme : l'édition d'abord (demande de l'utilisateur, 2026-12-21)
  const group = range ? filingTitle(gamme) : serie ? filingTitle(serie) : titre;
  const nom = tete ? tete.famille.replace(/^d['’]\s*(?=\S)/i, '') : group;
  const edition = meta.edition?.trim() ?? '';
  const tome = [tomeRank(meta.tome), plain(meta.tome)];
  const within = range ? [edition ? 0 : 1, edition, serie ? filingTitle(serie) : '', ...tome] : [...tome, edition ? 0 : 1, edition, ''];
  return { nom, tete, mixed, key: [rank, 0, nom, tete?.prenom ?? '', group, range ? 0 : 1, ...within, annee, titre] };
}

function compareKeys(a, b) {
  for (let index = 0; index < Math.min(a.length, b.length); index += 1) {
    const [x, y] = [a[index], b[index]];
    const order = typeof x === 'number' && typeof y === 'number' ? (x === y ? 0 : x < y ? -1 : 1) : collator.compare(String(x), String(y));
    if (order) return order;
  }
  return 0;
}

/** Deux volumes, sans rien savoir des autres. Pour une liste entière : sortItems, qui garde une série de livres réunie. */
export const compareItems = (a, b) => compareKeys(filing(a).key, filing(b).key);

/** Map volume → ce qui le range, parmi ceux-ci. */
export function filingOf(items) {
  const heads = seriesHeads(items);
  return new Map(items.map((item) => [item, filing(item, heads)]));
}

/** Copie rangée. */
export function sortItems(items) {
  const files = filingOf(items);
  return [...items].sort((a, b) => compareKeys(files.get(a).key, files.get(b).key));
}

/** Lettre d'un nom de classement ; « # » pour un chiffre ou un signe. */
export const letterOfName = (nom) => { const first = plain(nom).charAt(0).toUpperCase(); return /[A-Z]/.test(first) ? first : '#'; };
