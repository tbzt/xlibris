// S48 : le meuble — places réservées dans les séries, formats des couvertures.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reservedPlaces, seriesId, withReserved } from '../js/series.js';
import { coverRatio } from '../js/spine.js';

const tome = (n, extra = {}) => ({ id: `t${n}`, type: 'bd', possession: 'possede', supports: ['papier'], meta: { titre: 'Nord', serie: 'Nord', tome: String(n) }, ...extra });
const shown = (entries) => entries.map((entry) => entry.manquant ?? entry.id);

test('Places réservées : manquants et souhaités à leur rang, hors-série à la fin', () => {
  const owned = [tome(1), tome(4), tome('HS')];
  const wished = tome(6, { possession: 'wishlist' });
  const places = reservedPlaces([...owned, wished]).get(seriesId(owned[0]));
  assert.deepEqual(shown(withReserved(owned, places)), ['t1', 2, 3, 't4', 5, 't6', 'tHS']);
});

test('Un tome emprunté occupe sa place : pas de vide à côté', () => {
  const items = [tome(1), tome(2, { possession: 'emprunte' }), tome(3)];
  assert.deepEqual(shown(withReserved(items, reservedPlaces(items).get(seriesId(items[0])))), ['t1', 't2', 't3']);
});

test('Rien de réservé : série seulement souhaitée, trop de trous, volume hors série', () => {
  assert.equal(reservedPlaces([tome(3, { possession: 'wishlist' })]).size, 0);
  assert.equal(reservedPlaces([tome(1), tome(40)]).size, 0);
  const alone = [{ ...tome(1), meta: { titre: 'Seul' } }];
  assert.equal(withReserved(alone, reservedPlaces(alone).get(seriesId(alone[0]))), alone);
});

test('Formats : largeur connue pour chaque catégorie et support', () => {
  const ratio = (type, supports = []) => coverRatio({ type, supports });
  assert.equal(ratio('album', ['vinyle']), 1);
  assert.equal(ratio('bd'), 0.75);
  assert.equal(ratio('film', ['bluray']), 0.78);
  for (const type of ['livre', 'comics', 'jdr', 'livrejeu', 'manga', 'jeu', 'jeuvideo', 'serie', 'inconnu']) assert.ok(ratio(type) > 0.5 && ratio(type) <= 1, type);
});
