// Le résumé que donne un catalogue (S189) : le remettre en état, choisir le bon, dire à quelles fiches il manque. Fonctions pures ; les
// requêtes sont dans js/sources/summaries.js, la recherche de fond dans js/background-search.js.

import { parseCode } from './isbn.js';
import { printed } from './media.js';
import { normalize } from './search.js';
import { htmlToText } from './sources/common.js';
import { gives, resumeOf, withResumeApart } from './summary.js';

const key = (text) => normalize(text ?? '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const sameText = (a, b) => key(a) === key(b);

const LOST_APOSTROPHE = /(?<![\p{L}\p{N}'’])(l|d|n|j|s|qu) (?=[aeiouyhàâéèêëîïôœ])/giu;
/**
 * Texte d'une notice, remis en état : sans balises, sans « La 4e de couv. indique », une espace après chaque phrase, et les apostrophes que
 * la BnF perd parfois (« qu un livre change », « l a fait »). null si ce n'en est pas un (« Product Dimensions: 11.3 x 8.7 inches »).
 */
export function tidySummary(raw) {
  let text = htmlToText(raw);
  if (!text || /product dimensions|^weight:|shipping weight/i.test(text)) return null;
  text = text.replace(/^(?:la |le |les )?(?:4e|4ème|quatrième|4°)(?: page)? de (?:couv\.?|couverture)(?: (?:indique|porte))?\s*:\s*/i, '').replace(/^"([^"]*)"$/, '$1')
    .replace(/(\p{Ll}{2}|»)([.!?…])(?=\p{Lu}\p{L})/gu, '$1$2 ').trim();
  if ((text.match(LOST_APOSTROPHE) ?? []).length > 1) text = text.replace(LOST_APOSTROPHE, '$1\'');
  if (text.length > 1900 && !/[.!?…»")]$/.test(text)) text = text.replace(/([.!?…])\s[^.!?…]*$/, '$1'); // la BnF coupe à 2 000 signes : on s'arrête à la dernière phrase entière
  return text.length >= 40 ? text : null;
}

const count = (text, words) => (text.match(new RegExp(`(?<!\\p{L})(?:${words})(?!\\p{L})`, 'giu')) ?? []).length;
export const looksEnglish = (text) => count(text, 'the|and|of|is|his|her|with|from|to') > count(text, 'le|la|les|des|et|un|une|du|est|dans|qui|au');

const ENOUGH = 120; // en deçà, une simple accroche : un texte plus long est préféré s'il y en a un
/** Le premier résumé complet, sinon le plus long ; en français, sauf pour un livre qui ne l'est pas. */
export function bestSummary(texts, { langue = null } = {}) {
  const good = texts.map(tidySummary).filter((text) => text && ((langue && langue !== 'fr') || !looksEnglish(text)));
  return good.find((text) => text.length >= ENOUGH) ?? good.sort((a, b) => b.length - a.length)[0] ?? null;
}

const COMICS = ['bd', 'comics', 'manga'];
const ADAPTED = /facile|abrég|adapt|texte simplifié|lectures? clé|extrait/i;
/**
 * Résumé d'une autre édition du même livre : même titre, même tome, même sorte d'ouvrage (« Le nom de la rose » est aussi une bande dessinée) ;
 * ni version facile, ni abrégé. Un texte qui s'ouvre sur un dialogue est un extrait : pris en dernier. all : tous, pour choisir.
 */
export function summaryFromEditions(records, { type, meta }, { all = false } = {}) {
  const sort = (kind) => (COMICS.includes(kind) ? 'bd' : kind ?? 'livre');
  const tome = (value) => String(value ?? '').trim();
  const same = records.filter((record) => record.notes && sort(record.type) === sort(type) && tome(record.meta.tome) === tome(meta.tome) && sameText(record.meta.titre, meta.titre)
    && !ADAPTED.test([record.meta.collection, record.meta.sousTitre, record.meta.edition].filter(Boolean).join(' ')) && (!record.meta.langue || record.meta.langue === (meta.langue ?? 'fr')));
  const texts = same.map(({ notes }) => notes);
  const isQuote = (text) => /^["«“\s]*[—–-]/.test(text);
  const ranked = [...texts.filter((text) => !isQuote(text)), ...texts.filter(isQuote)];
  return all ? ranked : bestSummary(ranked, meta);
}

const AGAIN_DAYS = 180;
/** Livres, bandes dessinées et jeux de rôle sans résumé. Pas ceux dont vous avez vidé le résumé, ni ceux dont le code désigne peut-être un autre ouvrage. */
export const lacksSummary = (item) => printed(item.type) && item.type !== 'magazine' && !resumeOf(item) && !gives(item, 'resume', true) && !(item.soupcon && !item.verifie?.autre)
  && Boolean(item.meta.titre) && Boolean(parseCode(item.ids?.isbn ?? '')?.isbn13 || item.meta.auteurs?.length);
/** Ceux à chercher ; en vain, une fois par six mois. « resumes » : la S189 notait « resume », avant Inventaire et Wikipédia ; ceux-là se redemandent. */
export const toSummarize = (items, today) => items.filter((item) => lacksSummary(item)
  && !(item.recherches?.resumes && (Date.parse(today) - Date.parse(item.recherches.resumes)) / 86400000 < AGAIN_DAYS));

/** La fiche, avec le résumé trouvé (findSummary) et sa source, ou seulement la date de la recherche. Un résumé déjà là n'est jamais remplacé. */
export function withSummary(item, found, date) {
  const searched = { ...item, recherches: { ...item.recherches, resumes: date } };
  if (!found || !lacksSummary(item)) return searched;
  return { ...searched, resume: found.resume, sources: credited(item.sources ?? [], found, date) };
}

/** lien : l'article de Wikipédia, à citer avec son texte (CC BY-SA). */
function credited(sources, { source, lien }, date) {
  const page = lien ? { lien } : {};
  const known = sources.some(({ nom }) => nom === source);
  return known ? sources.map((entry) => (entry.nom === source ? { ...entry, ...page, champs: [...new Set([...(entry.champs ?? []), 'resume'])] } : entry)) : [...sources, { nom: source, date, champs: ['resume'], ...page }];
}

/** S190 : le résumé que vous avez choisi prend la place de l'autre, et sa source aussi. Vos notes ne bougent pas. */
export function chooseSummary(item, found, date) {
  const apart = withResumeApart(item);
  const others = (apart.sources ?? []).map((entry) => (entry.champs?.includes('resume') ? { ...entry, champs: entry.champs.filter((field) => field !== 'resume') } : entry))
    .filter((entry, index) => entry.champs?.length || !apart.sources[index].champs?.length);
  return { ...apart, resume: found.resume, sources: credited(others, found, date) };
}
