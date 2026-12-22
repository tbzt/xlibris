import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addToAnthology, anthologiesOf, anthologyCover, anthologyItems, editAnthology, isAnthology, moveInAnthology, newAnthology, removeFromAnthology,
} from '../js/anthology.js';
import { createBackup, parseBackup } from '../js/backup.js';
import { ANTHOLOGY_FIELDS, buildAnthologyShowcase, readShowcase } from '../js/showcase.js';

const D = '2026-12-22T10:00:00Z';
const book = (id, meta = {}, rest = {}) => ({ id, type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre: id, ...meta }, ...rest });
const base = newAnthology('bib', '  Premiers   pas ', ['a', 'b', 'c'], D);

test('Composer : sans doublon, titre propre, limites dites', () => {
  assert.deepEqual([base.titre, base.volumes], ['Premiers pas', ['a', 'b', 'c']]);
  assert.equal(addToAnthology(base, ['b'], D), base);
  assert.deepEqual(addToAnthology(base, ['b', 'd'], D).volumes, ['a', 'b', 'c', 'd']);
  assert.throws(() => newAnthology('bib', ' ', [], D), /titre/);
  assert.throws(() => addToAnthology(base, Array.from({ length: 301 }, (_, i) => `x${i}`), D), /300/);
  assert.throws(() => editAnthology(base, { titre: 'x'.repeat(81) }, D), /trop long/);
  assert.throws(() => editAnthology(base, { mots: { a: 'x'.repeat(401) } }, D), /400/);
});

test('Ordre : monter et descendre parmi les volumes visibles, un volume supprimé ne compte pas', () => {
  assert.deepEqual(moveInAnthology(base, 'c', -1, ['a', 'b', 'c'], D).volumes, ['a', 'c', 'b']);
  assert.deepEqual(moveInAnthology(base, 'a', 1, ['a', 'b', 'c'], D).volumes, ['b', 'a', 'c']);
  assert.equal(moveInAnthology(base, 'a', -1, ['a', 'b', 'c'], D), base);
  assert.deepEqual(moveInAnthology(base, 'c', -1, ['a', 'c'], D).volumes, ['c', 'a', 'b'], 'b est supprimé de la bibliothèque');
  assert.deepEqual(anthologyItems(base, [book('c'), book('a')]).map(({ id }) => id), ['a', 'c']);
});

test('Mots, présentation, couverture : retirer un volume retire ce qui le concerne', () => {
  let one = editAnthology(base, { presentation: ' Bonjour \n\n\n\n à tous ', mots: { a: ' Le premier ', b: 'Suite' }, couverture: 'b' }, D);
  assert.deepEqual([one.presentation, one.mots, one.couverture], ['Bonjour \n\n à tous', { a: 'Le premier', b: 'Suite' }, 'b']);
  one = editAnthology(one, { mots: { a: '' } }, D);
  assert.deepEqual(one.mots, { b: 'Suite' });
  assert.equal(editAnthology(one, { couverture: 'absent' }, D).couverture, undefined);
  const less = removeFromAnthology(one, ['b'], D);
  assert.deepEqual([less.volumes, less.mots, less.couverture], [['a', 'c'], {}, undefined]);
  assert.equal(anthologyCover(base, [book('a'), book('b', { couvertureUrl: 'https://x.example/c.jpg' })]).id, 'b', 'à défaut de choix, le premier qui a une image');
  assert.equal(anthologyCover(base, []), null);
});

test('En ligne : ni possession, ni envie, ni prix, ni note ; l\'ordre, les mots et la présentation', () => {
  const secret = { souhait: { envie: 1, prixVise: 4242, lien: 'https://SECRET.example' }, manuel: { notes: 'SECRET', prixPaye: 4242 }, etiquettes: ['SECRET'], avis: { texte: 'SECRET' }, ids: { isbn: 'SECRET' }, prets: [{ a: 'SECRET' }] };
  const items = [book('a', { auteurs: ['A'], editeur: 'E', annee: 2001, sousTitre: 'S', tome: '1', gamme: 'SECRET' }, secret), book('b', {}, { possession: 'wishlist' }), book('c', {}, { possession: 'emprunte' })];
  const anthology = editAnthology({ ...base, volumes: ['c', 'a', 'b'] }, { presentation: 'Bienvenue', mots: { a: 'À lire tôt' } }, D);
  const online = buildAnthologyShowcase(anthology, items, '2026-12-22');
  assert.doesNotMatch(JSON.stringify(online), /SECRET|4242|possede|wishlist|emprunte|"[abc]":/);
  assert.deepEqual(Object.keys(online).sort(), ['format', 'publieLe', 'titre', 'volumes'], 'forme admise par les règles version 5');
  for (const volume of online.volumes.slice(1)) for (const field of Object.keys(volume)) assert.ok(ANTHOLOGY_FIELDS.includes(field), field);
  const seen = readShowcase(online);
  assert.deepEqual([seen.presentation, seen.volumes.map(({ titre, mot }) => [titre, mot])], ['Bienvenue', [['c', null], ['a', 'À lire tôt'], ['b', null]]]);
  assert.throws(() => buildAnthologyShowcase(base, [], '2026-12-22'), /Aucun volume/);
});

test('Sauvegarde : aller-retour, un florilège abîmé est écarté ; liste par bibliothèque', () => {
  const read = parseBackup(createBackup([book('a')], {}, {}, null, { florileges: { f1: base, f2: { titre: 'X' }, 'a/b': base } }));
  assert.deepEqual(read.florileges, { f1: base });
  assert.equal(isAnthology({ ...base, mots: { a: 3 } }), false);
  const all = new Map([['f1', base], ['f2', { ...base, titre: 'Récent', maj: '2027-01-01' }], ['f3', { ...base, bibliotheque: 'autre' }]]);
  assert.deepEqual(anthologiesOf(all, 'bib').map(({ id }) => id), ['f2', 'f1']);
});
