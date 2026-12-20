// Choix de la bibliothèque affichée, dans l'en-tête ; masqué tant qu'il n'y en a qu'une.

import { ROLE_LABELS } from '../libraries.js';
import { getLibraries, getLibrary, getStatus, getUser, selectLibrary, subscribe } from '../store.js';
import { el } from './dom.js';

export function mountLibraryPicker(root) {
  const select = el('select', { id: 'library-select', onchange: () => selectLibrary(select.value) });
  root.replaceChildren(el('label', { htmlFor: 'library-select', className: 'visually-hidden' }, 'Bibliothèque affichée'), select);
  let shownKey = '';

  function render() {
    const libraries = getStatus() === 'ready' ? getLibraries() : [];
    const uid = getUser()?.uid;
    const active = getLibrary()?.id ?? '';
    const key = JSON.stringify([active, libraries.map(({ id, nom, membres }) => [id, nom, membres?.[uid]])]);
    if (key === shownKey) return;
    shownKey = key;
    root.hidden = libraries.length < 2;
    select.replaceChildren(...libraries.map(({ id, nom, proprietaire, membres }) => el('option', { value: id },
      proprietaire === uid ? nom : `${nom} (${ROLE_LABELS[membres?.[uid]]?.toLowerCase() ?? 'partagée'})`)));
    select.value = active;
  }
  render();
  subscribe(render);
}
