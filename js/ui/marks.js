// Ce qui vient de changer se voit à sa place (S160) : la mention s'inscrit ou s'en va, le volume rendu par « Annuler » rentre.
// Un seul passage, moins d'une demi-seconde (css/shelf.css, « Ce qui vient de changer ») ; rien ne dépend de ce mouvement.

import { changesOf } from '../changes.js';
import { whereabouts } from '../notice.js';
import { el } from './dom.js';
import { statusWord } from './showpiece.js';

const LASTS = 700; // ms : les traces sont retirées, même sans animation

/** Ce que la vue dit de l'état d'un volume, selon le style. */
const markOf = (item, style) => (style === 'classique' ? whereabouts(item) : style === 'cabinet' ? statusWord(item)
  : item.prets?.some(({ rendu }) => !rendu) ? 'pret' : ['pile', 'en_cours'].includes(item.lecture?.statut) ? item.lecture.statut : '');

/** À appeler une fois la vue redessinée. */
export function showChanges(content, before, after, style) {
  if (!before?.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const { id, kind, was } of changesOf(before, after, (item) => markOf(item, style))) {
    const node = content.querySelector(`[data-id="${CSS.escape(id)}"]`);
    const box = node?.getBoundingClientRect();
    if (!box?.width || box.bottom < 0 || box.top > innerHeight) continue;
    node.dataset.just = kind;
    if (was) node.dataset.was = was;
    let left = null; // la mention retirée, le temps de partir
    if (kind === 'unset' && node.matches('.notice, .tile')) {
      left = el('span', { className: `${node.matches('.tile') ? 'status-word' : 'notice-where'} is-leaving`, 'aria-hidden': 'true' }, node.matches('.tile') ? was : ` ${was}.`);
      if (node.matches('.tile')) node.after(left);
      else node.append(left);
    }
    setTimeout(() => {
      left?.remove();
      delete node.dataset.just;
      delete node.dataset.was;
    }, LASTS);
  }
}
