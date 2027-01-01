// « Il est parti » (S143) : donné, vendu ou perdu, à qui, quand. Le volume quitte la bibliothèque, son histoire reste dans le Récit.

import { localDay } from '../day.js';
import { DEPARTURE_WAYS, RECIPIENT_MAX } from '../departures.js';
import { departItems, getPhoto, undoDepartures } from '../store.js';
import { countOf } from '../words.js';
import { el } from './dom.js';
import { offerUndo } from './undo.js';

/** Formulaire pour un ou plusieurs volumes ; onDone : une fois partis ; onCancel : renoncer. */
export function departureForm(items, { onDone, onCancel }) {
  const status = el('p', { className: 'note', role: 'status' });
  const comment = el('select', { id: 'depart-comment' }, ...Object.entries(DEPARTURE_WAYS).map(([value, label]) => el('option', { value }, label)));
  const to = el('input', { id: 'depart-a', maxLength: RECIPIENT_MAX, autocomplete: 'off' });
  const day = el('input', { id: 'depart-le', type: 'date', value: localDay(), max: localDay() });
  const toField = el('div', { className: 'field' }, el('label', { htmlFor: 'depart-a' }, 'À qui, si vous voulez'), to);
  comment.addEventListener('change', () => { toField.hidden = comment.value === 'perdu'; });
  const submit = el('button', { type: 'button', className: 'primary', onclick: async () => {
    submit.disabled = true;
    try {
      const photos = await Promise.all(items.map(({ id, manuel }) => (manuel?.photoCouverture ? getPhoto(id) : null)));
      const ids = departItems(items, { comment: comment.value, a: to.value, le: day.value });
      onDone();
      offerUndo(items.length > 1 ? `${countOf(items.length, 'volume')} partis.` : `Parti : « ${items[0].meta.titre} ».`, () => undoDepartures(ids, items, photos));
    } catch (error) {
      status.textContent = error.message;
      submit.disabled = false;
    }
  } }, items.length > 1 ? 'Ils sont partis' : 'Il est parti');
  // Pas un <form> : il peut se trouver dans celui de la fiche.
  return el('div', { className: 'departure-form', onkeydown: (event) => {
    if (event.key !== 'Enter' || event.target.tagName !== 'INPUT') return;
    event.preventDefault(); // Entrée note le départ, elle n'enregistre pas la fiche
    submit.click();
  } },
    el('p', { className: 'note' }, `${items.length > 1 ? 'Ils quittent' : 'Il quitte'} la bibliothèque ; ${items.length > 1 ? 'leur' : 'son'} histoire et vos lectures restent dans le Colophon, pour vous uniquement.`),
    el('div', { className: 'edit-grid' }, el('div', { className: 'field' }, el('label', { htmlFor: 'depart-comment' }, 'Comment'), comment), toField,
      el('div', { className: 'field' }, el('label', { htmlFor: 'depart-le' }, 'Le'), day)),
    status, el('div', { className: 'actions' }, submit, el('button', { type: 'button', onclick: onCancel }, 'Garder')));
}
