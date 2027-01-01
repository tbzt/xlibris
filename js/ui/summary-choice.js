// Choisir le résumé d'un volume (S190) : à la demande, ceux de toutes les sources l'un sous l'autre ; rien ne change avant « Garder celui-ci ».

import { el } from './dom.js';
import { currentKeys, SOURCE_LABELS } from '../sources/index.js';
import { eachSummary } from '../sources/summaries.js';
import { countOf } from '../words.js';

/** textOf(texte, clé) : le texte long de la fiche, replié ; onChoose({ resume, source, lien }). */
export function summaryChoice(item, { has, textOf, onChoose }) {
  const box = el('div', { className: 'summary-choice' });
  const status = el('p', { className: 'note', role: 'status' });
  const list = el('ul', { className: 'record-list' });
  const open = el('button', { type: 'button', className: 'link', onclick: search }, has ? 'Voir d\'autres résumés' : 'Chercher un résumé');
  const close = el('button', { type: 'button', className: 'link', onclick: () => { show(); open.focus(); } }, 'Fermer');
  let turn = 0;
  function show() {
    turn += 1;
    box.replaceChildren(open);
  }
  async function search() {
    const mine = ++turn;
    list.replaceChildren();
    if (!navigator.onLine) {
      status.textContent = 'Il faut une connexion pour chercher un résumé.';
      box.replaceChildren(open, status);
      return;
    }
    status.textContent = 'Recherche dans les catalogues…';
    box.replaceChildren(status, list, close);
    close.focus({ preventScroll: true });
    const keys = currentKeys();
    for await (const { resume, source, lien, pannes } of eachSummary(item, keys)) {
      if (mine !== turn || !box.isConnected) return;
      if (resume) {
        const name = SOURCE_LABELS[source] ?? source;
        list.append(el('li', {}, el('p', { className: 'note' }, lien ? el('a', { href: lien, target: '_blank', rel: 'noopener noreferrer' }, name) : name),
          textOf(resume, `choix-${item.id}-${list.childElementCount}`),
          el('button', { type: 'button', 'aria-label': `Garder le résumé ${list.childElementCount + 1}, d'après ${name}`, onclick: () => onChoose({ resume, source, lien }) }, 'Garder celui-ci')));
        continue;
      }
      const found = list.childElementCount;
      status.textContent = [`${found ? countOf(found, has ? 'autre résumé' : 'résumé', has ? 'autres résumés' : 'résumés') : has ? 'Pas d\'autre résumé' : 'Aucun résumé'}.`,
        pannes.length ? `Sans réponse : ${pannes.map((name) => SOURCE_LABELS[name] ?? name).join(', ')}.` : '',
        keys.googlebooks ? '' : 'Google Books n\'est interrogé qu\'avec votre clé (Réglages).'].filter(Boolean).join(' ');
    }
  }
  show();
  return box;
}
