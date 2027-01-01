// Démarrage et navigation par fragment d'URL (compatible GitHub Pages).

import { getLibrary, getStatus, getSync, getUser, refreshViews, subscribe } from './store.js';
import { syncText } from './sync.js';
import { renderSettings } from './ui/settings.js';
import { renderInventory } from './ui/inventory.js';
import { renderMaintenance } from './ui/upkeep.js';
import { renderCollection } from './ui/collection.js';
import { renderAccess } from './ui/access.js';
import { renderDenied } from './ui/denied.js';
import { keepCopy } from './keep-copy.js';
import { mountRemovalsBanner } from './ui/removals-banner.js';
import { mountRequestsBanner } from './ui/requests-banner.js';
import { mountInvitationsBanner } from './ui/invitations-banner.js';
import { mountUpdateNote } from './ui/update-note.js';
import { renderSignIn } from './ui/sign-in.js';
import { renderSourcesTest } from './ui/sources-test.js';
import { sharedContent } from './share.js';
import { queueScanLaunch, queueScanShared, renderScan } from './ui/scan.js';
import { renderColophon } from './ui/colophon.js';
import { renderShowcase } from './ui/showcase.js';
import { renderChronicle } from './ui/chronicle.js';
import { renderCircle } from './ui/circle.js';
import { renderBookplate, renderHome } from './ui/bookplate.js';
import { mountMenuButton } from './ui/home-menu.js';
import { renderLabels } from './ui/labels.js';
import { renderAnthologies } from './ui/anthologies.js';
import { renderRange } from './ui/range.js';
import { renderSeriesAlbum } from './ui/series-album.js';
import { renderNames } from './ui/names.js';
import { renderTrophies } from './ui/trophies.js';
import { watchVisits } from './ui/guardian-visit.js';
import { watchGuardian } from './ui/guardian-watch.js';
import { watchTrophies } from './ui/trophy-watch.js';
import { watchNews } from './watch-run.js';
import { renderNews } from './ui/news.js';
import { watchSearch } from './background-search.js';
import { applyTheme } from './ui/theme-picker.js';
import { screenHash } from './volume-link.js';
import { el } from './ui/dom.js';
import { forgetLayers, mayLeave, setLeaveGuard } from './ui/back-stack.js';

const loading = (root) => {
  root.innerHTML = '<p class="note">Ouverture de la bibliothèque…</p>';
};

/** La collection exige un compte autorisé ; les réglages restent accessibles (clés API). */
const withAccount = (ready) => (root) => ({ loading, 'signed-out': renderSignIn, denied: renderDenied, ready })[getStatus()](root);
const routes = {
  '#/': { title: 'Collection', render: withAccount(renderCollection) },
  '#/scanner': { title: 'Ajouter', render: withAccount(renderScan) },
  '#/bilan': { title: 'Colophon', render: withAccount(renderColophon) },
  '#/entretien': { title: 'Collation', render: withAccount(renderMaintenance) },
  '#/inventaire': { title: 'Inventaire', render: withAccount(renderInventory) },
  '#/gamme': { title: 'Gamme', render: withAccount(renderRange) }, // S55 : « #/gamme?nom=… »
  '#/serie': { title: 'Série', render: withAccount(renderSeriesAlbum) }, // S106 : l'album, « #/serie?id=… »
  '#/nouveautes': { title: 'Nouveautés', render: withAccount(renderNews) }, // S180
  '#/index': { title: 'Index', render: withAccount(renderNames) }, // S131 : « #/index?sorte=…&nom=… »
  '#/trophees': { title: 'Trophées', render: withAccount(renderTrophies) }, // S107
  '#/florileges': { title: 'Florilèges', render: withAccount(renderAnthologies) }, // S66 : « #/florileges?id=… »
  '#/recit': { title: 'Récit de l\'année', render: withAccount(renderChronicle) }, // S71 : « #/recit?annee=… »
  '#/cercle': { title: 'Cercle', render: withAccount(renderCircle) }, // S82 : « #/cercle?ami=… »
  '#/acces': { title: 'Accès', render: withAccount(renderAccess) }, // S128 : administrateur
  '#/chez-vous': { title: 'Votre ex-libris', render: withAccount(renderHome) }, // S115 ; ouvert depuis le menu (S116)
  '#/ex-libris': { title: 'Ex-libris', render: withAccount(renderBookplate) }, // S80 : page de garde de la bibliothèque affichée
  '#/etiquettes': { title: 'Étiquettes', render: withAccount(renderLabels) }, // S115
  '#/vitrine': { title: 'Vitrine', render: withAccount(renderShowcase) }, // S64
  '#/reglages': { title: 'Réglages', render: renderSettings },
  '#/sources': { title: 'Essai des sources', render: renderSourcesTest },
};

// Raccourcis d'application (S24, manifest.webmanifest) : le Scanner, caméra prête. « #/verifier » : icônes posées avant la S188.
const SCAN_LAUNCHES = ['#/ajouter', '#/verifier'];

/** Écran d'une adresse, sans ses paramètres ; la Collection si elle est inconnue. */
const screenOf = (address) => {
  const [path] = screenHash(address).split('?'); // « #/volume?id=… » (S191) : la Collection, une fiche ouverte
  return Object.hasOwn(routes, path) ? path : '#/';
};

const view = document.getElementById('view');
const syncStatus = document.getElementById('sync');
let cleanup = null;

function navigate({ moveFocus = true } = {}) {
  if (SCAN_LAUNCHES.includes(location.hash)) {
    queueScanLaunch(); // consommé quand le Scanner s'affiche, compte ouvert
    history.replaceState(null, '', '#/scanner');
  }
  const hash = screenOf(location.hash);
  const route = routes[hash];
  document.title = `${route.title} — Tlön`;
  for (const link of document.querySelectorAll('nav a')) {
    if (link.getAttribute('href') === hash) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  forgetLayers(); // S45 : menus, panneaux, sélection de la vue quittée
  setLeaveGuard(null);
  cleanup?.();
  view.dataset.screen = hash.slice(2) || 'collection'; // S68 : les styles composent chaque écran
  view.onkeydown = null; // raccourcis posés par la vue précédente
  try {
    cleanup = route.render(view) ?? null;
  } catch (error) { // S193 : un écran qui échoue le dit ; les autres restent ouverts
    console.error(error);
    cleanup = null;
    view.replaceChildren(el('div', { className: 'range-page' }, el('h1', {}, 'Cet écran n\'a pas pu s\'afficher'),
      el('p', {}, 'Vos fiches ne sont pas touchées, et les autres écrans restent ouverts. ', el('a', { href: '#/reglages?ouvrir=sauvegarde' }, 'Faire une sauvegarde')),
      el('p', { className: 'note' }, `Erreur : ${error.message}`)));
  }
  if (moveFocus) {
    view.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

// S85 (revue n° 3, F9) : combien reste à envoyer, hors ligne comme en ligne ; « Tout est envoyé. » quelques secondes quand
// la dernière modification en attente arrive au serveur.
let hadPending = false;
let sentTimer = 0;
function showSync() {
  const sync = getSync();
  const text = getStatus() === 'denied' ? '' : syncText(sync, { online: navigator.onLine, ready: getStatus() === 'ready' }); // S128 : l'écran le dit mieux
  const pending = sync.pendingWrites || sync.pendingCount > 0;
  if (hadPending && !pending && !text && navigator.onLine) {
    clearTimeout(sentTimer);
    syncStatus.textContent = 'Tout est envoyé.';
    sentTimer = setTimeout(() => { if (syncStatus.textContent === 'Tout est envoyé.') syncStatus.textContent = ''; }, 4000);
  } else if (text || syncStatus.textContent !== 'Tout est envoyé.') {
    syncStatus.textContent = text;
  }
  hadPending = pending;
}

/** Écran d'ouverture (S65) : effacé dès que l'on sait quoi montrer — la bibliothèque, la connexion ou un refus. */
function dismissSplash() {
  const splash = document.getElementById('splash');
  if (!splash || getStatus() === 'loading') return;
  splash.classList.add('is-done');
  setTimeout(() => splash.remove(), 400);
}

// Une nouvelle vue n'est construite qu'au changement de compte, d'état ou de bibliothèque ;
// les vues suivent elles-mêmes les changements d'items.
let shown = '';
let copyAsked = false;
subscribe(() => {
  if (!copyAsked && getStatus() === 'ready') { copyAsked = true; keepCopy(); } // S195
  applyTheme();
  showSync();
  const current = `${getStatus()}:${getUser()?.uid ?? ''}:${getLibrary()?.id ?? ''}`;
  if (current !== shown) {
    shown = current;
    navigate({ moveFocus: false });
  }
  dismissSplash();
});

watchSearch(); // S123 : ce qui manque aux fiches se cherche en fond
watchNews(); // S180 : ce qui paraît de vos auteurs et de vos séries
watchTrophies(); // S107 : un palier gagné s'annonce après le geste
watchGuardian(); // un trait acquis par le gardien se note avec sa date
watchVisits(); // il passe de temps en temps dans la Collection

// S74 : ouvert par « Partager » depuis une autre application ; l'adresse reçue quitte aussitôt celle de la page.
const shared = sharedContent(location.search);
if (shared) {
  queueScanShared(shared);
  history.replaceState(null, '', `${location.pathname}#/scanner`);
}

// S44 : le défilement est géré ici et par la Collection (retour là où on l'avait laissée), pas par le navigateur.
history.scrollRestoration = 'manual';
// S44 : « Aller au contenu », premier arrêt du clavier ; un bouton, car l'adresse (#/…) sert déjà à la navigation.
document.querySelector('.skip-link').addEventListener('click', () => (view.querySelector('[data-skip-target]') ?? view).focus());

/**
 * S45 : un onglet (ou un lien interne) touché. L'onglet de l'écran affiché ramène en haut de page et referme ce qui est
 * ouvert (la vue l'écoute : « reselect ») ; un autre écran n'est quitté que si la vue l'accepte (saisie en cours).
 */
document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[href^="#/"]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const target = link.getAttribute('href');
  const current = screenOf(location.hash);
  if (target === current && link.closest('nav, .masthead')) {
    event.preventDefault();
    view.dispatchEvent(new CustomEvent('reselect'));
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return;
  }
  if (target !== current && !mayLeave(() => { location.hash = target; })) event.preventDefault();
});

// S191 : une fiche ouverte ou fermée change l'adresse, pas l'écran ; la Collection la suit elle-même (collection.js).
window.addEventListener('hashchange', ({ oldURL, newURL }) => {
  const [from, to] = [oldURL, newURL].map((url) => screenHash(new URL(url).hash));
  if (from === '#/' && to === '#/') return;
  navigate();
});
window.addEventListener('online', showSync);
window.addEventListener('offline', showSync);
mountMenuButton(document.getElementById('menu')); // S116
mountInvitationsBanner(document.getElementById('invitations'));
mountRemovalsBanner(document.getElementById('removals')); // S195
mountRequestsBanner(document.getElementById('requests')); // S78
applyTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', refreshViews); // S196
shown = `${getStatus()}::`;
navigate({ moveFocus: false });

// Application installable et démarrage hors ligne (sw.js). Échec sans conséquence : le site reste utilisable en ligne.
const registering = 'serviceWorker' in navigator
  ? navigator.serviceWorker.register('sw.js').catch((error) => { console.warn('Service worker non installé :', error); }) : null;
mountUpdateNote(document.getElementById('update-note'), registering); // S77
