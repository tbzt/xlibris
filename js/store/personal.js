// Espace personnel, hors volumes et lectures : phrases du Récit, file du Scanner, gammes, titres de magazines, trophées, Collation, archipel, expéditions, séries.

import { arrayUnion, collection, deleteDoc, deleteField, doc, runTransaction, setDoc } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { commitInBatches, db, state, track, update } from './core.js';
import { DEVICE } from '../device.js';
import { guardianPatch } from '../guardian.js';
import { claim } from '../lease.js';
import { ME } from '../readers.js';
import { trophiesPatch } from '../trophies.js';
import { upkeepPatch } from '../upkeep.js';
import { mergeWatch } from '../watch.js';

// --- Phrases du Récit (S142) ---

const phraseRef = (id) => doc(db, 'users', state.user.uid, 'phrases', id);

/** Phrases d'une bibliothèque et d'une personne, avec leur identifiant. */
export const getPhrases = (libraryId = state.libraryId, reader = ME) => [...state.phrases]
  .filter(([, { bibliotheque, lecteur = ME }]) => bibliotheque === libraryId && lecteur === reader).map(([id, phrase]) => ({ ...phrase, id }));

/** Enregistre une phrase (js/phrases.js) ; null l'efface. Retourne son identifiant. */
export function savePhrase(id, phrase) {
  const key = id ?? doc(collection(db, 'users', state.user.uid, 'phrases')).id;
  const phrases = new Map(state.phrases);
  const { id: ignored, ...data } = phrase ?? {};
  if (phrase) phrases.set(key, data);
  else phrases.delete(key);
  update({ phrases }); // affichage immédiat
  track(phrase ? setDoc(phraseRef(key), data) : deleteDoc(phraseRef(key)));
  return key;
}

// --- File de codes scannés (S19) : rafale et Scanner hors ligne ---

const burstRef = (code) => doc(db, 'users', state.user.uid, 'rafale', code);

/** Enregistre (ou remplace) une entrée ; hors ligne, Firestore la garde et l'envoie au retour du réseau. */
export function putBurstEntry(entry) {
  const rafale = [...state.rafale.filter(({ code }) => code !== entry.code), entry];
  update({ rafale }); // affichage immédiat
  return track(setDoc(burstRef(entry.code), entry));
}

export function deleteBurstEntries(codes) {
  const gone = new Set(codes);
  update({ rafale: state.rafale.filter(({ code }) => !gone.has(code)) });
  return commitInBatches(codes.map((code) => (batch) => batch.delete(burstRef(code))));
}

// --- Listes de gammes (S55) : espace personnel, déjà couvert par les règles ---

/** Enregistre la liste d'une gamme ; null l'efface. */
export function saveRange(id, range) {
  const gammes = new Map(state.gammes);
  if (range) gammes.set(id, range);
  else gammes.delete(id);
  update({ gammes }); // affichage immédiat
  const ref = doc(db, 'users', state.user.uid, 'gammes', id);
  return track(range ? setDoc(ref, range) : deleteDoc(ref));
}

// --- Titres de magazines (S170) : espace personnel, déjà couvert par les règles ---

/** Enregistre une fiche de titre (js/periodicals.js) par-dessus l'ancienne ; ses codes s'ajoutent (S171) ; null l'efface. */
export function savePeriodical(id, record) {
  const periodiques = new Map(state.periodiques);
  const codes = record?.codes?.length ? { codes: [...new Set([...(periodiques.get(id)?.codes ?? []), ...record.codes])] } : {};
  if (record) periodiques.set(id, { ...periodiques.get(id), ...record, ...codes });
  else periodiques.delete(id);
  update({ periodiques }); // affichage immédiat
  const ref = doc(db, 'users', state.user.uid, 'periodiques', id);
  return track(record ? setDoc(ref, { ...record, ...(record.codes?.length ? { codes: arrayUnion(...record.codes) } : {}) }, { merge: true }) : deleteDoc(ref));
}

// --- Trophées (S107) : seuls les paliers obtenus s'enregistrent ; espace personnel, déjà couvert par les règles ---

/** Paliers obtenus ({ obtenus, ceremonie }, js/trophies.js), null si jamais enregistrés, undefined tant que pas encore lus. */
export const getTrophies = () => state.trophees;

/** S192 : seuls les paliers changés partent : ceux gagnés sur un autre appareil entre-temps restent, avec leur date. */
export function saveTrophies(trophies) {
  const { obtenus, ...rest } = trophiesPatch(state.trophees, trophies);
  const ids = Object.keys(obtenus);
  const fields = [...ids.map((id) => `obtenus.${id}`), ...Object.keys(rest)];
  if (!fields.length) return Promise.resolve();
  update({ trophees: trophies }); // affichage immédiat
  const data = { ...rest, obtenus: Object.fromEntries(ids.map((id) => [id, obtenus[id] ?? deleteField()])) };
  return track(setDoc(doc(db, 'users', state.user.uid, 'settings', 'trophees'), data, { mergeFields: fields }));
}

// --- Le gardien : ses traits, son nom ; espace personnel, déjà couvert par les règles ---

/** Document du gardien (js/guardian.js), null si jamais enregistré, undefined tant que pas encore lu. */
export const getGuardian = () => state.gardien;

/** Seules les différences partent, par-dessus le document : deux appareils ne s'effacent ni un trait ni le nom. */
export function saveGuardian(guardian) {
  const patch = guardianPatch(state.gardien, guardian, deleteField());
  if (!patch) return Promise.resolve();
  update({ gardien: guardian }); // affichage immédiat
  return track(setDoc(doc(db, 'users', state.user.uid, 'settings', 'gardien'), patch, { merge: true }));
}

// --- Entretien (S110, S113) : ce qu'on y a refusé, laissé tel quel ou remis à plus tard ; espace personnel, déjà couvert par les règles ---

/** { refus, laisses, plusTard } (cleanUpkeep, js/upkeep.js), null si rien d'enregistré, undefined tant que pas lu. */
export const getUpkeep = () => state.entretien;

/** S113 : seules les différences partent, par-dessus le document : deux appareils ne s'effacent pas leurs choix. */
export function saveUpkeep(upkeep) {
  const patch = upkeepPatch(state.entretien, upkeep, deleteField());
  if (!patch) return Promise.resolve();
  update({ entretien: upkeep }); // affichage immédiat
  return track(setDoc(doc(db, 'users', state.user.uid, 'settings', 'entretien'), patch, { merge: true }));
}

// --- Recherche de fond réservée à un appareil (S130, js/lease.js) ; espace personnel, déjà couvert par les règles ---

const searchRef = () => doc(db, 'users', state.user.uid, 'settings', 'recherche');
const leaseSeen = new Map(); // bibliothèque → dernière réservation d'un autre appareil vue ici : { par, tour, le }

/** Prend ou renouvelle la réservation de cette bibliothèque. false : un autre appareil cherche. En cas d'empêchement, on cherche quand même. */
export async function claimSearch(libraryId) {
  try {
    return await runTransaction(db, async (transaction) => {
      const held = (await transaction.get(searchRef())).data()?.[libraryId];
      const mine = claim(held, DEVICE, Date.now(), leaseSeen.get(libraryId));
      if (mine) transaction.set(searchRef(), { [libraryId]: mine }, { merge: true });
      else if (leaseSeen.get(libraryId)?.tour !== held.tour) leaseSeen.set(libraryId, { par: held.par, tour: held.tour, le: Date.now() });
      return Boolean(mine);
    });
  } catch (error) {
    console.warn('Réservation de la recherche :', error);
    return true;
  }
}
/** Rend la réservation : l'autre appareil peut chercher aussitôt. */
export function releaseSearch(libraryId) {
  if (!state.user) return;
  runTransaction(db, async (transaction) => {
    const held = (await transaction.get(searchRef())).data()?.[libraryId];
    if (held?.par === DEVICE) transaction.set(searchRef(), { [libraryId]: { ...held, jusqua: 0 } }, { merge: true });
  }).catch(() => {}); // elle expirera d'elle-même
}

// --- Archipel (S111) : la place des îles, par bibliothèque ; espace personnel, déjà couvert par les règles ---

/** { [id de bibliothèque]: { iles, largeur, hauteur } } (js/places.js), null si rien d'enregistré, undefined tant que pas lu. */
export const getIslandPlaces = () => state.archipel;

export function saveIslandPlaces(libraryId, places) {
  update({ archipel: { ...state.archipel, [libraryId]: places } }); // affichage immédiat
  return track(setDoc(doc(db, 'users', state.user.uid, 'settings', 'archipel'), { [libraryId]: places }, { merge: true }));
}

// --- Expéditions (S108) : les trois propositions de chaque bibliothèque ; espace personnel, déjà couvert par les règles ---

/** { [id de bibliothèque]: { liste, ecartees } } (js/expeditions.js), null si rien d'enregistré, undefined tant que pas lu. */
export const getExpeditions = () => state.expeditions;

export function saveExpeditions(libraryId, entry) {
  update({ expeditions: { ...state.expeditions, [libraryId]: entry } }); // affichage immédiat
  return track(setDoc(doc(db, 'users', state.user.uid, 'settings', 'expeditions'), { [libraryId]: entry }, { merge: true }));
}

// --- La veille (S180) : noms suivis, annonces et réponses ; espace personnel, déjà couvert par les règles ---

/** Veille d'une bibliothèque (js/watch.js), null si rien d'enregistré, undefined tant que pas lue. */
export const getWatch = (libraryId = state.libraryId) => (state.veille === undefined ? undefined : state.veille?.[libraryId] ?? null);

/** Seul le changement part, par-dessus le document : deux appareils ne s'effacent ni une annonce ni une réponse. */
export function saveWatch(libraryId, patch) {
  update({ veille: mergeWatch(state.veille ?? {}, { [libraryId]: patch }) }); // affichage immédiat
  return track(setDoc(doc(db, 'users', state.user.uid, 'settings', 'veille'), { [libraryId]: patch }, { merge: true }));
}

// --- Séries finies (S106) : le nombre de tomes, dit par l'utilisateur ; espace personnel, déjà couvert par les règles ---

/** Map id de série (js/series.js, seriesDocId) → { total, date } dits par vous, et { parus } lus à la Bédéthèque (S176). */
export const getSeriesTotals = () => state.series;

const seriesRef = (id) => doc(db, 'users', state.user.uid, 'series', id);
function keepSeries(id, entry) {
  const series = new Map(state.series);
  if (entry) series.set(id, entry);
  else series.delete(id);
  update({ series }); // affichage immédiat
}

/** Enregistre le total d'une série ; null l'efface. La liste des tomes parus n'est pas touchée : chaque écriture ne porte que ses champs. */
export function saveSeriesTotal(id, told) {
  const parus = state.series.get(id)?.parus;
  const total = Number.isInteger(told?.total) ? { total: told.total, date: told.date } : null;
  keepSeries(id, total || parus ? { ...total, ...(parus ? { parus } : {}) } : null);
  if (!total && !parus) return track(deleteDoc(seriesRef(id)));
  return track(setDoc(seriesRef(id), total ?? { total: deleteField(), date: deleteField() }, { mergeFields: ['total', 'date'] }));
}
/** S176 : les tomes parus (js/series.js, publishedOf) ; le total que vous avez dit reste. */
export function saveSeriesPublished(id, parus) {
  keepSeries(id, { ...state.series.get(id), parus });
  return track(setDoc(seriesRef(id), { parus }, { mergeFields: ['parus'] }));
}
