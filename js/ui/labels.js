// Étiquettes à imprimer (S80 ; écran à part depuis S115) : « #/etiquettes », une feuille A4 d'ex-libris à coller dans de vrais livres.

import { getExlibris, getProfile, ownsLibrary } from '../store.js';
import { el } from './dom.js';
import { bookplate, bookplateText } from './plate.js';

/** Étiquettes sur une feuille A4, marges de 10 mm : [libellé, colonnes, rangées]. */
const SHEETS = { petite: ['45 × 60 mm, 16 par feuille', 4, 4], grande: ['60 × 80 mm, 9 par feuille', 3, 3] };

export function renderLabels(root) {
  const design = ownsLibrary() ? getExlibris() : getProfile(); // l'ex-libris d'un autre ne se colle pas dans vos livres
  let size = 'petite';
  let light = true; // fond clair : moins d'encre
  const shown = () => [{ ...design, papier: light ? 'ivoire' : design.papier }, light ? 'is-white' : ''];
  const sheet = el('div', { 'aria-hidden': 'true' });
  const sample = el('figure', { className: 'plate-figure' });
  const page = el('div', { className: 'labels-page', 'aria-hidden': 'true' }); // S151 : sur téléphone, la feuille elle-même, telle qu'elle sortira
  function draw() {
    const [, columns, rows] = SHEETS[size];
    sheet.className = `labels-sheet is-${size}`;
    sheet.style.setProperty('--columns', columns);
    const labels = () => Array.from({ length: columns * rows }, () => el('div', {}, bookplate(...shown())));
    sheet.replaceChildren(...labels());
    page.className = `labels-page is-${size}`;
    page.style.setProperty('--columns', columns);
    page.replaceChildren(...labels());
    sample.replaceChildren(bookplate(...shown()), el('figcaption', { className: 'visually-hidden' }, bookplateText(design)));
  }
  const select = el('select', { id: 'labels-size', onchange: () => { size = select.value; draw(); } },
    ...Object.entries(SHEETS).map(([key, [label]]) => el('option', { value: key }, label)));
  const lightBox = el('input', { type: 'checkbox', id: 'labels-light', checked: light, onchange: () => { light = lightBox.checked; draw(); } });
  draw();
  root.replaceChildren(el('div', { className: 'bookplate-page no-print' }, sample, page,
    el('div', { className: 'plate-side plate-labels' },
      el('h1', {}, 'Des étiquettes pour vos livres'),
      el('p', { className: 'note' }, 'Une feuille A4 à découper et à coller au revers de la couverture. Imprimez à 100\u00a0%, sans ajuster à la page.'),
      el('div', { className: 'field' }, el('label', { htmlFor: select.id }, 'Format'), select),
      el('p', { className: 'check' }, lightBox, el('label', { htmlFor: lightBox.id }, 'Fond blanc (moins d\'encre)')),
      el('div', { className: 'actions' }, el('button', { type: 'button', className: 'primary', onclick: () => window.print() }, 'Imprimer une feuille'),
        el('a', { className: 'button', href: '#/chez-vous' }, 'Votre ex-libris')))), sheet);
}
