// Compte connecté mais non autorisé par les règles Firestore (liste des comptes autorisés).

import { getSync, getUser, signOut } from '../store.js';
import { el } from './dom.js';

export function renderDenied(root) {
  const user = getUser();
  root.replaceChildren(
    el('h1', {}, 'Accès non autorisé'),
    el('p', {}, `Le compte ${user?.email ?? ''} n'est pas (encore) autorisé à utiliser cette bibliothèque.`),
    el('p', { className: 'note' }, 'Demandez à l\'administrateur de l\'ajouter aux comptes autorisés (Menu → Membres et partage), puis rechargez la page.'),
    getSync().error ? el('p', { className: 'note' }, getSync().error) : '',
    el('div', { className: 'actions' }, el('button', { type: 'button', onclick: () => signOut() }, 'Se déconnecter')));
}
