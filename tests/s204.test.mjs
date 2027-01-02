// S204 : la marée tient sur une collection de la forme d'une vraie ; un lien ne compte que si ses deux îles ont émergé.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archipelago } from '../js/drift.js';
import { tideFilm } from '../js/tide-map.js';
import { variedShelf } from './outils/archipel-varie.mjs';

test('Une centaine d\'îles, des disques à plusieurs styles : les trois marées se calculent, aucun lien vers une île sous l\'eau', () => {
  for (const seed of [1, 2, 3]) {
    const items = variedShelf(seed);
    const map = archipelago(items, { minWidth: 390 });
    assert.ok(map.islands.length > 70, String(map.islands.length));
    for (const mode of ['parutions', 'arrivees', 'lectures']) {
      for (const { isles, weights, year } of tideFilm(map, items, mode).frames) {
        for (const { x, y } of isles.values()) assert.ok(Number.isFinite(x + y));
        map.links.forEach(({ a, b }, index) => { if (weights[index]) assert.ok(isles.get(a).alpha && isles.get(b).alpha, `${a} et ${b} en ${year}`); });
      }
    }
  }
});

test('Un disque qui porte le style d\'une île pas encore émergée ne fait pas échouer la marée', () => {
  const disc = (id, annee, styles) => ({ id, type: 'album', possession: 'possede', supports: ['vinyle'], sources: [], lecture: { statut: null }, meta: { titre: id, auteurs: [id], styles, genre: 'Rock', annee } });
  const items = [disc('a', 1980, ['Emo', 'Shoegaze']), disc('b', 1981, ['Emo']), disc('c', 1990, ['Shoegaze']), disc('d', 1991, ['Shoegaze'])];
  const map = archipelago(items, { minWidth: 390 });
  const { frames } = tideFilm(map, items, 'parutions');
  assert.deepEqual(frames.map(({ weights }) => weights[0]), [0, 0, 1, 1]);
});
