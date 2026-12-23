// Carnet de parties d'un jeu de rôle (S73) : facultatif, personnel. Fonctions pures.
//
// jdr.parties : [{ date, role: 'mene' | 'joue', avec?, souvenir? }], de la plus ancienne à la plus récente. Gardé avec la lecture
// (users/{uid}/lectures), jamais dans la bibliothèque commune ni dans les lectures partagées en famille : on y nomme des gens.

import { toggleRpgState } from './reading.js';
import { RPG_STATE_LABELS, isDay } from './schema.js';
import { agree, countOf } from './words.js';

export const WITH_MAX = 200;
export const MEMORY_MAX = 500;
export const PLAY_LABELS = { mene: 'Menée', joue: 'Jouée' };

const clean = (text, max) => String(text ?? '').replace(/[ \t]+/g, ' ').trim().slice(0, max);
export const playsOf = ({ jdr }) => jdr?.parties ?? [];

/** Note une partie ; « Mené » ou « Joué » se coche avec elle. */
export function addPlay(item, { date, role, avec = '', souvenir = '' }) {
  if (!isDay(date)) throw new Error('Indiquez la date de la partie.');
  if (!Object.hasOwn(PLAY_LABELS, role)) throw new Error('Dites si vous l\'avez menée ou jouée.');
  const play = { date, role, ...(clean(avec, WITH_MAX) ? { avec: clean(avec, WITH_MAX) } : {}), ...(clean(souvenir, MEMORY_MAX) ? { souvenir: clean(souvenir, MEMORY_MAX) } : {}) };
  const parties = [...playsOf(item), play].sort((a, b) => a.date.localeCompare(b.date));
  const noted = { ...item, jdr: { ...item.jdr, parties } };
  return noted.jdr.etats?.includes(role) ? noted : toggleRpgState(noted, role);
}

/** Retire une partie, par son rang ; l'état « Mené » ou « Joué » reste, il peut dater d'avant le carnet. */
export function removePlay(item, index) {
  const { parties = [], ...jdr } = item.jdr ?? {};
  const left = parties.filter((_, rank) => rank !== index);
  return { ...item, jdr: left.length ? { ...jdr, parties: left } : jdr };
}

/** Parties d'une année, d'après les lectures personnelles (getReadings) : [{ record, ...partie }]. */
export const yearPlays = (records, year) => records.flatMap((record) => (record.parties ?? [])
  .filter(({ date }) => date.startsWith(`${year}-`)).map((play) => ({ record, ...play })));

/** « 3 parties de jeu de rôle : 2 menées, 1 jouée. » ; '' s'il n'y en a pas. */
export function playsSentence(plays) {
  if (!plays.length) return '';
  if (plays.length === 1) return `1 partie de jeu de rôle, ${PLAY_LABELS[plays[0].role].toLowerCase()}.`;
  const run = plays.filter(({ role }) => role === 'mene').length;
  const played = plays.length - run;
  const parts = [run && `${run} ${agree(run, 'menée')}`, played && `${played} ${agree(played, 'jouée')}`].filter(Boolean);
  return `${countOf(plays.length, 'partie')} de jeu de rôle : ${parts.join(', ')}.`;
}

/** Compagnons déjà nommés, les plus récents d'abord : proposés à la saisie. */
export const knownCompany = (records) => [...new Set(records.flatMap(({ parties = [] }) => parties).filter(({ avec }) => avec)
  .sort((a, b) => b.date.localeCompare(a.date)).map(({ avec }) => avec))];

/**
 * S83 (revue d'expérience n° 3, F5) : « À la table » replié en une ligne. formatDay : jour lisible.
 * « Mené, parcouru · 3 parties, la dernière le 12 mars 2026 » ; « Ni mené ni joué » si rien n'est coché ni noté.
 */
export function tableSummary(item, formatDay = (day) => day) {
  const etats = Object.keys(RPG_STATE_LABELS).filter((state) => item.jdr?.etats?.includes(state));
  const states = etats.map((state, rank) => (rank ? RPG_STATE_LABELS[state].toLowerCase() : RPG_STATE_LABELS[state])).join(', ');
  const plays = playsOf(item);
  const last = plays.at(-1);
  const played = plays.length ? `${countOf(plays.length, 'partie', 'parties')}${last ? `, la dernière le ${formatDay(last.date)}` : ''}` : '';
  const text = [states, played].filter(Boolean).join(' · ');
  return text || 'Ni mené ni joué';
}
