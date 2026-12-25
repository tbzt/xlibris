// S93 : Dériver — l'archipel de la collection et la dérive d'un volume à ses voisins (docs/proposition-ressenti.md § 3 E).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHORE, archipelago, dailyPick, driftFrom, islandsOf } from '../js/drift.js';

const vol = (id, type, meta = {}, more = {}) => ({
  id, type, possession: 'possede', supports: [type === 'livre' ? 'papier' : 'cd'], meta: { titre: id.toUpperCase(), auteurs: [], ...meta },
  lecture: { statut: null }, sources: [], ...more,
});
const shelf = () => [
  vol('a', 'album', { styles: ['Shoegaze', 'Dream Pop'], auteurs: ['Slowdive'], editeur: 'Creation', annee: 1993 }),
  vol('b', 'album', { styles: ['Dream Pop'], auteurs: ['Cocteau Twins'] }),
  vol('c', 'album', { styles: ['Shoegaze'], auteurs: ['Ride'], editeur: 'Creation' }),
  vol('d', 'livre', { genre: 'Policier', auteurs: ['Simenon'] }),
  vol('e', 'livre', {}),
  vol('f', 'album', { styles: ['Shoegaze'], auteurs: ['Slowdive'], annee: 1995 }),
];
const ids = (list) => list.map(({ id }) => id);

test('Îles : une par genre ou style, la plus peuplée d\'abord, le rivage à la fin ; pont par style partagé', () => {
  const { islands, links } = islandsOf(shelf());
  assert.deepEqual(islands.map(({ nom, items }) => `${nom}:${ids(items).join('')}`), ['Shoegaze:caf', 'Dream Pop:b', 'Policier:d', `${SHORE}:e`]);
  assert.deepEqual(links.map(({ a, b, styles }) => [a, b, styles]), [['dream pop', 'shoegaze', 1]]);
});

test('Même carte quel que soit l\'ordre d\'arrivée des volumes', () => {
  const one = archipelago(shelf(), { minWidth: 390 });
  const two = archipelago(shelf().reverse(), { minWidth: 390 });
  const shape = (map) => map.islands.map(({ id, x, y, width, height, cells }) => [id, x, y, width, height, cells.map(({ item, x: cx, y: cy }) => [item.id, cx, cy])]);
  assert.deepEqual(shape(one), shape(two));
});

test('Aucune île n\'en recouvre une autre ; toutes tiennent dans la carte ; toutes les cases ont la même taille', () => {
  const many = Array.from({ length: 300 }, (_, i) => vol(`v${i}`, i % 2 ? 'album' : 'livre', { styles: i % 2 ? [`S${i % 9}`] : [], genre: `G${i % 7}`, auteurs: [`A${i % 40}`] }));
  const map = archipelago(many, { minWidth: 390 });
  for (const island of map.islands) {
    assert.ok(island.x >= 0 && island.x + island.width <= map.width + 0.5, `${island.nom} dans la largeur`);
    for (const other of map.islands) {
      if (other === island) continue;
      const apart = island.x + island.width <= other.x + 0.5 || other.x + other.width <= island.x + 0.5
        || island.y + island.height <= other.y + 0.5 || other.y + other.height <= island.y + 0.5;
      assert.ok(apart, `${island.nom} / ${other.nom}`);
    }
  }
  assert.equal(map.cell, 52);
  assert.equal(map.islands.reduce((sum, { cells }) => sum + cells.length, 0), 300, 'chaque volume a sa case, une seule');
});

test('Dériver : trois voisins, une raison chacun, le style avant le label (S118), puis un « au hasard » hors des voisins', () => {
  const { voisins, hasard } = driftFrom(shelf()[0], shelf());
  assert.deepEqual(voisins.map(({ item, raison }) => `${item.id} ${raison}`), [
    'f Même artiste : Slowdive', 'c Même style : Shoegaze', 'b Même style : Dream Pop',
  ]);
  assert.ok(hasard && !['a', 'b', 'c', 'f'].includes(hasard.id));
});

test('Pas de raison tirée d\'un champ déduit ; pas de voisin de sa propre série, ni de volume absent', () => {
  const items = [
    vol('x', 'livre', { genre: 'Policier', auteurs: ['Simenon'], serie: 'Maigret' }),
    vol('y', 'livre', { genre: 'Policier', auteurs: ['Simenon'], serie: 'Maigret' }),
    vol('z', 'livre', { genre: 'Policier' }, { sources: [{ nom: 'Déduction', date: '2026-12-01', champs: ['genre'], deduit: true }] }),
    vol('w', 'livre', { auteurs: ['Simenon'] }, { possession: 'wishlist' }),
  ];
  const { voisins } = driftFrom(items[0], items);
  assert.ok(!voisins.some(({ item }) => item.id === 'y'), 'même série : déjà sur sa bande');
  assert.ok(!voisins.some(({ item }) => item.id === 'w'), 'souhait : pas sur l\'étagère');
  assert.deepEqual(voisins, [], 'z ne partage qu\'un genre déduit');
});

test('Sans voisin vrai : aucun voisin (la fiche ne montre rien)', () => {
  const lonely = [vol('p', 'livre', { genre: 'Poésie' }), vol('q', 'jdr', { genre: 'Horreur' })];
  assert.deepEqual(driftFrom(lonely[0], lonely).voisins, []);
});

test('Le hasard du jour : le même toute la journée, annoncé par la fiche', () => {
  const pick = dailyPick('a', '2026-12-23');
  assert.equal(pick(17), dailyPick('a', '2026-12-23')(17));
  assert.ok(pick(17) >= 0 && pick(17) < 17);
});

test('Rien n\'est enregistré : les volumes ressortent intacts', () => {
  const items = shelf();
  const before = JSON.stringify(items);
  archipelago(items, { minWidth: 800 });
  driftFrom(items[0], items, () => 2);
  assert.equal(JSON.stringify(items), before);
});

test('5 000 volumes : carte et dérive en un temps raisonnable', () => {
  const many = Array.from({ length: 5000 }, (_, i) => vol(`v${i}`, i % 2 ? 'album' : 'livre', { styles: i % 2 ? [`S${i % 40}`] : [], genre: `G${i % 30}`, auteurs: [`A${i % 500}`], annee: 1950 + (i % 60) }));
  const start = performance.now();
  archipelago(many, { minWidth: 1200 });
  driftFrom(many[3], many);
  assert.ok(performance.now() - start < 1000, `${Math.round(performance.now() - start)} ms`);
});
