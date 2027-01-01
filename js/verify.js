// Mode Vérifier par titre (S20) : réponse tirée de la copie locale, sur toutes les bibliothèques. Fonctions pures.
//
// « cartographe 3 » ou « cartographe t3 » : les mots cherchent la série ou le titre, le nombre le tome.
// La réponse donne aussi l'état de la série : tomes possédés, en wishlist, manquants.

import { statusLabelsFor } from './catalog.js';
import { holdsIssue, isMagazine, parseIssue, sameIssue } from './issues.js';
import { verdictAcross } from './libraries.js';
import { filterItems, hasNumber, normalize, queryWords, suggestQuery } from './search.js';
import { seriesHoldings, tomeNumber, tomesOf } from './series.js';
import { workOf, workTitle } from './work.js';

const TOME_WORD = /^(?:t|tome)\.?$/;

/** Sépare le texte cherché : { words (texte), tome (nombre ou null) }. */
export function parseTitleQuery(text) {
  const raw = normalize(text).split(/\s+/).filter(Boolean);
  let tome = null;
  const words = [];
  for (const word of raw) {
    if (TOME_WORD.test(word)) continue;
    const number = /^(?:t(?:ome)?\.?)?\d{1,3}$/.test(word) ? tomeNumber(word) : null;
    if (number != null && tome == null) tome = number;
    else words.push(word);
  }
  return { words, tome };
}

/**
 * Le nombre cherché fait-il partie du titre (« Les 4 filles… »), ou de l'édition d'un volume sans tome
 * (« Shadowrun 6 ») ? Ni l'ISBN ni les autres champs ne comptent (S44) : un chiffre s'y trouve presque toujours, et
 * Vérifier répondait « Déjà possédé » pour un tome absent.
 */
const numberInTitle = ({ meta }, number) => [meta.titre, meta.sousTitre, meta.serie, meta.gamme, !meta.tome && meta.edition]
  .some((text) => text && hasNumber(normalize(text), number));

/**
 * Verdict par titre. groups : [{ library, items }], la bibliothèque affichée en premier.
 * Retour : verdict (comme pour un code) + series (état des séries reconnues) + total (volumes trouvés)
 * + suggestion (S44 : orthographe proche d'un titre de la collection, si rien n'est trouvé ; sinon null).
 */
export function verdictByTitle(groups, text) {
  const { words, tome } = parseTitleQuery(text);
  if (!words.length && tome == null) return { kind: 'invalide', text: 'Indiquez au moins un mot du titre.', found: [], series: [], total: 0 };
  const query = words.join(' ');
  // Avec un numéro : le tome de ce numéro, ou un titre qui contient ce nombre (« Les 4 filles… »).
  // S170 : « spirou 4000 », « casus hs 3 » : un magazine répond par son numéro, et par lui seul (« casus 13 » n'est pas le HS 13).
  const issue = parseIssue(text);
  const wanted = issue ? queryWords(issue.nom) : [];
  const issuesOf = (items) => (!issue || !wanted.length ? [] : items.filter((item) => isMagazine(item)
    && wanted.every((word) => normalize([item.meta.serie, item.meta.titre].join(' ')).includes(word))
    && (/^\d+$/.test(issue.numero) ? holdsIssue(item, Number(issue.numero)) : sameIssue({ ...item, meta: { ...item.meta, tome: issue.numero } }, item))));
  const matchesOf = (items) => {
    const issues = issuesOf(items);
    if (issues.length) return issues;
    const all = filterItems(items, { query });
    const candidates = issue ? all.filter((item) => !isMagazine(item)) : all;
    if (tome == null) return candidates;
    if (!words.length) return candidates.filter((item) => numberInTitle(item, tome)); // titre fait d'un seul nombre : « 300 »
    return candidates.filter((item) => tomesOf(item).includes(tome) || numberInTitle(item, tome));
  };
  const verdict = verdictAcross(groups, matchesOf);
  const all = groups.flatMap(({ items }) => items);
  const named = issue ? all.filter((item) => isMagazine(item) && wanted.length && wanted.every((word) => normalize(item.meta.serie ?? '').includes(word))) : [];
  const known = named.length ? named : words.length ? filterItems(all, { query }) : [];
  const suggestion = verdict.found.length || known.length ? null : suggestQuery(all, text);
  return { ...verdict, series: seriesHoldings(all, known), total: verdict.found.length, tome, suggestion };
}

// ——— Même œuvre, autre édition (S34) ———
// Un livre lu à la médiathèque, ou possédé en poche, n'a pas l'ISBN de l'édition vue en librairie : on reconnaît
// l'œuvre à son titre (sans sous-titre ni ponctuation), son tome et un nom d'auteur commun, dans le même rayon.

const nameWords = (authors) => new Set((authors ?? []).flatMap((name) => normalize(name).split(/[^\p{L}\p{N}]+/u))
  .filter((word) => word.length > 2));

/** Volumes de la même œuvre que meta (type : catégorie de la fiche proposée), tous statuts confondus. */
export function sameWork(items, { type, meta }, rayonOf) {
  if (isMagazine({ type })) return items.filter((item) => sameIssue(item, { type, meta })); // S170
  const title = workTitle(meta?.titre);
  if (!title) return [];
  const authors = nameWords(meta.auteurs);
  const tome = tomeNumber(meta.tome);
  const alike = items.filter((item) => {
    if (isMagazine(item)) return false;
    if (rayonOf(item.type) !== rayonOf(type)) return false;
    if (workTitle(item.meta.titre) !== title || tomeNumber(item.meta.tome) !== tome) return false;
    const theirs = nameWords(item.meta.auteurs);
    return !authors.size || !theirs.size || [...authors].some((word) => theirs.has(word));
  });
  // S169 : et les éditions reliées à celles-là, même sous un autre titre (la version originale).
  return [...new Map(alike.flatMap((item) => (item.oeuvre || item.ids ? workOf(items, item) : [item])).map((item) => [item.id, item])).values()];
}

/** Phrase d'alerte pour les volumes de la même œuvre (le plus parlant d'abord : possédé, lu, wishlist). */
export function sameWorkText(matches, formatDay = (day) => day) {
  const owned = matches.find(({ possession }) => possession === 'possede');
  if (owned) return `Vous possédez déjà ce titre dans une autre édition : « ${owned.meta.titre} »${owned.meta.editeur ? ` (${owned.meta.editeur})` : ''}.`;
  if (matches.some(({ possession }) => possession === 'attendu')) return 'Vous avez déjà commandé ce titre : il est dans vos attendus.'; // S57
  const read = matches.find(({ possession, lecture }) => possession === 'emprunte' && lecture?.statut === 'lu')
    ?? matches.find(({ possession }) => possession === 'emprunte');
  if (read) {
    const { emprunt, lecture } = read;
    const place = emprunt?.lieu ?? 'médiathèque';
    const done = (statusLabelsFor(read)?.lu ?? 'Lu').toLowerCase();
    if (lecture?.statut === 'lu') return `Déjà ${done} : emprunté à « ${place} »${lecture.fin ? `, terminé le ${formatDay(lecture.fin)}` : ''}.`;
    return emprunt?.rendu ? `Déjà emprunté à « ${place} », rendu le ${formatDay(emprunt.rendu)}.` : `Emprunté à « ${place} », chez vous.`;
  }
  if (matches.some(({ possession }) => possession === 'wishlist')) return 'Ce titre est déjà dans votre wishlist (autre édition).';
  return null;
}

/** Repère court d'un résultat de recherche : « déjà possédé », « déjà lu », « en wishlist »… ; null si inconnu. */
export function workBadge(matches) {
  if (matches.some(({ possession }) => possession === 'possede')) return 'déjà possédé';
  if (matches.some(({ possession }) => possession === 'attendu')) return 'déjà commandé';
  const read = matches.find(({ possession, lecture }) => possession === 'emprunte' && lecture?.statut === 'lu');
  if (read) return `déjà ${(statusLabelsFor(read)?.lu ?? 'Lu').toLowerCase()} (${read.emprunt?.lieu ?? 'médiathèque'})`;
  if (matches.some(({ possession }) => possession === 'emprunte')) return 'déjà emprunté';
  if (matches.some(({ possession }) => possession === 'wishlist')) return 'en wishlist';
  return null;
}
