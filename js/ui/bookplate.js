// Pages qui s'ouvrent sur un ex-libris (S80, S115) : le vôtre, où mène l'en-tête du menu ; et la page de garde d'une autre
// bibliothèque affichée. La même mise en page, le même atelier.

import { categoryOf } from '../catalog.js';
import { mainLibraryId } from '../libraries.js';
import { getExlibris, getItems, getLibraries, getLibrary, getProfile, getUser, ownsLibrary, saveProfile, selectLibrary, subscribe } from '../store.js';
import { countOf } from '../words.js';
import { el } from './dom.js';
import { exlibrisWorkshop } from './exlibris.js';
import { mountGuardian } from './guardian.js';
import { shelves } from './home-menu.js';
import { bookplate, bookplateText } from './plate.js';

/** « 412 volumes : 141 jeux de rôle, 120 bandes dessinées, 96 romans et 55 autres. » */
function contents(items) {
  const owned = items.filter(({ possession }) => possession === 'possede');
  if (!owned.length) return 'Les rayonnages attendent leur premier volume.';
  const counts = new Map();
  for (const item of owned) {
    const { label, plural } = categoryOf(item);
    const entry = counts.get(label) ?? { label, plural, count: 0 };
    counts.set(label, { ...entry, count: entry.count + 1 });
  }
  const all = [...counts.values()].sort((a, b) => b.count - a.count);
  const lower = (text) => (/^[A-Z]{2}/.test(text) ? text : text.charAt(0).toLocaleLowerCase('fr') + text.slice(1));
  const parts = all.slice(0, 3).map(({ label, plural, count }) => countOf(count, lower(label), lower(plural)));
  const rest = all.slice(3).reduce((sum, { count }) => sum + count, 0);
  if (rest) parts.push(countOf(rest, 'autre'));
  return `${countOf(owned.length, 'volume')}\u00a0: ${parts.join(', ').replace(/, ([^,]*)$/, ' et $1')}.`;
}

/** Un ex-libris en grand, et ce que describe() met à côté ; « Composer » ouvre l'atelier, qui garde ce qui est en cours. */
function platePage(root, describe) {
  let editing = false;
  let message = '';
  let shown = '';
  const figure = el('figure', { className: 'plate-figure' });
  const show = (design) => figure.replaceChildren(bookplate(design), el('figcaption', { className: 'visually-hidden' }, bookplateText(design)));

  function render() {
    if (editing) return;
    const { design, save, side } = describe();
    const compose = el('button', { type: 'button', className: 'plate-compose', onclick: () => {
      editing = true;
      message = '';
      const workshop = exlibrisWorkshop({ design, save, onChange: show, onDone: (saved, text = '') => {
        editing = false;
        shown = '';
        message = text;
        render();
        root.querySelector('.plate-compose')?.focus();
      } });
      root.querySelector('.plate-side').replaceChildren(workshop);
      root.querySelector('.bookplate-page').classList.add('is-editing');
      workshop.querySelector('button, input').focus({ preventScroll: true });
    } }, 'Composer mon ex-libris');
    const page = el('div', { className: 'plate-side' }, ...side(compose, el('p', { className: 'note', role: 'status' }, message)));
    const key = JSON.stringify(design) + page.outerHTML;
    if (key === shown) return; // rien de neuf : ni focus perdu, ni volet refermé
    shown = key;
    show(design);
    root.replaceChildren(el('div', { className: 'bookplate-page' }, figure, page));
  }
  render();
  return subscribe(render);
}

/** Page de garde de la bibliothèque affichée, quand ce n'est pas la vôtre (la vôtre : renderHome). */
export function renderBookplate(root) {
  if (getLibrary()?.id === mainLibraryId(getUser()?.uid)) { // ancienne adresse, liens « composez votre ex-libris »
    location.replace('#/chez-vous');
    return null;
  }
  return platePage(root, () => {
    const library = getLibrary();
    const mine = ownsLibrary(library);
    const main = getLibraries().find(({ id }) => id === mainLibraryId(getUser()?.uid));
    return {
      design: getExlibris(),
      side: (compose, status) => [
        el('h1', {}, library?.nom ?? 'Ex-libris'),
        el('p', {}, contents(getItems())),
        el('div', { className: 'actions' }, el('a', { className: 'button primary', href: '#/' }, 'Entrer dans la bibliothèque'), mine ? compose : '',
          main ? el('button', { type: 'button', onclick: () => selectLibrary(main.id) }, 'Voir la mienne') : ''),
        status,
        shelves('Sommaire', { labels: mine }),
      ],
    };
  });
}

/** Votre ex-libris (S115, S116), toujours le vôtre : en grand, et l'atelier ; dessous, le gardien. Le reste est dans le menu, en haut à gauche. */
export function renderHome(root) {
  const plate = el('div');
  const guardian = el('section', { className: 'guardian', 'aria-labelledby': 'guardian-title', hidden: true });
  root.replaceChildren(plate, guardian); // à part : l'ex-libris se redessine sans toucher au nom qu'on est en train d'écrire
  const stops = [homePlate(plate), mountGuardian(guardian)];
  if (location.hash.endsWith('?gardien')) setTimeout(() => { // « Le rencontrer » : on arrive devant lui, une fois l'écran affiché
    guardian.scrollIntoView({ block: 'start', behavior: 'instant' });
    guardian.querySelector('h2')?.focus({ preventScroll: true });
  });
  return () => stops.forEach((stop) => stop());
}
function homePlate(root) {
  return platePage(root, () => {
    const design = getProfile();
    const isMain = getLibrary()?.id === mainLibraryId(getUser()?.uid);
    return {
      design,
      save: saveProfile,
      side: (compose, status) => [
        el('h1', {}, design.nom || 'Votre ex-libris'),
        design.devise ? el('p', { className: 'home-name' }, `« ${design.devise} »`) : '',
        isMain ? el('p', {}, contents(getItems())) : '',
        el('div', { className: 'actions' }, compose, el('a', { className: 'button', href: '#/etiquettes' }, 'Étiquettes à imprimer')), status,
      ],
    };
  });
}
