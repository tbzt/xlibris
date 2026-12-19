// Vue liste : tableau dense, triable par colonne.

import { LIST_COLUMNS, sortForList } from '../arrangement.js';
import { READING_LABELS, TYPE_LABELS } from '../schema.js';
import { describeItem } from '../spine.js';
import { el } from './dom.js';

const SECONDARY = ['univers', 'annee']; // masquées sur petit écran

const cells = {
  auteurs: ({ meta }) => meta.auteurs?.join(', '),
  type: ({ type }) => TYPE_LABELS[type],
  univers: ({ univers }) => univers?.valeur,
  annee: ({ meta }) => meta.annee,
  statut: ({ lecture, possession }) => [READING_LABELS[lecture?.statut], possession === 'wishlist' && 'wishlist']
    .filter(Boolean).join(' · '),
};

function titleCell(item, ctx) {
  const swatch = el('span', { className: 'swatch', 'aria-hidden': 'true' });
  swatch.style.backgroundColor = ctx.colorOf(item);
  const { titre, tome, sousTitre } = item.meta;
  return el('th', { scope: 'row' }, swatch, el('button', {
    type: 'button',
    className: 'row-title',
    'aria-label': describeItem(item),
    'aria-expanded': String(item.id === ctx.selectedId),
    'aria-controls': 'record',
    'data-id': item.id,
    onclick: () => ctx.onPick(item.id),
  }, [titre, tome && `t. ${tome}`].filter(Boolean).join(' — '), sousTitre && el('small', {}, sousTitre)));
}

function header(column, ctx) {
  const active = ctx.sort.column === column;
  const direction = ctx.sort.descending ? 'descending' : 'ascending';
  return el('th', {
    scope: 'col',
    className: SECONDARY.includes(column) ? 'secondary' : '',
    'aria-sort': active ? direction : 'none',
  }, el('button', { type: 'button', onclick: () => ctx.onSort(column) },
    LIST_COLUMNS[column].label,
    el('span', { 'aria-hidden': 'true' }, active ? (ctx.sort.descending ? ' ↓' : ' ↑') : '')));
}

export function renderList(container, items, ctx) {
  const sorted = sortForList(items, ctx.sort.column, ctx.sort.descending);
  const rows = sorted.map((item) => el('tr', {},
    titleCell(item, ctx),
    ...Object.entries(cells).map(([column, value]) => el('td', {
      className: SECONDARY.includes(column) ? 'secondary' : '',
    }, String(value(item) ?? '')))));
  container.replaceChildren(el('table', { className: 'list' },
    el('caption', { className: 'visually-hidden' }, 'Collection. Les en-têtes de colonne trient la liste.'),
    el('thead', {}, el('tr', {}, ...Object.keys(LIST_COLUMNS).map((column) => header(column, ctx)))),
    el('tbody', {}, ...rows)));
}
