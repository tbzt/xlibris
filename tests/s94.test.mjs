// S94 : se promener dans l'archipel — îles rondes, contour, liens qui disent pourquoi.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CELL, archipelago, discCells, islandsOf, linkReason } from '../js/drift.js';

const vol = (id, type, meta = {}) => ({ id, type, possession: 'possede', supports: [], meta: { titre: id, auteurs: [], ...meta }, lecture: { statut: null }, sources: [] });

test('Îles rondes : aucune case n\'en recouvre une autre, le premier volume au centre, les autres en tour d\'île', () => {
  for (const count of [1, 2, 7, 30, 200]) {
    const cells = discCells(count);
    assert.equal(cells.length, count);
    for (let i = 0; i < count; i += 1) {
      for (let j = i + 1; j < count; j += 1) {
        const apart = Math.abs(cells[i].x - cells[j].x) >= CELL - 0.01 || Math.abs(cells[i].y - cells[j].y) >= CELL - 0.01;
        assert.ok(apart, `${count} : cases ${i} et ${j}`);
      }
    }
    assert.deepEqual(cells[0], { x: 0, y: 0 });
  }
  const ring = discCells(7).slice(1);
  const angles = ring.map(({ x, y }) => (Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI));
  assert.deepEqual(angles, [...angles].sort((a, b) => a - b), 'le tour suit les aiguilles d\'une montre');
});

test('Une île d\'un seul volume a la place de son nom, et la case y est centrée', () => {
  const map = archipelago([vol('a', 'livre', { genre: 'Poésie' })]);
  const [island] = map.islands;
  assert.ok(island.width >= 140);
  assert.equal(Math.round(island.cells[0].x + CELL / 2), Math.round(island.width / 2));
  assert.match(island.contour, /^M[\d.]+ [\d.]+( Q[\d. ]+)+ Z$/);
});

test('Les liens disent pourquoi : auteurs avec leurs volumes, styles portés ensemble', () => {
  const items = [
    vol('c', 'livre', { genre: 'Policier', auteurs: ['Jean Ray'] }),
    vol('d', 'livre', { genre: 'Fantastique', auteurs: ['Jean Ray'] }),
    vol('e', 'livre', { genre: 'Fantastique', auteurs: ['Jean Ray', 'Thomas Owen'] }),
    vol('f', 'livre', { genre: 'Policier', auteurs: ['Thomas Owen'] }),
    vol('a', 'album', { styles: ['Shoegaze', 'Dream Pop'] }),
    vol('b', 'album', { styles: ['Dream Pop'] }),
    vol('g', 'album', { styles: ['Shoegaze'] }), // S103 : un style n'a son île que partagé
  ];
  const { links } = islandsOf(items);
  const said = Object.fromEntries(links.map((link) => [`${link.a}/${link.b}`, linkReason(link)]));
  assert.equal(said['fantastique/policier'], 'Jean Ray (3 volumes), Thomas Owen (2 volumes)');
  assert.equal(said['dream pop/shoegaze'], '1 disque porte les deux styles');
});

test('La carte s\'étend au-delà du cadre quand il le faut, jamais en deçà', () => {
  const many = Array.from({ length: 600 }, (_, i) => vol(`v${i}`, 'livre', { genre: `G${i % 12}`, auteurs: [`A${i % 50}`] }));
  const map = archipelago(many, { minWidth: 390 });
  assert.ok(map.width > 390, 'plus large qu\'un téléphone : on s\'y promène');
  assert.ok(archipelago([vol('x', 'livre', { genre: 'Essai' })], { minWidth: 900 }).width >= 900);
});
