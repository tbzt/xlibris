import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { bridges, cultureGraph, layoutGraph } from '../js/culture.js';

const book = (titre, type, auteurs, editeur, meta = {}, univers = null) => ({ id: titre, type, meta: { titre, auteurs, editeur, ...meta }, ...(univers ? { univers: { valeur: univers } } : {}) });
const some = [
  book('A', 'jdr', ['Ana Vell'], 'Fictif', { gamme: 'Lanternes' }, 'Septentrion'),
  book('B', 'jdr', ['ana vell', 'Bo Lind'], 'Fictif', { gamme: 'lanternes' }, 'Septentrion'),
  book('C', 'livre', ['Bo Lind'], 'Petit Format', {}, 'Septentrion'),
  book('D', 'livre', ['Collectif'], null),
];
const linked = ({ links }, a, b) => links.some((link) => [link.a, link.b].sort().join() === [a, b].sort().join());

test('Liens : la série au centre, sinon l\'auteur ; orthographes réunies ; un collectif ne relie personne', () => {
  const graph = cultureGraph(some, 20);
  const byId = Object.fromEntries(graph.nodes.map((node) => [node.id, node]));
  assert.deepEqual(Object.keys(byId).sort(), ['auteur|ana vell', 'auteur|bo lind', 'editeur|fictif', 'editeur|petit format', 'ensemble|lanternes', 'univers|septentrion']);
  assert.deepEqual([byId['ensemble|lanternes'].nom, byId['ensemble|lanternes'].nombre, byId['auteur|ana vell'].nombre], ['lanternes', 2, 2]);
  assert.ok(linked(graph, 'auteur|ana vell', 'ensemble|lanternes') && linked(graph, 'ensemble|lanternes', 'editeur|fictif'));
  assert.equal(linked(graph, 'auteur|ana vell', 'editeur|fictif'), false, 'déjà dit par la gamme');
  assert.ok(linked(graph, 'auteur|bo lind', 'univers|septentrion'));
  assert.equal(graph.masques, 0);
  assert.deepEqual(bridges(graph).map(({ nom, rayons }) => [nom, rayons.length]), [['Septentrion', 2], ['Bo Lind', 2]]);
  assert.deepEqual(cultureGraph([], 20).nodes, []);
});

const many = Array.from({ length: 400 }, (_, i) => book(`T${i}`, ['livre', 'bd', 'jdr', 'album'][i % 4], [`Auteur ${(i * 7) % 60}`], `Éditeur ${(i * 3) % 14}`, i % 4 === 1 ? { serie: `Série ${i % 20}` } : i % 4 === 2 ? { gamme: `Gamme ${i % 11}` } : {}, i % 5 ? null : `Univers ${i % 4}`));

test('Carte bornée : aucun nom isolé, éditeurs au quart, noms absents comptés, toujours la même', () => {
  for (const limit of [7, 12, 24]) {
    const graph = cultureGraph(many, limit);
    assert.ok(graph.nodes.length <= limit && graph.nodes.length > limit / 2, String(limit));
    assert.ok(graph.nodes.every(({ voisins }) => voisins.length));
    assert.ok(graph.nodes.filter(({ type }) => type === 'editeur').length <= Math.ceil(limit / 4) + 1);
    assert.ok(graph.masques > 0);
    assert.deepEqual(cultureGraph(many, limit).nodes.map(({ id }) => id), graph.nodes.map(({ id }) => id));
  }
});

test('Dessin : aucune étiquette n\'en recouvre une autre ni ne sort, du téléphone au grand écran', () => {
  for (const [width, height, limit, box] of [[327, 440, 12, { width: 100, height: 50 }], [279, 440, 7, { width: 190, height: 80 }], [1200, 600, 24, { width: 112, height: 56 }]]) {
    const graph = cultureGraph(many, limit);
    const result = layoutGraph(graph, new Map(graph.nodes.map(({ id }) => [id, box])), { width, height });
    const places = [...result.places.values()];
    for (const [i, a] of places.entries()) {
      assert.ok(a.x >= box.width / 2 - 0.1 && a.x <= width - box.width / 2 + 0.1 && a.y <= result.height, `${width} : dans le cadre`);
      for (const b of places.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= box.width || Math.abs(a.y - b.y) >= box.height, `${width} : recouvrement`);
    }
  }
});

test('Service worker : les modules suivent la page, jamais un mélange de versions', async () => {
  const source = (await readFile(new URL('../sw.js', import.meta.url), 'utf8')).replace('NETWORK_TIMEOUT_MS = 4000', 'NETWORK_TIMEOUT_MS = 20');
  const listeners = {};
  let delay = 0;
  const cache = { match: async (request) => ({ from: 'copie', url: request.url ?? request }), put: async () => {} };
  const response = { ok: true, from: 'reseau', clone: () => ({}) };
  const context = vm.createContext({
    URL, Map, setTimeout, Promise, Error, caches: { open: async () => cache, keys: async () => [] },
    fetch: () => new Promise((resolve) => { setTimeout(() => resolve(response), delay); }),
    self: { addEventListener: (name, handler) => { listeners[name] = handler; }, registration: { scope: 'https://x.example/app/' }, location: { origin: 'https://x.example' } },
  });
  vm.runInContext(source, context);
  const get = async (path, ids, mode = 'cors') => {
    let answer;
    listeners.fetch({ request: { method: 'GET', url: `https://x.example/app/${path}`, mode }, ...ids, respondWith: (promise) => { answer = promise; } });
    return (await answer).from;
  };
  assert.equal(await get('', { resultingClientId: 'neuve' }, 'navigate'), 'reseau');
  delay = 60;
  assert.equal(await get('js/a.js', { clientId: 'neuve' }), 'reseau', 'page neuve : un module lent est attendu');
  assert.equal(await get('', { resultingClientId: 'ancienne' }, 'navigate'), 'copie', 'réseau trop lent : page gardée');
  delay = 0;
  assert.equal(await get('js/a.js', { clientId: 'ancienne' }), 'copie', 'ses modules aussi, même si le réseau revient');
  assert.equal(await get('js/a.js', { clientId: 'inconnue' }), 'reseau');
});
