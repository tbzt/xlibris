// Vue liste : tableau dense, triable par colonne. Sur téléphone (S43, revue design n° 5, D29) : une ligne à deux
// niveaux par volume (titre, puis « auteur · catégorie · année »), statut à droite, tri par une liste « Trier par » ;
// l'en-tête du tableau n'est alors plus visible (css/shelf.css).

import { localDay } from '../day.js';
import { monthText } from '../orders.js';
import { LIST_COLUMNS, listColumns, sortForList } from '../arrangement.js';
import { wishSummary } from '../wish.js';
import { categoryOf, statusLabelsFor } from '../catalog.js';
import { describeItem } from '../spine.js';
import { capitalize } from '../words.js';
import { el, icon } from './dom.js';
import { pdfLink } from './view-helpers.js';

const SECONDARY = ['univers', 'annee', 'ajout']; // masquées sur petit écran

const cells = {
  auteurs: ({ meta }) => meta.auteurs?.join(', '),
  type: (item) => categoryOf(item).label, // S27 : Roman, Bande dessinée, Album, Film…
  univers: ({ univers }) => univers?.valeur,
  annee: ({ meta }) => meta.annee,
  // S43 (D33) : majuscule initiale (« Emprunté » comme « Lu »).
  statut: (item) => capitalize([statusLabelsFor(item)?.[item.lecture?.statut], item.possession === 'wishlist' && 'wishlist', item.possession === 'attendu' && ['attendu', item.commande?.livraison && monthText(item.commande.livraison)].filter(Boolean).join(', '),
    item.possession === 'emprunte' && (item.emprunt?.rendu ? 'emprunté, rendu' : 'emprunté')] // S29
    .filter(Boolean).join(' · ')),
  envie: ({ souhait }) => wishSummary(souhait),
  ajout: ({ dates }) => (dates?.ajout ? localDay(dates.ajout).split('-').reverse().join('/') : undefined), // S44
};

/** Second niveau d'une ligne sur téléphone : « auteur · catégorie · année » (masqué sur grand écran). */
const byline = (item) => [cells.auteurs(item), cells.type(item), cells.annee(item)].filter(Boolean).join(' · ');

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
  }, [titre, tome && `t. ${tome}`].filter(Boolean).join(' — '), sousTitre && el('small', {}, sousTitre)), pdfLink(item),
  el('span', { className: 'row-byline', 'aria-hidden': 'true' }, byline(item)));
}

function header(column, ctx) {
  const active = ctx.sort.column === column;
  const direction = ctx.sort.descending ? 'descending' : 'ascending';
  // S43 (D35) : flèche discrète sur les colonnes non triées, montrée au survol et au focus.
  return el('th', {
    scope: 'col',
    className: SECONDARY.includes(column) ? 'secondary' : '',
    'aria-sort': active ? direction : 'none',
  }, el('button', { type: 'button', onclick: () => ctx.onSort(column) },
    LIST_COLUMNS[column].label,
    el('span', { className: active ? 'sort-mark' : 'sort-mark idle', 'aria-hidden': 'true' }, icon(active && ctx.sort.descending ? 'down' : 'up'))));
}

/** « Trier par » (téléphone) : colonne, puis sens ; mêmes réglages que les en-têtes du tableau. */
function sortBar(columns, column, ctx) {
  const select = el('select', { id: 'list-sort' }, ...columns.map((name) => el('option', { value: name, selected: name === column }, LIST_COLUMNS[name].label)));
  select.addEventListener('change', () => {
    ctx.onSort(select.value); // nouvelle colonne : ordre croissant (ajout : le plus récent d'abord)
    document.getElementById('list-sort')?.focus(); // la barre est redessinée avec la liste
  });
  return el('div', { className: 'list-sort' },
    el('label', { htmlFor: 'list-sort' }, 'Trier par'), select,
    el('button', {
      type: 'button',
      className: 'list-sort-order',
      'aria-label': ctx.sort.descending ? 'Ordre décroissant ; passer en croissant' : 'Ordre croissant ; passer en décroissant',
      onclick: () => {
        ctx.onSort(column);
        document.querySelector('.list-sort-order')?.focus();
      },
    }, icon(ctx.sort.descending ? 'down' : 'up')));
}

export function renderList(container, items, ctx) {
  const columns = listColumns(items);
  // Colonne de tri masquée (Lecture pour une wishlist, et inversement) : on trie par titre.
  const column = columns.includes(ctx.sort.column) ? ctx.sort.column : 'titre';
  const sorted = sortForList(items, column, ctx.sort.descending);
  const rows = sorted.map((item) => el('tr', {},
    titleCell(item, ctx),
    ...columns.filter((name) => name !== 'titre').map((name) => el('td', {
      className: [SECONDARY.includes(name) && 'secondary', `col-${name}`].filter(Boolean).join(' '),
    }, String(cells[name](item) ?? '')))));
  container.replaceChildren(
    sortBar(columns, column, ctx),
    el('table', { className: 'list' },
      el('caption', { className: 'visually-hidden' }, 'Collection. Les en-têtes de colonne trient la liste.'),
      el('thead', {}, el('tr', {}, ...columns.map((name) => header(name, ctx)))),
      el('tbody', {}, ...rows)));
}
