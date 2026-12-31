// Ce que voit un visiteur (S64) : le même rendu pour la page publique et pour l'aperçu avant publication. Aucun accès au store.

import { titleWithTome } from '../issues.js';
import { cropPadding } from '../cover-ratio.js';
import { isBnfCover } from '../showcase.js';
import { WISH_LABELS, siteOf } from '../wish.js';
import { countOf } from '../words.js';
import { el } from './dom.js';
import { signature as signed } from './plate.js';

const day = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('fr', { day: 'numeric', month: 'long', year: 'numeric' });

/** Teinte d'une plaque, stable pour un même titre. */
const toneOf = (text) => [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 7, 0);

const seen = new Set(); // adresses déjà affichées : l'aperçu redessiné à chaque lettre du titre ne clignote pas

/** La plaque titrée tient la place tant que l'image n'est pas là, et la garde si elle ne vient pas. */
function face({ titre, tome, couverture }) {
  const plate = el('span', { className: `show-plate tone-${toneOf(titre)}`, 'aria-hidden': 'true' }, el('span', {}, titre), tome ? el('small', {}, tome) : '');
  if (!couverture) return [plate];
  const image = el('img', { alt: '', loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer' });
  cropPadding(image, couverture, { remember: false });
  if (!seen.has(couverture)) image.className = 'is-coming';
  image.addEventListener('load', () => {
    seen.add(couverture);
    image.classList.remove('is-coming');
    plate.remove();
  });
  image.addEventListener('error', () => image.replaceWith(plate));
  image.src = couverture;
  return seen.has(couverture) ? [image] : [plate, image];
}

function entry(volume) {
  const { titre, sousTitre, tome, auteurs, editeur, annee, envie, prixVise, lien, mot } = volume;
  return el('li', {},
    el('div', { className: 'show-face' }, ...face(volume)),
    el('div', { className: 'show-text' },
      envie ? el('p', { className: `show-wish wish-${envie}` }, WISH_LABELS[envie]) : '',
      el('h3', {}, titleWithTome({ titre, tome })),
      sousTitre ? el('p', { className: 'show-subtitle' }, sousTitre) : '',
      auteurs.length ? el('p', {}, auteurs.join(', ')) : '',
      editeur || annee ? el('p', { className: 'note' }, [editeur, annee].filter(Boolean).join(', ')) : '',
      mot ? el('p', { className: 'show-word' }, mot) : '',
      prixVise != null ? el('p', { className: 'note' }, `Prix visé : ${prixVise.toLocaleString('fr')} €`) : '',
      lien ? el('p', {}, el('a', { href: lien, target: '_blank', rel: 'noopener noreferrer nofollow' }, `Vu chez ${siteOf(lien) ?? 'ce site'}`)) : ''));
}

/** Wishlist, ou florilège (S66) ? Le second ne dit ni catégorie ni envie. */
export const isWishlist = ({ volumes }) => volumes.some(({ envie, categorie }) => envie || categorie !== 'Volumes');

/** Vitrine (readShowcase) → élément ; level : niveau du titre, selon la page qui l'accueille. */
export function showcaseView({ titre, publieLe, presentation, signature, volumes }, { heading = 'h1' } = {}) {
  const groups = [...new Set(volumes.map(({ categorie }) => categorie))].map((name) => [name, volumes.filter(({ categorie }) => categorie === name)]);
  const wishlist = isWishlist({ volumes });
  const bnf = volumes.some(({ couverture }) => isBnfCover(couverture));
  return el('article', { className: 'showcase' },
    el('header', { className: signature ? 'is-signed' : '' }, signed(signature), el(heading, {}, titre),
      presentation ? el('p', { className: 'show-intro' }, presentation) : '',
      el('p', { className: 'note' }, `${countOf(volumes.length, wishlist ? 'envie' : 'titre')}${publieLe ? `, au ${day(publieLe)}` : ''}.`)),
    el('div', { className: 'show-groups' }, ...groups.map(([name, members]) => el('section', { className: members.length > 2 || groups.length === 1 ? 'is-wide' : '' },
      groups.length > 1 ? el('h2', {}, name) : '', el('ul', {}, ...members.map(entry))))),
    bnf ? el('p', { className: 'note show-credit' }, 'Une partie des couvertures vient du Catalogue général de la Bibliothèque nationale de France, sous Licence Ouverte.') : '');
}
