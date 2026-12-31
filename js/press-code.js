// Le code-barres de presse (S171, docs/brief-magazines.md § 4). Fonctions pures.
//
//   378 15488 0595 7  +  03370      presse française (378, parfois 379) : titre, prix, clé, puis l'extension imprimée à droite
//   977 0243132 00 4  +  58         presse étrangère : ISSN sans sa clé, variante, clé ; pas de prix
//
// L'EAN vaut pour un titre à un prix, jamais pour un numéro. Le numéro est dans l'extension : ses quatre premiers chiffres sur le seul
// exemple mesuré (0337 puis 0) ; ailleurs ils peuvent porter une date. L'application propose donc, et retient par titre ce que vous confirmez.

import { cleanCode, isPeriodical, isValidEan13 } from './isbn.js';
import { cleanIssue, isMagazine, issueNumber, periodYear } from './issues.js';

/** « 3781548805957 03370 », collés ou non → { ean, extension: '03370' | null } ; null si ce n'est pas un code de presse valable. */
export function splitPress(input) {
  const text = String(input ?? '').trim();
  if (!/^[\d\s-]+$/.test(text)) return null;
  const digits = text.replace(/\D/g, '');
  const ean = digits.slice(0, 13);
  if (![13, 15, 18].includes(digits.length) || !isPeriodical(ean) || !isValidEan13(ean)) return null;
  return { ean, extension: digits.slice(13) || null };
}
/** Le code et son extension, tels qu'ils s'écrivent dans le champ. */
export const joinPress = ({ ean, extension }) => [ean, extension].filter(Boolean).join(' ');

/** Clé d'un ISSN, d'après ses sept premiers chiffres : « 0243132 » → « 0243-1327 ». */
export function issnOf(seven) {
  const check = (11 - ([...seven].reduce((sum, digit, index) => sum + Number(digit) * (8 - index), 0) % 11)) % 11;
  return `${seven.slice(0, 4)}-${seven.slice(4)}${check === 10 ? 'X' : check}`;
}

/**
 * Ce que porte le code : { ean, extension, cle, titre, prix, issn, numero } ; null si ce n'est pas un code de presse. cle : ce qui désigne le
 * titre quel que soit le prix. numero : une lecture de l'extension, à confirmer (readIssue).
 */
export function parsePress(input, addOn = null) {
  const split = splitPress(addOn ? `${input} ${addOn}` : input);
  if (!split) return null;
  const { ean, extension } = split;
  const foreign = ean.startsWith('977');
  const issn = foreign ? issnOf(ean.slice(3, 10)) : null;
  const numero = extension ? Number(extension.slice(0, 4)) || null : null;
  return { ean, extension, cle: issn ?? ean.slice(0, 8), titre: foreign ? null : ean.slice(3, 8), prix: foreign ? null : Number(ean.slice(8, 12)) / 100 || null, issn, numero };
}

/** Extension lue par zxing-wasm, qui la donne à part et la colle aussi au code ; null si elle n'a pas été lue. */
export function addOnOf(results, ean) {
  for (const { text = '', extra = '' } of results) {
    if (!text.startsWith(ean)) continue;
    let read = '';
    try { read = JSON.parse(extra || '{}').EanAddOn ?? ''; } catch { /* forme inconnue : le texte suffit */ }
    const extension = cleanCode(read || text.slice(13));
    if (/^(\d{2}|\d{5})$/.test(extension)) return extension;
  }
  return null;
}

/** Plusieurs codes à l'image (étiquette de médiathèque) : celui de la presse d'abord, sinon le premier. */
export const preferPress = (codes, valueOf = (code) => code) => codes.find((code) => isPeriodical(valueOf(code))) ?? codes[0] ?? null;

/** Titres connus que désigne ce code : appris (fiche de titre), même ISSN, ou porté par un numéro déjà en bibliothèque. */
export const titlesForPress = (known, press) => known.filter(({ fiche, volumes }) => fiche?.codes?.includes(press.cle)
  || (press.issn && fiche?.issn === press.issn) || volumes.some(({ ids }) => parsePress(ids?.ean)?.cle === press.cle));

const FAR = 200;
/** Trop loin de vos numéros, ou de ceux de la BnF, pour être cru sans demander : [premier, dernier] connus, ou null. */
function farFrom(numero, volumes, fiche) {
  const own = volumes.map(({ meta }) => issueNumber(meta.tome)).filter((n) => n != null);
  const [first, last] = own.length ? [Math.min(...own), Math.max(...own)] : [fiche?.premier ?? null, fiche?.dernier ?? null];
  return first != null && last != null && (numero < first - FAR || numero > last + FAR) ? [first, last] : null;
}

/**
 * Le numéro que l'on peut proposer. volumes, fiche : ce que l'on sait du titre choisi. Retour : { numero } à écrire dans le champ, null sinon ;
 * sur : cette lecture a déjà été confirmée pour ce titre ; loin : [premier, dernier] ; muet : l'extension de ce titre ne dit pas le numéro.
 */
export function readIssue(press, { volumes = [], fiche = null } = {}) {
  if (press.numero == null) return { numero: null, sur: false };
  if (fiche?.extension === 'autre') return { numero: null, sur: false, muet: true };
  const loin = farFrom(press.numero, volumes, fiche);
  return loin ? { numero: null, sur: false, loin } : { numero: press.numero, sur: fiche?.extension === 'numero' };
}

/**
 * Prix du code, en euros. sur : on sait que le numéro est postérieur aux francs (parution après 2001, ou numéro qui suit un numéro du même
 * titre dans ce cas) ; sinon il se propose sans se remplir. null : le code n'en porte pas.
 */
export function readPrice(press, { volumes = [], numero = null, parution = '' } = {}) {
  if (press.prix == null) return null;
  const year = periodYear(parution);
  const n = issueNumber(numero);
  const inEuros = ({ meta }) => meta.annee > 2001 || (!meta.annee && meta.prixInitial?.source === 'code-barres');
  const sur = year ? year > 2001 : n != null && volumes.some((item) => issueNumber(item.meta.tome) != null && issueNumber(item.meta.tome) <= n && inEuros(item));
  return { prix: press.prix, sur };
}

/**
 * Ce que ce numéro confirmé apprend sur le titre, à garder dans sa fiche : { codes: [cle], extension }, sans ce qui est déjà su. Une lecture
 * déjà confirmée ne se perd pas pour un numéro à part ; un hors-série n'apprend rien sur l'extension.
 */
export function pressMemory(press, tome, fiche = null) {
  const codes = fiche?.codes?.includes(press.cle) ? {} : { codes: [press.cle] };
  const n = issueNumber(tome);
  if (press.numero == null || n == null) return codes;
  const last = Number(cleanIssue(tome).split('-').at(-1));
  const extension = press.numero >= n && press.numero <= last ? 'numero' : fiche?.extension ?? 'autre';
  return { ...codes, ...(extension !== fiche?.extension ? { extension } : {}) };
}

/** Les numéros de ce titre portant ce code, quand on ne sait pas lequel on tient. */
export const samePressTitle = (items, press) => items.filter((item) => isMagazine(item) && parsePress(item.ids?.ean)?.cle === press.cle);
