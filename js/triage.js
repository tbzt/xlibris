// Tri de la file du Scanner (S52) : ce qui s'ajoute d'un geste, ce qui demande un regard, ce qui reste à trouver.
// Fonctions pures.
//
//   sur        : code exact, titre confirmé par un catalogue de référence ou par deux sources, une seule édition possible ;
//   confirmer  : une notice existe, mais quelque chose est à trancher (raisons, en clair) ;
//   identifier : aucune notice, ou pas de code ;
//   attente    : pas encore cherché, ou réseau en panne.

import { consistentPicks, contenders, defaultPicks, detectedKind } from './merge.js';
import { normalize } from './search.js';
import { capitalize } from './words.js';

export const TRIAGE_LABELS = { sur: 'Prêts à ranger', confirmer: 'À confirmer', identifier: 'À identifier', attente: 'En attente' };

/** Catalogues où un code désigne une notice relue ou une parution précise ; les autres sont confirmés à deux. */
const REFERENCES = ['bnf', 'sudoc', 'discogs', 'musicbrainz', 'grog', 'blackbook'];

// Ce qui distingue deux éditions aux yeux de leur propriétaire, dans l'ordre de lecture.
const EDITION_FACTS = [
  ['titre', (meta) => meta.titre],
  ['tome', (meta) => meta.tome && `tome ${meta.tome}`],
  ['edition', (meta) => meta.edition],
  ['annee', (meta) => meta.annee && String(meta.annee)],
  ['editeur', (meta) => meta.editeur],
  ['collection', (meta) => meta.collection],
  ['pages', (meta) => meta.pages && `${meta.pages} p.`],
  ['prixInitial', (meta) => meta.prixInitial && `${meta.prixInitial.montant.toLocaleString('fr')} ${meta.prixInitial.devise}`],
];

/**
 * Ce qui distingue chaque candidat des autres : seuls les faits qui varient sont gardés. Un fait absent se dit
 * (« éditeur inconnu ») quand il est la différence. Liste de textes ; vides si rien ne les distingue.
 */
export function distinctions(candidates) {
  const rows = candidates.map(({ fields }) => EDITION_FACTS.map(([, read]) => read(fields.meta ?? {}) || null));
  const key = (value) => (value == null ? null : normalize(value)); // « le Livre de poche » = « Le Livre de poche »
  const varying = EDITION_FACTS.map((_, column) => new Set(rows.map((row) => key(row[column]))).size > 1);
  const missing = { titre: 'sans titre', tome: 'sans tome', edition: null, annee: 'année inconnue', editeur: 'éditeur inconnu', collection: null, pages: 'pages inconnues', prixInitial: null };
  return rows.map((row) => row.map((value, column) => (varying[column] ? value ?? missing[EDITION_FACTS[column][0]] : null)).filter(Boolean).join(' · '));
}

/** Ce qui distingue les notices restant en balance ; une seule ligne si elles sont indiscernables. */
export const rivals = (candidates) => [...new Set(distinctions(candidates))];

const enumerate = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names.at(-1)}` : names[0] ?? '');

/**
 * Tri d'une entrée de la file. options : label(source) → nom affiché ; owned : phrase « vous l'avez déjà dans une autre
 * édition », ou null. Retour : { etat, raisons: [texte], confirme: texte | null }.
 */
export function triage(entry, { label = (source) => source, owned = null } = {}) {
  if (entry.statut === 'attente' || entry.statut === 'erreur') {
    return { etat: 'attente', raisons: [entry.statut === 'erreur' ? 'Aucune source n\'a répondu : nouvel essai au retour du réseau.' : 'Recherche à venir.'], confirme: null };
  }
  if (entry.kind === 'periodique') { // S171 : titre et numéro d'après son code ; toujours un regard avant l'ajout
    return entry.titre && entry.numero ? { etat: 'confirmer', raisons: ['Titre et numéro d\'après le code-barres.'], confirme: null }
      : { etat: 'identifier', raisons: [entry.titre ? 'Numéro à dire.' : 'Magazine à nommer, une fois pour ce titre.'], confirme: null };
  }
  if (entry.statut !== 'trouve' || !entry.fiche) {
    return { etat: 'identifier', raisons: [entry.refusee ? 'Notice écartée : ce n\'était pas le bon ouvrage.' : entry.kind === 'sans-code' ? 'Sans code-barres.' : 'Aucune source ne connaît ce code.'], confirme: null };
  }
  const groups = entry.candidats ?? {};
  const raisons = [];
  let confirme = null;
  const type = entry.choix ?? entry.type ?? null;
  if (!type && entry.kind !== 'isbn') raisons.push('Catégorie à choisir : disque, film, jeu…');
  if (Object.keys(groups).length) {
    const picks = defaultPicks(groups);
    const { picks: kept, rejected } = consistentPicks(picks, detectedKind(picks) ?? type ?? 'livre');
    const names = (entry.fiche.sources ?? []).map(({ nom }) => nom).filter((nom) => kept[nom]);
    const agreeing = [...new Set([...names, ...Object.keys(kept)])];
    // La source qui donne le titre de la fiche est celle dont l'édition compte.
    const main = (entry.fiche.sources ?? []).find(({ nom, champs }) => champs?.includes('titre') && groups[nom])?.nom ?? agreeing[0];
    const possible = main ? rivals(contenders(groups, main)) : [];
    if (possible.length > 1) {
      // En bref dans la liste (deux faits) ; tout ce qui les distingue est dans la carte.
      const brief = possible.map((text) => text.split(' · ').slice(0, 2).join(' · '));
      const shown = new Set(brief).size === possible.length ? brief : possible;
      raisons.push(`${possible.length} éditions possibles : ${shown.slice(0, 3).join(' ; ')}${shown.length > 3 ? '…' : ''}`);
    }
    for (const source of rejected) raisons.push(`${capitalize(label(source))} donne un autre ouvrage : « ${picks[source].fields.meta.titre} ».`);
    if (agreeing.length === 1 && !REFERENCES.includes(agreeing[0])) raisons.push(`Une seule source, à vérifier : ${label(agreeing[0])}.`);
    confirme = agreeing.length > 1 ? `Confirmé par ${enumerate(agreeing.map(label))}` : `D'après ${label(agreeing[0])}`;
  } else {
    confirme = `D'après ${enumerate((entry.fiche.sources ?? []).map(({ nom }) => label(nom)))}`; // entrée d'avant S52
  }
  if (owned) raisons.push(owned);
  return { etat: raisons.length ? 'confirmer' : 'sur', raisons, confirme };
}
