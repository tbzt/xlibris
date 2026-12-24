// S111 (second temps) : les places gardées, la côte qui avance.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changesSince, changesText, visitOf } from '../js/coast.js';
import { archipelago } from '../js/drift.js';
import { createBackup, parseBackup } from '../js/backup.js';
import { cleanPlaces, placesKey } from '../js/places.js';

const vol = (id, genre, auteurs = []) => ({ id, type: 'livre', possession: 'possede', supports: ['papier'], sources: [], meta: { titre: id, genre, auteurs } });
const GENRES = ['Roman', 'Poésie', 'Essai', 'Histoire', 'SF', 'Conte'];
const shelf = () => Array.from({ length: 90 }, (_, i) => vol(`v${i}`, GENRES[i % 6], [`A${i % 11}`]));
const spots = (map) => new Map(map.islands.map(({ id, x, y, width, height }) => [id, [x + width / 2, y + height / 2]]));
const overlaps = ({ islands }) => islands.some((a, i) => islands.slice(i + 1).some((b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height));
const first = archipelago(shelf());
const places = first.arrangement.entry;

test('Mêmes volumes, places connues : la même carte, rien à enregistrer', () => {
  const again = archipelago(shelf(), { minWidth: 1400, places });
  assert.equal(again.arrangement.changed, false);
  assert.deepEqual(again.islands.map(({ id, x, y }) => [id, x, y]), first.islands.map(({ id, x, y }) => [id, x, y]));
  assert.equal(again.width, first.width);
});

test('Une île grandit : elle garde son centre ; au plus quelques voisines s\'écartent, aucun recouvrement', () => {
  let known = places;
  let items = shelf();
  for (let k = 0; k < 60; k += 1) {
    items = [...items, vol(`n${k}`, 'Conte')];
    const map = archipelago(items, { places: known });
    assert.equal(map.arrangement.recomputed, false);
    assert.equal(overlaps(map), false, `ajout ${k}`);
    assert.ok(map.arrangement.moved.size <= 4, `${map.arrangement.moved.size} îles déplacées`);
    known = map.arrangement.entry;
  }
});

test('Nouvelle île intermédiaire (deux îles connues au moins) : la carte est refaite ; reliée à une seule ou à aucune : rien d\'autre ne bouge', () => {
  const between = archipelago([...shelf(), vol('x', 'Mythes', ['A1'])], { places }); // A1 est dans plusieurs genres
  assert.equal(between.arrangement.recomputed, true);
  assert.deepEqual(between.arrangement.because, ['mythes']);
  assert.equal(between.arrangement.changed, true);

  const alone = archipelago([...shelf(), vol('x', 'Cuisine', ['Personne'])], { places });
  assert.deepEqual([alone.arrangement.recomputed, alone.arrangement.changed, alone.arrangement.moved.size], [false, true, 0]);
  assert.equal(overlaps(alone), false);

  const base = [...shelf(), vol('u', 'Roman', ['Unique'])];
  const known = archipelago(base).arrangement.entry;
  const one = archipelago([...base, vol('x', 'Cuisine', ['Unique'])], { places: known });
  assert.deepEqual([one.arrangement.recomputed, one.arrangement.moved.size], [false, 0]);
  const at = spots(one);
  const gap = ([ax, ay], [bx, by]) => Math.hypot(ax - bx, ay - by);
  assert.ok(gap(at.get('cuisine'), at.get('roman')) < Math.hypot(one.width, one.height) / 2, 'près de sa voisine');
});

test('Une île disparue garde sa place, et la retrouve ; un filtre ne déplace rien', () => {
  const without = archipelago(shelf().filter(({ meta }) => meta.genre !== 'Essai'), { places });
  assert.equal(without.arrangement.changed, false);
  assert.ok(without.arrangement.entry.iles.some(({ id }) => id === 'essai'));
  const back = archipelago(shelf(), { places: without.arrangement.entry });
  assert.deepEqual([...spots(back)].sort(), [...spots(first)].sort());
  const filtered = archipelago(shelf().filter((_, i) => i % 5 === 0), { places });
  assert.equal(filtered.arrangement.moved.size, 0);
});

test('Places lues : formes inconnues et doublons écartés ; comparaison sans l\'ordre des champs ; dans la sauvegarde', () => {
  assert.equal(cleanPlaces({ iles: [{ id: 'a', x: 'z', y: 1 }, null] }), null);
  assert.deepEqual(cleanPlaces({ iles: [{ id: '', x: 1, y: 2, z: 3 }, { id: '', x: 5, y: 5 }], largeur: -4 }), { iles: [{ id: '', x: 1, y: 2 }], largeur: 0, hauteur: 0 });
  assert.equal(placesKey({ hauteur: 2, largeur: 1, iles: [{ y: 4, x: 3, id: 'a' }] }), placesKey({ iles: [{ id: 'a', x: 3, y: 4 }], largeur: 1, hauteur: 2 }));
  assert.deepEqual([placesKey(null), placesKey(undefined)], [null, undefined]);
  assert.deepEqual(parseBackup(createBackup([], {}, {}, null, { archipel: places })).archipel, cleanPlaces(places));
  assert.equal(parseBackup(createBackup([], {})).archipel, null);
});

test('Depuis la dernière visite : îles agrandies, volumes neufs, nouvelles îles ; muet la première fois', () => {
  const visit = visitOf(first);
  const map = archipelago([...shelf(), vol('p1', 'Poésie'), vol('p2', 'Poésie'), vol('c', 'Cuisine')], { places });
  const changes = changesSince(visit, map);
  assert.deepEqual(changes.grown.map(({ id, before, added }) => [id, before, added.sort()]), [['poesie', 15, ['p1', 'p2']]]);
  assert.deepEqual(changes.fresh, [{ id: 'cuisine', nom: 'Cuisine' }]);
  const sizes = new Map(map.islands.map(({ id, cells }) => [id, cells.length]));
  assert.equal(changesText(changes, sizes), 'Depuis votre dernière visite : Poésie, 2 volumes de plus. Nouvelle île : Cuisine.');
  assert.equal(changesText(changes, sizes, { returning: false, recomputed: true }), 'À l\'instant : Poésie, 2 volumes de plus. Nouvelle île : Cuisine. La carte s\'est réorganisée.');
  assert.deepEqual(changesSince(null, map), { grown: [], fresh: [] });
  assert.equal(changesText(changesSince(visit, first), sizes), '');
});
