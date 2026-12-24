// Page de garde de la bibliothèque affichée (S80) : son ex-libris en grand, l'atelier de son propriétaire, et des étiquettes à
// imprimer pour les coller dans de vrais livres.

import { seriesDocId } from '../series.js';
import { cleanTrophies } from '../trophies.js';
import { categoryOf } from '../catalog.js';
import { mainLibraryId } from '../libraries.js';
import { rangesOf } from '../ranges.js';
import { getAnthologies, getCircle, getExlibris, getItems, getLibraries, getLibrary, getShowcase, getTrophies, getUser, ownsLibrary, selectLibrary, subscribe } from '../store.js';
import { countOf } from '../words.js';
import { el } from './dom.js';
import { exlibrisWorkshop } from './exlibris.js';
import { bookplate, bookplateText } from './plate.js';

/** Étiquettes sur une feuille A4, marges de 10 mm : [libellé, colonnes, rangées]. */
const SHEETS = { petite: ['45 × 60 mm, 16 par feuille', 4, 4], grande: ['60 × 80 mm, 9 par feuille', 3, 3] };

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

/**
 * S84 (revue n° 3, F13) : la page de garde est le sommaire de la bibliothèque. Chaque écran qui n'a pas sa place dans la barre
 * de navigation y a une ligne, avec ce qu'il contient ou « pas encore » : on le trouve avant de s'en être servi.
 */
function summary(items, mine) {
  const owned = items.filter(({ possession }) => possession === 'possede').length;
  const ranges = rangesOf(items).length;
  const series = new Set(items.map(seriesDocId).filter(Boolean)).size;
  const trophies = Object.keys(cleanTrophies(getTrophies()).obtenus).length;
  const anthologies = getAnthologies().length;
  const { amis, recues } = getCircle();
  const showcase = getShowcase();
  const year = new Date().getFullYear();
  const lines = [
    ['#/gamme', 'Gammes', ranges ? countOf(ranges, 'gamme') : 'pas encore'],
    ['#/serie', 'Séries', series ? countOf(series, 'série') : 'pas encore'], // S106 : l'album
    ['#/trophees', 'Trophées', trophies ? countOf(trophies, 'trophée') : 'pas encore'], // S107 : jamais ce qui reste à gagner
    ['#/florileges', 'Florilèges', anthologies ? countOf(anthologies, 'florilège') : 'pas encore'],
    ['#/inventaire', 'Inventaire', owned ? `${countOf(owned, 'volume')}, valeur, impression` : 'pas encore'],
    ['#/recit', 'Récit de l\'année', `${year}, mois par mois`],
    ['#/cercle', 'Cercle', recues.length ? countOf(recues.length, 'invitation reçue', 'invitations reçues') : amis.length ? countOf(amis.length, 'ami') : 'pas encore'],
    mine && ['#/vitrine', 'Vitrine', showcase ? 'en ligne' : 'pas encore'],
  ].filter(Boolean);
  return el('section', { className: 'plate-contents', 'aria-labelledby': 'contents-title' },
    el('h2', { id: 'contents-title' }, 'Sommaire'),
    el('ul', {}, ...lines.map(([href, label, note]) => el('li', {}, el('a', { href }, label), el('span', { className: 'note' }, note)))));
}

export function renderBookplate(root) {
  let editing = false;
  let message = '';
  let size = 'petite';
  let light = true; // fond clair : moins d'encre
  const figure = el('figure', { className: 'plate-figure' });
  const show = (design) => figure.replaceChildren(bookplate(design), el('figcaption', { className: 'visually-hidden' }, bookplateText(design)));

  function labels(design) {
    const [, columns, rows] = SHEETS[size];
    return el('div', { className: `labels-sheet is-${size}`, 'aria-hidden': 'true', style: `--columns: ${columns}` },
      ...Array.from({ length: columns * rows }, () => el('div', {}, bookplate({ ...design, papier: light ? 'ivoire' : design.papier }, light ? 'is-white' : ''))));
  }

  function render() {
    if (editing) return; // l'atelier garde ce qui est en cours
    const library = getLibrary();
    const design = getExlibris();
    const mine = ownsLibrary(library);
    show(design);
    const status = el('p', { className: 'note', role: 'status' }, message);
    const compose = el('button', { type: 'button', className: 'primary', onclick: () => {
      editing = true;
      message = '';
      const workshop = exlibrisWorkshop({ onChange: show, onDone: (saved, text = '') => {
        editing = false;
        message = text;
        render();
        root.querySelector('.plate-compose')?.focus();
      } });
      root.querySelector('.plate-side').replaceChildren(workshop);
      root.querySelector('.bookplate-page').classList.add('is-editing');
      workshop.querySelector('button, input').focus({ preventScroll: true });
    } }, 'Composer');
    compose.classList.add('plate-compose');
    const sizeSelect = el('select', { id: 'labels-size', onchange: () => { size = sizeSelect.value; sheet.replaceWith(sheet = labels(design)); } },
      ...Object.entries(SHEETS).map(([key, [label]]) => el('option', { value: key, selected: key === size }, label)));
    const lightBox = el('input', { type: 'checkbox', id: 'labels-light', checked: light, onchange: () => { light = lightBox.checked; sheet.replaceWith(sheet = labels(design)); } });
    let sheet = labels(design);
    const main = getLibraries().find(({ id }) => id === mainLibraryId(getUser()?.uid));

    root.replaceChildren(el('div', { className: 'bookplate-page no-print' }, figure,
      el('div', { className: 'plate-side' },
        el('h1', {}, library?.nom ?? 'Ex-libris'),
        el('p', {}, contents(getItems())),
        summary(getItems(), mine),
        mine ? el('div', { className: 'actions' }, compose, el('a', { className: 'button', href: '#/' }, 'Entrer dans la bibliothèque'))
          : el('div', { className: 'actions' }, el('a', { className: 'button primary', href: '#/' }, 'Entrer dans la bibliothèque'),
            main ? el('button', { type: 'button', onclick: () => selectLibrary(main.id) }, 'Voir le mien') : ''),
        status,
        mine ? el('section', { className: 'plate-labels', 'aria-labelledby': 'labels-title' },
          el('h2', { id: 'labels-title' }, 'Des étiquettes pour vos livres'),
          el('p', { className: 'note' }, 'Une feuille A4 à découper et à coller au revers de la couverture. Imprimez à 100\u00a0%, sans ajuster à la page.'),
          el('div', { className: 'field' }, el('label', { htmlFor: sizeSelect.id }, 'Format'), sizeSelect),
          el('p', { className: 'check' }, lightBox, el('label', { htmlFor: lightBox.id }, 'Fond blanc (moins d\'encre)')),
          el('div', { className: 'actions' }, el('button', { type: 'button', onclick: () => window.print() }, 'Imprimer une feuille'))) : '')),
    mine ? sheet : '');
  }
  render();
  return subscribe(render);
}
