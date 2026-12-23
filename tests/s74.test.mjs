// S74 : partager vers l'application, couvertures hors ligne, rappel de sauvegarde.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';
import { backupDates, backupReminder } from '../js/backup.js';
import { sharedContent } from '../js/share.js';

const share = (values) => sharedContent(`?${new URLSearchParams(Object.fromEntries(Object.entries(values).map(([name, value]) => [`partage_${name}`, value])))}`);

test('Partage : adresse dans son champ ou dans le texte, sans suivi ni nom du site', () => {
  assert.equal(sharedContent(''), null);
  assert.deepEqual(share({ titre: 'Lanternes - Philibert', texte: 'https://www.philibertnet.com/fr/x/123-lanternes.html?utm_source=a&fbclid=b#/1' }),
    { url: 'https://www.philibertnet.com/fr/x/123-lanternes.html', titre: 'Lanternes', code: null });
  assert.deepEqual(share({ texte: 'À voir : https://exemple.test/a' }), { url: 'https://exemple.test/a', titre: 'À voir', code: null });
  assert.equal(share({ texte: 'javascript:alert(1)' }).url, null);
});

test('Partage : ISBN de l\'adresse ou du texte, clé vérifiée', () => {
  assert.equal(share({ url: 'https://www.decitre.fr/livres/le-petit-prince-9782070612758.html' }).code, '9782070612758');
  assert.equal(share({ url: 'https://boutique.test/dp/2070612759/' }).code, '9782070612758');
  assert.equal(share({ texte: 'ISBN 978-2-07-061275-8' }).code, '9782070612758');
  assert.equal(share({ url: 'https://x.test/a-9782070612759.html' }).code, null, 'clé fausse');
  assert.equal(share({ url: 'https://x.test/article/2070612759' }).code, null, 'simple numéro d\'article');
});

test('Rappel de sauvegarde : un mois et des changements, ou jamais faite', () => {
  const items = (maj, count = 20) => Array.from({ length: count }, () => ({ dates: { ajout: '2026-01-01T00:00:00Z', maj } }));
  const today = '2026-12-23';
  assert.deepEqual(backupReminder(items('2026-12-01T00:00:00Z'), { faite: '2026-11-01', today }), { depuis: '2026-11-01', changes: 20 });
  assert.equal(backupReminder(items('2026-10-01T00:00:00Z'), { faite: '2026-11-01', today }), null, 'rien de changé');
  assert.equal(backupReminder(items('2026-12-20T00:00:00Z'), { faite: '2026-12-10', today }), null, 'récente');
  assert.equal(backupReminder(items('x'), { today }).depuis, null);
  assert.equal(backupReminder(items('x', 5), { today }), null, 'petite bibliothèque');
  assert.equal(backupReminder(items('x'), { plusTard: '2027-01-22', today }), null);
  assert.deepEqual(backupDates({ a: { faite: '2026-01-01', x: 1 }, b: { faite: 'hier' }, c: null }), { a: { faite: '2026-01-01' } });
});

/** Service worker exécuté avec un cache et un réseau simulés. */
async function worker(network) {
  const stores = new Map();
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    const key = (request) => (typeof request === 'string' ? request : request.url);
    return { match: async (request) => store.get(key(request))?.clone(), put: async (request, response) => { store.set(key(request), response); }, keys: async () => [...store.keys()], delete: async (request) => store.delete(key(request)) };
  };
  const listeners = {};
  const calls = [];
  const context = {
    URL, Response, Headers, setTimeout, clearTimeout, Promise, console,
    Request: class { constructor(url) { this.url = String(url); this.method = 'GET'; this.mode = 'cors'; } },
    caches: { open, keys: async () => [...stores.keys()], delete: async (name) => stores.delete(name) },
    fetch: async (request, options) => { const url = typeof request === 'string' ? request : request.url; calls.push([url, options?.mode ?? request.mode ?? '']); return network(url, options?.mode ?? request.mode); },
    self: { location: { origin: 'https://app.test' }, registration: { scope: 'https://app.test/x/' }, clients: { claim: async () => {} }, addEventListener: (type, run) => { listeners[type] = run; } },
  };
  vm.runInNewContext(await readFile(new URL('../sw.js', import.meta.url), 'utf8'), context);
  const get = (request) => {
    let answer = null;
    listeners.fetch({ request: { method: 'GET', mode: 'no-cors', destination: '', referrerPolicy: '', ...request }, clientId: '', resultingClientId: 'p', respondWith: (response) => { answer = response; } });
    return answer;
  };
  return { get, calls, stores, listeners };
}
const picture = () => new Response('image', { headers: { 'content-type': 'image/jpeg' } });

test('Couvertures : gardées une fois vues, servies hors ligne, conservées à la mise à jour', async () => {
  let online = true;
  const { get, calls, stores, listeners } = await worker(async () => { if (!online) throw new TypeError('hors ligne'); return picture(); });
  const image = { url: 'https://covers.test/1.jpg', destination: 'image' };
  assert.equal(await (await get(image)).text(), 'image');
  await new Promise((resolve) => { setTimeout(resolve, 5); });
  online = false;
  assert.equal(await (await get(image)).text(), 'image');
  assert.equal(calls.length, 1, 'demandée une seule fois');
  assert.equal(calls[0][1], 'cors');
  await assert.rejects(get({ url: 'https://covers.test/2.jpg', destination: 'image' }));
  let done;
  listeners.activate({ waitUntil: (promise) => { done = promise; } });
  await done;
  assert.ok(stores.has('couvertures-1'));
});

test('Couvertures : un site sans CORS reste affiché, sans copie', async () => {
  const { get, calls, stores } = await worker(async (url, mode) => { if (mode === 'cors') throw new TypeError('CORS'); return picture(); });
  const image = { url: 'https://closed.test/1.jpg', destination: 'image' };
  assert.equal((await get(image)).ok, true);
  assert.equal((await get(image)).ok, true);
  assert.deepEqual(calls.map(([, mode]) => mode), ['cors', 'no-cors', 'no-cors']);
  assert.equal(stores.get('couvertures-1').size, 0);
});

test('Partage : ce qui est partagé ne part pas au serveur et n\'est pas gardé', async () => {
  const { get, calls, stores } = await worker(async () => new Response('page'));
  await get({ url: 'https://app.test/x/?partage_url=https%3A%2F%2Fsecret.test', mode: 'navigate' });
  assert.deepEqual(calls.map(([url]) => url), ['https://app.test/x/']);
  assert.ok([...stores.values()].every((store) => [...store.keys()].every((key) => !key.includes('partage'))));
});
