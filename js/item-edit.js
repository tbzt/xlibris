// Modification d'un item : champs corrigés à la main, prêts. Fonctions pures.

import { cloudService } from './pdf.js';
import { validateItem } from './schema.js';

export const MANUAL_SOURCE = 'manuel';

const TEXT_FIELDS = ['titre', 'sousTitre', 'editeur', 'collection', 'serie', 'tome', 'gamme', 'edition', 'langue', 'couvertureUrl'];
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

  if ('prixInitial' in values) {
    const amount = parseNumber(values.prixInitial);
    if (amount === undefined) delete meta.prixInitial;
    else if (amount !== item.meta.prixInitial?.montant) meta.prixInitial = { montant: amount, devise: 'EUR', source: MANUAL_SOURCE };
  }

  const ids = { ...item.ids };
  for (const field of ID_FIELDS) if (field in values) ids[field] = values[field].replace(/[\s-]/g, '');

  const manuel = { ...item.manuel };
  for (const field of ['etat', 'notes', 'dateAchat']) if (field in values) manuel[field] = values[field].trim();
  if ('prixPaye' in values) manuel.prixPaye = parseNumber(values.prixPaye);

  const next = {
    ...item,
    type: values.type ?? item.type,
    possession: values.possession ?? item.possession,
    supports: values.supports ?? item.supports,
    meta: withoutEmpty(meta),
    ids: withoutEmpty(ids),
    manuel: withoutEmpty(manuel),
    lecture: { ...item.lecture, statut: 'statut' in values ? (values.statut || null) : (item.lecture?.statut ?? null) },
  };
  if ('pdf' in values) {
    const lien = values.pdf.trim();
    next.pdf = withoutEmpty({ ...item.pdf, lien, service: lien ? (lien === item.pdf?.lien ? item.pdf.service : cloudService(lien)) : undefined });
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

export function lend(item, to, date) {
  const a = String(to ?? '').trim();
  if (!a) throw new Error('Indiquez à qui le volume est prêté.');
  if (currentLoan(item)) throw new Error('Ce volume est déjà prêté.');
  return { ...item, prets: [...(item.prets ?? []), { a, depuis: date, rendu: null }] };
}

export function giveBack(item, date) {
  return { ...item, prets: (item.prets ?? []).map((pret) => (pret.rendu ? pret : { ...pret, rendu: date })) };
}
