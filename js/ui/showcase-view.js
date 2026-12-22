// Ce que voit un visiteur (S64) : le même rendu pour la page publique et pour l'aperçu avant publication. Aucun accès au store.

import { WISH_LABELS, siteOf } from '../wish.js';
import { countOf } from '../words.js';
import { el } from './dom.js';

const day = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('fr', { day: 'numeric', month: 'long', year: 'numeric' });

/** Teinte d'une plaque, stable pour un même titre. */
const toneOf = (text) => [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 7, 0);

function face({ titre, tome, couverture }) {
  const plate = () => el('span', { className: `show-plate tone-${toneOf(titre)}`, 'aria-hidden': 'true' }, el('span', {}, titre), tome ? el('small', {}, tome) : '');
  if (!couverture) return plate();
  const image = el('img', { src: couverture, alt: '', loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer' });
  image.addEventListener('error', () => image.replaceWith(plate()));
  return image;
}

function entry(volume) {
  const { titre, sousTitre, tome, auteurs, editeur, annee, envie, prixVise, lien } = volume;
  return el('li', {},
    el('div', { className: 'show-face' }, face(volume)),
    el('div', { className: 'show-text' },
      envie ? el('p', { className: `show-wish wish-${envie}` }, WISH_LABELS[envie]) : '',
      el('h3', {}, [titre, tome && `tome ${tome}`].filter(Boolean).join(', ')),
      sousTitre ? el('p', { className: 'show-subtitle' }, sousTitre) : '',
      auteurs.length ? el('p', {}, auteurs.join(', ')) : '',
      editeur || annee ? el('p', { className: 'note' }, [editeur, annee].filter(Boolean).join(', ')) : '',
      prixVise != null ? el('p', { className: 'note' }, `Prix visé : ${prixVise.toLocaleString('fr')} €`) : '',
      lien ? el('p', {}, el('a', { href: lien, target: '_blank', rel: 'noopener noreferrer nofollow' }, `Vu chez ${siteOf(lien) ?? 'ce site'}`)) : ''));
}

/** Vitrine (readShowcase) → élément ; level : niveau du titre, selon la page qui l'accueille. */
export function showcaseView({ titre, publieLe, volumes }, { heading = 'h1' } = {}) {
  const groups = [...new Set(volumes.map(({ categorie }) => categorie))].map((name) => [name, volumes.filter(({ categorie }) => categorie === name)]);
  const free = volumes.some(({ couverture }) => couverture);
  return el('article', { className: 'showcase' },
    el('header', {}, el(heading, {}, titre),
      el('p', { className: 'note' }, `${countOf(volumes.length, 'envie')}${publieLe ? `, au ${day(publieLe)}` : ''}.`)),
    el('div', { className: 'show-groups' }, ...groups.map(([name, members]) => el('section', { className: members.length > 2 || groups.length === 1 ? 'is-wide' : '' },
      groups.length > 1 ? el('h2', {}, name) : '', el('ul', {}, ...members.map(entry))))),
    free ? el('p', { className: 'note show-credit' }, 'Couvertures : Bibliothèque nationale de France, Catalogue général, Licence Ouverte.') : '');
}
