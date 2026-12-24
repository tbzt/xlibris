// S111 (premier temps) : la couche de mer décrite d'après la carte, sans la changer.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archipelago } from '../js/drift.js';
import { DEPTHS, contourPoints, seaLayer, seaMarkup, waterMarkup, wavesOf } from '../js/sea.js';

const vol = (id, genre, auteur) => ({ id, type: 'livre', possession: 'possede', supports: ['papier'], sources: [], meta: { titre: id, genre, auteurs: [auteur] } });
const items = Array.from({ length: 60 }, (_, i) => vol(`v${i}`, ['Roman', 'Poésie', 'Essai', 'Histoire', 'SF'][i % 5], `A${i % 9}`));

test('Une côte par île, à sa place ; la carte ne change pas', () => {
  const map = archipelago(items, { minWidth: 800 });
  const before = JSON.stringify(map.islands.map(({ id, x, y, contour }) => [id, x, y, contour]));
  const layer = seaLayer(map);
  assert.deepEqual(layer.coasts.map(({ id, x, y, d }) => [id, x, y, d]), map.islands.map(({ id, x, y, contour }) => [id, x, y, contour]));
  assert.equal(JSON.stringify(map.islands.map(({ id, x, y, contour }) => [id, x, y, contour])), before);
  assert.equal(layer.points, map.islands.reduce((sum, { contour }) => sum + contourPoints(contour), 0));
  assert.deepEqual(layer.depths, [...DEPTHS].sort((a, b) => b - a), 'la plus lointaine d\'abord');
});

test('Balisage : encre puis papier à chaque niveau, aucune couleur, décoratif', () => {
  const layer = seaLayer(archipelago(items, { minWidth: 800 }));
  const text = seaMarkup(layer);
  assert.match(text, /aria-hidden="true"/);
  assert.equal((text.match(/class="sea-ink"/g) ?? []).length, 2);
  assert.ok(text.indexOf('stroke-width="61"') < text.indexOf('stroke-width="59"'));
  assert.ok(text.indexOf('stroke-width="59"') < text.indexOf('stroke-width="25"'));
  assert.doesNotMatch(text, /#[0-9a-f]{3,6}|rgb|fill="/i);
});

test('Rose des vents : dans la carte, dans le coin le plus dégagé ; aucune sur une petite carte', () => {
  const free = { width: 900, height: 700, islands: [{ id: 'a', x: 0, y: 0, width: 400, height: 300, contour: 'M0 0Z' }, { id: 'b', x: 500, y: 0, width: 400, height: 300, contour: 'M0 0Z' }, { id: 'c', x: 0, y: 420, width: 400, height: 280, contour: 'M0 0Z' }] };
  const { rose } = seaLayer(free);
  assert.ok(rose.x > 700 && rose.y > 500, 'en bas à droite, seul coin libre');
  assert.ok(rose.x + rose.r <= 900 && rose.y + rose.r <= 700);
  assert.equal(seaLayer({ width: 200, height: 150, islands: [] }).rose, null);
});

test('Les vagues : au large seulement, les mêmes à chaque fois ; l\'eau sans couleur dans le balisage', () => {
  const map = archipelago(items, { minWidth: 800 });
  const layer = seaLayer(map);
  const waves = wavesOf(map, layer.rose, { margin: 600 });
  assert.ok(waves.length > 0);
  assert.deepEqual(waves, wavesOf(map, layer.rose, { margin: 600 }));
  for (const { x, y } of waves) assert.ok(!map.islands.some((island) => x + 72 > island.x && x < island.x + island.width && y > island.y && y < island.y + island.height));
  const text = waterMarkup(layer, waves);
  assert.ok(text.indexOf('sea-slope') < text.indexOf('sea-shoal') && text.indexOf('sea-shoal') < text.indexOf('sea-sand'), 'du large à la plage');
  assert.doesNotMatch(text, /#[0-9a-f]{3,6}|rgb|fill="|gradient/i);
});
