// Fiche d'un item : résumé, prêt, actions ; détails, prêts passés et provenance dépliables.

import { currentLoan, giveBack, lend } from '../item-edit.js';
import { POSSESSION_LABELS, READING_LABELS, RPG_STATE_LABELS, SUPPORT_LABELS, TYPE_LABELS } from '../schema.js';
import { SOURCE_LABELS } from '../sources/index.js';
import { saveItem } from '../store.js';
import { coverImage } from './cover.js';
import { el } from './dom.js';
import { renderEditForm } from './record-edit.js';
import { formatDay } from './view-helpers.js';

const joinLabels = (values, labels) => (values ?? []).map((value) => labels[value]).join(', ');
const today = () => new Date().toISOString().slice(0, 10);
const sourceLabel = (name) => (name === 'manuel' ? 'Saisie manuelle' : SOURCE_LABELS[name] ?? name);

function cover(item, color) {
  const image = coverImage(item, { className: 'cover' });
  if (image) return image;
  const plate = el('div', { className: 'cover', 'aria-hidden': 'true' }, item.meta.titre.trim().charAt(0));
  plate.style.backgroundColor = color;
  return plate;
}

function details({ type, meta, univers, possession, lecture, jdr, ids, manuel }) {
  const music = type === 'cd' || type === 'vinyle';
  const rows = {
    Type: TYPE_LABELS[type],
    Possession: POSSESSION_LABELS[possession],
    Lecture: READING_LABELS[lecture?.statut],
    'États JdR': joinLabels(jdr?.etats, RPG_STATE_LABELS),
    'Auteur(s)': music ? null : meta.auteurs?.join(', '),
    'Artiste(s)': music ? meta.auteurs?.join(', ') : null,
    Série: meta.serie,
    Tome: meta.tome,
    Gamme: meta.gamme,
    Collection: meta.collection,
    Édition: meta.edition,
    Univers: univers?.valeur && `${univers.valeur}${univers.deduit ? ' (déduit)' : ''}`,
    Langue: meta.langue,
    'Prix d\'origine': meta.prixInitial && `${meta.prixInitial.montant.toLocaleString('fr')} ${meta.prixInitial.devise}`,
    ISBN: ids?.isbn,
    EAN: ids?.ean,
    État: manuel?.etat,
    'Prix payé': manuel?.prixPaye != null && `${manuel.prixPaye.toLocaleString('fr')} €`,
    'Acheté le': manuel?.dateAchat && formatDay(manuel.dateAchat),
    Notes: manuel?.notes,
  };
  return el('dl', {}, ...Object.entries(rows)
    .filter(([, value]) => value)
    .map(([label, value]) => el('div', {}, el('dt', {}, label), el('dd', {}, value))));
}

function provenance({ sources }) {
  if (!sources?.length) return null;
  return el('details', {}, el('summary', {}, 'Provenance'),
    el('ul', { className: 'record-list' }, ...sources.map(({ nom, date, champs }) => el('li', {},
      `${sourceLabel(nom)}${date ? `, ${formatDay(date.slice(0, 10))}` : ''} : ${champs?.join(', ') || '—'}`))));
}

function loanHistory({ prets }) {
  const past = (prets ?? []).filter(({ rendu }) => rendu);
  if (!past.length) return null;
  return el('details', {}, el('summary', {}, 'Prêts passés'),
    el('ul', { className: 'record-list' }, ...past.toReversed().map(({ a, depuis, rendu }) => el('li', {},
      `${a} : du ${formatDay(depuis)} au ${formatDay(rendu)}`))));
}

/** Ligne de prêt : état courant et action (prêter, marquer comme rendu). */
function loanBlock(item, rerender) {
  const loan = currentLoan(item);
  const block = el('div', { className: 'record-loan' });
  const save = (next) => {
    saveItem(next);
    rerender(next);
  };

  if (loan) {
    block.append(
      el('p', { className: 'loan-current' }, `Prêté à ${loan.a} depuis le ${formatDay(loan.depuis)}`),
      el('button', { type: 'button', onclick: () => save(giveBack(item, today())) }, 'Marquer comme rendu'));
    return block;
  }
  if (item.possession !== 'possede') return null;

  const openForm = () => {
    const who = el('input', { id: 'loan-to', autocomplete: 'off', required: true });
    const since = el('input', { id: 'loan-since', type: 'date', value: today(), max: today(), required: true });
    const error = el('p', { className: 'note', role: 'status' });
    const form = el('form', { className: 'loan-form' },
      el('div', { className: 'field' }, el('label', { htmlFor: 'loan-to' }, 'Prêté à'), who),
      el('div', { className: 'field' }, el('label', { htmlFor: 'loan-since' }, 'Depuis le'), since),
      el('div', { className: 'actions' },
        el('button', { className: 'primary' }, 'Enregistrer le prêt'),
        el('button', { type: 'button', onclick: () => rerender(item) }, 'Annuler')),
      error);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      try {
        save(lend(item, who.value, since.value || today()));
      } catch (problem) {
        error.textContent = problem.message;
      }
    });
    block.replaceChildren(form);
    who.focus();
  };
  block.append(el('button', { type: 'button', onclick: openForm }, 'Prêter'));
  return block;
}

/** Remplit le panneau root avec la fiche de l'item. */
export function renderRecord(root, item, options) {
  const { color, onClose } = options;
  const { meta, supports, pdf } = item;
  const rerender = (next) => renderRecord(root, next, options);
  const title = [meta.titre, meta.tome && `tome ${meta.tome}`, meta.sousTitre].filter(Boolean).join(' — ');
  const facts = [meta.auteurs?.join(', '), meta.editeur, meta.annee, meta.pages && `${meta.pages} p.`].filter(Boolean).join(' · ');
  const grog = item.type === 'jdr'
    && el('a', { href: `https://www.legrog.org/recherche?q=${encodeURIComponent(meta.gamme || meta.titre)}`, target: '_blank', rel: 'noopener noreferrer' }, 'Voir sur le GRoG');

  delete root.dataset.mode;
  root.replaceChildren(
    el('div', { className: 'record-summary' },
      cover(item, color),
      el('div', { className: 'record-text' },
        el('h2', {}, title),
        el('p', {}, facts),
        el('p', {}, supports.map((support) => SUPPORT_LABELS[support]).join(' + ')),
        pdf?.lien && el('p', {}, el('a', { href: pdf.lien, target: '_blank', rel: 'noopener noreferrer' }, 'Ouvrir le PDF'))),
      el('button', { type: 'button', className: 'close', 'aria-label': 'Fermer la fiche', onclick: onClose }, '×')),
    loanBlock(item, rerender) ?? '',
    el('div', { className: 'record-actions' },
      el('button', {
        type: 'button',
        onclick: () => {
          root.dataset.mode = 'edit';
          renderEditForm(root, item, { onDone: rerender, onDeleted: onClose });
        },
      }, 'Modifier'),
      grog || ''),
    el('details', {}, el('summary', {}, 'Détails'), details(item)),
    loanHistory(item) ?? '',
    provenance(item) ?? '',
  );
  root.hidden = false;
}
