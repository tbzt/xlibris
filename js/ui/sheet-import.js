// Réglages → Importer un tableur (S16) : fichier CSV, association des colonnes, aperçu, ajout.

import { titleWithTome } from '../issues.js';
import { localDay } from '../day.js';
import { SHEET_FIELDS, guessMapping, parseCsv, rowsToItems } from '../spreadsheet.js';
import { POSSESSION_LABELS, TYPE_LABELS } from '../schema.js';
import { addItems, getItems, getLibrary } from '../store.js';
import { el } from './dom.js';
import { plural } from './view-helpers.js';

const PREVIEW_ROWS = 5;
const today = () => localDay();

const select = (id, labels, value, label) => {
  const node = el('select', { id, 'aria-label': label },
    ...Object.entries(labels).map(([key, text]) => el('option', { value: key, selected: key === value }, text)));
  return node;
};

export function renderSheetImport(root, { enabled }) {
  const file = el('input', { id: 'sheet-file', type: 'file', accept: '.csv,.tsv,.txt,text/csv,text/tab-separated-values', disabled: !enabled });
  const status = el('p', { role: 'status' });
  const work = el('div');
  root.replaceChildren(
    el('div', { className: 'field' }, el('label', { htmlFor: 'sheet-file' }, 'Fichier CSV'), file),
    enabled ? '' : el('p', { className: 'note' }, 'Connectez-vous, dans une bibliothèque que vous pouvez modifier.'),
    work, status);

  file.addEventListener('change', async () => {
    status.textContent = '';
    work.replaceChildren();
    const [chosen] = file.files;
    if (!chosen) return;
    try {
      const { headers, rows } = parseCsv(await chosen.text());
      if (!headers.length || !rows.length) throw new Error('Fichier vide ou illisible : une ligne d\'en-têtes puis une ligne par volume sont attendues.');
      showMapping(headers, rows);
    } catch (error) {
      status.textContent = error.message;
    }
  });

  function showMapping(headers, rows) {
    const mapping = guessMapping(headers);
    const fieldSelects = headers.map((header, index) => select(`sheet-col-${index}`, SHEET_FIELDS, mapping[index], `Champ pour la colonne ${header || index + 1}`));
    const defaultType = select('sheet-type', TYPE_LABELS, 'livre', 'Catégorie par défaut');
    const defaultPossession = select('sheet-possession', POSSESSION_LABELS, 'possede', 'Possession par défaut');
    const skipKnown = el('input', { type: 'checkbox', id: 'sheet-skip', checked: true });
    const preview = el('div', { 'aria-live': 'polite' });
    const addButton = el('button', { type: 'button', className: 'primary' });
    let result = { items: [], skipped: [] };

    const sample = (index) => rows.slice(0, 3).map((cells) => cells[index] ?? '').filter(Boolean).join(' · ');
    const table = el('table', { className: 'sheet-columns' },
      el('caption', {}, `${plural(rows.length, 'ligne')} ; associez chaque colonne à un champ.`),
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Colonne'), el('th', { scope: 'col' }, 'Exemples'), el('th', { scope: 'col' }, 'Champ'))),
      el('tbody', {}, ...headers.map((header, index) => el('tr', {},
        el('th', { scope: 'row' }, header || `Colonne ${index + 1}`),
        el('td', { className: 'note' }, sample(index)),
        el('td', {}, fieldSelects[index])))));

    function refresh() {
      const current = fieldSelects.map(({ value }) => value);
      result = rowsToItems(rows, current, {
        type: defaultType.value, possession: defaultPossession.value, date: today(), existing: getItems(), skipKnown: skipKnown.checked,
      });
      const { items, skipped } = result;
      addButton.textContent = `Ajouter ${plural(items.length, 'volume')} à « ${getLibrary()?.nom ?? ''} »`;
      addButton.disabled = !items.length || !current.includes('titre');
      preview.replaceChildren(
        !current.includes('titre') ? el('p', {}, 'Associez une colonne au champ « Titre ».') : '',
        items.length ? el('div', {}, el('h3', {}, 'Aperçu'),
          el('ol', { className: 'record-list' }, ...items.slice(0, PREVIEW_ROWS).map(({ meta, type, possession }) => el('li', {},
            `${titleWithTome(meta, type)}${meta.auteurs?.length ? ` — ${meta.auteurs.join(', ')}` : ''} (${TYPE_LABELS[type]}, ${POSSESSION_LABELS[possession].toLowerCase()})`))),
          items.length > PREVIEW_ROWS ? el('p', { className: 'note' }, `… et ${plural(items.length - PREVIEW_ROWS, 'autre')}.`) : '') : '',
        skipped.length ? el('details', {}, el('summary', {}, `${plural(skipped.length, 'ligne')} écartée${skipped.length > 1 ? 's' : ''}`),
          el('ul', { className: 'record-list' }, ...skipped.slice(0, 200).map(({ line, reason }) => el('li', {}, `Ligne ${line} : ${reason}`)))) : '');
    }

    addButton.addEventListener('click', () => {
      const count = result.items.length;
      addItems(result.items);
      work.replaceChildren();
      file.value = '';
      status.textContent = `${plural(count, 'volume')} ajouté${count > 1 ? 's' : ''}. Les couvertures et fiches se complètent ensuite volume par volume (« Modifier », « Chercher une couverture »).`;
    });

    for (const node of [...fieldSelects, defaultType, defaultPossession, skipKnown]) node.addEventListener('change', refresh);
    work.replaceChildren(
      table,
      el('div', { className: 'edit-grid' },
        el('div', { className: 'field' }, el('label', { htmlFor: 'sheet-type' }, 'Type, si la colonne manque ou est illisible'), defaultType),
        el('div', { className: 'field' }, el('label', { htmlFor: 'sheet-possession' }, 'Possession, par défaut'), defaultPossession)),
      el('div', { className: 'check' }, skipKnown, el('label', { htmlFor: 'sheet-skip' }, 'Écarter les volumes dont l\'ISBN est déjà dans la bibliothèque')),
      preview,
      el('div', { className: 'actions' }, addButton));
    refresh();
  }
}
