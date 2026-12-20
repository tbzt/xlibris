// Écran Inventaire (S16) : inventaire imprimable des volumes possédés, tomes manquants des séries, doublons.

import { findDuplicates, markWanted } from '../duplicates.js';
import { formatNumbers, missingTomes, wishlistTome } from '../series.js';
import { SUPPORT_LABELS, TYPE_LABELS } from '../schema.js';
import { addItems, canEditLibrary, deleteItem, getItems, getLibrary, saveItem, subscribe } from '../store.js';
import { el } from './dom.js';
import { formatDay, plural } from './view-helpers.js';

const today = () => new Date().toISOString().slice(0, 10);
const money = (amount) => amount.toLocaleString('fr', { style: 'currency', currency: 'EUR' });
const titleOf = ({ meta }) => `${meta.titre}${meta.tome ? `, tome ${meta.tome}` : ''}`;

/** Fourchette d'estimation en euros, ou null (une estimation n'existe qu'avec une annonce sourcée). */
function estimateOf({ estimation }) {
  if (!estimation || (estimation.devise && estimation.devise !== 'EUR') || !Number.isFinite(estimation.min)) return null;
  return { min: estimation.min, max: Number.isFinite(estimation.max) ? estimation.max : estimation.min };
}

/** Inventaire des volumes possédés, par type puis par titre : tableau imprimable, totaux. */
function inventoryTable(items) {
  const owned = items.filter(({ possession }) => possession === 'possede')
    .sort((a, b) => a.type.localeCompare(b.type) || titleOf(a).localeCompare(titleOf(b), 'fr', { numeric: true }));
  const paid = owned.filter(({ manuel }) => Number.isFinite(manuel?.prixPaye));
  const estimated = owned.map(estimateOf).filter(Boolean);
  const totalPaid = paid.reduce((sum, { manuel }) => sum + manuel.prixPaye, 0);
  const totalMin = estimated.reduce((sum, { min }) => sum + min, 0);
  const totalMax = estimated.reduce((sum, { max }) => sum + max, 0);
  const byType = Object.keys(TYPE_LABELS).map((type) => [type, owned.filter((item) => item.type === type)]).filter(([, list]) => list.length);

  return el('div', { className: 'inventory' },
    el('p', { className: 'print-only' }, `${getLibrary()?.nom ?? 'Bibliothèque'} — inventaire au ${formatDay(today())}`),
    el('div', { className: 'stats-grid' },
      el('div', { className: 'stat' }, el('span', { className: 'stat-value' }, owned.length.toLocaleString('fr')), el('span', { className: 'stat-label' }, 'volumes possédés')),
      el('div', { className: 'stat' }, el('span', { className: 'stat-value' }, money(totalPaid)), el('span', { className: 'stat-label' }, 'prix payés'),
        el('span', { className: 'note' }, `${paid.length} volume(s) sur ${owned.length} avec un prix saisi`)),
      el('div', { className: 'stat' }, el('span', { className: 'stat-value' }, estimated.length ? (totalMin === totalMax ? money(totalMin) : `${money(totalMin)} à ${money(totalMax)}`) : '—'),
        el('span', { className: 'stat-label' }, 'estimation indicative'),
        el('span', { className: 'note' }, `${estimated.length} volume(s) estimé(s), d'après des annonces sourcées`))),
    ...byType.map(([type, list]) => el('table', { className: 'inventory-table' },
      el('caption', {}, `${TYPE_LABELS[type]} (${list.length})`),
      el('thead', {}, el('tr', {}, ...['Titre', 'Auteur(s)', 'Éditeur', 'Année', 'ISBN / EAN', 'Support', 'Emplacement', 'État', 'Prix payé', 'Estimation']
        .map((label) => el('th', { scope: 'col' }, label)))),
      el('tbody', {}, ...list.map((item) => {
        const estimate = estimateOf(item);
        return el('tr', {},
          el('th', { scope: 'row' }, titleOf(item)),
          el('td', {}, item.meta.auteurs?.join(', ') ?? ''),
          el('td', {}, item.meta.editeur ?? ''),
          el('td', {}, item.meta.annee ? String(item.meta.annee) : ''),
          el('td', {}, item.ids?.isbn ?? item.ids?.ean ?? ''),
          el('td', {}, item.supports.map((support) => SUPPORT_LABELS[support]).join(', ')),
          el('td', {}, item.manuel?.emplacement ?? ''),
          el('td', {}, item.manuel?.etat ?? ''),
          el('td', { className: 'number' }, Number.isFinite(item.manuel?.prixPaye) ? money(item.manuel.prixPaye) : ''),
          el('td', { className: 'number' }, estimate ? (estimate.min === estimate.max ? money(estimate.min) : `${money(estimate.min)} à ${money(estimate.max)}`) : ''));
      })))));
}

/** Séries incomplètes, avec ajout en wishlist des tomes manquants. */
function missingSection(items, editable) {
  const series = missingTomes(items);
  const add = (entry, numbers, button) => {
    addItems(numbers.map((number) => wishlistTome(entry.modele, number, today())));
    button.disabled = true;
    button.textContent = numbers.length > 1 ? `${numbers.length} tomes ajoutés en wishlist` : 'Ajouté en wishlist';
  };
  return el('section', { 'aria-labelledby': 'inventory-missing', className: 'no-print' },
    el('h2', { id: 'inventory-missing' }, 'Tomes manquants'),
    series.length ? el('ul', { className: 'missing-list' }, ...series.map((entry) => {
      const button = el('button', { type: 'button' }, entry.manquants.length > 1 ? `Ajouter les ${entry.manquants.length} en wishlist` : `Ajouter le tome ${entry.manquants[0]} en wishlist`);
      button.addEventListener('click', () => add(entry, entry.manquants, button));
      return el('li', {},
        el('strong', {}, entry.serie), ` (${TYPE_LABELS[entry.type]}) — possédés : ${formatNumbers(entry.possedes)}`,
        entry.wishlist.length ? ` ; en wishlist : ${formatNumbers(entry.wishlist)}` : '',
        el('br'), `Manquent : ${formatNumbers(entry.manquants)}`,
        editable ? el('div', { className: 'actions' }, button) : '');
    })) : el('p', {}, 'Aucun tome manquant : chaque série possédée est complète jusqu\'à son dernier tome numéroté.'),
    el('p', { className: 'note' }, 'D\'après les champs « Série » et « Tome » des fiches (tomes numérotés seulement). Les tomes parus après le dernier possédé ne sont pas connus de l\'application.'));
}

/** Volumes en double : garder chacun exprès, ou en supprimer un. */
function duplicatesSection(items, editable, rerender) {
  const groups = findDuplicates(items);
  const deleteButton = (item) => {
    const button = el('button', { type: 'button', className: 'danger' }, 'Supprimer celui-ci');
    button.addEventListener('click', () => {
      if (!button.dataset.confirm) {
        button.dataset.confirm = 'true';
        button.textContent = 'Confirmer la suppression définitive';
        return;
      }
      deleteItem(item.id);
      rerender();
    });
    return button;
  };
  return el('section', { 'aria-labelledby': 'inventory-duplicates', className: 'no-print' },
    el('h2', { id: 'inventory-duplicates' }, 'Doublons'),
    groups.length ? el('ul', { className: 'duplicate-list' }, ...groups.map(({ raison, items: members }) => el('li', {},
      el('p', {}, el('strong', {}, titleOf(members[0])), ` — ${members.length} fiches, ${raison === 'code' ? 'même ISBN ou EAN' : 'même titre, tome et édition'}`),
      el('ul', {}, ...members.map((item) => el('li', {},
        [
          item.possession === 'wishlist' ? 'en wishlist' : 'possédé',
          item.meta.editeur, item.meta.annee, item.ids?.isbn ?? item.ids?.ean,
          item.manuel?.emplacement && `rangé : ${item.manuel.emplacement}`,
          item.dates?.ajout && `ajouté le ${formatDay(item.dates.ajout.slice(0, 10))}`,
        ].filter(Boolean).join(' · '),
        editable ? ' ' : '', editable ? deleteButton(item) : ''))),
      editable ? el('div', { className: 'actions' }, el('button', {
        type: 'button',
        onclick: () => {
          for (const item of members) if (!item.manuel?.doublonVu) saveItem(markWanted(item));
          rerender();
        },
      }, 'Ce sont des exemplaires voulus')) : ''))) : el('p', {}, 'Aucun doublon repéré.'),
    el('p', { className: 'note' }, 'Repérés par ISBN ou EAN, ou par titre, tome et mention d\'édition identiques.'));
}

export function renderInventory(root) {
  function render() {
    const items = getItems();
    const editable = canEditLibrary();
    root.replaceChildren(
      el('h1', {}, 'Inventaire'),
      el('div', { className: 'actions no-print' },
        el('button', { type: 'button', className: 'primary', onclick: () => window.print() }, 'Imprimer ou enregistrer en PDF')),
      el('p', { className: 'note no-print' }, `${getLibrary()?.nom ?? ''} : volumes possédés, avec prix payés et estimations sourcées. Utile pour une assurance ; le PDF se choisit dans la fenêtre d'impression.`),
      inventoryTable(items),
      missingSection(items, editable),
      duplicatesSection(items, editable, render));
  }
  render();
  return subscribe(() => {
    // Pas de redessin pendant une confirmation de suppression.
    if (!root.querySelector('[data-confirm]')) render();
  });
}
