// L'Index (S131) : tous les noms de la collection et ce qui les relie. Fonctions pures.
//
// Un nom — personne, éditeur, collection d'éditeur, univers — a une page, atteinte depuis chaque fiche qui le porte. Jusqu'ici, le toucher
// lançait une recherche de texte : on retrouvait des volumes, jamais ce que quelqu'un y avait fait, ni avec qui. Rien n'est supposé : un lien
// dit seulement « ces deux noms sont sur ces volumes », et ces volumes sont montrés. Séries et gammes gardent leur propre écran.

import { categoryOf } from './catalog.js';
import { isOnShelf } from './finds.js';
import { NOBODY, splitPerson } from './order.js';
import { rangesOf } from './ranges.js';
import { ROLES, contributionsOf } from './roles.js';
import { normalize } from './search.js';
import { seriesDocId } from './series.js';
import { compareItems } from './spine.js';

export { splitPerson };
export const KINDS = { personne: 'Personnes', editeur: 'Éditeurs et labels', collection: 'Collections d\'éditeur', univers: 'Univers' };

const words = (text) => normalize(String(text ?? '')).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** « H. P. Lovecraft », « H.P. Lovecraft » → « hp lovecraft » ; « Le Guin, Ursula K. » → « ursula k le guin ». */
export function personKey(name) {
  const text = String(name ?? '');
  let key = personKeys.get(text);
  if (key === undefined) {
    key = readPerson(text);
    if (personKeys.size >= 20000) personKeys.clear();
    personKeys.set(text, key);
  }
  return key;
}
const personKeys = new Map(); // S198 : demandée pour chaque nom de chaque fiche, à chaque calcul
function readPerson(name) {
  const [last, first, more] = name.split(',');
  const parts = words(first?.trim() && more === undefined ? `${first} ${last}` : name);
  const joined = [];
  let letters = false; // une suite d'initiales n'en fait qu'une
  for (const part of parts) {
    const single = part.length === 1;
    if (single && letters) joined.push(joined.pop() + part);
    else joined.push(part);
    letters = single;
  }
  return joined.join(' ');
}
const plainKey = (name) => words(name).join(' ');
export const keyOf = (kind, name) => (kind === 'personne' ? personKey(name) : plainKey(name));
/** autorite (S132) : de qui il s'agit, quand un catalogue l'a dit ; l'adresse mène alors à la bonne personne, pas à son homonyme. */
export const nameHref = (kind, name, autorite = null) => `#/index?${new URLSearchParams({ sorte: kind, nom: keyOf(kind, name), ...(tokensOf(autorite)[0] ? { id: tokensOf(autorite)[0] } : {}) })}`;
const SCHEMES = ['isni', 'bnf', 'idref'];
const tokensOf = (autorite) => SCHEMES.filter((scheme) => autorite?.[scheme]).map((scheme) => `${scheme}:${autorite[scheme]}`);

/** Noms d'un volume : [{ kind, nom, role }]. */
function namesOn(item) {
  const { meta = {}, univers } = item;
  return [
    ...contributionsOf(item).filter(({ nom }) => !NOBODY.has(plainKey(nom))).map(({ nom, role, autorite }) => ({ kind: 'personne', nom, role, autorite })),
    ...[['editeur', meta.editeur], ['collection', meta.collection], ['univers', univers?.valeur]].filter(([, nom]) => String(nom ?? '').trim()).map(([kind, nom]) => ({ kind, nom: nom.trim(), role: null })),
  ].filter(({ kind, nom }) => keyOf(kind, nom));
}

const mostWritten = (spellings) => [...spellings].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length || a[0].localeCompare(b[0], 'fr'))[0][0];

const indexes = new WeakMap(); // tableau de volumes → index : il est remplacé, jamais modifié (store.js)
/** Map « sorte|clé » → { id, kind, key, nom, ecritures, volumes: [{ item, roles }], roles }. */
export function namesIndex(items) {
  if (indexes.has(items)) return indexes.get(items);
  const index = new Map();
  const people = identities(items);
  index.identify = (kind, name, autorite) => (kind === 'personne' ? people(personKey(name), tokensOf(autorite)) : keyOf(kind, name));
  for (const item of items) {
    for (const { kind, nom, role, autorite } of namesOn(item)) {
      const key = index.identify(kind, nom, autorite);
      const id = `${kind}|${key}`;
      if (!index.has(id)) index.set(id, { id, kind, key, autorite: {}, spellings: new Map(), volumes: [], roles: new Map() });
      const entry = index.get(id);
      if (autorite) entry.autorite = { ...autorite, ...entry.autorite };
      entry.spellings.set(nom, (entry.spellings.get(nom) ?? 0) + 1);
      let volume = entry.volumes.at(-1);
      if (volume?.item !== item) entry.volumes.push(volume = { item, roles: [] });
      if (role && !volume.roles.includes(role)) {
        volume.roles.push(role);
        entry.roles.set(role, (entry.roles.get(role) ?? 0) + 1);
      }
    }
  }
  for (const entry of index.values()) {
    entry.nom = mostWritten(entry.spellings);
    entry.ecritures = [...entry.spellings.keys()];
    entry.roles = [...entry.roles].sort((a, b) => b[1] - a[1] || order(a[0]) - order(b[0])).map(([role]) => role);
  }
  indexes.set(items, index);
  return index;
}
const order = (role) => Object.keys(ROLES).indexOf(role);

/**
 * Qui est qui (S132). Deux écritures qui portent le même numéro d'autorité sont une même personne ; un même nom sous deux numéros du même
 * catalogue en fait deux. Un nom sans numéro rejoint la seule personne de ce nom, ou reste à part s'il y a des homonymes : on ne tranche pas.
 * → (clé du nom, numéros) → clé de la personne.
 */
function identities(items) {
  const parent = new Map(); // numéro → numéro : ceux d'une même contribution désignent la même personne
  const root = (token) => { let top = token; while (parent.get(top) !== top) top = parent.get(top); return top; };
  const spelled = new Map(); // clé du nom → Set de numéros
  const uses = new Map(); // numéro → Map clé du nom → combien
  for (const item of items) for (const { kind, nom, autorite } of namesOn(item)) {
    const tokens = kind === 'personne' ? tokensOf(autorite) : [];
    if (!tokens.length) continue;
    const key = personKey(nom);
    for (const token of tokens) if (!parent.has(token)) parent.set(token, token);
    for (const token of tokens.slice(1)) parent.set(root(token), root(tokens[0]));
    if (!spelled.has(key)) spelled.set(key, new Set());
    spelled.get(key).add(tokens[0]);
    if (!uses.has(tokens[0])) uses.set(tokens[0], new Map());
    uses.get(tokens[0]).set(key, (uses.get(tokens[0]).get(key) ?? 0) + 1);
  }
  // Un numéro BnF et un numéro IdRef sous le même nom ne se contredisent pas : ils sont de deux catalogues.
  for (const tokens of spelled.values()) {
    const tops = [...new Set([...tokens].map(root))];
    const schemesOf = (top) => new Set([...parent.keys()].filter((token) => root(token) === top).map((token) => token.split(':')[0]));
    if (tops.length === 2 && ![...schemesOf(tops[0])].some((scheme) => schemesOf(tops[1]).has(scheme))) parent.set(tops[1], tops[0]);
  }
  const names = new Map(); // personne → la clé de nom qui la dit le plus souvent
  for (const [token, counts] of uses) {
    const all = names.get(root(token)) ?? new Map();
    for (const [key, count] of counts) all.set(key, (all.get(key) ?? 0) + count);
    names.set(root(token), all);
  }
  const mainName = new Map([...names].map(([top, counts]) => [top, [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]]));
  const holders = new Map(); // clé de nom → personnes dont c'est le nom principal
  for (const [top, key] of mainName) holders.set(key, [...(holders.get(key) ?? []), top].sort());
  const personOf = (top) => { const key = mainName.get(top); return holders.get(key).length > 1 ? `${key} ~${top}` : key; };
  return (key, tokens) => {
    const known = tokens.find((token) => parent.has(token));
    if (known) return personOf(root(known));
    const tops = [...new Set([...(spelled.get(key) ?? [])].map(root))];
    return tops.length === 1 ? personOf(tops[0]) : key;
  };
}

/** « auteur, traducteur » */
export const rolesText = (roles) => roles.map((role) => ROLES[role]?.mot ?? role).join(', ');

/**
 * L'index d'un livre : [{ lettre, noms: [{ …, prenom, famille }] }]. kind : une sorte ; min : volumes au moins ; query : début ou morceau.
 */
export function alphabet(items, { kind = 'personne', min = 1, query = '' } = {}) {
  const wanted = words(query);
  const letters = new Map();
  const entries = [...namesIndex(items).values()].filter((entry) => entry.kind === kind && entry.volumes.length >= min && wanted.every((word) => entry.ecritures.some((nom) => normalize(nom).includes(word))))
    .map((entry) => ({ ...entry, ...(kind === 'personne' ? splitPerson(entry.nom, entry.roles.includes('artiste')) : { prenom: '', famille: entry.nom }) }))
    .sort((a, b) => plainKey(a.famille).localeCompare(plainKey(b.famille), 'fr') || a.prenom.localeCompare(b.prenom, 'fr'));
  for (const entry of entries) {
    const first = plainKey(entry.famille).replace(/^(?:le|la|les|l) (?=\S)/, kind === 'personne' ? '$&' : '')[0] ?? '';
    const lettre = /[a-z]/.test(first) ? first.toUpperCase() : '#';
    if (!letters.has(lettre)) letters.set(lettre, []);
    letters.get(lettre).push(entry);
  }
  return [...letters].sort(([a], [b]) => (a === '#') - (b === '#') || a.localeCompare(b)).map(([lettre, noms]) => ({ lettre, noms }));
}

/** Une lettre, ou une suite que personKey a réunie (« hp », « jrr ») : courte et sans voyelle. */
const isInitials = (part) => part.length === 1 || (part.length <= 4 && !/[aeiouy]/.test(part));
/** Même nom de famille, et des prénoms dont l'un abrège l'autre : « H. P. Lovecraft » et « Howard Phillips Lovecraft ». Une piste, pas une preuve. */
export function mayBeSame(a, b) {
  const [mine, theirs] = [a, b].map((key) => key.split(' '));
  if (a === b || mine.length < 2 || theirs.length < 2 || mine.at(-1) !== theirs.at(-1)) return false;
  const [short, long] = [mine.slice(0, -1), theirs.slice(0, -1)].sort((x, y) => x.join('').length - y.join('').length);
  if (short.length < long.length && short.every((part, index) => part.length > 1 && part === long[index])) return true; // « Philip Dick », « Philip K. Dick »
  const letters = (parts) => (parts.every(isInitials) ? parts.join('') : null);
  return letters(long) === null && letters(short) !== null && long.map((part) => (isInitials(part) ? part : part[0])).join('').startsWith(letters(short));
}

/**
 * La page d'un nom, ou null. → { nom, ecritures, volumes, roles: [{ role, volumes }] (chronologiques), salles: catégories présentes,
 * avec: [{ entry, communs, roles }] (personnes), chez, mondes, ensembles: [{ sorte: 'serie' | 'gamme', nom, id, volumes }], annees: [première, dernière],
 * aLire: [item], jumeaux: [entry], homonymes: [entry] (même nom, autre numéro d'autorité ou aucun) }
 */
export function namePage(items, kind, key, token = null) {
  const index = namesIndex(items);
  const [scheme, number] = token?.split(':') ?? [];
  const entry = index.get(`${kind}|${index.identify(kind, key, number ? { [scheme]: number } : null)}`) ?? index.get(`${kind}|${key}`);
  if (!entry) return null;
  const byYear = (a, b) => (a.item.meta.annee ?? 9999) - (b.item.meta.annee ?? 9999) || compareItems(a.item, b.item);
  const volumes = [...entry.volumes].sort(byYear);
  const roles = kind === 'personne'
    ? entry.roles.map((role) => ({ role, volumes: volumes.filter((volume) => volume.roles.includes(role)) }))
    : [{ role: null, volumes }];

  const met = new Map();
  for (const { item } of volumes) {
    for (const { kind: other, nom, role, autorite } of namesOn(item)) {
      const id = `${other}|${index.identify(other, nom, autorite)}`;
      if (id === entry.id) continue;
      if (!met.has(id)) met.set(id, { entry: index.get(id), items: new Set(), roles: new Set() });
      met.get(id).items.add(item);
      if (role) met.get(id).roles.add(role);
    }
  }
  const near = [...met.values()].map(({ entry: other, items: shared, roles: theirs }) => ({ entry: other, communs: shared.size, roles: [...theirs] }))
    .sort((a, b) => b.communs - a.communs || a.entry.volumes.length - b.entry.volumes.length || a.entry.nom.localeCompare(b.entry.nom, 'fr'));
  const of = (wanted) => near.filter(({ entry: other }) => other.kind === wanted);

  const mine = volumes.map(({ item }) => item);
  const series = new Map();
  for (const item of mine) {
    const id = seriesDocId(item);
    if (id) series.set(id, { sorte: 'serie', nom: item.meta.serie.trim(), id, volumes: (series.get(id)?.volumes ?? 0) + 1 });
  }
  const gammes = rangesOf(mine).map(({ nom, volumes: members }) => ({ sorte: 'gamme', nom, id: nom, volumes: members.length }));
  const years = mine.map(({ meta }) => Number(meta.annee)).filter((year) => year > 0);
  const salles = new Map();
  for (const item of mine) {
    const { plural, rank } = categoryOf(item);
    salles.set(plural, { nom: plural, rank, type: item.type, nombre: (salles.get(plural)?.nombre ?? 0) + 1 });
  }
  return {
    ...entry, volumes, roles, avec: of('personne'), chez: of('editeur'), mondes: of('univers'),
    ensembles: [...series.values(), ...gammes].sort((a, b) => b.volumes - a.volumes || a.nom.localeCompare(b.nom, 'fr')),
    salles: [...salles.values()].sort((a, b) => a.rank - b.rank),
    annees: years.length ? [Math.min(...years), Math.max(...years)] : null,
    aLire: mine.filter((item) => isOnShelf(item) && item.lecture?.statut === 'pile'),
    jumeaux: kind === 'personne' ? [...index.values()].filter((other) => other.kind === kind && !distinct(entry, other) && mayBeSame(nameOnly(entry), nameOnly(other))) : [],
    homonymes: kind === 'personne' ? [...index.values()].filter((other) => other.kind === kind && other !== entry && nameOnly(other) === nameOnly(entry)) : [],
  };
}

/**
 * Ce qui relie un volume au reste (S134) : ceux qui l'ont fait, puis son univers, chacun avec les autres volumes d'ici qui le portent.
 * Sa série et sa gamme ont déjà leur bande : leurs volumes n'y reviennent pas. Deux noms qui amènent les mêmes volumes (un
 * scénariste et son dessinateur) partagent une ligne ; un nom qui n'amène rien de plus que ceux d'avant n'en a pas. Rien pour un nom qui n'est que là.
 * → [{ noms: [{ entry, role }], volumes: [volume], total }] ; total : les volumes d'ici à ce nom, sans celui-ci, même ceux qui ne sont pas montrés.
 */
export function tiesOf(items, item, { names = 4, shown = 6 } = {}) {
  const index = namesIndex(items);
  const [series, range] = [seriesDocId(item), item.meta.gamme?.trim()];
  const seen = new Set();
  const told = new Set();
  const ties = new Map();
  for (const { kind, nom, role, autorite } of namesOn(item)) {
    if (kind !== 'personne' && kind !== 'univers') continue;
    const entry = index.get(`${kind}|${index.identify(kind, nom, autorite)}`);
    if (!entry || told.has(entry.id)) continue;
    told.add(entry.id);
    const others = entry.volumes.map(({ item: other }) => other)
      .filter((other) => other.id !== item.id && isOnShelf(other) && !(series && seriesDocId(other) === series) && !(range && other.meta.gamme?.trim() === range)).sort(compareItems);
    if (!others.length) continue;
    const same = others.map(({ id }) => id).join('|');
    if (ties.has(same)) ties.get(same).noms.push({ entry, role });
    if (others.every(({ id }) => seen.has(id))) continue;
    ties.set(same, { noms: [{ entry, role }], volumes: others.slice(0, shown), total: others.length });
    for (const other of others) seen.add(other.id);
  }
  return [...ties.values()].slice(0, names);
}

const nameOnly = ({ key }) => key.split(' ~')[0];
/** Deux numéros différents dans le même catalogue : deux personnes, l'une ne se propose pas à la place de l'autre. */
const distinct = (a, b) => SCHEMES.some((scheme) => a.autorite[scheme] && b.autorite[scheme] && a.autorite[scheme] !== b.autorite[scheme]);

/** Noms de la collection que ces mots désignent : tous les mots s'y trouvent, l'un au moins en tête d'un mot du nom. Les plus présents d'abord. */
export function namesMatching(items, query, limit = 3) {
  const wanted = words(query);
  if (!wanted.length || wanted.join('').length < 3) return [];
  return [...namesIndex(items).values()].filter(({ ecritures }) => ecritures.some((nom) => { const theirs = words(nom); return wanted.every((word) => theirs.some((one) => one.startsWith(word))); }))
    .sort((a, b) => b.volumes.length - a.volumes.length || a.nom.localeCompare(b.nom, 'fr')).slice(0, limit);
}

/**
 * Réunit deux écritures d'une même personne : dans chaque volume, celles de from deviennent nom, avec leur rôle. Champs touchés notés « manuel ».
 * → [[avant, après]] ; markManual est passé pour ne pas dépendre de item-edit.js.
 */
export function gatherNames(from, nom, date, markManual) {
  const old = new Set(from.ecritures);
  const swap = (name) => (old.has(name.replace(/\s+/g, ' ').trim()) ? nom : name);
  return from.volumes.map(({ item }) => {
    const auteurs = item.meta.auteurs && [...new Set(item.meta.auteurs.map(swap))];
    const contributions = item.meta.contributions?.map((entry) => ({ ...entry, nom: swap(entry.nom) }));
    const fields = ['auteurs', 'contributions'].filter((field) => item.meta[field] && JSON.stringify(item.meta[field]) !== JSON.stringify({ auteurs, contributions }[field]));
    return [item, { ...item, meta: { ...item.meta, ...(auteurs ? { auteurs } : {}), ...(contributions ? { contributions } : {}) }, sources: markManual(item.sources ?? [], fields, date) }];
  });
}
