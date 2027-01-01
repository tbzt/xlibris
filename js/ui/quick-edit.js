// Corriger une valeur en la touchant (S198) : dans la notice, chaque ligne s'ouvre sur place, s'enregistre seule et s'annule.
// Mêmes règles que « Modifier » (js/notice-fields.js) : provenance, vérifications et mise en forme ne changent pas.

import { localDay } from '../day.js';
import { correct } from '../notice-fields.js';
import { getItems, saveItem } from '../store.js';
import { capitalize } from '../words.js';
import { el, icon } from './dom.js';
import { offerUndo } from './undo.js';

const current = (item) => getItems().find(({ id }) => id === item.id) ?? item;
let rows = 0;

/** Une ligne de la notice ; spec : ce qui la rend corrigeable, ou rien. rerender(fiche) redessine ; le focus revient sur la ligne. */
export function noticeRow(label, value, item, spec, rerender) {
  const text = el('dd', {}, value);
  const row = el('div', {}, el('dt', {}, label), text);
  if (!spec) return row;
  const pencil = el('button', { type: 'button', className: 'quick-open', 'data-champ': spec.champ, title: 'Corriger', 'aria-label': `Corriger : ${label}` }, icon('edit'));
  text.append(pencil);
  row.classList.add('is-correctable');

  const open = () => {
    const id = `quick-${rows += 1}`;
    const before = String(spec.texte ?? '');
    const input = el('input', { id, name: spec.champ, value: before, autocomplete: 'off', ...(spec.numerique && { inputMode: 'numeric' }) });
    const known = spec.connus?.() ?? [];
    const alert = el('p', { className: 'card-error', role: 'alert' });
    if (known.length) input.setAttribute('list', `${id}-connus`);
    if (spec.aide) input.setAttribute('aria-describedby', `${id}-aide`);
    const done = (next) => {
      const home = form.closest('.record');
      rerender(next);
      home?.querySelector(`.quick-open[data-champ="${spec.champ}"]`)?.focus({ preventScroll: true });
    };
    const cancel = () => done(current(item));
    const form = el('form', { className: 'quick-form', noValidate: true }, el('label', { htmlFor: id, className: 'visually-hidden' }, label), input,
      known.length ? el('datalist', { id: `${id}-connus` }, ...known.map((one) => el('option', { value: one }))) : '',
      spec.aide ? el('p', { className: 'note', id: `${id}-aide` }, spec.aide) : '', alert,
      el('div', { className: 'actions' }, el('button', { className: 'primary' }, 'Enregistrer'), el('button', { type: 'button', onclick: cancel }, 'Annuler')));
    form.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation(); // la fiche, elle, reste ouverte
      cancel();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (input.value.trim() === before.trim()) { cancel(); return; }
      const was = current(item);
      try {
        const next = correct(was, spec.champ, input.value, localDay());
        saveItem(next);
        done(next);
        offerUndo(`${capitalize(label)} : ${input.value.trim() ? 'corrigé' : 'effacé'}.`, () => saveItem(was));
      } catch (error) {
        alert.textContent = error.message;
        input.focus();
      }
    });
    row.classList.add('is-open');
    text.replaceChildren(form);
    input.focus();
    input.select();
  };
  pencil.addEventListener('click', open);
  text.addEventListener('click', ({ target }) => {
    if (row.classList.contains('is-open') || target.closest('a, button')) return; // un nom mène à sa page
    if (!globalThis.getSelection().isCollapsed) return; // un ISBN se sélectionne pour être copié
    open();
  });
  return row;
}
