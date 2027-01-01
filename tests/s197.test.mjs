// S197 : les volumes derrière chaque trophée, et le palier le plus proche.
import assert from 'node:assert/strict';
import test from 'node:test';
import { TROPHIES, closestStep, countedBy, progress } from '../js/trophies.js';

const volume = (id, meta, more = {}) => ({ id, type: 'bd', possession: 'possede', supports: ['papier'], ids: {}, dates: { ajout: '2026-01-01' }, meta: { titre: id, ...meta }, ...more });
const read = (fin) => ({ lecture: { statut: 'lu', fin } });
const items = [
  volume('a1', { serie: 'Série A', tome: '1', auteurs: ['Ana Un', 'Bo Deux'], genre: 'Aventure', annee: 1984 }, { ...read('2026-02-01'), manuel: { dateAchat: '2024-01-01' } }),
  volume('a2', { serie: 'Série A', tome: '2', auteurs: ['ana un'], genre: 'aventure', annee: 1989 }, read('2026-03-01')),
  volume('l1', { auteurs: ['Cy Trois'], genre: 'Enquête', annee: 2003 }, { type: 'livre', dates: { ajout: '2026-05-01' }, prets: [{ a: 'X', rendu: '2026-06-01' }] }),
  volume('w1', { auteurs: ['Di Quatre'], genre: 'Poésie', annee: 1950 }, { type: 'livre', possession: 'wishlist' }),
];
const serie = [...new Set(items.map(({ meta }) => meta.serie))][0];

test('ce que l\'on montre est ce que l\'on compte', async () => {
  const { seriesDocId } = await import('../js/series.js');
  const totals = new Map([[seriesDocId(items[0]), { total: 2 }]]);
  const values = progress(items, totals);
  for (const { id } of TROPHIES) {
    const { groupes, volumes } = countedBy(id, items, totals);
    assert.equal((groupes ?? volumes).length, values[id], id);
  }
  assert.deepEqual(countedBy('integrale', items, totals).groupes.map(({ nom, items: list }) => [nom, list.map(({ id }) => id)]), [[serie, ['a1', 'a2']]]);
  assert.deepEqual(countedBy('siecle', items).groupes.map(({ nom }) => nom), ['Années 2000', 'Années 1980']);
  assert.equal(countedBy('rencontres', items).groupes[0].items.length, 2);
});

test('le plus récent d\'abord, sans déranger la collection', () => {
  const before = items.map(({ id }) => id);
  assert.deepEqual(countedBy('lecteur', items).volumes.map(({ id }) => id), ['a2', 'a1']);
  assert.equal(countedBy('catalogue', items).volumes[0].id, 'l1');
  assert.deepEqual(items.map(({ id }) => id), before);
});

test('palier le plus proche : parmi ceux obtenus et qui avancent ici, jamais un trophée encore inconnu', () => {
  const obtenus = { catalogue: { niveau: 1 }, lecteur: { niveau: 1 }, siecle: { niveau: 3 } };
  const values = { catalogue: 478, lecteur: 68, siecle: 12, explorateur: 9 };
  assert.deepEqual(closestStep(values, obtenus), { id: 'catalogue', cible: 500, valeur: 478, palier: 2 });
  assert.equal(closestStep(values, obtenus, ['personnel']).id, 'lecteur');
  assert.equal(closestStep(values, { siecle: { niveau: 3 } }), null);
});
