// Disposer (S157, Cabinet) : ce qui vient se ranger autour d'un volume ouvert, chaque groupe avec sa raison. Fonctions pures.
//
// Dans l'ordre : le même album sous un autre format, sa série ou sa gamme, puis ce que relient ses auteurs et son univers
// (tiesOf, js/names.js). Un volume n'est montré qu'une fois, à son lien le plus fort. Jamais « paru la même année ».

import { companions } from './companions.js';
import { isOnShelf } from './finds.js';
import { nameHref, tiesOf } from './names.js';
import { formatsText, stackOf } from './spine.js';

/** Les plus proches du volume dans sa suite d'abord : le tome suivant, le précédent, puis en s'éloignant. */
function nearest(entries, item) {
  const at = entries.findIndex(({ id }) => id === item.id);
  return entries.map((other, index) => ({ other, far: index - at })).filter(({ far }) => far)
    .sort((a, b) => Math.abs(a.far) - Math.abs(b.far) || b.far - a.far).map(({ other }) => other);
}

/** → [{ raison, href, volumes, total }], du lien le plus proche au plus lointain ; href : la page du nom, s'il y en a une. */
export function around(items, item, { groups = 3, shown = 5, ties = tiesOf(items, item) } = {}) {
  const seen = new Set([item.id]);
  const found = [];
  const add = (raison, volumes, { href = null, total = volumes.length } = {}) => {
    const fresh = volumes.filter(({ id }) => !seen.has(id));
    if (!fresh.length || found.length >= groups) return;
    for (const { id } of fresh) seen.add(id);
    found.push({ raison, href, volumes: fresh.slice(0, shown), total: Math.max(total, fresh.length) });
  };
  const album = stackOf(item);
  if (album.startsWith('album:')) {
    const others = items.filter((other) => other.id !== item.id && isOnShelf(other) && stackOf(other) === album);
    if (others.length) add(`Aussi en ${formatsText(others).replace(/^(?!CD|DVD)./, (letter) => letter.toLocaleLowerCase('fr'))}`, others);
  }
  const suite = companions(items, item);
  if (suite) {
    const present = suite.entries.map((entry) => entry.item).filter((other) => other && (other.id === item.id || isOnShelf(other)));
    add(suite.nom, nearest(present, item));
  }
  for (const { noms, volumes, total } of ties) {
    const [first] = noms;
    add(noms.slice(0, 2).map(({ entry }) => entry.nom).join(' et '), volumes, { href: nameHref(first.entry.kind, first.entry.nom, first.entry.autorite), total });
  }
  return found;
}
