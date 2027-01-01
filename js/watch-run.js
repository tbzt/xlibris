// La veille en marche (S180) : à l'ouverture, quelques auteurs et séries demandés au catalogue de la BnF, un à la fois et espacés, de quoi en faire le
// tour en un mois. La BnF refuse les rafales (429, constaté le 2026-12-31) : au premier refus on s'arrête jusqu'à la prochaine ouverture.
// Mêmes égards que la recherche de fond : ni page cachée, ni Scanner, ni données mobiles sans accord, ni pause ; un seul onglet.

import { getSearch, isCutOff, isMetered, isMobileAllowed, isPaused, screenName } from './background-search.js';
import { localDay } from './day.js';
import { WATCHED_TITLES, olderRecords, recentRecords } from './sources/bnf.js';
import { endYear } from './sources/wikidata.js';
import { canEditLibrary, getItems, getLibrary, getSeriesTotals, getStatus, getSync, getWatch, saveWatch, subscribe } from './store.js';
import { announce } from './ui/trophy-watch.js';
import { announcements, checked, due, hasEnded, newWorks, pending, subjects } from './watch.js';
import { countOf } from './words.js';

const START_MS = 20 * 1000; // l'ouverture d'abord
const GAP_MS = 5000; // entre deux questions à la BnF
const RETRY_MS = 60 * 1000; // la recherche de fond passe avant
const VISIT_MIN = 6; // noms demandés à chaque ouverture, au moins
const ROUNDS = 10; // ouvertures par mois, au pire, pour en faire le tour

const state = { running: false, nom: '', faits: 0, wanted: 0, all: false, refused: false, error: '' };
const listeners = new Set();
const notify = () => { for (const listener of listeners) listener(); };
export const getNewsRun = () => ({ ...state });
export function onNews(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const mayAsk = () => getStatus() === 'ready' && canEditLibrary() && getWatch() !== undefined && !getSync().fromCache && !isCutOff() && screenName() !== 'scanner'
  && (state.all || (!isPaused() && (!isMetered() || isMobileAllowed())));
export const followed = () => subjects(getItems(), getSeriesTotals());
export const dueNow = () => due(followed(), getWatch(), localDay());

let lastAsk = 0;
async function spaced(load) {
  await new Promise((resolve) => { setTimeout(resolve, Math.max(0, lastAsk + GAP_MS - Date.now())); });
  lastAsk = Date.now();
  return load();
}

/** Un nom : ses notices récentes, puis, pour les titres inconnus ici, ce qui existait déjà. → le changement à enregistrer. */
async function look(sujet) {
  const date = localDay();
  const year = Number(date.slice(0, 4));
  const since = year - 1;
  const past = getWatch()?.suivis?.[sujet.cle];
  let fin;
  if (sujet.sorte === 'serie' && !past?.fait) { // une seule fois : finie depuis longtemps, elle n'est plus suivie
    fin = await endYear(sujet.nom).catch(() => undefined); // Wikidata muet : redemandé la prochaine fois
    if (fin && hasEnded({ suivis: { [sujet.cle]: { fin } } }, sujet.cle, year)) return { suivis: { [sujet.cle]: { le: date, fait: date, fin } } };
  }
  const works = newWorks(await spaced(() => recentRecords(sujet, [since, year, year + 1])), sujet, getItems()).slice(0, WATCHED_TITLES);
  const older = works.length ? await spaced(() => olderRecords(sujet, works.map(({ titre }) => titre), since)) : [];
  const patch = checked(getWatch(), sujet, announcements(works, older, sujet, getItems(), { since, date }), date);
  if (fin !== undefined) Object.assign(patch.suivis[sujet.cle], { fait: date, ...(fin ? { fin } : {}) });
  return patch;
}

async function round() {
  const library = getLibrary()?.id;
  const queue = dueNow();
  const list = state.all ? queue : queue.slice(0, Math.max(VISIT_MIN, Math.ceil(followed().length / ROUNDS)));
  const before = new Set(pending(getWatch(), getItems()).map(({ id }) => id));
  Object.assign(state, { faits: 0, wanted: list.length, error: '' });
  for (const sujet of list) {
    if (!mayAsk() || getLibrary()?.id !== library) break;
    state.nom = sujet.nom;
    notify();
    try {
      const patch = await look(sujet);
      if (getLibrary()?.id !== library) break;
      saveWatch(library, patch);
    } catch (error) {
      if (isCutOff()) break;
      state.refused = error.status === 429;
      state.error = error.message;
      if (state.refused || !error.status) break; // refus ou catalogue muet : à la prochaine ouverture
    }
    state.faits += 1;
  }
  const fresh = pending(getWatch(), getItems()).filter(({ id }) => !before.has(id));
  if (fresh.length && getLibrary()?.id === library && screenName() !== 'nouveautes') {
    announce({ id: 'veille', text: fresh.length > 1 ? `${countOf(fresh.length, 'parution')} de vos auteurices et de vos séries.` : `Vient de paraître : « ${fresh[0].titre} ».`, link: 'Voir', href: '#/nouveautes' });
  }
}

let timer = 0;
const visited = new Set(); // bibliothèques vues pendant cette ouverture
async function run() {
  const library = getLibrary()?.id;
  if (state.running || !library || (visited.has(library) && !state.all)) return;
  if (!mayAsk() || (!state.all && getSearch().current.size)) { later(RETRY_MS); return; }
  state.running = true;
  state.refused = false;
  const work = async (lock) => { if (lock !== null) { visited.add(library); await round(); } };
  try {
    if (navigator.locks) await navigator.locks.request('bibliotheque-veille', { ifAvailable: true }, work);
    else await work();
  } finally {
    Object.assign(state, { running: false, all: false, nom: '' });
    notify();
  }
}
function later(delay) {
  clearTimeout(timer);
  timer = setTimeout(run, delay);
}

/** « Chercher maintenant » : tous ceux dont c'est le tour, à la suite. */
export function lookNow() {
  state.all = true;
  lastAsk = 0;
  clearTimeout(timer);
  run();
}

/** Lancé une fois par l'application. */
export function watchNews() {
  let library = null;
  subscribe(() => {
    if (getStatus() !== 'ready' || !getLibrary() || getLibrary().id === library) return;
    library = getLibrary().id;
    later(START_MS);
  });
}
