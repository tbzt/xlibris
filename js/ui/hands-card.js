// Ex-libris (S91, « De main en main » jusqu'à S138) : l'ex-libris apposé dans le volume, et les mains par lesquelles il est passé. En face de la fiche
// de dates (S90). Sans ex-libris composé : ni vignette ni bouton, rien n'est réclamé (règle de S81). Emprunté : pas de
// vignette collée, un timbre sec presque invisible — le livre n'est pas à soi.

import { arrivalText } from '../arrival.js';
import { localDay } from '../day.js';
import { RETURN_NOTE_MAX, affix, handText, handsOf, hasHands, unaffix, withReturnNote } from '../hands.js';
import { canEditLibrary, getLibrary, getSignature, getUser, memberProfile, saveItem } from '../store.js';
import { el } from './dom.js';
import { bookplate, bookplateText, exlibris } from './plate.js';
import { offerUndo } from './undo.js';
import { formatDay } from './view-helpers.js';

const span = (depuis, rendu) => (depuis && rendu ? `, du ${formatDay(depuis)} au ${formatDay(rendu)}`
  : depuis ? ` depuis le ${formatDay(depuis)}` : rendu ? `, rendu le ${formatDay(rendu)}` : '');

/** Nom de l'emprunteur : celui de son compte s'il est relié, « vous » si c'est soi. */
function borrower({ a, uid }, library) {
  if (!uid) return { who: a, profile: null };
  if (uid === getUser()?.uid) return { who: 'vous', profile: null };
  const profile = memberProfile(library?.id, uid, a);
  return { who: profile.nom || a, profile };
}

/** Le bloc, ou null (souhait, commande, ou rien à dire). */
export function handsCard(item, rerender) {
  if (!hasHands(item)) return null;
  const library = getLibrary();
  const signature = getSignature(library);
  const editable = canEditLibrary();
  const save = (next, text) => {
    saveItem(next);
    rerender(next);
    offerUndo(text, () => saveItem(item));
  };

  const plateBlock = () => {
    if (item.possession === 'emprunte') {
      return signature ? el('div', { className: 'dry-stamp', 'aria-hidden': 'true' }, exlibris(signature)) : '';
    }
    if (item.vignette) {
      return el('figure', { className: 'affixed' },
        signature ? bookplate(signature) : '',
        el('figcaption', {},
          signature ? el('span', { className: 'visually-hidden' }, `${bookplateText(signature)}. `) : '',
          `Ex-libris apposé le ${formatDay(item.vignette.apposee)}`,
          ...(editable ? [' · ', el('button', { type: 'button', className: 'link', onclick: () => save(unaffix(item), 'Ex-libris retiré.') }, 'Retirer')] : [])));
    }
    return signature && editable
      ? el('button', { type: 'button', className: 'affix', onclick: () => save(affix(item, localDay()), 'Ex-libris apposé.') }, exlibris(signature, 'is-small'), 'Apposer l\'ex-libris')
      : '';
  };

  const noteForm = (line, li) => {
    const field = el('textarea', { id: `return-note-${item.id}-${line.index}`, rows: 2, maxLength: RETURN_NOTE_MAX }, line.mot);
    li.append(el('form', {
      className: 'return-note',
      onsubmit: (event) => {
        event.preventDefault();
        save(withReturnNote(item, line.index, field.value), field.value.trim() ? 'Mot noté.' : 'Mot retiré.');
      },
    },
    el('label', { htmlFor: field.id }, 'Un mot au retour'), field,
    el('div', { className: 'actions' },
      el('button', { type: 'submit', className: 'primary' }, 'Enregistrer'),
      el('button', { type: 'button', className: 'link', onclick: () => rerender(item) }, 'Annuler'))));
    field.focus();
  };

  const lineNode = (line) => {
    if (line.kind === 'mention') return el('li', {}, handText(line), line.date ? `, le ${formatDay(line.date)}` : '');
    if (line.kind === 'achat') return el('li', {}, `Acheté le ${formatDay(line.date)}`);
    if (line.kind === 'arrivee') return el('li', {}, `Arrivé ${arrivalText(line.date)}`);
    if (line.kind === 'catalogue') return el('li', {}, `Au catalogue depuis le ${formatDay(line.date)}`);
    if (line.kind === 'emprunt') return el('li', {}, `Emprunté à ${line.lieu}${span(line.depuis, line.rendu)}`);
    const { who, profile } = borrower(line, library);
    const li = el('li', { className: `hand-loan${line.rendu ? '' : ' is-out'}` },
      profile ? exlibris(profile, 'is-small') : '',
      el('span', {}, `Prêté à ${who}${span(line.depuis, line.rendu)}`));
    if (line.mot) li.append(el('blockquote', { className: 'return-said' }, line.mot));
    if (line.rendu && editable) {
      const add = el('button', { type: 'button', className: 'link', onclick: () => { add.remove(); noteForm(line, li); } }, line.mot ? 'Modifier le mot' : 'Ajouter un mot');
      li.append(' ', add);
    }
    return li;
  };

  const lines = handsOf(item);
  const top = plateBlock();
  if (!top && !lines.length) return null;
  const titleId = `hands-${item.id}`;
  return el('section', { className: 'hands-card', 'aria-labelledby': titleId },
    el('p', { className: 'record-label', id: titleId }, 'Ex-libris'),
    top,
    lines.length ? el('ol', { className: 'hands-list' }, ...lines.map(lineNode)) : '');
}
