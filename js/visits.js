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
  return { rare: { traits, integrale, endormie }, ordinaire: { catalogue, lecteur, passeur } };
}
/** 'rare' (trait nouveau, série complète, livre lu après une longue attente), 'ordinaire' (ajout, lecture terminée, retour de prêt) ou null. */
export function occasionOf(before, after) {
  const grew = (kind) => Object.keys(after[kind]).some((name) => after[kind][name] > before[kind][name]);
  return grew('rare') ? 'rare' : grew('ordinaire') ? 'ordinaire' : null;
}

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

/** Son geste à lui, selon son caractère ; les autres caractères ont celui du curieux en attendant le leur. */
const OWN = { aventureux: 'grimper', reveur: 'flotter' };
/** Jamais deux fois de suite le même : il alterne avec « guetter », ses seuls yeux qui dépassent. */
export function gestureFor(occasion, temper, last) {
  const own = occasion === 'rare' ? 'saluer' : OWN[temper] ?? 'pencher';
  return own === last ? 'guetter' : own;
}
export const remember = (memory, occasion, geste, today) => ({ ...memory, passage: today, geste, ...(occasion === 'rare' ? {} : { [occasion]: today }) });
