// S157 : longues listes de noms, notes d'un seul tenant, formats d'un album empilés, voisins autour d'un volume ouvert.

import test from 'node:test';
import assert from 'node:assert/strict';
import { around } from '../js/around.js';
import { stackFamilies } from '../js/arrangement.js';
import { formatsText, stackOf } from '../js/spine.js';
import { firstNames, splitLong } from '../js/words.js';

const album = (id, support, more = {}) => ({ id, type: 'album', possession: 'possede', supports: [support], meta: { titre: 'Fin de siècle', auteurs: ['Les Témoins'], ...more.meta }, ...more.top });
const book = (id, meta, more = {}) => ({ id, type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre: id, ...meta }, ...more });

test('Noms : les premiers, puis le reste ; jamais « et 1 autre »', () => {
  assert.deepEqual(firstNames(['a', 'b', 'c', 'd']), [['a', 'b', 'c', 'd'], []]);
  assert.deepEqual(firstNames(['a', 'b', 'c', 'd', 'e']), [['a', 'b', 'c'], ['d', 'e']]);
});

test('Notes : le début et la suite redonnent exactement le texte, coupé à la fin d\'une phrase', () => {
  const sentence = 'Un livre de règles suivi de trois scénarios pour les joueurs. ';
  const text = sentence.repeat(12).trim();
  const [head, rest] = splitLong(text);
  assert.equal(head + rest, text);
  assert.match(head, /joueurs\.$/);
  assert.ok(head.length <= 420 && head.length >= 140);
  const paragraphs = `${sentence.repeat(4).trim()}\n\n${sentence.repeat(8).trim()}`;
  assert.equal(splitLong(paragraphs)[0], sentence.repeat(4).trim());
  assert.equal(splitLong(paragraphs).join(''), paragraphs);
});

test('Notes : un texte court, ou à peine plus long, se lit entier ; sans phrase, on coupe entre deux mots', () => {
  assert.deepEqual(splitLong('Court.'), ['Court.', '']);
  const barely = `${'mot '.repeat(120)}fin`;
  assert.deepEqual(splitLong(barely), [barely, '']);
  const endless = 'mot '.repeat(300).trim();
  const [head, rest] = splitLong(endless);
  assert.equal(head + rest, endless);
  assert.match(rest, /^\s/);
});

test('Mur : les formats d\'un même album s\'empilent, sans toucher aux fiches', () => {
  const items = [album('v', 'vinyle'), album('c', 'cd', { meta: { titre: 'Fin de Siecle', annee: 2004 } }), album('x', 'cd', { meta: { titre: 'Autre' } })];
  assert.deepEqual(stackFamilies(items).map(({ items: stack }) => stack.map(({ id }) => id)), [['v', 'c'], ['x']]);
  assert.notEqual(stackOf(album('w', 'cd', { top: { possession: 'wishlist' } })), stackOf(items[0]), 'un souhait ne passe pas pour possédé');
  assert.notEqual(stackOf(album('n', 'cd', { meta: { auteurs: [] } })), stackOf(album('m', 'cd', { meta: { auteurs: [] } })), 'sans artiste, rien ne prouve que c\'est le même');
  assert.notEqual(stackOf(book('a', { titre: 'Dune', auteurs: ['Herbert'] })), stackOf(book('b', { titre: 'Dune', auteurs: ['Herbert'] })), 'la musique seulement');
});

test('Formats en toutes lettres', () => {
  assert.equal(formatsText([album('v', 'vinyle'), album('c', 'cd')]), 'Vinyle et CD');
  assert.equal(formatsText([album('v', 'vinyle'), album('w', 'vinyle')]), '2 vinyles');
  assert.equal(formatsText([album('c', 'cd'), album('d', 'cd')]), '2 CD');
});

test('Autour d\'un volume : l\'autre format, puis la série, les plus proches d\'abord, puis les noms ; chacun une seule fois', () => {
  const items = [1, 2, 3, 4].map((tome) => book(`t${tome}`, { serie: 'Cycle', tome: String(tome), auteurs: ['Ana Roc'] }));
  items.push(book('seul', { auteurs: ['Ana Roc'] }), book('loin', { auteurs: ['Autre'] }));
  const found = around(items, items[1]);
  assert.deepEqual(found.map(({ raison, volumes }) => [raison, volumes.map(({ id }) => id)]), [['Cycle', ['t3', 't1', 't4']], ['Ana Roc', ['seul']]]);
  assert.equal(found[0].href, null);
  assert.match(found[1].href, /^#\/index/);
  const discs = [album('v', 'vinyle'), album('c', 'cd')];
  assert.equal(around(discs, discs[0])[0].raison, 'Aussi en CD');
  assert.equal(around(discs, discs[1])[0].raison, 'Aussi en vinyle');
  assert.deepEqual(around([items[5]], items[5]), []);
});

test('Autour d\'un volume : un souhait de la série n\'est pas au mur', () => {
  const items = [book('t1', { serie: 'Cycle', tome: '1' }), book('t2', { serie: 'Cycle', tome: '2' }, { possession: 'wishlist' })];
  assert.deepEqual(around(items, items[0]), []);
});
