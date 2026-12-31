// Le gardien (docs/brief-gardien.md) : ce que la collection lui donne, ce que les lectures lui apprennent. Fonctions pures. Premier
// temps : ses règles et le relevé, pour régler les seuils sur la vraie collection ; puis ce qui s'enregistre (js/ui/guardian-watch.js) et sa
// page (js/ui/guardian.js).
//
// Un trait acquis se garde à vie, avec sa date : recalculé à chaque ajout, le gardien changerait sans cesse de forme. Il ne se décide
// que sur du sûr : un genre, une gamme ou un univers déduit ne compte pas.
//
// Enregistré (users/{uid}/settings/gardien) : { suivi: jour où ses traits ont commencé à se noter, rencontre: jour où on l'a vu, nom, baptise: jour, traits: { place: { motif: jour | null } },
// perles: { motif: jour | null } }. Un champ par motif : deux appareils hors ligne qui en gagnent un différent à la même place gardent
// les deux, et le plus ancien se montre. null : déjà là à la première rencontre, donc avant toute date.

import { arrivalOf, middleOf, presentSince } from './arrival.js';
import { activityOfType } from './catalog.js';
import { localDay } from './day.js';
import { solidGenre } from './evidence.js';
import { GENRE_TASTES, TASTE_NAMES, tastes, tastesOf, tasteWords } from './exlibris-ideas.js';
import { isOnShelf } from './finds.js';
import { weighed, weightOf } from './issues.js';
import { PROFILE_NAME_MAX } from './profile.js';
import { archived, doubtfulReadings } from './reading.js';
import { SALLES, salleOf } from './style.js';
import { countOf } from './words.js';

/** Volumes sur l'étagère (comme le trophée Catalogue) à partir desquels il est entier, puis gagne chaque trait. */
export const THRESHOLDS = { silhouette: 3, entier: 12, coiffe: 40, objet: 100, ailes: 750 };
/** Les places enregistrées, et leur nom dans le relevé. coiffe : le premier satellite de son orbite (il portait d'abord un chapeau). */
export const PLACES = { coiffe: 'Premier satellite', objet: 'Objet du médaillon', ailes: 'Ailes et second satellite' };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Motifs possibles à chaque place : la salle principale pour l'objet, un genre pour le reste (sinon « le jeu » se dirait deux fois). */
const MOTIFS_OF = { coiffe: GENRE_TASTES, objet: Object.keys(SALLES), ailes: GENRE_TASTES };

// --- Ce qui est enregistré ---

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const cleanDates = (raw, motifs) => Object.fromEntries(Object.entries(isObject(raw) ? raw : {})
  .filter(([motif, date]) => motifs.includes(motif) && (date === null || DAY.test(date))));
const cleanDay = (value) => (DAY.test(value ?? '') ? value : null);
export const cleanName = (name) => (typeof name === 'string' ? name : '').replace(/\s+/g, ' ').trim().slice(0, PROFILE_NAME_MAX).trim();

export function cleanGuardian(raw) {
  return {
    suivi: cleanDay(raw?.suivi), rencontre: cleanDay(raw?.rencontre), nom: cleanName(raw?.nom), baptise: cleanDay(raw?.baptise),
    traits: Object.fromEntries(Object.keys(PLACES).map((place) => [place, cleanDates(raw?.traits?.[place], MOTIFS_OF[place])])),
    perles: cleanDates(raw?.perles, GENRE_TASTES),
  };
}

/** null (inconnue) avant toute date. */
const earlier = (a, b) => (a ?? '').localeCompare(b ?? '');
const oldest = (dates, except = null) => Object.entries(dates).filter(([motif]) => motif !== except)
  .sort(([a, dayA], [b, dayB]) => earlier(dayA, dayB) || a.localeCompare(b)).map(([motif, date]) => ({ motif, date }))[0] ?? null;

/** Le trait montré à chaque place : { coiffe, objet, ailes }, chacun { motif, date } ou null. Les ailes ne répètent pas la coiffe. */
export function shownTraits(stored) {
  const { traits } = cleanGuardian(stored);
  const coiffe = oldest(traits.coiffe);
  return { coiffe, objet: oldest(traits.objet), ailes: oldest(traits.ailes, coiffe?.motif) };
}

/** Ses perles, la plus ancienne d'abord : [{ motif, date }]. Une perle se garde, même si ses ailes prennent un jour le même goût. */
export const shownPearls = (stored) => Object.entries(cleanGuardian(stored).perles).map(([motif, date]) => ({ motif, date }))
  .sort((a, b) => earlier(a.date, b.date) || a.motif.localeCompare(b.motif));

/** Deux gardiens réunis (restauration d'une sauvegarde) : aucun trait ne se perd ; le même garde sa date la plus ancienne. */
export function mergeGuardian(here, other) {
  const [a, b] = [cleanGuardian(here), cleanGuardian(other)];
  const union = (x, y) => Object.fromEntries([...new Set([...Object.keys(x), ...Object.keys(y)])]
    .map((motif) => [motif, !Object.hasOwn(x, motif) ? y[motif] : !Object.hasOwn(y, motif) || earlier(x[motif], y[motif]) <= 0 ? x[motif] : y[motif]]));
  const named = a.nom || !b.nom ? a : b;
  const first = (field) => [a[field], b[field]].filter(Boolean).sort()[0] ?? null;
  return {
    suivi: first('suivi'), rencontre: first('rencontre'), nom: named.nom, baptise: named.baptise,
    traits: Object.fromEntries(Object.keys(PLACES).map((place) => [place, union(a.traits[place], b.traits[place])])),
    perles: union(a.perles, b.perles),
  };
}

/** Ce qui change, champ par champ, à écrire par-dessus le document ; remove : la valeur qui efface un champ. null si rien. */
export function guardianPatch(before, after, remove) {
  const [old, next] = [cleanGuardian(before), cleanGuardian(after)];
  const patch = {};
  for (const field of ['suivi', 'rencontre', 'nom', 'baptise']) if (old[field] !== next[field]) patch[field] = next[field];
  const changes = (from, to) => Object.fromEntries([...new Set([...Object.keys(from), ...Object.keys(to)])]
    .filter((motif) => Object.hasOwn(from, motif) !== Object.hasOwn(to, motif) || from[motif] !== to[motif])
    .map((motif) => [motif, Object.hasOwn(to, motif) ? to[motif] : remove]));
  const filled = (changed) => Object.keys(changed).length > 0;
  for (const place of Object.keys(PLACES)) {
    const changed = changes(old.traits[place], next.traits[place]);
    if (filled(changed)) patch.traits = { ...patch.traits, [place]: changed };
  }
  const perles = changes(old.perles, next.perles);
  if (filled(perles)) patch.perles = perles;
  return Object.keys(patch).length ? patch : null;
}

// --- Son corps : ce que contient la bibliothèque ---

/** Salles, de la plus fournie à la moins : [{ salle, nombre }] ; à égalité, l'ordre où on les traverse. */
export function rooms(shelf) {
  const counts = Object.fromEntries(Object.keys(SALLES).map((salle) => [salle, { nombre: 0, poids: 0 }]));
  for (const item of shelf) { const count = counts[salleOf(item.type)]; count.nombre += 1; count.poids += weightOf(item); }
  return Object.entries(counts).filter(([, { nombre }]) => nombre).sort(([, a], [, b]) => b.poids - a.poids).map(([salle, { nombre }]) => ({ salle, nombre })); // S170 : l'ordre suit le poids
}
const genreTastes = (shelf) => tastes(shelf, { solid: true }).filter(({ motif }) => GENRE_TASTES.includes(motif));

/** Traits à acquérir maintenant : [{ place, motif }]. Une place prise ne se rejoue pas ; sans goût reconnu, elle attend. */
export function dueTraits(items, stored = null) {
  const shelf = items.filter(isOnShelf);
  const has = shownTraits(stored);
  const size = weighed(shelf);
  const reached = (place) => !has[place] && size >= THRESHOLDS[place];
  const ranked = reached('coiffe') || reached('ailes') ? genreTastes(shelf) : [];
  const due = [];
  const coiffe = has.coiffe?.motif ?? (reached('coiffe') ? ranked[0]?.motif : null);
  if (!has.coiffe && coiffe) due.push({ place: 'coiffe', motif: coiffe });
  if (reached('objet')) due.push({ place: 'objet', motif: rooms(shelf)[0].salle });
  const second = coiffe && reached('ailes') ? ranked.find(({ motif }) => motif !== coiffe) : null;
  if (second) due.push({ place: 'ailes', motif: second.motif });
  return due;
}

/** Le document avec ces traits en plus ; date null : déjà là quand on a commencé à noter. */
export function withTraits(stored, due, date) {
  const clean = cleanGuardian(stored);
  for (const { place, motif } of due) clean.traits[place] = { ...clean.traits[place], [motif]: date };
  return clean;
}
export function withoutTrait(stored, { place, motif }) {
  const clean = cleanGuardian(stored);
  const { [motif]: ignored, ...others } = clean.traits[place];
  return { ...clean, traits: { ...clean.traits, [place]: others } };
}

// --- Ses perles : un goût qui dure ---

/** Une perle : ce nombre de volumes possédés et sûrs, le dernier compté là depuis tant de jours ; tant de jours entre deux perles. */
export const PEARL = { volumes: 12, jours: 90, ecart: 30 };
const DAY_MS = 86400000;
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY_MS);
/** Jour depuis lequel un volume est là : son arrivée, sinon la borne « depuis au moins ». */
function hereSince(item) {
  const arrival = arrivalOf(item);
  return arrival ? middleOf(arrival.date) : presentSince(item);
}

/** Goûts durables, le plus marqué d'abord : [motif]. Un volume emprunté passe, il ne compte pas. */
export function lastingTastes(items, today) {
  const owned = items.filter(({ possession }) => possession === 'possede');
  const counts = {};
  for (const item of owned) {
    const since = hereSince(item);
    if (since && daysBetween(since, today) >= PEARL.jours) for (const motif of tastesOf(item, { solid: true })) counts[motif] = (counts[motif] ?? 0) + weightOf(item);
  }
  return genreTastes(owned).map(({ motif }) => motif).filter((motif) => counts[motif] >= PEARL.volumes);
}

/** La perle à gagner aujourd'hui, ou null : un goût durable qu'il ne porte pas encore. Une à la fois, et après son premier satellite. */
export function duePearl(items, stored, today) {
  const clean = cleanGuardian(stored);
  const { coiffe, ailes } = shownTraits(clean);
  if (!coiffe) return null;
  const last = Object.values(clean.perles).filter(Boolean).sort().at(-1);
  if (last && daysBetween(last, today) < PEARL.ecart) return null;
  return lastingTastes(items, today).find((motif) => ![coiffe.motif, ailes?.motif].includes(motif) && !Object.hasOwn(clean.perles, motif)) ?? null;
}
export function withPearl(stored, motif, date) {
  const clean = cleanGuardian(stored);
  return { ...clean, perles: { ...clean.perles, [motif]: date } };
}
export function withoutPearl(stored, motif) {
  const clean = cleanGuardian(stored);
  const { [motif]: ignored, ...perles } = clean.perles;
  return { ...clean, perles };
}

/** Un nom donné, changé ou retiré ; le jour du baptême est le premier. Le nommer, c'est l'avoir rencontré. */
export function withName(stored, nom, day) {
  const clean = cleanGuardian(stored);
  const name = cleanName(nom);
  return { ...clean, nom: name, baptise: name ? clean.baptise ?? day : null, rencontre: clean.rencontre ?? day };
}

/** count : volumes pesés (js/issues.js). Où il en est : 'lunes', 'silhouette', puis 'entier' ; une fois rencontré ou doté d'un trait, il ne redevient jamais incomplet. */
export function stageOf(stored, count) {
  const clean = cleanGuardian(stored);
  if (clean.rencontre || Object.values(shownTraits(clean)).some(Boolean) || count >= THRESHOLDS.entier) return 'entier';
  return count >= THRESHOLDS.silhouette ? 'silhouette' : 'lunes';
}

// --- Son caractère : ce qui est lu ---

export const TEMPERAMENTS = {
  enqueteur: { nom: 'enquêteur', motifs: ['loupe'] },
  craintif: { nom: 'craintif', motifs: ['tentacule', 'crane'] },
  aventureux: { nom: 'aventureux', motifs: ['dragon', 'epee', 'navire'] },
  reveur: { nom: 'tête en l\'air', motifs: ['fusee'] },
  farceur: { nom: 'farceur', motifs: ['chat', 'masque'] },
  ordonne: { nom: 'ordonné', motifs: ['hibou'] },
  dormeur: { nom: 'dormeur', motifs: ['plume'] },
};
const LAST = 10; // lectures datées qui font l'humeur du moment
const LEAST_READ = 3; // en dessous, il est simplement curieux

/**
 * { id, recent, comptes: { id: nombre }, reconnues, terminees, sansDate, douteuses }. id : 'curieux' ou une clé de TEMPERAMENTS. Les
 * dernières lectures datées l'emportent ; une lecture sans date sûre compte, mais pas comme récente.
 */
export function temperament(items) {
  const doubtful = new Set();
  for (const year of new Set(items.map(({ lecture }) => lecture?.fin?.slice(0, 4)).filter(Boolean))) {
    for (const { id, lecture } of doubtfulReadings(items, year)) doubtful.add(`${id}~${lecture.fin}`);
  }
  const readings = items.filter(({ type }) => activityOfType(type) === 'lecture').flatMap((item) => {
    const motifs = tastesOf(item, { solid: true });
    const moods = Object.keys(TEMPERAMENTS).filter((id) => TEMPERAMENTS[id].motifs.some((motif) => motifs.includes(motif)));
    return archived(item).filter(({ statut }) => statut === 'lu')
      .map(({ fin }) => ({ moods, poids: weightOf(item), fin: fin ?? null, sure: Boolean(fin) && !doubtful.has(`${item.id}~${fin}`) }));
  });
  const known = readings.filter(({ moods }) => moods.length);
  const count = (list) => {
    const counts = {};
    for (const { moods, poids } of list) for (const id of moods) counts[id] = (counts[id] ?? 0) + poids;
    return counts;
  };
  // S170 : les dernières lectures, jusqu'à en peser dix ; dix numéros de magazine ne chassent pas les dix derniers romans.
  let taken = 0;
  const latest = known.filter(({ sure }) => sure).sort((a, b) => b.fin.localeCompare(a.fin)).filter(({ poids }) => { const kept = taken < LAST; taken += poids; return kept; });
  const poids = count(known);
  const comptes = count(known.map((reading) => ({ ...reading, poids: 1 })));
  const recents = count(latest);
  const total = known.reduce((sum, reading) => sum + reading.poids, 0);
  const best = (counts) => Object.keys(counts).sort((a, b) => counts[b] - counts[a] || poids[b] - poids[a] || a.localeCompare(b))[0];
  const lately = best(recents);
  const recent = total >= LEAST_READ && (recents[lately] ?? 0) >= LEAST_READ;
  return {
    id: total < LEAST_READ ? 'curieux' : recent ? lately : best(poids), recent, comptes, reconnues: known.length, terminees: readings.length,
    sansDate: readings.filter(({ fin }) => !fin).length, douteuses: readings.filter(({ fin, sure }) => fin && !sure).length,
  };
}

// --- Le relevé ---

const listed = (list) => list.join(', ') || 'aucun';

/** D'où vient chaque goût sûr : « la science-fiction 60 (jeux de rôle 40, livres 20 ; cyberpunk 30, science-fiction 25) ». */
function originText({ motif, nombre }, shelf) {
  const from = shelf.filter((item) => tastesOf(item, { solid: true }).includes(motif));
  const words = new Map();
  for (const item of from) for (const found of tasteWords(item)) if (found.motif === motif) words.set(found.mot, (words.get(found.mot) ?? 0) + 1);
  const said = [...words].sort((a, b) => b[1] - a[1]).map(([mot, count]) => `${mot} ${count}`);
  return `- ${TASTE_NAMES[motif]} ${nombre} (${rooms(from).map(({ salle, nombre: count }) => `${SALLES[salle].toLowerCase()} ${count}`).join(', ')}\u00a0; ${said.join(', ')})`;
}

/** Le texte à copier : des nombres, des noms de goûts et les mots de l'application qui les reconnaissent, ni titre, ni auteur. main : est-ce sa bibliothèque principale. */
export function guardianSurveyText(items, { main = true, version = '', today = localDay() } = {}) {
  const shelf = items.filter(isOnShelf);
  const size = weighed(shelf);
  const due = Object.fromEntries(dueTraits(items).map(({ place, motif }) => [place, motif]));
  const named = (place) => (place === 'objet' ? SALLES[due[place]] : TASTE_NAMES[due[place]]);
  const ranking = () => listed(tastes(shelf).map(({ motif, nombre }) => `${TASTE_NAMES[motif]} ${nombre}`));
  const mood = temperament(items);
  const unknown = shelf.filter((item) => !tastesOf(item, { solid: true }).some((motif) => GENRE_TASTES.includes(motif))).length;
  return [
    `Relevé du gardien${version ? `, version ${version}` : ''} — ${main ? 'votre bibliothèque principale' : 'une autre bibliothèque : le gardien n\'y grandira pas'}`,
    `Volumes sur l'étagère : ${shelf.length}${size < shelf.length ? `, comptés ${size} (quatre magazines pour un volume)` : ''}. Il est ${size >= THRESHOLDS.entier ? 'entier' : `encore incomplet (entier à ${THRESHOLDS.entier})`}.`,
    ...Object.keys(PLACES).map((place) => `${PLACES[place]} (à ${THRESHOLDS[place]} volumes) : ${due[place] ? named(place)
      : size < THRESHOLDS[place] ? `pas encore, ${countOf(THRESHOLDS[place] - size, 'volume')} à venir` : 'en attente d\'un goût reconnu'}`),
    `Goûts durables, pour ses perles (${PEARL.volumes} volumes là depuis ${PEARL.jours} jours) : ${listed(lastingTastes(items, today).map((motif) => TASTE_NAMES[motif]))}.`,
    'Goûts sûrs, et ce qui les fait reconnaître :',
    ...genreTastes(shelf).map((taste) => originText(taste, shelf)),
    `Goûts vus par l'ex-libris, déductions et disques compris : ${ranking()}.`,
    `Volumes sans genre sûr : ${shelf.filter((item) => !solidGenre(item)).length} ; où aucun goût n'est reconnu : ${unknown}.`,
    `Rayons : ${listed(rooms(shelf).map(({ salle, nombre }) => `${SALLES[salle].toLowerCase()} ${nombre}`))}.`,
    `Caractère : ${TEMPERAMENTS[mood.id]?.nom ?? 'curieux'}${mood.id === 'curieux' ? '' : mood.recent ? ', d\'après les dernières lectures' : ', d\'après toutes les lectures'}.`,
    `Lectures terminées : ${mood.terminees}, dont ${mood.reconnues} d'un goût reconnu, ${mood.sansDate} sans date et ${mood.douteuses} à la date douteuse.`,
    `Par caractère : ${listed(Object.entries(mood.comptes).sort((a, b) => b[1] - a[1]).map(([id, nombre]) => `${TEMPERAMENTS[id].nom} ${nombre}`))}.`,
  ].join('\n');
}
