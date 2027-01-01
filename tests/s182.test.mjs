// S182 : le carnet d'écritures — règles retenues, ajouts, Collation, noms proches.
import assert from 'node:assert/strict';
import test from 'node:test';
import { inFamily } from '../js/deduce.js';
import { markManual } from '../js/item-edit.js';
import { buildPiles, settleCard } from '../js/piles.js';
import { applyRule, closePeople, pairKey, rulesOf, withRule, withoutRule } from '../js/spellings.js';
import { cleanUpkeep, isLeft, mergeUpkeep, upkeepPatch } from '../js/upkeep.js';

const DAY = '2027-01-02';
const book = (id, meta, rest = {}) => ({ id, type: 'livre', supports: ['papier'], possession: 'possede', meta: { titre: id, ...meta }, ids: {}, sources: [], ...rest });
const by = (id, ...auteurs) => book(id, { auteurs });
const lines = (items, upkeep = null) => buildPiles(items, upkeep, DAY).valider.flatMap(({ item, lignes }) => lignes.map((line) => ({ ...line, id: item.id })));
const names = (items, upkeep) => lines(items, upkeep).filter(({ cle }) => /:noms:|^nom:/.test(cle));

test('une règle vaut pour les ajouts et se propose pour le reste', () => {
  const upkeep = withRule(null, { sorte: 'editeur', de: 'Phare Poche', vers: 'Lune', collection: 'Phare Poche' }, DAY);
  const added = inFamily(book('a', { editeur: 'PHARE POCHE' }), [], DAY, upkeep);
  assert.deepEqual([added.meta.editeur, added.meta.collection], ['Lune', 'Phare Poche']);
  assert.equal(inFamily(book('a', { editeur: 'Phare Poche', collection: 'Brume' }), [], DAY, upkeep).meta.collection, 'Brume');
  const [line] = names([book('b', { editeur: 'Phare Poche' })], upkeep);
  assert.equal(line.sur, true);
  assert.equal(line.proposal.apply(book('b', { editeur: 'Phare Poche' })).meta.editeur, 'Lune');
  assert.deepEqual(names([book('b', { editeur: 'Lune', collection: 'Phare Poche' })], upkeep), []);
});

test('règles enchaînées, inverse, fournies', () => {
  let upkeep = withRule(null, { sorte: 'personne', de: 'Ada Brume', vers: 'A. Brume' }, DAY);
  upkeep = withRule(upkeep, { sorte: 'personne', de: 'A. Brume', vers: 'Ada Lune' }, DAY);
  assert.equal(inFamily(by('a', 'Ada Brume'), [], DAY, upkeep).meta.auteurs[0], 'Ada Lune');
  upkeep = withRule(upkeep, { sorte: 'personne', de: 'Ada Lune', vers: 'Ada Brume' }, DAY);
  for (const name of ['Ada Lune', 'A. Brume', 'Ada Brume']) assert.equal(inFamily(by('a', name), [], DAY, upkeep).meta.auteurs[0], 'Ada Brume', name);
  const folio = (mind) => inFamily(book('f', { editeur: 'FOLIO' }), [], DAY, mind).meta;
  assert.deepEqual([folio(null).editeur, folio(null).collection], ['Gallimard', 'Folio']);
  const { cle } = rulesOf(null).find(({ de }) => de === 'Folio');
  const stopped = withoutRule(null, cle, DAY);
  assert.equal(folio(stopped).editeur, 'FOLIO');
  assert.equal(rulesOf(stopped).find((rule) => rule.cle === cle).active, false);
  assert.equal(folio(withoutRule(stopped, cle, DAY)).editeur, 'Gallimard');
});

test('accents, espaces, points : sans règle', () => {
  const items = [by('a', 'Hélène Brume'), by('b', 'Helene  Brume'), by('c', 'Jean d\' Aubier'), book('d', { editeur: 'Lune Editions' }), book('e', { editeur: 'Éd. du Phare' })];
  assert.deepEqual(names(items).map(({ id, proposal }) => { const { meta } = proposal.apply(items.find((item) => item.id === id)); return meta.auteurs?.[0] ?? meta.editeur; }),
    ['Hélène Brume', 'Jean d\'Aubier', 'Lune Éditions', 'Éditions du Phare']);
  assert.equal(inFamily(by('f', 'HELENE BRUME'), items, DAY).meta.auteurs[0], 'Hélène Brume');
});

test('une lettre d\'écart se demande, dans les deux sens, et la réponse sert à tous', () => {
  const items = [by('a', 'Jonas Lindner'), by('b', 'Jonas Lindner'), by('c', 'Jonas Linder'), by('d', 'Jonas Linder'), by('e', 'Jonas Linder')];
  const asked = names(items);
  assert.equal(asked.length, 2);
  assert.ok(asked.every(({ sur }) => !sur));
  const card = buildPiles(items, null, DAY).valider.find(({ item }) => item.id === asked[0].id);
  const { item, upkeep } = settleCard(card, { coches: new Set([pairKey('Jonas Lindner', 'Jonas Linder')]) }, null, DAY);
  assert.equal(item.meta.auteurs[0], 'Jonas Linder');
  const rest = names(items.map((one) => (one.id === item.id ? item : one)), upkeep);
  assert.deepEqual(rest.map(({ id, sur }) => [id, sur]), [['b', true]]);
  const { upkeep: left } = settleCard(card, { coches: new Set() }, null, DAY);
  assert.deepEqual(names(items, left), []);
  assert.ok(isLeft(left, pairKey('Jonas Linder', 'Jonas Lindner')));
});

test('deux personnes ne sont pas rapprochées', () => {
  const signed = (id, nom, bnf) => book(id, { auteurs: [nom], contributions: [{ nom, role: 'auteur', autorite: { bnf } }] });
  assert.equal(closePeople([signed('a', 'Jonas Linder', '1'), signed('b', 'Jonas Lindner', '2')]).length, 0);
  assert.equal(closePeople([by('a', 'Jonas Linder', 'Jonas Lindner')]).length, 0); // tous deux sur le même volume
  assert.equal(closePeople([by('a', 'Jonas Linder'), by('b', 'Jonas Linder Jr.')]).length, 0);
  assert.equal(closePeople([by('a', 'Anne Roux'), by('b', 'Anna Roux')]).length, 0);
  assert.equal(closePeople([signed('a', 'Ada Lune', '1'), signed('b', 'Brumada', '1')])[0].raison, 'le même numéro dans les catalogues');
});

test('renommer depuis la page : rôles gardés, doublon réuni, le reste intact', () => {
  const item = book('a', { auteurs: ['A. Lune', 'Ada Lune'], contributions: [{ nom: 'A. Lune', role: 'auteur', autorite: { bnf: '1' } }, { nom: 'Ada Lune', role: 'auteur', autorite: { isni: '2' } }, { nom: 'A. Lune', role: 'traducteur' }] });
  const [[before, after], ...others] = applyRule([item, by('b', 'Jean Roux')], { sorte: 'personne', de: 'A. Lune', vers: 'Ada Lune' }, DAY, markManual);
  assert.equal(before, item);
  assert.equal(others.length, 0);
  assert.deepEqual(after.meta.auteurs, ['Ada Lune']);
  assert.deepEqual(after.meta.contributions, [{ nom: 'Ada Lune', role: 'auteur', autorite: { isni: '2', bnf: '1' } }, { nom: 'Ada Lune', role: 'traducteur' }]);
});

test('le carnet voyage avec la mémoire de la Collation', () => {
  const upkeep = withRule(cleanUpkeep(null), { sorte: 'personne', de: 'A. Lune', vers: 'Ada Lune' }, DAY);
  assert.deepEqual(cleanUpkeep(JSON.parse(JSON.stringify(upkeep))).ecritures, upkeep.ecritures);
  assert.deepEqual(upkeepPatch(null, upkeep, 'x').ecritures, upkeep.ecritures);
  assert.deepEqual(upkeepPatch(upkeep, cleanUpkeep(null), 'x').ecritures, { 'personne|a lune': 'x' });
  assert.deepEqual(mergeUpkeep(null, upkeep).ecritures, upkeep.ecritures);
  assert.equal(cleanUpkeep({ ecritures: { 'personne|x': { sorte: 'autre', de: 'x', vers: 'y', le: DAY } } }).ecritures, undefined);
});
