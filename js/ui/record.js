// Fiche d'un item : résumé toujours visible, détails dépliables.

import { POSSESSION_LABELS, READING_LABELS, RPG_STATE_LABELS, SUPPORT_LABELS, TYPE_LABELS } from '../schema.js';
import { el } from './dom.js';

const joinLabels = (values, labels) => (values ?? []).map((value) => labels[value]).join(', ');

function cover({ meta }, color) {
  if (meta.couvertureUrl) {
    return el('img', { className: 'cover', src: meta.couvertureUrl, alt: '' });
  }
  const plate = el('div', { className: 'cover', 'aria-hidden': 'true' }, meta.titre.trim().charAt(0));
  plate.style.backgroundColor = color;
  return plate;
}

function details({ type, meta, univers, possession, lecture, jdr, ids, manuel, sources }) {
  const rows = {
    Type: TYPE_LABELS[type],
    Possession: POSSESSION_LABELS[possession],
    Lecture: READING_LABELS[lecture?.statut],
    'États JdR': joinLabels(jdr?.etats, RPG_STATE_LABELS),
    'Auteur(s)': type === 'cd' || type === 'vinyle' ? null : meta.auteurs?.join(', '),
    'Artiste(s)': type === 'cd' || type === 'vinyle' ? meta.auteurs?.join(', ') : null,
    Série: meta.serie,
    Tome: meta.tome,
    Gamme: meta.gamme,
    Collection: meta.collection,
    Univers: univers?.valeur && `${univers.valeur}${univers.deduit ? ' (déduit)' : ''}`,
    Langue: meta.langue,
    ISBN: ids?.isbn,
    EAN: ids?.ean,
    État: manuel?.etat,
    Notes: manuel?.notes,
    Sources: sources?.map(({ nom }) => nom).join(', '),
  };
  return el('dl', {}, ...Object.entries(rows)
    .filter(([, value]) => value)
    .map(([label, value]) => el('div', {}, el('dt', {}, label), el('dd', {}, value))));
}

/** Remplit le panneau root avec la fiche de l'item. */
export function renderRecord(root, item, { color, onClose }) {
  const { meta, supports, pdf } = item;
  const title = [meta.titre, meta.tome && `tome ${meta.tome}`, meta.sousTitre].filter(Boolean).join(' — ');
  const facts = [meta.editeur, meta.annee, meta.pages && `${meta.pages} p.`].filter(Boolean).join(' · ');

  root.replaceChildren(
    el('div', { className: 'record-summary' },
      cover(item, color),
      el('div', { className: 'record-text' },
        el('h2', {}, title),
        el('p', {}, facts),
        el('p', {}, supports.map((support) => SUPPORT_LABELS[support]).join(' + ')),
        pdf?.lien && el('p', {}, el('a', { href: pdf.lien, target: '_blank', rel: 'noopener noreferrer' }, 'Ouvrir le PDF'))),
      el('button', { type: 'button', className: 'close', 'aria-label': 'Fermer la fiche', onclick: onClose }, '×')),
    el('details', {}, el('summary', {}, 'Détails'), details(item)),
  );
  root.hidden = false;
}
