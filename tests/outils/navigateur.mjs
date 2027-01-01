// L'application dans un vrai navigateur, Firebase remplacé par le double (S131). Playwright n'est pas une dépendance du dépôt : il est pris
// là où il est installé (PLAYWRIGHT=chemin du module), et l'essai est sauté sans lui.
import { createServer as http } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { couverture, essai } from './collection.mjs';

const ROOT = new URL('../../', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

export async function serve() {
  const server = http(async (request, response) => {
    const asked = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    const path = asked === '/' ? '/index.html' : asked;
    try {
      const file = await readFile(new URL(`.${path}`, ROOT));
      response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'text/plain', 'access-control-allow-origin': '*' }).end(file);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}

/** Ouvre l'application. settings : style, vue… ; copies : taille de la collection ; items, readings : à la place de l'essai. */
export async function openApp(browser, base, { settings = {}, copies = 1, width = 1280, height = 860, items, readings, hash = '#/', ...context } = {}) {
  const page = await (await browser.newContext({ viewport: { width, height }, locale: 'fr-FR', serviceWorkers: 'block', reducedMotion: 'reduce', ...context })).newPage();
  const problems = [];
  page.on('pageerror', (error) => problems.push(error.stack ?? String(error)));
  page.on('console', (message) => { if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) problems.push(message.text()); });
  const home = items ? { items, readings: readings ?? {} } : essai(copies);
  await page.route(/^https:\/\//, (route) => {
    const url = route.request().url();
    if (url.startsWith('https://couvertures.exemple/')) return route.fulfill({ contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: couverture(url) });
    if (url.startsWith('https://www.gstatic.com/firebasejs/')) {
      return route.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: `
        const { createServer, createDevice } = await import('${base}tests/outils/firebase-double.mjs');
        const user = { uid: 'moi', displayName: 'Thomas Essai', email: 'thomas@exemple.fr' };
        const home = globalThis.__home;
        globalThis.__double ??= (() => { const server = createServer(home); return { server, device: createDevice(server, { user }) }; })();
        const api = globalThis.__double.device.api;
        export const { ${API} } = api;` });
    }
    return route.abort();
  });
  const documents = {
    'libraries/moi': { nom: 'Bibliothèque de Thomas', proprietaire: 'moi', membres: { moi: 'proprietaire' }, membresIds: ['moi'], creeLe: '2026-01-01T00:00:00.000Z' },
    'users/moi/settings/migration': { bibliotheques: '2026-01-01', ancienneCopie: false },
    'users/moi/settings/ui': { style: 'cabinet', cabinetAmbiance: 'cabinet', vue: 'mur', ...settings },
    ...Object.fromEntries(home.items.map(({ id, ...item }) => [`libraries/moi/items/${id}`, item])),
    ...Object.fromEntries(Object.entries(home.readings).map(([id, reading]) => [`users/moi/lectures/moi__${id}`, reading])),
  };
  await page.addInitScript((given) => { globalThis.__home = given; }, documents);
  await page.goto(base + hash);
  await page.waitForFunction(() => !document.getElementById('splash') && document.querySelector('#view')?.children.length > 0, null, { timeout: 30000 }).catch((error) => { throw new Error(`L'application ne s'ouvre pas : ${problems.join(' ; ') || error.message}`); });
  return { page, problems, go: async (to) => { await page.evaluate((next) => { location.hash = next; }, to); await page.waitForTimeout(150); } };
}
const API = 'initializeApp, initializeAuth, browserLocalPersistence, browserPopupRedirectResolver, indexedDBLocalPersistence, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, query, where, deleteField, arrayUnion, arrayRemove, setDoc, updateDoc, deleteDoc, writeBatch, waitForPendingWrites, getDoc, getDocFromServer, getDocs, getDocsFromServer, runTransaction, onSnapshot';
