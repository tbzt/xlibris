// S150 : la carte culturelle refaite — chemins, noms à deux pas, places et étiquettes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cultureGraph, farthestFrom, focusGraph, pathBetween, searchNames } from '../js/culture.js';
import { fitView, layoutAround, layoutPath, nextToward, placeLabels, spread } from '../js/map-layout.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const vol = (titre, auteurs, serie, editeur, univers = null) => ({ id: titre, type: 'livre', meta: { titre, auteurs, editeur, serie }, ...(univers ? { univers: { valeur: univers } } : {}) });
const some = [
  vol('A', ['Ana'], 'Lanternes', 'Grand', 'Nord'), vol('B', ['Bo'], 'Marées', 'Grand', 'Nord'), vol('C', ['Bo', 'Cy'], 'Sables', 'Petit'),
  vol('D', ['Dee'], 'Racines', 'Petit'), vol('E', ['Zoé'], 'Seule', 'Autre'),
];

test('Un chemin : chaque pas est fait par des volumes en commun, un éditeur faute de mieux', () => {
  const route = pathBetween(some, 'auteur|ana', 'auteur|cy');
  assert.deepEqual(route.nodes.map(({ nom }) => nom), ['Ana', 'Lanternes', 'Nord', 'Marées', 'Bo', 'Sables', 'Cy']);
  route.links.forEach((link, index) => assert.deepEqual([link.a, link.b].sort(), [route.nodes[index].id, route.nodes[index + 1].id].sort()));
  assert.ok(route.links.every(({ volumes }) => volumes.length));
  assert.ok(pathBetween(some, 'auteur|ana', 'auteur|dee').nodes.some(({ nom }) => nom === 'Petit'), 'aucun autre passage');
  assert.equal(pathBetween(some, 'auteur|ana', 'auteur|zoe'), null);
  assert.equal(pathBetween(some, 'auteur|ana', 'auteur|ana'), null);
  assert.equal(pathBetween(some, 'auteur|ana', 'auteur|dee', ['editeur']), null, 'éditeurs écartés');
});

test('Le plus loin : jamais un éditeur, jamais un nom sans chemin ; rien si tout est proche', () => {
  assert.equal(farthestFrom(some, 'auteur|ana').nom, 'Dee');
  assert.equal(farthestFrom(some, 'auteur|zoe'), null);
});

test('Chercher : le début du nom d\'abord, accents et casse ignorés', () => {
  assert.deepEqual(searchNames(some, 'zoe').map(({ nom }) => nom), ['Zoé']);
  assert.equal(searchNames(some, 'r')[0].nom, 'Racines');
  assert.deepEqual(searchNames(some, '  '), []);
});

test('Un type écarté : la carte se refait sans lui, les auteurs reprennent la place de la série', () => {
  const graph = cultureGraph(some, 20, ['ensemble']);
  assert.ok(graph.nodes.every(({ type }) => type !== 'ensemble'));
  assert.ok(graph.links.some(({ a, b }) => [a, b].sort().join() === 'auteur|ana,univers|nord'));
});

test('À deux pas : la place restante, jamais par un éditeur', () => {
  const graph = focusGraph(some, 'ensemble|lanternes', 20, [], true);
  assert.deepEqual(graph.nodes.filter(({ par }) => par).map(({ nom, par }) => [nom, par]), [['Marées', 'univers|nord']]);
  assert.equal(graph.masques, 0);
  assert.ok(focusGraph(some, 'ensemble|lanternes', 20).nodes.every(({ par }) => !par));
});

const crowd = Array.from({ length: 28 }, (_, i) => ({ id: `n${i}`, type: ['auteur', 'ensemble', 'univers', 'editeur'][i % 4], ...(i > 18 ? { par: `n${(i % 9) + 1}` } : {}) }));
const boxes = new Map(crowd.map(({ id }, i) => [id, { width: i ? 70 : 160, height: i ? 60 : 150 }]));

test('Autour d\'un centre : il ne bouge pas, tous sont placés, aucun n\'en recouvre un autre', () => {
  for (const frame of [{ width: 900, height: 640 }, { width: 350, height: 540 }]) {
    const places = layoutAround(crowd, boxes, frame);
    assert.deepEqual(places.get('n0'), { x: 0, y: 0 });
    assert.equal(places.size, crowd.length);
    const all = [...places].map(([id, place]) => ({ ...place, ...boxes.get(id) }));
    for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= (a.width + b.width) / 2 - 1 || Math.abs(a.y - b.y) >= (a.height + b.height) / 2 - 1);
  }
  assert.equal(layoutAround([crowd[0]], boxes, { width: 300, height: 300 }).size, 1);
});

test('Étiquettes : aucune sur une autre ni sur une forme ; en s\'approchant, davantage', () => {
  const points = Array.from({ length: 30 }, (_, i) => ({ id: String(i), x: 20 + (i % 6) * 34, y: 20 + Math.floor(i / 6) * 34, half: { x: 8, y: 8 }, width: 70, height: 16 }));
  const near = points.map((point) => ({ ...point, x: point.x * 4, y: point.y * 4 }));
  const count = (list, frame) => placeLabels(list, frame).size;
  assert.ok(count(points, { width: 240, height: 200 }) < count(near, { width: 960, height: 800 }));
  assert.ok(placeLabels([{ ...points[0], x: 2, y: 2, forced: true }], { width: 20, height: 20 }).size === 1, 'un nom imposé s\'écrit toujours');
});

test('Regard, chemin et flèches', () => {
  const half = { x: 10, y: 10 };
  const view = fitView([{ x: 0, y: 0, half }, { x: 1000, y: 200, half }], { width: 500, height: 400 }, { margin: 50 });
  assert.ok(Math.abs(-10 * view.k + view.x - 50) < 0.01 && Math.abs(1010 * view.k + view.x - 450) < 0.01);
  const tall = layoutPath(crowd.slice(0, 5), { width: 300, height: 500 });
  assert.ok(tall.get('n4').y > tall.get('n0').y && layoutPath(crowd.slice(0, 1), { width: 3, height: 3 }).size === 1);
  const grid = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 50, y: 5 }, { id: 'c', x: 5, y: 50 }];
  assert.deepEqual(['ArrowRight', 'ArrowDown', 'ArrowLeft'].map((key) => nextToward(grid, 'a', key)), ['b', 'c', null]);
  assert.equal(spread([{ id: 'x', x: 0, y: 0, width: 10, height: 10 }, { id: 'y', x: 0, y: 0, width: 10, height: 10 }]).length, 2);
});

test('Feuille et modules : chargés, gardés hors ligne, aucune couleur en dur', () => {
  const worker = read('sw.js');
  for (const file of ['css/culture.css', 'js/ui/culture-stage.js', 'js/map-layout.js']) assert.ok(worker.includes(`'${file}'`), file);
  assert.ok(read('index.html').includes('css/culture.css'));
  assert.doesNotMatch(read('css/culture.css').replace(/transparent 55%, #000 58%/g, ''), /#[0-9a-f]{3,8}\b|rgb\(/i);
});
