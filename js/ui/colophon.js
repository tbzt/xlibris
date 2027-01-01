// Le Colophon (S145) : dans un livre, la notice finale qui dit comment, où et quand il a été fait. Ici, la vie de la bibliothèque : le Récit
// (js/ui/life.js) et les Chiffres (js/ui/stats.js, l'ancien Bilan, entier). L'adresse reste « #/bilan » : les liens gardés tiennent.

import { ME } from '../readers.js';
import { getItems, getLibraryReader, getReaders, subscribe } from '../store.js';
import { isTellable } from '../threads.js';
import { el } from './dom.js';
import { currentStory, renderLife } from './life.js';
import { medalRow } from './medal.js';
import { renderStats } from './stats.js';

const TABS = { recit: 'Récit', chiffres: 'Chiffres' };
let chosen = null; // onglet choisi pendant cette visite
let lifeReader = null; // personne dont on lit le Récit

export function renderColophon(root) {
  const asked = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const forced = asked.has('annee') ? 'chiffres' : null;
  const own = getLibraryReader().id;
  if (![ME, own, ...getReaders().personnes.map(({ id }) => id)].includes(lifeReader)) lifeReader = null;
  const reader = () => lifeReader ?? own;
  let decided = false; // la collection était là quand l'onglet a été choisi d'office
  const pick = () => {
    if (forced ?? chosen) { decided = true; return forced ?? chosen; }
    decided = getItems().length > 0;
    return decided && isTellable(currentStory({ reader: own })) ? 'recit' : 'chiffres';
  };
  let tab = pick();
  let stop = () => {};
  const buttons = Object.entries(TABS).map(([value, label]) => el('button', { type: 'button', 'data-tab': value, onclick: () => { chosen = value; decided = true; tab = value; show(); } }, label));
  const people = el('div', { className: 'choices segmented', role: 'group', 'aria-label': 'Récit de' });
  const panel = el('div', { className: 'colophon-panel' });
  const medals = el('div', {}, medalRow()); // S197
  root.replaceChildren(el('h1', {}, 'Colophon'), medals, el('div', { className: 'choices segmented colophon-tabs', role: 'group', 'aria-label': 'Vue' }, ...buttons), people, panel);

  /** Les personnes peuvent arriver du réseau après l'ouverture. */
  let shownPeople = null;
  function showPeople() {
    const { personnes } = getReaders();
    const state = JSON.stringify([tab, reader(), personnes]);
    if (state === shownPeople) return;
    shownPeople = state;
    people.hidden = tab !== 'recit' || !personnes.length;
    people.replaceChildren(...[{ id: ME, nom: 'Moi' }, ...personnes].map(({ id, nom }) => el('button', { type: 'button', 'aria-pressed': String(id === reader()), 'data-reader': id, onclick: () => { lifeReader = id; show(); people.querySelector(`[data-reader="${id}"]`)?.focus(); } }, nom)));
  }

  function show() {
    stop();
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.tab === tab));
    showPeople();
    stop = (tab === 'recit' ? renderLife(panel, { reader: reader(), collection: reader() === own }) : renderStats(panel)) ?? (() => {});
  }
  show();
  const unsubscribe = subscribe(() => {
    showPeople();
    if (!medals.contains(document.activeElement)) medals.replaceChildren(medalRow());
    if (decided) return;
    const next = pick();
    if (next !== tab) { tab = next; show(); }
  });
  return () => { unsubscribe(); stop(); };
}
