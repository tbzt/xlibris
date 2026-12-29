// Un endroit vide (S160) : ce qui manque se voit dans la langue du style — un clou et son cartel au Cabinet, une tablette nue et son
// étiquette au Rayonnage, l'intitulé suivi de « néant » au Classique. Le dessin est décoratif : la phrase dit tout.

import { bound, el } from './dom.js';

/** says : la phrase ; label : l'intitulé du Classique ; same : la phrase ne dit rien de plus que lui (elle n'est alors que lue, au Classique) ; next : la suite. */
export const emptyPlace = (says, { label = '', className = '', same = false } = {}, ...next) => el('div', { className: `empty-place ${className}`.trim() },
  el('span', { className: 'empty-mark', 'aria-hidden': 'true' }),
  el('div', { className: 'empty-label' },
    label ? el('p', { className: 'empty-heading', 'aria-hidden': 'true' }, `${bound(label)}\u00a0: `, el('em', {}, 'néant')) : '',
    says ? el('p', { className: `empty-says${same ? ' is-same' : ''}` }, bound(says)) : '', ...next));
