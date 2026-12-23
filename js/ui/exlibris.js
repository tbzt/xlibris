// Ex-libris dessiné (S78) et son atelier dans les Réglages.

import { COLORS, MOTIFS, PROFILE_NAME_MAX, cleanProfile, initials } from '../profile.js';
import { getProfile, getStatus, saveProfile, subscribe } from '../store.js';
import { el } from './dom.js';

const SVG = 'http://www.w3.org/2000/svg';
function shape(tag, attributes, text = '') {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.textContent = text;
  return node;
}

/** Vignette de l'ex-libris. Décorative : le nom est toujours écrit à côté. */
export function exlibris(profile, className = '') {
  const { nom, motif, couleur } = cleanProfile(profile);
  const node = shape('svg', { viewBox: '0 0 40 52', class: `exlibris ${className}`.trim(), 'aria-hidden': 'true', focusable: 'false', style: `--ex: var(--ex-${couleur})` });
  const drawing = shape('g', { transform: 'translate(6.5 6) scale(1.125)', class: 'exlibris-line' });
  drawing.append(shape('path', { d: MOTIFS[motif][1] }));
  node.append(shape('rect', { width: 40, height: 52, class: 'exlibris-ground' }), shape('rect', { x: 2.5, y: 2.5, width: 35, height: 47, class: 'exlibris-frame' }),
    drawing, shape('text', { x: 20, y: 45, 'text-anchor': 'middle', class: 'exlibris-name' }, initials(nom)));
  return node;
}

/** Atelier (Réglages) : nom, motif, couleur, avec l'aperçu. Retourne la fonction qui le détache. */
export function renderExlibrisEditor(root) {
  let draft = null; // choix en cours, pas encore enregistrés
  const preview = el('div', { className: 'exlibris-preview' });
  const status = el('p', { className: 'note', role: 'status' });
  const name = el('input', { id: 'exlibris-nom', maxLength: PROFILE_NAME_MAX, autocomplete: 'off' });
  const radios = (field, entries, face) => el('fieldset', { className: 'exlibris-choices' }, el('legend', {}, field === 'motif' ? 'Motif' : 'Couleur'),
    ...entries.map(([value, label]) => el('label', { title: label },
      el('input', { type: 'radio', className: 'visually-hidden', name: `exlibris-${field}`, value: String(value), 'aria-label': label }), face(value))));
  const motifs = radios('motif', Object.entries(MOTIFS).map(([key, [label]]) => [key, label]), (key) => {
    const node = shape('svg', { viewBox: '0 0 24 24', class: 'exlibris-line', 'aria-hidden': 'true' });
    node.append(shape('path', { d: MOTIFS[key][1] }));
    return node;
  });
  const colors = radios('couleur', COLORS.map((label, index) => [index, label]), (index) => el('span', { className: 'exlibris-dot', style: `background: var(--ex-${index})` }));
  const form = el('form', { className: 'exlibris-editor' }, preview,
    el('div', {}, el('div', { className: 'field' }, el('label', { htmlFor: name.id }, 'Nom montré aux autres'), name), motifs, colors,
      el('div', { className: 'actions' }, el('button', { className: 'primary' }, 'Enregistrer')), status));

  function show(profile) {
    if (document.activeElement !== name) name.value = profile.nom;
    for (const input of form.querySelectorAll('input[type="radio"]')) input.checked = input.value === String(input.name === 'exlibris-motif' ? profile.motif : profile.couleur);
    preview.replaceChildren(exlibris(profile, 'is-large'));
  }
  const read = () => cleanProfile({
    nom: name.value, motif: form.querySelector('[name="exlibris-motif"]:checked')?.value, couleur: Number(form.querySelector('[name="exlibris-couleur"]:checked')?.value),
  }, getProfile().nom);
  form.addEventListener('input', () => {
    draft = read();
    preview.replaceChildren(exlibris(draft, 'is-large'));
    status.textContent = '';
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const next = read();
    draft = null;
    const everywhere = await saveProfile(next);
    status.textContent = everywhere ? 'Ex-libris enregistré.' : 'Ex-libris enregistré pour vous ; les autres membres ne le voient pas encore (règles Firebase à publier, ou appareil hors ligne).';
  });
  root.replaceChildren(el('p', { className: 'note' }, 'La marque collée dans vos livres : elle accompagne vos demandes d\'emprunt. Les membres de vos bibliothèques la voient avec votre nom.'), form);
  const render = () => { if (getStatus() === 'ready' && !draft) show(getProfile()); };
  render();
  return subscribe(render);
}
