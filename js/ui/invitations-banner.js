// Invitations reçues : bandeau sous l'en-tête, sur tous les écrans, tant qu'il y en a.

import { ROLE_LABELS } from '../libraries.js';
import { acceptInvitation, declineInvitation, getReceivedInvitations, getStatus, subscribe } from '../store.js';
import { el } from './dom.js';

export function mountInvitationsBanner(root) {
  const status = el('p', { role: 'status', className: 'note' });
  let shownKey = '';

  async function act(action, invitation, done) {
    status.textContent = '';
    try {
      await action(invitation);
      status.textContent = done;
    } catch (error) {
      status.textContent = error.message;
    }
  }

  function render() {
    const invitations = getStatus() === 'ready' ? getReceivedInvitations() : [];
    const key = JSON.stringify(invitations.map(({ id, role }) => [id, role]));
    if (key === shownKey) return;
    shownKey = key;
    root.hidden = !invitations.length && !status.textContent;
    root.replaceChildren(...invitations.map((invitation) => el('div', { className: 'invitation' },
      el('p', {}, `${invitation.de || 'Quelqu\'un'} vous invite dans « ${invitation.nom} », comme ${ROLE_LABELS[invitation.role]?.toLowerCase() ?? invitation.role}.`),
      el('div', { className: 'actions' },
        el('button', { type: 'button', className: 'primary', onclick: () => act(acceptInvitation, invitation, `Vous avez rejoint « ${invitation.nom} ».`) }, 'Accepter'),
        el('button', { type: 'button', onclick: () => act(declineInvitation, invitation, 'Invitation refusée.') }, 'Refuser')))), status);
  }
  render();
  subscribe(render);
}
