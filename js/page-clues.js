// Ce qu'une page lue en photo semble dire (S178) : quel magazine, quel numéro, quelle date ; ou le titre, l'auteur, l'éditeur et l'année d'un
// livre. Des propositions, jamais des valeurs écrites seules. Fonctions pures.
//
// lignes : [{ texte, taille }] rendues par js/ocr.js, taille en part de la hauteur de la page ; un texte corrigé à la main n'a plus de tailles.

import { cleanIssue, parsePeriod } from './issues.js';
import { findCodes, linesOf, pressLine, valueFor } from './page-text.js';
import { matchPeriodicals, plainName } from './periodicals.js';

export const PAGE_LINES = 12; // au-delà, c'est une page à lire, pas une couverture
const LARGE = 0.06; // un titre de couverture tient au moins cette part de la hauteur
const MAX_LINES = 5;

const lettersIn = (text) => text.match(/\p{L}/gu)?.length ?? 0;
const holds = (plain, name) => Boolean(name) && ` ${plain} `.includes(` ${name} `);
/** Les lignes de ce texte, avec la taille mesurée de celles qui n'ont pas été corrigées. */
export function sizedLines(texte, lignes = []) {
  const sizes = new Map((lignes ?? []).map((ligne) => [ligne.texte, ligne.taille]));
  return linesOf(texte).map((line) => ({ texte: line, taille: sizes.get(line) ?? 0 }));
}

// --- Un magazine ---

const MONTH = 'janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre';
const YEAR = '(?:19|20)\\d\\d';
const PERIOD = new RegExp(`(?<!\\p{L})(${MONTH})(?:\\s*(?:[-–/]|et)\\s*(${MONTH}))?\\s*[-–/,]?\\s*(${YEAR})(?!\\d)`, 'iu');
const SEASON = new RegExp(`(?<!\\p{L})(?:printemps|[ée]t[ée]|automne|hiver)\\s*[-–/]?\\s*(${YEAR})(?!\\d)`, 'iu');
const PRINTED = /imprim|d[ée]p[ôo]t|commission|copyright|©|abonnement|valable/i; // la date d'autre chose que du numéro

/** Parution écrite sur la page, dans la forme gardée : « juillet-août 2024 » ; « été 2024 » ne donne que l'année. '' sinon. */
export function periodIn(texte) {
  const lines = linesOf(texte).filter((line) => !PRINTED.test(line));
  for (const line of lines) {
    const match = line.match(PERIOD);
    if (match) return parsePeriod(`${match[1]}${match[2] ? `-${match[2]}` : ''} ${match[3]}`) || '';
  }
  return lines.map((line) => line.match(SEASON)?.[1]).find(Boolean) ?? '';
}

const ISSUE = /(?<![\p{L}\d])((?:hors[\s-]?s[ée]rie|h\.?\s?s\.?)\s*(?:n\s*[°º]|#)?\s*\d{1,3}|(?:n\s*[°ºo]s?\.?|num[ée]ro|n(?=\d)|#)\s*\d{1,4}(?:\s*[-–/]\s*\d{1,4})?)(?!\d)/giu;
const OTHER = /(?<!\p{L})(?:dans|prochain|suivant|pr[ée]c[ée]dent|paritaire|voir|cf|page|tome|t[ée]l)(?!\p{L})/iu; // « Dans Casus Belli n° 49 » : le suivant

/**
 * Numéro écrit sur la page : à côté du titre du magazine (nom), ou seul sur sa ligne avec la date. Une rubrique (« EN DIRECT #7 ») n'en est pas un,
 * ni le numéro annoncé pour le mois prochain. '' si rien n'est clair, ou si deux numéros se contredisent.
 */
export function issueIn(texte, nom = '') {
  const name = plainName(nom);
  const near = new Set();
  const alone = new Set();
  for (const line of linesOf(texte)) {
    if (OTHER.test(line)) continue;
    for (const match of line.matchAll(ISSUE)) {
      const numero = cleanIssue(match[1].replace(/^n\s*[°ºo]?s?\.?\s*(?=\d)/i, 'n° '));
      const rest = plainName(line.replace(match[0], ' ').replace(PERIOD, ' ').replace(SEASON, ' '));
      if (holds(rest, name)) near.add(numero);
      else if (lettersIn(rest) < 3) alone.add(numero);
    }
  }
  const found = near.size ? near : alone;
  return found.size === 1 ? [...found][0] : '';
}

/**
 * Le magazine dont parle la page, parmi les titres connus : son ISSN, son nom entier, ou son nom en grandes lettres même coupé (« casus »). Un nom
 * d'un seul mot (« Spirou ») ne compte que seul sur sa ligne : on le cite partout. → titres connus, le plus sûr d'abord.
 */
export function magazinesIn(texte, lignes, known) {
  const { issn } = findCodes(texte);
  const byCode = known.filter(({ fiche }) => fiche?.issn && issn.includes(fiche.issn));
  if (byCode.length) return byCode;
  const lines = sizedLines(texte, lignes).map((line) => ({ ...line, plain: plainName(line.texte.replace(ISSUE, ' ').replace(PERIOD, ' ').replace(SEASON, ' ')) }));
  const named = known.filter(({ nom }) => {
    const name = plainName(nom);
    return name.includes(' ') ? lines.some(({ plain }) => holds(plain, name)) : name.length > 2 && lines.some(({ plain }) => plain === name);
  }).sort((a, b) => plainName(b.nom).length - plainName(a.nom).length);
  if (named.length) return named.filter(({ nom }) => !named.some((other) => other.nom !== nom && plainName(other.nom).startsWith(`${plainName(nom)} `)));
  const [top] = lines.filter(({ taille, plain }) => taille >= LARGE && lettersIn(plain) >= 4).sort((a, b) => b.taille - a.taille);
  return top ? matchPeriodicals(known, top.plain) : [];
}

/** Ce qu'une page dit d'un magazine : { titres, numero, parution, presse, sommaire }. presse : la ligne imprimée près du code (js/page-text.js) ;
 * sommaire : la page s'annonce comme tel, même sans nommer son magazine. */
export function magazineClues(texte, lignes, known, nom = '') {
  const titres = nom ? known.filter((entry) => plainName(entry.nom) === plainName(nom)) : magazinesIn(texte, lignes, known);
  const presse = pressLine(texte);
  const numero = presse ? String(presse.numero) : issueIn(texte, nom || titres[0]?.nom);
  return { titres, numero, parution: periodIn(texte), presse, sommaire: linesOf(texte).some((line) => /^(?:au )?sommaire(?: du numero)?$/.test(plainName(line))) };
}

// --- Un livre ---

/** Noms déjà écrits dans la bibliothèque : { auteurs, editeurs }, comparables. À calculer une fois par lecture. */
export function knownNames(items) {
  const auteurs = new Map();
  const editeurs = new Map();
  const add = (map, name, enough) => { const plain = plainName(name); if (enough(plain) && !map.has(plain)) map.set(plain, String(name).trim()); };
  for (const { type, meta } of items) {
    if (type === 'magazine') continue;
    for (const name of [meta?.auteurs ?? []].flat()) add(auteurs, name, (plain) => plain.includes(' '));
    if (meta?.editeur) add(editeurs, meta.editeur, (plain) => plain.length >= 4);
  }
  return { auteurs, editeurs };
}

const DEPOSIT = /d[ée]p[ôo]t\s+l[ée]gal/i;
const RIGHTS = /©|\(c\)|copyright/i;
const yearsIn = (line) => [...line.matchAll(/(?<!\d)((?:19|20)\d\d)(?!\d)/g)].map(([, year]) => Number(year));
/** Année d'édition : le dépôt légal ; à défaut le dernier copyright, celui de l'original venant avant celui de la traduction. '' sinon. */
function yearIn(lines, today) {
  const max = Number(today.slice(0, 4)) + 1;
  const of = (pattern) => lines.flatMap((line, index) => (pattern.test(line) ? yearsIn(line).concat(yearsIn(line).length ? [] : yearsIn(lines[index + 1] ?? '')) : [])).filter((year) => year <= max);
  const deposit = of(DEPOSIT);
  const rights = deposit.length ? deposit : of(RIGHTS);
  return rights.length ? String(Math.max(...rights)) : '';
}

const HOUSE = /^(?:[ée]ditions|les [ée]ditions)\s+\p{L}|\p{L}\s+(?:[ée]ditions|[ée]diteur)$/iu;
function publisherIn(lines, editeurs) {
  const plains = lines.map((line) => plainName(line));
  const found = [...editeurs].filter(([plain]) => plains.some((line) => line === plain || (plain.includes(' ') ? holds(line, plain) : holds(line, `editions ${plain}`) || holds(line, `${plain} editions`))))
    .sort((a, b) => b[0].length - a[0].length)[0];
  return found?.[1] ?? lines.find((line) => line.length <= 40 && HOUSE.test(line) && !RIGHTS.test(line)) ?? '';
}
function authorsIn(lines, auteurs) {
  const plains = lines.map((line) => plainName(line));
  const found = [...auteurs].filter(([plain]) => plains.some((line) => holds(line, plain))).map(([, name]) => name);
  if (found.length) return found.length <= 4 ? found : []; // une liste d'auteurs : le catalogue de l'éditeur, pas ce livre
  const by = lines.map((line) => line.match(/^(?:par|un roman de|roman de|sc[ée]nario(?: de)?\s*:?|textes? de)\s+(\p{Lu}[\p{L}.'’-]*(?:\s+\p{Lu}[\p{L}.'’-]*){1,3})$/iu)?.[1]).find(Boolean);
  return by ? [by] : [];
}

const NOISE = /isbn|issn|https?:|www\.|@|€|©|copyright|d[ée]p[ôo]t|imprim|tous droits|reproduction|traduit|traduction|titre original|collection/i;
/** Les lignes qui peuvent être un titre, la plus grande d'abord ; à taille égale, l'ordre de la page. */
export function titleLines(texte, lignes, others = []) {
  const plains = others.map(plainName).filter(Boolean);
  return sizedLines(texte, lignes).map(({ texte: text, taille }, index) => ({ texte: valueFor('titre', text).valeur ?? '', taille, index }))
    .filter(({ texte: text }) => lettersIn(text) >= 3 && text.length <= 80 && !NOISE.test(text) && !plains.some((plain) => plainName(text) === plain))
    .sort((a, b) => b.taille - a.taille || a.index - b.index);
}
/** Le titre : la plus grande ligne, si elle se détache vraiment du reste, et la suivante quand il continue dessous. '' sur une page de copyright. */
function titleIn(texte, lignes, others) {
  const lines = titleLines(texte, lignes, others);
  const [top] = lines;
  if (!top?.taille) return '';
  const sizes = sizedLines(texte, lignes).map(({ taille }) => taille).filter(Boolean).sort((a, b) => a - b);
  if (sizes.length > 1 && top.taille < sizes[Math.floor((sizes.length - 1) / 2)] * 1.4) return '';
  return lines.filter(({ taille, index }) => taille >= top.taille * 0.8 && Math.abs(index - top.index) <= 1).sort((a, b) => a.index - b.index).slice(0, 2).map(({ texte: text }) => text).join(' ');
}

/** Ce qu'une page dit d'un livre : { isbn: [], issn: [], titre, auteurs, editeur, annee, lignes }. auteurs : « A, B » ; lignes : titres possibles. */
export function bookClues(texte, lignes, { auteurs = new Map(), editeurs = new Map() }, today) {
  const lines = linesOf(texte);
  const who = authorsIn(lines, auteurs);
  const editeur = publisherIn(lines, editeurs);
  const others = [...who, editeur];
  return {
    ...findCodes(texte), titre: titleIn(texte, lignes, others), auteurs: who.join(', '), editeur, annee: yearIn(lines, today),
    lignes: titleLines(texte, lignes, others).slice(0, MAX_LINES).map(({ texte: text }) => text),
  };
}
