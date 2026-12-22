// S50 : ne plus perdre ce que donnent les sources — codes neutres, périodiques, file sûre, classement commun.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ADD_CHOICES, resolveKind } from '../js/catalog.js';
import { entryToItem, newEntry, resolveEntry } from '../js/burst.js';
import { findDuplicates } from '../js/duplicates.js';
import { manualFields } from '../js/insights.js';
import { barcodeForms, expandUpcE, isPeriodical, parseCode } from '../js/isbn.js';
import { rankCandidates, relevance } from '../js/ranking.js';
import { valueOfBarcode } from '../js/scanner.js';
import { validateItem } from '../js/schema.js';
import { splitEdition } from '../js/words.js';

const candidate = (source, meta, extra = {}) => ({ source, confidence: 1, fields: { meta, ids: {}, ...extra } });

test('Codes : EAN-8 et UPC-E acceptés, mauvaise clé refusée', () => {
  assert.deepEqual(parseCode('96385074'), { kind: 'ean', code: '96385074' });
  assert.equal(parseCode('96385075'), null);
  assert.deepEqual(barcodeForms('96385074'), ['96385074']);
  assert.equal(expandUpcE('04252614'), '042100005264');
  assert.equal(expandUpcE('04252615'), null);
  assert.equal(valueOfBarcode({ format: 'upc_e', rawValue: '04252614' }), '042100005264');
  assert.equal(valueOfBarcode({ format: 'ean_13', rawValue: '9782740801222' }), '9782740801222');
});

test('Un code hors ISBN ne préjuge pas de l\'objet', () => {
  const entry = newEntry('3770001234564', 'L', '2026-12-22T10:00:00Z');
  assert.equal(entry.kind, 'objet');
  const untyped = resolveEntry(entry, { bnf: [candidate('bnf', { titre: 'Boîte' })] }, { type: 'livre', date: 'd' });
  assert.throws(() => entryToItem(untyped, { bookType: 'livre', possession: 'possede' }), /catégorie à choisir/);
  const box = resolveEntry(entry, { wikidata: [candidate('wikidata', { titre: 'Boîte' }, { type: 'jeu' })] }, { type: 'livre', date: 'd' });
  const item = entryToItem(box, { bookType: 'livre', possession: 'possede' });
  assert.deepEqual([item.type, item.supports, item.ids.ean], ['jeu', ['boite'], '3770001234564']);
  // Entrée enregistrée avant S50.
  const old = resolveEntry({ ...entry, kind: 'disque' }, { discogs: [candidate('discogs', { titre: 'X' }, { type: 'cd' })] }, { type: 'livre', date: 'd' });
  assert.equal(old.fiche.ids.ean, '3770001234564');
  assert.deepEqual(resolveKind('jdr:boite'), { type: 'jdr', supports: ['boite'] });
  assert.ok(ADD_CHOICES.code.some(([value]) => value === 'jdr:boite'));
});

test('Rafale : un ISBN reconnu comme jeu de rôle garde sa catégorie, quel que soit le choix du lot', () => {
  const entry = newEntry('9782740801222', 'L', 'd');
  const found = resolveEntry(entry, { bnf: [candidate('bnf', { titre: 'Tir Tairngire', gamme: 'Shadowrun' }, { type: 'jdr' })] }, { type: 'livre', date: 'd' });
  const item = entryToItem(found, { bookType: 'livre', possession: 'possede' });
  assert.deepEqual([item.type, item.meta.gamme], ['jdr', 'Shadowrun']);
});

test('Magazines : un même code 977 pour deux numéros n\'est pas un doublon', () => {
  assert.equal(isPeriodical('9771234567003'), true);
  assert.equal(isPeriodical('9782740801222'), false);
  const issue = (id, titre) => ({ id, type: 'jdr', possession: 'possede', supports: ['papier'], meta: { titre }, ids: { ean: '9771234567003' } });
  assert.deepEqual(findDuplicates([issue('a', 'Revue n° 1'), issue('b', 'Revue n° 2')]), []);
  assert.equal(findDuplicates([issue('a', 'Revue n° 1'), issue('b', 'Revue n° 1')]).length, 1);
});

test('Édition détachée du nom de la gamme', () => {
  assert.deepEqual(splitEdition('Shadowrun deuxième édition'), { name: 'Shadowrun', edition: 'deuxième édition' });
  assert.deepEqual(splitEdition('Advanced dungeons & dragons, 2nd edition'), { name: 'Advanced dungeons & dragons', edition: '2nd edition' });
  assert.deepEqual(splitEdition('Earthdawn'), { name: 'Earthdawn', edition: null });
  assert.deepEqual(splitEdition('Nouvelle édition'), { name: 'Nouvelle édition', edition: null });
});

test('Classement : la gamme compte, aucune source n\'est favorisée', () => {
  const supplement = candidate('bnf', { titre: 'Tir Tairngire', gamme: 'Shadowrun', editeur: 'Jeux Descartes' });
  assert.equal(relevance(supplement.fields, 'shadowrun'), 1);
  assert.equal(relevance(supplement.fields, 'shadowrun descartes'), 1);
  assert.equal(relevance(supplement.fields, 'tir tairngire'), 1.5);
  assert.equal(relevance(supplement.fields, 'dune'), 0);
  assert.equal(relevance({ meta: { titre: 'Le petit prince' } }, 'or'), 0); // mot court : entier seulement
  const ranked = rankCandidates([
    candidate('bnf', { titre: 'Autre chose' }), candidate('bnf', { titre: 'Encore autre' }), candidate('openlibrary', { titre: 'Dune' }),
  ], 'dune');
  assert.equal(ranked[0].source, 'openlibrary');
  const tie = rankCandidates([candidate('a', { titre: 'Dune' }), candidate('a', { titre: 'Dune' }), candidate('b', { titre: 'Dune' })], 'dune');
  assert.deepEqual(tie.map(({ source }) => source), ['a', 'b', 'a']);
});

test('Champs saisis à la main : corrigés ou complétés', () => {
  const items = [
    { sources: [{ nom: 'bnf', champs: ['titre', 'annee'] }, { nom: 'manuel', champs: ['annee', 'gamme'] }] },
    { sources: [{ nom: 'manuel', champs: ['gamme'] }] }, {},
  ];
  assert.deepEqual(manualFields(items), [{ champ: 'gamme', corriges: 0, completes: 2 }, { champ: 'annee', corriges: 1, completes: 0 }]);
});

test('Titre original : texte admis par le modèle', () => {
  const item = { id: 'a', type: 'jdr', possession: 'possede', supports: ['papier'], meta: { titre: 'A', titreOriginal: 'B' } };
  assert.deepEqual(validateItem(item), []);
  assert.deepEqual(validateItem({ ...item, meta: { titre: 'A', titreOriginal: 3 } }), ['titreOriginal : texte attendu']);
});
