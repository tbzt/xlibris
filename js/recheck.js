// Fiche existante comparée aux sources (S53) : accords et désaccords notés sans rien changer aux valeurs, champs vides
// proposés, notice remplacée quand ce n'était pas le bon ouvrage. Fonctions pures.

import { withSuspicion, withoutSuspicion } from './diagnosis.js';
import { evidence, MANUAL } from './evidence.js';
import { consistentPicks, defaultPicks, detectedKind, mergeCandidates } from './merge.js';
import { normalize } from './search.js';
import { SHEET_SOURCE } from './spreadsheet.js';

const words = (text) => new Set(normalize(text ?? '').split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2));
const sharesWord = (a, b) => [...words(a)].some((word) => words(b).has(word));

/** Origines qui sont de la main de l'utilisateur : ses saisies, son tableur. */
const OWN = [MANUAL, SHEET_SOURCE];

/**
 * Compare une fiche aux réponses des sources (groups). Retour : { status: 'none' } (aucune notice) ;
 * { status: 'mismatch', titre, item } (les sources parlent d'un autre ouvrage : seul le soupçon est noté, S63) ;
 * { status: 'found', item } — même fiche, avec accords, désaccords et date du contrôle.
 */
export function compareToSources(item, groups, date) {
  const first = defaultPicks(groups);
  if (!Object.keys(first).length) return { status: 'none' };
  const { picks } = consistentPicks(first, detectedKind(first) ?? item.type);
  const same = Object.fromEntries(Object.entries(picks).filter(([, pick]) => {
    const { titre, serie } = pick.fields.meta ?? {};
    return !titre || sharesWord([item.meta.titre, item.meta.serie, item.meta.gamme].filter(Boolean).join(' '), [titre, serie].filter(Boolean).join(' '));
  }));
  if (!Object.keys(same).length) {
    const { titre } = Object.values(picks)[0].fields.meta;
    return { status: 'mismatch', titre, item: withSuspicion(item, titre, date) };
  }
  const { sources, preuves } = evidence(same, item, date);
  const next = { ...withoutSuspicion(item), sources, controle: date };
  if (Object.keys(preuves).length) next.preuves = preuves;
  else delete next.preuves;
  return { status: 'found', item: next };
}

/** Notices proposées pour remplacer celle d'une fiche : une par source et par candidat, dans l'ordre reçu. */
export const noticesOf = (groups) => Object.entries(groups).flatMap(([source, list]) => (list ?? []).map((candidate) => ({ source, candidate })));

/**
 * Remplace la notice d'une fiche par le candidat choisi (complété par les sources qui s'accordent avec lui). Gardés : tout ce
 * qui est de la main de l'utilisateur (saisies, tableur, champs d'origine inconnue), le code, l'exemplaire, la lecture, les
 * prêts. Retirés : les champs que l'ancienne notice avait donnés.
 */
export function replaceNotice(item, { source, candidate }, groups, date) {
  const others = Object.fromEntries(Object.entries(groups).filter(([name]) => name !== source));
  const { picks } = consistentPicks({ ...defaultPicks({ ...others, [source]: [candidate] }) }, item.type, { trusted: source });
  const fresh = mergeCandidates(picks, item.type, date);
  const sources = item.sources ?? [];
  const own = sources.filter(({ nom }) => OWN.includes(nom));
  const mine = new Set(own.flatMap(({ champs }) => champs ?? []));
  const replaced = new Set(sources.filter(({ nom }) => !OWN.includes(nom)).flatMap(({ champs }) => champs ?? []).filter((field) => !mine.has(field)));
  const keep = (values) => Object.fromEntries(Object.entries(values ?? {}).filter(([field]) => !replaced.has(field)));
  const meta = { ...fresh.meta, ...keep(item.meta) };
  const next = {
    ...withoutSuspicion(item),
    meta,
    ids: { ...fresh.ids, ...keep(item.ids), ...(item.ids?.isbn ? { isbn: item.ids.isbn } : {}), ...(item.ids?.ean ? { ean: item.ids.ean } : {}) },
    sources: [
      // Une valeur gardée de l'utilisateur n'est pas créditée à la nouvelle notice.
      ...fresh.sources.map((entry) => ({ ...entry, champs: entry.champs.filter((field) => !mine.has(field) && (field in fresh.ids || meta[field] === fresh.meta[field])) })),
      ...own,
    ],
    controle: date,
  };
  delete next.preuves;
  delete next.trouve; // S113 : réponse à l'ancienne notice
  const trust = evidence(picks, next, date);
  next.sources = trust.sources;
  if (Object.keys(trust.preuves).length) next.preuves = trust.preuves;
  if (meta.couvertureUrl !== item.meta.couvertureUrl && next.dos?.couleur) {
    next.dos = { ...next.dos };
    delete next.dos.couleur;
  }
  return next;
}
