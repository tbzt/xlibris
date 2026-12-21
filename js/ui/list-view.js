// Vue liste : tableau dense, triable par colonne.

import { LIST_COLUMNS, listColumns, sortForList } from '../arrangement.js';
import { wishSummary } from '../wish.js';
import { categoryOf, statusLabelsFor } from '../catalog.js';
import { describeItem } from '../spine.js';
import { el } from './dom.js';
import { pdfLink } from './view-helpers.js';

const SECONDARY = ['univers', 'annee']; // masquées sur petit écran

const cells = {
  auteurs: ({ meta }) => meta.auteurs?.join(', '),
  type: (item) => categoryOf(item).label, // S27 : Roman, Bande dessinée, Album, Film…
  univers: ({ univers }) => univers?.valeur,
  annee: ({ meta }) => meta.annee,
  statut: (item) => [statusLabelsFor(item)?.[item.lecture?.statut], item.possession === 'wishlist' && 'wishlist',
    item.possession === 'emprunte' && (item.emprunt?.rendu ? 'emprunté, rendu' : 'emprunté')] // S29
    .filter(Boolean).join(' · '),
  envie: ({ souhait }) => wishSummary(souhait),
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
  }, [titre, tome && `t.\u00a0${tome}`].filter(Boolean).join('\u00a0— '), sousTitre && el('small', {}, sousTitre)), pdfLink(item));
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
  const columns = listColumns(items);
  // Colonne de tri masquée (Lecture pour une wishlist, et inversement) : on trie par titre.
  const column = columns.includes(ctx.sort.column) ? ctx.sort.column : 'titre';
  const sorted = sortForList(items, column, ctx.sort.descending);
  const rows = sorted.map((item) => el('tr', {},
    titleCell(item, ctx),
    ...columns.filter((name) => name !== 'titre').map((name) => el('td', {
      className: SECONDARY.includes(name) ? 'secondary' : '',
    }, String(cells[name](item) ?? '')))));
  container.replaceChildren(el('table', { className: 'list' },
    el('caption', { className: 'visually-hidden' }, 'Collection. Les en-têtes de colonne trient la liste.'),
    el('thead', {}, el('tr', {}, ...columns.map((name) => header(name, ctx)))),
    el('tbody', {}, ...rows)));
}
