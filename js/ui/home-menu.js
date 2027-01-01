// Le menu (S116) : en haut à gauche, votre ex-libris et le nom de la bibliothèque affichée. Un appui ouvre un volet
// avec les autres bibliothèques et tout ce qui n'a pas d'onglet. Même bouton dans l'en-tête et, sur téléphone, en tête des
// raccourcis de la Collection ; un seul volet.

import { screenHash } from '../volume-link.js';
import { lastBackupDay } from '../backup.js';
import { ROLE_LABELS, mainLibraryId } from '../libraries.js';
import { namesIndex } from '../names.js';
import { rangesOf } from '../ranges.js';
import { seriesDocId } from '../series.js';
import {
  canEditLibrary, getAccessInbox, getAnthologies, getCircle, getItems, getLibraries, getLibrary, getProfile, getSettings, getShowcase, getStatus, getTrophies, getUpkeep, getUser, getWatch, isAdmin,
  ownsLibrary, selectLibrary, signOut, subscribe,
} from '../store.js';
import { cleanTrophies } from '../trophies.js';
import { pilesNow } from '../background-search.js';
import { pending } from '../watch.js';
import { countOf } from '../words.js';
import { createLayer, mayLeave } from './back-stack.js';
import { lastBackups } from './backup-panel.js';
import { el, icon } from './dom.js';
import { mark } from './plate.js';
import { formatDay } from './view-helpers.js';

/** Une partie du sommaire : un nom par ligne, et ce qu'il contient, ou « pas encore » : on le trouve avant de s'en être servi. */
const section = (id, title, lines) => el('section', { className: 'plate-contents', 'aria-labelledby': `${id}-title` },
  el('h2', { id: `${id}-title` }, title),
  el('ul', {}, ...lines.filter(Boolean).map(([href, label, note = '']) => el('li', {}, el('a', { href }, label), note ? el('span', { className: 'note' }, note) : ''))));
const some = (count, one, many) => (count ? countOf(count, one, many) : 'pas encore');

/** Où en sont les fiches ; rien tant que ce qui a été remis à plus tard n'est pas lu. */
function collationNote() {
  if (getUpkeep() === undefined) return 'vérifier les fiches';
  const ready = pilesNow().valider.length;
  return ready ? `${countOf(ready, 'volume')} à valider` : 'rien à valider';
}

/** Ce qui vient de paraître et attend une réponse. */
function newsNote() {
  const count = pending(getWatch(), getItems()).length;
  return count ? `${countOf(count, 'parution')} à voir` : 'de vos auteurices et de vos séries';
}

/** Ce que contient la bibliothèque affichée (S84, F13) : chaque écran sans onglet y a sa ligne. */
export function shelves(title, { labels = false, guard = false } = {}) {
  const items = getItems();
  const owned = items.filter(({ possession }) => possession === 'possede').length;
  return section('shelves', title, [
    guard && ['#/ex-libris', 'Page de garde', 'son ex-libris'],
    ['#/index', 'Index', some([...namesIndex(items).values()].filter(({ kind }) => kind === 'personne').length, 'nom')], // S131
    ['#/gamme', 'Gammes', some(rangesOf(items).length, 'gamme')],
    ['#/serie', 'Séries', some(new Set(items.map(seriesDocId).filter(Boolean)).size, 'série')], // S106, et tomes manquants (S114)
    canEditLibrary() && ['#/nouveautes', 'Nouveautés', newsNote()], // S180
    ['#/florileges', 'Florilèges', some(getAnthologies().length, 'florilège')],
    ['#/inventaire', 'Inventaire', owned ? `${countOf(owned, 'volume')}, valeur, impression` : 'pas encore'],
    labels && canEditLibrary() && ['#/entretien', 'Collation', collationNote()], // S140 : plus d'onglet
    labels && ['#/etiquettes', 'Étiquettes à imprimer', 'pour vos livres'],
  ]);
}

const trophyLine = () => ['#/trophees', 'Trophées', some(Object.keys(cleanTrophies(getTrophies()).obtenus).length, 'trophée')]; // S107 : jamais ce qui reste à gagner
const yearLine = () => ['#/recit', 'Récit de l\'année', `${new Date().getFullYear()}, mois par mois`];
function circleLine() {
  const { amis, recues } = getCircle();
  return ['#/cercle', 'Cercle', recues.length ? countOf(recues.length, 'invitation reçue', 'invitations reçues') : some(amis.length, 'ami')];
}

const SETTINGS = [
  ['apparence', 'Apparence', 'style, ambiance'],
  ['bibliotheques', 'Membres et partage', 'créer, renommer, inviter'],
  ['sauvegarde', 'Sauvegarde'],
  ['tableur', 'Tableur', 'importer, exporter'],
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
      close();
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

/** Vos bibliothèques, celle qu'on regarde cochée ; rien tant qu'il n'y en a qu'une. */
function libraries() {
  const all = getLibraries();
  if (all.length < 2) return '';
  const uid = getUser()?.uid;
  const active = getLibrary()?.id;
  return el('section', { className: 'plate-contents menu-libraries', 'aria-labelledby': 'menu-libraries-title' },
    el('h2', { id: 'menu-libraries-title' }, 'Bibliothèques'),
    el('ul', {}, ...all.map(({ id, nom, proprietaire, membres }) => el('li', {},
      el('button', { type: 'button', ...(id === active ? { 'aria-current': 'true' } : {}), onclick: () => {
        if (id !== active && !mayLeave()) return;
        close();
        if (id !== active) selectLibrary(id);
      } }, id === active ? icon('check') : '', el('span', {}, nom)),
      proprietaire === uid ? '' : el('span', { className: 'note' }, ROLE_LABELS[membres?.[uid]]?.toLowerCase() ?? 'partagée')))));
}

/** Votre ex-libris, en aplat : il mène à sa page, où on le voit en grand et le compose. */
function head(ready) {
  if (!ready) return el('div', { className: 'menu-head' }, el('p', { className: 'menu-name' }, 'Tlön'), closeButton());
  const profile = getProfile();
  const node = el('div', { className: `menu-head is-${profile.papier}` },
    el('a', { href: '#/chez-vous' }, mark(profile), el('span', {}, el('strong', { className: 'menu-name' }, profile.nom || 'Votre ex-libris'), el('span', {}, 'Voir mon ex-libris'))),
    closeButton());
  node.style.setProperty('--ex', `var(--ex-${profile.couleur})`);
  return node;
}
const closeButton = () => el('button', { type: 'button', className: 'close', 'aria-label': 'Fermer le menu', onclick: close }, icon('close'));

function content() {
  const ready = getStatus() === 'ready';
  if (!ready) {
    return [head(false), el('div', { className: 'menu-body' }, getUser() ? account() : getStatus() === 'loading' ? '' : section('sign-in', 'Compte', [['#/', 'Se connecter']]), settings(false))];
  }
  const library = getLibrary();
  const isMain = library?.id === mainLibraryId(getUser()?.uid);
  const mine = ownsLibrary(library);
  return [head(true), el('div', { className: 'menu-body' },
    libraries(),
    section('you', 'Vous', [trophyLine(), yearLine()]),
    shelves(isMain ? 'Dans cette bibliothèque' : library?.nom ?? 'Dans cette bibliothèque', { labels: true, guard: !isMain }),
    section('circle', 'Vos proches', [circleLine(), ['#/reglages?ouvrir=famille', 'Famille', getSettings().partageLectures ? 'lectures partagées' : 'lectures non partagées'],
      mine && ['#/vitrine', 'Vitrine', getShowcase() ? 'en ligne' : 'pas encore'],
      isAdmin() && ['#/acces', 'Accès', getAccessInbox().nouvelles.length ? countOf(getAccessInbox().nouvelles.length, 'demande', 'demandes') : 'qui peut entrer']]),
    settings(true),
    account())];
}

let dialog = null;
const layer = createLayer(() => dialog?.close()); // Retour referme le volet
function close() {
  layer.sync(false);
  dialog?.close();
}

function open() {
  if (!dialog) {
    dialog = el('dialog', { className: 'home-menu', 'aria-label': 'Menu' });
    dialog.addEventListener('cancel', () => layer.sync(false)); // Échap
    dialog.addEventListener('keydown', (event) => { if (event.key === 'Escape') event.stopPropagation(); }); // ne ferme pas aussi la fiche
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) return close(); // à côté du volet
      const link = event.target.closest('a');
      if (!link) return undefined;
      if (link.getAttribute('href') === screenHash(location.hash)) { // déjà là : le volet se referme, rien d'autre
        event.preventDefault();
        return close();
      }
      // L'écran change : l'étape du volet est laissée à back-stack.js, qui la saute. Sauf si l'écran refuse d'être quitté.
      setTimeout(() => (event.defaultPrevented ? close() : dialog.close()));
      return undefined;
    });
    document.body.append(dialog);
  }
  dialog.replaceChildren(...content());
  dialog.showModal();
  dialog.scrollTop = 0;
  layer.sync(true);
}

/** Remplit le bouton et le tient à jour. Retourne la fonction qui le détache du store. */
export function mountMenuButton(button) {
  const silhouette = button.querySelector('.menu-person');
  const text = el('span', { className: 'menu-library' });
  let shown = null;
  function render() {
    const ready = getStatus() === 'ready';
    const profile = ready ? getProfile() : null;
    const name = ready ? getLibrary()?.nom || 'Bibliothèque' : 'Tlön';
    const key = JSON.stringify([name, profile && [profile.motif, profile.couleur, profile.papier]]);
    if (key === shown) return;
    shown = key;
    text.textContent = name;
    button.setAttribute('aria-label', `${name}, menu`);
    button.replaceChildren(...[profile ? mark(profile) : silhouette, text, icon('chevron')].filter(Boolean));
  }
  button.setAttribute('aria-haspopup', 'dialog');
  button.title = 'Menu';
  button.addEventListener('click', open);
  render();
  return subscribe(render);
}
