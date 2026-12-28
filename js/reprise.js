// « Tout reprendre » (S152) : la bibliothèque entière redemandée aux sources, une fiche après l'autre, pour ce qu'on ne savait pas lire
// quand elle a été ajoutée (traducteurs, illustrateurs, numéros des auteurs, univers…). Fonctions pures.
//
// Le jour où la reprise est lancée est gardé avec la mémoire de la Collation (reprise: { bibliothèque: jour }) ; chaque fiche reprise note
// le sien (recherches.reprise). Fermer l'application, changer d'appareil : on continue là où l'on en était. Rien de ce qui est rempli n'est remplacé.

import { isMusicType } from './catalog.js';
import { codeOf, completionFor, markAnswered, markSearched, withFinding } from './completion.js';
import { parseCode } from './isbn.js';
import { compareToSources } from './recheck.js';
import { normalize } from './search.js';
import { handles as inWikidata } from './sources/wikidata.js';

const plain = (text) => normalize(String(text ?? '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const readable = (item) => Boolean(parseCode(codeOf(item)));
export const wantsUniverse = (item) => inWikidata.includes(item.type) && !item.univers;
/** Une fiche sans code et sans univers à chercher n'a rien à demander à personne. */
export const canRevise = (item) => readable(item) || wantsUniverse(item);
const isRevised = (item, since) => (item.recherches?.reprise ?? '') >= since;

/** Fiches qui restent à reprendre ; since : jour de la reprise, ou rien si aucune n'est en cours. */
export const toRevise = (items, since) => (since ? items.filter((item) => !isRevised(item, since) && canRevise(item)) : []);
/** { total, faites } ; une fiche reprise compte, même si elle n'a plus rien à demander. */
export function repriseProgress(items, since) {
  const all = items.filter((item) => isRevised(item, since) || canRevise(item));
  return { total: all.length, faites: all.filter((item) => isRevised(item, since)).length };
}

/** L'univers écrit comme vos autres volumes l'écrivent : « mythe de Cthulhu » (Wikidata), « Mythe de Cthulhu » (chez vous). */
export function universeAsWritten(valeur, items) {
  return items.find(({ univers }) => univers?.valeur && plain(univers.valeur) === plain(valeur))?.univers.valeur.trim() ?? valeur;
}

// Sans elles, la reprise d'une fiche n'est pas faite : elle sera redemandée. Une autre source absente ne l'arrête pas.
const NEEDED = ['bnf', 'sudoc', 'wikidata'];

/** Une réponse de plus jointe à celle qui attend déjà : la nouvelle l'emporte, le reste demeure. */
function joinFinding(item, { fields, sources, oeuvre }, date) {
  const { champs = {}, sources: old = [], oeuvre: known } = item.trouve ?? {};
  const kept = old.map((entry) => ({ ...entry, champs: entry.champs.filter((field) => !(field in fields)) })).filter((entry) => entry.champs.length);
  return withFinding(item, { fields: { ...champs, ...fields }, sources: [...kept, ...sources], oeuvre: oeuvre ?? known }, date);
}

/**
 * Une fiche reprise. report : lookupReport(), ou null sans code ; work : { wikidata, univers } ou null ; refused : valeurs déjà écartées.
 * Les rôles et les numéros s'ajoutent à la fiche ; champs vides et univers attendent dans « À valider » ; les désaccords y viennent aussi.
 */
export function reviseItem(item, { report = null, work = null, pannes = report?.pannes ?? [] }, date, { refused = () => false } = {}) {
  const done = (next) => (pannes.some((name) => NEEDED.includes(name)) ? next : markSearched(next, 'reprise', date));
  let next = item;
  if (report) {
    if (!isMusicType(item.type)) {
      const checked = compareToSources(item, report.groups, date, { pannes: report.pannes, reprise: true });
      if (checked.status === 'mismatch') return done(item.verifie?.autre ? item : checked.item); // « C'est bien le bon ouvrage » : vous l'avez dit
      next = checked.item;
    }
    const completion = completionFor(next, report.groups, date);
    next = markAnswered(next, report.pannes, date);
    if (completion.status === 'found') next = joinFinding(next, completion, date);
  }
  if (work?.univers && !item.univers && !refused('univers', work.univers)) {
    next = joinFinding(next, { fields: { univers: work.univers }, sources: [{ nom: 'wikidata', date, champs: ['univers'] }], oeuvre: work.wikidata }, date);
  }
  return done(next);
}

/** Jeux de rôle lus sur le GRoG avant S152 : la page disait traducteurs et illustrateurs, l'application les laissait. À recopier par le favori. */
export const toCopyAgain = (items) => items.filter(({ ids, meta, sources }) => !meta.contributions && /^https?:\/\/www\.legrog\.org\//.test(ids?.pageUrl ?? '') && sources?.some(({ nom }) => nom === 'grog'));
