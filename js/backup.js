// Format de sauvegarde JSON. Les clés API en sont volontairement absentes.

import { isPeriodicalRecord } from './periodicals.js';
import { localDay } from './day.js';
import { isAnthology } from './anthology.js';
import { isDeparture } from './departures.js';
import { cleanEntry } from './expeditions.js';
import { cleanWatch } from './watch.js';
import { isPhrase } from './phrases.js';
import { cleanUpkeep } from './upkeep.js';
import { cleanPlaces } from './places.js';
import { cleanGuardian } from './guardian.js';
import { cleanTrophies } from './trophies.js';
import { migrateItem } from './catalog.js';
import { overlayItem } from './libraries.js';
import { cleanSharing } from './circle.js';
import { cleanProfile } from './profile.js';
import { cleanReaders } from './readers.js';
import { isDay, validateItem } from './schema.js';

const FORMAT = 'bibliotheque';
const VERSION = 1; // S59 : gammes et file s'ajoutent sans changer de version ; une application plus ancienne les ignore

const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isDocumentId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 700 && !id.includes('/') && id !== '.' && id !== '..' && !/^__.*__$/.test(id);

/**
 * photos : { idItem: dataUrl } (vignettes de couverture), facultatif.
 * library : { id, nom } de la bibliothèque sauvegardée, facultatif (nom : S13 ; id : S59).
 * personal : { gammes: { id: liste }, periodiques: { id: fiche de titre } (S170), file: [entrée] } — listes de gammes et file du Scanner, propres à la personne (S59) ;
 * { personnes, lecteur, autresLectures } — personnes sans compte, celle dont les volumes portent les statuts ('' : le compte), et
 * les lectures des autres dans cette bibliothèque (S61) ;
 * { profil, exlibris, partage, lecturesSansVolume } — votre ex-libris, celui de la bibliothèque, ce qu'elle montre, lectures sans fiche (S192).
 * Les items portent les statuts de lecture de la personne qui exporte ; à l'import, ils deviennent ceux de qui importe.
 */
export function createBackup(items, settings, photos = {}, library = null, { gammes = {}, periodiques = {}, file = [], personnes = [], lecteur = '', autresLectures = [], florileges = {}, series = {}, departs = {}, phrases = {}, trophees = null, gardien = null, expeditions = null, veille = null, entretien = null, archipel = null, profil = null, exlibris = null, partage = null, lecturesSansVolume = [] } = {}) {
  return JSON.stringify(
    { format: FORMAT, version: VERSION, date: new Date().toISOString(), ...(library ? { bibliotheque: library } : {}), settings, items, photos, gammes, periodiques, file, personnes, lecteur, autresLectures, florileges, series, departs, phrases, ...(trophees ? { trophees } : {}), ...(gardien ? { gardien } : {}), ...(expeditions ? { expeditions } : {}), ...(veille ? { veille } : {}), ...(entretien ? { entretien } : {}), ...(archipel ? { archipel } : {}), ...(profil ? { profil } : {}), ...(exlibris ? { exlibris } : {}), ...(partage ? { partage } : {}), ...(lecturesSansVolume.length ? { lecturesSansVolume } : {}) },
    null,
    2,
  );
}

/** S176 : tomes parus d'une série (js/series.js, publishedOf). */
const isText = (value, max = 500) => value === null || (typeof value === 'string' && value.length <= max);
const isLink = (value) => value === null || (typeof value === 'string' && value.length <= 500 && value.startsWith('https://'));
const isPublished = (value) => isObject(value) && value.source === 'bedetheque' && isLink(value.url) && typeof value.date === 'string' && [true, false, null].includes(value.finie)
  && Array.isArray(value.tomes) && value.tomes.length >= 1 && value.tomes.length <= 300 && value.tomes.every((tome) => isObject(tome) && Number.isInteger(tome.n) && tome.n >= 1 && tome.n <= 300
    && isText(tome.titre) && isText(tome.editeur) && isText(tome.isbn, 20) && (tome.annee === null || Number.isInteger(tome.annee)) && isLink(tome.couvertureUrl) && isLink(tome.pageUrl));
/** S106 : total d'une série finie, tel que l'enregistre js/series.js (declareTotal). */
const isSeriesTotal = (value) => isObject(value) && ('total' in value || 'parus' in value) && Object.keys(value).every((key) => ['total', 'date', 'parus'].includes(key))
  && (!('total' in value) || (Number.isInteger(value.total) && value.total >= 1 && value.total <= 300 && typeof value.date === 'string')) && (!('parus' in value) || isPublished(value.parus));

const validOf = (values, isValid) => Object.fromEntries(Object.entries(isObject(values) ? values : {}).filter(([id, value]) => isDocumentId(id) && isValid(value)));

const nameOf = (item, index) => (typeof item?.meta?.titre === 'string' && item.meta.titre.trim() ? `« ${item.meta.titre} »` : `Volume n° ${index + 1}`);

// --- Rappel (S74) ---

const REMIND_DAYS = 30;
const FIRST_DAYS = 14;
const MIN_VOLUMES = 20;

/** Réglage « sauvegardes » : { idBibliothèque: { faite, plusTard } }, dates AAAA-MM-JJ. */
export const backupDates = (raw) => Object.fromEntries(Object.entries(isObject(raw) ? raw : {}).flatMap(([id, dates]) => {
  const known = Object.fromEntries(['faite', 'plusTard'].filter((name) => isDay(dates?.[name])).map((name) => [name, dates[name]]));
  return Object.keys(known).length ? [[id, known]] : [];
}));

/**
 * Dernière sauvegarde connue d'une bibliothèque (S85, revue n° 3, F11) : la plus récente entre celle notée pour tous les
 * appareils (réglage « sauvegardes ») et celle que cet appareil a gardée avant S74. Les Réglages et le rappel disent la même.
 */
export const lastBackupDay = (dates, local = null) => [dates?.faite, local].filter((value) => isDay(value)).sort().at(-1) ?? null;

/**
 * Faut-il rappeler la sauvegarde ? Un mois après la dernière si des fiches ont changé depuis ; jamais faite : après deux semaines
 * d'usage. Rien pour une petite bibliothèque, ni avant plusTard. → { depuis: jour | null, changes: n } ou null.
 */
export function backupReminder(items, { faite = null, plusTard = null, today }) {
  if (items.length < MIN_VOLUMES || (plusTard && plusTard > today)) return null;
  const daysSince = (day) => (Date.parse(today) - Date.parse(day.slice(0, 10))) / 86400000;
  if (!faite) {
    const first = items.map(({ dates }) => dates?.ajout).filter(Boolean).sort()[0];
    return first && daysSince(first) >= FIRST_DAYS ? { depuis: null, changes: items.length } : null;
  }
  const changes = items.filter(({ dates }) => localDay(dates?.maj ?? dates?.ajout ?? '') > faite).length;
  return changes && daysSince(faite) >= REMIND_DAYS ? { depuis: faite, changes } : null;
}

/** Ce qu'une sauvegarde faite maintenant ne saurait pas restituer (S59) : volumes refusés à l'import, photos non lues. */
export function backupProblems(items, photos = {}) {
  return {
    invalides: items.map((item, index) => ({ id: item.id, nom: nameOf(item, index), raisons: validateItem(item) })).filter(({ raisons }) => raisons.length),
    photosAbsentes: items.filter((item) => item.manuel?.photoCouverture && !photos[item.id]).length,
  };
}

const isRange = (range) => isObject(range) && typeof range.nom === 'string' && Array.isArray(range.volumes)
  && range.volumes.every((volume) => isObject(volume) && typeof volume.cle === 'string' && typeof volume.titre === 'string' && isObject(volume.vus));
const isEntry = (entry) => isObject(entry) && isDocumentId(entry.code) && typeof entry.statut === 'string' && typeof entry.ajoute === 'string';

/** S192 : une lecture dont la fiche n'existe plus, contrôlée comme si elle était sur une fiche vide. */
const isStray = (record) => isObject(record) && isDocumentId(record.item) && isDocumentId(record.bibliotheque) && isObject(record.lecture) && isObject(record.volume)
  && typeof record.volume.titre === 'string' && !validateItem(overlayItem({
    id: record.item, type: record.volume.type, possession: 'possede', supports: ['papier'], ids: {}, meta: { titre: record.volume.titre || 'Sans titre' }, lecture: { statut: null }, sources: [],
  }, record)).length;

/**
 * Lit une sauvegarde. S59 : un volume illisible est mis de côté et nommé (refuses), il n'empêche plus de retrouver les autres ;
 * l'écran le dit avant tout enregistrement. Lève une erreur si le fichier n'est pas une sauvegarde ou si rien n'y est lisible.
 * { items, settings, photos, gammes, file, refuses: [{ id, nom, raisons }], photosIgnorees, date, bibliotheque }
 */
export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Ce fichier n\'est pas du JSON valide : il est peut-être incomplet.');
  }
  if (data?.format !== FORMAT || !Array.isArray(data.items)) {
    throw new Error("Ce fichier n'est pas une sauvegarde de Tlön.");
  }
  if (data.version !== VERSION) {
    throw new Error(`Version de sauvegarde non prise en charge : ${data.version}.`);
  }

  const items = [];
  const refuses = [];
  const seen = new Set();
  data.items.forEach((item, index) => {
    const raisons = validateItem(item);
    if (seen.has(item?.id)) raisons.push('id en double');
    if (raisons.length) refuses.push({ id: item?.id ?? null, nom: nameOf(item, index), raisons });
    else {
      seen.add(item.id);
      items.push(migrateItem(item)); // S27 : cd, vinyle → album
    }
  });
  if (refuses.length && !items.length) {
    throw new Error(`Import annulé, rien n'a été modifié. Aucun volume lisible : ${refuses[0].nom}, ${refuses[0].raisons.join(', ')}.`);
  }
  const given = isObject(data.photos) ? Object.entries(data.photos) : [];
  const { personnes } = cleanReaders({ personnes: data.personnes });
  const knownReader = (id) => id === '' || personnes.some((person) => person.id === id);
  const byId = new Map(items.map((item) => [item.id, item]));
  const photos = Object.fromEntries(given.filter(([id, photo]) => seen.has(id) && typeof photo === 'string' && PHOTO.test(photo)));
  return {
    items,
    refuses,
    photos,
    photosIgnorees: given.length - Object.keys(photos).length,
    settings: isObject(data.settings) ? data.settings : null,
    gammes: Object.fromEntries(Object.entries(isObject(data.gammes) ? data.gammes : {}).filter(([id, range]) => isDocumentId(id) && isRange(range))),
    periodiques: validOf(data.periodiques, isPeriodicalRecord), // S170
    file: (Array.isArray(data.file) ? data.file : []).filter(isEntry),
    florileges: Object.fromEntries(Object.entries(isObject(data.florileges) ? data.florileges : {}).filter(([id, anthology]) => isDocumentId(id) && isAnthology(anthology))),
    series: Object.fromEntries(Object.entries(isObject(data.series) ? data.series : {}).filter(([id, total]) => isDocumentId(id) && isSeriesTotal(total))), // S106
    departs: validOf(data.departs, isDeparture), // S143
    phrases: validOf(data.phrases, isPhrase), // S142
    trophees: isObject(data.trophees) ? cleanTrophies(data.trophees) : null, // S107
    gardien: isObject(data.gardien) ? cleanGuardian(data.gardien) : null,
    expeditions: isObject(data.expeditions) ? cleanEntry(data.expeditions) : null, // S108
    veille: isObject(data.veille) ? cleanWatch(data.veille) : null, // S180
    entretien: isObject(data.entretien) ? cleanUpkeep(data.entretien) : null, // S110
    archipel: cleanPlaces(data.archipel), // S111 : null si absent
    personnes,
    lecteur: typeof data.lecteur === 'string' && knownReader(data.lecteur) ? data.lecteur : null, // null : ancien fichier
    autresLectures: (Array.isArray(data.autresLectures) ? data.autresLectures : []).filter((record) => isObject(record) && byId.has(record.item)
      && knownReader(record.lecteur ?? '') && isObject(record.lecture) && !validateItem(overlayItem(byId.get(record.item), record)).length),
    lecturesSansVolume: (Array.isArray(data.lecturesSansVolume) ? data.lecturesSansVolume : []).filter((record) => isStray(record) && knownReader(record.lecteur ?? '')), // S192
    profil: isObject(data.profil) ? cleanProfile(data.profil) : null,
    exlibris: isObject(data.exlibris) ? cleanProfile(data.exlibris) : null,
    partage: isObject(data.partage) ? cleanSharing(data.partage) : null,
    date: typeof data.date === 'string' && !Number.isNaN(Date.parse(data.date)) ? data.date : null,
    bibliotheque: typeof data.bibliotheque?.nom === 'string' ? data.bibliotheque : null,
  };
}

/**
 * Ce que l'import changerait, avant de le faire (S59). mode : 'merge' (ajoute et met à jour) ou 'replace' (retire aussi ce que
 * le fichier n'a pas). Un volume refusé mais présent dans la bibliothèque y reste : on ne perd pas la version en place.
 * { ajoutes, misAJour, retires: [id] }
 */
export function planRestore(current, { items, refuses = [] }, mode) {
  const here = new Set(current.map(({ id }) => id));
  const kept = new Set([...items, ...refuses].map(({ id }) => id));
  const misAJour = items.filter(({ id }) => here.has(id)).length;
  return { ajoutes: items.length - misAJour, misAJour, retires: mode === 'replace' ? current.map(({ id }) => id).filter((id) => !kept.has(id)) : [] };
}
