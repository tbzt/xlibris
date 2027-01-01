// Accès (S128) : écran de l'administrateur. Les demandes d'abord, puis les comptes autorisés, ajoutés ou retirés un par un.

import { accessInbox } from '../access.js';
import { answerAccess, dropAccessRequest, forbidEmail, allowEmail, getAccess, isAdmin, subscribe } from '../store.js';
import { countOf } from '../words.js';
import { el } from './dom.js';
import { ask } from './question.js';
import { formatDay } from './view-helpers.js';

export function renderAccess(root) {
  if (!isAdmin()) {
    root.replaceChildren(el('h1', {}, 'Accès'), el('p', {}, 'Cette page est réservée à la personne qui gère l\'application.'), el('p', {}, el('a', { href: '#/' }, 'Revenir à la Collection')));
    return undefined;
  }
  const status = el('p', { role: 'status' });
  const requests = el('div', { className: 'access-inbox' });
  const accounts = el('div');
  const email = el('input', { id: 'access-email', type: 'email', autocomplete: 'off', required: true });
  let shownKey = '';

  async function act(action, done, button = null) {
    status.textContent = '';
    if (button) button.disabled = true;
    try {
      if (!navigator.onLine) throw new Error('Hors ligne : réessayez quand le réseau sera revenu.');
      await action();
      status.textContent = done;
    } catch (error) {
      status.textContent = error.message;
    } finally {
      if (button) button.disabled = false;
    }
  }
  const button = (label, name, action, done, className = '') => {
    const node = el('button', { type: 'button', className, 'aria-label': `${label} ${name}`, onclick: () => act(action, done, node) }, label);
    return node;
  };

  const row = (request) => {
    const { nom, email: address, mot, cree, etat } = request;
    return el('li', { className: 'access-request' },
      el('p', { className: 'access-who' }, el('strong', {}, nom), el('span', { className: 'access-comma' }, ', '), el('span', { className: 'access-email' }, address), el('span', { className: 'note' }, ` ${etat === 'refusee' ? 'refusée, demandée' : 'demandé'} le ${formatDay(cree.slice(0, 10))}`)),
      mot ? el('p', { className: 'request-word' }, `« ${mot} »`) : '',
      el('div', { className: 'actions' },
        button('Accepter', nom, () => answerAccess(request, true), `${nom} peut entrer. Son application s'ouvre d'elle-même si elle est affichée.`, etat === 'demande' ? 'primary' : ''),
        etat === 'demande'
          ? button('Refuser', nom, () => answerAccess(request, false), `Demande de ${nom} refusée.`)
          : button('Effacer', nom, () => dropAccessRequest(request), `Demande de ${nom} effacée : une nouvelle demande est possible.`)));
  };

  function render() {
    const { demandes, comptes, erreur } = getAccess();
    const key = JSON.stringify([demandes, comptes, erreur]);
    if (key === shownKey) return;
    shownKey = key;
    const { nouvelles, refusees } = accessInbox(demandes);
    requests.replaceChildren(...[
      erreur ? el('p', {}, 'Les demandes ne sont pas encore possibles : publiez la version 9 des règles (fichier firestore.rules) dans la console Firebase, puis rechargez.')
        : !demandes ? el('p', { className: 'note' }, 'Lecture des demandes…')
          : nouvelles.length ? el('ul', { className: 'record-list' }, ...nouvelles.map(row)) : el('p', { className: 'note' }, 'Aucune demande en attente.'),
      refusees.length ? el('details', {}, el('summary', {}, countOf(refusees.length, 'demande refusée', 'demandes refusées')), el('ul', { className: 'record-list' }, ...refusees.map(row))) : '',
    ].filter(Boolean));
    accounts.replaceChildren(!comptes ? el('p', { className: 'note' }, 'Lecture des comptes…') : comptes.length ? el('ul', { className: 'record-list' }, ...comptes.map((address) => {
      const remove = el('button', { type: 'button', 'aria-label': `Retirer ${address}`, onclick: async () => {
        if (await ask(`Retirer l'accès de ${address} ?`, { from: remove, yes: 'Retirer', note: 'Ses données ne sont pas effacées.' })) act(() => forbidEmail(address), `${address} ne peut plus entrer.`, remove);
      } }, 'Retirer');
      return el('li', { className: 'access-account' }, el('span', {}, address), remove);
    })) : el('p', { className: 'note' }, 'Aucun autre compte que le vôtre.'));
  }

  const form = el('form', { className: 'field', onsubmit: (event) => {
    event.preventDefault();
    act(async () => {
      await allowEmail(email.value);
      email.value = '';
    }, 'Compte ajouté. Prévenez cette personne : elle peut se connecter.');
  } }, el('label', { htmlFor: email.id }, 'Ajouter un courriel Google'), el('div', { className: 'field-row' }, email, el('button', {}, 'Ajouter')));

  root.replaceChildren(
    el('h1', {}, 'Accès'),
    el('p', { className: 'note' }, 'Donnez l\'adresse de l\'application à un proche : après sa connexion avec Google, il peut demander l\'accès, et sa demande arrive ici.'),
    status,
    el('section', { 'aria-labelledby': 'access-requests' }, el('h2', { id: 'access-requests' }, 'Demandes'), requests),
    el('section', { 'aria-labelledby': 'access-accounts' }, el('h2', { id: 'access-accounts' }, 'Comptes autorisés'),
      el('p', { className: 'note' }, 'En plus du vôtre. Chaque personne a ses propres bibliothèques et ne voit pas les autres sans invitation.'), accounts, form));
  render();
  return subscribe(render);
}
