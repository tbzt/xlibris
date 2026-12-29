// Question posée dans la page (S160), à la place du bouton touché : elle remplace la fenêtre grise du navigateur (confirm).
//
// Pour ce qui ne s'annule pas seulement ; le reste se fait aussitôt et s'annule (undo.js). Une seule question à la fois. Échap,
// Retour, une autre question ou la disparition de l'endroit où elle est posée valent « non ». Le focus va à la réponse
// sans conséquence, puis revient au bouton.

import { createLayer } from './back-stack.js';
import { bound, el } from './dom.js';

let current = null; // { settle, node }
let count = 0;

/** Répond « non » à la question posée, s'il y en a une. Retourne false s'il n'y en avait pas. */
export function dropQuestion() {
  if (!current) return false;
  current.settle(false);
  return true;
}

/**
 * Pose la question ; la promesse donne true si l'on répond yes. from : bouton touché ; place : ce que la question remplace
 * (la rangée du bouton, ou le bouton seul) ; note : la conséquence ; back : false si l'écran gère lui-même Retour.
 */
export function ask(text, { from, yes, no = 'Garder', note = '', place = from.closest('.actions') ?? from, back = true }) {
  dropQuestion();
  return new Promise((resolve) => {
    const id = `question-${++count}`;
    const keep = el('button', { type: 'button', className: 'question-no', onclick: () => settle(false) }, no);
    const node = el('div', { className: 'question', role: 'group', 'aria-labelledby': id, ...(note ? { 'aria-describedby': `${id}-note` } : {}) },
      el('p', { id, className: 'question-text' }, bound(text)), note ? el('p', { id: `${id}-note`, className: 'question-note' }, bound(note)) : '',
      el('div', { className: 'actions' }, el('button', { type: 'button', className: 'danger question-yes', onclick: () => settle(true) }, yes), keep));
    const layer = back ? createLayer(() => settle(false)) : null;
    const gone = new MutationObserver(() => { if (!node.isConnected) settle(false); }); // l'écran a été redessiné ou quitté
    let done = false;
    function settle(answer) {
      if (done) return;
      done = true;
      gone.disconnect();
      if (current?.node === node) current = null;
      const held = node.contains(document.activeElement);
      node.remove();
      place.hidden = false;
      if (held && from.isConnected) from.focus({ preventScroll: true });
      layer?.sync(false);
      resolve(answer);
    }
    node.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation(); // ne ferme pas aussi la fiche
      event.preventDefault();
      settle(false);
    });
    place.after(node);
    place.hidden = true;
    current = { settle, node };
    gone.observe(document.body, { childList: true, subtree: true });
    layer?.sync(true);
    keep.focus({ preventScroll: true });
    node.scrollIntoView({ block: 'nearest' });
  });
}
