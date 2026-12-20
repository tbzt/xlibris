// Bilan annuel : lectures, ajouts, achats ; état actuel de la pile et de la wishlist.

import { statYears, yearStats } from '../reading.js';
import { readingsAsItems } from '../libraries.js';
import { borrowedBy, familyYearStats, familyYears, loanDuration } from '../family.js';
import {
  getAllLibrariesItems, getFamilyReadings, getItems, getLibraries, getLibrary, getReadings, getSettings, getUser, subscribe,
} from '../store.js';
import { el } from './dom.js';
import { formatDay, plural } from './view-helpers.js';

// Singulier et pluriel, pour « 1 jeu de rôle, 3 BD ».
const TYPE_WORDS = {
  livre: ['livre', 'livres'], bd: ['BD', 'BD'], comics: ['comics', 'comics'], jdr: ['jeu de rôle', 'jeux de rôle'],
};
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const euros = (amount) => amount.toLocaleString('fr', { style: 'currency', currency: 'EUR' });

function figure(value, label, note) {
  return el('div', { className: 'stat' },
    el('span', { className: 'stat-value' }, value),
    el('span', { className: 'stat-label' }, label),
    note ? el('span', { className: 'note' }, note) : '');
}

/** Lectures finies par mois : tableau accessible, barres dessinées en CSS. */
function monthTable(counts) {
  const max = Math.max(1, ...counts);
  return el('table', { className: 'month-bars' },
    el('caption', {}, 'Livres terminés par mois'),
    el('thead', {}, el('tr', {}, ...MONTHS.map((month) => el('th', { scope: 'col' }, month)))),
    el('tbody', {}, el('tr', {}, ...counts.map((count) => {
      const bar = el('span', { className: 'bar', 'aria-hidden': 'true' });
      bar.style.height = `${(count / max) * 100}%`;
      return el('td', {}, el('span', { className: 'bar-track' }, bar), el('span', { className: 'bar-value' }, String(count)));
    }))));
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
    const stats = yearStats(items, year, readings);
    const several = getLibraries().length > 1;
    const libraryName = several ? ` — ${getLibrary()?.nom ?? ''}` : '';
    const byType = Object.entries(stats.lusParType).sort((a, b) => b[1] - a[1])
      .map(([type, count]) => `${count} ${TYPE_WORDS[type]?.[count > 1 ? 1 : 0] ?? type}`).join(', ');

    root.replaceChildren(
      el('h1', {}, 'Bilan'),
      el('div', { className: 'choices', role: 'group', 'aria-label': 'Année' }, ...years.map((value) => el('button', {
        type: 'button',
        'aria-pressed': String(value === year),
        onclick: () => {
          year = value;
          render();
          root.querySelector('[aria-pressed="true"]')?.focus();
        },
      }, String(value)))),
      el('section', { 'aria-labelledby': 'stats-reading' },
        el('h2', { id: 'stats-reading' }, `Lectures ${year}`),
        el('div', { className: 'stats-grid' },
          figure(String(stats.lus), stats.lus > 1 ? 'terminés' : 'terminé', byType),
          figure(stats.pages.toLocaleString('fr'), 'pages lues', stats.sansPages ? `${plural(stats.sansPages, 'livre')} sans nombre de pages` : ''),
          figure(String(stats.commences), stats.commences > 1 ? 'commencés' : 'commencé'),
          figure(String(stats.abandonnes), stats.abandonnes > 1 ? 'abandonnés' : 'abandonné')),
        monthTable(stats.lusParMois),
        stats.titresLus.length ? el('details', {}, el('summary', {}, `Livres terminés en ${year}`),
          el('ol', { className: 'record-list' }, ...stats.titresLus.map(({ meta, lecture }) => el('li', {},
            `${meta.titre}${meta.tome ? `, tome ${meta.tome}` : ''}${meta.auteurs?.length ? ` — ${meta.auteurs[0]}` : ''} (${formatDay(lecture.fin)})`)))) : ''),
      el('section', { 'aria-labelledby': 'stats-collection' },
        el('h2', { id: 'stats-collection' }, `Collection ${year}${libraryName}`),
        el('div', { className: 'stats-grid' },
          figure(String(stats.ajoutes), stats.ajoutes > 1 ? 'volumes ajoutés' : 'volume ajouté'),
          figure(String(stats.achats), stats.achats > 1 ? 'achats datés' : 'achat daté', stats.achatsSansPrix ? `${stats.achatsSansPrix} sans prix payé` : ''),
          figure(euros(stats.depense), 'dépensés', 'd\'après les prix payés saisis'))),
      el('section', { 'aria-labelledby': 'stats-now' },
        el('h2', { id: 'stats-now' }, `Aujourd'hui${libraryName}`),
        el('div', { className: 'stats-grid' },
          figure(String(stats.pile), 'à lire', 'possédés, sur la pile'),
          figure(String(stats.enCours), 'en cours', several ? 'toutes bibliothèques' : ''),
          figure(String(stats.wishlist), 'en wishlist'))),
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
