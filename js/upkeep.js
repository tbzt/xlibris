// Entretien, une chose à la fois (S76) : quelle tâche montrer maintenant. Fonctions pures.
// S110 : trancher un genre proposé d'un glissement ; un genre écarté est un refus durable, propre au volume.
// S113 : l'Entretien se souvient. « Plus tard » met un volume de côté trente jours, toutes rubriques comprises ; « Laisser tel
// quel » écarte une proposition pour de bon. Tout se retrouve sous « Mis de côté ».

import { normalize } from './search.js';

/**
 * Sortes de tâches, la plus utile d'abord : ce que la bibliothèque sait déjà remplir seule, les fiches fausses, ce que les sources
 * peuvent remplir, puis ce qui se tranche. Dix rubriques et des centaines de lignes ne disent pas par où commencer.
 */
export const TASK_ORDER = ['local', 'autre', 'code', 'titre', 'tome', 'recherche', 'doublon', 'desaccord', 'incomplet'];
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
const MAX_KEY = 400;
/** « Plus tard » : le volume revient après ce délai. */
export const LATER_DAYS = 30;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const genreKey = (genre) => normalize(String(genre ?? '')).replace(/\s+/g, ' ').trim();
const isKey = (key) => Boolean(key) && key.length <= MAX_KEY;
/** Jour AAAA-MM-JJ décalé de n jours. */
const shiftDay = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);

/**
 * Mémoire de l'Entretien (Firestore, sauvegarde), formes inconnues écartées :
 * { refus: { idVolume: [genre normalisé] }, laisses: { clé: { id, le, texte } }, plusTard: { clé: jour du retour } }.
 * laisses et plusTard sont absents quand ils sont vides.
 */
export function cleanUpkeep(raw) {
  const refus = {};
  for (const [id, genres] of Object.entries(raw?.refus ?? {}).slice(0, MAX_REFUSALS)) {
    if (!id || id.length > 200 || !Array.isArray(genres)) continue;
    const kept = [...new Set(genres.filter((genre) => typeof genre === 'string').map(genreKey).filter(Boolean))].slice(0, 20);
    if (kept.length) refus[id] = kept;
  }
  const laisses = Object.fromEntries(Object.entries(raw?.laisses ?? {})
    .filter(([key, value]) => isKey(key) && typeof value?.id === 'string' && DAY.test(value.le) && typeof value.texte === 'string').slice(0, MAX_REFUSALS)
    .map(([key, { id, le, texte }]) => [key, { id, le, texte: texte.slice(0, 200) }]));
  const plusTard = Object.fromEntries(Object.entries(raw?.plusTard ?? {}).filter(([key, day]) => isKey(key) && DAY.test(day)).slice(0, MAX_REFUSALS));
  return { refus, ...(Object.keys(laisses).length ? { laisses } : {}), ...(Object.keys(plusTard).length ? { plusTard } : {}) };
}

/** Le genre est-il refusé pour ce volume ? */
export const isRefused = (upkeep, itemId, genre) => Boolean(upkeep?.refus?.[itemId]?.includes(genreKey(genre)));

/** Refuse un genre pour un volume (un autre genre déduit plus tard sera encore proposé). */
export function refuseGenre(upkeep, itemId, genre) {
  const clean = cleanUpkeep(upkeep);
  return { ...clean, refus: { ...clean.refus, [itemId]: [...new Set([...(clean.refus[itemId] ?? []), genreKey(genre)])] } };
}

/** « Plus tard » : ces volumes (ou séries) ne sont plus montrés avant trente jours ; les délais passés sont oubliés. */
export function postpone(upkeep, keys, today) {
  const clean = cleanUpkeep(upkeep);
  const running = Object.entries(clean.plusTard ?? {}).filter(([, day]) => day > today);
  return { ...clean, plusTard: { ...Object.fromEntries(running), ...Object.fromEntries(keys.map((key) => [key, shiftDay(today, LATER_DAYS)])) } };
}
export const isPostponed = (upkeep, key, today) => (upkeep?.plusTard?.[key] ?? '') > today;

/** Fiche cherchée depuis moins de trente jours : ce qui y manque encore attend dans sa rubrique, sans revenir aussitôt en carte. */
export const justSearched = ({ recherches }, today) => Boolean(recherches?.tout && shiftDay(recherches.tout, LATER_DAYS) > today);

/** « Laisser tel quel » : cette proposition ne revient plus. id : volume concerné ('' pour une série) ; texte : ce qu'on a laissé. */
export function leaveAsIs(upkeep, key, { id = '', texte = '' }, today) {
  return cleanUpkeep({ ...upkeep, laisses: { ...upkeep?.laisses, [key]: { id, le: today, texte } } });
}
export const isLeft = (upkeep, key) => Boolean(upkeep?.laisses && Object.hasOwn(upkeep.laisses, key));

/** Une valeur trouvée par une source et refusée : clé courte, propre au volume, au champ et à la valeur (une autre sera proposée). */
export function findingKey(itemId, field, value) {
  let hash = 5381;
  for (const char of JSON.stringify(value)) hash = ((hash * 33) ^ char.codePointAt(0)) >>> 0;
  return `trouve:${itemId}:${field}:${hash.toString(36)}`;
}

/**
 * « Mis de côté », dans l'ordre : ce qui reviendra (le plus tôt d'abord), puis ce qui est laissé tel quel. Volumes de la bibliothèque
 * affichée seulement (les choix faits dans une autre y restent), et séries.
 * [{ sorte: 'plusTard' | 'laisse' | 'refus' | 'normal' | 'voulu', cle, item, texte, jour }]
 */
export function setAside(upkeep, items, today) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const known = (key, id) => byId.has(id) || key.startsWith('serie:');
  const later = Object.entries(upkeep?.plusTard ?? {}).filter(([key, day]) => day > today && known(key, key))
    .map(([key, jour]) => ({ sorte: 'plusTard', cle: key, item: byId.get(key) ?? null, texte: '', jour })).sort((a, b) => a.jour.localeCompare(b.jour));
  const left = Object.entries(upkeep?.laisses ?? {}).filter(([key, { id }]) => known(key, id))
    .map(([cle, { id, texte, le }]) => ({ sorte: 'laisse', cle, item: byId.get(id) ?? null, texte, jour: le }));
  const refused = Object.entries(upkeep?.refus ?? {}).filter(([id]) => byId.has(id))
    .flatMap(([id, genres]) => genres.map((genre) => ({ sorte: 'refus', cle: genre, item: byId.get(id), texte: `genre : ${genre}`, jour: null })));
  const normal = items.flatMap((item) => Object.entries(item.verifie ?? {}).map(([cle, jour]) => ({ sorte: 'normal', cle, item, texte: '', jour })));
  const wanted = items.filter(({ manuel }) => manuel?.doublonVu).map((item) => ({ sorte: 'voulu', cle: item.id, item, texte: 'exemplaire voulu', jour: null }));
  return [...later, ...left, ...refused, ...normal, ...wanted];
}

/** Revient sur un choix de setAside gardé dans la mémoire (les autres sont sur la fiche). */
export function resume(upkeep, { sorte, cle, item }) {
  const clean = structuredClone(cleanUpkeep(upkeep));
  if (sorte === 'plusTard') delete clean.plusTard?.[cle];
  if (sorte === 'laisse') delete clean.laisses?.[cle];
  if (sorte === 'refus') clean.refus[item.id] = (clean.refus[item.id] ?? []).filter((genre) => genre !== cle);
  return cleanUpkeep(clean);
}

/** Deux mémoires réunies (restauration) : aucun choix ne se perd ; ici l'emporte, et le délai le plus long. */
export function mergeUpkeep(here, other) {
  let merged = cleanUpkeep(here);
  const added = cleanUpkeep(other);
  for (const [id, genres] of Object.entries(added.refus)) for (const genre of genres) merged = refuseGenre(merged, id, genre);
  const plusTard = { ...added.plusTard };
  for (const [key, day] of Object.entries(merged.plusTard ?? {})) if (day > (plusTard[key] ?? '')) plusTard[key] = day;
  return cleanUpkeep({ ...merged, laisses: { ...added.laisses, ...merged.laisses }, plusTard });
}

/**
 * Ce qui a changé entre deux mémoires, à écrire par-dessus le document : un choix fait sur un autre appareil entre-temps est gardé.
 * remove : marque d'effacement (deleteField()). null si rien n'a changé.
 */
export function upkeepPatch(before, after, remove) {
  const patch = {};
  for (const section of ['refus', 'laisses', 'plusTard']) {
    const old = before?.[section] ?? {};
    const next = after?.[section] ?? {};
    for (const key of new Set([...Object.keys(old), ...Object.keys(next)])) {
      if (JSON.stringify(old[key]) === JSON.stringify(next[key])) continue;
      patch[section] = { ...patch[section], [key]: Object.hasOwn(next, key) ? next[key] : remove };
    }
  }
  return Object.keys(patch).length ? patch : null;
}
