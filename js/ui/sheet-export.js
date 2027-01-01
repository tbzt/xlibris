// Réglages → Tableur → Exporter (S195) : la bibliothèque affichée, lisible dans LibreOffice ou Excel, sans Tlön.

import { localDay } from '../day.js';
import { itemsToCsv } from '../spreadsheet-export.js';
import { getItems, getLibrary } from '../store.js';
import { el } from './dom.js';
import { fileNameOf, saveFile } from './save-file.js';
import { plural } from './view-helpers.js';

export function renderSheetExport(root, { enabled }) {
  const status = el('p', { role: 'status' });
  const button = el('button', { type: 'button', disabled: !enabled, onclick: () => {
    const items = getItems();
    if (!items.length) { status.textContent = 'Aucun volume à exporter.'; return; }
    saveFile(itemsToCsv(items), `${fileNameOf(getLibrary()?.nom ?? '')}-${localDay()}.csv`, 'text/csv;charset=utf-8');
    status.textContent = `Fichier enregistré : ${plural(items.length, 'volume')}.`;
  } }, 'Enregistrer en CSV');
  root.replaceChildren(
    el('p', { className: 'note' }, `Une ligne par volume${enabled ? ` de « ${getLibrary()?.nom ?? ''} »` : ''}, à ouvrir dans un tableur. Vos notes, avis et prix y sont. Les photos, les prêts rendus et les parties n'y sont pas : gardez aussi une sauvegarde.`),
    el('div', { className: 'actions' }, button), status);
}
