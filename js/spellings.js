// Le carnet d'écritures (S182) : « ce nom s'écrit ainsi », retenu pour la suite. Fonctions pures.
//
// Réunir deux noms corrigeait les fiches du jour ; le prochain ajout ramenait l'ancienne écriture. La règle est maintenant gardée avec la mémoire
// de la Collation (upkeep.ecritures, js/upkeep.js) : appliquée à chaque ajout, proposée pour les volumes déjà là. Deux écritures qui ne
// diffèrent que par les accents, les espaces ou les points n'ont pas besoin de règle ; une lettre d'écart se demande.

import { printed } from './media.js';
import { mayBeSame, namesIndex, personKey } from './names.js';
import { NOBODY } from './order.js';
import { normalize } from './search.js';
import { houseKey, knownPublisher, neatPublisher, publisherSpellings } from './tidy.js';
import { isLeft } from './upkeep.js';

export const ruleKey = (sorte, name) => `${sorte}|${sorte === 'editeur' ? houseKey(name) : personKey(name)}`;

/** Éditeurs que leurs seules lettres ne rapprochent pas ; collection : le nom d'une collection donné pour celui de la maison. */
const KNOWN = [
  ['Panini France', 'Panini Comics'], ['Panini France S.A.', 'Panini Comics'], ['12 Singes (Les)', 'Les XII Singes'], ['Agate RPG', 'Agate Éditions'],
  ['Descartes Éditeur', 'Jeux Descartes'], ['A. Michel', 'Albin Michel'], ['Folio', 'Gallimard', 'Folio'], ['Babel', 'Actes Sud', 'Babel'],
].map(([de, vers, collection]) => [ruleKey('editeur', de), { sorte: 'editeur', de, vers, ...(collection ? { collection } : {}) }]);

/** Toutes les règles, les vôtres d'abord : [{ cle, sorte, de, vers, collection?, fournie, active }]. Une règle fournie que vous avez arrêtée porte vers: ''. */
export function rulesOf(upkeep) {
  const mine = upkeep?.ecritures ?? {};
  return [
    ...Object.entries(mine).filter(([, { vers }]) => vers).map(([cle, rule]) => ({ cle, ...rule, fournie: false, active: true })).sort((a, b) => a.vers.localeCompare(b.vers, 'fr')),
    ...KNOWN.filter(([cle]) => !mine[cle]?.vers).map(([cle, rule]) => ({ cle, ...rule, fournie: true, active: !mine[cle] })),
  ];
}

/** Retient « de s'écrit vers ». Les règles qui menaient à « de » mènent désormais à « vers » ; celle qui partait de « vers » tombe. */
export function withRule(upkeep, { sorte, de, vers, collection }, le) {
  const key = ruleKey(sorte, de);
  const target = ruleKey(sorte, vers);
  const ecritures = {};
  for (const [cle, rule] of Object.entries(upkeep?.ecritures ?? {})) {
    if (cle === target && rule.vers) continue;
    ecritures[cle] = rule.sorte === sorte && rule.vers && ruleKey(sorte, rule.vers) === key ? { ...rule, vers } : rule;
  }
  if (KNOWN.some(([cle]) => cle === target)) ecritures[target] = { sorte, de: vers, vers: '', le }; // « Gallimard » → « Folio » : la règle fournie s'arrête
  ecritures[key] = { sorte, de, vers, ...(collection ? { collection } : {}), le };
  return { ...upkeep, ecritures };
}
/** Oublie une règle ; une règle fournie est arrêtée, ou reprise. */
export function withoutRule(upkeep, cle, le) {
  const { [cle]: mine, ...ecritures } = upkeep?.ecritures ?? {};
  const given = KNOWN.find(([key]) => key === cle)?.[1];
  return { ...upkeep, ecritures: given && !mine ? { ...ecritures, [cle]: { sorte: given.sorte, de: given.de, vers: '', le } } : ecritures };
}

/** Map clé → { vers, collection? } ; les variantes de l'écriture retenue y mènent aussi (« LES XII SINGES »). */
function lookup(upkeep) {
  const active = rulesOf(upkeep).filter((rule) => rule.active);
  const map = new Map();
  for (const { cle, sorte, vers } of active.filter(({ fournie }) => !fournie)) if (ruleKey(sorte, vers) !== cle) map.set(ruleKey(sorte, vers), { vers });
  for (const { cle, vers, collection } of [...active].reverse()) map.set(cle, { vers, collection });
  return map;
}

// --- Personnes : accents, espaces, points ---

const compact = (name) => personKey(name).replace(/ /g, '');
const tidyName = (name) => name.replace(/\s+/g, ' ').replace(/(?<=(?:^|\s)[dDlL]['’]) (?=\p{L})/gu, '').trim();
const count = (text, pattern) => (text.match(pattern) ?? []).length;
const PARTICLES = new Set(['de', 'du', 'des', 'd', 'la', 'le', 'van', 'von', 'der', 'den', 'da', 'di', 'del', 'y', 'et', 'ten', 'ter', 'dos']);
/** Ce qui fait préférer une écriture : ni tout en capitales, ni minuscule de trop, puis ses accents. */
const quality = (name) => [
  name !== name.toUpperCase() ? 1 : 0,
  -name.split(/[\s'’-]+/).filter((word) => /^\p{Ll}/u.test(word) && !PARTICLES.has(normalize(word))).length,
  count(name, /[\u00C0-\u017F]/g),
];
const compare = (a, b) => { const [one, two] = [quality(a), quality(b)]; const at = one.findIndex((value, index) => value !== two[index]); return at < 0 ? 0 : two[at] - one[at]; };

const personNames = ({ meta = {} }) => new Set([...(meta.auteurs ?? []), ...(meta.contributions ?? []).map(({ nom }) => nom)].filter((name) => typeof name === 'string'));
/** Map lettres du nom → écriture retenue. */
function personSpellings(items) {
  const all = new Map();
  for (const item of items) for (const name of personNames(item)) {
    const key = compact(name);
    if (!key || NOBODY.has(normalize(name).trim())) continue;
    const mine = all.get(key) ?? new Map();
    all.set(key, mine.set(tidyName(name), (mine.get(tidyName(name)) ?? 0) + 1));
  }
  return new Map([...all].map(([key, names]) => [key, [...names].sort(([a, one], [b, two]) => compare(a, b) || two - one || b.length - a.length || a.localeCompare(b, 'fr'))[0][0]]));
}

// --- Appliquer ---

const SCHEMES = ['isni', 'bnf', 'idref'];

/** De quoi écrire les noms d'une bibliothèque : à préparer une fois pour toutes ses fiches. */
export function speller(items, upkeep) {
  const rules = lookup(upkeep);
  const people = personSpellings(items);
  const ruled = (name) => rules.get(ruleKey('editeur', name));
  const houses = publisherSpellings(items.filter(({ type, meta }) => printed(type) && meta.editeur && !ruled(meta.editeur)));
  return { person: (name) => rules.get(ruleKey('personne', name))?.vers ?? people.get(compact(name)) ?? name, house: (name) => ruled(name) ?? { vers: neatPublisher(houses.get(name.trim()) ?? name) } };
}

const unique = (list, keyOf) => { const seen = new Set(); return list.filter((entry) => !seen.has(keyOf(entry)) && seen.add(keyOf(entry))); };
/** Un nom écrit deux fois au même rôle n'en fait qu'un, avec les numéros des deux ; sauf s'ils se contredisent : ce sont deux personnes. */
function joined(list) {
  const kept = [];
  for (const entry of list) {
    const at = kept.findIndex(({ nom, role, autorite }) => nom === entry.nom && role === entry.role && !SCHEMES.some((scheme) => autorite?.[scheme] && entry.autorite?.[scheme] && autorite[scheme] !== entry.autorite[scheme]));
    if (at < 0) kept.push(entry);
    else if (entry.autorite) kept[at] = { ...kept[at], autorite: { ...entry.autorite, ...kept[at].autorite } };
  }
  return kept;
}
/** La fiche aux noms bien écrits : { meta, champs } ; null si rien ne change. */
export function respelled(item, { person, house }) {
  const meta = { ...item.meta };
  if (Array.isArray(meta.auteurs)) meta.auteurs = unique(meta.auteurs.map(person), (name) => name);
  if (Array.isArray(meta.contributions)) meta.contributions = joined(meta.contributions.map((entry) => ({ ...entry, nom: person(entry.nom) })));
  if (typeof meta.editeur === 'string' && meta.editeur.trim() && printed(item.type)) {
    const { vers, collection } = house(meta.editeur);
    meta.editeur = vers;
    if (collection && !meta.collection?.trim()) meta.collection = collection;
  }
  const champs = ['auteurs', 'contributions', 'editeur', 'collection'].filter((field) => JSON.stringify(meta[field]) !== JSON.stringify(item.meta[field]));
  return champs.length ? { meta, champs } : null;
}

/** Un nouveau volume, écrit comme le reste de la bibliothèque et selon le carnet. */
export function spelledLikeOthers(item, items, upkeep) {
  const next = respelled(item, speller([...items, item], upkeep));
  const meta = next?.meta ?? item.meta;
  const ruled = meta.editeur && lookup(upkeep).has(ruleKey('editeur', meta.editeur));
  const editeur = meta.editeur && printed(item.type) && !ruled ? neatPublisher(knownPublisher(meta.editeur, items.filter(({ type }) => printed(type)))) : meta.editeur;
  return next || editeur !== meta.editeur ? { ...item, meta: { ...meta, ...(editeur ? { editeur } : {}) } } : item;
}

// --- « Est-ce la même personne ? » ---

/** Une lettre ajoutée, ôtée, changée, ou deux voisines échangées, dans un mot d'au moins cinq lettres. */
function oneSlip(a, b) {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (a === b || short.length < 5 || long.length - short.length > 1) return false;
  let start = 0;
  while (start < short.length && short[start] === long[start]) start += 1;
  if (long.length > short.length) return short.slice(start) === long.slice(start + 1);
  return short.slice(start + 1) === long.slice(start + 1) || (short[start] === long[start + 1] && short[start + 1] === long[start] && short.slice(start + 2) === long.slice(start + 2));
}
function closeNames(a, b) {
  const [mine, theirs] = [a.split(' '), b.split(' ')];
  if (mine.length < 2 || mine.length !== theirs.length) return false;
  const apart = mine.flatMap((word, index) => (word === theirs[index] ? [] : [[word, theirs[index]]]));
  return apart.length === 1 && oneSlip(...apart[0]);
}

const bare = ({ key }) => key.split(' ~')[0];
const pairId = (a, b) => [personKey(a), personKey(b)].sort().join('~');
/** Une question, dans un sens : « de s'écrit vers ». Les deux sens laissés tels quels, ce sont deux personnes. */
export const pairKey = (de, vers) => `nom:${personKey(de)}>${personKey(vers)}`;
const pairsOf = new WeakMap(); // tableau de volumes → paires : il est remplacé, jamais modifié (store.js)
/**
 * Noms qui pourraient être d'une même personne : une lettre d'écart, un prénom abrégé, ou le même numéro dans un catalogue. Jamais deux numéros
 * différents, ni deux noms d'un même volume sans numéro commun. → [{ de, vers, raison, volumes }] : vers, l'écriture la plus présente ; volumes, ceux qui portent l'autre.
 */
export function closePeople(items) {
  if (pairsOf.has(items)) return pairsOf.get(items);
  const people = [...namesIndex(items).values()].filter(({ kind, volumes }) => kind === 'personne' && volumes.some(({ item }) => printed(item.type)));
  const pairs = [];
  for (const { ecritures, nom, volumes } of people) {
    for (const other of unique(ecritures, compact)) {
      if (compact(other) === compact(nom)) continue;
      pairs.push({ de: other, vers: nom, raison: 'le même numéro dans les catalogues', volumes: volumes.filter(({ item }) => personNames(item).has(other)).map(({ item }) => item) });
    }
  }
  const groups = new Map();
  for (const entry of people) {
    const words = bare(entry).split(' ');
    if (words.length < 2) continue;
    for (const key of new Set([`<${words[0]}`, `>${words.at(-1)}`])) groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  const seen = new Set();
  for (const group of groups.values()) for (let i = 0; i < group.length; i += 1) for (let j = i + 1; j < group.length; j += 1) {
    const [a, b] = [group[i], group[j]];
    const id = pairId(bare(a), bare(b));
    if (seen.has(id) || compact(a.nom) === compact(b.nom) || SCHEMES.some((scheme) => a.autorite[scheme] && b.autorite[scheme] && a.autorite[scheme] !== b.autorite[scheme])) continue;
    const slip = closeNames(bare(a), bare(b));
    if (!slip && !mayBeSame(bare(a), bare(b))) continue;
    seen.add(id);
    const held = new Set(a.volumes.map(({ item }) => item.id));
    if (b.volumes.some(({ item }) => held.has(item.id))) continue;
    const known = ({ autorite }) => Number(SCHEMES.some((scheme) => autorite[scheme]));
    const [kept, other] = [a, b].sort((x, y) => y.volumes.length - x.volumes.length || known(y) - known(x) || compare(x.nom, y.nom) || x.nom.localeCompare(y.nom, 'fr'));
    pairs.push({ de: other.nom, vers: kept.nom, raison: slip ? 'une lettre d\'écart' : 'un prénom abrégé', volumes: other.volumes.map(({ item }) => item) });
  }
  pairsOf.set(items, pairs);
  return pairs;
}
/** Écrit un nom autrement sur tous les volumes qui le portent, sans attendre la Collation. → [[avant, après]] ; markManual : js/item-edit.js. */
export function applyRule(items, rule, date, markManual) {
  const person = (name) => (rule.sorte === 'personne' && personKey(name) === personKey(rule.de) ? rule.vers : name);
  const house = (name) => (rule.sorte === 'editeur' && houseKey(name) === houseKey(rule.de) ? rule : { vers: name });
  return items.flatMap((item) => {
    const next = respelled(item, { person, house });
    return next ? [[item, { ...item, meta: next.meta, sources: markManual(item.sources ?? [], next.champs, date) }]] : [];
  });
}
/** Celles qui restent à trancher : ni laissées, ni réglées par le carnet. */
export function openPairs(items, upkeep) {
  const rules = lookup(upkeep);
  const settled = (name) => { const vers = rules.get(ruleKey('personne', name))?.vers; return vers !== undefined && personKey(vers) !== personKey(name); };
  return closePeople(items).filter(({ de, vers }) => !settled(de) && !settled(vers) && (!isLeft(upkeep, pairKey(de, vers)) || !isLeft(upkeep, pairKey(vers, de))));
}
