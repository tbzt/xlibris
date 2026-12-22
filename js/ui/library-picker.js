// Choix de la bibliothèque affichée ; masqué tant qu'il n'y en a qu'une. S65 : sur téléphone, il tient lieu de titre dans
// l'en-tête, et ouvre la ligne des raccourcis dans la Collection : plus de rangée à lui.

import { ROLE_LABELS } from '../libraries.js';
import { getLibraries, getLibrary, getStatus, getUser, selectLibrary, subscribe } from '../store.js';
import { el } from './dom.js';

/** id : un par endroit. Retourne la fonction qui le détache du store. */
export function mountLibraryPicker(root, id = 'library-select') {
  const select = el('select', { id, onchange: () => selectLibrary(select.value) });
  root.replaceChildren(el('label', { htmlFor: id, className: 'visually-hidden' }, 'Bibliothèque affichée'), select);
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
  return subscribe(render);
}
