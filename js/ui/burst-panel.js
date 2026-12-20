// Scanner → Rafale (S19) : codes scannés à la suite, interrogés dès que le réseau le permet, ajoutés d'un geste.

import { BURST_STATES, entryToItem, newEntry, resolveEntry, toResolve } from '../burst.js';
import { TYPE_LABELS } from '../schema.js';
import { findByCode } from '../search.js';
import { currentKeys, sourcesForCode } from '../sources/index.js';
import {
  addItems, canEditLibrary, deleteBurstEntries, getBurst, getItems, getLibrary, getSettings, putBurstEntry, saveSettings,
} from '../store.js';
import { el } from './dom.js';
import { offerUndoAdd } from './undo.js';
import { plural } from './view-helpers.js';

const PAUSE_MS = 1100; // MusicBrainz : une requête par seconde au plus
const BOOK_TYPES = ['livre', 'bd', 'comics', 'jdr'];
const now = () => new Date().toISOString();
const today = () => now().slice(0, 10);

let processing = false; // une seule interrogation à la fois, quel que soit l'écran

/** Interroge les sources pour les entrées en attente (ou en erreur réseau), une à une. Sans réseau : rien. */
export async function processBurst(onProgress = () => {}) {
  if (processing || !navigator.onLine) return;
  processing = true;
  try {
    for (const entry of toResolve(getBurst())) {
      if (!navigator.onLine) break;
      onProgress(`Recherche de ${entry.code}…`);
      const keys = currentKeys();
      const sources = sourcesForCode(entry.kind === 'isbn' ? 'isbn' : 'ean', keys);
      const outcomes = await Promise.allSettled(sources.map((source) => source.lookupByCode(entry.code, keys)));
      const groups = Object.fromEntries(sources.map(({ name }, index) => [name, outcomes[index].value ?? []]));
      const failures = outcomes.filter(({ status }) => status === 'rejected').length;
      putBurstEntry(resolveEntry(entry, groups, { type: getSettings().ajoutType, date: today(), failures, total: sources.length }));
      await new Promise((resolve) => { setTimeout(resolve, PAUSE_MS); });
    }
  } finally {
    processing = false;
    onProgress('');
  }
}

/**
 * Ajoute un code à la file. Retourne un message pour l'utilisateur.
 * Un code déjà dans la bibliothèque affichée ou déjà dans la file n'est pas ajouté.
 */
export function enqueueCode(code) {
  const entry = newEntry(code, getLibrary()?.id ?? '', now());
  if (!entry) return { ok: false, text: `Code non reconnu : ${code}.` };
  if (findByCode(getItems(), entry.code).length) return { ok: false, text: `${entry.code} : déjà dans la bibliothèque.` };
  if (getBurst().some(({ code: queued }) => queued === entry.code)) return { ok: false, text: `${entry.code} : déjà dans la rafale.` };
  putBurstEntry(entry);
  return { ok: true, text: `${entry.code} gardé${navigator.onLine ? '' : ' (hors ligne : cherché au retour du réseau)'}.` };
}

/** Panneau de la rafale ; onManual(code) : passer en saisie détaillée pour ce code. Retourne { render }. */
export function mountBurstPanel(root, { onManual }) {
  const checked = new Map(); // code → coché (les entrées trouvées le sont par défaut)
  const progress = el('p', { className: 'note', role: 'status' });

  function render() {
    const libraryId = getLibrary()?.id ?? '';
    const entries = getBurst().filter(({ bibliotheque }) => bibliotheque === libraryId)
      .sort((a, b) => b.ajoute.localeCompare(a.ajoute));
    const elsewhere = getBurst().length - entries.length;
    const editable = canEditLibrary();
    const isChecked = ({ code, statut }) => checked.get(code) ?? statut === 'trouve';

    const typeSelect = el('select', { id: 'burst-type' },
      ...BOOK_TYPES.map((value) => el('option', { value, selected: getSettings().ajoutType === value }, TYPE_LABELS[value])));
    typeSelect.addEventListener('change', () => saveSettings({ ...getSettings(), ajoutType: typeSelect.value }));

    const rows = entries.map((entry) => {
      const id = `burst-${entry.code}`;
      const box = el('input', { type: 'checkbox', id, checked: isChecked(entry), disabled: entry.statut !== 'trouve' });
      box.addEventListener('change', () => checked.set(entry.code, box.checked));
      const meta = entry.fiche?.meta;
      const title = meta ? [meta.titre, meta.tome && `tome ${meta.tome}`].filter(Boolean).join(', ') : entry.code;
      const facts = meta ? [meta.auteurs?.join(', '), meta.editeur, meta.annee].filter(Boolean).join(' · ') : '';
      return el('li', { className: `burst-entry burst-${entry.statut}` },
        box,
        el('label', { htmlFor: id },
          meta?.couvertureUrl ? el('img', { src: meta.couvertureUrl, alt: '', className: 'burst-cover', loading: 'lazy', referrerPolicy: 'no-referrer' }) : '',
          el('span', {}, el('strong', {}, title),
            el('span', { className: 'note' }, ` — ${[facts, meta ? entry.code : '', BURST_STATES[entry.statut]].filter(Boolean).join(' · ')}`))),
        el('span', { className: 'burst-actions' },
          entry.statut === 'inconnu' || entry.statut === 'erreur'
            ? el('button', { type: 'button', onclick: () => { deleteBurstEntries([entry.code]); onManual(entry.code); } }, 'Saisir')
            : '',
          entry.statut === 'inconnu'
            ? el('button', { type: 'button', onclick: () => { putBurstEntry({ ...entry, statut: 'attente' }); processBurst(showProgress); } }, 'Relancer')
            : '',
          el('button', { type: 'button', 'aria-label': `Retirer ${title} de la rafale`, onclick: () => deleteBurstEntries([entry.code]) }, '×')));
    });

    const add = (possession) => () => {
      const chosen = entries.filter((entry) => entry.statut === 'trouve' && isChecked(entry));
      if (!chosen.length) return;
      const items = chosen.map((entry) => entryToItem(entry, { bookType: typeSelect.value, possession }));
      const ids = addItems(items);
      deleteBurstEntries(chosen.map(({ code }) => code));
      // Annuler : volumes retirés, codes remis dans la rafale (S20).
      offerUndoAdd(`${plural(items.length, 'volume')} ajouté${items.length > 1 ? 's' : ''}.`, ids, () => chosen.forEach((entry) => putBurstEntry(entry)));
      for (const { code } of chosen) checked.delete(code);
      progress.textContent = `${plural(items.length, 'volume')} ajouté${items.length > 1 ? 's' : ''} ${possession === 'wishlist' ? 'à la wishlist' : 'à la bibliothèque'}.`;
    };
    const found = entries.filter(({ statut }) => statut === 'trouve').length;
    const waiting = entries.filter(({ statut }) => statut === 'attente' || statut === 'erreur').length;

    root.replaceChildren(
      el('p', {}, entries.length
        ? `${plural(entries.length, 'code')} : ${found} trouvé${found > 1 ? 's' : ''}${waiting ? `, ${waiting} en attente${navigator.onLine ? '' : ' du réseau'}` : ''}.`
        : 'Scannez les codes à la suite : chacun est gardé ici, même sans réseau, puis cherché dans les sources.'),
      elsewhere ? el('p', { className: 'note' }, `${plural(elsewhere, 'autre code')} dans la rafale d'une autre bibliothèque (choisie en haut de l'écran).`) : '',
      progress,
      entries.length ? el('ul', { className: 'burst-list' }, ...rows) : '',
      found && editable ? el('div', { className: 'field-row burst-controls' },
        el('label', { htmlFor: 'burst-type' }, 'Livres ajoutés comme'), typeSelect) : '',
      found && editable ? el('div', { className: 'scan-actions' },
        el('button', { type: 'button', className: 'primary', onclick: add('possede') }, 'Ajouter les cochés à la bibliothèque'),
        el('button', { type: 'button', onclick: add('wishlist') }, 'Ajouter les cochés à la wishlist')) : '',
      found && !editable ? el('p', { className: 'note' }, `« ${getLibrary()?.nom ?? ''} » est en consultation : choisissez une de vos bibliothèques pour ajouter.`) : '');
  }

  function showProgress(text) {
    progress.textContent = text;
  }

  render();
  return { render, showProgress };
}
