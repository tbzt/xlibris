// Service worker : démarrage hors ligne de l'application installée (S15).
// Fichiers de l'application : réseau d'abord (toujours la dernière version en ligne), copie locale hors ligne.
// Bibliothèques externes à version épinglée (Firebase, pdf.js, lecteur de codes-barres) : copie locale d'abord.
// Couvertures vues : copie locale d'abord (S74), mille au plus.
// Tout le reste passe sans être gardé : API des sources, Firestore, connexion Google, relais de lecture.
// La liste APP_FILES est contrôlée par tests/sw.test.mjs (tout fichier de js/, css/, icons/ doit y figurer).

const VERSION = '1.171.4';
const CACHE = `bibliotheque-${VERSION}`;
const NETWORK_TIMEOUT_MS = 4000;
// Couvertures vues (S74), pour le mode avion. Gardées d'une version à l'autre : nom hors du préfixe effacé à la mise à jour.
const COVERS = 'couvertures-1';
const MAX_COVERS = 1000;
// Lecteur de texte (S172, js/ocr.js) : 4,7 Mo, gardés eux aussi d'une version à l'autre. Changer ce nom si l'on change de lecteur.
const READER = 'lecteur-texte-7.0.0';
const READER_FILES = ['tesseract.js@7.0.0/', 'tesseract.js-core@7.0.0/', '@tesseract.js-data/fra@1.0.0/'].map((name) => `https://cdn.jsdelivr.net/npm/${name}`);

const APP_FILES = [
  './',
  'css/base.css', 'css/culture.css',
  'css/cabinet.css', 'css/record-phone.css', 'css/tools-phone.css', 'css/tools-wide.css', 'css/pages-phone.css', 'css/life.css',
  'css/classique.css',
  'css/rayonnage.css',
  'css/fonts.css',
  'css/scan.css', 'css/texts.css',
  'css/shelf.css',
  'css/themes.css',
  'fonts/cormorant-garamond-italic-latin-ext.woff2',
  'fonts/cormorant-garamond-italic-latin.woff2',
  'fonts/cormorant-garamond-latin-ext.woff2',
  'fonts/cormorant-garamond-latin.woff2',
  'fonts/inter-latin-ext.woff2',
  'fonts/inter-latin.woff2',
  'fonts/piazzolla-latin.woff2',
  'fonts/piazzolla-latin-ext.woff2',
  'fonts/instrument-sans-latin.woff2',
  'fonts/instrument-sans-latin-ext.woff2',
  'fonts/literata-latin.woff2',
  'fonts/literata-latin-ext.woff2',
  'fonts/source-sans-3-latin.woff2',
  'fonts/source-sans-3-latin-ext.woff2',
  'icons/apple-touch-icon.png',
  'icons/favicon-48.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'index.html',
  'js/access.js',
  'js/filing.js',
  'js/tidy.js',
  'js/spellings.js',
  'js/systems.js',
  'js/app.js',
  'js/arrangement.js',
  'js/backup.js',
  'js/readers.js',
  'js/chronicle.js',
  'js/play.js',
  'js/share.js',
  'js/progress.js',
  'js/upkeep.js',
  'js/keep.js',
  'js/revision.js',
  'js/roles.js',
  'js/names.js',
  'js/notice.js', 'js/order.js',
  'js/ui/names.js',
  'js/ui/conflict-block.js',
  'js/device.js',
  'js/lease.js',
  'js/pages.js',
  'js/reprise.js',
  'js/requests.js',
  'js/profile.js',
  'js/ui/exlibris.js',
  'js/ui/plate.js',
  'js/circle.js',
  'js/ui/circle.js',
  'js/exlibris.js',
  'js/exlibris-ideas.js',
  'js/ui/bookplate.js',
  'js/ui/home-menu.js',
  'js/choices.js',
  'js/ui/catalogue-view.js',
  'js/ui/choice-board.js',
  'js/ui/labels.js',
  'js/ui/requests-banner.js',
  'js/ui/removals-banner.js', 'js/ui/save-file.js', 'js/ui/sheet-export.js', 'js/store/removals.js', 'js/removals.js', 'js/already.js', 'js/keep-copy.js', 'js/spreadsheet-export.js',
  'js/ui/update-note.js',
  'js/ui/upkeep.js',
  'js/background-search.js',
  'js/precise.js',
  'js/ui/ask-series.js',
  'js/sources/bedetheque.js',
  'js/sources/bedetheque-series.js',
  'js/sources/works-pages.js',
  'js/sources/covers.js',
  'js/sources/editions.js',
  'js/cover-url.js',
  'js/ui/chronicle.js',
  'js/arrival.js', 'js/arrivals.js', 'js/readable.js', 'js/passages.js', 'js/branches.js', 'js/departures.js', 'js/phrases.js', 'js/threads.js', 'js/ui/arrival-choice.js', 'js/ui/colophon.js', 'js/ui/departure-form.js', 'js/ui/life.js', 'js/ui/tree-drawing.js',
  'js/ui/readers-settings.js',
  'js/batches.js',
  'js/ui/backup-panel.js',
  'js/burst.js',
  'js/companions.js',
  'js/completion.js',
  'js/cover-color.js',
  'js/deduce.js',
  'js/diagnosis.js',
  'js/duplicates.js',
  'js/estimation.js',
  'js/evidence.js',
  'js/family.js',
  'js/finds.js',
  'js/genre.js',
  'js/guardian.js',
  'js/ui/guardian.js',
  'js/ui/guardian-figure.js',
  'js/ui/guardian-gestures.js',
  'js/ui/guardian-globe.js',
  'js/ui/guardian-motion.js',
  'js/ui/guardian-visit.js',
  'js/ui/guardian-watch.js',
  'css/guardian.css',
  'js/hands.js',
  'js/house.js',
  'js/folding.js',
  'js/games.js',
  'js/pageclip.js',
  'js/next-read.js', 'js/work.js', 'js/nature.js', 'js/now.js',
  'js/firebase-config.js',
  'js/insights.js',
  'js/culture.js',
  'js/ui/culture-map.js', 'js/ui/culture-stage.js', 'js/map-layout.js',
  'js/isbn.js',
  'js/issues.js',
  'js/periodicals.js',
  'js/press-code.js',
  'js/item-edit.js',
  'js/keys.js',
  'js/libraries.js',
  'js/market.js',
  'js/merge.js',
  'js/pdf.js',
  'js/photo.js', 'js/texts.js', 'js/page-text.js', 'js/page-ink.js', 'js/page-clues.js', 'js/page-reading.js', 'js/ocr.js', 'js/page-photos.js', 'js/ui/text-desk.js', 'js/ui/page-texts.js',
  'js/words.js',
  'js/proposals.js',
  'js/publisher.js',
  'js/ranges.js',
  'js/ranking.js',
  'js/recheck.js',
  'js/reading.js',
  'js/scanner.js',
  'js/schema.js',
  'js/search.js',
  'js/series.js',
  'js/expeditions.js',
  'js/sea.js',
  'js/piles.js',
  'js/question.js',
  'js/reserve.js',
  'js/ui/reserve.js',
  'js/places.js',
  'js/coast.js',
  'js/ui/coast-view.js',
  'js/trophies.js',
  'js/sources/bnf.js',
  'js/sources/unimarc.js',
  'js/sources/sudoc.js',
  'js/sources/inventaire.js',
  'js/sources/common.js',
  'js/sources/discogs.js',
  'js/sources/googlebooks.js',
  'js/sources/grog.js',
  'js/sources/index.js',
  'js/sources/musicbrainz.js',
  'js/sources/openlibrary.js',
  'js/sources/philibertrange.js',
  'js/sources/productpage.js',
  'js/sources/wikidata.js',
  'js/sources/wikidatafacts.js',
  'js/sources/wikidatagames.js',
  'js/spine.js',
  'js/stamps.js',
  'js/summary.js', 'js/blurb.js', 'js/sources/summaries.js', 'js/ui/summary-choice.js',
  'js/style.js',
  'js/cover-ratio.js',
  'js/ui/showpiece.js',
  'js/spreadsheet.js',
  'js/store.js', 'js/store/access.js', 'js/store/circle.js', 'js/store/core.js', 'js/store/people.js', 'js/store/profile.js', 'js/store/personal.js', 'js/store/showcases.js', 'js/store/unreadable.js', 'js/store/writes.js',
  'js/sync.js',
  'js/triage.js',
  'js/verify.js',
  'js/volume.js', 'js/volume-link.js',
  'js/ui/back-stack.js',
  'js/ui/bulk-bar.js',
  'js/ui/calm.js',
  'js/ui/free-spot.js',
  'js/ui/queue-panel.js',
  'js/ui/collection.js',
  'js/ui/cover.js',
  'js/ui/access.js',
  'js/ui/denied.js',
  'js/ui/dom.js',
  'js/ui/facts.js',
  'js/ui/page-session.js',
  'js/ui/fold-view.js',
  'js/ui/gesture.js', 'js/ui/take.js', 'js/ui/read.js', 'js/ui/loupe.js',
  'js/ui/magazine-form.js', 'js/ui/gather.js', 'js/ui/leaf.js', 'js/around.js',
  'js/ui/hand.js', 'js/ui/hands-card.js',
  'js/drift.js',
  'js/ui/archipelago-view.js',
  'js/beyond.js',
  'js/ui/beyond-card.js',
  'js/tide.js',
  'js/tide-map.js',
  'js/ui/tide-view.js',
  'js/ui/tide-canvas.js',
  'js/store/session.js',
  'js/common-isles.js',
  'js/map-survey.js',
  'js/ui/inventory.js',
  'js/ui/invitations-banner.js',
  'js/ui/libraries-settings.js',
  'js/ui/list-view.js',
  'js/changes.js', 'js/ui/quick-menu.js', 'js/ui/question.js', 'js/ui/empty.js', 'js/ui/marks.js',
  'js/ui/record-edit.js',
  'js/ui/range.js',
  'js/ui/series-album.js',
  'js/ui/medal.js',
  'js/ui/quick-edit.js', 'js/notice-fields.js',
  'js/ui/trophies.js',
  'js/ui/swipe-card.js',
  'js/ui/trophy-watch.js',
  'js/ui/record.js',
  'js/ui/scan.js',
  'js/ui/settings.js',
  'js/ui/sheet-import.js',
  'js/ui/sheet.js',
  'js/ui/shelf-view.js',
  'js/ui/shelve-scene.js',
  'js/ui/sign-in.js',
  'js/ui/stamp-card.js',
  'js/ui/sources-test.js',
  'js/ui/stats.js',
  'js/ui/theme-picker.js',
  'js/ui/trust-view.js',
  'js/ui/undo.js',
  'js/ui/view-helpers.js',
  'js/ui/wall-view.js',
  'js/version.js',
  'js/day.js',
  'js/media.js',
  'js/borrow.js',
  'js/orders.js',
  'js/sources/campaign.js',
  'js/ui/order-form.js', 'js/ui/lot-form.js', 'js/lots.js', 'js/watch.js', 'js/watch-run.js', 'js/ui/news.js',
  'js/bulk.js',
  'js/catalog.js',
  'js/wish.js',
  'js/showcase.js',
  'js/anthology.js',
  'js/ui/answers.js',
  'js/ui/anthologies.js',
  'js/visits.js',
  'js/vitrine.js',
  'js/ui/showcase.js',
  'js/ui/showcase-view.js',
  'css/vitrine.css',
  'manifest.webmanifest',
];

const PINNED = [
  'https://www.gstatic.com/firebasejs/13.5.1/',
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/',
  'https://cdn.jsdelivr.net/npm/barcode-detector@3.2.6/',
  'https://cdn.jsdelivr.net/npm/zxing-wasm@',
  'https://fastly.jsdelivr.net/npm/zxing-wasm@', // S171 : son fichier .wasm vient de là
];
const FIREBASE_SDK = ['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js']
  .map((file) => `https://www.gstatic.com/firebasejs/13.5.1/${file}`);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // S192 : tout ou rien. Un fichier manque, même au second essai : l'installation échoue, la version en place reste entière et sert
    // encore hors ligne ; le navigateur réessaie à une prochaine ouverture.
    const keep = (url) => cache.add(new Request(url, { cache: 'reload' }));
    const results = await Promise.allSettled([...APP_FILES, ...FIREBASE_SDK].map((url) => keep(url).catch(() => keep(url))));
    const failed = results.find(({ status }) => status === 'rejected');
    if (failed) throw failed.reason;
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if ((key.startsWith('bibliotheque-') && key !== CACHE) || (key.startsWith('lecteur-texte-') && key !== READER)) await caches.delete(key);
    await self.clients.claim();
  })());
});

const scopePath = () => new URL(self.registration.scope).pathname;
const isAppFile = (url) => url.origin === self.location.origin
  && url.pathname.startsWith(scopePath())
  && !/\/(docs|tests|worker)\//.test(url.pathname.slice(scopePath().length - 1));

/**
 * D'où vient la page de chaque onglet (S67) : 'reseau' ou 'copie'. Ses modules suivent la même voie. Auparavant, chaque fichier
 * décidait seul après 4 s : sur un réseau lent, le jour d'une mise à jour, un module ancien pouvait se mêler aux nouveaux.
 */
const origins = new Map();

async function networkFirst(request, { clientId = '', pageId = '' } = {}) {
  const cache = await caches.open(CACHE);
  const origin = origins.get(clientId);
  const copy = async () => await cache.match(request, { ignoreSearch: true })
    ?? (request.mode === 'navigate' ? await cache.match('./') ?? await cache.match('index.html') : undefined);
  const settle = (from) => {
    if (!pageId) return;
    origins.set(pageId, from);
    if (origins.size > 20) origins.delete(origins.keys().next().value);
  };
  if (origin === 'copie') {
    const cached = await copy();
    if (cached) return cached;
  }
  try {
    // no-cache : revalidation auprès du serveur (réponse 304 légère), pour ne jamais mêler deux versions des modules.
    const wanted = fetch(request, { cache: 'no-cache' });
    const response = await (origin === 'reseau' ? wanted // la page est neuve : on attend ses modules, même lents
      : Promise.race([wanted, new Promise((_, reject) => { setTimeout(() => reject(new Error('délai')), NETWORK_TIMEOUT_MS); })]));
    settle('reseau');
    // S192 : la copie n'est plus retouchée ici. Une page ouverte pendant une mise à jour y glissait des fichiers neufs parmi les anciens ; si le
    // réseau tombait alors, l'application ne s'ouvrait plus hors ligne. Seule l'installation écrit la copie, entière.
    return response;
  } catch (error) {
    const cached = await copy();
    if (!cached) throw error;
    settle('copie');
    return cached;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

/**
 * Un fichier du lecteur de texte : la copie d'abord. Demandé avec CORS : son moteur se charge par importScripts, dont la réponse ne se laisse
 * pas garder autrement.
 */
async function reader(request) {
  const cache = await caches.open(READER);
  const cached = await cache.match(request.url);
  if (cached) return cached;
  const response = await fetch(request.url, { mode: 'cors', credentials: 'omit' });
  if (response.ok) await cache.put(request.url, response.clone());
  return response;
}

const closedHosts = new Set(); // sites dont les images ne se laissent pas garder (sans CORS)
let sinceTrim = 0;

/**
 * Image d'un autre site : la copie gardée d'abord, sinon le réseau. Demandée avec CORS : sans cela, le navigateur compte chaque
 * image pour plusieurs mégaoctets dans l'espace du site. Un site qui le refuse est servi comme avant, sans copie.
 */
async function cover(request) {
  const cache = await caches.open(COVERS).catch(() => null);
  const cached = await cache?.match(request.url);
  if (cached) return cached;
  const { host } = new URL(request.url);
  if (!cache || closedHosts.has(host)) return fetch(request);
  let response;
  try {
    response = await fetch(request.url, { mode: 'cors', credentials: 'omit', referrerPolicy: request.referrerPolicy || 'no-referrer' });
  } catch {
    const plain = await fetch(request); // hors ligne : échoue aussi, le site n'est pas mis de côté
    closedHosts.add(host);
    return plain;
  }
  if (!response.ok) return fetch(request);
  if (response.headers.get('content-type')?.startsWith('image/')) {
    const copy = response.clone();
    cache.put(request.url, copy).then(() => trimCovers(cache)).catch(() => {}); // espace plein : l'image s'affiche quand même
  }
  return response;
}

/** Les plus anciennes au-delà de MAX_COVERS sont retirées, de temps en temps. */
async function trimCovers(cache) {
  sinceTrim += 1;
  if (sinceTrim % 25 !== 1) return;
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_COVERS)).map((key) => cache.delete(key)));
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.destination === 'image' && url.origin !== self.location.origin && url.protocol.startsWith('http')) {
    event.respondWith(cover(request));
    return;
  }
  // S74 : ouverture par « Partager ». La page est demandée sans ce qui a été partagé : rien n'en part au serveur, rien n'en est gardé.
  if (request.mode === 'navigate' && isAppFile(url) && [...url.searchParams.keys()].some((name) => name.startsWith('partage_'))) {
    event.respondWith(networkFirst(new Request(self.registration.scope), { pageId: event.resultingClientId }));
    return;
  }
  if (READER_FILES.some((prefix) => request.url.startsWith(prefix))) event.respondWith(reader(request));
  else if (PINNED.some((prefix) => request.url.startsWith(prefix))) event.respondWith(cacheFirst(request));
  else if (isAppFile(url)) event.respondWith(networkFirst(request, { clientId: event.clientId, pageId: request.mode === 'navigate' ? event.resultingClientId : '' }));
});
