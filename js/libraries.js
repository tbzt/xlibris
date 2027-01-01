// Bibliothèques et lectures personnelles : fonctions pures, sans Firestore.
//
// Un volume vit dans une bibliothèque (libraries/{libId}/items/{id}), partagée entre ses membres.
// Le statut de lecture et les états JdR sont personnels (users/{uid}/lectures/{clé}) :
// le store les retire du volume à l'écriture et les y replace à la lecture.

import { isMagazine, titleWithTome } from './issues.js';
import { hasProgress } from './progress.js';
import { isMusic } from './reading.js';

export const ROLE_LABELS = { proprietaire: 'Propriétaire', editeur: 'Éditeurice', lecteur: 'Lecteurice' };
export const EDIT_ROLES = ['proprietaire', 'editeur'];
export const INVITE_ROLES = ['lecteur', 'editeur'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Courriel en minuscules ; lève une erreur s'il est illisible. */
export function normalizeEmail(value) {
  const email = String(value ?? '').trim().toLowerCase();
  if (!EMAIL.test(email)) throw new Error(`Courriel illisible : ${value || '(vide)'}.`);
  return email;
}

/** Identifiant de l'invitation : une par bibliothèque et par courriel. */
export const invitationId = (libId, email) => `${libId}__${normalizeEmail(email)}`;
const NAME_MAX = 60;

/** Clé du document de lecture personnelle. Les identifiants Firestore ne contiennent pas « __ ». */
export const readingKey = (libId, itemId) => `${libId}__${itemId}`;

/** La bibliothèque principale d'un compte porte l'identifiant du compte : sa création est idempotente. */
export const mainLibraryId = (uid) => uid;

export function cleanLibraryName(name) {
  const clean = String(name ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) throw new Error('Donnez un nom à la bibliothèque.');
  if (clean.length > NAME_MAX) throw new Error(`Nom trop long (${NAME_MAX} caractères au plus).`);
  return clean;
}

/** Nom proposé pour la bibliothèque principale : « Bibliothèque de Prénom ». */
export function defaultLibraryName(displayName) {
  const first = String(displayName ?? '').trim().split(/\s+/)[0];
  return first ? `Bibliothèque de ${first}` : 'Ma bibliothèque';
}

export function newLibrary(uid, name, date) {
  return { nom: cleanLibraryName(name), proprietaire: uid, membres: { [uid]: 'proprietaire' }, membresIds: [uid], creeLe: date };
}

export const roleOf = (library, uid) => library?.membres?.[uid] ?? null;
export const canEdit = (library, uid) => EDIT_ROLES.includes(roleOf(library, uid));

/** Bibliothèques triées : la principale, puis celles que l'on possède, puis les autres, par nom. */
export function sortLibraries(libraries, uid) {
  const rank = (library) => (library.id === mainLibraryId(uid) ? 0 : library.proprietaire === uid ? 1 : 2);
  return [...libraries].sort((a, b) => rank(a) - rank(b) || a.nom.localeCompare(b.nom, 'fr'));
}

/** Bibliothèque à afficher : celle des réglages si elle est accessible, sinon la principale, sinon la première. */
export function pickActiveLibrary(libraries, wanted, uid) {
  const ids = libraries.map(({ id }) => id);
  if (ids.includes(wanted)) return wanted;
  if (ids.includes(mainLibraryId(uid))) return mainLibraryId(uid);
  return ids[0] ?? null;
}

const hasReading = (lecture) => Boolean(lecture && (lecture.statut || lecture.debut || lecture.fin || lecture.passees?.length)); // S60 : sans statut, l'historique reste
const hasReview = (avis) => Boolean(avis && (avis.note || avis.texte));
const hasListening = (ecoute) => Boolean(ecoute && (ecoute.prefere || ecoute.derniere || ecoute.passees?.length)); // disques (S26)

/**
 * Sépare un volume en partie commune (stockée dans la bibliothèque) et partie personnelle.
 * personal vaut null quand il n'y a rien de personnel à garder.
 */
export function splitItem(item) {
  const { lecture, jdr, avis, ecoute, suivi, ...rest } = item;
  const shared = { ...rest };
  if (jdr) {
    const { etats, parties, ...otherRpg } = jdr;
    if (Object.keys(otherRpg).length) shared.jdr = otherRpg;
  }
  if (!isMusic(item)) shared.lecture = { statut: null }; // forme commune attendue par le schéma
  const etats = jdr?.etats?.length ? [...jdr.etats] : [];
  const parties = jdr?.parties ?? []; // S73 : carnet, personnel comme les états
  const personal = hasReading(lecture) || etats.length || parties.length || hasProgress(suivi) || hasReview(avis) || hasListening(ecoute)
    ? {
      lecture: { statut: lecture?.statut ?? null, debut: lecture?.debut ?? null, fin: lecture?.fin ?? null, ...(lecture?.passees?.length ? { passees: lecture.passees } : {}) },
      etats,
      ...(parties.length ? { parties } : {}),
      ...(hasProgress(suivi) ? { suivi } : {}), // S75
      ...(hasReview(avis) ? { avis: { note: avis.note ?? null, texte: avis.texte ?? '' } } : {}),
      ...(hasListening(ecoute) ? { ecoute: { prefere: ecoute.prefere === true, derniere: ecoute.derniere ?? null, ...(ecoute.passees?.length ? { passees: ecoute.passees } : {}) } } : {}),
    }
    : null;
  return { shared, personal };
}

/** Replace la partie personnelle dans un volume lu depuis la bibliothèque. */
export function overlayItem(item, personal) {
  const avis = personal?.avis ? { avis: { ...personal.avis } } : {};
  if (isMusic(item)) {
    const { lecture, avis: ignored, ecoute: alsoIgnored, suivi, ...rest } = item;
    const ecoute = personal?.ecoute && hasListening(personal.ecoute)
      ? { ecoute: Object.fromEntries(Object.entries(personal.ecoute).filter(([, value]) => value)) }
      : {};
    return { ...rest, ...avis, ...ecoute };
  }
  const { avis: ignored, ecoute: alsoIgnored, suivi: ignoredToo, ...shared } = item;
  const result = { ...shared, ...avis, ...(hasProgress(personal?.suivi) ? { suivi: personal.suivi } : {}), lecture: personal?.lecture ? { ...personal.lecture } : { statut: null } };
  if (item.type === 'jdr' || personal?.etats?.length || personal?.parties?.length) {
    result.jdr = { ...item.jdr, etats: [...(personal?.etats ?? [])], ...(personal?.parties?.length ? { parties: personal.parties } : {}) };
  }
  return result;
}

const isObject = (value) => value !== null && typeof value === 'object';

/** Même contenu, quel que soit l'ordre des champs (Firestore rend le sien) ; un champ absent vaut undefined. */
function sameContent(a, b) {
  if (a === b) return true;
  if (!isObject(a) || !isObject(b) || Array.isArray(a) !== Array.isArray(b)) return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => sameContent(a[key], b[key]));
}

/** Deux lectures qui s'affichent pareil : seule leur date d'écriture (maj) peut différer. */
export const sameReading = (a, b) => a === b || (Boolean(a && b) && sameContent({ ...a, maj: null }, { ...b, maj: null }));

/**
 * Volumes affichés (S86) : seuls ceux dont le volume ou la lecture a changé sont recréés, et current est rendu tel quel si rien
 * n'a changé. L'écho d'une lecture écrite ici ne redessine donc plus la Collection. personalOf(item) : sa lecture ;
 * cache : WeakMap gardée d'un appel à l'autre. mark(affiché, volume, lecture) : de quoi l'affiché vient (S129, js/store.js).
 */
export function overlayItems(rawItems, personalOf, current, cache, mark = (result) => result) {
  const next = rawItems.map((item) => {
    const personal = personalOf(item);
    const known = cache.get(item);
    const result = known && sameReading(known.personal, personal) ? known.result : mark(overlayItem(item, personal), item, personal);
    cache.set(item, { personal, result });
    return result;
  });
  // Une bibliothèque vide rend un nouveau tableau : « rien encore lu » et « rien dedans » ne s'affichent pas pareil.
  return next.length && next.length === current.length && next.every((item, index) => item === current[index]) ? current : next;
}

/** Résumé du volume gardé avec la lecture : le Bilan compte les lectures de toutes les bibliothèques. */
export function readingSnapshot(item) {
  const { auteurs, pages, editeur } = item.meta ?? {};
  // S170 : loin de sa fiche, un numéro à accroche doit dire son magazine : « Les voisins diaboliques, Casus Belli n° 58 ».
  const [titre, tome] = isMagazine(item) ? [titleWithTome(item.meta, item.type)] : [item.meta?.titre, item.meta?.tome];
  return {
    type: item.type,
    titre: titre ?? '',
    ...(tome ? { tome: String(tome) } : {}),
    ...(auteurs?.length ? { auteur: auteurs[0] } : {}),
    ...(pages ? { pages } : {}),
    ...(editeur ? { editeur } : {}), // S18 : statistiques par éditeur et par univers
    ...(item.univers?.valeur ? { univers: item.univers.valeur } : {}),
  };
}

/** Document de lecture personnelle, ou null s'il n'y a rien à garder. */
export function readingRecord(libId, item, date, lecteur = '') {
  const { personal } = splitItem(item);
  if (!personal) return null;
  return { bibliotheque: libId, item: item.id, ...personal, volume: readingSnapshot(item), maj: date, ...(lecteur ? { lecteur } : {}) };
}

/** Lectures personnelles → volumes simplifiés pour yearStats (titre, type, pages, lecture). */
export function readingsAsItems(records) {
  return records.map(({ key, bibliotheque, item, lecture, volume }) => ({
    id: key ?? readingKey(bibliotheque, item),
    type: volume?.type ?? 'livre',
    meta: {
      titre: volume?.titre ?? '', ...(volume?.tome ? { tome: volume.tome } : {}), auteurs: volume?.auteur ? [volume.auteur] : [],
      ...(volume?.pages ? { pages: volume.pages } : {}), ...(volume?.editeur ? { editeur: volume.editeur } : {}),
    },
    ...(volume?.univers ? { univers: { valeur: volume.univers } } : {}),
    lecture,
  }));
}

/** Membres d'une bibliothèque, propriétaire d'abord : [{ uid, role, nom, email }]. */
export function membersOf(library) {
  const order = { proprietaire: 0, editeur: 1, lecteur: 2 };
  return Object.entries(library?.membres ?? {})
    .map(([uid, role]) => ({ uid, role, nom: library.profils?.[uid]?.nom ?? '', email: library.profils?.[uid]?.email ?? '' }))
    .sort((a, b) => order[a.role] - order[b.role] || (a.nom || a.email).localeCompare(b.nom || b.email, 'fr'));
}

/**
 * Verdict du mode Vérifier sur toutes les bibliothèques. groups : [{ library, items }], la bibliothèque affichée en premier.
 * Ordre : possédé ici, possédé ailleurs, attendu (S57 : déjà commandé), wishlist ici, wishlist ailleurs, emprunté à une médiathèque (S29), absent.
 */
export function verdictAcross(groups, matchesOf) {
  const [active, ...others] = groups;
  const found = groups.flatMap(({ library, items }) => matchesOf(items).map((item) => ({ item, library })));
  const here = (possession) => found.some(({ item, library }) => library.id === active?.library.id && item.possession === possession);
  const elsewhere = (possession) => found.find(({ item, library }) => library.id !== active?.library.id && item.possession === possession);
  const several = others.length > 0;
  if (here('possede')) return { kind: 'possede', text: 'Déjà possédé', found };
  if (elsewhere('possede')) return { kind: 'possede', text: `Déjà dans « ${elsewhere('possede').library.nom} »`, found };
  if (here('attendu')) return { kind: 'attendu', text: 'Déjà commandé', found };
  if (elsewhere('attendu')) return { kind: 'attendu', text: `Déjà commandé, dans « ${elsewhere('attendu').library.nom} »`, found };
  if (here('wishlist')) return { kind: 'wishlist', text: 'En wishlist', found };
  if (elsewhere('wishlist')) return { kind: 'wishlist', text: `Dans la wishlist de « ${elsewhere('wishlist').library.nom} »`, found };
  const borrowed = found.find(({ item }) => item.possession === 'emprunte')?.item;
  if (borrowed) {
    const read = borrowed.lecture?.statut === 'lu';
    const atHome = !borrowed.emprunt?.rendu;
    const text = atHome ? 'Emprunté, chez vous' : read ? 'Déjà lu, emprunté' : 'Déjà emprunté';
    return { kind: 'emprunte', text: `${text} (${borrowed.emprunt?.lieu ?? 'médiathèque'})`, found };
  }
  return { kind: 'absent', text: several ? 'Absent de vos bibliothèques' : 'Absent de la bibliothèque', found };
}
