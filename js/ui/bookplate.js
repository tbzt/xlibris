// Pages qui s'ouvrent sur un ex-libris (S80, S115) : « Chez vous », la page du compte, où mène l'ex-libris de la barre ; et la page
// de garde d'une autre bibliothèque affichée. La même mise en page, le même atelier.

import { lastBackupDay } from '../backup.js';
import { categoryOf } from '../catalog.js';
import { mainLibraryId } from '../libraries.js';
import { rangesOf } from '../ranges.js';
import { seriesDocId } from '../series.js';
import {
  getAnthologies, getCircle, getExlibris, getItems, getLibraries, getLibrary, getProfile, getSettings, getShowcase, getStatus, getTrophies, getUser,
  ownsLibrary, saveProfile, selectLibrary, signIn, signOut, subscribe,
} from '../store.js';
import { cleanTrophies } from '../trophies.js';
import { countOf } from '../words.js';
import { lastBackups } from './backup-panel.js';
import { el } from './dom.js';
import { exlibrisWorkshop } from './exlibris.js';
import { bookplate, bookplateText } from './plate.js';
import { formatDay } from './view-helpers.js';

/** « 412 volumes : 141 jeux de rôle, 120 bandes dessinées, 96 romans et 55 autres. » */
function contents(items) {
  const owned = items.filter(({ possession }) => possession === 'possede');
  if (!owned.length) return 'Les rayonnages attendent leur premier volume.';
  const counts = new Map();
  for (const item of owned) {
    const { label, plural } = categoryOf(item);
    const entry = counts.get(label) ?? { label, plural, count: 0 };
    counts.set(label, { ...entry, count: entry.count + 1 });
  }
  const all = [...counts.values()].sort((a, b) => b.count - a.count);
  const lower = (text) => (/^[A-Z]{2}/.test(text) ? text : text.charAt(0).toLocaleLowerCase('fr') + text.slice(1));
  const parts = all.slice(0, 3).map(({ label, plural, count }) => countOf(count, lower(label), lower(plural)));
  const rest = all.slice(3).reduce((sum, { count }) => sum + count, 0);
  if (rest) parts.push(countOf(rest, 'autre'));
  return `${countOf(owned.length, 'volume')}\u00a0: ${parts.join(', ').replace(/, ([^,]*)$/, ' et $1')}.`;
}

/** Une partie du sommaire : un nom par ligne, et ce qu'il contient, ou « pas encore » : on le trouve avant de s'en être servi. */
const section = (id, title, lines) => el('section', { className: 'plate-contents', 'aria-labelledby': `${id}-title` },
  el('h2', { id: `${id}-title` }, title),
  el('ul', {}, ...lines.filter(Boolean).map(([href, label, note = '']) => el('li', {}, el('a', { href }, label), note ? el('span', { className: 'note' }, note) : ''))));
const some = (count, one, many) => (count ? countOf(count, one, many) : 'pas encore');

/** Ce que contient la bibliothèque affichée (S84, F13) : chaque écran sans onglet y a sa ligne. */
function shelves(title, { labels = false } = {}) {
  const items = getItems();
  const owned = items.filter(({ possession }) => possession === 'possede').length;
  return section('shelves', title, [
    ['#/gamme', 'Gammes', some(rangesOf(items).length, 'gamme')],
    ['#/serie', 'Séries', some(new Set(items.map(seriesDocId).filter(Boolean)).size, 'série')], // S106, et tomes manquants (S114)
    ['#/florileges', 'Florilèges', some(getAnthologies().length, 'florilège')],
    ['#/inventaire', 'Inventaire', owned ? `${countOf(owned, 'volume')}, valeur, impression` : 'pas encore'],
    labels && ['#/etiquettes', 'Étiquettes à imprimer', 'à coller dans vos livres'],
  ]);
}

const trophyLine = () => ['#/trophees', 'Trophées', some(Object.keys(cleanTrophies(getTrophies()).obtenus).length, 'trophée')]; // S107 : jamais ce qui reste à gagner
const yearLine = () => ['#/recit', 'Récit de l\'année', `${new Date().getFullYear()}, mois par mois`];
function circleLine() {
  const { amis, recues } = getCircle();
  return ['#/cercle', 'Cercle', recues.length ? countOf(recues.length, 'invitation reçue', 'invitations reçues') : some(amis.length, 'ami')];
}

/** Un ex-libris en grand, et ce que describe() met à côté ; « Composer » ouvre l'atelier, qui garde ce qui est en cours. */
function platePage(root, describe) {
  let editing = false;
  let message = '';
  let shown = '';
  const figure = el('figure', { className: 'plate-figure' });
  const show = (design) => figure.replaceChildren(bookplate(design), el('figcaption', { className: 'visually-hidden' }, bookplateText(design)));

  function render() {
    if (editing) return;
    const { design, save, side } = describe();
    const compose = el('button', { type: 'button', className: 'plate-compose', onclick: () => {
      editing = true;
      message = '';
      const workshop = exlibrisWorkshop({ design, save, onChange: show, onDone: (saved, text = '') => {
        editing = false;
        shown = '';
        message = text;
        render();
        root.querySelector('.plate-compose')?.focus();
      } });
      root.querySelector('.plate-side').replaceChildren(workshop);
      root.querySelector('.bookplate-page').classList.add('is-editing');
      workshop.querySelector('button, input').focus({ preventScroll: true });
    } }, 'Composer mon ex-libris');
    const page = el('div', { className: 'plate-side' }, ...side(compose, el('p', { className: 'note', role: 'status' }, message)));
    const key = JSON.stringify(design) + page.outerHTML;
    if (key === shown) return; // rien de neuf : ni focus perdu, ni volet refermé
    shown = key;
    show(design);
    root.replaceChildren(el('div', { className: 'bookplate-page' }, figure, page));
  }
  render();
  return subscribe(render);
}

/** Page de garde de la bibliothèque affichée, quand ce n'est pas la vôtre (la vôtre est « Chez vous »). */
export function renderBookplate(root) {
  if (getLibrary()?.id === mainLibraryId(getUser()?.uid)) { // ancienne adresse, liens « composez votre ex-libris »
    location.replace('#/chez-vous');
    return null;
  }
  return platePage(root, () => {
    const library = getLibrary();
    const mine = ownsLibrary(library);
    const main = getLibraries().find(({ id }) => id === mainLibraryId(getUser()?.uid));
    return {
      design: getExlibris(),
      side: (compose, status) => [
        el('h1', {}, library?.nom ?? 'Ex-libris'),
        el('p', {}, contents(getItems())),
        el('div', { className: 'actions' }, el('a', { className: 'button primary', href: '#/' }, 'Entrer dans la bibliothèque'), mine ? compose : '',
          main ? el('button', { type: 'button', onclick: () => selectLibrary(main.id) }, 'Voir la mienne') : ''),
        status,
        shelves('Sommaire', { labels: mine }),
      ],
    };
  });
}

const SETTINGS = [
  ['apparence', 'Apparence', 'style, ambiance'],
  ['bibliotheques', 'Bibliothèques', 'membres, partage'],
  ['sauvegarde', 'Sauvegarde'],
  ['tableur', 'Importer un tableur'],
  ['avance', 'Avancé', 'clés des sources, relais, outils'],
];
/** S115 : une ligne par réglage, qui ouvre l'écran Réglages au bon endroit. Sans compte ouvert, seulement ce qui reste réglable. */
function settings(ready) {
  const id = getLibrary()?.id;
  const day = ready && id ? lastBackupDay(getSettings().sauvegardes?.[id], lastBackups()[id]) : null; // S85 : la même que le rappel
  return section('settings', 'Réglages', SETTINGS.filter(([key]) => ready || ['apparence', 'avance'].includes(key))
    .map(([key, label, note]) => [`#/reglages?ouvrir=${key}`, label, key === 'sauvegarde' ? (day ? `la dernière le ${formatDay(day)}` : 'pas encore') : note]));
}

/** Compte connecté, et de quoi en sortir. */
function account() {
  const user = getUser();
  const status = el('p', { role: 'status' });
  const button = el('button', { type: 'button', onclick: async () => { // l'écran se redessine à la déconnexion
    button.disabled = true;
    try {
      await signOut();
    } catch (error) {
      status.textContent = error.message;
      button.disabled = false;
    }
  } }, 'Se déconnecter');
  return el('section', { className: 'plate-contents', 'aria-labelledby': 'account-title' },
    el('h2', { id: 'account-title' }, 'Compte'),
    el('p', {}, [user.displayName, user.email].filter(Boolean).join(', ')),
    el('details', { className: 'note' }, el('summary', {}, 'Identifiant technique'), el('code', {}, user.uid)),
    el('div', { className: 'actions' }, button), status);
}

/** Sans bibliothèque ouverte (non connecté, compte refusé) : se connecter, et ce qui se règle sur cet appareil. */
function renderOutside(root) {
  const status = el('p', { role: 'status' });
  const button = el('button', { type: 'button', className: 'primary', onclick: async () => {
    button.disabled = true;
    status.textContent = '';
    try {
      await signIn();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  } }, 'Se connecter avec Google');
  root.replaceChildren(el('h1', {}, 'Chez vous'),
    getStatus() === 'loading' ? el('p', { className: 'note' }, 'Vérification du compte…')
      : getUser() ? account() : el('div', {}, el('p', { className: 'note' }, 'Non connecté.'), el('div', { className: 'actions' }, button), status),
    settings(false));
}

/** « Chez vous » (S115) : votre ex-libris, toujours le vôtre, et tout ce qui n'a pas d'onglet. */
export function renderHome(root) {
  if (getStatus() !== 'ready') {
    renderOutside(root);
    return null; // redessiné par js/app.js quand l'état du compte change
  }
  return platePage(root, () => {
    const design = getProfile();
    const library = getLibrary();
    const isMain = library?.id === mainLibraryId(getUser()?.uid);
    const showcase = ownsLibrary(library) && getShowcase();
    return {
      design,
      save: saveProfile,
      side: (compose, status) => [
        el('h1', {}, 'Chez vous'),
        el('p', { className: 'home-name' }, design.nom, design.devise ? el('span', {}, ` « ${design.devise} »`) : ''),
        isMain ? el('p', {}, contents(getItems())) : '',
        el('div', { className: 'actions' }, compose), status,
        section('you', 'Vous', [trophyLine(), yearLine()]),
        shelves(isMain ? 'Vos rayons' : library?.nom ?? 'Vos rayons', { labels: true }),
        section('circle', 'Vos proches', [circleLine(), ['#/reglages?ouvrir=famille', 'Famille', getSettings().partageLectures ? 'lectures partagées' : 'lectures non partagées'],
          ownsLibrary(library) && ['#/vitrine', 'Vitrine', showcase ? 'en ligne' : 'pas encore']]),
        settings(true),
        account(),
      ],
    };
  });
}
