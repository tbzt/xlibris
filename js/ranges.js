// Gammes de jeu de rôle (S55) : liste de référence lue dans des sources, comparée aux volumes de la bibliothèque.
// Fonctions pures. Une gamme n'est pas une suite numérotée : sans liste lue, son étendue est inconnue ; avec une liste, on
// dit ce qui manque « d'après » elle, jamais plus.
//
// Gamme enregistrée (users/{uid}/gammes/{id}) :
// { nom, volumes: [{ cle, titre, sousTitre?, ligne?, editeur?, annee?, langue?, isbn?, ean?, prix?, accessoire?, vus: { source: { date, url? } } }],
//   lectures: { philibert: { nom, url, date, pages, suite? }, bnf: { date, lus, total } }, ecartes: [cle], remis: [cle], liens: { cle: id } }

import { normalize } from './search.js';
import { splitEdition } from './words.js';

/** Clé de comparaison d'un nom : sans accents, ponctuation ni article en tête (« L'Appel de Cthulhu » = « Appel de Cthulhu »). */
export const nameKey = (text) => normalize(text ?? '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(?:l|la|le|les) (?=\S)/, '');

/** Identifiant de document d'une gamme ; null sans nom utilisable. */
export const rangeId = (name) => nameKey(name).replace(/ /g, '-').slice(0, 120) || null;

/**
 * Nom d'article « L'Appel de Cthulhu - Arkham » dans la gamme « Appel de Cthulhu » → { ligne: « L'Appel de Cthulhu »,
 * titre: « Arkham » }. La ligne peut préciser la gamme (« Chroniques Oubliées Fantasy 2e édition »). Un nom qui ne commence
 * pas par la gamme, ou qui n'a rien après, reste entier.
 */
export function splitName(name, range) {
  const text = name.replace(/\s+/g, ' ').trim();
  const wanted = nameKey(range);
  if (wanted) {
    for (const { index, 0: mark } of text.matchAll(/ - | ?: /g)) {
      const ligne = text.slice(0, index).trim();
      const titre = text.slice(index + mark.length).trim();
      if (titre && `${nameKey(ligne)} `.startsWith(`${wanted} `)) return { ligne, titre };
    }
  }
  return { ligne: null, titre: text };
}

/**
 * Le volume est-il d'une autre ligne que la gamme de l'utilisateur ? La page « Chroniques Oubliées » mêle « Fantasy » et
 * « Aventures » : pour qui range sous « Chroniques Oubliées Fantasy », la seconde n'est pas un manque.
 */
function otherLine({ ligne }, name, pageName) {
  const line = nameKey(splitEdition(ligne ?? '').name);
  const mine = nameKey(splitEdition(name).name);
  const page = nameKey(pageName);
  if (!line || !page || line === page || mine === page || !mine.startsWith(`${page} `)) return false;
  return !`${line} `.startsWith(`${mine} `);
}

const PUBLISHER_NOISE = /\b(editions?|editeur|edition|publishing|jeux|studio)\b/g;
const publisherKey = (text) => nameKey(text).replace(PUBLISHER_NOISE, '').replace(/\s+/g, ' ').trim();
/** Deux éditeurs peuvent-ils être le même ? Un éditeur inconnu ne contredit rien. */
function samePublisher(a, b) {
  const [first, second] = [publisherKey(a), publisherKey(b)];
  return !first || !second || first.startsWith(second) || second.startsWith(first);
}
const yearsAgree = (a, b) => !a || !b || Math.abs(a - b) <= 1; // dépôt légal et copyright se suivent souvent d'un an

const codeOf = ({ isbn, ean }) => isbn ?? ean ?? null;
/** Les ISBN sont-ils tous deux connus et différents ? Un EAN de fabricant à côté d'un ISBN ne prouve rien. */
const isbnConflict = (a, b) => Boolean(a && b && a !== b);

function sameVolume(a, b, sameSource) {
  if (codeOf(a) && codeOf(a) === codeOf(b)) return true;
  if (isbnConflict(a.isbn, b.isbn) || (sameSource && codeOf(a) && codeOf(b))) return false;
  return nameKey(a.titre) === nameKey(b.titre) && nameKey(a.sousTitre) === nameKey(b.sousTitre)
    && samePublisher(a.editeur, b.editeur) && yearsAgree(a.annee, b.annee);
}

const newKey = (volume) => codeOf(volume) ?? [nameKey(volume.titre), nameKey(volume.sousTitre), volume.annee].filter(Boolean).join('|');

/**
 * Ajoute une lecture à la gamme. Rien n'est supprimé : un volume disparu de la page garde la date où il y a été vu. Un volume
 * connu de deux sources est réuni ; les champs déjà connus sont gardés, sauf ceux que la même source redonne (prix du jour).
 * reading : { source, date, volumes, lecture } — lecture : ce qu'on garde de la lecture elle-même (page, total…).
 */
export function mergeReading(range, { source, date, volumes, lecture = {} }, nom) {
  const next = range?.volumes?.map((volume) => ({ ...volume })) ?? [];
  for (const { url, ...fields } of volumes) {
    const known = next.find((volume) => sameVolume(volume, fields, Boolean(volume.vus?.[source])));
    const vu = { date, ...(url ? { url } : {}) };
    const given = Object.fromEntries(Object.entries(fields).filter(([, value]) => value != null && value !== ''));
    if (!known) next.push({ ...given, cle: newKey(fields), vus: { [source]: vu } });
    else Object.assign(known, known.vus[source] ? { ...known, ...given } : { ...given, ...known }, { vus: { ...known.vus, [source]: vu } });
  }
  return { ...range, nom: range?.nom ?? nom, volumes: next, lectures: { ...range?.lectures, [source]: { ...lecture, date } } };
}

const inRange = (id) => (item) => Boolean(item.meta.gamme?.trim()) && rangeId(item.meta.gamme) === id;

/** Titres sous lesquels un volume de la bibliothèque peut figurer dans une liste. */
function itemTitles({ meta }, name) {
  const generic = nameKey(meta.titre) === nameKey(name) && meta.sousTitre; // « Gamme », sous-titre « Livre de base »
  const titles = [!generic && meta.titre, meta.sousTitre, !generic && splitName(meta.titre, name).titre, meta.sousTitre && `${meta.titre} ${meta.sousTitre}`];
  return new Set(titles.filter(Boolean).map(nameKey));
}

/** Volume de la bibliothèque qui répond à celui de la liste : { item, exact } (exact : pas une autre édition), ou null. */
function findOwned(volume, items, members, name) {
  const code = codeOf(volume);
  const byCode = code && items.find(({ ids }) => ids?.isbn === code || ids?.ean === code);
  if (byCode) return { item: byCode, exact: true };
  const matches = members.filter(({ titles }) => titles.has(nameKey(volume.titre)) || (volume.sousTitre && titles.has(nameKey(`${volume.titre} ${volume.sousTitre}`))))
    .map(({ item }) => ({ item, exact: !isbnConflict(item.ids?.isbn, volume.isbn) && samePublisher(item.meta.editeur, volume.editeur) && yearsAgree(item.meta.annee, volume.annee) }));
  return matches.find(({ exact }) => exact) ?? matches[0] ?? null;
}

/**
 * La gamme face à la bibliothèque. range : liste enregistrée, ou undefined (étendue inconnue).
 * { nom, id, chezMoi: [item], manquants, autresEditions, presents, ecartes: [{ volume, item? }], horsListe: [item], connue }
 * Un volume que l'on a dans une autre édition n'est pas compté comme un manque.
 */
export function compareRange(range, items, name) {
  const id = rangeId(name);
  const chezMoi = items.filter(inRange(id));
  const members = chezMoi.map((item) => ({ item, titles: itemTitles(item, name) }));
  const result = { id, nom: name, connue: Boolean(range?.volumes?.length), chezMoi, manquants: [], autresEditions: [], presents: [], ecartes: [], horsListe: [] };
  const matched = new Set();
  const pageName = range?.lectures?.philibert?.nom;
  for (const volume of range?.volumes ?? []) {
    const linked = items.find((item) => item.id === range.liens?.[volume.cle]);
    const owned = linked ? { item: linked, exact: true } : findOwned(volume, items, members, name);
    if (owned) matched.add(owned.item.id);
    const aside = range.ecartes?.includes(volume.cle) || ((volume.accessoire || otherLine(volume, name, pageName)) && !range.remis?.includes(volume.cle));
    if (owned?.exact) result.presents.push({ volume, item: owned.item });
    else if (aside) result.ecartes.push({ volume });
    else if (owned) result.autresEditions.push({ volume, item: owned.item });
    else result.manquants.push({ volume });
  }
  result.horsListe = result.connue ? chezMoi.filter((item) => !matched.has(item.id)) : [];
  return result;
}

/** Le volume est-il encore proposé par la source, d'après la dernière lecture complète ? */
export function stillListed(range, volume, source) {
  const seen = volume.vus?.[source];
  const reading = range.lectures?.[source];
  return Boolean(seen) && (seen.date >= (reading?.debut ?? reading?.date ?? '') || Boolean(reading?.suite));
}

/** Gammes de la bibliothèque : [{ id, nom, volumes: [item] }], par nom ; le nom est l'orthographe la plus fréquente. */
export function rangesOf(items) {
  const groups = new Map();
  for (const item of items) {
    const id = item.meta.gamme && rangeId(item.meta.gamme);
    if (id) groups.set(id, [...(groups.get(id) ?? []), item]);
  }
  return [...groups].map(([id, volumes]) => {
    const counts = new Map();
    for (const { meta } of volumes) counts.set(meta.gamme.trim(), (counts.get(meta.gamme.trim()) ?? 0) + 1);
    const nom = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))[0][0];
    return { id, nom, volumes };
  }).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

/** Volume de wishlist d'après une entrée de liste (sans id : addItem le donne) ; la provenance nomme les sources lues. */
export function wishlistVolume(volume, name, modele) {
  const { titre, sousTitre, editeur, annee, langue, isbn, ean, prix, ligne, vus = {} } = volume;
  const { edition } = splitEdition(ligne ?? '');
  const meta = { titre, sousTitre, gamme: name, editeur, annee, langue, edition, prixInitial: prix ? { montant: prix, devise: 'EUR', source: 'philibert' } : null };
  const ids = { isbn, ean, pageUrl: vus.philibert?.url };
  const clean = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => value != null && value !== ''));
  const champs = [...Object.keys(clean(meta)).filter((field) => field !== 'gamme'), ...Object.keys(clean(ids))];
  const [main, ...others] = Object.keys(vus);
  return {
    type: 'jdr',
    possession: 'wishlist',
    supports: ['papier'],
    meta: clean(meta),
    ids: clean(ids),
    lecture: { statut: null },
    ...(modele?.univers ? { univers: { ...modele.univers } } : {}),
    ...(vus.philibert?.url ? { souhait: { lien: vus.philibert.url } } : {}),
    sources: [{ nom: main, date: vus[main].date, champs }, ...others.map((nom) => ({ nom, date: vus[nom].date, champs: [], accord: ['titre'] }))],
  };
}
