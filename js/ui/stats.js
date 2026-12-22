// Bilan annuel : lectures, ajouts, achats ; état actuel de la pile et de la wishlist.

import { statYears, yearStats } from '../reading.js';
import { readingKey, readingsAsItems } from '../libraries.js';
import { MONTH_NAMES, collectionHistory, enrichReadings, monthlySpending, readingTops, yearStory } from '../insights.js';
import { borrowedBy, familyYearStats, familyYears, loanDuration } from '../family.js';
import {
  getAllLibrariesItems, getFamilyReadings, getItems, getLibraries, getLibrary, getReadings, getSettings, getUser, subscribe,
} from '../store.js';
import { createColorLookup } from '../spine.js';
import { agree, capitalize, countOf } from '../words.js';
import { queueRecordOpen } from './collection.js';
import { el } from './dom.js';
import { periodShelf } from './shelf-view.js';
import { formatDay, plural } from './view-helpers.js';

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const euros = (amount) => amount.toLocaleString('fr', { style: 'currency', currency: 'EUR' });

/** « dont 2 en wishlist et 2 empruntées » (S43, D32) ; rien si tout ce qui a été ajouté est possédé. */
function addedNote({ ajoutesWishlist: wished, ajoutesEmprunts: borrowed }) {
  const parts = [wished && `${wished} en wishlist`, borrowed && `${borrowed} ${agree(borrowed, 'empruntée', 'empruntées')}`].filter(Boolean);
  return parts.length ? `dont ${parts.join(' et ')}` : '';
}

/** Chiffres-clés (S49) : [[valeur, libellé, note]] ; un zéro ne s'affiche pas. */
function figures(entries) {
  const shown = entries.filter(([value]) => value);
  return shown.length ? el('ul', { className: 'figures' }, ...shown.map(([value, label, note]) => el('li', {},
    el('span', { className: 'figure-value' }, value.toLocaleString('fr')),
    el('span', { className: 'figure-label' }, label),
    note ? el('span', { className: 'note' }, note) : ''))) : '';
}

/** Dépenses par mois : tableau accessible, barres dessinées en CSS ; un mois sans dépense n'a ni barre ni zéro (S49). */
function spendingTable(amounts) {
  const max = Math.max(...amounts);
  return el('table', { className: 'month-bars' },
    el('caption', {}, 'Dépenses par mois (prix payés)'),
    // S40 (D11) : initiale sur téléphone (« janv.févr.mars » se collaient) ; le nom abrégé reste lu.
    el('thead', {}, el('tr', {}, ...MONTHS.map((month) => el('th', { scope: 'col' },
      el('span', { className: 'month-long' }, month), el('span', { className: 'month-short', 'aria-hidden': 'true' }, month.charAt(0).toUpperCase()))))),
    el('tbody', {}, el('tr', {}, ...amounts.map((amount) => {
      if (!amount) return el('td', {}, el('span', { className: 'visually-hidden' }, '0 €'));
      const bar = el('span', { className: 'bar', 'aria-hidden': 'true' });
      bar.style.height = `${(amount / max) * 100}%`;
      return el('td', {}, el('span', { className: 'bar-track' }, bar), el('span', { className: 'bar-value' }, `${Math.round(amount)} €`));
    }))));
}

/** L'année en étagère (S49) : les dos des lectures terminées, dans l'ordre, une étiquette par mois. */
function yearShelf(read, byKey, items) {
  const groups = MONTH_NAMES.map((name, month) => ({
    name: capitalize(name),
    items: read.filter(({ lecture }) => Number(lecture.fin.slice(5, 7)) === month + 1).toReversed() // du premier au dernier
      .map((reading) => byKey.get(reading.id) ?? reading),
  })).filter((group) => group.items.length);
  if (!groups.length) return '';
  const here = new Set(items.map(({ id }) => id));
  return periodShelf(groups, {
    colorOf: createColorLookup([...items, ...read]),
    hrefOf: ({ id }) => (here.has(id) ? '#/' : null),
    onPick: queueRecordOpen,
  }, 'Lectures terminées, par mois');
}

/** Ajouts et achats de l'année, en une phrase ou deux. */
function collectionStory(stats) {
  const added = stats.ajoutes ? `${countOf(stats.ajoutes, 'fiche ajoutée', 'fiches ajoutées')}${addedNote(stats) ? `, ${addedNote(stats)}` : ''}.` : 'Aucune fiche ajoutée.';
  if (!stats.achats) return added;
  const unpriced = stats.achatsSansPrix ? ` (${stats.achatsSansPrix} sans prix payé)` : '';
  return `${added} ${countOf(stats.achats, 'achat daté', 'achats datés')}${stats.depense ? `, ${euros(stats.depense)} en tout` : ''}${unpriced}.`;
}

/** « Les plus lus » : trois listes courtes (auteurs, univers, éditeurs). */
function topsBlock(all) {
  // S49 : un nom lu une seule fois n'est pas « le plus lu ».
  const tops = Object.fromEntries(Object.entries(all).map(([key, entries]) => [key, entries.filter(({ nombre }) => nombre > 1)]));
  const column = (title, entries) => (entries.length ? el('div', {},
    el('h3', {}, title),
    el('ol', { className: 'record-list' }, ...entries.map(({ nom, nombre }) => el('li', {}, `${nom} (${nombre})`)))) : '');
  if (!tops.auteurs.length && !tops.univers.length && !tops.editeurs.length) return '';
  return el('div', { className: 'stats-tops' },
    column('Auteurs', tops.auteurs), column('Univers', tops.univers), column('Éditeurs', tops.editeurs));
}

/** Collection d'année en année : volumes entrés, dépensé, totaux cumulés. */
function historyTable({ years, sansDate }) {
  if (!years.length) return '';
  return el('details', {},
    el('summary', {}, 'La collection d\'année en année'),
    el('table', { className: 'family-table' },
      el('caption', { className: 'visually-hidden' }, 'Volumes possédés et prix payés, par année d\'achat ou d\'ajout'),
      el('thead', {}, el('tr', {}, ...['Année', 'Entrés', 'Dépensé', 'Volumes (cumul)', 'Dépensé (cumul)'].map((label) => el('th', { scope: 'col' }, label)))),
      el('tbody', {}, ...years.toReversed().map(({ annee, entres, depense, volumes, depenseCumulee }) => el('tr', {},
        el('th', { scope: 'row' }, String(annee)), el('td', {}, String(entres)), el('td', {}, euros(depense)),
        el('td', {}, String(volumes)), el('td', {}, euros(depenseCumulee)))))),
    el('p', { className: 'note' }, `Datés par l'achat, sinon par l'ajout dans l'application ; seuls les prix payés saisis comptent.${sansDate ? ` ${plural(sansDate, 'volume')} sans date, compté${sansDate > 1 ? 's' : ''} dès le départ.` : ''}`));
}

/**
 * Bilan familial : lectures terminées de l'année par membre (ceux qui partagent leurs lectures),
 * et volumes qu'on m'a prêtés dans les bibliothèques des autres.
 */
function familySection(family, year) {
  if (!family) return el('p', { className: 'note' }, 'Lecture des bilans de la famille…');
  const { readings, borrowed } = family;
  const libraryNames = new Map(getLibraries().map(({ id, nom }) => [id, nom]));
  const members = familyYearStats(readings, year);
  const today = new Date().toISOString().slice(0, 10);
  const sharing = getSettings().partageLectures;
  return el('section', { 'aria-labelledby': 'stats-family' },
    el('h2', { id: 'stats-family' }, `Famille ${year}`),
    members.length ? el('table', { className: 'family-table' },
      el('caption', { className: 'visually-hidden' }, `Lectures terminées en ${year}, par membre`),
      el('thead', {}, el('tr', {},
        el('th', { scope: 'col' }, 'Membre'), el('th', { scope: 'col' }, 'Terminés'), el('th', { scope: 'col' }, 'Pages'))),
      el('tbody', {}, ...members.map(({ nom, lus, pages, titres }) => el('tr', {},
        el('th', { scope: 'row' }, el('details', {}, el('summary', {}, nom),
          el('ol', { className: 'record-list' }, ...titres.map(({ titre, tome, fin, bibliotheque }) => el('li', {},
            `${titre}${tome ? `, tome ${tome}` : ''} (${formatDay(fin)}${libraryNames.size > 1 ? `, ${libraryNames.get(bibliotheque) ?? ''}` : ''})`))))),
        el('td', {}, String(lus)),
        el('td', {}, pages.toLocaleString('fr')))))) : el('p', {}, `Aucune lecture terminée en ${year} parmi les membres qui partagent leurs lectures.`),
    el('p', { className: 'note' }, sharing
      ? 'Vos lectures sont visibles des membres de vos bibliothèques (Réglages → Famille).'
      : 'Vos lectures ne sont pas partagées : les autres membres ne les voient pas. Pour les partager : Réglages → Famille.'),
    borrowed.length ? el('div', {},
      el('h3', {}, 'On vous a prêté'),
      el('ul', { className: 'record-list' }, ...borrowed.map(({ library, item, pret }) => el('li', {},
        `${item.meta.titre}${item.meta.tome ? `, tome ${item.meta.tome}` : ''} — « ${library.nom} », depuis le ${formatDay(pret.depuis)} (${loanDuration(pret.depuis, today)})`)))) : '');
}

export function renderStats(root) {
  const currentYear = new Date().getFullYear();
  let year = currentYear;
  // Bilan familial : seulement si une bibliothèque compte d'autres membres ; lu une fois à l'ouverture.
  const shared = getLibraries().some(({ membresIds }) => (membresIds?.length ?? 0) > 1);
  let family = null;
  let alive = true;
  if (shared) {
    Promise.all([getFamilyReadings(), getAllLibrariesItems()]).then(([readings, groups]) => {
      family = { readings, borrowed: borrowedBy(groups, getUser()?.uid) };
      if (alive) render();
    }).catch(() => {
      family = { readings: [], borrowed: [] };
      if (alive) render();
    });
  }

  function render() {
    const items = getItems();
    const readings = readingsAsItems(getReadings()); // mes lectures, toutes bibliothèques
    const years = [...new Set([...statYears(items, currentYear, readings), ...(family ? familyYears(family.readings, currentYear) : [])])]
      .sort((a, b) => b - a);
    if (!years.includes(year)) year = currentYear;
    // Lectures de la bibliothèque affichée : complétées par le volume (éditeur, univers des lectures antérieures à S18).
    const libraryId = getLibrary()?.id;
    const byKey = new Map(items.map((item) => [readingKey(libraryId, item.id), item]));
    const stats = yearStats(items, year, enrichReadings(readings, byKey));
    const tops = readingTops(stats.titresLus);
    const spending = monthlySpending(items, year);
    const several = getLibraries().length > 1;
    const libraryName = several ? ` — ${getLibrary()?.nom ?? ''}` : '';
    const [headline, ...story] = yearStory(stats, tops, currentYear);

    root.replaceChildren(
      el('h1', {}, 'Bilan'),
      years.length > 1 && el('div', { className: 'choices segmented', role: 'group', 'aria-label': 'Année' }, ...years.map((value) => el('button', {
        type: 'button',
        'aria-pressed': String(value === year),
        onclick: () => {
          year = value;
          render();
          root.querySelector('[aria-pressed="true"]')?.focus();
        },
      }, String(value)))) || '',
      el('section', { 'aria-labelledby': 'stats-reading' },
        el('h2', { id: 'stats-reading', className: 'visually-hidden' }, `Lectures ${year}`),
        el('p', { className: 'story' }, headline),
        story.length ? el('p', { className: 'story-more' }, story.join(' ')) : '',
        yearShelf(stats.titresLus, byKey, items),
        topsBlock(tops),
        stats.titresLus.length ? el('details', {}, el('summary', {}, `Liste des lectures terminées en ${year}`),
          el('ol', { className: 'record-list' }, ...stats.titresLus.map(({ meta, lecture, possession }) => el('li', {},
            `${meta.titre}${meta.tome ? `, tome ${meta.tome}` : ''}${meta.auteurs?.length ? ` — ${meta.auteurs[0]}` : ''} (${formatDay(lecture.fin)}${possession === 'emprunte' ? ', médiathèque' : ''})`)))) : ''), // S33 (R1)
      el('section', { 'aria-labelledby': 'stats-collection' },
        el('h2', { id: 'stats-collection' }, `Collection ${year}${libraryName}`),
        el('p', { className: 'story-more' }, collectionStory(stats)),
        stats.depense ? spendingTable(spending) : '',
        historyTable(collectionHistory(items))),
      el('section', { 'aria-labelledby': 'stats-now' },
        el('h2', { id: 'stats-now' }, `Aujourd'hui${libraryName}`),
        figures([[stats.pile, 'à lire'], [stats.enCours, 'en cours', several ? 'toutes bibliothèques' : ''], [stats.wishlist, 'en wishlist']])
          || el('p', { className: 'note' }, 'Ni pile à lire, ni lecture en cours, ni wishlist.')),
      shared ? familySection(family, year) : '',
      el('p', { className: 'note' }, 'Les dates de lecture se mettent à jour quand vous changez le statut d\'un volume ; elles restent modifiables dans « Modifier ».'));
  }

  render();
  const stop = subscribe(render);
  return () => {
    alive = false;
    stop();
  };
}
