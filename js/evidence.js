// Confiance dans une fiche (S53) : ce que les sources confirment, ce sur quoi elles se contredisent, ce que l'utilisateur a
// tranché. Fonctions pures.
//
// Trois traces, toutes facultatives (une fiche d'avant S53 n'en a pas et reste valable) :
//   sources[].champs : champs donnés par cette source (depuis S1) ;
//   sources[].accord : champs donnés par une autre, et que cette source confirme ;
//   preuves          : { champ: [{ source, valeur }] }, seulement en cas de désaccord — valeur retenue d'abord.
// Un désaccord est tranché quand le champ est dans les champs « manuel » : choisi ou corrigé par l'utilisateur.

import { normalize } from './search.js';

export const MANUAL = 'manuel';
export const DEDUCED_SOURCE = 'vos-volumes'; // valeurs déduites des autres volumes (js/deduce.js)

/** Champs comparés entre sources, avec leur nom dans une phrase. Les autres varient trop d'un catalogue à l'autre. */
export const COMPARED = {
  titre: 'Titre', auteurs: 'Auteurice', editeur: 'Éditeur', annee: 'Année', pages: 'Pages', tome: 'Tome', langue: 'Langue',
};

const words = (text) => normalize(String(text ?? '')).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
// Mots d'une raison sociale qui ne nomment personne : « Éd. du Seuil » = « Seuil », « Glénat BD » = « Glénat ».
const COMPANY = new Set(['ed', 'eds', 'edition', 'editions', 'editeur', 'librairie', 'les', 'le', 'la', 'l', 'de', 'du', 'des', 'd', 'et', 'cie', 'bd', 'inc', 'sa', 'publishing', 'books', 'press', 'verlag', 'france', 'jeunesse', 'junior', 'comics', 'manga', 'mangas']);
// Une même maison sous deux noms : la Librairie générale française publie Le Livre de poche.
const HOUSES = [[/librairie generale francaise|\blgf\b/, 'livre poche']];
const NOBODY = new Set(['staff', 'collectif', 'anonyme', 'various', 'divers']);
// Noms en caractères latins seulement : « 尾田栄一郎 » et « Eiichirō Oda » sont la même personne.
const surnames = (names) => names.map((name) => words(name).filter((word) => /^[a-z]{2,}$/.test(word) && !NOBODY.has(word))).filter((name) => name.length);
const PAGE_MARGIN = 0.1; // pages liminaires, cahiers d'images : un catalogue les compte, l'autre non

/**
 * Deux valeurs d'un même champ se contredisent-elles ? Une valeur absente ne contredit rien ; une valeur plus complète non
 * plus (un auteur de plus, un éditeur suivi de sa marque).
 */
export function contradicts(field, a, b) {
  if (a == null || b == null || a === '' || b === '') return false;
  if (field === 'annee') return Math.abs(a - b) > 1; // dépôt légal ou parution : un an d'écart n'est pas un désaccord
  if (field === 'titre') {
    const [mine, other] = [words(a), words(b)];
    const within = (small, large) => small.every((word) => large.includes(word));
    return !within(mine, other) && !within(other, mine);
  }
  if (field === 'pages') return Math.abs(a - b) > Math.max(a, b) * PAGE_MARGIN;
  if (field === 'auteurs') {
    const [mine, others] = [surnames(a), surnames(b)];
    if (!mine.length || !others.length) return false;
    return !mine.some((name) => others.some((other) => name.some((word) => word.length > 2 && other.includes(word))));
  }
  if (field === 'editeur') {
    const house = (text) => HOUSES.reduce((name, [pattern, known]) => (pattern.test(name) ? known : name), words(text).join(' '));
    const significant = (text) => words(house(text)).filter((word) => !COMPANY.has(word));
    const [mine, other] = [significant(a), significant(b)];
    return mine.length > 0 && other.length > 0 && !mine.some((word) => other.includes(word));
  }
  return words(a).join(' ') !== words(b).join(' ');
}

/**
 * Accords et désaccords autour des valeurs retenues. picks : { [source]: candidat } (notices gardées par consistentPicks) ;
 * fiche : { meta, sources }. Retour : { sources, preuves } — sources complétées de leurs accords (une source qui n'a fait que
 * confirmer y entre aussi) ; preuves : désaccords, et autres couvertures trouvées.
 */
export function evidence(picks, { meta, sources = [] }, date = null) {
  const giver = (field) => sources.find(({ champs }) => champs?.includes(field))?.nom ?? MANUAL;
  const agreed = {};
  const preuves = {};
  for (const field of Object.keys(COMPARED)) {
    const kept = meta[field];
    if (kept === undefined || kept === null || kept === '') continue;
    const from = giver(field);
    // Un titre qui est celui de la série n'est pas un autre titre (« One Piece » pour « Opération régicide »).
    const isSerie = (value) => field === 'titre' && meta.serie && !contradicts('titre', value, meta.serie);
    const others = Object.entries(picks).filter(([source, pick]) => source !== from && pick.fields.meta?.[field] !== undefined);
    const against = others.filter(([, pick]) => contradicts(field, kept, pick.fields.meta[field]) && !isSerie(pick.fields.meta[field]));
    for (const [source, pick] of others) if (!contradicts(field, kept, pick.fields.meta[field])) (agreed[source] ??= []).push(field);
    if (against.length) preuves[field] = [{ source: from, valeur: kept }, ...against.map(([source, pick]) => ({ source, valeur: pick.fields.meta[field] }))];
  }
  // Couvertures : deux images ne se comparent pas ; les autres sont gardées pour être choisies d'un geste.
  const covers = Object.entries(picks).map(([source, pick]) => ({ source, valeur: pick.fields.meta?.couvertureUrl }))
    .filter(({ valeur }, index, all) => valeur && valeur !== meta.couvertureUrl && all.findIndex((other) => other.valeur === valeur) === index);
  if (covers.length) preuves.couvertureUrl = [...(meta.couvertureUrl ? [{ source: giver('couvertureUrl'), valeur: meta.couvertureUrl }] : []), ...covers];

  const known = new Set(sources.map(({ nom }) => nom));
  return {
    sources: [
      ...sources.map((entry) => {
        const { accord, ...rest } = entry;
        return agreed[entry.nom] ? { ...rest, accord: agreed[entry.nom] } : rest;
      }),
      ...Object.entries(agreed).filter(([source]) => !known.has(source)).map(([nom, accord]) => ({ nom, date, champs: [], accord })),
    ],
    preuves,
  };
}

/** Champ saisi, choisi ou corrigé par l'utilisateur. */
export const isManual = (item, field) => (item.sources ?? []).some(({ nom, champs }) => nom === MANUAL && champs?.includes(field));

/**
 * État d'un champ rempli : 'corrige' (vous, contre une source), 'choisi' (vous, une des valeurs proposées), 'saisi' (vous,
 * aucune source ne le donnait), 'desaccord', 'confirme' (deux sources), 'source' (une seule), 'deduit' ; null si l'origine est
 * inconnue (fiche ancienne).
 */
export function fieldState(item, field) {
  const values = item.preuves?.[field] ?? [];
  if (isManual(item, field)) {
    if (values.some(({ source, valeur }) => source !== MANUAL && !contradicts(field, valeur, item.meta[field]) && String(valeur) === String(item.meta[field]))) return 'choisi';
    return values.length || item.sources.some(({ nom, champs }) => nom !== MANUAL && champs?.includes(field)) ? 'corrige' : 'saisi';
  }
  if (values.length && field !== 'couvertureUrl') return 'desaccord';
  const giver = (item.sources ?? []).find(({ champs }) => champs?.includes(field));
  if (!giver) return null;
  if (giver.deduit) return 'deduit';
  return item.sources.some(({ accord }) => accord?.includes(field)) ? 'confirme' : 'source';
}

// S119 : une déduction ne prouve rien. Les styles d'un volume peuvent être en partie déduits, en partie saisis : l'entrée
// déduite de la provenance garde la liste des siens (styles: […]) ; une entrée d'avant S119 n'en a pas, et vaut pour tous, sauf
// si le champ a été touché à la main depuis.

/** Vous avez vidé ce champ : c'est un choix, aucune déduction ne le remplit. */
export const isEmptied = (item, field) => {
  const value = item.meta?.[field];
  return isManual(item, field) && (Array.isArray(value) ? !value.length : !String(value ?? '').trim());
};

/**
 * S181 : relecture de la bibliothèque, faite à votre demande, fiche par fiche. Une valeur déduite, affichée comme telle, mais vérifiée : elle vaut pour
 * les autres volumes de la gamme, et aucune autre déduction ne la remplace.
 */
export const REVIEW_SOURCE = 'relecture';
export const isReviewed = (item, field) => (item.sources ?? []).some(({ nom, champs }) => nom === REVIEW_SOURCE && champs?.includes(field));

/** Styles déduits, parmi ceux du volume. */
export function deducedStyles(item) {
  const styles = item.meta?.styles ?? [];
  const entry = (item.sources ?? []).find(({ nom, deduit, champs }) => deduit && nom !== REVIEW_SOURCE && champs?.includes('styles'));
  if (!entry) return [];
  if (!entry.styles) return isManual(item, 'styles') ? [] : styles;
  const known = new Set(entry.styles.map((style) => normalize(style)));
  return styles.filter((style) => known.has(normalize(style)));
}
/** Styles saisis ou donnés par une source : les seuls sur lesquels s'appuyer. */
export function solidStyles(item) {
  const deduced = new Set(deducedStyles(item));
  return (item.meta?.styles ?? []).filter((style) => !deduced.has(style));
}
/** Genre saisi ou donné par une source, sinon null. */
export const solidGenre = (item) => (item.meta?.genre?.trim() && (fieldState(item, 'genre') !== 'deduit' || isReviewed(item, 'genre')) ? item.meta.genre.trim() : null);

/** Champs en désaccord, non tranchés : [{ field, values: [{ source, valeur }] }]. */
export const disagreements = (item) => Object.keys(item.preuves ?? {}).filter((field) => COMPARED[field] && fieldState(item, field) === 'desaccord')
  .map((field) => ({ field, values: item.preuves[field] }));

/** Autres couvertures proposées par les sources, sans celle de la fiche. */
export const otherCovers = (item) => (item.preuves?.couvertureUrl ?? []).filter(({ valeur }) => valeur !== item.meta.couvertureUrl);

/** Compte des états des champs comparés, pour une phrase : { confirme, source, desaccord, vous, inconnu }. */
export function trustSummary(item) {
  const counts = { confirme: 0, source: 0, desaccord: 0, vous: 0, deduit: 0, inconnu: 0 };
  for (const field of Object.keys(COMPARED)) {
    const value = item.meta[field];
    if (value == null || value === '' || (Array.isArray(value) && !value.length)) continue;
    const state = fieldState(item, field);
    counts[['corrige', 'choisi', 'saisi'].includes(state) ? 'vous' : state ?? 'inconnu'] += 1;
  }
  return counts;
}

/**
 * Tranche un champ : valeur gardée ou prise à une source. Le champ devient « manuel » : aucune recherche ultérieure ne le
 * remettra en cause. Une nouvelle couverture efface la teinte de l'ancienne, recalculée ensuite.
 */
export function settleField(item, field, valeur, date) {
  const sources = item.sources ?? [];
  const manual = sources.find(({ nom }) => nom === MANUAL);
  const next = {
    ...item,
    meta: { ...item.meta, [field]: valeur },
    sources: [...sources.filter(({ nom }) => nom !== MANUAL), { nom: MANUAL, date, champs: [...new Set([...(manual?.champs ?? []), field])] }],
  };
  if (field === 'couvertureUrl') {
    if (next.dos?.couleur) {
      next.dos = { ...next.dos };
      delete next.dos.couleur;
    }
    // La photo personnelle passe avant toute image : la choisir ailleurs, c'est renoncer à la montrer.
    if (next.manuel?.photoCouverture) {
      next.manuel = { ...next.manuel };
      delete next.manuel.photoCouverture;
    }
  }
  return next;
}
