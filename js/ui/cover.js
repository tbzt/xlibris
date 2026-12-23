// Image de couverture d'un item : photo personnelle (Firestore), sinon adresse d'image, sinon rien.

import { cropPadding } from '../cover-ratio.js';
import { getPhoto } from '../store.js';
import { longestWord } from '../words.js';
import { el } from './dom.js';

/** Retourne un <img>, ou null si l'item n'a pas de couverture. La photo se charge après coup. */
export function coverImage(item, props = {}) {
  if (item.manuel?.photoCouverture) {
    const image = el('img', { alt: '', decoding: 'async', ...props });
    getPhoto(item.id).then((src) => {
      if (src) image.src = src;
      else if (item.meta.couvertureUrl) {
        cropPadding(image, item.meta.couvertureUrl);
        image.src = item.meta.couvertureUrl;
      }
    });
    return image;
  }
  if (item.meta.couvertureUrl) {
    const image = el('img', { src: item.meta.couvertureUrl, alt: '', decoding: 'async', ...props });
    cropPadding(image, item.meta.couvertureUrl);
    return image;
  }
  return null;
}

/** Plaque de cuir titrée (comme sur le mur), quand aucune image n'est connue. */
export function plate(className, color, title, detail) {
  const node = el('div', { className: `${className} plate`, 'aria-hidden': 'true' }, el('span', {}, title), detail ? el('small', {}, detail) : '');
  node.style.backgroundColor = color;
  node.style.setProperty('--long', longestWord(title)); // S70
  return node;
}
