// Une médaille de trophée (S107 ; S197 : bronze, argent, or) : un disque de métal, un filet par palier, le motif gravé au centre. Le métal
// est aussi écrit en toutes lettres là où la médaille est expliquée.

import { MOTIFS } from '../exlibris.js';
import { LEVEL_NAMES, MEDAL_MOTIFS, TROPHIES, cleanTrophies, closestStep, progress, trophyOf } from '../trophies.js';
import { getItems, getLibraryReader, getSeriesTotals, getTrophies } from '../store.js';
import { el } from './dom.js';
import { draw } from './plate.js';
import { kindsHere } from './trophy-watch.js';

const RINGS = [44, 40, 36]; // un filet par palier

export function medal(id, niveau) {
  return draw('0 0 100 100', `medal is-level-${niveau}`, [
    { tag: 'circle', attrs: { cx: 50, cy: 50, r: 48, class: 'medal-ground' } },
    ...RINGS.slice(0, niveau).map((r) => ({ tag: 'circle', attrs: { cx: 50, cy: 50, r, class: 'medal-ring' } })),
    { tag: 'path', attrs: { d: MOTIFS[MEDAL_MOTIFS[id]][1], class: 'medal-motif', transform: 'translate(26 26) scale(2)' } },
  ]);
}

export const trophyHref = (id) => `#/trophees?id=${id}`;
export const stepSentence = ({ valeur, cible, palier }) => `${valeur.toLocaleString('fr')} sur ${cible.toLocaleString('fr')} pour le ${['', 'premier', 'deuxième', 'troisième'][palier]} palier`;

/** La rangée du Colophon (S197) : ses médailles, chacune ouvre la sienne, et le palier le plus proche. '' sans trophée, ou si l'on lit les lectures d'une autre personne. */
export function medalRow() {
  const { obtenus } = cleanTrophies(getTrophies());
  const won = TROPHIES.filter(({ id }) => obtenus[id]);
  if (!won.length || getLibraryReader().id !== '') return '';
  const next = closestStep(progress(getItems(), getSeriesTotals()), obtenus, kindsHere());
  return el('section', { className: 'medal-row', 'aria-label': 'Trophées' },
    el('ul', {}, ...won.map(({ id, nom }) => el('li', {}, el('a', { href: trophyHref(id), title: nom, 'aria-label': `${nom}, ${LEVEL_NAMES[obtenus[id].niveau].toLowerCase()}` }, medal(id, obtenus[id].niveau))))),
    next ? el('p', {}, 'Le plus proche : ', el('a', { href: trophyHref(next.id) }, trophyOf(next.id).nom), `, ${stepSentence(next)}`) : '');
}
