// Modifications simultanées (S129). Fonctions pures.
//
// Jusqu'ici, chaque geste réécrivait le document entier : un téléphone resté hors ligne effaçait à son retour, sans rien dire, ce qu'un
// ordinateur avait enregistré entre-temps (un prêt, une partie notée). Désormais :
//   1. on n'écrit que les champs qu'un geste a changés, par rapport à la fiche dont il est parti ;
//   2. chaque geste laisse une révision dans le document : { id, parents, le, par, champs: { 'meta.titre': { avant, apres } } }.
//      Les révisions s'ajoutent (arrayUnion), même hors ligne ; celles de deux appareils se retrouvent donc côte à côte ;
//   3. deux révisions dont aucune ne descend de l'autre sont simultanées. Champs différents : rien à faire. Même liste (prêts, étiquettes,
//      provenance…) : les deux ajouts sont gardés. Même champ, deux valeurs : la plus récente s'affiche et l'autre attend dans « conflits ».
// L'ordre ne dépend pas de l'heure des appareils, seulement de ce que chacun avait vu. Deux appareils qui réunissent les mêmes révisions
// écrivent exactement la même chose : le faire deux fois ne change rien.

/** Combien de révisions un document garde. Au-delà, les plus anciennes partent ; une copie plus en retard sera dite simultanée, à raison. */
export const KEPT_REVISIONS = 8;

// Sections comparées champ par champ ; tout le reste l'est en bloc. textes (S172) : un champ par texte, sous son identifiant.
const SECTIONS = new Set(['meta', 'ids', 'manuel', 'pdf', 'verifie', 'recherches', 'suivi', 'avis', 'ecoute', 'lecture', 'textes']);
/** Champs qui n'ont de sens qu'ensemble : si l'un change, tous sont écrits, et tous viennent du même geste. */
const GROUPS = {
  type: ['type', 'supports'],
  possession: ['possession', 'emprunt', 'commande', 'souhait'],
  lecture: ['lecture.statut', 'lecture.debut', 'lecture.fin'],
  suivi: ['suivi.page', 'suivi.pourcent', 'suivi.le'],
};
/** Posés par l'application, retrouvables : écrits, mais ni suivis ni départagés. */
const MACHINE = new Set(['dates', 'dos', 'trouve', 'controle', 'soupcon', 'preuves', 'coteHistorique', 'maj', 'volume', 'recherches', 'bibliotheque', 'item', 'conflits']);
/** Listes où deux ajouts simultanés sont tous deux vrais ; keyOf : ce qui reconnaît une même entrée modifiée. */
const LISTS = {
  sources: ({ nom }) => nom, prets: ({ a, depuis }) => `${a}|${depuis}`, emprunts: null, etiquettes: null, etats: null, parties: null,
  'meta.styles': null, 'meta.mecanismes': null, 'lecture.passees': null, 'suivi.notes': null, 'ecoute.passees': null,
};

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isEmpty = (value) => value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length);
const canonical = (value) => (Array.isArray(value) ? value.map(canonical)
  : isObject(value) ? Object.fromEntries(Object.keys(value).filter((key) => value[key] !== undefined).sort().map((key) => [key, canonical(value[key])])) : value);
const textOf = (value) => JSON.stringify(canonical(value)) ?? '';
/** Même valeur ; absent, null, texte vide et liste vide se valent. */
export const sameValue = (a, b) => a === b || (isEmpty(a) && isEmpty(b)) || textOf(a) === textOf(b);

const groupOf = (path) => Object.keys(GROUPS).find((name) => GROUPS[name].includes(path)) ?? null;
const isMachine = (path) => MACHINE.has(path.split('.')[0]);
export const valueAt = (data, path) => path.split('.').reduce((value, key) => value?.[key], data);
/** Un nom de champ qui se laisse écrire dans un chemin Firestore. */
const isPlain = (key) => /^[\w-]+$/.test(key);

/** Champs qui diffèrent entre deux états d'un document : { chemin: { avant?, apres? } }. Une valeur absente n'est pas écrite. */
export function changesBetween(before = {}, after = {}) {
  const changes = {};
  const note = (path, avant, apres) => { changes[path] = { ...(avant === undefined ? {} : { avant }), ...(apres === undefined ? {} : { apres }) }; };
  const compare = (path, avant, apres) => { if (!sameValue(avant, apres)) note(path, avant, apres); };
  for (const field of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const [mine, next] = [before[field], after[field]];
    const parts = [...new Set([...Object.keys(isObject(mine) ? mine : {}), ...Object.keys(isObject(next) ? next : {})])];
    if (SECTIONS.has(field) && [mine, next].every((value) => value == null || isObject(value)) && parts.every(isPlain)) {
      for (const part of parts) compare(`${field}.${part}`, mine?.[part], next?.[part]);
    } else compare(field, mine, next);
  }
  for (const paths of Object.values(GROUPS)) {
    if (!paths.some((path) => changes[path])) continue;
    for (const path of paths) if (!changes[path] && (valueAt(before, path) !== undefined || valueAt(after, path) !== undefined)) note(path, valueAt(before, path), valueAt(after, path));
  }
  return changes;
}

/** Un geste de quelqu'un, et pas seulement une date ou une teinte posée par l'application. */
export const isGesture = (changes) => Object.keys(changes).some((path) => !isMachine(path));

/** Le même document, ces changements faits (affichage immédiat). */
export function withChanges(data, changes) {
  const next = { ...data };
  for (const [path, { apres }] of Object.entries(changes)) {
    const [field, part] = path.split('.');
    if (part) {
      next[field] = { ...next[field] };
      if (apres === undefined) delete next[field][part];
      else next[field][part] = apres;
    } else if (apres === undefined) delete next[field];
    else next[field] = apres;
  }
  return withoutHollow(next);
}
/** Une section vidée champ par champ reste dans Firestore, vide : elle vaut une section absente. */
export function withoutHollow(data) {
  const hollow = Object.keys(data).filter((field) => SECTIONS.has(field) && field !== 'meta' && isObject(data[field]) && !Object.keys(data[field]).length);
  return hollow.length ? Object.fromEntries(Object.entries(data).filter(([field]) => !hollow.includes(field))) : data;
}

/** Révisions que rien ne prolonge encore : une seule quand chacun avait tout vu. */
export function headsOf(revisions = []) {
  const followed = new Set(revisions.flatMap(({ parents }) => parents ?? []));
  return revisions.filter(({ id }) => !followed.has(id)).map(({ id }) => id).sort();
}

/** La révision d'un geste. */
export const newRevision = (changes, revisions, { id, le, par }) => ({
  id, parents: headsOf(revisions), le, par, champs: Object.fromEntries(Object.entries(changes).filter(([path]) => !isMachine(path))),
});

/** Celles qui peuvent partir quand on en ajoute une : jamais tant que des branches restent à réunir. */
export const staleRevisions = (revisions) => (headsOf(revisions).length > 1 ? [] : revisions.slice(0, Math.max(0, revisions.length + 1 - KEPT_REVISIONS)));

/** Deux listes parties de la même : ce que l'une ou l'autre a ajouté est gardé, ce que l'une a retiré l'est aussi. */
export function mergeLists(path, base = [], mine = [], theirs = []) {
  const [from, a, b] = [base, mine, theirs].map((list) => (Array.isArray(list) ? list : []));
  const keyOf = LISTS[path];
  const key = keyOf ? (entry) => String(keyOf(entry)) : textOf;
  const find = (list, wanted) => list.find((entry) => key(entry) === wanted);
  const merged = [];
  for (const entry of a) {
    const wanted = key(entry);
    const [old, other] = [find(from, wanted), find(b, wanted)];
    if (old !== undefined && other === undefined) continue; // retirée de l'autre côté
    if (other === undefined || sameValue(entry, other) || sameValue(other, old)) merged.push(entry);
    else if (old !== undefined && sameValue(entry, old)) merged.push(other);
    else merged.push(mergeEntries(old, entry, other));
  }
  for (const entry of b) if (find(a, key(entry)) === undefined && find(from, key(entry)) === undefined) merged.push(entry);
  return merged;
}
/** La même entrée modifiée des deux côtés : champ par champ ; une liste (champs d'une source) réunie, sinon ce qui a changé. */
function mergeEntries(old = {}, mine, theirs) {
  if (![old, mine, theirs].every(isObject)) return theirs;
  return Object.fromEntries([...new Set([...Object.keys(mine), ...Object.keys(theirs)])].map((field) => {
    if (Array.isArray(mine[field]) || Array.isArray(theirs[field])) return [field, mergeLists('', old[field], mine[field], theirs[field])];
    return [field, sameValue(theirs[field], old[field]) ? mine[field] : theirs[field]];
  }).filter(([, value]) => value !== undefined));
}

const hash = (text) => {
  let [a, b] = [5381, 52711];
  for (const char of text) {
    a = (Math.imul(a, 33) ^ char.codePointAt(0)) >>> 0;
    b = (Math.imul(b, 31) + char.codePointAt(0)) >>> 0;
  }
  return `${a.toString(36)}${b.toString(36)}`;
};
const latestFirst = (a, b) => b.le.localeCompare(a.le) || (a.tete < b.tete ? -1 : 1);

/**
 * Réunit les branches d'un document, ou null s'il n'y en a qu'une. data : le document tel qu'il est (sans ses révisions).
 * personnel : lecture de quelqu'un ; le geste le plus récent suffit, et deux avis écrits en même temps sont mis bout à bout.
 * → { changes: { chemin: { avant?, apres? } }, revision }, à écrire tel quel.
 */
export function reconcile(data, revisions = [], { personnel = false } = {}) {
  const heads = headsOf(revisions);
  if (heads.length < 2) return null;
  const byId = new Map(revisions.map((revision) => [revision.id, revision]));
  const lineOf = (head) => {
    const line = new Set();
    const left = [head];
    while (left.length) {
      const id = left.pop();
      if (line.has(id) || !byId.has(id)) continue;
      line.add(id);
      left.push(...(byId.get(id).parents ?? []));
    }
    return line;
  };
  const lines = heads.map(lineOf);
  const common = new Set([...lines[0]].filter((id) => lines.every((line) => line.has(id))));
  // Ce qu'une branche a fait de chaque champ, de la première à la dernière de ses révisions.
  const branches = heads.map((tete, index) => {
    const own = [...lines[index]].filter((id) => !common.has(id));
    const depth = (id) => own.filter((other) => lineOf(id).has(other)).length;
    const champs = {};
    for (const id of own.sort((a, b) => depth(a) - depth(b))) {
      for (const [path, change] of Object.entries(byId.get(id).champs ?? {})) champs[path] = { avant: Object.hasOwn(champs, path) ? champs[path].avant : change.avant, apres: change.apres };
    }
    const { le, par } = byId.get(tete);
    return { tete, le, par, champs };
  });

  const units = new Map(); // champ seul, ou groupe → branches qui l'ont changé
  for (const branch of branches) {
    const changed = Object.keys(branch.champs).filter((path) => !sameValue(branch.champs[path].avant, branch.champs[path].apres));
    for (const unit of new Set(changed.map((path) => groupOf(path) ?? path))) units.set(unit, [...(units.get(unit) ?? []), branch]);
  }
  const settled = {};
  const conflits = {};
  for (const [unit, touched] of units) {
    const paths = GROUPS[unit] ?? [unit];
    const valuesOf = ({ champs }) => Object.fromEntries(paths.filter((path) => champs[path]?.apres !== undefined).map((path) => [path, champs[path].apres]));
    if (touched.length < 2) {
      // Seule de son avis ; mais l'autre branche a pu récrire le groupe entier par-dessus, sans y avoir touché.
      for (const [path, { apres }] of Object.entries(touched[0].champs)) if (paths.includes(path) && GROUPS[unit]) settled[path] = apres;
      continue;
    }
    if (Object.hasOwn(LISTS, unit)) {
      const base = touched[0].champs[unit].avant;
      settled[unit] = touched.slice(1).reduce((merged, { champs }) => mergeLists(unit, base, merged, champs[unit].apres), touched[0].champs[unit].apres);
      continue;
    }
    const versions = [...touched].sort(latestFirst).filter((branch, index, all) => all.findIndex((other) => sameValue(valuesOf(other), valuesOf(branch))) === index);
    const [latest, ...others] = versions;
    for (const path of paths) if (touched.some(({ champs }) => champs[path])) settled[path] = latest.champs[path]?.apres;
    if (!others.length) continue;
    if (!personnel) conflits[unit] = versions.map((branch) => ({ valeurs: valuesOf(branch), le: branch.le, par: branch.par }));
    else if (unit === 'avis.texte') settled[unit] = versions.map((branch) => branch.champs[unit].apres).filter(Boolean).join('\n\n');
  }

  const changes = {};
  const note = (path, apres) => {
    const avant = valueAt(data, path);
    if (!sameValue(avant, apres)) changes[path] = { ...(avant === undefined ? {} : { avant }), ...(apres === undefined ? {} : { apres }) };
  };
  for (const [path, apres] of Object.entries(settled)) note(path, apres);
  if (Object.keys(conflits).length) note('conflits', { ...data.conflits, ...conflits });
  return {
    changes,
    revision: {
      id: `r-${hash(heads.join(' '))}`, parents: heads, le: branches.map(({ le }) => le).sort().at(-1), par: 'reunion',
      champs: Object.fromEntries(Object.entries(settled).map(([path, apres]) => [path, apres === undefined ? {} : { apres }])),
    },
  };
}

// --- Deux versions d'un même champ : ce qui se montre, et le choix ---

/** Champs restés avec deux versions : [{ unit, versions: [{ valeurs, le, par }] }], la valeur affichée d'abord. */
export const conflictsOf = (item) => Object.entries(item?.conflits ?? {}).filter(([, versions]) => Array.isArray(versions) && versions.length > 1).map(([unit, versions]) => ({ unit, versions }));

/** Un champ en conflit que l'on vient d'écrire soi-même (« Modifier », un prêt…) a sa réponse : ses deux versions s'effacent. */
export function withoutAnswered(before, after) {
  if (!after.conflits) return after;
  const same = (path) => sameValue(valueAt(before, path), valueAt(after, path));
  const left = Object.entries(after.conflits).filter(([unit]) => (GROUPS[unit] ?? [unit]).every(same));
  if (left.length === Object.keys(after.conflits).length) return after;
  const { conflits, ...rest } = after;
  return left.length ? { ...rest, conflits: Object.fromEntries(left) } : rest;
}

/** Garde une version : ses valeurs prennent leur place, et le conflit est levé. */
export function settleConflict(item, unit, rank) {
  const { valeurs } = item.conflits[unit][rank];
  const changes = Object.fromEntries((GROUPS[unit] ?? [unit]).map((path) => [path, valeurs[path] === undefined ? {} : { apres: valeurs[path] }]));
  const { [unit]: gone, ...conflits } = item.conflits;
  const next = withChanges(item, changes);
  if (Object.keys(conflits).length) next.conflits = conflits;
  else delete next.conflits;
  return next;
}
