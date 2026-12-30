// Les passages du gardien dans la Collection (docs/brief-gardien.md § 5) : quand il vient, et par quel geste. Fonctions pures ; le hasard
// et le jour sont donnés. Une surprise ne rapporte rien et ne s'écrit nulle part ailleurs que dans la mémoire de l'appareil.

import { cleanGuardian } from './guardian.js';
import { progress } from './trophies.js';

const SURPRISE_ODDS = 1 / 15;
const SURPRISE_GAP = 3; // jours entre deux surprises
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Ce qu'un geste peut faire avancer. Une valeur qui redescend (« Annuler ») efface l'occasion. */
export function signsOf(items, totals, stored) {
  const { integrale, endormie, catalogue, lecteur, passeur } = progress(items, totals);
  const traits = Object.values(cleanGuardian(stored).traits).reduce((sum, dates) => sum + Object.keys(dates).length, 0);
  const prets = items.reduce((sum, item) => sum + (item.prets ?? []).filter(({ rendu }) => !rendu).length, 0);
  return { rare: { traits, integrale, endormie }, ordinaire: { catalogue, lecteur, passeur, prets } };
}
/** 'rare' (trait nouveau, série complète, livre lu après une longue attente), 'ordinaire' (ajout, lecture terminée, prêt qui part ou revient) ou null. */
export function occasionOf(before, after) {
  const grew = (kind) => Object.keys(after[kind]).some((name) => after[kind][name] > before[kind][name]);
  return grew('rare') ? 'rare' : grew('ordinaire') ? 'ordinaire' : null;
}

/** Ce qui l'amène, quand un geste y répond : 'ajout' (l'étoile), 'depart' (un prêt), ou null. */
export const causeOf = (before, after) => (after.ordinaire.catalogue > before.ordinaire.catalogue ? 'ajout' : after.ordinaire.prets > before.ordinaire.prets ? 'depart' : null);

/** Mémoire de l'appareil : { invite, passage: dernier jour, ordinaire: jour, surprise: jour, geste }. */
export function cleanMemory(raw) {
  const day = (value) => (DAY.test(value ?? '') ? value : null);
  return { invite: raw?.invite === true, passage: day(raw?.passage), ordinaire: day(raw?.ordinaire), surprise: day(raw?.surprise), geste: typeof raw?.geste === 'string' ? raw.geste : '' };
}
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);

/** Vient-il ? Toujours pour un moment rare, une fois par jour pour un geste ordinaire. */
export const comes = (occasion, memory, today) => occasion === 'rare' || (occasion === 'ordinaire' && memory.ordinaire !== today);
/** À l'ouverture de la Collection, sans raison : rarement, jamais le jour d'un autre passage. random : un nombre de 0 à 1. */
export const surprises = (memory, today, random) => memory.passage !== today && random < SURPRISE_ODDS
  && (!memory.surprise || Math.abs(daysBetween(memory.surprise, today)) >= SURPRISE_GAP);

/** Son geste à lui, selon son caractère (js/ui/guardian-gestures.js). */
export const OWN = {
  curieux: 'pencher', aventureux: 'grimper', reveur: 'flotter', enqueteur: 'inspecter', craintif: 'cacher', farceur: 'renverser', ordonne: 'redresser', dormeur: 'somnoler',
};
const ANSWERS = { ajout: 'attraper', depart: 'ecarter' };
/** Jamais deux fois de suite le même : ce qui vient de se passer d'abord, puis son caractère, puis « guetter », ses seuls yeux. */
export function gestureFor(occasion, temper, last, cause = null) {
  const choices = occasion === 'rare' ? ['saluer'] : [occasion === 'ordinaire' && ANSWERS[cause], OWN[temper] ?? OWN.curieux];
  return choices.find((geste) => geste && geste !== last) ?? 'guetter';
}
const RETURNS = 1 / 5;
const LEAST = 3; // lectures : en dessous, ce n'est pas un caractère
/** Le caractère du jour : le sien, et parfois un ancien. mood : temperament() ; random : un nombre de 0 à 1. */
export function moodOf({ id, comptes }, random) {
  const others = Object.keys(comptes).filter((other) => other !== id && comptes[other] >= LEAST).sort();
  return random < RETURNS && others.length ? others[Math.floor((random / RETURNS) * others.length)] : id;
}
export const remember = (memory, occasion, geste, today) => ({ ...memory, passage: today, geste, ...(occasion === 'rare' ? {} : { [occasion]: today }) });
