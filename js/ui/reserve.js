// La réserve dessinée (S135) : un curseur sur toute la collection. Glisser nomme le volume, relâcher y mène sur le mur.

import { titleWithTome } from '../issues.js';
import { reserveOf } from '../reserve.js';
import { countOf } from '../words.js';
import { el } from './dom.js';

const SVG = 'http://www.w3.org/2000/svg';
const shape = (name, attributes, ...children) => {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  node.append(...children);
  return node;
};
const LABEL_SHARE = .13; // une salle plus étroite n'a pas la place de son nom

/** onReach(item) : montrer ce volume sur le mur. */
export function reserveStrip(groups, { onReach, start = 0 }) {
  const { volumes, salles, traits } = reserveOf(groups);
  const total = volumes.length;
  const roomAt = (at) => salles.findLast(({ debut }) => debut <= at);
  const nameOf = ({ type, meta }) => titleWithTome(meta, type);
  const drawing = shape('svg', { viewBox: `0 0 ${total} 100`, preserveAspectRatio: 'none', 'aria-hidden': 'true' },
    ...traits.map(({ salle, d }) => shape('g', { 'data-salle': salle }, shape('path', { d }))));
  const says = el('output', { className: 'reserve-says', htmlFor: 'reserve' });
  const slider = el('input', { type: 'range', id: 'reserve', min: '0', max: String(total - 1), step: '1', value: String(Math.min(start, total - 1)) });
  const tell = () => {
    const at = Number(slider.value);
    const text = `${roomAt(at).nom}\u00a0: ${nameOf(volumes[at])}`;
    slider.setAttribute('aria-valuetext', text);
    return text;
  };
  const first = tell();
  says.textContent = start ? first : countOf(total, 'volume');
  slider.addEventListener('input', () => { says.textContent = tell(); });
  const go = () => onReach(volumes[Number(slider.value)], Number(slider.value));
  let typed = false; // au clavier, chaque flèche est un « change » : on n'y va qu'avec Entrée, sinon la page fuirait sous le curseur
  slider.addEventListener('pointerdown', () => { typed = false; });
  slider.addEventListener('keydown', ({ key }) => { typed = true; if (key === 'Enter') go(); });
  slider.addEventListener('change', () => { if (!typed) go(); });
  return el('div', { className: 'reserve', role: 'group', 'aria-label': 'La réserve' }, // pas une section : les salles alternent de côté d'après leur rang
    el('p', { className: 'reserve-head' }, el('label', { htmlFor: 'reserve' }, 'La réserve', el('span', { className: 'visually-hidden' }, ', Entrée pour aller au volume')), says),
    el('div', { className: 'reserve-rail' }, drawing, slider),
    el('p', { className: 'reserve-rooms', 'aria-hidden': 'true' }, ...salles.filter(({ nombre }) => nombre / total >= LABEL_SHARE).map(({ nom, debut, nombre }) => {
      const node = el('span', {}, nom);
      node.style.left = `${(debut / total) * 100}%`;
      node.style.maxWidth = `${(nombre / total) * 100}%`;
      return node;
    })));
}
