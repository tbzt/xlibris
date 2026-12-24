// S106 : l'album — un emplacement par tome, une silhouette pour un absent, « complète » seulement si le total est dit.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { albumLine, declareTotal, seriesAlbum, seriesDocId, seriesList } from '../js/series.js';

const tome = (id, n, possession = 'possede', more = {}) => ({ id, type: 'bd', possession, supports: ['papier'], sources: [], meta: { titre: `Les Tuniques bleues ${n ?? ''}`.trim(), serie: 'Les Tuniques bleues', ...(n != null ? { tome: String(n) } : {}) }, ...more });

test('Identifiant d\'une série : type et nom, sans accent ni ponctuation', () => {
  assert.equal(seriesDocId(tome('a', 1)), 'bd~les-tuniques-bleues');
  assert.equal(seriesDocId({ type: 'livre', meta: { titre: 'Seul' } }), null);
  assert.equal(seriesDocId({ type: 'livre', meta: { serie: 'Les Annales du Disque-monde / Pratchett' } }), 'livre~les-annales-du-disque-monde-pratchett');
});

test('Emplacements jusqu\'au plus grand tome connu ; silhouettes pour les absents ; hors-série à part', () => {
  const items = [tome('a', 1), tome('b', 2), tome('d', 4, 'wishlist'), tome('e', 5), tome('h', null), tome('x', 2, 'wishlist')];
  const album = seriesAlbum(items, 'bd~les-tuniques-bleues');
  assert.deepEqual(album.slots.map(({ n, item }) => `${n}:${item?.id ?? '-'}`), ['1:a', '2:b', '3:-', '4:d', '5:e'], 'le tome possédé l\'emporte sur un doublon souhaité');
  assert.deepEqual(album.manquants, [3]);
  assert.deepEqual(album.horsNumero.map(({ id }) => id), ['h']);
  assert.equal(album.complete, false, 'sans total dit, jamais complète');
  assert.equal(albumLine(album), '3 tomes · il manque le 3');
});

test('Total dit : silhouettes jusqu\'à lui, complète quand tout est sur l\'étagère, signalé s\'il est dépassé', () => {
  const items = [tome('a', 1), tome('b', 2), tome('c', 3, 'emprunte', { emprunt: { lieu: 'Médiathèque' } })];
  const open = seriesAlbum(items, 'bd~les-tuniques-bleues', { total: 5, date: '2026-12-24' });
  assert.deepEqual(open.manquants, [4, 5]);
  assert.equal(albumLine(open), '3 sur 5 · il manque les 4, 5');
  const done = seriesAlbum(items, 'bd~les-tuniques-bleues', { total: 3 });
  assert.equal(done.complete, true);
  assert.equal(albumLine(done), '3 sur 3 · complète');
  const over = seriesAlbum([...items, tome('k', 7)], 'bd~les-tuniques-bleues', { total: 3 });
  assert.equal(over.depasse, true);
  assert.equal(over.complete, false);
  assert.equal(seriesAlbum([tome('w', 1, 'wishlist'), tome('b', 2)], 'bd~les-tuniques-bleues', { total: 2 }).complete, false, 'un tome souhaité n\'est pas sur l\'étagère');
});

test('Déclarer un total : entier de 1 à 300, ou rien', () => {
  assert.deepEqual(declareTotal('9', '2026-12-24'), { total: 9, date: '2026-12-24' });
  assert.equal(declareTotal('', '2026-12-24'), null);
  assert.throws(() => declareTotal('2,5', 'x'), /entier/);
  assert.throws(() => declareTotal(0, 'x'), /entier/);
});

test('La liste des séries, par nom, avec leur album', () => {
  const items = [tome('a', 1), { id: 'z', type: 'livre', possession: 'possede', sources: [], meta: { titre: 'Ankh', serie: 'Annales', tome: '2' } }];
  const list = seriesList(items, new Map([['bd~les-tuniques-bleues', { total: 1 }]]));
  assert.deepEqual(list.map(({ nom, album }) => `${nom}:${album.complete}`), ['Annales:false', 'Les Tuniques bleues:true']);
});

test('Sauvegarde : les totaux dits y passent, un total illisible est écarté', async () => {
  const { createBackup, parseBackup } = await import('../js/backup.js');
  const item = { id: 'a', type: 'bd', possession: 'possede', supports: ['papier'], sources: [], meta: { titre: 'T', serie: 'S', tome: '1' }, lecture: { statut: null } };
  const text = createBackup([item], {}, {}, null, { series: { 'bd~s': { total: 9, date: '2026-12-24' }, 'bd~x': { total: 'neuf', date: '2026-12-24' } } });
  assert.deepEqual(parseBackup(text).series, { 'bd~s': { total: 9, date: '2026-12-24' } });
});
