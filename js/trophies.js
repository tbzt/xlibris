// Les trophées (S107, docs/proposition-ressenti-2.md § 2.3) : ce que chacun compte, recalculé d'après les fiches. Fonctions
// pures ; rien n'est compté à part. Premier temps (1.88.1) : les mesures et le relevé, pour fixer les seuils sur la vraie
// collection avant tout affichage.
//
// Garde-fous : un champ absent ou déduit (« deduit: true ») ne fait pas avancer ; ni prix, ni commande, ni façon d'acquérir
// (acheté, offert, d'occasion, emprunté : même avancée). « Belle endormie » exige une vraie date d'achat : l'entrée au
// catalogue ne suffit pas (la collection a été saisie d'un coup).

import { CATEGORIES } from './catalog.js';
import { fieldState } from './evidence.js';
import { isOnShelf } from './finds.js';
import { isMagazine, weighed, weightOf } from './issues.js';
import { archived, timesRead } from './reading.js';
import { normalize } from './search.js';
import { knownTotal, seriesAlbum, seriesDocId, tomesOf } from './series.js';

const SLEEP_DAYS = 365;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Les onze trophées, par famille. kind : 'collection' (volumes de la bibliothèque) ou 'personnel' (lectures, prêts). */
export const TROPHIES = [
  { id: 'catalogue', famille: 'Collectionner', nom: 'Catalogue', compte: 'volumes possédés ou empruntés', kind: 'collection' },
  { id: 'integrale', famille: 'Collectionner', nom: 'Intégrale', compte: 'séries complètes', seul: 'série complète', kind: 'collection' },
  { id: 'rayons', famille: 'Collectionner', nom: 'De tous les rayons', compte: 'sortes d\'objets', kind: 'collection' },
  { id: 'siecle', famille: 'Collectionner', nom: 'Le siècle', compte: 'décennies d\'édition', kind: 'collection' },
  { id: 'explorateur', famille: 'Découvrir', nom: 'Explorateur', compte: 'genres présents', kind: 'collection' },
  { id: 'rencontres', famille: 'Découvrir', nom: 'Rencontres', compte: 'auteurices différent·es', kind: 'collection' },
  { id: 'premiersPas', famille: 'Découvrir', nom: 'Premiers pas', compte: 'genres où une lecture est terminée', kind: 'personnel' },
  { id: 'lecteur', famille: 'Lire', nom: 'Lecteurice', compte: 'lectures terminées', kind: 'personnel' },
  { id: 'traite', famille: 'Lire', nom: 'D\'une traite', compte: 'séries lues en entier', seul: 'série lue en entier', kind: 'personnel' },
  { id: 'endormie', famille: 'Lire', nom: 'Belle endormie', compte: 'lus plus d\'un an après leur arrivée', kind: 'personnel' },
  { id: 'passeur', famille: 'Partager', nom: 'Passeur', compte: 'prêts rendus', seul: 'prêt rendu', kind: 'personnel' },
];

/** Valeur montrable d'un champ : rempli et non déduit, sinon null (aussi pour les expéditions, S108). */
export function shown(item, field) {
  const value = item.meta?.[field];
  const filled = Array.isArray(value) ? value.length > 0 : value != null && String(value).trim() !== '';
  return filled && fieldState(item, field) !== 'deduit' ? value : null;
}
export const key = (text) => normalize(String(text)).replace(/\s+/g, ' ').trim();
const decadeOf = (item) => {
  const year = Number(shown(item, 'annee'));
  return Number.isInteger(year) && year > 0 ? Math.floor(year / 10) * 10 : null;
};
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
const isRead = (item) => timesRead(item) > 0;

/** Séries dont chaque tome numéroté, de 1 au total dit (ou au plus grand tome connu si loose), est lu. */
function seriesRead(items, totals, { loose = false } = {}) {
  const ids = [...new Set(items.filter((item) => !isMagazine(item)).map(seriesDocId).filter(Boolean))]; // S170 : on ne finit pas un magazine
  return ids.filter((id) => {
    const album = seriesAlbum(items, id, totals.get(id));
    if (!album || album.incertain || album.slots.length < 2) return false;
    if (!loose && (album.total == null || album.depasse)) return false;
    // un tome lu peut être un doublon souhaité ou rendu : on regarde tous les volumes du numéro
    return album.slots.every(({ n }) => items.some((item) => seriesDocId(item) === id && tomesOf(item).includes(n) && isRead(item)));
  });
}

/** Lu plus d'un an après son achat daté. */
function sleptLong(item) {
  const bought = item.manuel?.dateAchat;
  if (!DAY.test(bought ?? '')) return false;
  return archived(item).some(({ statut, fin }) => statut === 'lu' && DAY.test(fin ?? '') && daysBetween(bought, fin) > SLEEP_DAYS);
}

/**
 * Valeur de chaque trophée, d'après tous les volumes de la bibliothèque (lectures de la personne affichée) et les totaux de
 * séries dits (Map id → { total }). → { id: nombre }.
 */
export function progress(items, totals = new Map()) {
  const shelf = items.filter(isOnShelf);
  const set = (list) => new Set(list.filter((value) => value != null)).size;
  const genres = (list) => list.map((item) => shown(item, 'genre')).filter(Boolean).map(key);
  const ids = [...new Set(shelf.filter((item) => !isMagazine(item)).map(seriesDocId).filter(Boolean))];
  return {
    catalogue: weighed(shelf), // S170 : quatre magazines comptent pour un volume, ici et pour les lectures
    integrale: ids.filter((id) => seriesAlbum(shelf, id, totals.get(id))?.complete).length,
    rayons: set(shelf.map(({ type }) => type)),
    siecle: set(shelf.map(decadeOf)),
    explorateur: set(genres(shelf)),
    rencontres: set(shelf.flatMap((item) => shown(item, 'auteurs') ?? []).map(key)),
    premiersPas: set(genres(items.filter(isRead))),
    lecteur: Math.floor(items.reduce((sum, item) => sum + timesRead(item) * weightOf(item), 0)),
    traite: seriesRead(items, totals).length,
    endormie: weighed(items.filter(sleptLong)),
    passeur: items.reduce((sum, item) => sum + (item.prets ?? []).filter(({ rendu }) => rendu).length, 0),
  };
}

const lastRead = (item) => archived(item).filter(({ statut }) => statut === 'lu').map(({ fin }) => fin ?? '').sort().at(-1) ?? '';
const newest = (dateOf) => (a, b) => dateOf(b).localeCompare(dateOf(a));

/** Volumes rangés sous un nom : [{ nom, items }], les plus fournis d'abord. namesOf(item) : les noms de ce volume. */
function grouped(items, namesOf, labelOf = (name) => name) {
  const groups = new Map();
  for (const item of items) {
    for (const [id, name] of new Map(namesOf(item).filter((value) => value != null).map((value) => [key(value), value]))) {
      if (!groups.has(id)) groups.set(id, { nom: labelOf(name), items: [] });
      groups.get(id).items.push(item);
    }
  }
  return [...groups.values()].sort((a, b) => b.items.length - a.items.length || a.nom.localeCompare(b.nom, 'fr'));
}

/**
 * Ce qui fait avancer un trophée (S197) : { groupes: [{ nom, items }] } quand il compte des séries, des genres ou des personnes,
 * { volumes } quand il compte des livres, le plus récent d'abord. Mêmes règles que progress.
 */
export function countedBy(id, items, totals = new Map()) {
  const shelf = items.filter(isOnShelf);
  const genre = (item) => [shown(item, 'genre')];
  const series = (ids, from) => ids.map((serie) => from.filter((item) => seriesDocId(item) === serie)).map((volumes) => ({ nom: volumes[0].meta.serie.trim(), items: volumes.sort((a, b) => (tomesOf(a)[0] ?? Infinity) - (tomesOf(b)[0] ?? Infinity)) }))
    .sort((a, b) => b.items.length - a.items.length || a.nom.localeCompare(b.nom, 'fr'));
  switch (id) {
    case 'catalogue': return { volumes: shelf.sort(newest((item) => item.dates?.ajout ?? '')) };
    case 'integrale': {
      const ids = [...new Set(shelf.filter((item) => !isMagazine(item)).map(seriesDocId).filter(Boolean))];
      return { groupes: series(ids.filter((serie) => seriesAlbum(shelf, serie, totals.get(serie))?.complete), shelf) };
    }
    case 'rayons': return { groupes: grouped(shelf, ({ type }) => [type], (type) => CATEGORIES[type]?.plural ?? type) };
    case 'siecle': return { groupes: grouped(shelf, (item) => [decadeOf(item)], (decade) => `Années ${decade}`).sort((a, b) => b.nom.localeCompare(a.nom)) };
    case 'explorateur': return { groupes: grouped(shelf, genre) };
    case 'rencontres': return { groupes: grouped(shelf, (item) => shown(item, 'auteurs') ?? []) };
    case 'premiersPas': return { groupes: grouped(items.filter(isRead), genre) };
    case 'lecteur': return { volumes: items.filter(isRead).sort(newest(lastRead)) };
    case 'traite': return { groupes: series(seriesRead(items, totals), items.filter(isRead)) };
    case 'endormie': return { volumes: items.filter(sleptLong).sort(newest(lastRead)) };
    case 'passeur': return { volumes: items.filter(({ prets }) => prets?.some(({ rendu }) => rendu)).sort(newest(({ prets }) => prets.map(({ rendu }) => rendu || '').sort().at(-1))) };
    default: return { volumes: [] };
  }
}

/** Ce qui ne pourra pas compter, pour fixer des seuils réalistes. */
export function gaps(items, totals = new Map()) {
  const shelf = items.filter(isOnShelf);
  const readings = items.flatMap((item) => archived(item).filter(({ statut }) => statut === 'lu'));
  const deduced = (field) => shelf.filter((item) => item.meta?.[field] != null && String(item.meta[field]).trim() && fieldState(item, field) === 'deduit').length;
  const ids = [...new Set(shelf.filter((item) => !isMagazine(item)).map(seriesDocId).filter(Boolean))];
  return {
    lecturesSansFin: readings.filter(({ fin }) => !DAY.test(fin ?? '')).length,
    sansAnnee: shelf.filter((item) => decadeOf(item) == null).length,
    achatsDates: shelf.filter((item) => DAY.test(item.manuel?.dateAchat ?? '')).length,
    genresDeduits: deduced('genre'),
    sansGenre: shelf.filter((item) => !shown(item, 'genre') && fieldState(item, 'genre') !== 'deduit').length,
    sansAuteur: shelf.filter((item) => !isMagazine(item) && !shown(item, 'auteurs')).length,
    series: ids.length,
    seriesTotalDit: ids.filter((id) => knownTotal(totals.get(id))).length,
    seriesSansTrou: ids.filter((id) => { const album = seriesAlbum(shelf, id); return album.slots.length > 1 && !album.incertain && !album.manquants.length && album.slots.every(({ item }) => isOnShelf(item)); }).length,
    seriesLuesSansTotal: seriesRead(items, totals, { loose: true }).length,
    pretsEnCours: items.reduce((sum, item) => sum + (item.prets ?? []).filter(({ rendu }) => !rendu).length, 0),
    lus: items.filter(isRead).length,
  };
}

/** Le texte à copier : des nombres seulement, ni titre ni auteur ni genre. own : la bibliothèque est-elle à soi. */
export function trophySurveyText(values, missing, { own = true, version = '' } = {}) {
  const lines = TROPHIES.map(({ id, nom, compte }) => `${nom} (${compte}) : ${values[id]}`);
  const m = missing;
  return [
    `Relevé des trophées${version ? `, version ${version}` : ''} — bibliothèque ${own ? 'à vous' : 'partagée avec vous'}`,
    ...lines,
    `Ne comptent pas : ${m.lecturesSansFin} lectures terminées sans date de fin (comptent pour Lecteurice, pas pour Belle endormie) ; ${m.sansAnnee} volumes sans année sûre ; ${m.genresDeduits} genres déduits et ${m.sansGenre} volumes sans genre ; ${m.sansAuteur} sans auteurice sûr·e.`,
    `Dates d'achat saisies : ${m.achatsDates} volumes. Volumes lus : ${m.lus}. Prêts en cours : ${m.pretsEnCours}.`,
    `Séries : ${m.series} ; nombre de tomes dit pour ${m.seriesTotalDit} ; ${m.seriesSansTrou} sans trou jusqu'au dernier tome connu ; ${m.seriesLuesSansTotal} lues jusqu'au dernier tome connu.`,
  ].join('\n');
}

// ——— Second temps (1.89.0) : paliers, obtentions, textes ———

/** Seuils des trois paliers, fixés le 2026-12-24 d'après le relevé de la vraie collection. */
export const THRESHOLDS = {
  catalogue: [100, 500, 1000], integrale: [1, 5, 15], rayons: [4, 8, 12], siecle: [4, 8, 10],
  explorateur: [10, 30, 60], rencontres: [100, 500, 1200], premiersPas: [3, 8, 15],
  lecteur: [25, 100, 250], traite: [1, 3, 8], endormie: [3, 10, 25], passeur: [1, 5, 15],
};
/** Motif gravé sur chaque médaille (js/exlibris.js). */
export const MEDAL_MOTIFS = {
  catalogue: 'cle', integrale: 'couronne', rayons: 'de', siecle: 'sablier', explorateur: 'boussole', rencontres: 'masque',
  premiersPas: 'lanterne', lecteur: 'livre', traite: 'plume', endormie: 'lune', passeur: 'navire',
};
export const LEVEL_NAMES = ['', 'Premier palier', 'Deuxième palier', 'Troisième palier'];
/** Métal de la médaille, par palier (S197). */
export const METALS = ['', 'Bronze', 'Argent', 'Or'];
export const FAMILIES = ['Collectionner', 'Découvrir', 'Lire', 'Partager'];
const byId = Object.fromEntries(TROPHIES.map((trophy) => [trophy.id, trophy]));
export const trophyOf = (id) => byId[id];

/** Palier atteint par une valeur : 0 à 3. */
export const levelOf = (id, value) => THRESHOLDS[id].filter((step) => value >= step).length;

/** Vers le palier suivant : { cible, valeur, palier } ; null au dernier. */
export function nextStep(id, value, niveau) {
  if (niveau >= 3) return null;
  return { cible: THRESHOLDS[id][niveau], valeur: Math.min(value, THRESHOLDS[id][niveau]), palier: niveau + 1 };
}

/** Parmi les trophées obtenus, celui dont le palier suivant est le plus proche (S197) : { id, cible, valeur, palier }, ou null. */
export function closestStep(values, obtenus, kinds = ['collection', 'personnel']) {
  return TROPHIES.filter(({ id, kind }) => obtenus[id] && kinds.includes(kind))
    .map(({ id }) => ({ id, ...nextStep(id, values[id] ?? 0, obtenus[id].niveau) }))
    .filter(({ cible, valeur }) => cible && valeur < cible)
    .sort((a, b) => b.valeur / b.cible - a.valeur / a.cible)[0] ?? null;
}

/**
 * Paliers nouveaux : [{ id, niveau }] pour chaque trophée dont la valeur dépasse le palier enregistré. kinds : sortes qui
 * peuvent avancer ici (en bibliothèque partagée, les lectures et prêts seulement).
 */
export function newLevels(values, obtenus = {}, kinds = ['collection', 'personnel']) {
  return TROPHIES.filter(({ id, kind }) => kinds.includes(kind) && levelOf(id, values[id] ?? 0) > (obtenus[id]?.niveau ?? 0))
    .map(({ id }) => ({ id, niveau: levelOf(id, values[id]) }));
}

/** Paliers franchis avant le dernier, avec leur jour (S141) : { 1: jour, 2: jour }, ou rien. */
const earlierSteps = ({ niveau, paliers }) => {
  const known = Object.fromEntries([1, 2].filter((step) => step < niveau && DAY.test(paliers?.[step] ?? '')).map((step) => [step, paliers[step]]));
  return Object.keys(known).length ? { paliers: known } : {};
};

/** Un palier de plus, sans oublier la date des précédents. */
export function withLevel(entry, niveau, date) {
  return { niveau, date, ...earlierSteps({ niveau, paliers: { ...entry?.paliers, ...(entry?.date ? { [entry.niveau]: entry.date } : {}) } }) };
}

/** Document enregistré, nettoyé : { obtenus: { id: { niveau 1-3, date | null, paliers? } }, ceremonie }. */
export function cleanTrophies(raw) {
  const obtenus = {};
  for (const [id, entry] of Object.entries(raw?.obtenus ?? {})) {
    if (!byId[id] || ![1, 2, 3].includes(entry?.niveau)) continue;
    obtenus[id] = { niveau: entry.niveau, date: DAY.test(entry.date ?? '') ? entry.date : null, ...earlierSteps(entry) };
  }
  return { obtenus, ceremonie: raw?.ceremonie === true };
}

/** Champs à écrire pour passer de before à after (S192) : { chemin: valeur }, undefined pour un palier retiré. Les autres paliers ne sont pas touchés. */
export function trophiesPatch(before, after) {
  const [old, next] = [cleanTrophies(before), cleanTrophies(after)];
  const ids = new Set([...Object.keys(old.obtenus), ...Object.keys(next.obtenus)]);
  const changed = [...ids].filter((id) => JSON.stringify(old.obtenus[id]) !== JSON.stringify(next.obtenus[id]));
  return { obtenus: Object.fromEntries(changed.map((id) => [id, next.obtenus[id]])), ...(!before || old.ceremonie !== next.ceremonie ? { ceremonie: next.ceremonie } : {}) };
}

/** Ce que reconnaît un palier : « 100 volumes possédés ou empruntés ». */
export const stepText = (id, niveau) => (THRESHOLDS[id][niveau - 1] === 1 && trophyOf(id).seul ? `1 ${trophyOf(id).seul}` : `${THRESHOLDS[id][niveau - 1]} ${trophyOf(id).compte}`);

/** L'annonce d'un palier gagné. */
export const announceText = (id, niveau) => `Trophée : ${trophyOf(id).nom}, ${LEVEL_NAMES[niveau].toLowerCase()} — ${stepText(id, niveau)}.`;

/** Deux relevés d'obtentions réunis (restauration d'une sauvegarde) : le palier le plus haut, avec sa date. Rien ne se perd. */
export function mergeTrophies(here, other) {
  const a = cleanTrophies(here);
  const b = cleanTrophies(other);
  const obtenus = { ...a.obtenus };
  for (const [id, entry] of Object.entries(b.obtenus)) {
    const known = obtenus[id];
    const [high, low] = !known || entry.niveau > known.niveau ? [entry, known] : [known, entry];
    obtenus[id] = { ...high, ...earlierSteps({ niveau: high.niveau, paliers: { ...low?.paliers, ...(low?.date ? { [low.niveau]: low.date } : {}), ...high.paliers } }) };
  }
  return { obtenus, ceremonie: a.ceremonie || b.ceremonie };
}
