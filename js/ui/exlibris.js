// Atelier de l'ex-libris (S80) ; le dessin est dans plate.js.

import { FRAMES, LETTERINGS, MOTIF_FAMILIES, MOTIFS, ORNAMENTS, PAPERS, DEVICE_MAX } from '../exlibris.js';
import { suggestExlibris } from '../exlibris-ideas.js';
import { COLORS, PROFILE_NAME_MAX, cleanProfile } from '../profile.js';
import { getExlibris, getItems, getProfile, saveExlibris, subscribe } from '../store.js';
import { el } from './dom.js';
import { bookplate, draw, exlibris } from './plate.js';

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
