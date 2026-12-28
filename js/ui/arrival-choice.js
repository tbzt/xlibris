// « Déjà sur l'étagère » ou « Vient d'arriver » (S141, docs/brief-recit.md § 4) : réglé une fois en rentrant de la librairie, gardé d'un
// volume à l'autre jusqu'au soir, puis revenu à « Déjà sur l'étagère » : mieux vaut une arrivée sans date qu'une fausse.
//
// Le choix montré est celui de l'objet ouvert, s'il y en a un ; sinon celui du prochain.

import { localDay } from '../day.js';
import { el } from './dom.js';

const KEY = 'bibliotheque.arrivee'; // jour où « Vient d'arriver » a été choisi, sur cet appareil

export function isArriving() {
  try {
    return localStorage.getItem(KEY) === localDay();
  } catch {
    return false;
  }
}
function setArriving(on) {
  try {
    if (on) localStorage.setItem(KEY, localDay());
    else localStorage.removeItem(KEY);
  } catch { /* stockage refusé : le choix reste « Déjà sur l'étagère » */ }
}

const CHOICES = [[false, 'Déjà sur l\'étagère'], [true, 'Vient d\'arriver']];

/** entry() : l'objet ouvert, ou null ; onEntry(arrive) : son choix change. Retourne { node, show, arriving }. */
export function mountArrivalChoice({ entry, onEntry }) {
  const arriving = () => {
    const open = entry();
    return open ? open.arrive === true : isArriving();
  };
  const buttons = CHOICES.map(([value, label]) => el('button', { type: 'button', onclick: () => {
    const open = entry();
    if (!open || localDay(open.ajoute) === localDay()) setArriving(value); // un objet d'un autre jour ne règle que lui
    if (open) onEntry(value);
    show();
  } }, label));
  const show = () => buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(CHOICES[index][0] === arriving())));
  const node = el('div', { className: 'choices segmented arrival-choice', role: 'group', 'aria-label': 'Ce volume' }, ...buttons);
  show();
  return { node, show, arriving };
}
