// Hors de vos étagères (S95) : d'autres livres d'un auteur que l'on possède, demandés à Open Library au geste.
// Échantillons réels (2026-12-23) : docs/samples/openlibrary-author-works.json (author=Alain Damasio),
// openlibrary-author-namesakes.json (author=Jean Ray : 399 réponses, homonymes en tête), openlibrary-author-french.json
// (q=author:"Jean Ray" language:fre : 50 réponses, presque toutes de lui ; d'où la requête retenue).
//
// La recherche par auteur d'Open Library est floue : elle rend des homonymes (« Dorothy Jean Ray »), des anthologies où
// l'auteur n'est qu'un parmi d'autres, et la même œuvre plusieurs fois (« La Horde du Contrevent », « LA HORDE DU
// CONTREVENT »). On ne garde que les œuvres dont l'auteur est le premier nom, parues dans une langue de la bibliothèque (ou
// de langue inconnue), une seule fois par titre, et jamais un titre déjà sur les étagères ou en wishlist. Rien n'est inventé :
// titre, année et couverture sont ceux d'Open Library, la fiche ajoutée le dit dans sa provenance.

import { fieldState } from './evidence.js';
import { normalize } from './search.js';

export const BEYOND_SOURCE = 'openlibrary';
export const BEYOND_TYPES = ['livre', 'bd', 'comics']; // ceux qu'Open Library décrit (les JdR y sont rares)
export const BEYOND_SHOWN = 5;
const BASE = 'https://openlibrary.org';
const COVERS = 'https://covers.openlibrary.org/b';
const FIELDS = 'key,title,subtitle,author_name,first_publish_year,language,cover_i,edition_count';
const LANGUAGES = { fr: 'fre', en: 'eng', de: 'ger', es: 'spa', it: 'ita', pt: 'por', nl: 'dut', ja: 'jpn' };
const EDITION_NOTE = /\s*\((?:french|english) edition\)\s*$|\s*\(édition française\)\s*$/i;

/** Clé de comparaison : sans accents, ponctuation ni espaces en trop (« Ursula K. Le Guin » = « Ursula K Le Guin »). */
export const looseKey = (text) => normalize(String(text ?? '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Auteur à suivre : le premier d'un volume possédé d'un type décrit par Open Library, saisi ou lu dans une source (jamais déduit). */
export function authorToFollow(item) {
  if (!BEYOND_TYPES.includes(item.type)) return null;
  const [first] = item.meta?.auteurs ?? [];
  if (!String(first ?? '').trim() || fieldState(item, 'auteurs') === 'deduit') return null;
  return String(first).trim();
}

/**
 * Adresse de la recherche : le nom exact de l'auteur, en français quand la bibliothèque n'a de lui que du français (les
 * homonymes s'effacent : 399 réponses pour « Jean Ray » sans cela, 50 avec), les plus éditées d'abord.
 */
export function beyondUrl(author, languages = new Set(['fre'])) {
  const phrase = `author:"${String(author).replace(/"/g, ' ').trim()}"`;
  const query = languages.size === 1 ? `${phrase} language:${[...languages][0]}` : phrase;
  return `${BASE}/search.json?q=${encodeURIComponent(query)}&fields=${FIELDS}&sort=editions&limit=40`;
}

/** Langues admises (codes Open Library) : le français, plus celles des volumes de cet auteur sur les étagères. */
export function languagesFor(author, items) {
  const key = looseKey(author);
  const known = items.filter(({ meta }) => (meta?.auteurs ?? []).some((name) => looseKey(name) === key)).map(({ meta }) => LANGUAGES[meta.langue]).filter(Boolean);
  return new Set(['fre', ...known]);
}

/**
 * Réponse de search.json → œuvres à proposer : [{ titre, annee, auteurs, couvertureUrl, url, editions }], BEYOND_SHOWN au plus.
 * items : toute la bibliothèque (pour écarter ce que l'on a déjà ou souhaite déjà).
 */
export function worksBeyond(response, author, items) {
  const key = looseKey(author);
  const languages = languagesFor(author, items);
  const known = new Set(items.flatMap(({ meta }) => [meta?.titre, meta?.titreOriginal].filter(Boolean).map(looseKey)));
  const kept = new Map();
  for (const doc of response?.docs ?? []) {
    const [first] = doc.author_name ?? [];
    if (looseKey(first) !== key || !doc.title || !doc.key) continue;
    if (doc.language?.length && !doc.language.some((code) => languages.has(code))) continue;
    const titre = String(doc.title).replace(EDITION_NOTE, '').trim();
    const titleKey = looseKey(titre);
    if (!titleKey || known.has(titleKey)) continue;
    const entry = {
      titre,
      annee: Number.isInteger(doc.first_publish_year) ? doc.first_publish_year : null,
      auteurs: [...doc.author_name],
      couvertureUrl: doc.cover_i ? `${COVERS}/id/${doc.cover_i}-M.jpg` : null,
      url: `${BASE}${doc.key}`,
      editions: doc.edition_count ?? 0,
    };
    const twin = kept.get(titleKey);
    if (!twin) {
      kept.set(titleKey, entry);
      continue;
    }
    // Même œuvre en double : on garde la plus éditée, l'année la plus ancienne, une couverture si l'une en a, un titre qui ne crie pas.
    const best = entry.editions > twin.editions ? entry : twin;
    kept.set(titleKey, {
      ...best,
      titre: [twin.titre, entry.titre].find((text) => text !== text.toUpperCase()) ?? best.titre,
      annee: [twin.annee, entry.annee].filter((year) => year != null).sort((a, b) => a - b)[0] ?? null,
      couvertureUrl: best.couvertureUrl ?? twin.couvertureUrl ?? entry.couvertureUrl,
      editions: twin.editions + entry.editions,
    });
  }
  return [...kept.values()].sort((a, b) => b.editions - a.editions || (a.annee ?? 9999) - (b.annee ?? 9999) || a.titre.localeCompare(b.titre, 'fr')).slice(0, BEYOND_SHOWN);
}

/** Volume de wishlist d'après une œuvre proposée (sans id : addItems le donne) ; la provenance nomme Open Library. */
export function wishFromWork(work, model, date) {
  const meta = { titre: work.titre, auteurs: [...work.auteurs], ...(work.annee ? { annee: work.annee } : {}), ...(work.couvertureUrl ? { couvertureUrl: work.couvertureUrl } : {}) };
  return {
    type: model.type,
    possession: 'wishlist',
    supports: ['papier'],
    meta,
    lecture: { statut: null },
    souhait: { lien: work.url },
    sources: [{ nom: BEYOND_SOURCE, date, champs: Object.keys(meta) }],
  };
}
