// Complétion des fiches (S18) : relancer les sources par ISBN ou EAN pour remplir les champs vides d'un volume
// (import d'un tableur, saisie à la main). Fonctions pures. Un champ déjà rempli n'est jamais remplacé ;
// chaque champ ajouté porte sa provenance ; l'utilisateur valide avant tout enregistrement.

import { isMusicType } from './catalog.js';
import { isManual, solidStyles } from './evidence.js';
import { cleanStyles, musicStyles, spellingKey } from './genre.js';
import { isMagazine } from './issues.js';
import { parseCode } from './isbn.js';
import { printed } from './media.js';
import { consistentPicks, defaultPicks, mergeCandidates } from './merge.js';
import { canSharpen, genreInStyles, isPrecise, sharpen } from './precise.js';
import { normalize } from './search.js';

const BOOK_FIELDS = ['auteurs', 'editeur', 'annee', 'pages', 'couvertureUrl', 'collection', 'serie', 'tome', 'langue', 'genre'];
const MAGAZINE_FIELDS = ['editeur', 'annee', 'pages', 'couvertureUrl', 'serie', 'tome', 'genre']; // S170 : ni auteur, ni collection
const MUSIC_FIELDS = ['auteurs', 'editeur', 'annee', 'couvertureUrl', 'genre', 'styles'];
const ESSENTIAL = ['auteurs', 'editeur', 'annee', 'couvertureUrl'];

export const FIELD_LABELS = {
  auteurs: 'auteurice(s)', editeur: 'éditeur', annee: 'année', pages: 'pages', couvertureUrl: 'couverture',
  collection: 'collection de l\'éditeur', serie: 'série', gamme: 'gamme', tome: 'tome', langue: 'langue', genre: 'genre', styles: 'styles', univers: 'univers',
};

/** Genres à trouver (S22) : livres (BnF, zone 105) et disques (Discogs) ; les autres types n'ont pas de source de genre. */
export const GENRE_SEARCH = { essential: ['genre'], types: ['livre', 'album', 'single', 'compilation', 'bo'], only: ['genre', 'styles'] };

/**
 * Séries et tomes à trouver (S54) : bandes dessinées, mangas et comics sans série ou sans tome, jeux de rôle sans gamme.
 * Un roman seul n'a pas de série à chercher.
 */
export const SERIES_SEARCH = {
  types: ['bd', 'manga', 'comics', 'jdr'], essentialOf: ({ type }) => (type === 'jdr' ? ['gamme'] : ['serie', 'tome']), only: ['serie', 'tome', 'gamme'],
};

const SEARCH_AGAIN_DAYS = 180;
/** Cherché en vain il y a moins de six mois (S54) : pas reproposé à chaque visite. */
const searchedRecently = ({ recherches }, mode, today) => Boolean(mode && today && recherches?.[mode]
  && (Date.parse(today) - Date.parse(recherches[mode])) / 86400000 < SEARCH_AGAIN_DAYS);
/** Note une recherche faite (S54 : sans résultat ; S113 : quel que soit son résultat, sous « tout »). */
export const markSearched = (item, mode, date) => ({ ...item, recherches: { ...item.recherches, [mode]: date } });

// S27 : catégories de musique (catalog.js).
const isEmpty = (value) => value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length);

// S120 : un disque sans style, ou qui n'en a qu'un, en cherche d'autres ; des styles touchés à la main restent comme ils sont.
const THIN_STYLES = 1;
const canGainStyles = (item) => isMusicType(item.type) && !isManual(item, 'styles');
const isThin = (item) => canGainStyles(item) && (item.meta?.styles ?? []).length <= THIN_STYLES;
/** Styles que ce disque n'a pas encore (ni en genre), à l'écriture près. */
function newStyles(item, styles) {
  const had = new Set([...(item.meta?.styles ?? []), item.meta?.genre].filter(Boolean).map(spellingKey));
  return (styles ?? []).filter((style) => !had.has(spellingKey(style)));
}
/** Clé d'un style, pour le refuser seul : il ne reviendra pas dans une autre liste. */
export const styleRefusal = (style) => ['style', spellingKey(style)];

/** Note une recherche complète, ou à refaire dans sept jours si une source n'a pas répondu ; les styles des disques ont leur date (S120). */
export function markAnswered(item, pannes, date) {
  if (pannes.length) return markSearched(item, 'panne', date);
  const searched = markSearched(item, 'tout', date);
  return isMusicType(item.type) ? markSearched(searched, 'styles', date) : searched;
}

/** Code à relancer : ISBN, sinon EAN ; null sans code. */
/** Le code qui désigne ce volume et lui seul ; celui d'un magazine vaut pour tous ses numéros (S170) : aucune source n'est interrogée avec. */
export const codeOf = ({ type, ids }) => (type === 'magazine' ? null : ids?.isbn || ids?.ean || null);

/** Champs vides d'un volume, parmi ceux qu'une source peut fournir. Une photo de couverture tient lieu de couverture. */
export function missingFields(item) {
  const fields = isMusicType(item.type) ? MUSIC_FIELDS : isMagazine(item) ? MAGAZINE_FIELDS : [...BOOK_FIELDS, ...(printed(item.type) ? ['styles'] : []), ...(item.type === 'jdr' ? ['gamme'] : [])]; // S50 : gamme lue à la BnF
  return fields.filter((field) => isEmpty(item.meta?.[field]) && !(field === 'couvertureUrl' && item.manuel?.photoCouverture));
}

/**
 * Volumes à compléter : avec un code et au moins un champ essentiel vide (auteur, éditeur, année ou couverture),
 * les moins complets d'abord. Les champs secondaires (série, collection…) ne suffisent pas à signaler un volume.
 * Options (S22) : autres champs essentiels, types retenus (GENRE_SEARCH).
 */
export function toComplete(items, { essential = ESSENTIAL, essentialOf = () => essential, types = null, mode = null, today = null } = {}) {
  return items
    .filter((item) => (!types || types.includes(item.type)) && codeOf(item) && !searchedRecently(item, mode, today) && missingFields(item).some((field) => essentialOf(item).includes(field)))
    .map((item) => ({ item, missing: missingFields(item) }))
    .sort((a, b) => b.missing.length - a.missing.length || a.item.meta.titre.localeCompare(b.item.meta.titre, 'fr'));
}

// --- Une seule recherche par volume (S113) : tout ce qui lui manque, en une fois ---

const FAILED_AGAIN_DAYS = 7;
/** Champs dont l'absence justifie une recherche : essentiels, genre (livres, disques), série et tome ou gamme (bandes dessinées, JdR). */
function wantedFields(item, today) {
  const wanted = (mode, { essential, essentialOf = () => essential, types = null }) => (
    (types && !types.includes(item.type)) || searchedRecently(item, mode, today) ? [] : essentialOf(item));
  return new Set([...wanted('champs', { essential: ESSENTIAL }), ...wanted('genre', GENRE_SEARCH), ...wanted('serie', SERIES_SEARCH)]);
}

/**
 * Volumes à chercher, les moins complets d'abord. N'y sont pas : ceux qui ont déjà une réponse à valider, ceux cherchés il y a moins
 * de six mois (même complétés en partie ; sept jours si une source était en panne), ceux laissés incomplets exprès, ceux dont le code
 * est illisible ou désigne peut-être un autre ouvrage.
 */
export function toSearch(items, today) {
  const recent = ({ recherches }) => recherches?.panne && (Date.parse(today) - Date.parse(recherches.panne)) / 86400000 < FAILED_AGAIN_DAYS;
  const seeksStyles = (item) => isThin(item) && !searchedRecently(item, 'styles', today); // S120 : même un disque déjà cherché avant
  return items.filter((item) => parseCode(codeOf(item)) && !item.trouve && !item.verifie?.incomplet && !(item.soupcon && !item.verifie?.autre) && (!searchedRecently(item, 'tout', today) || seeksStyles(item)) && !recent(item))
    .map((item) => ({ item, missing: missingFields(item), wanted: wantedFields(item, today) }))
    .filter(({ item, missing, wanted }) => seeksStyles(item) || missing.some((field) => wanted.has(field)))
    .sort((a, b) => b.missing.length - a.missing.length || a.item.meta.titre.localeCompare(b.item.meta.titre, 'fr'))
    .map(({ item }) => item);
}

/**
 * Livres dont le genre manque ou n'est qu'une forme (« Roman »), à chercher dans leurs autres éditions (S123). Une fois par six mois ;
 * pas ceux qui ont déjà une réponse à valider, un code illisible, ni ceux dont les styles disent déjà le genre (proposals.js).
 */
export function toSharpen(items, today) {
  return items.filter((item) => canSharpen(item) && (!codeOf(item) || parseCode(codeOf(item))) && item.meta.titre && item.meta.auteurs?.length && !item.trouve?.champs?.genre && !item.verifie?.incomplet
    && !(item.soupcon && !item.verifie?.autre) && !searchedRecently(item, 'precis', today) && !genreInStyles(item, solidStyles(item)));
}

/** Un livre ou une bande dessinée sans série ni tome, dont la BnF ne connaît pas l'exemplaire : une autre édition peut les dire (S173). */
export const lacksPlace = ({ type, ids, meta, sources = [] }) => Boolean(parseCode(ids?.isbn ?? '')) && ['livre', 'bd', 'manga', 'comics'].includes(type) && !meta.serie?.trim() && !meta.tome && Boolean(meta.titre && meta.auteurs?.length)
  && !sources.some(({ nom, champs, accord }) => nom === 'bnf' && [...(champs ?? []), ...(accord ?? [])].includes('titre'));
/** Ceux qui restent à chercher ; une fois par six mois. */
export const toPlace = (items, today) => items.filter((item) => lacksPlace(item) && !item.trouve?.champs?.serie && !item.verifie?.incomplet && !searchedRecently(item, 'edition', today));

/** La réponse des sources, gardée sur la fiche jusqu'à ce qu'on la valide : trouve { date, champs, sources }. */
export const withFinding = (item, { fields, sources, oeuvre = item.trouve?.oeuvre }, date) => ({ ...item, trouve: { date, champs: fields, sources, ...(oeuvre ? { oeuvre } : {}) } }); // oeuvre : identifiant Wikidata, avec un univers (S152)
export function withoutFinding(item) {
  if (!item.trouve) return item;
  const { trouve, ...rest } = item;
  return rest;
}

/** Réponse encore utile : champs toujours vides et non refusés. { fields, sources } (forme de completionFor), ou null. */
export function findingOf(item, refused = () => false) {
  if (!item.trouve) return null;
  const missing = missingFields(item);
  const fields = Object.fromEntries(Object.entries(item.trouve.champs ?? {}).filter(([field, value]) => (missing.includes(field) || (field === 'univers' && !item.univers) || (field === 'genre' && canSharpen(item) && isPrecise(value))) && !refused(field, value)));
  if (isMusicType(item.type)) {
    delete fields.styles;
    const styles = canGainStyles(item) ? newStyles(item, item.trouve.champs?.styles).filter((style) => !refused(...styleRefusal(style))) : [];
    if (styles.length) fields.styles = styles;
  }
  return Object.keys(fields).length ? { fields, sources: item.trouve.sources ?? [] } : null;
}

const words = (title) => new Set(normalize(title ?? '').split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2));

/**
 * Complément proposé pour un volume, d'après les candidats des sources ({ [source]: [candidat…] }, le premier retenu).
 * Retourne { status: 'found', fields, sources } | { status: 'none' } | { status: 'mismatch', titre }. only : champs retenus (S22).
 * enrich (S120) : des styles en plus pour un disque qui en a déjà plusieurs ; sans lui, seulement s'il n'en a qu'un ou aucun.
 * mismatch : le titre trouvé ne partage aucun mot avec celui de la fiche (code mal saisi, base erronée) : rien n'est proposé.
 */
export function completionFor(item, groups, date, { only = null, enrich = false } = {}) {
  const firstPicks = defaultPicks(groups);
  if (!Object.keys(firstPicks).length) return { status: 'none' };
  const { picks } = consistentPicks(firstPicks, item.type);
  const merged = mergeCandidates(picks, item.type, date);
  // S54 : la série compte ; « One Piece » en fiche et « Opération régicide » (One Piece, 86) à la BnF sont le même livre.
  const named = ({ titre, serie, gamme }) => words([titre, serie, gamme].filter(Boolean).join(' '));
  const mine = named(item.meta);
  const theirs = named(merged.meta);
  if (mine.size && theirs.size && ![...theirs].some((word) => mine.has(word))) return { status: 'mismatch', titre: merged.meta.titre };

  // S118 : la fiche garde son genre ; celui des sources, s'il en diffère, devient un style.
  // S123 : sauf s'il ne dit qu'une forme (« Roman ») ; un genre précis est alors proposé à sa place.
  const sharper = Boolean(item.meta.genre) && canSharpen(item) && isPrecise(merged.meta.genre);
  if (printed(item.type) && item.meta.genre && !sharper) {
    const giver = merged.sources.find(({ champs }) => champs.includes('genre'));
    const styles = cleanStyles([merged.meta.genre, ...(merged.meta.styles ?? [])], item.meta.genre);
    if (styles && giver && !giver.champs.includes('styles') && cleanStyles([merged.meta.genre], item.meta.genre)) giver.champs.push('styles');
    merged.meta.styles = styles;
  }
  const fields = {};
  for (const field of missingFields(item)) if ((!only || only.includes(field)) && !isEmpty(merged.meta[field])) fields[field] = merged.meta[field];
  if (sharper && (!only || only.includes('genre'))) fields.genre = merged.meta.genre;
  if (isMusicType(item.type)) {
    delete fields.styles;
    const styles = (!only || only.includes('styles')) && (enrich ? canGainStyles(item) : isThin(item)) ? newStyles(item, merged.meta.styles) : [];
    if (styles.length) fields.styles = styles;
  }
  if (!Object.keys(fields).length) return { status: 'none' };
  // Provenance : chaque champ ajouté, rattaché à la source qui l'a fourni.
  const sources = merged.sources
    .map(({ nom, champs }) => ({ nom, date, champs: champs.filter((field) => field in fields) }))
    .filter(({ champs }) => champs.length);
  return { status: 'found', fields, sources };
}

/** Applique les champs choisis (sous-ensemble de completion.fields) ; la provenance est complétée par source. */
export function applyCompletion(item, completion, chosen = Object.keys(completion.fields)) {
  const fields = Object.fromEntries(Object.entries(completion.fields).filter(([field]) => chosen.includes(field)));
  if (!Object.keys(fields).length) return item;
  if (fields.genre && item.meta.genre) item = sharpen(item, fields.genre); // S123
  if (fields.styles && item.meta.styles?.length) fields.styles = musicStyles(item.meta.styles, fields.styles, item.meta.genre); // S120 : ajoutés, rien n'est retiré
  const sources = [...(item.sources ?? [])];
  for (const { nom, date, champs } of completion.sources) {
    const added = champs.filter((field) => field in fields);
    if (!added.length) continue;
    const index = sources.findIndex((entry) => entry.nom === nom);
    if (index >= 0) sources[index] = { ...sources[index], date, champs: [...new Set([...(sources[index].champs ?? []), ...added])] };
    else sources.push({ nom, date, champs: added });
  }
  const { univers, ...rest } = fields; // S152 : hors de meta, et toujours déduit
  const world = univers ? { univers: { valeur: univers, deduit: true }, ...(item.trouve?.oeuvre ? { ids: { ...item.ids, wikidata: item.trouve.oeuvre } } : {}) } : {};
  return { ...item, ...world, meta: { ...item.meta, ...rest }, sources };
}

/** « éditeur : Dargaud ; 48 pages ; couverture » : résumé lisible d'un complément. item : ses styles s'ajoutent à ceux qu'il a. */
export function describeFields(fields, item = null) {
  return Object.entries(fields).map(([field, value]) => {
    if (field === 'couvertureUrl') return 'couverture';
    if (field === 'styles' && item?.meta.styles?.length) return `styles en plus : ${value.join(', ')}`;
    if (field === 'genre' && item?.meta.genre) return `genre : ${value} au lieu de « ${item.meta.genre} »`; // S123
    if (field === 'pages') return `${value} pages`;
    return `${FIELD_LABELS[field]} : ${Array.isArray(value) ? value.join(', ') : value}`;
  }).join(' ; ');
}

/**
 * Fiche après une recherche par son code (lookupReport) : la réponse à valider, un soupçon si les sources parlent d'un autre ouvrage,
 * ou seulement la date. withSuspicion : js/diagnosis.js ; refused : valeurs déjà écartées.
 */
export function answerItem(item, { groups, pannes }, date, { withSuspicion, refused }) {
  const completion = completionFor(item, groups, date);
  const searched = markAnswered(item, pannes, date); // une source en panne avait peut-être la réponse : sept jours seulement
  if (completion.status === 'mismatch') return withSuspicion(searched, completion.titre, date); // S63
  const next = completion.status === 'found' ? withFinding(searched, completion, date) : searched;
  return findingOf(next, refused) ? next : searched;
}

/** Fiche après la recherche de ses autres éditions (S123) : leur genre rejoint la réponse à valider. found : findGenre(), ou null. */
export function genreAnswer(item, found, date) {
  const searched = markSearched(item, 'precis', date);
  if (!found || !canSharpen(item) || item.trouve?.champs?.genre) return searched;
  const { champs = {}, sources = [] } = item.trouve ?? {};
  const [first] = found.sources;
  const given = sources.some(({ nom }) => nom === first) ? sources.map((entry) => (entry.nom === first ? { ...entry, champs: [...entry.champs, 'genre'] } : entry))
    : [...sources, { nom: first, date, champs: ['genre'] }];
  return withFinding(searched, { fields: { ...champs, genre: found.genre }, sources: given }, item.trouve?.date ?? date);
}

/** Fiche après la recherche de sa série dans ses autres éditions (S173) : elle rejoint la réponse à valider. found : findSeries(), ou null. */
export function placeAnswer(item, found, date) {
  let searched = markSearched(item, 'edition', date);
  if (!found || !lacksPlace(item) || item.trouve?.champs?.serie) return searched;
  if (item.soupcon && !item.verifie?.autre) {
    if (!namesSeries(item.soupcon.titre, found.serie)) return searched; // peut-être un autre ouvrage : rien à ranger d'ici là
    const { soupcon, ...cleared } = searched;
    searched = cleared;
  }
  const { champs = {}, sources = [] } = item.trouve ?? {};
  const given = Object.keys(found);
  const others = sources.filter(({ nom }) => nom !== 'bnf');
  const bnf = sources.find(({ nom }) => nom === 'bnf');
  return withFinding(searched, { fields: { ...champs, ...found }, sources: [...others, { nom: 'bnf', date, champs: [...new Set([...(bnf?.champs ?? []), ...given])] }] }, item.trouve?.date ?? date);
}

const namesSeries = (titre, serie) => [...words(serie)].some((word) => words(titre).has(word));

/**
 * La réponse des sources (answer), puis celle des autres éditions. Une source qui nomme le volume par sa série (« Cycle, tome 1 ») semble parler d'un
 * autre ouvrage tant que la série n'est pas connue : elle est alors relue avec elle, pour garder ce qu'elle apporte.
 */
export function answerWithPlace(item, answer, found, date) {
  const first = answer(item);
  const placed = placeAnswer(first, found, date);
  if (!found || item.soupcon || !first.soupcon || placed.soupcon) return placed;
  const again = answer({ ...item, meta: { ...item.meta, ...found } });
  return again.soupcon ? placed : placeAnswer({ ...again, meta: item.meta }, found, date);
}

// --- La couverture (S174) ---

const COVER_AGAIN_DAYS = 30;
const isSince = (day, today, days) => Boolean(day) && (Date.parse(today) - Date.parse(day)) / 86400000 < days;
/** Une source de couvertures n'a pas répondu : son silence ne dit pas que l'image n'existe pas. */
const COVER_SOURCES = ['bnf', 'openlibrary', 'inventaire', 'googlebooks'];
export const lacksCover = (item) => !isMusicType(item.type) && Boolean(parseCode(item.ids?.isbn ?? '')) && missingFields(item).includes('couvertureUrl');
/** Livres sans couverture à redemander, sans attendre les sept jours d'une panne ; en vain, un mois plus tard. Rien si toutes les sources ont déjà répondu. */
export const toCover = (items, today) => items.filter((item) => lacksCover(item) && !item.trouve?.champs?.couvertureUrl && !item.verifie?.incomplet && !(item.soupcon && !item.verifie?.autre)
  && !searchedRecently(item, 'tout', today) && !isSince(item.recherches?.couverture, today, COVER_AGAIN_DAYS));

const samePerson = (one, other) => (one ?? []).some((nom) => (other ?? []).some((autre) => normalize(nom) === normalize(autre)));
/**
 * La couverture trouvée rejoint la réponse à valider. report : lookupCovers(). Le titre peut différer (une source nomme parfois le volume par sa série)
 * si l'auteur est le même ; sinon l'image est celle d'un autre ouvrage.
 */
export function coverAnswer(item, { groups, pannes }, date) {
  const done = (next) => (pannes.some((name) => COVER_SOURCES.includes(name)) ? next : markSearched(next, 'couverture', date));
  if (!lacksCover(item) || item.trouve?.champs?.couvertureUrl) return done(item);
  const mine = words([item.meta.titre, item.meta.serie, item.meta.gamme].filter(Boolean).join(' '));
  const right = Object.fromEntries(Object.entries(groups).map(([name, list]) => [name, list.filter(({ fields: { meta } }) => meta.couvertureUrl && (
    samePerson(meta.auteurs, item.meta.auteurs) || [...words([meta.titre, meta.serie].filter(Boolean).join(' '))].some((word) => mine.has(word))))]));
  const picks = Object.fromEntries(Object.entries(right).filter(([, list]) => list.length).map(([name, [first]]) => [name, { ...first, fields: { meta: { titre: item.meta.titre, couvertureUrl: first.fields.meta.couvertureUrl } } }]));
  if (!Object.keys(picks).length) return done(item);
  const merged = mergeCandidates(picks, item.type, date);
  const { couvertureUrl } = merged.meta;
  if (!couvertureUrl) return done(item);
  const nom = Object.keys(picks).find((name) => picks[name].fields.meta.couvertureUrl === couvertureUrl);
  const { champs = {}, sources = [] } = item.trouve ?? {};
  const known = sources.find((entry) => entry.nom === nom);
  return withFinding(done(item), { fields: { ...champs, couvertureUrl }, sources: [...sources.filter((entry) => entry !== known), { nom, date, champs: [...(known?.champs ?? []), 'couvertureUrl'] }] }, item.trouve?.date ?? date);
}

/**
 * Un volume ajouté avant que toutes les sources aient répondu (S174) : ses champs encore vides prennent ce qu'on aurait eu en attendant.
 * groups : les réponses reçues, réduites à la notice retenue. La même fiche si rien ne s'ajoute.
 */
export function completeLate(item, groups, date) {
  const completion = completionFor(item, groups, date);
  return completion.status === 'found' ? applyCompletion(item, completion, Object.keys(completion.fields).filter((field) => isEmpty(item.meta[field]))) : item;
}
