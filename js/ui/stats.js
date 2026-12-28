// Bilan annuel : lectures, ajouts, achats ; état actuel de la pile et de la wishlist.

import { localDay } from '../day.js';
import { dateReading, doubtfulReadings, expandReadings, statYears, yearStats } from '../reading.js';
import { readingsAsItems } from '../libraries.js';
import { playsSentence, yearPlays } from '../play.js';
import { ME, readerKey, readerName, readingsOf } from '../readers.js';
import { MONTH_NAMES, collectionHistory, enrichReadings, monthlySpending, readingTops, yearStory } from '../insights.js';
import { borrowedBy, familyYearStats, familyYears, loanDuration } from '../family.js';
import {
  getAllLibrariesItems, getFamilyReadings, getItems, getDepartedReadings, getItemsReadBy, getLibraries, getLibraryReader, getLibrary, getReaders, getReadings, getSettings, getUser, saveReadings, subscribe,
} from '../store.js';
import { createColorLookup, describeItem, spineTitle } from '../spine.js';
import { readBySalle, toCloth } from '../style.js';
import { trueRatio } from '../cover-ratio.js';
import { coverImage, plate } from './cover.js';
import { agree, capitalize, countOf } from '../words.js';
import { queueCollectionSearch, queueRecordOpen } from './collection.js';
import { eventYears } from '../chronicle.js';
import { chronicleHref } from './chronicle.js';
import { cultureMap } from './culture-map.js';
import { el } from './dom.js';
import { periodShelf } from './shelf-view.js';
import { offerUndo } from './undo.js';
import { formatDay, plural } from './view-helpers.js';

const wideScreen = window.matchMedia('(min-width: 64rem)');
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const euros = (amount) => amount.toLocaleString('fr', { style: 'currency', currency: 'EUR' });

/** « dont 2 en wishlist et 2 empruntées » (S43, D32) ; rien si tout ce qui a été ajouté est possédé. */
function addedNote({ ajoutesWishlist: wished, ajoutesEmprunts: borrowed, ajoutesAttendus: awaited }) {
  const parts = [wished && `${wished} en wishlist`, borrowed && `${borrowed} ${agree(borrowed, 'empruntée', 'empruntées')}`, awaited && `${awaited} ${agree(awaited, 'attendue')}`].filter(Boolean);
  return parts.length ? `dont ${parts.join(', ').replace(/, ([^,]*)$/, ' et $1')}` : '';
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
    el('caption', {}, 'Dépenses par mois (prix payés et commandes)'),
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

const monthOf = ({ lecture }) => Number(lecture.fin.slice(5, 7)) - 1;

/** Au Rayonnage, sur grand écran (S148) : l'année est un meuble de douze cases, les dos de chaque mois dans la leur ; un mois sans lecture est une case vide. */
function yearCase(read, byKey, items) {
  if (!read.length) return '';
  const here = new Set(items.map(({ id }) => id));
  const ctx = { style: getSettings().style, colorOf: createColorLookup([...items, ...read]), hrefOf: ({ id }) => (here.has(id) ? '#/' : null), onPick: queueRecordOpen };
  const cells = MONTH_NAMES.map((name, month) => {
    const volumes = read.filter((reading) => monthOf(reading) === month).toReversed().map((reading) => byKey.get(reading.id) ?? reading);
    const label = capitalize(name);
    return el('li', { className: !volumes.length ? 'is-bare' : volumes.length > 14 ? 'is-full' : volumes.length > 7 ? 'is-long' : '' },
      volumes.length ? periodShelf([{ name: label, items: volumes }], ctx, `Lectures de ${name}`) : el('p', {}, label));
  });
  // Une seule hauteur de case : les tablettes d'une rangée se suivent.
  const boards = cells.map((cell) => cell.querySelector('ul')).filter(Boolean);
  const tall = Math.max(...boards.map((board) => parseFloat(board.style.getPropertyValue('--tall'))));
  for (const board of boards) board.style.setProperty('--tall', `${tall}px`);
  return el('ol', { className: 'year-case', 'aria-label': 'Lectures terminées, par mois' }, ...cells);
}

/** Au Classique, sur grand écran (S148) : la page de droite est la table des lectures, mois par mois ; elle remplace la liste repliée. */
function yearContents(read, here) {
  const months = MONTH_NAMES.map((name, month) => ({ name, read: read.filter((reading) => monthOf(reading) === month).toReversed() })).filter((month) => month.read.length);
  const line = ({ id, meta, lecture, possession }) => {
    const title = `${meta.titre}${meta.tome ? `, tome ${meta.tome}` : ''}`;
    return el('li', {},
      el('span', { className: 'contents-title' }, here.has(id) ? el('a', { href: '#/', onclick: () => queueRecordOpen(id) }, title) : title,
        meta.auteurs?.length ? el('small', {}, ` ${meta.auteurs[0]}`) : '', possession === 'emprunte' ? el('small', {}, ' (médiathèque)') : ''),
      el('span', { className: 'contents-day' }, formatDay(lecture.fin)));
  };
  return el('div', { className: 'year-contents' }, ...months.map(({ name, read: lines }) => el('section', {}, el('h3', {}, capitalize(name)), el('ol', {}, ...lines.map(line)))));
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
    style: getSettings().style, // S68
    colorOf: createColorLookup([...items, ...read]),
    hrefOf: ({ id }) => (here.has(id) ? '#/' : null),
    onPick: queueRecordOpen,
  }, 'Lectures terminées, par mois');
}

/**
 * L'année au Cabinet (S69) : le nombre de lectures, puis une bande par salle où les couvertures tiennent lieu de barres.
 * Le mois est écrit sous la première lecture qu'il a vue finir ; les dates exactes restent dans la liste repliée.
 */
function yearHall({ year, lus, titresLus }, story, name, byKey, items) {
  const here = new Set(items.map(({ id }) => id));
  const colorOf = createColorLookup([...items, ...titresLus]);
  const face = ({ volume, mois }) => {
    const image = coverImage(volume, { loading: 'lazy' }) ?? plate('', toCloth(colorOf(volume)), spineTitle(volume), volume.meta.tome);
    image.style.setProperty('--ratio', trueRatio(volume));
    const label = describeItem({ ...volume, lecture: null }); // toutes sont lues
    return el('li', {},
      here.has(volume.id) ? el('a', { href: '#/', 'aria-label': label, title: label, onclick: () => queueRecordOpen(volume.id) }, image) : el('span', { role: 'img', 'aria-label': label, title: label }, image),
      el('small', {}, mois ? MONTHS[mois - 1] : ''));
  };
  return el('div', { className: 'year-hall' },
    el('div', { className: 'year-count' },
      el('p', {}, el('span', { className: 'year-number' }, lus.toLocaleString('fr')), ' ',
        el('span', { className: 'year-words' }, `${agree(lus, 'lecture terminée', 'lectures terminées')} ${name ? `par ${name} ` : ''}en ${year}`)),
      story.length ? el('p', { className: 'story-more' }, story.join(' ')) : ''),
    el('div', { className: 'year-bands' }, ...readBySalle(titresLus, (reading) => byKey.get(reading.id) ?? reading).map(({ salle, nom, volumes }) => el('section', { className: 'year-band', 'data-salle': salle },
      el('h3', {}, el('span', { className: 'band-count' }, volumes.length.toLocaleString('fr')), ' ', el('span', {}, nom)),
      el('ul', {}, ...volumes.map(face))))));
}

/** Ajouts et achats de l'année, en une phrase ou deux. */
function collectionStory(stats) {
  const added = stats.ajoutes ? `${countOf(stats.ajoutes, 'fiche ajoutée', 'fiches ajoutées')}${addedNote(stats) ? `, ${addedNote(stats)}` : ''}.` : 'Aucune fiche ajoutée.';
  const spent = stats.depense ? `, ${euros(stats.depense)} en tout` : '';
  // S57 : commandes de l'année qui restent à recevoir ; leur montant est déjà dans la dépense.
  const waiting = stats.commandes ? ` ${countOf(stats.commandes, 'objet commandé, pas encore arrivé', 'objets commandés, pas encore arrivés')}` : '';
  if (!stats.achats) return `${added}${waiting ? `${waiting}${spent}.` : ''}`;
  const unpriced = stats.achatsSansPrix ? ` (${stats.achatsSansPrix} sans prix payé)` : '';
  return `${added} ${countOf(stats.achats, 'achat daté', 'achats datés')}${spent}${unpriced}.${waiting ? `${waiting}.` : ''}`;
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
    el('div', { className: 'table-scroll' }, el('table', { className: 'family-table' },
      el('caption', { className: 'visually-hidden' }, 'Volumes possédés et prix payés, par année d\'achat ou d\'ajout'),
      el('thead', {}, el('tr', {}, ...['Année', 'Entrés', 'Dépensé', 'Volumes (cumul)', 'Dépensé (cumul)'].map((label) => el('th', { scope: 'col' }, label)))),
      el('tbody', {}, ...years.toReversed().map(({ annee, entres, depense, volumes, depenseCumulee }) => el('tr', {},
        el('th', { scope: 'row' }, String(annee)), el('td', {}, String(entres)), el('td', {}, euros(depense)),
        el('td', {}, String(volumes)), el('td', {}, euros(depenseCumulee))))))),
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
  const today = localDay();
  const sharing = getSettings().partageLectures;
  return el('section', { 'aria-labelledby': 'stats-family' },
    el('h2', { id: 'stats-family' }, `Famille ${year}`),
    members.length ? el('div', { className: 'table-scroll' }, el('table', { className: 'family-table' },
      el('caption', { className: 'visually-hidden' }, `Lectures terminées en ${year}, par membre`),
      el('thead', {}, el('tr', {},
        el('th', { scope: 'col' }, 'Membre'), el('th', { scope: 'col' }, 'Terminés'), el('th', { scope: 'col' }, 'Pages'))),
      el('tbody', {}, ...members.map(({ nom, lus, pages, titres }) => el('tr', {},
        el('th', { scope: 'row' }, el('details', {}, el('summary', {}, nom),
          el('ol', { className: 'record-list' }, ...titres.map(({ titre, tome, fin, bibliotheque }) => el('li', {},
            `${titre}${tome ? `, tome ${tome}` : ''} (${formatDay(fin)}${libraryNames.size > 1 ? `, ${libraryNames.get(bibliotheque) ?? ''}` : ''})`))))),
        el('td', {}, String(lus)),
        el('td', {}, pages.toLocaleString('fr'))))))) : el('p', {}, `Aucune lecture terminée en ${year} parmi les membres qui partagent leurs lectures.`),
    el('p', { className: 'note' }, sharing
      ? 'Vos lectures sont visibles des membres de vos bibliothèques (Menu → Famille).'
      : 'Vos lectures ne sont pas partagées : les autres membres ne les voient pas. Pour les partager : Menu → Famille.'),
    borrowed.length ? el('div', {},
      el('h3', {}, 'On vous a prêté'),
      el('ul', { className: 'record-list' }, ...borrowed.map(({ library, item, pret }) => el('li', {},
        `${item.meta.titre}${item.meta.tome ? `, tome ${item.meta.tome}` : ''} — « ${library.nom} », depuis le ${formatDay(pret.depuis)} (${loanDuration(pret.depuis, today)})`)))) : '');
}

/**
 * Lectures datées du jour du catalogage (S56) : proposées, cochées, à sortir du Bilan de l'année d'un geste annulable.
 * state : { open, kept } — décochées et panneau ouvert, gardés quand l'écran se redessine.
 */
function doubtfulBlock(items, year, state) {
  const doubtful = doubtfulReadings(items, year);
  if (!doubtful.length) return '';
  const picked = () => doubtful.filter(({ id }) => !state.kept.has(id));
  const submit = el('button', {
    type: 'button',
    onclick: () => {
      const before = picked();
      saveReadings(before.map((item) => dateReading(item, null)));
      offerUndo(`${countOf(before.length, 'lecture')} sans date, hors des Chiffres de ${year}.`, () => saveReadings(before));
    },
  });
  const refresh = () => {
    const count = picked().length;
    submit.disabled = !count;
    submit.textContent = count ? `Retirer la date de ${countOf(count, 'lecture')}` : 'Aucune lecture cochée';
  };
  refresh();
  const days = [...new Set(doubtful.map(({ lecture }) => lecture.fin))];
  const list = (day) => doubtful.filter(({ lecture }) => lecture.fin === day).map((item) => {
    const box = el('input', {
      type: 'checkbox', id: `doubtful-${item.id}`, checked: !state.kept.has(item.id),
      onchange: () => { state.kept[box.checked ? 'delete' : 'add'](item.id); refresh(); },
    });
    return el('li', {}, box, el('label', { htmlFor: box.id }, `${item.meta.titre}${item.meta.tome ? `, tome ${item.meta.tome}` : ''}`));
  });
  return el('details', { className: 'doubtful', open: state.open, ontoggle: (event) => { state.open = event.target.open; } },
    el('summary', {}, `Lus avant d'être catalogués ? ${countOf(doubtful.length, 'lecture')} à vérifier`),
    el('p', { className: 'note' }, 'Ces livres ont été marqués « Lu » au moment de leur ajout, ou à plusieurs le même jour. Laissez cochés ceux que vous aviez lus avant : ils restent « Lus », sans date, et sortent de ce bilan.'),
    ...days.flatMap((day) => [el('h3', {}, formatDay(day)), el('ul', { className: 'local-list' }, ...list(day))]),
    el('div', { className: 'actions' }, submit));
}

export function renderStats(root) {
  const doubt = { open: false, kept: new Set() };
  const map = { mode: 'annee', centre: null, chemin: [], lien: null, enListe: false }; // carte culturelle (S67, S125)
  const currentYear = new Date().getFullYear();
  const asked = new URLSearchParams(location.hash.split('?')[1] ?? ''); // S71 : retour du récit d'une année
  let year = Number(asked.get('annee')) || currentYear;
  let reader = asked.has('annee') ? asked.get('qui') ?? ME : getLibraryReader().id; // S61 : le Bilan de la personne dont la bibliothèque affichée porte les lectures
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
    const { personnes } = getReaders();
    if (reader !== ME && !personnes.some(({ id }) => id === reader)) reader = ME;
    const name = readerName(getReaders(), reader);
    const items = getItemsReadBy(reader);
    const records = readingsOf([...getReadings(), ...getDepartedReadings()], reader);
    const readings = expandReadings(readingsAsItems(records)); // une entrée par lecture terminée (S60) ; mes lectures, toutes bibliothèques
    const years = [...new Set([...statYears(items, currentYear, readings), ...eventYears(records, reader === getLibraryReader().id ? items : []), ...(family ? familyYears(family.readings, currentYear) : [])])]
      .sort((a, b) => b - a);
    if (!years.includes(year)) year = currentYear;
    // Lectures de la bibliothèque affichée : complétées par le volume (éditeur, univers des lectures antérieures à S18).
    const libraryId = getLibrary()?.id;
    const byKey = new Map(items.map((item) => [readerKey(libraryId, item.id, reader), item]));
    const stats = yearStats(items, year, enrichReadings(readings, byKey));
    const tops = readingTops(stats.titresLus);
    const spending = monthlySpending(items, year);
    const several = getLibraries().length > 1;
    const libraryName = several ? ` — ${getLibrary()?.nom ?? ''}` : '';
    const here = new Set(items.map(({ id }) => id));
    const [headline, ...story] = yearStory(stats, tops, currentYear, name);
    const plays = yearPlays(records, year); // S73
    if (plays.length) story.push(playsSentence(plays));
    const { style } = getSettings();
    const hall = style === 'cabinet' && stats.lus > 0; // S69
    const read = stats.titresLus;
    const spread = wideScreen.matches && read.length > 0 && (style === 'rayonnage' || style === 'classique'); // S148
    const asCase = spread && style === 'rayonnage';
    const asContents = spread && style === 'classique';

    root.replaceChildren(
      personnes.length ? el('div', { className: 'choices segmented', role: 'group', 'aria-label': 'Lectures de' }, ...[{ id: ME, nom: 'Moi' }, ...personnes].map(({ id, nom }) => el('button', {
        type: 'button',
        'aria-pressed': String(id === reader),
        'data-reader': id,
        onclick: () => {
          reader = id;
          render();
          root.querySelector(`[data-reader="${id}"]`)?.focus();
        },
      }, nom))) : '',
      years.length > 1 && el('div', { className: 'choices segmented', role: 'group', 'aria-label': 'Année' }, ...years.map((value) => el('button', {
        type: 'button',
        'aria-pressed': String(value === year),
        'data-year': String(value),
        onclick: () => {
          year = value;
          render();
          root.querySelector('[data-year][aria-pressed="true"]')?.focus();
        },
      }, String(value)))) || '',
      el('section', { 'aria-labelledby': 'stats-reading' },
        el('h2', { id: 'stats-reading', className: 'visually-hidden' }, `Lectures ${year}`),
        hall ? yearHall(stats, story, name, byKey, items) : '',
        el('div', { className: asContents ? 'year-spread' : '' }, el('div', { className: 'year-lead' },
          hall ? '' : el('p', { className: 'story' }, headline),
          !hall && story.length ? el('p', { className: 'story-more' }, story.join(' ')) : '',
          stats.lus || plays.length || (stats.achats && reader === getLibraryReader().id) ? el('p', {}, el('a', { className: 'button', href: chronicleHref(year, reader) }, `Lire ${year}, mois par mois`)) : '',
          reader === getLibraryReader().id ? doubtfulBlock(items, year, doubt) : ''),
        asContents ? yearContents(read, here) : ''),
        hall ? '' : asCase ? yearCase(read, byKey, items) : yearShelf(read, byKey, items),
        topsBlock(tops),
        read.length && !asContents ? el('details', {}, el('summary', {}, `Liste des lectures terminées en ${year}`),
          el('ol', { className: 'record-list' }, ...read.map(({ meta, lecture, possession }) => el('li', {},
            `${meta.titre}${meta.tome ? `, tome ${meta.tome}` : ''}${meta.auteurs?.length ? ` — ${meta.auteurs[0]}` : ''} (${formatDay(lecture.fin)}${possession === 'emprunte' ? ', médiathèque' : ''})`)))) : ''), // S33 (R1)
      // S67 : ce que les lectures de l'année, ou les volumes possédés, ont en commun.
      cultureMap(map, {
        annee: { label: `Lu en ${year}`, volumes: read.map((reading) => byKey.get(reading.id) ?? reading) },
        tout: { label: 'Toute la bibliothèque', volumes: items.filter(({ possession }) => possession === 'possede') },
      }, { hrefOf: ({ id }) => (here.has(id) ? '#/' : null), onOpen: ({ id }) => queueRecordOpen(id), onSearch: queueCollectionSearch, onMap: (nom) => queueCollectionSearch(nom, 'archipel') }),
      el('div', { className: 'stats-side' }, el('section', { 'aria-labelledby': 'stats-collection' },
        el('h2', { id: 'stats-collection' }, `Collection ${year}${libraryName}`),
        el('p', { className: 'story-more' }, collectionStory(stats)),
        stats.depense ? spendingTable(spending) : '',
        historyTable(collectionHistory(items))),
      el('section', { 'aria-labelledby': 'stats-now' },
        el('h2', { id: 'stats-now' }, `Aujourd'hui${libraryName}`),
        figures([[stats.lusSansDate, 'lus, sans date'], [stats.pile, 'à lire'], [stats.enCours, 'en cours', several ? 'toutes bibliothèques' : ''], [stats.wishlist, 'en wishlist'],
          [stats.attendus.objets, agree(stats.attendus.objets, 'attendu'), stats.attendus.engage ? `${euros(stats.attendus.engage)} engagés` : '']])
          || el('p', { className: 'note' }, 'Ni pile à lire, ni lecture en cours, ni wishlist.')),
      shared ? familySection(family, year) : ''),
      el('p', { className: 'note' }, 'Une lecture suivie (à lire, en cours) est datée du jour où vous la marquez « Lu ». Un livre marqué « Lu » directement n\'a pas de date : il ne compte dans aucune année. Tout se corrige sur sa fiche.'));
  }

  render();
  const stop = subscribe(render);
  wideScreen.addEventListener('change', render);
  return () => {
    alive = false;
    wideScreen.removeEventListener('change', render);
    stop();
  };
}
