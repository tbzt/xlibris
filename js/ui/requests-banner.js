// Demandes d'emprunt (S78) : bandeau sous l'en-tête, sur tous les écrans, tant qu'une réponse est attendue ou à lire. C'est la
// notification de l'application : sans serveur, rien ne peut s'afficher quand elle est fermée.

import {
  confirmReturn, getAccessInbox, getAnswers, getInbox, getStatus, grantRequest, cancelRequest, markAnswerSeen, memberProfile, ownerOf, setRequestState, subscribe,
} from '../store.js';
import { countOf } from '../words.js';
import { el } from './dom.js';
import { exlibris } from './plate.js';
import { offerUndo } from './undo.js';
import { formatDay } from './view-helpers.js';

const SHOWN = 2; // au-delà, la page affichée serait repoussée trop bas

export function mountRequestsBanner(root) {
  const status = el('p', { role: 'status', className: 'note' });
  let shownKey = null;
  let all = false; // toutes les demandes, et pas seulement les premières
  let later = false; // demandes remises à plus tard, montrées à la demande

  /** Exécute une réponse ; undo(résultat) : de quoi revenir en arrière. */
  async function act(buttons, action, done, undo) {
    status.textContent = '';
    for (const button of buttons) button.disabled = true;
    try {
      if (!navigator.onLine) throw new Error('Hors ligne : répondez quand le réseau sera revenu.');
      const result = await action();
      if (undo) offerUndo(done, () => undo(result));
      else status.textContent = done;
    } catch (error) {
      status.textContent = error.message;
      for (const button of buttons) button.disabled = false;
    }
    render();
  }

  function row(request, text, choices) {
    const profile = memberProfile(request.bibliotheque, request.from ?? request.de, request.nom);
    const buttons = [];
    for (const [label, action, done, undo, primary] of choices) {
      const button = el('button', { type: 'button', className: primary ? 'primary' : '' }, label);
      button.addEventListener('click', () => act(buttons, action, done, undo));
      buttons.push(button);
    }
    return el('div', { className: 'invitation request' }, exlibris(profile),
      el('div', {}, el('p', {}, ...text(profile.nom)), el('div', { className: 'actions' }, ...buttons)));
  }
  const title = ({ titre }) => el('strong', {}, titre);

  const asked = (request) => row(request, (nom) => [`${nom} aimerait emprunter `, title(request), request.pour ? `, pour le ${formatDay(request.pour)}` : '', '.', request.mot ? el('span', { className: 'request-word' }, `« ${request.mot} »`) : ''], [
    ['Prêter', () => grantRequest(request), `« ${request.titre} » prêté.`, (back) => back(), true],
    ...(request.etat === 'demande' ? [['Plus tard', () => setRequestState(request, 'plus_tard'), 'Répondu : plus tard.', () => setRequestState(request, 'demande')]] : []),
    ['Non', () => setRequestState(request, 'non'), 'Répondu : non.', () => setRequestState(request, request.etat)],
  ]);
  const returned = (request) => row(request, (nom) => [`${nom} dit vous avoir rendu `, title(request), '.'], [
    ['C\'est bien rendu', () => confirmReturn(request), `« ${request.titre} » rendu.`, (back) => back(), true],
    ['Pas encore', () => setRequestState(request, 'prete'), 'Le prêt continue.', () => setRequestState(request, 'rend')],
  ]);
  const answered = (request) => {
    const owner = ownerOf(request.bibliotheque);
    return row({ ...request, from: owner, nom: 'La personne propriétaire' }, (nom) => (request.etat === 'prete' ? [`${nom} vous prête `, title(request), '.'] : [`${nom} ne peut pas vous prêter `, title(request), ' pour l\'instant.']), [
      ['Compris', () => (request.etat === 'non' ? cancelRequest(request) : markAnswerSeen(request)), '', null, true],
    ]);
  };

  function render() {
    const ready = getStatus() === 'ready';
    const { nouvelles, rendues, plusTard } = ready ? getInbox() : { nouvelles: [], rendues: [], plusTard: [] };
    const replies = ready ? getAnswers() : [];
    const access = ready ? getAccessInbox().nouvelles : []; // S128 : vide pour tout autre que l'administrateur
    const key = JSON.stringify([access.map(({ id }) => id), all, later, status.textContent, ...[nouvelles, rendues, plusTard, replies].map((list) => list.map(({ bibliotheque, id, maj, de }) => [bibliotheque, id, maj, memberProfile(bibliotheque, de)]))]);
    if (key === shownKey) return;
    shownKey = key;
    root.hidden = !(access.length + nouvelles.length + rendues.length + plusTard.length + replies.length) && !status.textContent;
    const rows = [...replies.map((request) => [answered, request]), ...nouvelles.map((request) => [asked, request]), ...rendues.map((request) => [returned, request])];
    root.replaceChildren(access.length ? el('p', { className: 'invitation' }, access.length > 1 ? `${countOf(access.length, 'personne')} demandent l'accès. ` : `${access[0].nom} demande l'accès. `, el('a', { href: '#/acces' }, 'Répondre')) : '', ...(all ? rows : rows.slice(0, SHOWN)).map(([draw, request]) => draw(request)),
      rows.length > SHOWN && !all ? el('p', { className: 'note' }, el('button', { type: 'button', className: 'link', onclick: () => { all = true; render(); } }, `Voir ${countOf(rows.length - SHOWN, 'autre demande', 'autres demandes')}`)) : '',
      plusTard.length ? el('p', { className: 'note' }, el('button', { type: 'button', className: 'link', 'aria-expanded': String(later), onclick: () => { later = !later; render(); } },
        `${countOf(plusTard.length, 'demande remise', 'demandes remises')} à plus tard`)) : '',
      ...(later ? plusTard.map(asked) : []), status);
  }
  render();
  subscribe(render);
}
