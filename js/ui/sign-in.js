import { signIn } from '../store.js';
import { el } from './dom.js';

export function renderSignIn(root) {
  const status = el('p', { role: 'status' });
  const button = el('button', {
    type: 'button',
    className: 'primary',
    onclick: async () => {
      button.disabled = true;
      status.textContent = '';
      try {
        await signIn();
      } catch (error) {
        status.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    },
  }, 'Se connecter avec Google');

  root.replaceChildren(
    el('h1', {}, 'Connexion'),
    el('p', { className: 'note' }, 'La bibliothèque est enregistrée dans votre compte et synchronisée entre vos appareils. '
      + 'Après la connexion, elle reste consultable hors ligne sur cet appareil.'),
    el('p', { className: 'note' }, 'Première visite ? Connectez-vous : vous pourrez demander l\'accès à la personne qui gère l\'application.'),
    el('div', { className: 'actions' }, button),
    status,
  );
}
