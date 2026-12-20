// Bandeau « Annuler » (S20) : une action vient d'être faite, on peut la défaire pendant quelques secondes.
// Un seul bandeau à la fois : une nouvelle action remplace la précédente, qui reste faite.
// Le délai s'interrompt tant que le pointeur ou le focus est sur le bandeau (temps réglable, WCAG 2.2.1).
// Ctrl+Z (ou Cmd+Z) annule aussi, hors champ de saisie.

import { deleteItem, getPhoto, restoreItem } from '../store.js';
import { el } from './dom.js';

const DURATION = 8000;
const DONE_DURATION = 2500;

let current = null; // { bar, undo, timer }

function dismiss() {
  if (!current) return;
  clearTimeout(current.timer);
  current.bar.remove();
  current = null;
}

function schedule(delay) {
  clearTimeout(current.timer);
  current.timer = setTimeout(dismiss, delay);
}

function runUndo() {
  if (!current?.undo) return;
  const { undo, bar } = current;
  current.undo = null;
  try {
    undo();
    bar.replaceChildren(el('span', {}, 'Annulé.'));
  } catch (error) {
    bar.replaceChildren(el('span', {}, `Annulation impossible : ${error.message}`));
  }
  schedule(DONE_DURATION);
}

/** Affiche text avec un bouton « Annuler » qui appelle undo(). */
export function offerUndo(text, undo) {
  dismiss();
  const bar = el('div', { className: 'undo-bar', role: 'status' },
    el('span', {}, text),
    el('button', { type: 'button', className: 'link', onclick: runUndo }, 'Annuler'));
  const pause = () => clearTimeout(current?.timer);
  const resume = () => { if (current?.bar === bar && !bar.matches(':hover, :focus-within')) schedule(current.undo ? DURATION : DONE_DURATION); };
  bar.addEventListener('pointerenter', pause);
  bar.addEventListener('focusin', pause);
  bar.addEventListener('pointerleave', resume);
  bar.addEventListener('focusout', resume);
  document.body.append(bar);
  current = { bar, undo, timer: 0 };
  schedule(DURATION);
}

document.addEventListener('keydown', (event) => {
  if (!current?.undo || event.key.toLowerCase() !== 'z' || !(event.ctrlKey || event.metaKey) || event.shiftKey) return;
  if (event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return; // annulation de la saisie
  event.preventDefault();
  runUndo();
});

/** Supprime un volume, avec annulation possible (photo de couverture comprise, si elle est lisible). */
export async function deleteWithUndo(item) {
  const photo = item.manuel?.photoCouverture ? await getPhoto(item.id) : null;
  deleteItem(item.id);
  offerUndo(`Supprimé : « ${item.meta.titre} ».`, () => restoreItem(item, photo));
}

/** Propose d'annuler l'ajout des volumes ids (Scanner, rafale, tomes manquants) ; after() complète l'annulation. */
export function offerUndoAdd(text, ids, after = () => {}) {
  offerUndo(text, () => {
    for (const id of ids) deleteItem(id);
    after();
  });
}
