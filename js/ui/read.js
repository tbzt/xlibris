// Lire (S156, Classique) : la ligne du Catalogue devient la page. Une feuille s'ouvre à l'endroit de la notice, et les mots du titre vont
// de la ligne à la page de titre. Même geste que « Prendre » (take.js) : 0 la ligne, 1 la page, réversible en chemin.

import { clamp, lerp } from './gesture.js';
import { el } from './dom.js';

const spread = (value) => value.toLocaleLowerCase('fr').replace(/[^\p{L}\p{N}]+/gu, '');

/** Mots d'un élément et leur place à l'écran : [{ text, rect }]. */
function wordsOf(node) {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const words = [];
  const range = document.createRange();
  while (walker.nextNode()) {
    for (const { 0: text, index } of walker.currentNode.data.matchAll(/\S+/g)) {
      range.setStart(walker.currentNode, index);
      range.setEnd(walker.currentNode, index + text.length);
      words.push({ text, rect: range.getClientRects()[0] ?? range.getBoundingClientRect() });
    }
  }
  return words;
}

/** Chaque mot du titre de la page, et celui de la ligne d'où il part (null : il n'y est pas, il paraît à sa place). */
export function pairWords(line, page) {
  let from = 0;
  return page.map((word) => {
    const found = line.findIndex((other, index) => index >= from && spread(other.text) === spread(word.text));
    if (found < 0) return { word, start: null };
    from = found + 1;
    return { word, start: line[found] };
  });
}

function typeOf(node) {
  const { fontFamily, fontSize, fontStyle, fontWeight, color, letterSpacing } = getComputedStyle(node);
  return { fontFamily, fontSize, fontStyle, fontWeight, color, letterSpacing };
}

/** De la notice (marker) à la fiche (record), déjà dessinée : { pose(p), end() }, comme un volume. */
export function lineToPage(marker, record) {
  const cite = marker.querySelector('cite');
  const heading = record.querySelector('h2');
  const line = marker.getBoundingClientRect();
  const page = record.getBoundingClientRect();
  const enlarged = line.width / (marker.offsetWidth || line.width); // sous la loupe, la ligne est déjà grossie
  const [small, large] = [typeOf(cite), typeOf(heading)];
  const words = pairWords(wordsOf(cite), wordsOf(heading)).map(({ word, start }) => {
    const roman = el('span', {}, word.text);
    Object.assign(roman.style, large);
    const italic = start ? el('span', {}, start.text) : null;
    if (italic) Object.assign(italic.style, small);
    return { to: word.rect, from: start?.rect, roman, italic };
  });
  const rest = marker.cloneNode(true); // le reste de la notice s'efface sur place
  for (const name of ['data-id', 'aria-expanded', 'aria-controls', 'aria-label']) rest.removeAttribute(name);
  rest.tabIndex = -1;
  Object.assign(rest.style, { left: `${line.left}px`, top: `${line.top}px`, width: `${line.width / enlarged}px`, transformOrigin: '0 0', transform: `scale(${enlarged})` });
  const sheet = el('div', { className: 'read-sheet' });
  const [above, below] = [el('div', { className: 'read-rule' }), el('div', { className: 'read-rule' })];
  const layer = el('div', { className: 'read-layer', 'aria-hidden': 'true', inert: true }, rest, ...words.flatMap(({ italic, roman }) => [italic ?? '', roman]));
  const under = el('div', { className: 'read-layer is-under', 'aria-hidden': 'true', inert: true }, sheet, above, below);
  // Dans la vue du Classique, les variables de la page (fond, filets) viennent de la racine : les deux couches peuvent tenir au bout du document
  document.body.append(under, layer);
  record.classList.add('is-read');

  const place = (node, rect, scale, x, y, opacity) => {
    node.style.transform = `translate(${x}px, ${y}px) translateY(-50%) scale(${scale})`;
    node.style.opacity = String(opacity);
  };
  return {
    pose(p) {
      const open = clamp(p);
      // Les mots s'écartent d'abord, puis grandissent : une ligne qui en devient trois ne se chevauche pas ; le haut de la feuille part avec eux
      const ahead = p > 1 ? p : 1 - (1 - open) ** 1.7;
      const grown = p > 1 ? p : open ** 1.25;
      const edge = { top: lerp(line.top, page.top, clamp(ahead)), bottom: lerp(line.bottom, page.bottom, open), left: lerp(line.left, page.left, clamp(open * 1.6)), right: lerp(line.right, page.right, clamp(open * 1.6)) };
      const width = edge.right - edge.left;
      sheet.style.transform = `translate(${edge.left}px, ${edge.top}px) scale(${width / 100}, ${(edge.bottom - edge.top) / 100})`;
      above.style.transform = `translate(${edge.left}px, ${edge.top}px) scaleX(${width / 100})`;
      below.style.transform = `translate(${edge.left}px, ${edge.bottom}px) scaleX(${width / 100})`;
      record.style.clipPath = `inset(${edge.top - page.top}px ${page.right - edge.right}px ${page.bottom - edge.bottom}px ${edge.left - page.left}px)`;
      record.style.opacity = String(clamp((open - .3) / .5));
      rest.style.opacity = String(clamp(1 - open / .3));
      for (const { from, to, roman, italic } of words) {
        const middle = to.top + to.height / 2;
        if (!from) { place(roman, to, 1, to.left, middle, clamp((open - .55) / .4)); continue; }
        const x = lerp(from.left, to.left, ahead);
        const y = lerp(from.top + from.height / 2, middle, ahead);
        const size = lerp(from.height, to.height, grown);
        place(roman, to, size / to.height, x, y, clamp((open - .03) / .12));
        place(italic, from, (size / from.height) * enlarged, x, y, clamp(1 - (open - .06) / .14));
      }
    },
    end() {
      layer.remove();
      under.remove();
      record.style.clipPath = '';
      record.classList.remove('is-read');
    },
  };
}
