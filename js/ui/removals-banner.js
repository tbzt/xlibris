// Supprimé ici hors ligne, modifié ailleurs entre-temps (S195) : le volume est revenu, et la question se pose sous l'en-tête.

import { deviceName } from '../device.js';
import { canEditLibrary, deleteItem, getDisputedRemovals, getItem, getStatus, keepDisputed, subscribe } from '../store.js';
import { volumeHref } from '../volume-link.js';
import { countOf } from '../words.js';
import { nameOf } from './conflict-block.js';
import { el } from './dom.js';

const SHOWN = 2; // au-delà, la page affichée serait repoussée trop bas

/** « avis, emplacement », ou rien si l'on ne saurait pas le nommer. */
function whatChanged(champs) {
  const named = [...new Set(champs.map((path) => (path.startsWith('avis.') ? 'Avis' : path.startsWith('lecture.') ? 'Lecture' : path === 'prets' ? 'Prêts' : path === 'etiquettes' ? 'Étiquettes' : nameOf(path))))].filter((name) => name !== 'Autre champ');
  return named.length ? ` (${named.slice(0, 3).join(', ').toLowerCase()})` : '';
}

export function mountRemovalsBanner(root) {
  const status = el('p', { role: 'status', className: 'note' });
  let shownKey = null;
  let all = false;

  function row(entry) {
    const { item, titre, depart, change } = entry;
    const where = change.par ? `sur ${deviceName(change.par)}` : 'ailleurs';
    return el('div', { className: 'invitation', role: 'group', 'aria-label': titre },
      el('p', {}, el('a', { href: volumeHref(item) }, titre || 'Sans titre'),
        ` : ${depart ? 'noté parti' : 'supprimé'} ici sans réseau, mais modifié entre-temps ${where}${whatChanged(change.champs)}. Il est encore dans la bibliothèque.`),
      el('div', { className: 'actions' },
        el('button', { type: 'button', className: 'primary', onclick: () => { keepDisputed(entry); status.textContent = `« ${titre} » gardé.`; render(); } }, 'Le garder'),
        el('button', { type: 'button', className: 'danger', onclick: () => { deleteItem(item); status.textContent = `« ${titre} » supprimé.`; render(); } }, 'Le supprimer quand même')));
  }

  function render() {
    // Supprimé depuis par quelqu'un d'autre : il n'y a plus de question.
    const entries = getStatus() === 'ready' && canEditLibrary() ? getDisputedRemovals().filter(({ item }) => getItem(item)) : [];
    const key = JSON.stringify([all, status.textContent, entries.map(({ item, change }) => [item, change])]);
    if (key === shownKey) return;
    shownKey = key;
    root.hidden = !entries.length && !status.textContent;
    root.replaceChildren(...entries.slice(0, all ? undefined : SHOWN).map(row),
      entries.length > SHOWN && !all ? el('p', { className: 'note' }, el('button', { type: 'button', className: 'link', onclick: () => { all = true; render(); } }, `Voir ${countOf(entries.length - SHOWN, 'autre volume', 'autres volumes')}`)) : '',
      status);
  }
  render();
  subscribe(render);
}
