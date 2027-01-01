// Bloc « Hors de vos étagères » de la fiche (S95) : d'autres livres du premier auteur d'un volume, demandés à Open Library
// au toucher du bouton (une requête, jamais d'avance), chacun avec sa raison, à mettre en wishlist d'un geste annulable.
// Les réponses restent en mémoire le temps de la visite (même auteur : pas de seconde requête) ; rien d'autre n'est gardé.

import { BEYOND_SOURCE, authorToFollow, beyondUrl, languagesFor, wishFromWork, worksBeyond } from '../beyond.js';
import { localDay } from '../day.js';
import { fetchFrom } from '../sources/common.js';
import { addItems, canEditLibrary, getItems } from '../store.js';
import { ofName } from '../words.js';
import { el } from './dom.js';
import { offerUndoAdd } from './undo.js';

const answers = new Map(); // auteur → réponse d'Open Library, pendant la visite

function workRow(work, item, added) {
  const cover = work.couvertureUrl
    ? el('img', { className: 'strip-cover', src: work.couvertureUrl, alt: '', loading: 'lazy', decoding: 'async' })
    : el('span', { className: 'strip-cover beyond-blank', 'aria-hidden': 'true' });
  const wish = canEditLibrary() ? el('button', {
    type: 'button',
    disabled: added.has(work.url),
    onclick: ({ currentTarget }) => {
      const ids = addItems([wishFromWork(work, item, localDay())]);
      added.add(work.url);
      currentTarget.disabled = true;
      currentTarget.textContent = 'En wishlist';
      offerUndoAdd(`« ${work.titre} » ajouté en wishlist.`, ids, () => {
        added.delete(work.url);
        currentTarget.disabled = false;
        currentTarget.textContent = 'Ajouter en wishlist';
      });
    },
  }, added.has(work.url) ? 'En wishlist' : 'Ajouter en wishlist') : '';
  return el('li', { className: 'beyond-row' },
    cover,
    el('div', {},
      el('span', { className: 'drift-title' }, work.titre, work.annee ? el('span', { className: 'note' }, ` · ${work.annee}`) : ''),
      el('span', { className: 'drift-reason' }, `Aussi de l'auteurice de « ${item.meta.titre} »`),
      el('span', { className: 'beyond-actions' }, wish, el('a', { href: work.url, target: '_blank', rel: 'noopener' }, 'Voir sur Open Library'))));
}

/** Le bloc, ou null si le volume n'a pas d'auteur à suivre. */
export function beyondCard(item) {
  const author = authorToFollow(item);
  if (!author) return null;
  const added = new Set();
  const body = el('div', { className: 'beyond-body' });
  const status = el('p', { className: 'note', role: 'status' });
  const show = (response) => {
    const works = worksBeyond(response, author, [item, ...getItems()]); // le volume lui-même, même hors de la bibliothèque affichée
    body.replaceChildren(works.length
      ? el('ul', { className: 'drift-list beyond-list' }, ...works.map((work) => workRow(work, item, added)))
      : el('p', {}, `Open Library ne connaît pas d'autre livre ${ofName(author)} que ceux de vos étagères.`));
    status.textContent = works.length
      ? `${works.length} ${works.length > 1 ? 'livres' : 'livre'} ${ofName(author)}, d'après Open Library, qui confond parfois des homonymes : vérifiez avant d'ajouter.`
      : '';
  };
  const ask = el('button', {
    type: 'button',
    onclick: async () => {
      if (!navigator.onLine) {
        status.textContent = 'Hors ligne : Open Library ne peut pas être interrogé.';
        return;
      }
      ask.disabled = true;
      status.textContent = 'Interrogation d\'Open Library…';
      try {
        if (!answers.has(author)) answers.set(author, await fetchFrom(BEYOND_SOURCE, beyondUrl(author, languagesFor(author, getItems()))));
        ask.hidden = true;
        show(answers.get(author));
      } catch (error) {
        ask.disabled = false;
        status.textContent = `${error.message}. Réessayez plus tard.`;
      }
    },
  }, `D'autres livres ${ofName(author)}`);
  if (answers.has(author)) {
    ask.hidden = true;
    queueMicrotask(() => show(answers.get(author)));
  }
  return el('section', { className: 'record-part record-beyond' },
    el('div', { className: 'record-head' }, el('h3', { className: 'record-label' }, 'Hors de vos étagères'), el('span', { className: 'note' }, 'Open Library, au toucher')),
    ask, status, body);
}
