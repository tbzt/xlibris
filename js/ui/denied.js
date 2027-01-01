// Compte connecté mais pas encore autorisé : il demande l'accès ici (S128), et l'application s'ouvre d'elle-même une fois la demande acceptée.

import { ACCESS_NAME_MAX, ACCESS_WORD_MAX } from '../access.js';
import { askForAccess, getMyAccess, getUser, signOut, subscribe } from '../store.js';
import { el } from './dom.js';
import { formatDay } from './view-helpers.js';

export function renderDenied(root) {
  const user = getUser();
  const status = el('p', { role: 'status' });
  const body = el('div');
  let shownKey = null;

  function form() {
    const name = el('input', { id: 'access-name', autocomplete: 'name', maxLength: ACCESS_NAME_MAX, required: true, value: user?.displayName ?? '' });
    const word = el('textarea', { id: 'access-word', rows: 3, maxLength: ACCESS_WORD_MAX });
    const send = el('button', { className: 'primary' }, 'Demander l\'accès');
    return el('form', { className: 'access-form', onsubmit: async (event) => {
      event.preventDefault();
      status.textContent = '';
      send.disabled = true;
      try {
        if (!navigator.onLine) throw new Error('Hors ligne : réessayez quand le réseau sera revenu.');
        await askForAccess({ nom: name.value, mot: word.value });
      } catch (error) {
        status.textContent = error.message;
        send.disabled = false;
      }
    } },
    el('p', {}, 'L\'application est réservée à l\'entourage de la personne qui la gère. Demandez-lui l\'accès :'),
    el('div', { className: 'field' }, el('label', { htmlFor: name.id }, 'Votre nom'), name),
    el('div', { className: 'field' }, el('label', { htmlFor: word.id }, 'Un mot (facultatif)'), word),
    el('p', { className: 'note' }, 'Elle recevra ce nom, ce mot et votre adresse Google, rien d\'autre.'),
    el('div', { className: 'actions' }, send));
  }

  function render() {
    const request = getMyAccess(); // undefined : en cours de lecture ; null : aucune ; false : demandes impossibles
    const key = JSON.stringify([request === undefined, request]);
    if (key === shownKey) return;
    shownKey = key;
    body.replaceChildren(request === undefined ? el('p', { className: 'note' }, 'Un instant…')
      : request === false ? el('p', {}, 'Demandez à la personne qui gère l\'application d\'ajouter votre adresse, puis rechargez la page.')
        : request === null ? form()
          : request.etat === 'refusee' ? el('p', {}, 'Votre demande n\'a pas été acceptée. Si c\'est une erreur, parlez-en à la personne qui gère l\'application.')
            : el('p', {}, `Demande envoyée le ${formatDay(request.cree.slice(0, 10))}. L'application s'ouvrira ici dès qu'elle sera acceptée ; vous pouvez aussi fermer et revenir plus tard.`));
    if (request?.etat === 'demande') status.textContent = '';
  }

  root.replaceChildren(
    el('h1', {}, 'Demander l\'accès'),
    el('p', { className: 'note' }, `Compte utilisé : ${user?.email ?? 'ce compte'}.`),
    body, status,
    el('div', { className: 'actions' }, el('button', { type: 'button', onclick: () => signOut() }, 'Se déconnecter')));
  render();
  return subscribe(render);
}
