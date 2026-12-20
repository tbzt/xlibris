// Modification d'un item : champs corrigés à la main, prêts. Fonctions pures.

import { cloudService } from './pdf.js';
import { validateItem } from './schema.js';
import { normalize } from './search.js';

export const MANUAL_SOURCE = 'manuel';

const TEXT_FIELDS = ['titre', 'sousTitre', 'editeur', 'collection', 'serie', 'tome', 'gamme', 'edition', 'langue', 'couvertureUrl', 'genre'];
const NUMBER_FIELDS = ['annee', 'pages'];
const ID_FIELDS = ['isbn', 'ean'];

const sameValue = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const withoutEmpty = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => (
  value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && !value.length))));

/** Liste d'auteurs saisie « A, B ; C » → ['A', 'B', 'C']. */
export const parseNames = (text) => String(text ?? '').split(/[;,\n]/).map((name) => name.trim()).filter(Boolean);

function parseNumber(text) {
  const value = String(text ?? '').trim();
  if (!value) return undefined;
  const number = Number(value.replace(',', '.'));
  return Number.isFinite(number) ? number : NaN;
}

/**
 * Applique les valeurs d'un formulaire (chaînes) à l'item. Retourne l'item complet, prêt à enregistrer ;
 * les champs de meta et ids réellement changés sont ajoutés à la provenance « manuel ».
 * Lève une erreur lisible si le résultat n'est pas valide.
 */
export function applyEdit(item, values, date) {
  const meta = { ...item.meta };
  for (const field of TEXT_FIELDS) if (field in values) meta[field] = values[field].trim();
  for (const field of NUMBER_FIELDS) if (field in values) meta[field] = parseNumber(values[field]);
  if ('auteurs' in values) meta.auteurs = parseNames(values.auteurs);
  if ('styles' in values) meta.styles = parseTags(values.styles); // musique (S22) : styles Discogs, corrigeables

  if ('prixInitial' in values) {
    const amount = parseNumber(values.prixInitial);
    if (amount === undefined) delete meta.prixInitial;
    else if (amount !== item.meta.prixInitial?.montant) meta.prixInitial = { montant: amount, devise: 'EUR', source: MANUAL_SOURCE };
  }

  const ids = { ...item.ids };
  for (const field of ID_FIELDS) if (field in values) ids[field] = values[field].replace(/[\s-]/g, '');

  const manuel = { ...item.manuel };
  for (const field of ['etat', 'notes', 'dateAchat', 'emplacement']) if (field in values) manuel[field] = values[field].replace(/[ \t]+/g, ' ').trim();
  if ('prixPaye' in values) manuel.prixPaye = parseNumber(values.prixPaye);

  const next = {
    ...item,
    type: values.type ?? item.type,
    possession: values.possession ?? item.possession,
    supports: values.supports ?? item.supports,
    meta: withoutEmpty(meta),
    ids: withoutEmpty(ids),
    manuel: withoutEmpty(manuel),
    lecture: {
      ...item.lecture,
      statut: 'statut' in values ? (values.statut || null) : (item.lecture?.statut ?? null),
      ...('debut' in values && { debut: values.debut || null }),
      ...('fin' in values && { fin: values.fin || null }),
    },
  };
  if ('pdf' in values) {
    const lien = values.pdf.trim();
    next.pdf = withoutEmpty({ ...item.pdf, lien, service: lien ? (lien === item.pdf?.lien ? item.pdf.service : cloudService(lien)) : undefined });
  }
  if ('etiquettes' in values) {
    const tags = parseTags(values.etiquettes);
    if (tags.length) next.etiquettes = tags;
    else delete next.etiquettes;
  }
  if ('univers' in values) {
    const valeur = values.univers.replace(/\s+/g, ' ').trim();
    if (!valeur) delete next.univers;
    else if (valeur !== item.univers?.valeur) next.univers = { valeur, deduit: false };
  }
  // Emprunt (S29) : gardé seulement pour un volume emprunté ; dates vides → null.
  if (next.possession !== 'emprunte') delete next.emprunt;
  else if ('empruntLieu' in values) {
    next.emprunt = {
      lieu: values.empruntLieu.replace(/\s+/g, ' ').trim(),
      depuis: values.empruntDepuis || null,
      retour: values.empruntRetour || null,
      rendu: values.empruntRendu || null,
    };
  }
  for (const section of ['ids', 'manuel', 'pdf']) if (next[section] && !Object.keys(next[section]).length) delete next[section];
  // Une nouvelle adresse de couverture invalide l'ancienne teinte, recalculée ensuite.
  if (!sameValue(item.meta.couvertureUrl, next.meta.couvertureUrl) && next.dos?.couleur) {
    next.dos = { ...next.dos };
    delete next.dos.couleur;
  }

  const changed = [
    ...Object.keys({ ...item.meta, ...next.meta }).filter((field) => !sameValue(item.meta[field], next.meta[field])),
    ...ID_FIELDS.filter((field) => !sameValue(item.ids?.[field], next.ids?.[field])),
  ];
  next.sources = markManual(item.sources ?? [], changed, date);

  const errors = validateItem(next);
  if (errors.length) throw new Error(`Modification refusée : ${errors.join(', ')}.`);
  return next;
}

/** Étiquettes saisies « à vendre, Noël » → sans doublon (casse et accents ignorés), dans l'ordre saisi. */
export function parseTags(text) {
  const seen = new Set();
  return String(text ?? '').split(/[,;\n]/).map((tag) => tag.replace(/\s+/g, ' ').trim()).filter((tag) => {
    const key = normalize(tag);
    if (!tag || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Note (1 à 5, ou null) et avis personnels ; l'avis disparaît quand les deux sont vides. */
export function withReview(item, { note = item.avis?.note ?? null, texte = item.avis?.texte ?? '' } = {}) {
  const clean = String(texte ?? '').trim();
  if (note != null && !(Number.isInteger(note) && note >= 1 && note <= 5)) throw new Error('Note de 1 à 5 étoiles.');
  const { avis, ...rest } = item;
  return note || clean ? { ...rest, avis: { note: note || null, texte: clean } } : rest;
}

/** Ajoute des champs à l'entrée « manuel » de la provenance (créée au besoin). */
export function markManual(sources, fields, date) {
  if (!fields.length) return sources;
  const manual = sources.find(({ nom }) => nom === MANUAL_SOURCE);
  const others = sources.filter(({ nom }) => nom !== MANUAL_SOURCE);
  const champs = [...new Set([...(manual?.champs ?? []), ...fields])];
  return [...others, { nom: MANUAL_SOURCE, date, champs }];
}

/** Prêt en cours (sans date de retour), ou null. */
export const currentLoan = (item) => item.prets?.find(({ rendu }) => !rendu) ?? null;

/** Prête le volume ; member ({ uid }) relie le prêt au compte d'un membre de la famille (S15). */
export function lend(item, to, date, member = null) {
  const a = String(to ?? '').trim();
  if (!a) throw new Error('Indiquez à qui le volume est prêté.');
  if (currentLoan(item)) throw new Error('Ce volume est déjà prêté.');
  return { ...item, prets: [...(item.prets ?? []), { a, depuis: date, rendu: null, ...(member?.uid ? { uid: member.uid } : {}) }] };
}

export function giveBack(item, date) {
  return { ...item, prets: (item.prets ?? []).map((pret) => (pret.rendu ? pret : { ...pret, rendu: date })) };
}

// ——— Univers ———

/** Clé de série : série, sinon gamme (JdR), comparée sans accents ni casse ; null si aucune. */
export function seriesKey({ meta }) {
  const name = (meta.serie || meta.gamme || '').trim();
  return name ? normalize(name).replace(/\s+/g, ' ') : null;
}

/** Autres volumes de la même série ou gamme. */
export function seriesSiblings(items, item) {
  const key = seriesKey(item);
  if (!key) return [];
  return items.filter((other) => other.id !== item.id && seriesKey(other) === key);
}

/** Univers déjà utilisés, sans doublon (casse et accents), triés. */
export function knownUniverses(items) {
  const names = new Map();
  for (const { univers } of items) {
    const valeur = univers?.valeur?.trim();
    if (valeur && !names.has(normalize(valeur))) names.set(normalize(valeur), valeur);
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b, 'fr'));
}

/** Même univers (saisi à la main) ; l'item est rendu tel quel s'il l'a déjà. */
export function withUniverse(item, valeur) {
  if (!valeur) {
    if (!item.univers) return item;
    const { univers, ...rest } = item;
    return rest;
  }
  if (item.univers?.valeur === valeur && !item.univers.deduit) return item;
  return { ...item, univers: { valeur, deduit: false } };
}

/**
 * Univers proposé par une source (Wikidata) et accepté d'un geste : marqué déduit (CLAUDE.md), corrigeable dans
 * « Modifier » ; l'identifiant de l'œuvre et la provenance sont ajoutés. Une entrée « wikidata » antérieure est remplacée.
 */
export function withDeducedUniverse(item, valeur, { source, id }, date) {
  const sources = (item.sources ?? []).filter(({ nom }) => nom !== source);
  return {
    ...item,
    univers: { valeur, deduit: true },
    ids: { ...item.ids, [source]: id },
    sources: [...sources, { nom: source, date, champs: ['univers', source] }],
  };
}
