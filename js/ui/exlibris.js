// Ex-libris dessiné (S78, S80) et son atelier.

import { FRAMES, LETTERINGS, MOTIF_FAMILIES, MOTIFS, ORNAMENTS, PAPERS, DEVICE_MAX, plateShapes, stampShapes } from '../exlibris.js';
import { suggestExlibris } from '../exlibris-ideas.js';
import { COLORS, PROFILE_NAME_MAX, cleanProfile, initials } from '../profile.js';
import { getExlibris, getItems, getProfile, saveExlibris, subscribe } from '../store.js';
import { el } from './dom.js';

const SVG = 'http://www.w3.org/2000/svg';
function draw(viewBox, className, shapes, color = null) {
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

/** Réglages : la vignette et le chemin de l'atelier. */
export function renderExlibrisEntry(root) {
  const render = () => root.replaceChildren(exlibris(getProfile()), el('p', {}, 'La marque collée dans vos livres. Elle ouvre votre bibliothèque et accompagne vos demandes d\'emprunt. ',
    el('a', { href: '#/ex-libris' }, 'Voir et composer')));
  render();
  return subscribe(render);
}

const face = (viewBox, shapes) => draw(viewBox, 'ex-face', shapes);
const FACES = {
  motif: (key) => face('0 0 24 24', [{ tag: 'path', attrs: { d: MOTIFS[key][1], class: 'ex-line', 'stroke-width': 1.4 } }]),
  cadre: (key) => face('0 0 240 320', FRAMES[key][1]().map((shape) => ({ ...shape, attrs: { ...shape.attrs, 'stroke-width': (shape.attrs['stroke-width'] ?? 1) * 2.5 } }))),
  ornement: (key) => (key === 'aucun' ? el('span', {}, 'Aucun') : face('-54 -14 108 28', [{ tag: 'path', attrs: { d: ORNAMENTS[key][1], class: 'ex-line', 'stroke-width': 1.8 } }])),
  lettrage: (key) => el('span', { className: `ex-sample ex-${key}` }, 'Aa'),
  couleur: (key) => el('span', { className: 'ex-dot', style: `background: var(--ex-${key})` }),
  papier: (key) => el('span', {}, PAPERS[key]),
};

/**
 * Atelier de la bibliothèque affichée. onChange(dessin) : aperçu ; onDone() : fermé, enregistré ou abandonné.
 */
export function exlibrisWorkshop({ onChange, onDone }) {
  let design = getExlibris();
  const status = el('p', { className: 'note', role: 'status' });
  const name = el('input', { id: 'exlibris-nom', maxLength: PROFILE_NAME_MAX, autocomplete: 'off', value: design.nom });
  const device = el('input', { id: 'exlibris-devise', maxLength: DEVICE_MAX, autocomplete: 'off', value: design.devise });

  const option = (field, key, label) => el('label', { title: label, className: `ex-option is-${field}` },
    el('input', { type: 'radio', className: 'visually-hidden', name: `exlibris-${field}`, value: String(key), checked: String(design[field]) === String(key), 'aria-label': label }), FACES[field](key));
  const group = (field, legend, entries, className = '') => el('fieldset', { className: `ex-choices ${className}`.trim() }, el('legend', {}, legend), ...entries.map(([key, label]) => option(field, key, label)));
  const labelled = (choices) => Object.entries(choices).map(([key, value]) => [key, [value].flat()[0]]);

  const form = el('form', { className: 'ex-workshop' });
  const read = () => {
    const picked = (field) => form.querySelector(`[name="exlibris-${field}"]:checked`)?.value;
    return cleanProfile({
      nom: name.value, devise: device.value, couleur: Number(picked('couleur')),
      ...Object.fromEntries(['motif', 'cadre', 'ornement', 'lettrage', 'papier'].map((field) => [field, picked(field)])),
    }, getExlibris().nom);
  };
  /** Pose un dessin proposé ; le nom et la devise restent. */
  const adopt = (dessin) => {
    for (const [field, value] of Object.entries(dessin)) {
      const input = [...form.querySelectorAll(`[name="exlibris-${field}"]`)].find((radio) => radio.value === String(value));
      if (input) input.checked = true;
    }
    changed();
  };
  const changed = () => {
    design = read();
    status.textContent = '';
    onChange(design);
  };
  const ideas = suggestExlibris(getItems());

  form.append(
    ideas.length ? el('div', { className: 'ex-ideas' }, el('h3', {}, 'D\'après votre bibliothèque'),
      el('div', { className: 'ex-idea-list' }, ...ideas.map(({ dessin, raison }) => el('button', { type: 'button', onclick: () => adopt(dessin) },
        bookplate({ ...dessin, nom: design.nom, devise: design.devise }), el('span', {}, raison))))) : '',
    el('div', { className: 'field' }, el('label', { htmlFor: name.id }, 'Nom'), name),
    el('div', { className: 'field' }, el('label', { htmlFor: device.id }, 'Devise (facultative)'), device),
    group('couleur', 'Couleur', COLORS.map((label, index) => [index, label])),
    group('papier', 'Papier', labelled(PAPERS)),
    el('div', { className: 'ex-motifs', role: 'group', 'aria-label': 'Motif' }, ...Object.entries(MOTIF_FAMILIES).map(([family, motifs]) => group('motif', family, labelled(motifs)))),
    group('cadre', 'Cadre', labelled(FRAMES)),
    group('ornement', 'Ornement', labelled(ORNAMENTS)),
    group('lettrage', 'Lettrage', labelled(LETTERINGS)),
    el('div', { className: 'ex-save' }, el('button', { className: 'primary' }, 'Enregistrer'), el('button', { type: 'button', onclick: () => onDone(false) }, 'Annuler'), status));
  form.addEventListener('input', changed);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const seen = await saveExlibris(read());
    onDone(true, seen ? 'Ex-libris enregistré.' : 'Ex-libris enregistré pour vous ; les autres membres ne le voient pas encore (règles Firebase à publier, ou appareil hors ligne).');
  });
  return form;
}
