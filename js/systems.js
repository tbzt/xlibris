// Système de jeu d'un ouvrage de jeu de rôle (S181) : celui de sa gamme dans la bibliothèque, sinon celui que l'on connaît à cette gamme. Fonctions pures.
// Toujours « déduit », donc corrigeable. Un jeu dont la règle change d'une édition à l'autre n'est pas dans la table.

import { isReviewed } from './evidence.js';
import { normalize } from './search.js';

const key = (text) => normalize(String(text ?? '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(?:l|la|le|les) /, '');

const APOCALYPSE = 'Propulsé par l\'Apocalypse (PbtA)';
/** Écritures de boutique → nom du système. */
const SPELLINGS = { 'savage world': 'Savage Worlds', '2d20 system': '2d20', apocalypse: APOCALYPSE, pbta: APOCALYPSE, 'powered by the apocalypse': APOCALYPSE };
export const systemName = (name) => SPELLINGS[key(name)] ?? name;

const KNOWN = {
  'appel de cthulhu': 'Basic Role-Playing (BaSIC)', 'cthulhu hack': 'Cthulhu Hack', 'broken compass': 'Fortune', 'hollow earth expedition': 'Ubiquity', degenesis: 'KatharSys',
  'pirate borg': 'Mörk Borg', monsterhearts: APOCALYPSE, 'thirsty sword lesbians': APOCALYPSE, deadlands: 'Savage Worlds', dune: '2d20',
  'apocalypse world': APOCALYPSE, 'star trek adventures': '2d20', 'achtung cthulhu': '2d20', alien: 'Year Zero Engine', vaesen: 'Year Zero Engine', 'tales from the loop': 'Year Zero Engine', 'mutant year zero': 'Year Zero Engine',
};
const known = (gamme) => KNOWN[key(gamme)] ?? KNOWN[key(String(gamme).replace(/\s*\([^)]*\)$/, ''))] ?? null;

const isSolid = (item) => item.meta.systeme?.trim() && (isReviewed(item, 'systeme') || !(item.sources ?? []).some(({ deduit, champs }) => deduit && champs?.includes('systeme')));
/** Le système que s'accordent à porter ces volumes, ou null. */
const shared = (items) => { const names = new Map(items.map(({ meta }) => [key(systemName(meta.systeme)), systemName(meta.systeme.trim())])); return names.size === 1 ? [...names.values()][0] : null; };

const families = new WeakMap(); // tableau de volumes → gamme → ses jeux de rôle dont le système est sûr (S198) : il est remplacé, jamais modifié
function familyOf(gamme, items) {
  if (!families.has(items)) families.set(items, Map.groupBy(items.filter((item) => item.type === 'jdr' && isSolid(item)), ({ meta }) => key(meta.gamme)));
  return families.get(items).get(key(gamme)) ?? [];
}

/** { systeme, raison } ou null, pour un ouvrage sans système. Les volumes de la même édition d'abord : d'une édition à l'autre, un jeu change de règles. */
export function deduceSystem(item, items) {
  const { gamme, edition, systeme } = item.meta;
  if (item.type !== 'jdr' || systeme?.trim() || !key(gamme)) return null;
  const family = familyOf(gamme, items).filter((other) => other.id !== item.id);
  const same = family.filter((other) => key(other.meta.edition) === key(edition));
  const found = shared(same.length ? same : family);
  if (found) return { systeme: found, raison: `comme le reste de la gamme « ${gamme.trim()} »` };
  return !family.length && known(gamme) ? { systeme: known(gamme), raison: `c'est celui de la gamme « ${gamme.trim()} »` } : null;
}
