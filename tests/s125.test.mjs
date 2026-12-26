// S125 : la carte culturelle — une phrase, des liens expliqués, un nom au centre.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allNames, bridges, cultureGraph, focusGraph, layoutGraph, strongestLink } from '../js/culture.js';

const vol = (titre, type, auteurs, editeur, meta = {}, univers = null) => ({ id: titre, type, meta: { titre, auteurs, editeur, ...meta }, ...(univers ? { univers: { valeur: univers } } : {}) });
const some = [
  vol('A', 'jdr', ['Ana Vell'], 'Fictif', { gamme: 'Lanternes' }, 'Septentrion'),
  vol('B', 'jdr', ['Ana Vell', 'Bo Lind'], 'Fictif', { gamme: 'Lanternes' }, 'Septentrion'),
  vol('C', 'livre', ['Bo Lind'], 'Petit Format', {}, 'Septentrion'),
];
const titles = ({ volumes }) => volumes.map(({ id }) => id);

test('Un trait dit quels volumes le font', () => {
  const link = cultureGraph(some, 20).links.find(({ a, b }) => [a, b].includes('auteur|bo lind') && [a, b].includes('univers|septentrion'));
  assert.deepEqual([link.nombre, titles(link)], [1, ['C']]); // B passe par la gamme
  for (const { nombre, volumes } of cultureGraph(some, 20).links) assert.equal(nombre, volumes.length);
});

test('Un nom au centre : ses voisins, les plus proches d\'abord, tous comptés même non dessinés', () => {
  const graph = focusGraph(some, 'ensemble|lanternes', 3);
  assert.equal(graph.nodes[0].id, 'ensemble|lanternes');
  assert.equal(graph.nodes.length, 3);
  assert.deepEqual(graph.proches.map(({ nom, communs }) => [nom, communs]), [['Septentrion', 2], ['Ana Vell', 2], ['Fictif', 2], ['Bo Lind', 1]]);
  assert.deepEqual([graph.masques, graph.liens.length], [2, 4]);
  assert.equal(focusGraph(some, 'auteur|personne', 12), null);
});

test('La phrase regarde tous les noms, pas seulement ceux que la carte dessine', () => {
  const many = Array.from({ length: 60 }, (_, i) => vol(`T${i}`, 'livre', [`Auteur ${i % 20}`], 'Éditeur', { serie: `Série ${i % 20}` }));
  const volumes = [...many, some[0], some[2]];
  assert.equal(cultureGraph(volumes, 7).nodes.some(({ nom }) => nom === 'Septentrion'), false);
  assert.deepEqual(bridges(allNames(volumes)).map(({ nom }) => nom), ['Septentrion']);
  assert.deepEqual(bridges(allNames(many)), []);
  const pair = strongestLink(many);
  assert.deepEqual([pair.nombre, [pair.a.type, pair.b.type]], [3, ['auteur', 'ensemble']], 'à défaut, les deux noms qui se croisent le plus, sans les éditeurs');
  assert.equal(strongestLink([some[2]]), null);
});

test('Un nom très entouré, ou seul avec un voisin, se dessine sans recouvrement', () => {
  const hub = Array.from({ length: 80 }, (_, i) => vol(`T${i}`, 'livre', [`Auteur ${i}`], 'Grand Éditeur'));
  for (const [volumes, id, limit] of [[hub, 'editeur|grand editeur', 12], [hub, 'auteur|auteur 3', 12]]) {
    const graph = focusGraph(volumes, id, limit);
    const box = { width: 100, height: 50 };
    const { places } = layoutGraph(graph, new Map(graph.nodes.map((node) => [node.id, box])), { width: 327, height: 440 });
    const all = [...places.values()];
    for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= 100 || Math.abs(a.y - b.y) >= 50);
  }
  assert.equal(focusGraph(hub, 'editeur|grand editeur', 12).masques, 69);
});
