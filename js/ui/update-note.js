// Nouvelle version (S77) : une application installée reste ouverte des jours. Quand la suivante est prête, ou qu'un autre appareil
// du compte en utilise une plus récente, une ligne propose de recharger ; jamais d'office, une saisie peut être en cours.

import { compareVersions } from '../keep.js';
import { getSettings, getStatus, subscribe } from '../store.js';
import { APP_VERSION } from '../version.js';
import { mayLeave } from './back-stack.js';
import { el } from './dom.js';

const CHECK_MS = 60 * 60 * 1000; // une vérification par heure au plus, au retour sur l'application

/** registering : promesse de l'enregistrement du service worker, ou null. */
export function mountUpdateNote(root, registering) {
  let ready = false; // le service worker de la nouvelle version a pris la suite
  let dismissed = false;
  const late = () => getStatus() === 'ready' && compareVersions(APP_VERSION, getSettings().version) < 0;

  function render() {
    const show = !dismissed && (ready || late());
    if (root.hidden === !show) return;
    root.hidden = !show;
    root.replaceChildren(...(show ? [el('p', {}, ready ? 'Une nouvelle version est prête. ' : 'Un autre de vos appareils a une version plus récente. ',
      el('button', { type: 'button', className: 'link', onclick: () => { if (mayLeave(() => location.reload())) location.reload(); } }, 'Recharger'), ' · ',
      el('button', { type: 'button', className: 'link', onclick: () => { dismissed = true; render(); } }, 'Plus tard'))] : []));
  }
  render();
  subscribe(render);
  if (!('serviceWorker' in navigator)) return;
  const hadOne = Boolean(navigator.serviceWorker.controller); // première installation : rien à recharger
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadOne) return;
    ready = true;
    dismissed = false;
    render();
  });
  let checked = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !navigator.onLine || Date.now() - checked < CHECK_MS) return;
    checked = Date.now();
    registering?.then((registration) => registration?.update()).catch(() => {}); // réseau capricieux : la fois suivante
  });
}
