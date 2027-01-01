// Fiche existante comparée aux sources (S53) : accords et désaccords notés sans rien changer aux valeurs, champs vides
// proposés, notice remplacée quand ce n'était pas le bon ouvrage. Fonctions pures.

import { withSuspicion, withoutSuspicion } from './diagnosis.js';
import { evidence, MANUAL } from './evidence.js';
import { consistentPicks, defaultPicks, detectedKind, mergeCandidates } from './merge.js';
import { mayBeSame, personKey } from './names.js';
import { normalize } from './search.js';
import { SHEET_SOURCE } from './spreadsheet.js';
import { printed } from './media.js';

const words = (text) => new Set(normalize(text ?? '').split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2));
const letters = (text) => normalize(text ?? '').replace(/[^\p{L}\p{N}]+/gu, '');
const singular = (word) => word.replace(/[sx]$/, '');
/** S181 : un pluriel, une espace de trop ou un titre d'une lettre n'en font pas un autre ouvrage. */
const sharesWord = (a, b) => { const theirs = new Set([...words(b)].map(singular)); return [...words(a)].some((word) => theirs.has(singular(word))); };
const sameLetters = (ours, theirs) => ours.some((a) => letters(a) && theirs.some((b) => letters(a) === letters(b)));

/** Origines qui sont de la main de l'utilisateur : ses saisies, son tableur. */
const OWN = [MANUAL, SHEET_SOURCE];

/**
 * Compare une fiche aux réponses des sources (groups) ; pannes : sources qui n'ont pas répondu. Retour : { status: 'none', item } (aucune
 * notice : seule la date du contrôle est notée) ;
 * { status: 'mismatch', titre, item } (les sources parlent d'un autre ouvrage : seul le soupçon est noté, S63) ;
 * reprise (S152) : les rôles et les numéros d'autorité que la fiche n'a pas s'ajoutent à ceux qu'elle a.
 * { status: 'found', item } — même fiche, avec accords, désaccords et date du contrôle.
 */
export function compareToSources(item, groups, date, { pannes = [], reprise = false } = {}) {
  const first = defaultPicks(groups);
  if (!Object.keys(first).length) return { status: 'none', item: { ...rolesAsked(item, date, pannes), controle: date } };
  const { picks } = consistentPicks(first, detectedKind(first) ?? item.type);
  const same = Object.fromEntries(Object.entries(picks).filter(([, pick]) => {
    const { titre, serie } = pick.fields.meta ?? {};
    return !titre || sameLetters([item.meta.titre, item.meta.serie, item.meta.sousTitre], [titre, serie]) || sharesWord([item.meta.titre, item.meta.serie, item.meta.gamme].filter(Boolean).join(' '), [titre, serie].filter(Boolean).join(' '));
  }));
  if (!Object.keys(same).length) {
    const { titre } = Object.values(picks)[0].fields.meta;
    return { status: 'mismatch', titre, item: withSuspicion(rolesAsked(item, date, pannes), titre, date) };
  }
  item = reprise ? withMoreRoles(item, same, date, pannes) : withRoles(item, same, date, pannes);
  const { sources, preuves } = evidence(same, item, date);
  const next = { ...withoutSuspicion(item), sources, controle: date };
  if (Object.keys(preuves).length) next.preuves = preuves;
  else delete next.preuves;
  return { status: 'found', item: next };
}

/** S131 : une fiche sans contributions, dont une source à notices de bibliothèque avait donné les auteurs, peut apprendre qui a traduit ou illustré. */
export const lacksRoles = (item) => printed(item.type) && !item.meta.contributions && !item.recherches?.roles && (item.sources ?? []).some(({ nom }) => ['bnf', 'sudoc'].includes(nom));
/** Note que les rôles ont été demandés, quelle que soit la réponse ; pas si la BnF ou le Sudoc était en panne : ils se redemanderont. */
const rolesAsked = (item, date, pannes) => (!lacksRoles(item) || pannes.some((name) => ['bnf', 'sudoc'].includes(name)) ? item : { ...item, recherches: { ...item.recherches, roles: date } });
/** Contributions de la première notice qui en a, si la fiche n'en porte pas ; demandé une seule fois. La liste des auteurs ne bouge pas. */
function withRoles(item, picks, date, pannes) {
  if (item.meta.contributions || isOwnField(item, 'contributions')) return item;
  const giver = ['bnf', 'sudoc'].find((name) => picks[name]?.fields.meta?.contributions?.length);
  const asked = rolesAsked(item, date, pannes);
  if (!giver) return asked;
  const known = (item.sources ?? []).some(({ nom }) => nom === giver);
  // S132 : la hauteur dépend de l'édition ; seulement si la notice est celle du même ISBN.
  const { meta: told, ids } = picks[giver].fields;
  const sized = told.hauteur && !item.meta.hauteur && ids?.isbn && ids.isbn === item.ids?.isbn;
  const credit = { nom: giver, date, champs: [] };
  return {
    ...asked, meta: { ...item.meta, contributions: told.contributions.map((entry) => ({ ...entry, nom: asListed(entry.nom, item.meta.auteurs) })), ...(sized ? { hauteur: told.hauteur } : {}) },
    sources: [...(item.sources ?? []), ...(known ? [] : [credit])].map((entry) => (entry.nom === giver ? { ...entry, champs: [...(entry.champs ?? []), 'contributions', ...(sized ? ['hauteur'] : [])] } : entry)),
  };
}
/**
 * Le nom comme la fiche l'écrit (S152) : « John Ronald Reuel Tolkien » (BnF) est le « J. R. R. Tolkien » de vos auteurs. Sur le même volume, une
 * abréviation qui ne convient qu'à un seul d'entre eux suffit ; sinon la notice garde son écriture.
 */
function asListed(nom, auteurs = []) {
  const key = personKey(nom);
  const same = auteurs.find((name) => personKey(name) === key);
  if (same) return same;
  const near = auteurs.filter((name) => mayBeSame(personKey(name), key));
  return near.length === 1 ? near[0] : nom;
}

/**
 * S152 : ce que la BnF puis le Sudoc savent de plus. Un nom déjà là, au même rôle, reçoit seulement son numéro ; un nom nouveau s'ajoute, écrit
 * comme dans vos auteurs. Des contributeurs saisis à la main restent les vôtres : ils ne reçoivent que des numéros.
 */
function withMoreRoles(item, picks, date, pannes) {
  const own = isOwnField(item, 'contributions');
  let next = item;
  for (const giver of ['bnf', 'sudoc']) {
    const told = picks[giver]?.fields.meta?.contributions;
    if (!told?.length) continue;
    if (!next.meta.contributions && !own) { next = withRoles(next, { [giver]: picks[giver] }, date, pannes); continue; }
    next = addRoles(next, giver, told, date);
  }
  return rolesAsked(next, date, pannes);
}
/** Joint à la fiche les contributeurs nommés par giver ; la même fiche s'il n'apprend rien. Sert aussi aux pages relues (S153, js/pages.js). */
export function addRoles(item, giver, told, date) {
  if (!told?.length) return item;
  const own = isOwnField(item, 'contributions');
  const had = item.meta.contributions ?? [];
  const list = had.map((entry) => (own ? { ...entry } : { ...entry, nom: asListed(entry.nom, item.meta.auteurs) }));
  for (const { nom: given, role, autorite } of told) {
    const nom = asListed(given, item.meta.auteurs);
    const same = list.find((entry) => entry.role === role && personKey(entry.nom) === personKey(nom));
    if (same) {
      const clash = Object.entries(autorite ?? {}).some(([scheme, number]) => same.autorite?.[scheme] && same.autorite[scheme] !== number);
      if (autorite && !clash) same.autorite = { ...autorite, ...same.autorite };
    } else if (!own) {
      list.push({ nom, role, ...(autorite ? { autorite } : {}) });
    }
  }
  if (JSON.stringify(list) === JSON.stringify(had)) return item;
  const grown = list.length > had.length;
  const entries = item.sources ?? [];
  const credit = (entry) => (entry.nom === giver && grown ? { ...entry, champs: [...new Set([...(entry.champs ?? []), 'contributions'])] } : entry);
  return { ...item, meta: { ...item.meta, contributions: list }, sources: (grown && !entries.some(({ nom }) => nom === giver) ? [...entries, { nom: giver, date, champs: [] }] : entries).map(credit) };
}
export const isOwnField = (item, field) => (item.sources ?? []).some(({ nom, champs }) => OWN.includes(nom) && champs?.includes(field));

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
