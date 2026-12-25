// L'ex-libris dans la barre (S115) : toujours le vôtre, même dans la bibliothèque d'un autre ; une icône tant que le compte n'est
// pas ouvert. Décoratif : le lien est nommé par son texte, « Chez vous ».

import { getProfile, getStatus, subscribe } from '../store.js';
import { mark } from './plate.js';

export function mountHomeTab(link) {
  const icon = link.querySelector('.nav-icon');
  let shown = '';
  function render() {
    const profile = getStatus() === 'ready' ? getProfile() : null;
    const key = profile ? JSON.stringify([profile.motif, profile.couleur, profile.papier]) : '';
    if (key === shown) return;
    shown = key;
    link.querySelector('.exlibris')?.remove();
    if (profile) link.prepend(mark(profile));
    icon.toggleAttribute('hidden', Boolean(profile));
  }
  render();
  return subscribe(render);
}
