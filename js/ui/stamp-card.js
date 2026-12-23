// Fiche de dates (S90) : les tampons du volume, et le dernier passage noté glissé dedans. Rien si aucun tampon.
// Lisible sans couleur (le mot et la date sont écrits) ; pour un lecteur d'écran, une liste de dates. Aucun total.

import { spotText } from '../progress.js';
import { slipOf, stampsOf } from '../stamps.js';
import { capitalize } from '../words.js';
import { el } from './dom.js';
import { formatDay } from './view-helpers.js';

const SHOWN = 24; // tampons visibles ; les plus anciens se replient, sans nombre

function stamp({ word, date, tilt, offset, ink }) {
  const node = el('li', { className: 'stamp' },
    el('span', { className: 'stamp-word' }, word),
    date ? el('span', { className: 'visually-hidden' }, ' le ') : el('span', { className: 'visually-hidden' }, ', sans date'),
    date ? el('span', { className: 'stamp-date' }, formatDay(date)) : '');
  node.style.setProperty('--tilt', `${tilt}deg`);
  node.style.setProperty('--offset', `${offset}px`);
  node.style.setProperty('--ink-strength', String(ink));
  return node;
}

/** La fiche de dates du volume, ou null. */
export function stampCard(item) {
  const stamps = stampsOf(item);
  if (!stamps.length) return null;
  const titleId = `dates-${item.id}`;
  const older = stamps.length > SHOWN ? stamps.slice(0, stamps.length - SHOWN) : [];
  const recent = stamps.slice(older.length);
  const slip = slipOf(item);
  const where = slip ? [spotText(slip), slip.date && formatDay(slip.date)].filter(Boolean).join(', ') : '';
  return el('section', { className: 'date-card', 'aria-labelledby': titleId },
    el('p', { className: 'record-label', id: titleId }, 'Fiche de dates'),
    older.length ? el('details', { className: 'date-older' }, el('summary', {}, 'Voir les plus anciens'),
      el('ol', { className: 'stamps' }, ...older.map(stamp))) : '',
    el('ol', { className: 'stamps' }, ...recent.map(stamp)),
    slip ? el('blockquote', { className: 'date-slip' }, el('p', {}, slip.texte), where ? el('small', {}, capitalize(where)) : '') : '');
}
