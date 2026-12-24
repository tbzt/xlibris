// Entretien, une chose à la fois (S76) : quelle tâche montrer maintenant. Fonctions pures.
// S110 : trancher un genre proposé d'un glissement ; un genre écarté est un refus durable, propre au volume.

import { normalize } from './search.js';

/**
 * Sortes de tâches, la plus utile d'abord : ce que la bibliothèque sait déjà remplir seule, les fiches fausses, ce que les sources
 * peuvent remplir, puis ce qui se tranche. Dix rubriques et des centaines de lignes ne disent pas par où commencer.
 */
export const TASK_ORDER = ['local', 'autre', 'code', 'titre', 'tome', 'serie', 'genre', 'champs', 'doublon', 'desaccord', 'incomplet'];
/** Au-delà, on passe à une autre sorte : cent codes faux ne doivent pas cacher tout le reste. */
export const IN_A_ROW = 5;

/**
 * queues : { sorte: [{ cle, … }] } ; skipped : clés passées pendant cette visite ; done : { sorte: nombre de tâches vues }.
 * → { sorte, tache, reste } ou null s'il n'y a plus rien à montrer.
 */
export function pickTask(queues, { skipped = new Set(), done = {} } = {}) {
  let best = null;
  for (const sorte of TASK_ORDER) {
    const waiting = (queues[sorte] ?? []).filter(({ cle }) => !skipped.has(cle));
    if (!waiting.length) continue;
    const round = Math.floor((done[sorte] ?? 0) / IN_A_ROW);
    if (!best || round < best.round) best = { sorte, tache: waiting[0], reste: waiting.length, round };
  }
  if (!best) return null;
  const { round, ...task } = best;
  return task;
}

// --- Trancher (S110) ---

/** Au-delà d'un tiers de la largeur, ou d'un geste vif d'au moins 24 px (0,5 px/ms), la carte est tranchée. */
export const SWIPE_SHARE = 1 / 3;
const FLICK_SPEED = 0.5;
const FLICK_MIN = 24;

/** dx : déplacement horizontal (px), width : largeur de la carte, speed : vitesse au relâchement (px/ms). → 'garder' | 'ecarter' | null. */
export function swipeOutcome(dx, width, speed = 0) {
  const far = Math.abs(dx) >= width * SWIPE_SHARE;
  const flick = Math.abs(dx) >= FLICK_MIN && Math.abs(speed) >= FLICK_SPEED && Math.sign(speed) === Math.sign(dx);
  if (!far && !flick) return null;
  return dx > 0 ? 'garder' : 'ecarter';
}

const MAX_REFUSALS = 3000;
const genreKey = (genre) => normalize(String(genre ?? '')).replace(/\s+/g, ' ').trim();

/** Refus lus (Firestore, sauvegarde) : { refus: { idVolume: [genre normalisé] } }, formes inconnues écartées. */
export function cleanRefusals(raw) {
  const refus = {};
  for (const [id, genres] of Object.entries(raw?.refus ?? {}).slice(0, MAX_REFUSALS)) {
    if (typeof id !== 'string' || !id || id.length > 200 || !Array.isArray(genres)) continue;
    const kept = [...new Set(genres.filter((genre) => typeof genre === 'string').map(genreKey).filter(Boolean))].slice(0, 20);
    if (kept.length) refus[id] = kept;
  }
  return { refus };
}

/** Le genre est-il refusé pour ce volume ? */
export const isRefused = (refusals, itemId, genre) => Boolean(refusals?.refus?.[itemId]?.includes(genreKey(genre)));

/** Refuse un genre pour un volume (un autre genre déduit plus tard sera encore proposé). */
export function refuseGenre(refusals, itemId, genre) {
  const { refus } = cleanRefusals(refusals);
  return { refus: { ...refus, [itemId]: [...new Set([...(refus[itemId] ?? []), genreKey(genre)])] } };
}

/** Deux relevés réunis (restauration) : aucun refus ne se perd. */
export function mergeRefusals(here, other) {
  let merged = cleanRefusals(here);
  for (const [id, genres] of Object.entries(cleanRefusals(other).refus)) for (const genre of genres) merged = refuseGenre(merged, id, genre);
  return merged;
}
