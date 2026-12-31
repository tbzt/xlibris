// File de codes scannés (S19) : file unique du Scanner depuis S52, hors ligne compris. Fonctions pures.
//
// Chaque code lu en rafale, ou hors ligne en mode Ajouter, devient une entrée de users/{uid}/rafale/{code} :
// gardée par Firestore même sans réseau, retrouvée sur les autres appareils du compte. Les sources sont interrogées
// au retour du réseau ; l'utilisateur coche puis ajoute. Rien n'entre dans la bibliothèque sans son geste.

import { parseCode } from './isbn.js';
import { issueNumber } from './issues.js';
import { splitPress } from './press-code.js';
import { buildItem, consistentPicks, defaultPicks, detectedKind, mergeCandidates } from './merge.js';
import { normalize } from './search.js';
import { tomeNumber } from './series.js';
import { parseTitleQuery } from './verify.js';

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
 * Entrée d'un magazine (S171) : l'EAN vaut pour tous les numéros d'un prix, l'entrée est donc rangée sous l'EAN et son extension, ou sous un
 * identifiant quand elle n'est pas lue : deux numéros ne s'écrasent pas. Aucun catalogue ne le connaît, rien n'est cherché.
 */
export const pressKey = ({ ean, extension }) => (extension ? `${ean}-${extension}` : null);
export const newPress = (press, libraryId, date, id) => ({
  code: pressKey(press) ?? `${press.ean}-${id}`, ean: press.ean, extension: press.extension ?? null, kind: 'periodique', bibliotheque: libraryId, ajoute: date, statut: 'inconnu', essais: 0,
});

/**
 * Entrée d'un objet sans code-barres (S52) : une photo, un titre, ou les deux ; à identifier. id : identifiant de document,
 * tenu dans `code` comme celui d'un code.
 */
export function newObject({ photo = null, titre = '' }, libraryId, date, id) {
  return {
    code: `objet-${id}`, kind: 'sans-code', bibliotheque: libraryId, ajoute: date, statut: 'inconnu', essais: 0,
    ...(titre.trim() ? { titre: titre.trim() } : {}), ...(photo ? { photo } : {}),
  };
}

const CANDIDATES_KEPT = 6; // par source : de quoi choisir une édition sans réinterroger, sans alourdir le document

/**
 * Entrée après interrogation des sources (groups : { [source]: [candidats] }, le premier retenu ; failures : nombre
 * de sources en erreur). Toutes en erreur : 'erreur' (réseau, à retenter) ; aucune notice : 'inconnu' ; sinon 'trouve'
 * avec la fiche fusionnée, code scanné compris.
 */
export function resolveEntry(entry, groups, { type, date, failures = 0, total = Object.keys(groups).length }) {
  const firstPicks = defaultPicks(groups);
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
    refusee: false,
    // S52 : notices gardées, pour trier l'entrée et choisir une édition même hors ligne.
    candidats: Object.fromEntries(Object.entries(groups).filter(([, list]) => list?.length).map(([source, list]) => [source, list.slice(0, CANDIDATES_KEPT)])),
    ...(detected ? { type: detected } : {}),
    fiche: { meta: merged.meta, ids: { [key]: entry.code, ...merged.ids }, sources: merged.sources, ...(merged.preuves ? { preuves: merged.preuves } : {}) },
  };
}

/**
 * Volume à ajouter depuis une entrée trouvée (sans id). Type : celui que donne la source (disque, film, jeu de rôle), sinon,
 * pour un ISBN, celui choisi pour les livres. Un autre code sans catégorie connue ne s'ajoute pas d'ici (S50).
 */
export function entryToItem(entry, { bookType, possession }) {
  if (entry.statut !== 'trouve' || !entry.fiche) throw new Error(`Code ${entry.code} : pas de fiche.`);
  // S52 : la catégorie corrigée dans la file l'emporte ; defaut : celle des livres au moment du scan.
  const type = entry.choix ?? entry.type ?? (entry.kind === 'isbn' ? entry.defaut ?? bookType : null);
  if (!type) throw new Error(`Code ${entry.code} : catégorie à choisir.`);
  return buildItem(entry.fiche, { type, possession });
}

/** Entrées à interroger : en attente, ou en erreur (réseau), d'abord les plus anciennes. */
export const toResolve = (entries) => entries
  .filter(({ statut }) => statut === 'attente' || statut === 'erreur')
  .sort((a, b) => a.ajoute.localeCompare(b.ajoute));

/**
 * S83 (revue d'expérience n° 3, F7) : entrées de la file qui répondent à une vérification, par code ou par titre
 * (« cartographe 3 »). Un objet scanné mais pas encore ajouté n'est pas « absent » : on l'a peut-être déjà acheté.
 */
export function queuedMatches(entries, { code = null, title = null }) {
  const press = code && splitPress(code);
  if (press) return entries.filter((entry) => (entry.ean ?? entry.code) === press.ean && (!press.extension || !entry.extension || entry.extension === press.extension));
  if (code) {
    const wanted = canonical(code)?.code;
    return wanted ? entries.filter((entry) => entry.code === wanted) : [];
  }
  const { words, tome } = parseTitleQuery(title ?? '');
  if (!words.length) return [];
  return entries.filter((entry) => {
    const meta = entry.fiche?.meta ?? {};
    const text = normalize([meta.titre, meta.sousTitre, meta.serie, meta.gamme, entry.titre, entry.numero].filter(Boolean).join(' '));
    if (!words.every((word) => text.includes(word))) return false;
    return tome == null || tomeNumber(meta.tome) === tome || (entry.kind === 'periodique' && issueNumber(entry.numero) === tome);
  });
}
