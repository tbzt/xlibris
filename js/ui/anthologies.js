// Écran « Florilèges » (S66) : la liste, puis un florilège à lire, à composer et à mettre en ligne.
// « #/florileges » : tous ceux de la bibliothèque ; « #/florileges?id=… » : l'un d'eux.

import { titleWithTome } from '../issues.js';
import { localDay } from '../day.js';
import { INTRO_MAX, NAME_MAX, WORD_MAX, anthologyCover, anthologyItems, editAnthology, moveInAnthology, newAnthology, removeFromAnthology } from '../anthology.js';
import { buildAnthologyShowcase } from '../showcase.js';
import { coverRatio, createColorLookup, spineTitle } from '../spine.js';
import {
  anthologyShowcaseKey, deleteAnthology, getAnthologies, getAnthology, getItems, getLibrary, getShowcase, getSignature, getUser, newAnthologyId, revokeShowcase, saveAnthology, subscribe,
} from '../store.js';
import { salleOf } from '../style.js';
import { countOf } from '../words.js';
import { queueRecordOpen } from './collection.js';
import { coverImage, plate } from './cover.js';
import { el, icon } from './dom.js';
import { emptyPlace } from './empty.js';
import { signature } from './plate.js';
import { periodShelf } from './shelf-view.js';
import { createShowcasePanel } from './showcase.js';
import { offerUndo } from './undo.js';

const wideScreen = window.matchMedia('(min-width: 64rem)');
const phoneScreen = window.matchMedia('(max-width: 40rem)');
const faceCount = () => (wideScreen.matches ? 5 : phoneScreen.matches ? 3 : 1); // couvertures montrées dans la liste (S148, S149)
const now = () => new Date().toISOString();
const hrefOf = (id) => `#/florileges?id=${encodeURIComponent(id)}`;
const askedId = () => new URLSearchParams(location.hash.split('?')[1] ?? '').get('id');
const titleOf = ({ type, meta }) => titleWithTome(meta, type);

function faceOf(item, colorOf) {
  const node = coverImage(item, { className: 'strip-cover', loading: 'lazy' }) ?? plate('strip-cover', colorOf(item), spineTitle(item));
  node.style.setProperty('--ratio', coverRatio(item));
  return node;
}

function renderIndex(root) {
  const problem = el('p', { role: 'status' });
  const name = el('input', { id: 'anthology-new', maxLength: NAME_MAX, autocomplete: 'off', placeholder: 'Pour découvrir le jeu de rôle…' });
  const form = el('form', { className: 'field anthology-new', onsubmit: (event) => {
    event.preventDefault();
    try {
      const anthology = { ...newAnthology(getLibrary().id, name.value, [], now()), id: newAnthologyId() };
      saveAnthology(anthology);
      location.hash = hrefOf(anthology.id);
    } catch (error) {
      problem.textContent = error.message;
    }
  } }, el('label', { htmlFor: name.id }, 'Nouveau florilège'), el('div', { className: 'field-row' }, name, el('button', {}, 'Créer')));
  const list = el('div');
  function render() {
    const items = getItems();
    const colorOf = createColorLookup(items);
    const all = getAnthologies();
    list.replaceChildren(all.length ? el('ul', { className: 'anthology-index' }, ...all.map((anthology) => {
      const cover = anthologyCover(anthology, items);
      const volumes = anthologyItems(anthology, items);
      const faces = cover ? [cover, ...volumes.filter(({ id }) => id !== cover.id)].slice(0, faceCount()) : [];
      return el('li', cover ? { 'data-salle': salleOf(cover.type) } : {}, el('a', { href: hrefOf(anthology.id) }, faces.length ? el('span', { className: 'anthology-faces' }, ...faces.map((item) => faceOf(item, colorOf))) : '',
        el('div', {}, el('h2', {}, anthology.titre), el('p', { className: 'note' }, `${countOf(volumes.length, 'volume', 'volumes', { none: 'Vide' })}${getShowcase(anthologyShowcaseKey(anthology.id)) ? ' · en ligne' : ''}`))));
    })) : emptyPlace('Aucun florilège pour l\'instant.', { label: 'Florilèges', same: true }));
  }
  const shown = () => (wideScreen.matches ? [form, problem, list] : [list, form, problem]); // en grand, « Nouveau florilège » est à côté du titre
  const compose = () => root.replaceChildren(el('h1', {}, 'Florilèges'),
    el('p', { className: 'anthology-about' }, 'Des volumes de tous rayons réunis à la main, avec un titre, un ordre et un mot sur chacun. Une étiquette classe, un filtre se remplit tout seul ; un florilège se compose.'),
    ...shown());
  const recompose = () => { compose(); render(); };
  recompose();
  const screens = [wideScreen, phoneScreen];
  for (const screen of screens) screen.addEventListener('change', recompose);
  const stop = subscribe(render);
  return () => { for (const screen of screens) screen.removeEventListener('change', recompose); stop(); };
}

export function renderAnthologies(root) {
  const id = askedId();
  if (!id) return renderIndex(root);
  let editing = getAnthology(id)?.volumes.length === 0;
  let sharing = false;
  let shownKey = '';
  const owner = getLibrary()?.proprietaire === getUser()?.uid;
  const key = anthologyShowcaseKey(id);
  const panel = createShowcasePanel({
    key,
    build: (signature) => buildAnthologyShowcase(getAnthology(id), getItems(), localDay(), signature),
    changed: 'Ce florilège a changé depuis : la page publique montre encore l\'ancienne version.',
  });

  /** Enregistre un changement, annulable si text est donné. */
  function change(make, text) {
    const before = getAnthology(id);
    const after = make(before);
    if (after === before) return;
    saveAnthology(after);
    if (text) offerUndo(text, () => saveAnthology(before));
  }

  function remove() {
    const before = getAnthology(id);
    if (getShowcase(key)) {
      sharing = true;
      render(true);
      root.querySelector('.anthology-status').textContent = 'Fermez d\'abord sa vitrine, plus bas : son adresse resterait ouverte.';
      return;
    }
    deleteAnthology(id);
    location.hash = '#/florileges';
    offerUndo(`Florilège « ${before.titre} » supprimé ; ses volumes restent dans la bibliothèque.`, () => saveAnthology(before));
  }

  function headForm(anthology) {
    const title = el('input', { id: 'anthology-title', value: anthology.titre, maxLength: NAME_MAX, autocomplete: 'off' });
    const intro = el('textarea', { id: 'anthology-intro', rows: 4, maxLength: INTRO_MAX, value: anthology.presentation ?? '' });
    const problem = el('p', { role: 'status' });
    // Enregistré en quittant le champ : pas de bouton à chercher, et rien n'est perdu.
    const save = (changes) => {
      try {
        change((current) => editAnthology(current, changes, now()));
        problem.textContent = '';
      } catch (error) {
        problem.textContent = error.message;
      }
    };
    title.addEventListener('change', () => save({ titre: title.value }));
    intro.addEventListener('change', () => save({ presentation: intro.value }));
    return el('div', { className: 'anthology-form' },
      el('div', { className: 'field' }, el('label', { htmlFor: title.id }, 'Titre'), title),
      el('div', { className: 'field' }, el('label', { htmlFor: intro.id }, 'Présentation'), intro), problem);
  }

  function row(item, index, shown, anthology, colorOf) {
    const mot = anthology.mots?.[item.id] ?? '';
    const about = [item.meta.auteurs?.join(', '), item.meta.editeur, item.meta.annee].filter(Boolean).join(' · ');
    const visible = shown.map((other) => other.id);
    const tools = () => {
      const word = el('textarea', { id: `word-${item.id}`, rows: 2, maxLength: WORD_MAX, value: mot, placeholder: 'Un mot sur ce volume (facultatif)', 'aria-label': `Un mot sur ${titleOf(item)}` });
      word.addEventListener('change', () => change((current) => editAnthology(current, { mots: { [item.id]: word.value } }, now())));
      const move = (step, name, label) => el('button', {
        type: 'button', id: `${name}-${item.id}`, 'aria-label': `${label} : ${titleOf(item)}`, title: label, disabled: !visible[index + step],
        onclick: () => change((current) => moveInAnthology(current, item.id, step, visible, now())),
      }, icon(name));
      const cover = anthologyCover(anthology, getItems())?.id === item.id;
      return el('div', { className: 'anthology-tools' }, word, move(-1, 'up', 'Monter'), move(1, 'down', 'Descendre'),
        el('button', { type: 'button', id: `cover-${item.id}`, 'aria-pressed': String(cover), onclick: () => change((current) => editAnthology(current, { couverture: item.id }, now())) }, 'En couverture'),
        el('button', { type: 'button', className: 'link', 'aria-label': `Retirer : ${titleOf(item)}`, onclick: () => change((current) => removeFromAnthology(current, [item.id], now()), `${titleOf(item)} : retiré du florilège.`) }, 'Retirer'));
    };
    return el('li', {}, el('div', {}, faceOf(item, colorOf)),
      el('div', {}, el('h3', {}, el('a', { href: '#/', onclick: () => queueRecordOpen(item.id) }, titleOf(item))),
        item.meta.sousTitre ? el('p', {}, item.meta.sousTitre) : '', about ? el('p', { className: 'note' }, about) : '',
        mot && !editing ? el('p', { className: 'anthology-word' }, mot) : ''),
      editing ? tools() : '');
  }

  function render(force = false) {
    const anthology = getAnthology(id);
    const back = el('p', { className: 'range-back' }, el('a', { href: '#/florileges' }, icon('previous'), 'Tous les florilèges'));
    if (!anthology) {
      root.replaceChildren(back, el('h1', {}, 'Florilège introuvable'), el('p', {}, 'Il a été supprimé, ou il vient d\'une autre bibliothèque.'));
      return;
    }
    const items = getItems();
    const shown = anthologyItems(anthology, items);
    const next = JSON.stringify([editing, sharing, getSignature(), getShowcase(key)?.id, anthology, shown.map((item) => [item.meta, item.manuel?.photoCouverture])]);
    if (next !== shownKey || force) {
      shownKey = next;
      const focused = root.contains(document.activeElement) ? document.activeElement : null;
      const place = focused?.id;
      const colorOf = createColorLookup(items);
      root.replaceChildren(el('div', { className: 'range-page anthology-sheet', ...(shown.length ? { 'data-salle': salleOf((anthologyCover(anthology, items) ?? shown[0]).type) } : {}) }, el('header', { className: 'anthology-head' }, back,
        el('h1', { tabIndex: -1 }, anthology.titre),
        editing ? headForm(anthology) : anthology.presentation ? el('p', { className: 'anthology-intro' }, anthology.presentation) : '',
        shown.length && !editing ? periodShelf([{ name: 'Dans l\'ordre', items: shown }], { colorOf, hrefOf: () => '#/', onPick: queueRecordOpen }, anthology.titre) : '',
        el('div', { className: 'actions' },
          el('button', { type: 'button', id: 'anthology-edit', className: editing ? 'primary' : '', onclick: () => { editing = !editing; render(); } }, editing ? 'Terminé' : 'Composer'),
          owner && shown.length ? el('button', { type: 'button', id: 'anthology-share', 'aria-expanded': String(sharing), onclick: () => { sharing = !sharing; render(); } }, getShowcase(key) ? 'Vitrine en ligne' : 'Montrer par un lien') : '',
          editing ? el('button', { type: 'button', className: 'danger', onclick: remove }, 'Supprimer le florilège') : ''),
        el('p', { className: 'anthology-status', role: 'status' })),
        shown.length ? el('ol', { className: 'anthology-list' }, ...shown.map((item, index) => row(item, index, shown, anthology, colorOf)))
          : emptyPlace('Il est vide.', { label: 'Volumes', same: true }, el('p', {}, 'Dans la ', el('a', { href: '#/' }, 'Collection'), ', maintenez l\'appui sur un volume (ou « Prendre en main »), prenez-en d\'autres, puis posez-les sur « Florilège ».')),
        shown.length && !editing ? signature(getSignature()) : '',
        sharing && owner ? el('section', { 'aria-labelledby': 'anthology-online' }, el('h2', { id: 'anthology-online' }, 'Vitrine'),
          el('p', {}, 'Une page lisible sans compte par toute personne qui en a l\'adresse : titre, présentation, et pour chaque volume sa couverture (sauf vos photos), son titre, ses auteurices, son éditeur, son année et votre mot. Elle ne dit pas ce que vous possédez.'),
          panel.live, panel.actions, el('h3', {}, 'Aperçu de la page publique'), panel.preview) : ''));
      if (place) document.getElementById(place)?.focus({ preventScroll: true });
    }
    if (sharing && !panel.busy()) panel.refresh();
  }

  render();
  return subscribe(() => {
    // Un mot en cours de saisie n'est pas redessiné sous le doigt.
    if (document.activeElement?.tagName === 'TEXTAREA' && root.contains(document.activeElement) && document.activeElement.value !== document.activeElement.defaultValue) return;
    render();
  });
}
