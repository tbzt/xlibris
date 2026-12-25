// Ex-libris posé dans un SVG (S78, S80). Sans accès au store : la page publique des vitrines s'en sert aussi (S81).

import { FRAMES, MOTIFS, plateShapes, stampShapes } from '../exlibris.js';
import { COLORS, cleanProfile, initials } from '../profile.js';
import { el } from './dom.js';

const SVG = 'http://www.w3.org/2000/svg';
/** SVG décoratif d'une liste de formes ; color : rang dans COLORS. */
export function draw(viewBox, className, shapes, color = null) {
  const node = document.createElementNS(SVG, 'svg');
  node.setAttribute('viewBox', viewBox);
  node.setAttribute('class', className);
  node.setAttribute('aria-hidden', 'true');
  node.setAttribute('focusable', 'false');
  if (color != null) node.style.setProperty('--ex', `var(--ex-${color})`);
  for (const { tag, attrs, text } of shapes) {
    const child = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attrs)) child.setAttribute(name, value);
    if (text) child.textContent = text;
    node.append(child);
  }
  return node;
}

/** Petite vignette : motif et initiales. Décorative : le nom est toujours écrit à côté. */
export function exlibris(profile, className = '') {
  const design = cleanProfile(profile);
  return draw('0 0 40 52', `exlibris is-${design.papier} ${className}`.trim(), stampShapes(design, initials(design.nom)), design.couleur);
}
/** Le motif seul sur son papier (S115), pour les très petites tailles où cadre et initiales se brouillent. */
export function mark(profile) {
  const { motif, papier, couleur } = cleanProfile(profile);
  return draw('0 0 30 36', `exlibris mark is-${papier}`, [
    { tag: 'rect', attrs: { class: 'ex-ground', width: 30, height: 36 } },
    { tag: 'path', attrs: { class: 'ex-line', d: MOTIFS[motif][1], transform: 'translate(3 6)', 'stroke-width': 2 } },
  ], couleur);
}
/** Vignette entière, telle qu'on la collerait dans un livre. */
export function bookplate(profile, className = '') {
  const design = cleanProfile(profile);
  return draw('0 0 240 320', `bookplate is-${design.papier} ${className}`.trim(), plateShapes(design), design.couleur);
}
/** La vignette dite en mots, pour qui ne la voit pas. */
export function bookplateText(profile) {
  const { nom, motif, couleur, cadre, devise } = cleanProfile(profile);
  return `Ex-libris de ${nom || 'la bibliothèque'} : ${MOTIFS[motif][0].toLowerCase()}, cadre ${FRAMES[cadre][0].toLowerCase()}, ${COLORS[couleur].toLowerCase()}${devise ? `, « ${devise} »` : ''}`;
}

/** Signature au bas d'une page (S81) : la vignette, et sa description pour qui ne la voit pas. '' sans ex-libris composé. */
export const signature = (profile, className = '') => (profile ? el('figure', { className: `signature ${className}`.trim() }, bookplate(profile),
  el('figcaption', { className: 'visually-hidden' }, bookplateText(profile))) : '');
