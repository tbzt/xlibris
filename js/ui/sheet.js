// Feuille du bas (S49) : panneau modal du téléphone (« Affichage », « Filtres »). Élément <dialog> : le navigateur tient le
// focus à l'intérieur, le rend au bouton qui l'a ouverte, et la ferme par Échap (ou Retour sur Android). La page reste
// visible derrière, sans voile : on voit l'effet de ses choix.

import { el, icon } from './dom.js';

/** onClose : appelé à chaque fermeture, quelle qu'en soit la cause. body reçoit le contenu. */
export function createSheet(title, { onClose, footer = '' } = {}) {
  const body = el('div', { className: 'sheet-body' });
  const node = el('dialog', { className: 'sheet', 'aria-label': title },
    el('div', { className: 'sheet-head' },
      el('h2', {}, title),
      el('button', { type: 'button', className: 'close', 'aria-label': `Fermer : ${title}`, onclick: () => node.close() }, icon('close'))),
    body, footer);
  node.addEventListener('close', () => onClose?.());
  // Un clic hors de la feuille tombe sur l'arrière-plan du <dialog>, donc sur l'élément lui-même.
  node.addEventListener('click', (event) => { if (event.target === node) node.close(); });
  // Échap ferme la feuille seule, pas la fiche ni la sélection de l'écran (collection.js écoute les touches de la vue).
  node.addEventListener('keydown', (event) => { if (event.key === 'Escape') event.stopPropagation(); });
  return {
    node,
    body,
    toggle(open) {
      if (open && !node.open) node.showModal();
      else if (!open && node.open) node.close();
    },
  };
}
