// Les trophées (S107, docs/proposition-ressenti-2.md § 2.3) : ce que chacun compte, recalculé d'après les fiches. Fonctions
// pures ; rien n'est compté à part. Premier temps (1.88.1) : les mesures et le relevé, pour fixer les seuils sur la vraie
// collection avant tout affichage.
//
// Garde-fous : un champ absent ou déduit (« deduit: true ») ne fait pas avancer ; ni prix, ni commande, ni façon d'acquérir
// (acheté, offert, d'occasion, emprunté : même avancée). « Belle endormie » exige une vraie date d'achat : l'entrée au
// catalogue ne suffit pas (la collection a été saisie d'un coup).

import { fieldState } from './evidence.js';
import { isOnShelf } from './finds.js';
import { archived, timesRead } from './reading.js';
import { normalize } from './search.js';
import { seriesAlbum, seriesDocId, tomeNumber } from './series.js';

const SLEEP_DAYS = 365;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Les onze trophées, par famille. kind : 'collection' (volumes de la bibliothèque) ou 'personnel' (lectures, prêts). */
export const TROPHIES = [
  { id: 'catalogue', famille: 'Collectionner', nom: 'Catalogue', compte: 'volumes possédés ou empruntés', kind: 'collection' },
  { id: 'integrale', famille: 'Collectionner', nom: 'Intégrale', compte: 'séries complètes', kind: 'collection' },
  { id: 'rayons', famille: 'Collectionner', nom: 'Cinq rayons', compte: 'sortes d\'objets', kind: 'collection' },
  { id: 'siecle', famille: 'Collectionner', nom: 'Le siècle', compte: 'décennies d\'édition', kind: 'collection' },
  { id: 'explorateur', famille: 'Découvrir', nom: 'Explorateur', compte: 'genres présents', kind: 'collection' },
  { id: 'rencontres', famille: 'Découvrir', nom: 'Rencontres', compte: 'auteurs différents', kind: 'collection' },
  { id: 'premiersPas', famille: 'Découvrir', nom: 'Premiers pas', compte: 'genres où une lecture est terminée', kind: 'personnel' },
  { id: 'lecteur', famille: 'Lire', nom: 'Lecteur', compte: 'lectures terminées', kind: 'personnel' },
  { id: 'traite', famille: 'Lire', nom: 'D\'une traite', compte: 'séries lues en entier', kind: 'personnel' },
  { id: 'endormie', famille: 'Lire', nom: 'Belle endormie', compte: 'lus plus d\'un an après leur arrivée', kind: 'personnel' },
  { id: 'passeur', famille: 'Partager', nom: 'Passeur', compte: 'prêts rendus', kind: 'personnel' },
];

/** Valeur montrable d'un champ : rempli et non déduit, sinon null. */
function shown(item, field) {
  const value = item.meta?.[field];
  const filled = Array.isArray(value) ? value.length > 0 : value != null && String(value).trim() !== '';
  return filled && fieldState(item, field) !== 'deduit' ? value : null;
}
const key = (text) => normalize(String(text)).replace(/\s+/g, ' ').trim();
const decadeOf = (item) => {
  const year = Number(shown(item, 'annee'));
  return Number.isInteger(year) && year > 0 ? Math.floor(year / 10) * 10 : null;
};
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
const isRead = (item) => timesRead(item) > 0;

/** Séries dont chaque tome numéroté, de 1 au total dit (ou au plus grand tome connu si loose), est lu. */
function seriesRead(items, totals, { loose = false } = {}) {
  const ids = [...new Set(items.map(seriesDocId).filter(Boolean))];
  return ids.filter((id) => {
    const album = seriesAlbum(items, id, totals.get(id));
    if (!album || album.slots.length < 2) return false;
    if (!loose && (album.total == null || album.depasse)) return false;
    // un tome lu peut être un doublon souhaité ou rendu : on regarde tous les volumes du numéro
    return album.slots.every(({ n }) => items.some((item) => seriesDocId(item) === id && tomeNumber(item.meta.tome) === n && isRead(item)));
  }).length;
}

/**
 * Valeur de chaque trophée, d'après tous les volumes de la bibliothèque (lectures de la personne affichée) et les totaux de
 * séries dits (Map id → { total }). → { id: nombre }.
 */
export function progress(items, totals = new Map()) {
  const shelf = items.filter(isOnShelf);
  const set = (list) => new Set(list.filter((value) => value != null)).size;
  const genres = (list) => list.map((item) => shown(item, 'genre')).filter(Boolean).map(key);
  const ids = [...new Set(shelf.map(seriesDocId).filter(Boolean))];
  return {
    catalogue: shelf.length,
    integrale: ids.filter((id) => seriesAlbum(shelf, id, totals.get(id))?.complete).length,
    rayons: set(shelf.map(({ type }) => type)),
    siecle: set(shelf.map(decadeOf)),
    explorateur: set(genres(shelf)),
    rencontres: set(shelf.flatMap((item) => shown(item, 'auteurs') ?? []).map(key)),
    premiersPas: set(genres(items.filter(isRead))),
    lecteur: items.reduce((sum, item) => sum + timesRead(item), 0),
    traite: seriesRead(items, totals),
    endormie: items.filter((item) => {
      const bought = item.manuel?.dateAchat;
      if (!DAY.test(bought ?? '')) return false;
      return archived(item).some(({ statut, fin }) => statut === 'lu' && DAY.test(fin ?? '') && daysBetween(bought, fin) > SLEEP_DAYS);
    }).length,
    passeur: items.reduce((sum, item) => sum + (item.prets ?? []).filter(({ rendu }) => rendu).length, 0),
  };
}

/** Ce qui ne pourra pas compter, pour fixer des seuils réalistes. */
export function gaps(items, totals = new Map()) {
  const shelf = items.filter(isOnShelf);
  const readings = items.flatMap((item) => archived(item).filter(({ statut }) => statut === 'lu'));
  const deduced = (field) => shelf.filter((item) => item.meta?.[field] != null && String(item.meta[field]).trim() && fieldState(item, field) === 'deduit').length;
  const ids = [...new Set(shelf.map(seriesDocId).filter(Boolean))];
  return {
    lecturesSansFin: readings.filter(({ fin }) => !DAY.test(fin ?? '')).length,
    sansAnnee: shelf.filter((item) => decadeOf(item) == null).length,
    achatsDates: shelf.filter((item) => DAY.test(item.manuel?.dateAchat ?? '')).length,
    genresDeduits: deduced('genre'),
    sansGenre: shelf.filter((item) => !shown(item, 'genre') && fieldState(item, 'genre') !== 'deduit').length,
    sansAuteur: shelf.filter((item) => !shown(item, 'auteurs')).length,
    series: ids.length,
    seriesTotalDit: ids.filter((id) => totals.has(id)).length,
    seriesSansTrou: ids.filter((id) => { const album = seriesAlbum(shelf, id); return album.slots.length > 1 && !album.manquants.length && album.slots.every(({ item }) => isOnShelf(item)); }).length,
    seriesLuesSansTotal: seriesRead(items, totals, { loose: true }),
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
    `Ne comptent pas : ${m.lecturesSansFin} lectures terminées sans date de fin (comptent pour Lecteur, pas pour Belle endormie) ; ${m.sansAnnee} volumes sans année sûre ; ${m.genresDeduits} genres déduits et ${m.sansGenre} volumes sans genre ; ${m.sansAuteur} sans auteur sûr.`,
    `Dates d'achat saisies : ${m.achatsDates} volumes. Volumes lus : ${m.lus}. Prêts en cours : ${m.pretsEnCours}.`,
    `Séries : ${m.series} ; nombre de tomes dit pour ${m.seriesTotalDit} ; ${m.seriesSansTrou} sans trou jusqu'au dernier tome connu ; ${m.seriesLuesSansTotal} lues jusqu'au dernier tome connu.`,
  ].join('\n');
}
