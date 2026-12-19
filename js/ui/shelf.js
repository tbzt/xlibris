// Vue étagère : recherche, filtres, dos rangés par type.

import { leatherFromCover } from '../cover-color.js';
import { POSSESSION_LABELS, READING_LABELS, SUPPORT_LABELS, TYPE_LABELS } from '../schema.js';
import { filterItems } from '../search.js';
import { compareItems, createColorLookup, spineSize, spineTitle } from '../spine.js';
import { getItems, putItems, subscribe } from '../store.js';
import { el } from './dom.js';
import { renderRecord } from './record.js';

const SHELVES = [
  { name: 'Jeux de rôle', types: ['jdr'] },
  { name: 'BD', types: ['bd'] },
  { name: 'Comics', types: ['comics'] },
  { name: 'Livres', types: ['livre'] },
  { name: 'Musique', types: ['cd', 'vinyle'] },
];

const FILTERS = [
  { name: 'type', label: 'Type', options: TYPE_LABELS, initial: '' },
  { name: 'possession', label: 'Possession', options: POSSESSION_LABELS, initial: 'possede' },
  { name: 'support', label: 'Support', options: SUPPORT_LABELS, initial: '' },
  { name: 'statut', label: 'Lecture', options: READING_LABELS, initial: '' },
];

const attemptedCovers = new Set(); // évite de redemander une couverture illisible

const plural = (count, word) => `${count.toLocaleString('fr')} ${word}${count > 1 ? 's' : ''}`;

/** Calcule et enregistre les teintes manquantes ; l'étagère se redessine à la synchronisation. */
async function computeMissingColors() {
  const pending = getItems().filter(({ meta, dos }) => (
    meta.couvertureUrl && !dos?.couleur && !attemptedCovers.has(meta.couvertureUrl)));
  const colors = new Map();
  for (const { id, meta } of pending) {
    attemptedCovers.add(meta.couvertureUrl);
    const color = await leatherFromCover(meta.couvertureUrl);
    if (color) colors.set(id, color);
  }
  if (!colors.size) return;
  // Relecture : la collection a pu changer pendant le chargement des images.
  putItems(getItems()
    .filter(({ id }) => colors.has(id))
    .map((item) => ({ ...item, dos: { ...item.dos, couleur: colors.get(item.id) } })));
}

function spine(item, color, onPick) {
  const { width, height } = spineSize(item);
  const status = item.lecture?.statut;
  const label = [
    item.meta.titre,
    item.meta.sousTitre,
    item.meta.tome && `tome ${item.meta.tome}`,
    READING_LABELS[status]?.toLowerCase(),
    item.possession === 'wishlist' && 'en wishlist',
  ].filter(Boolean).join(', ');

  const button = el('button', {
    type: 'button',
    className: 'spine',
    'aria-label': label,
    'aria-expanded': 'false',
    'aria-controls': 'record',
    'data-id': item.id,
    'data-status': status ?? '',
    'data-possession': item.possession,
    onclick: () => onPick(item.id),
  },
  el('span', { className: 'spine-title' }, spineTitle(item)),
  el('span', { className: 'spine-volume' }, item.meta.tome));
  button.style.width = `${width}px`;
  button.style.height = `${height}px`;
  button.style.backgroundColor = color;
  return el('li', {}, button);
}

const filterField = ({ name, label, options, initial }) => el('label', {}, label,
  el('select', { name },
    el('option', { value: '' }, 'Tous'),
    ...Object.entries(options).map(([value, text]) => (
      el('option', { value, defaultSelected: value === initial }, text)))));

function emptyCollection() {
  return el('p', {}, 'Aucun volume pour le moment. Importez une sauvegarde ou chargez le jeu fictif depuis les ',
    el('a', { href: '#/reglages' }, 'réglages'), '.');
}

/** Retourne la fonction qui détache la vue du store. */
export function renderShelf(root) {
  const form = el('form', { className: 'search', role: 'search' },
    el('div', { className: 'search-line' },
      el('input', { type: 'search', name: 'query', placeholder: 'Titre, auteur, gamme', 'aria-label': 'Rechercher' }),
      el('output', { name: 'count' })),
    el('details', {}, el('summary', {}, 'Filtres'),
      el('div', { className: 'filters' }, ...FILTERS.map(filterField),
        el('button', { type: 'reset' }, 'Réinitialiser'))));
  const shelves = el('div');
  const record = el('section', { id: 'record', className: 'record', hidden: true, 'aria-label': 'Fiche', 'aria-live': 'polite' });
  root.replaceChildren(el('h1', { className: 'visually-hidden' }, 'Collection'), form, shelves, record);

  let selectedId = null;
  let colorOf;

  const spineFor = (id) => shelves.querySelector(`.spine[data-id="${CSS.escape(id)}"]`);

  function select(id) {
    if (selectedId) spineFor(selectedId)?.setAttribute('aria-expanded', 'false');
    const item = id && getItems().find((candidate) => candidate.id === id);
    selectedId = item ? id : null;
    if (!item) {
      record.hidden = true;
      record.replaceChildren();
      return;
    }
    spineFor(id).setAttribute('aria-expanded', 'true');
    renderRecord(record, item, { color: colorOf(item), onClose: close });
  }

  function close() {
    const previous = selectedId && spineFor(selectedId);
    select(null);
    previous?.focus();
  }

  let shownItems = null;

  function update() {
    const all = getItems();
    shownItems = all;
    form.hidden = !all.length;
    if (!all.length) {
      select(null);
      shelves.replaceChildren(emptyCollection());
      return;
    }
    const { query, type, possession, support, statut } = Object.fromEntries(new FormData(form));
    const found = filterItems(all, { query, type, possession, support, statut });
    colorOf = createColorLookup(all);
    form.elements.count.value = plural(found.length, 'volume');

    const onPick = (id) => (id === selectedId ? close() : select(id));
    const sections = SHELVES
      .map(({ name, types }) => ({ name, items: found.filter((item) => types.includes(item.type)).sort(compareItems) }))
      .filter(({ items }) => items.length)
      .map(({ name, items }) => el('section', { className: 'shelf' },
        el('div', { className: 'shelf-head' }, el('h2', {}, name), el('span', {}, plural(items.length, 'volume'))),
        el('ul', {}, ...items.map((item) => spine(item, colorOf(item), onPick)))));
    shelves.replaceChildren(...(sections.length ? sections : [
      el('p', {}, 'Aucun volume ne correspond à cette recherche et à ces filtres.')]));

    if (selectedId) select(found.some(({ id }) => id === selectedId) ? selectedId : null);
  }

  form.addEventListener('input', update);
  form.addEventListener('reset', () => setTimeout(update)); // après la remise à zéro des champs
  form.addEventListener('submit', (event) => event.preventDefault());
  root.onkeydown = (event) => {
    if (event.key === 'Escape' && selectedId) close();
  };

  update();
  computeMissingColors();
  return subscribe(() => {
    if (getItems() === shownItems) return;
    update();
    computeMissingColors();
  });
}
