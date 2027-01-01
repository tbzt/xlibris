// Écran Inventaire (S16) : liste imprimable des volumes possédés (assurance), avec ce qui touche à leur valeur (S114) : volumes à
// estimer, cotes des disques. L'Entretien est dans js/ui/upkeep.js depuis S114.

import { titleWithTome } from '../issues.js';
import { localDay } from '../day.js';
import { toEstimate } from '../estimation.js';
import { STALE_DAYS, quotesOverview, refreshQuote, staleQuotes } from '../market.js';
import { currentKeys } from '../sources/index.js';
import { RAYON_LABELS, categoryOf, isMusicType } from '../catalog.js';
import { SUPPORT_LABELS } from '../schema.js';
import { canEditLibrary, getItems, getLibrary, getSignature, getUpkeep, saveItem, subscribe } from '../store.js';
import { isLeft, isPostponed } from '../upkeep.js';
import { agree, countOf } from '../words.js';
import { explain, leave, lineButton } from './answers.js';
import { el } from './dom.js';
import { signature } from './plate.js';
import { formatDay, plural } from './view-helpers.js';

const PAUSE_MS = 1100; // une requête par seconde au plus
const today = () => localDay();
const money = (amount) => amount.toLocaleString('fr', { style: 'currency', currency: 'EUR' });
const titleOf = ({ type, meta }) => titleWithTome(meta, type);

/** Fourchette d'estimation en euros, ou null (une estimation n'existe qu'avec une annonce sourcée). */
function estimateOf({ estimation }) {
  if (!estimation || (estimation.devise && estimation.devise !== 'EUR') || !Number.isFinite(estimation.min)) return null;
  return { min: estimation.min, max: Number.isFinite(estimation.max) ? estimation.max : estimation.min };
}

const rangeText = (range) => (range.min === range.max ? money(range.min) : `${money(range.min)} à ${money(range.max)}`);

/**
 * Colonnes de l'inventaire. S42 (revue design n° 4, D23, D24) : une colonne vide dans toute une catégorie n'est pas
 * montrée (écran et impression) ; sur téléphone, chaque ligne devient une carte : titre, puis « auteur · éditeur ·
 * année » (byline), puis les seuls champs remplis, avec leur intitulé (css/base.css).
 */
const INVENTORY_COLUMNS = [
  { label: 'Auteurice(s)', byline: true, value: (item) => item.meta.auteurs?.join(', ') },
  { label: 'Éditeur', byline: true, value: (item) => item.meta.editeur },
  { label: 'Année', byline: true, value: (item) => (item.meta.annee ? String(item.meta.annee) : '') },
  { label: 'ISBN / EAN', value: (item) => item.ids?.isbn ?? item.ids?.ean },
  { label: 'Support', value: (item) => item.supports.map((support) => SUPPORT_LABELS[support]).join(', ') },
  { label: 'Emplacement', value: (item) => item.manuel?.emplacement },
  { label: 'État', value: (item) => item.manuel?.etat },
  { label: 'Prix payé', number: true, value: (item) => (Number.isFinite(item.manuel?.prixPaye) ? money(item.manuel.prixPaye) : '') },
  { label: 'Estimation', number: true, value: (item) => { const estimate = estimateOf(item); return estimate ? rangeText(estimate) : ''; } },
];

/** Carte de chiffre ; un total nul (« 0,00 € », « — ») passe en retrait, comme au Bilan (S40, D11). */
const figure = (value, label, note) => el('div', { className: /[1-9]/.test(value) ? 'stat' : 'stat is-zero' },
  el('span', { className: 'stat-value' }, value), el('span', { className: 'stat-label' }, label), note ? el('span', { className: 'note' }, note) : '');

/** Inventaire des volumes possédés, par rayon et catégorie (S27) puis par titre : tableau imprimable, totaux. */
function inventoryTable(items) {
  const owned = items.filter(({ possession }) => possession === 'possede')
    .sort((a, b) => categoryOf(a).rank - categoryOf(b).rank || titleOf(a).localeCompare(titleOf(b), 'fr', { numeric: true }));
  const paid = owned.filter(({ manuel }) => Number.isFinite(manuel?.prixPaye));
  const estimated = owned.map(estimateOf).filter(Boolean);
  const totalPaid = paid.reduce((sum, { manuel }) => sum + manuel.prixPaye, 0);
  const totalMin = estimated.reduce((sum, { min }) => sum + min, 0);
  const totalMax = estimated.reduce((sum, { max }) => sum + max, 0);
  const byCategory = new Map();
  for (const item of owned) {
    const { key, plural: name, rayon } = categoryOf(item);
    if (!byCategory.has(key)) byCategory.set(key, { caption: `${RAYON_LABELS[rayon]} › ${name}`, list: [] });
    byCategory.get(key).list.push(item);
  }

  return el('div', { className: 'inventory' },
    el('div', { className: 'print-only inventory-head' }, signature(getSignature()), el('p', {}, `${getLibrary()?.nom ?? 'Bibliothèque'} — inventaire au ${formatDay(today())}`)),
    el('div', { className: 'stats-grid' },
      figure(owned.length.toLocaleString('fr'), agree(owned.length, 'volume possédé', 'volumes possédés')),
      figure(paid.length ? money(totalPaid) : '—', 'prix payés', paid.length ? `${countOf(paid.length, 'volume')} sur ${owned.length.toLocaleString('fr')} avec un prix saisi` : 'aucun prix saisi'), // S195 : « 0,00 € » disait un total
      figure(estimated.length ? rangeText({ min: totalMin, max: totalMax }) : '—', 'estimation indicative',
        estimated.length ? `${countOf(estimated.length, 'volume estimé', 'volumes estimés')}, d'après des annonces sourcées` : 'aucun volume estimé (il faut des annonces sourcées)')),
    ...[...byCategory.values()].map(({ caption, list }) => {
      const columns = INVENTORY_COLUMNS.filter(({ value }) => list.some((item) => value(item)));
      // Rôles explicites : sur téléphone le tableau est affiché en cartes (display: block), qui effacerait sa sémantique.
      return el('table', { className: 'inventory-table', role: 'table' },
        el('caption', {}, `${caption} (${list.length.toLocaleString('fr')})`),
        el('thead', {}, el('tr', { role: 'row' }, ...['Titre', ...columns.map(({ label }) => label)].map((label) => el('th', { scope: 'col', role: 'columnheader' }, label)))),
        el('tbody', {}, ...list.map((item) => el('tr', { role: 'row' },
          el('th', { scope: 'row', role: 'rowheader' }, titleOf(item)),
          ...columns.map(({ label, value, byline, number }) => el('td', {
            className: [byline && 'byline', number && 'number'].filter(Boolean).join(' '),
            'data-label': label,
            role: 'cell',
          }, value(item) ?? ''))))));
    }));
}

const QUOTE_BATCH = 20;

/** Cotes Discogs des disques : total, plus fortes variations, actualisation des cotes anciennes par lots. */
function quotesSection(items, editable) {
  const discs = items.filter(({ type }) => isMusicType(type));
  if (!discs.length) return '';
  const { total, cotes, moves } = quotesOverview(items);
  const stale = staleQuotes(items, today());
  const keys = currentKeys();
  const progress = el('p', { className: 'note', role: 'status' });
  const start = el('button', { type: 'button' }, `Actualiser ${Math.min(QUOTE_BATCH, stale.length)} cote${stale.length > 1 ? 's' : ''} (relevés de plus de ${STALE_DAYS} jours ou absents)`);
  start.addEventListener('click', async () => {
    start.disabled = true;
    const batch = stale.slice(0, QUOTE_BATCH);
    let quoted = 0;
    const problems = [];
    for (const [index, item] of batch.entries()) {
      progress.textContent = `Discogs ${index + 1} sur ${batch.length} : ${titleOf(item)}…`;
      try {
        const result = await refreshQuote(item, keys, today());
        if (result.item !== item) saveItem(result.item);
        if (result.quoted) quoted += 1;
        else problems.push(`${titleOf(item)} : aucun exemplaire en vente`);
      } catch (error) {
        problems.push(`${titleOf(item)} : ${error.message}`);
      }
      if (index < batch.length - 1) await new Promise((resolve) => { setTimeout(resolve, PAUSE_MS); });
    }
    progress.replaceChildren(`${plural(quoted, 'cote')} relevée${quoted > 1 ? 's' : ''} sur ${batch.length}.`,
      problems.length ? el('details', {}, el('summary', {}, `${plural(problems.length, 'disque')} sans cote`),
        el('ul', { className: 'record-list' }, ...problems.map((text) => el('li', {}, text)))) : '');
  });
  return el('section', { 'aria-labelledby': 'inventory-quotes', className: 'no-print' },
    el('h2', { id: 'inventory-quotes' }, 'Cotes des disques'),
    el('p', {}, cotes
      ? `${plural(cotes, 'disque')} coté${cotes > 1 ? 's' : ''} sur Discogs, ${money(total)} au total (prix les plus bas demandés).`
      : 'Aucun disque coté pour le moment.'),
    moves.length ? el('div', {}, el('h3', {}, 'Plus fortes variations'),
      el('ul', { className: 'record-list' }, ...moves.map(({ item, trend }) => el('li', {},
        `${titleOf(item)} : ${money(trend.first.prix)} → ${money(trend.last.prix)} (${trend.ecart > 0 ? '+' : ''}${money(trend.ecart)}, depuis le ${formatDay(trend.first.date)})`)))) : '',
    !keys.discogs ? el('p', { className: 'note' }, 'Saisissez un jeton Discogs dans ', el('a', { href: '#/reglages?ouvrir=avance' }, 'Menu → Avancé'), ' pour relever les cotes.')
      : stale.length && editable ? el('div', { className: 'actions' }, start) : el('p', { className: 'note' }, `Toutes les cotes ont moins de ${STALE_DAYS} jours.`),
    progress,
    el('p', { className: 'note' }, 'Chaque relevé s\'ajoute à l\'historique du disque (fiche → Historique de la cote).'));
}

/** Volumes de valeur sans estimation (S26) : le formulaire d'estimation n'est proposé que pour eux, dans la fiche. */
function valueSection(list, editable) {
  if (!list.length) return '';
  return el('section', { 'aria-labelledby': 'inventory-value', className: 'no-print' },
    el('h2', { id: 'inventory-value' }, 'Volumes de valeur à estimer'),
    el('ul', {}, ...list.map(({ item, raison }) => el('li', {}, el('strong', {}, titleOf(item)), el('span', { className: 'note' }, ` — ${raison} `),
        editable ? lineButton('Laisser tel quel', titleOf(item), () => leave(`valeur:${item.id}`, { id: item.id, texte: 'sans estimation' }, titleOf(item))) : ''))),
    explain('Retenus : prix payé ou d\'origine d\'au moins 30 €, mention de rareté (collector, tirage limité, épuisé, dédicacé… ; l\'étiquette « valeur » suffit), BD, comics ou JdR d\'avant 1990. Dans la fiche : « Estimer la valeur », avec des annonces relevées.', list.length));
}

export function renderInventory(root) {
  const quotes = quotesSection(getItems(), canEditLibrary()); // pas recréée à chaque changement : un relevé peut être en cours
  let open = false;
  function render() {
    const values = toEstimate(getItems()).filter(({ item }) => !isPostponed(getUpkeep(), item.id, today()) && !isLeft(getUpkeep(), `valeur:${item.id}`));
    const worth = values.length || quotes ? el('details', { className: 'upkeep-all no-print', open, ontoggle: ({ target }) => { open = target.open; } },
      el('summary', {}, `Valeur${values.length ? ` : ${countOf(values.length, 'volume')} à estimer` : ''}${quotes ? `${values.length ? ',' : ' :'} cotes des disques` : ''}`),
      valueSection(values, canEditLibrary()), quotes) : '';
    root.replaceChildren(
      el('h1', {}, 'Inventaire'),
      el('div', { className: 'actions no-print' },
        el('button', { type: 'button', className: 'primary', onclick: () => window.print() }, 'Imprimer ou enregistrer en PDF')),
      el('p', { className: 'note no-print' }, `${getLibrary()?.nom ?? ''} : volumes possédés, avec prix payés et estimations sourcées. Utile pour une assurance ; le PDF se choisit dans la fenêtre d'impression.`),
      worth,
      inventoryTable(getItems()),
      el('p', { className: 'note no-print' }, 'Doublons, fiches à compléter : ', el('a', { href: '#/entretien' }, 'Collation'), '. Tomes manquants : ', el('a', { href: '#/serie' }, 'Séries'), '.'));
  }
  render();
  return subscribe(render);
}
