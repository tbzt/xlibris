// Cercle d'amis (S82) : liens entre comptes, et copie limitée d'une bibliothèque. Fonctions pures.
//
// liens/{uid}__{courriel} : { de, nom, exlibris, vers, etat: 'invite' | 'accepte', uid?, nomVers?, exlibrisVers?, cree, maj }, lu par ces
//   deux comptes seulement. Accepté, il vaut dans les deux sens, mais ne montre rien : chacun choisit ensuite ce qu'il montre.
// catalogues/{uid}__{bibliothèque} : { de, nom, exlibris, bibliotheque, titre, lecteurs: [uid], publie, volumes }, écrit par le propriétaire,
//   lu par ses amis. Construit champ par champ : un champ ajouté plus tard aux fiches ne peut pas y entrer.

import { isPeriodical } from './isbn.js';
import { currentLoan } from './item-edit.js';
import { cleanProfile } from './profile.js';
import { canBeAsked } from './requests.js';
import { canonicalCode, normalize, queryWords } from './search.js';
import { SALLES, salleOf } from './style.js';

export const FRIENDS_MAX = 50;
const BYTES_MAX = 900_000; // un document Firestore tient en 1 Mio
export const linkId = (uid, email) => `${uid}__${email}`;
export const catalogueId = (uid, libraryId) => `${uid}__${libraryId}`;

export function newLink({ uid, nom, ...exlibris }, email, now) {
  return { de: uid, nom, exlibris, vers: email, etat: 'invite', cree: now, maj: now };
}
export const acceptedLink = (link, { uid, nom, ...exlibris }, now) => ({ ...link, etat: 'accepte', uid, nomVers: nom, exlibrisVers: exlibris, maj: now });

/** Liens → { amis: [{ uid, profil, lien }], recues, envoyees }, un ami n'y est qu'une fois même si chacun a invité l'autre. */
export function readLinks(links, uid) {
  const amis = new Map();
  for (const link of links.filter(({ etat }) => etat === 'accepte')) {
    const mine = link.de === uid;
    const other = mine ? link.uid : link.de;
    if (!other || other === uid || amis.has(other)) continue;
    amis.set(other, { uid: other, profil: cleanProfile({ nom: mine ? link.nomVers : link.nom, exlibris: mine ? link.exlibrisVers : link.exlibris }, mine ? link.vers : 'Un·e ami·e'), liens: links.filter((one) => one.de === other || one.uid === other) });
  }
  const waiting = links.filter(({ etat }) => etat === 'invite');
  return {
    amis: [...amis.values()].sort((a, b) => a.profil.nom.localeCompare(b.profil.nom, 'fr')),
    recues: waiting.filter(({ de }) => de !== uid && !amis.has(de)), envoyees: waiting.filter(({ de }) => de === uid),
  };
}

/** Ce qu'une bibliothèque montre : { salles: [clé de SALLES], envies }. */
export function cleanSharing(raw) {
  const salles = Object.keys(SALLES).filter((salle) => Array.isArray(raw?.salles) && raw.salles.includes(salle));
  return { salles, envies: raw?.envies === true };
}
export const sharesNothing = ({ salles, envies }) => !salles.length && !envies;

/** Volume montré aux amis, ou null. Jamais : prix, valeur, notes, emplacement, étiquettes, avis, lectures, à qui il est prêté. */
export function friendVolume(item, sharing) {
  const wished = item.possession === 'wishlist';
  if (item.horsCercle || !(wished ? sharing.envies : item.possession === 'possede' && sharing.salles.includes(salleOf(item.type)))) return null;
  const { titre, sousTitre, tome, serie, gamme, auteurs, editeur, annee, genre, couvertureUrl } = item.meta;
  const code = item.ids?.isbn ?? item.ids?.ean;
  const volume = {
    id: item.id, type: item.type, titre, sousTitre, tome, serie, gamme, auteurs: auteurs?.length ? [...auteurs] : null, editeur, annee, genre, code,
    couverture: /^https:\/\//.test(couvertureUrl ?? '') ? couvertureUrl : null,
    voulu: wished || null, prete: currentLoan(item) ? true : null, fichier: !wished && !canBeAsked(item) ? true : null,
  };
  return Object.fromEntries(Object.entries(volume).filter(([, value]) => value != null && value !== ''));
}

export function buildCatalogue({ uid, nom, ...exlibris }, library, items, sharing, friends, date) {
  const volumes = items.map((item) => friendVolume(item, sharing)).filter(Boolean).sort((a, b) => a.titre.localeCompare(b.titre, 'fr', { numeric: true }));
  const catalogue = { de: uid, nom, exlibris, bibliotheque: library.id, titre: library.nom, lecteurs: friends.slice(0, FRIENDS_MAX), publie: date, volumes };
  if (new TextEncoder().encode(JSON.stringify(catalogue)).length > BYTES_MAX) throw new Error('Trop de volumes pour une seule copie : montrez moins de rayons.');
  return catalogue;
}
/** Contenu, date exclue : évite de réécrire un catalogue inchangé. */
export const catalogueKey = ({ publie, ...catalogue }) => JSON.stringify(sorted(catalogue));
/** Champs dans l'ordre alphabétique : Firestore ne rend pas un document dans l'ordre où il a été écrit. */
const sorted = (value) => (Array.isArray(value) ? value.map(sorted) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map((name) => [name, sorted(value[name])])) : value);

/** Volume d'un catalogue → forme d'un volume, pour les couvertures, les plaques et la demande d'emprunt. */
export const asItem = ({ id, type, titre, sousTitre, tome, serie, gamme, auteurs, editeur, annee, genre, code, couverture, voulu, fichier }) => ({
  id, type, possession: voulu ? 'wishlist' : 'possede', supports: [fichier ? 'pdf' : 'papier'], ids: code ? { isbn: code } : {}, sources: [], lecture: { statut: null },
  meta: { titre, ...Object.fromEntries(Object.entries({ sousTitre, tome, serie, gamme, auteurs, editeur, annee, genre, couvertureUrl: couverture }).filter(([, value]) => value != null)) },
});

const plain = (text) => normalize(String(text ?? '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Qui, dans le cercle, possède ce volume ? Par code, sinon par titre entier et tome. → [{ catalogue, volume }], une fois par personne.
 */
export function friendsWith(catalogues, { code = null, titre = null, tome = null }) {
  const wanted = code && !isPeriodical(code) ? canonicalCode(code) : null; // S170 : le code d'un magazine vaut pour tous ses numéros
  const name = plain(titre);
  return catalogues.flatMap((catalogue) => {
    const volume = catalogue.volumes.find((one) => !one.voulu && ((wanted && one.code && canonicalCode(one.code) === wanted)
      || (name && [one.titre, one.serie].some((text) => plain(text) === name) && plain(one.tome) === plain(tome))));
    return volume ? [{ catalogue, volume }] : [];
  }).filter(({ catalogue }, index, all) => all.findIndex((other) => other.catalogue.de === catalogue.de) === index);
}

/** Recherche dans un catalogue : tous les mots, n'importe où. */
export function searchVolumes(volumes, query) {
  const words = queryWords(query).map((word) => word.replace(/^t(\d+)$/, '$1'));
  return words.length ? volumes.filter((volume) => {
    const text = normalize([volume.titre, volume.sousTitre, volume.serie, volume.gamme, volume.tome, volume.editeur, volume.genre, ...(volume.auteurs ?? [])].filter(Boolean).join(' '));
    return words.every((word) => text.includes(word));
  }) : volumes;
}
