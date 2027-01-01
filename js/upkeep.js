// Mémoire de l'Entretien et geste pour trancher. Fonctions pures. Ce qu'il y a à faire est réparti dans js/piles.js.
// S110 : trancher un genre proposé d'un glissement ; un genre écarté est un refus durable, propre au volume.
// S113 : l'Entretien se souvient. « Plus tard » met un volume de côté trente jours, toutes rubriques comprises ; « Laisser tel
// quel » écarte une proposition pour de bon. Tout se retrouve sous « Mis de côté ».

import { normalize } from './search.js';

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
 * ecritures (S182, js/spellings.js) : { clé: { sorte: 'personne' | 'editeur', de, vers, collection?, le } }, le carnet d'écritures ; vers vide : règle fournie, arrêtée.
 * reprise (S152) : { idBibliothèque: jour où « Tout reprendre » a été lancé }. laisses, plusTard et reprise sont absents quand ils sont vides.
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
  const reprise = Object.fromEntries(Object.entries(raw?.reprise ?? {}).filter(([key, day]) => isKey(key) && DAY.test(day)).slice(0, 50));
  const isName = (text) => typeof text === 'string' && text.length <= 200;
  const ecritures = Object.fromEntries(Object.entries(raw?.ecritures ?? {})
    .filter(([key, rule]) => isKey(key) && ['personne', 'editeur'].includes(rule?.sorte) && isName(rule.de) && isName(rule.vers) && DAY.test(rule.le)).slice(0, MAX_REFUSALS)
    .map(([key, { sorte, de, vers, collection, le }]) => [key, { sorte, de, vers, ...(isName(collection) && collection ? { collection } : {}), le }]));
  return { refus, ...(Object.keys(ecritures).length ? { ecritures } : {}), ...(Object.keys(reprise).length ? { reprise } : {}), ...(Object.keys(laisses).length ? { laisses } : {}), ...(Object.keys(plusTard).length ? { plusTard } : {}) };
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

/** « Laisser tel quel » : cette proposition ne revient plus. id : volume concerné ('' pour une série) ; texte : ce qu'on a laissé. */
export function leaveAsIs(upkeep, key, { id = '', texte = '' }, today) {
  return cleanUpkeep({ ...upkeep, laisses: { ...upkeep?.laisses, [key]: { id, le: today, texte } } });
}
export const isLeft = (upkeep, key) => Boolean(upkeep?.laisses && Object.hasOwn(upkeep.laisses, key));

/** Valeur déjà écartée pour ce volume, qu'elle vienne d'une source ou, pour un genre, de vos autres volumes (S123). */
export const refusedFor = (upkeep, itemId) => (field, value) => isLeft(upkeep, findingKey(itemId, field, value)) || (field === 'genre' && isRefused(upkeep, itemId, value));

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

/** S152 : lance la reprise d'une bibliothèque, ou l'arrête (day null). */
export function withReprise(upkeep, libraryId, day) {
  const { [libraryId]: _, ...others } = upkeep?.reprise ?? {};
  return cleanUpkeep({ ...upkeep, reprise: day ? { ...others, [libraryId]: day } : others });
}

/** Deux mémoires réunies (restauration) : aucun choix ne se perd ; ici l'emporte, et le délai le plus long. */
export function mergeUpkeep(here, other) {
  let merged = cleanUpkeep(here);
  const added = cleanUpkeep(other);
  for (const [id, genres] of Object.entries(added.refus)) for (const genre of genres) merged = refuseGenre(merged, id, genre);
  const plusTard = { ...added.plusTard };
  for (const [key, day] of Object.entries(merged.plusTard ?? {})) if (day > (plusTard[key] ?? '')) plusTard[key] = day;
  return cleanUpkeep({ ...merged, laisses: { ...added.laisses, ...merged.laisses }, ecritures: { ...added.ecritures, ...merged.ecritures }, plusTard });
}

/**
 * Ce qui a changé entre deux mémoires, à écrire par-dessus le document : un choix fait sur un autre appareil entre-temps est gardé.
 * remove : marque d'effacement (deleteField()). null si rien n'a changé.
 */
export function upkeepPatch(before, after, remove) {
  const patch = {};
  for (const section of ['refus', 'laisses', 'plusTard', 'reprise', 'ecritures']) {
    const old = before?.[section] ?? {};
    const next = after?.[section] ?? {};
    for (const key of new Set([...Object.keys(old), ...Object.keys(next)])) {
      if (JSON.stringify(old[key]) === JSON.stringify(next[key])) continue;
      patch[section] = { ...patch[section], [key]: Object.hasOwn(next, key) ? next[key] : remove };
    }
  }
  return Object.keys(patch).length ? patch : null;
}
