// File de codes scannés (S19) : scan en rafale et Scanner hors ligne. Fonctions pures.
//
// Chaque code lu en rafale, ou hors ligne en mode Ajouter, devient une entrée de users/{uid}/rafale/{code} :
// gardée par Firestore même sans réseau, retrouvée sur les autres appareils du compte. Les sources sont interrogées
// au retour du réseau ; l'utilisateur coche puis ajoute. Rien n'entre dans la bibliothèque sans son geste.

import { parseCode } from './isbn.js';
import { buildItem, consistentPicks, detectedKind, mergeCandidates } from './merge.js';

export const BURST_STATES = { attente: 'en attente', trouve: 'trouvé', inconnu: 'inconnu des sources', erreur: 'erreur' };

/** Code canonique (ISBN-13, EAN-13) et nature ; null si illisible. */
export function canonical(code) {
  const parsed = parseCode(code);
  if (!parsed) return null;
  if (parsed.kind === 'isbn') return { code: parsed.isbn13, kind: 'isbn' };
  // S50 : un code hors ISBN ne dit pas ce qu'est l'objet (disque, film, boîte de jeu, magazine). « disque » : anciennes entrées.
  return { code: parsed.kind === 'upc' ? `0${parsed.code}` : parsed.code, kind: 'objet', raw: parsed };
}

/** Nouvelle entrée de la file ; null si le code est illisible. */
export function newEntry(code, libraryId, date) {
  const found = canonical(code);
  if (!found) return null;
  return { code: found.code, kind: found.kind, bibliotheque: libraryId, ajoute: date, statut: 'attente', essais: 0 };
}

/**
 * Entrée après interrogation des sources (groups : { [source]: [candidats] }, le premier retenu ; failures : nombre
 * de sources en erreur). Toutes en erreur : 'erreur' (réseau, à retenter) ; aucune notice : 'inconnu' ; sinon 'trouve'
 * avec la fiche fusionnée, code scanné compris.
 */
export function resolveEntry(entry, groups, { type, date, failures = 0, total = Object.keys(groups).length }) {
  const firstPicks = Object.fromEntries(Object.entries(groups).filter(([, list]) => list?.length).map(([source, list]) => [source, list[0]]));
  const essais = (entry.essais ?? 0) + 1;
  if (!Object.keys(firstPicks).length) {
    return { ...entry, essais, statut: total > 0 && failures >= total ? 'erreur' : 'inconnu', verifie: date };
  }
  // S50 : la catégorie reconnue (« jdr ») donne l'ordre de confiance des sources.
  const { picks } = consistentPicks(firstPicks, detectedKind(firstPicks) ?? type);
  const detected = detectedKind(picks); // S28 : « single:cd » l'emporte sur « cd »
  const merged = mergeCandidates(picks, detected ?? type, date);
  const key = entry.kind === 'isbn' ? 'isbn' : 'ean';
  return {
    ...entry,
    essais,
    statut: 'trouve',
    verifie: date,
    ...(detected ? { type: detected } : {}),
    fiche: { meta: merged.meta, ids: { [key]: entry.code, ...merged.ids }, sources: merged.sources },
  };
}

/**
 * Volume à ajouter depuis une entrée trouvée (sans id). Type : celui que donne la source (disque, film, jeu de rôle), sinon,
 * pour un ISBN, celui choisi pour les livres. Un autre code sans catégorie connue ne s'ajoute pas d'ici (S50).
 */
export function entryToItem(entry, { bookType, possession }) {
  if (entry.statut !== 'trouve' || !entry.fiche) throw new Error(`Code ${entry.code} : pas de fiche.`);
  const type = entry.type ?? (entry.kind === 'isbn' ? bookType : null);
  if (!type) throw new Error(`Code ${entry.code} : catégorie à choisir.`);
  return buildItem(entry.fiche, { type, possession });
}

/** Entrées à interroger : en attente, ou en erreur (réseau), d'abord les plus anciennes. */
export const toResolve = (entries) => entries
  .filter(({ statut }) => statut === 'attente' || statut === 'erreur')
  .sort((a, b) => a.ajoute.localeCompare(b.ajoute));
