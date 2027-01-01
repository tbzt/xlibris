// Une médaille de trophée (S107 ; S197 : bronze, argent, or) : un disque de métal, un filet par palier, le motif gravé au centre. Le métal
// est aussi écrit en toutes lettres là où la médaille est expliquée.

import { MOTIFS } from '../exlibris.js';
import { MEDAL_MOTIFS, METALS, TROPHIES, cleanTrophies, closestStep, progress, trophyOf } from '../trophies.js';
import { getItems, getLibraryReader, getSeriesTotals, getTrophies } from '../store.js';
import { countOf } from '../words.js';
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

const FOR_METAL = ['', 'le bronze', 'l\'argent', 'l\'or'];

/** Les trophées en tête du Colophon (S197, S199) : leur nombre, les médailles sur une ligne, l'or d'abord, et la jauge du palier le plus proche. '' sans trophée, ou si l'on lit les lectures d'une autre personne. */
export function medalRow() {
  const { obtenus } = cleanTrophies(getTrophies());
  const won = TROPHIES.filter(({ id }) => obtenus[id]).sort((a, b) => obtenus[b.id].niveau - obtenus[a.id].niveau);
  if (!won.length || getLibraryReader().id !== '') return '';
  const next = closestStep(progress(getItems(), getSeriesTotals()), obtenus, kindsHere());
  return el('section', { className: 'medal-row', 'aria-labelledby': 'medal-row-title' },
    el('h2', { id: 'medal-row-title' }, el('a', { href: '#/trophees' }, countOf(won.length, 'trophée'))),
    el('ul', {}, ...won.map(({ id, nom }) => el('li', {}, el('a', { href: trophyHref(id), title: nom, 'aria-label': `${nom}, ${METALS[obtenus[id].niveau].toLowerCase()}` }, medal(id, obtenus[id].niveau))))),
    next ? el('a', { className: 'medal-next', href: trophyHref(next.id) },
      el('span', {}, el('strong', {}, trophyOf(next.id).nom), ` ${next.valeur.toLocaleString('fr')} sur ${next.cible.toLocaleString('fr')} pour ${FOR_METAL[next.palier]}`),
      el('progress', { max: next.cible, value: next.valeur, 'aria-hidden': 'true' })) : '');
}
