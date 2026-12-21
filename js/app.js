// Démarrage et navigation par fragment d'URL (compatible GitHub Pages).

import { getLibrary, getStatus, getSync, getUser, subscribe } from './store.js';
import { renderSettings } from './ui/settings.js';
import { renderInventory, renderMaintenance } from './ui/inventory.js';
import { renderCollection } from './ui/collection.js';
import { renderDenied } from './ui/denied.js';
import { mountInvitationsBanner } from './ui/invitations-banner.js';
import { mountLibraryPicker } from './ui/library-picker.js';
import { renderSignIn } from './ui/sign-in.js';
import { renderSourcesTest } from './ui/sources-test.js';
import { queueScanLaunch, renderScan } from './ui/scan.js';
import { renderStats } from './ui/stats.js';
import { applyTheme } from './ui/theme-picker.js';

const loading = (root) => {
  root.innerHTML = '<p class="note">Ouverture de la bibliothèque…</p>';
};

/** La collection exige un compte autorisé ; les réglages restent accessibles (clés API). */
const withAccount = (ready) => (root) => ({ loading, 'signed-out': renderSignIn, denied: renderDenied, ready })[getStatus()](root);
const routes = {
  '#/': { title: 'Collection', render: withAccount(renderCollection) },
  '#/scanner': { title: 'Scanner', render: withAccount(renderScan) },
  '#/bilan': { title: 'Bilan', render: withAccount(renderStats) },
  '#/entretien': { title: 'Entretien', render: withAccount(renderMaintenance) },
  '#/inventaire': { title: 'Inventaire', render: withAccount(renderInventory) },
  '#/reglages': { title: 'Réglages', render: renderSettings },
  '#/sources': { title: 'Essai des sources', render: renderSourcesTest },
};

// Raccourcis d'application (S24, manifest.webmanifest) : ouvrent le Scanner dans un mode, caméra prête.
const SCAN_LAUNCHES = { '#/verifier': 'verifier', '#/ajouter': 'ajouter' };

const view = document.getElementById('view');
const syncStatus = document.getElementById('sync');
let cleanup = null;

function navigate({ moveFocus = true } = {}) {
  if (Object.hasOwn(SCAN_LAUNCHES, location.hash)) {
    queueScanLaunch(SCAN_LAUNCHES[location.hash]); // consommé quand le Scanner s'affiche, compte ouvert
    history.replaceState(null, '', '#/scanner');
  }
  const hash = Object.hasOwn(routes, location.hash) ? location.hash : '#/';
  const route = routes[hash];
  document.title = `${route.title} — Bibliothèque`;
  for (const link of document.querySelectorAll('nav a')) {
    if (link.getAttribute('href') === hash) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  cleanup?.();
  view.onkeydown = null; // raccourcis posés par la vue précédente
  cleanup = route.render(view) ?? null;
  if (moveFocus) {
    view.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

function showSync() {
  const { pendingWrites, fromCache, error } = getSync();
  let text = '';
  if (error) text = error;
  else if (getStatus() === 'ready' && !navigator.onLine) text = 'Hors ligne : copie locale';
  else if (pendingWrites) text = 'Envoi des modifications…';
  else if (getStatus() === 'ready' && fromCache) text = 'Synchronisation…';
  syncStatus.textContent = text;
}

// Une nouvelle vue n'est construite qu'au changement de compte, d'état ou de bibliothèque ;
// les vues suivent elles-mêmes les changements d'items.
let shown = '';
subscribe(() => {
  applyTheme();
  showSync();
  const current = `${getStatus()}:${getUser()?.uid ?? ''}:${getLibrary()?.id ?? ''}`;
  if (current !== shown) {
    shown = current;
    navigate({ moveFocus: false });
  }
});

// S44 : le défilement est géré ici et par la Collection (retour là où on l'avait laissée), pas par le navigateur.
history.scrollRestoration = 'manual';
// S44 : « Aller au contenu », premier arrêt du clavier ; un bouton, car l'adresse (#/…) sert déjà à la navigation.
document.querySelector('.skip-link').addEventListener('click', () => (view.querySelector('[data-skip-target]') ?? view).focus());

window.addEventListener('hashchange', () => navigate());
window.addEventListener('online', showSync);
window.addEventListener('offline', showSync);
mountLibraryPicker(document.getElementById('library'));
mountInvitationsBanner(document.getElementById('invitations'));
applyTheme();
shown = `${getStatus()}::`;
navigate({ moveFocus: false });

// Application installable et démarrage hors ligne (sw.js). Échec sans conséquence : le site reste utilisable en ligne.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((error) => console.warn('Service worker non installé :', error));
}
