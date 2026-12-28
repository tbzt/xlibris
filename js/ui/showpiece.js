// Pièces montrées en grand (S68) : la couverture d'une salle (style Cabinet) et la table (style Bibliothèque).
// Un volume montré là garde aussi sa place dans la vue : ce double porte data-hero, jamais data-id (une seule marque par
// volume pour la sélection et pour passer au voisin).

import { statusLabelsFor } from '../catalog.js';
import { describeItem, spineTitle } from '../spine.js';
import { longestWord } from '../words.js';
import { onTable, toCloth } from '../style.js';
import { progressOf, spotText } from '../progress.js';
import { trueRatio } from '../cover-ratio.js';
import { coverImage } from './cover.js';
import { el } from './dom.js';

/** Mot du statut (À lire, En cours ; À voir…), avec la place si elle est notée (S75), ou '' s'il n'apprend rien au mur. */
export function statusWord(item) {
  const word = ['pile', 'en_cours'].includes(item.lecture?.statut) ? statusLabelsFor(item)?.[item.lecture.statut] ?? '' : '';
  return word && progressOf(item) ? `${word}, ${spotText(item.suivi).replace('page', 'p.')}` : word;
}

const opener = (item, ctx, props, ...children) => el('button', {
  type: 'button', 'aria-label': describeItem(item), 'aria-controls': 'record', 'aria-expanded': String(item.id === ctx.selectedId), 'data-hero': item.id, onclick: () => ctx.onHero(item.id), ...props,
}, ...children);

/** Cartel à côté de la grande couverture. Décoratif : le bouton porte déjà le nom complet. */
export function heroLabel(item) {
  const { meta } = item;
  const title = el('p', { className: 'hero-title' }, meta.titre);
  title.style.setProperty('--long', longestWord(meta.titre)); // S140 : aucun mot coupé
  return el('div', { className: 'hero-label' }, title,
    el('p', {}, ...[meta.auteurs?.filter(Boolean).slice(0, 2).join(', '), [meta.editeur, meta.annee].filter(Boolean).join(', ')].filter(Boolean)
      .flatMap((line, index) => (index ? [el('br'), line] : [line]))));
}

/** « Sur la table » : les lectures en cours, de face, et le haut de la pile. '' quand il n'y a rien à y poser. */
export function tableTop(items, ctx) {
  const { covers, pile, current, waiting } = onTable(items);
  if (!covers.length && !pile.length) return '';
  const counts = [current && `${current.toLocaleString('fr')} en cours`, waiting && `${waiting.toLocaleString('fr')} à lire`].filter(Boolean).join(', ');
  const face = (item) => {
    const button = opener(item, ctx, { className: 'table-cover' }, coverImage(item));
    button.style.setProperty('--ratio', trueRatio(item));
    return el('li', {}, button);
  };
  const flat = (item) => {
    const button = opener(item, ctx, { className: 'table-flat' }, spineTitle(item), item.meta.tome ? ` ${item.meta.tome}` : '');
    button.style.setProperty('--cloth', toCloth(ctx.colorOf(item)));
    return el('li', {}, button);
  };
  return el('section', { className: 'table', 'aria-labelledby': 'table-title' },
    el('div', { className: 'table-text' }, el('h2', { id: 'table-title' }, 'Sur la table'), el('p', {}, counts),
      waiting > pile.length ? el('button', { type: 'button', className: 'link', onclick: ctx.onPile }, `Toute la pile (${waiting.toLocaleString('fr')})`) : ''),
    covers.length ? el('ul', { className: 'table-covers', 'aria-label': 'En cours' }, ...covers.map(face)) : '',
    pile.length ? el('ul', { className: 'table-pile', 'aria-label': 'À lire' }, ...pile.map(flat)) : '');
}
