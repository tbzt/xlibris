// Gammes de jeu de rôle (S55) : liste de référence lue dans des sources, comparée aux volumes de la bibliothèque.
// Fonctions pures. Une gamme n'est pas une suite numérotée : sans liste lue, son étendue est inconnue ; avec une liste, on
// dit ce qui manque « d'après » elle, jamais plus.
//
// Gamme enregistrée (users/{uid}/gammes/{id}) :
// { nom, volumes: [{ cle, titre, sousTitre?, ligne?, editeur?, annee?, langue?, isbn?, ean?, prix?, accessoire?, vus: { source: { date, url? } } }],
//   lectures: { philibert: { nom, url, date, pages, suite? }, bnf: { date, lus, total } }, ecartes: [cle], remis: [cle], liens: { cle: id } }
//
// Saisies de l'utilisateur (S62), à part de ce que donnent les sources : une relecture ne les touche jamais.
// corrections: { cle: { champ: valeur, ou null pour l'effacer } } ; ouvrage ajouté à la main : vus.vous ; etendue: { date } si
// l'utilisateur juge la liste complète.

import { localDay } from './day.js';
import { normalize } from './search.js';
import { parseCode } from './isbn.js';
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

// --- Saisies de l'utilisateur (S62) ---

export const RANGE_TYPES = {
  base: 'Livre de base', supplement: 'Supplément', scenario: 'Scénario, campagne', ecran: 'Écran', accessoire: 'Accessoire', autre: 'Autre',
};
/** Champs que l'utilisateur peut corriger ou saisir. */
export const RANGE_FIELDS = ['titre', 'sousTitre', 'type', 'edition', 'editeur', 'annee', 'langue', 'isbn'];

const TYPE_WORDS = [
  ['ecran', /\becrans?\b/],
  ['base', /\blivres? (de base|de regles|des regles|du joueur|des joueurs)\b|\bmanuel (du|des) (joueurs?|gardien|investigateurs?|meneur|conteur)\b|\b(regles|boite) de base\b|\bboite d initiation\b|\bkit d initiation\b/],
  ['scenario', /\bscenarios?\b|\bcampagnes?\b|\baventures?\b/],
  ['accessoire', /\bcartes\b|\bpions?\b|\bcarnet\b|\bfeuilles? de personnage\b/],
];
/** Type probable d'après les mots du titre ; null le plus souvent : c'est à l'utilisateur de le dire. */
export function guessType({ titre, sousTitre, accessoire }) {
  if (accessoire) return 'accessoire';
  const text = nameKey([titre, sousTitre].filter(Boolean).join(' '));
  return TYPE_WORDS.find(([, words]) => words.test(text))?.[0] ?? null;
}

/** Type d'un volume de la bibliothèque : son champ « Type d'ouvrage » s'il se reconnaît, sinon son titre. */
export function typeOfItem({ meta }) {
  const own = nameKey(meta.typeOuvrage);
  return Object.keys(RANGE_TYPES).find((type) => own && nameKey(RANGE_TYPES[type]).split(' ')[0] === own.split(' ')[0]) ?? guessType(meta.typeOuvrage ? { titre: meta.typeOuvrage } : meta) ?? guessType(meta);
}

const isBlank = (value) => value == null || value === '';

/** Volumes de la liste tels qu'on les montre : valeurs des sources, puis corrections. corriges : champs de l'utilisateur. */
export function rangeVolumes(range) {
  return (range?.volumes ?? []).map((volume) => {
    const changes = range.corrections?.[volume.cle] ?? {};
    const next = { edition: splitEdition(volume.ligne ?? '').edition, ...volume, ...changes };
    for (const field of Object.keys(next)) if (isBlank(next[field])) delete next[field];
    if (!next.type) next.type = guessType(next);
    else next.typeSaisi = true;
    return { ...next, corriges: Object.keys(changes) };
  });
}

function cleanFields(fields) {
  const clean = Object.fromEntries(RANGE_FIELDS.filter((field) => field in fields).map((field) => {
    const value = typeof fields[field] === 'string' ? fields[field].replace(/\s+/g, ' ').trim() : fields[field];
    return [field, isBlank(value) ? null : value];
  }));
  if ('titre' in clean && !clean.titre) throw new Error('Indiquez un titre.');
  if (clean.annee != null) {
    clean.annee = Number(clean.annee);
    if (!Number.isInteger(clean.annee) || clean.annee < 1970 || clean.annee > 2100) throw new Error('Année illisible : quatre chiffres, par exemple 2009.');
  }
  if (clean.type != null && !Object.hasOwn(RANGE_TYPES, clean.type)) throw new Error('Type inconnu.');
  if (clean.isbn != null) {
    const code = parseCode(clean.isbn);
    if (code?.kind !== 'isbn') throw new Error('ISBN illisible : vérifiez les chiffres.');
    clean.isbn = code.isbn13;
  }
  return clean;
}

/** Ajoute un ouvrage que les sources n'ont pas ; refuse un doublon de la liste. */
export function addVolume(range, nom, fields, date) {
  const values = Object.fromEntries(Object.entries({ titre: '', ...cleanFields({ titre: '', ...fields }) }).filter(([, value]) => value != null));
  const same = rangeVolumes(range).find((volume) => sameVolume(volume, values, false));
  if (same) throw new Error(`« ${same.titre} » est déjà dans la liste.`);
  const cle = newKey(values);
  if (range?.volumes?.some((volume) => volume.cle === cle)) throw new Error('Cet ouvrage est déjà dans la liste.');
  return {
    ...range, corrections: { ...range?.corrections, [cle]: values }, // à l'abri d'une source qui connaîtrait l'ouvrage plus tard
    nom: range?.nom ?? nom, volumes: [...(range?.volumes ?? []), { ...values, cle, vus: { vous: { date } } }], lectures: range?.lectures ?? {},
  };
}

/** Corrige un ouvrage : seul ce qui diffère des sources est gardé, à part ; null efface une valeur fausse. */
export function correctVolume(range, cle, fields) {
  const base = range.volumes.find((volume) => volume.cle === cle);
  if (!base) throw new Error('Ouvrage absent de la liste.');
  const known = { ...base, edition: base.edition ?? splitEdition(base.ligne ?? '').edition };
  const wanted = { ...range.corrections?.[cle], ...cleanFields(fields) };
  const changes = Object.fromEntries(Object.entries(wanted).filter(([field, value]) => (isBlank(value) ? !isBlank(known[field]) : base.vus?.vous || value !== known[field])));
  const { [cle]: ignored, ...others } = range.corrections ?? {};
  return { ...range, corrections: Object.keys(changes).length ? { ...others, [cle]: changes } : others };
}

/** Retire un ouvrage ajouté à la main ; un ouvrage donné par une source se met de côté, il reviendrait à la relecture. */
export function removeVolume(range, cle) {
  if (Object.keys(range.volumes.find((volume) => volume.cle === cle)?.vus ?? {}).join() !== 'vous') throw new Error('Cet ouvrage vient d\'une source : mettez-le de côté.');
  const { [cle]: ignored, ...corrections } = range.corrections ?? {};
  return { ...range, corrections, volumes: range.volumes.filter((volume) => volume.cle !== cle) };
}

/**
 * Ce qu'on sait de l'étendue : 'inconnue' (aucune liste), 'partielle' (le cas ordinaire : aucune source n'est complète),
 * 'complete' (l'utilisateur l'a dit) ou 'revoir' (des ouvrages sont apparus depuis).
 */
export function rangeExtent(range) {
  if (!range?.volumes?.length) return 'inconnue';
  if (!range.etendue) return 'partielle';
  const known = new Set(range.etendue.cles ?? []);
  return range.volumes.every(({ cle }) => known.has(cle)) ? 'complete' : 'revoir';
}
export function markComplete(range, date) {
  const { etendue, ...rest } = range;
  return date ? { ...rest, etendue: { date, cles: range.volumes.map(({ cle }) => cle) } } : rest;
}

/**
 * La gamme dans l'ordre de parution (S62) : [{ annee | null, entrees: [{ titre, sousTitre, type, etat, item?, volume? }] }].
 * etat : possession du volume, 'autre' (une autre édition est là) ou 'manque'. Les ouvrages mis de côté n'y sont pas.
 */
export function rangeTimeline({ presents, autresEditions, manquants, horsListe, chezMoi = [] }) {
  const entries = [];
  const shown = new Set();
  const own = (item, volume) => {
    if (shown.has(item.id)) return;
    shown.add(item.id);
    entries.push({ annee: item.meta.annee ?? volume?.annee ?? null, type: typeOfItem(item) ?? volume?.type ?? null, etat: item.possession, item, volume });
  };
  for (const { volume, item } of presents) own(item, volume);
  for (const item of horsListe) own(item);
  for (const { volume, item } of autresEditions) {
    own(item);
    entries.push({ annee: volume.annee ?? null, type: volume.type, etat: 'autre', volume });
  }
  for (const { volume } of manquants) entries.push({ annee: volume.annee ?? null, type: volume.type, etat: 'manque', volume });
  for (const item of chezMoi) own(item); // S70 : aucune liste lue, la chronologie montre au moins ce qu'on a
  const titleOf = ({ item, volume }) => (item ? [item.meta.titre, item.meta.sousTitre] : [volume.titre, volume.sousTitre]).filter(Boolean).join(' ');
  const rank = ({ type }) => (type ? Object.keys(RANGE_TYPES).indexOf(type) : 99);
  const years = [...new Set(entries.map(({ annee }) => annee))].sort((a, b) => (a ?? 9999) - (b ?? 9999));
  return years.map((annee) => ({
    annee, entrees: entries.filter((entry) => entry.annee === annee).sort((a, b) => rank(a) - rank(b) || titleOf(a).localeCompare(titleOf(b), 'fr', { numeric: true })),
  }));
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
  for (const volume of rangeVolumes(range)) {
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
export function wishlistVolume(volume, name, modele, date = localDay()) {
  const { titre, sousTitre, editeur, annee, langue, isbn, ean, prix, edition = splitEdition(volume.ligne ?? '').edition, corriges = [], vus = {} } = volume;
  const typeOuvrage = volume.typeSaisi ? RANGE_TYPES[volume.type] : null; // S62 : un type seulement deviné n'entre pas dans la fiche
  const meta = { titre, sousTitre, gamme: name, editeur, annee, langue, edition, typeOuvrage, prixInitial: prix ? { montant: prix, devise: 'EUR', source: 'philibert' } : null };
  const ids = { isbn, ean, pageUrl: vus.philibert?.url };
  const clean = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => value != null && value !== ''));
  const champs = [...Object.keys(clean(meta)).filter((field) => field !== 'gamme'), ...Object.keys(clean(ids))];
  const mine = champs.filter((field) => corriges.includes(field === 'typeOuvrage' ? 'type' : field)); // S62
  const given = champs.filter((field) => !mine.includes(field));
  const [main, ...others] = Object.keys(vus).filter((source) => source !== 'vous');
  return {
    type: 'jdr',
    possession: 'wishlist',
    supports: ['papier'],
    meta: clean(meta),
    ids: clean(ids),
    lecture: { statut: null },
    ...(modele?.univers ? { univers: { ...modele.univers } } : {}),
    ...(vus.philibert?.url ? { souhait: { lien: vus.philibert.url } } : {}),
    sources: [...(main ? [{ nom: main, date: vus[main].date, champs: given }] : []), ...(mine.length ? [{ nom: 'manuel', date: vus.vous?.date ?? date, champs: mine }] : []), ...others.map((nom) => ({ nom, date: vus[nom].date, champs: [], accord: ['titre'] }))],
  };
}
