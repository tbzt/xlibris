// Ce que l'on a déjà autour d'un livre qu'on n'a pas (S195) : sa série, sa gamme, les personnes qui l'ont fait. Fonctions pures.
//
// En boutique, « Absent » ne dit pas si c'est le tome suivant ou le quatrième livre de quelqu'un que l'on suit. La notice trouvée le sait :
// on la compare à ce qui est ici, sans rien demander de plus à personne.

import { isOnShelf } from './finds.js';
import { isMagazine } from './issues.js';
import { namesIndex } from './names.js';
import { nameKey } from './ranges.js';
import { ROLES, contributionsOf } from './roles.js';
import { formatNumbers, seriesHoldings, seriesId, tomeNumber } from './series.js';
import { compareItems } from './spine.js';
import { countOf, ofName } from './words.js';

const PEOPLE = 2; // au-delà, la réponse ne se lit plus d'un coup d'œil
const TITLES = 3;

const titled = ({ meta }) => `«\u00a0${meta.titre?.trim() || 'Sans titre'}\u00a0»`;
/** « A, B et C », ou « A, B, C et 4 autres ». */
function listOf(items) {
  const shown = items.slice(0, TITLES).map(titled);
  const left = items.length - shown.length;
  if (left) return `${shown.join(', ')} et ${countOf(left, 'autre')}`;
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} et ${shown.at(-1)}` : shown[0];
}

/** La série : les tomes possédés, et la place de celui-ci. */
function seriesText(items, probe) {
  const id = seriesId(probe);
  const mine = id ? items.filter((item) => seriesId(item) === id) : [];
  const [held] = seriesHoldings(items, mine);
  if (!held?.possedes.length) return null;
  const magazine = isMagazine(probe);
  const many = held.possedes.length > 1;
  const have = `${held.serie} : vous avez ${magazine ? (many ? 'les n°' : 'le n°') : many ? 'les tomes' : 'le tome'} ${formatNumbers(held.possedes)}`;
  const tome = tomeNumber(probe.meta.tome);
  if (tome == null) return `${have}.`;
  if (held.possedes.includes(tome)) return `${have}, donc déjà un ${magazine ? 'n°' : 'tome'} ${tome}.`;
  return `${have}. Celui-ci est le ${magazine ? 'n°' : 'tome'} ${tome}.`;
}

/**
 * Phrases à dire sous « Absent » : [texte]. items : tous les volumes, toutes bibliothèques ; { type, meta } : la notice trouvée.
 * Un volume déjà compté par une phrase ne l'est pas par la suivante. Rien à dire : liste vide.
 */
export function alreadyHere(items, { type, meta }) {
  const probe = { id: '', type, meta, possession: 'wishlist' };
  const lines = [];
  const told = new Set();
  const series = seriesText(items, probe);
  if (series) {
    lines.push(series);
    const id = seriesId(probe);
    for (const item of items) if (seriesId(item) === id) told.add(item);
  }
  const range = nameKey(meta.gamme);
  if (range) {
    const members = items.filter((item) => isOnShelf(item) && !told.has(item) && nameKey(item.meta.gamme) === range).sort(compareItems);
    if (members.length) lines.push(`Gamme ${meta.gamme.trim()} : vous avez ${listOf(members)}.`);
    for (const item of members) told.add(item);
  }
  const index = namesIndex(items);
  const seen = new Set();
  const people = contributionsOf(probe).filter(({ role }) => ROLES[role]?.principal);
  let shown = 0;
  for (const { nom, autorite } of people) {
    if (shown >= PEOPLE) break;
    const entry = index.get(`personne|${index.identify('personne', nom, autorite)}`);
    if (!entry || seen.has(entry.id)) continue;
    seen.add(entry.id);
    const others = entry.volumes.filter(({ item, roles }) => isOnShelf(item) && !told.has(item) && roles.some((role) => ROLES[role]?.principal)).map(({ item }) => item).sort(compareItems);
    if (!others.length) continue;
    const name = ofName(entry.nom);
    lines.push(`${name.charAt(0).toUpperCase()}${name.slice(1)}, vous avez ${listOf(others)}.`);
    for (const item of others) told.add(item);
    shown += 1;
  }
  return lines;
}
