// S69 : Bilan, gammes et Scanner du style Cabinet.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readBySalle } from '../js/style.js';

const read = (id, type, fin) => ({ id, type, meta: { titre: id }, lecture: { statut: 'lu', fin } });

test('Lectures par salle : la plus lue d\'abord, dans l\'ordre de lecture, le mois à sa première lecture', () => {
  const list = [read('e', 'manga', '2026-09-30'), read('d', 'livre', '2026-05-20'), read('c', 'livre', '2026-05-02'), read('b', 'jdr', '2026-03-01'), read('a', 'livre', '2026-02-10')];
  const salles = readBySalle(list);
  assert.deepEqual(salles.map(({ salle, volumes }) => [salle, volumes.length]), [['livres', 3], ['bd', 1], ['jdr', 1]]);
  assert.deepEqual(salles[0].volumes.map(({ volume, mois }) => [volume.id, mois]), [['a', 2], ['c', 5], ['d', null]]);
  assert.equal(salles.reduce((sum, { volumes }) => sum + volumes.length, 0), list.length, 'aucune lecture perdue');
  assert.equal(list[0].id, 'e', 'la liste reçue garde son ordre');
});

test('Lectures par salle : le volume de la bibliothèque remplace la lecture, sa catégorie de lecture décide', () => {
  const [salle] = readBySalle([read('x', 'bd', '2026-01-05')], ({ id }) => ({ id, meta: { titre: 'Volume', couvertureUrl: 'u' } }));
  assert.equal(salle.nom, 'Bandes dessinées');
  assert.equal(salle.volumes[0].volume.meta.couvertureUrl, 'u');
  assert.deepEqual(readBySalle([]), []);
});
