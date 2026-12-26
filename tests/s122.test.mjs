// S122 : la forme d'un livre (roman, nouvelles, essai…) à part de son genre.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBackup, parseBackup } from '../js/backup.js';
import { applyBulk } from '../js/bulk.js';
import { BOOK_FORM_LABELS, categoryOf, formNamedBy, formOf } from '../js/catalog.js';
import { completionFor } from '../js/completion.js';
import { formFromBnf, formFromForms, formFromWikidata } from '../js/genre.js';
import { applyEdit } from '../js/item-edit.js';
import { buildItem, mergeCandidates } from '../js/merge.js';
import { filterItems } from '../js/search.js';
import { editionToFields } from '../js/sources/inventaire.js';

const D = '2026-12-26';
const vol = (meta = {}, sources = [], type = 'livre') => ({ id: 'a', type, possession: 'possede', supports: ['papier'], ids: {}, meta: { titre: 'T', ...meta }, lecture: { statut: null }, sources });
const pick = (source, meta) => ({ source, fields: { meta: { titre: 'Un livre', ...meta }, ids: {} } });
const merged = (metas, type = 'livre') => mergeCandidates(Object.fromEntries(Object.entries(metas).map(([source, meta]) => [source, pick(source, meta)])), type, D);
const giver = (result, field) => result.sources.filter(({ champs }) => champs.includes(field)).map(({ nom }) => nom);

test('Fiche sans forme : lue dans le genre, dite déduite, et rangée comme avant', () => {
  for (const [genre, label] of [['Policier', 'Roman'], ['Roman', 'Roman'], ['Essai', 'Essai'], ['Biographie', 'Documentaire'], ['Jeunesse', 'Jeunesse'], ['Humour', 'Livre'], [undefined, 'Livre']]) {
    assert.deepEqual([formOf(vol({ genre })).label, formOf(vol({ genre })).deduit, categoryOf(vol({ genre })).label], [label, true, label]);
  }
  assert.equal(formOf(vol({ genre: 'Policier' }, [], 'bd')), null);
  assert.equal(categoryOf(vol({ genre: 'Policier', forme: 'Essai' }, [], 'bd')).label, 'Bande dessinée');
});

test('Forme donnée : elle range le livre, quel que soit son genre', () => {
  const book = vol({ genre: 'Humour', forme: 'Roman' });
  assert.deepEqual([categoryOf(book).label, formOf(book).deduit], ['Roman', false]);
  assert.equal(categoryOf(vol({ genre: 'Science-fiction', forme: 'Nouvelles' })).plural, 'Nouvelles');
  assert.equal(categoryOf(vol({ genre: 'Policier', forme: 'Inconnue' })).label, 'Roman', 'une forme que l\'application ne connaît pas est ignorée');
  assert.deepEqual(filterItems([book], { type: 'Roman' }).length, 1);
});

test('Genres qui nomment une forme', () => {
  assert.deepEqual(['Roman', 'roman policier', 'Essai', 'Album jeunesse', 'Policier', 'Humour', '', null].map(formNamedBy), ['Roman', 'Roman', 'Essai', 'Jeunesse', null, null, null, null]);
});

test('Sources : BnF, Sudoc, et la forme de l\'œuvre d\'Inventaire (réponse réelle)', () => {
  assert.equal(formFromBnf({ classification: ['803'] }), 'Roman');
  assert.equal(formFromBnf({ classification: ['920'] }), 'Documentaire');
  assert.equal(formFromBnf({ classification: ['805'] }), null);
  assert.deepEqual([['Nouvelles de science-fiction'], ['Roman policier français', 'Roman policier'], ['Roman pour la jeunesse'], ['Science-fiction américaine'], ['Roman graphique'], []].map(formFromForms),
    ['Nouvelles', 'Roman', 'Jeunesse', null, null, null]);
  assert.equal(formFromWikidata(['wd:Q8261', 'wd:Q5456296']), 'Roman');
  const response = JSON.parse(readFileSync(new URL('../docs/samples/inventaire-forme.json', import.meta.url)));
  assert.equal(editionToFields(response, '9782070371440').meta.forme, 'Nouvelles'); // Contes de la bécasse
  assert.equal(editionToFields(response, '9782070463695').meta.forme, 'Roman'); // 1984
});

test('Ajout : « Roman » (BnF) n\'est plus perdu quand une autre source précise le genre', () => {
  const result = merged({ bnf: { genre: 'Roman', forme: 'Roman' }, sudoc: { genre: 'Policier', forme: 'Roman' } });
  assert.deepEqual([result.meta.genre, result.meta.forme, giver(result, 'genre'), giver(result, 'forme')], ['Policier', 'Roman', ['sudoc'], ['bnf']]);
  assert.equal(buildItem(result, { type: 'livre', possession: 'possede' }).meta.forme, 'Roman');
  assert.equal(merged({ bnf: { genre: 'Roman', forme: 'Roman' } }, 'manga').meta.forme, undefined);
});

test('Ajout : un recueil que la BnF classe en romans', () => {
  const plain = merged({ bnf: { genre: 'Roman', forme: 'Roman' }, inventaire: { forme: 'Nouvelles' } });
  assert.deepEqual([plain.meta.genre, plain.meta.forme, giver(plain, 'genre'), giver(plain, 'forme')], ['Nouvelles', 'Nouvelles', ['inventaire'], ['inventaire']]);
  const themed = merged({ bnf: { genre: 'Roman', forme: 'Roman' }, sudoc: { genre: 'Science-fiction', forme: 'Nouvelles', styles: ['Nouvelles', 'Anticipation'] } });
  assert.deepEqual([themed.meta.genre, themed.meta.forme, themed.meta.styles], ['Science-fiction', 'Nouvelles', ['Anticipation']]);
});

test('Modifier : la forme se choisit, se retire, et suit un genre qui en nomme une autre', () => {
  const book = vol({ genre: 'Roman', forme: 'Roman' }, [{ nom: 'bnf', date: D, champs: ['titre', 'genre', 'forme'] }]);
  const chosen = applyEdit(book, { forme: 'Nouvelles' }, D);
  assert.deepEqual([chosen.meta.forme, formOf(chosen).deduit, chosen.sources.at(-1).champs], ['Nouvelles', false, ['forme']]);
  assert.equal(applyEdit(chosen, { genre: 'Essai', forme: 'Nouvelles' }, D).meta.forme, 'Nouvelles', 'votre choix reste');

  const [essay] = applyBulk([book], 'genre', 'Essai', D).changed.map(({ after }) => after);
  assert.deepEqual([essay.meta.forme, categoryOf(essay).label], [undefined, 'Essai']);
  assert.ok(!essay.sources.some(({ champs }) => champs.includes('forme')));
  assert.equal(applyEdit(book, { genre: 'Policier', forme: 'Roman' }, D).meta.forme, 'Roman');

  const cleared = applyEdit(chosen, { forme: '' }, D);
  assert.deepEqual([cleared.meta.forme, formOf(cleared).label], [undefined, 'Roman']);
});

test('Compléter une fiche ne lui propose pas de forme ; une sauvegarde la garde', () => {
  const item = vol({ titre: 'Un livre', genre: 'Policier' });
  const found = completionFor(item, { bnf: [pick('bnf', { editeur: 'Seuil', genre: 'Roman', forme: 'Roman' })] }, D);
  assert.deepEqual(Object.keys(found.fields), ['editeur']);
  const back = parseBackup(createBackup([vol({ forme: 'Nouvelles' })], {}));
  assert.equal(back.items[0].meta.forme, 'Nouvelles');
  assert.ok(BOOK_FORM_LABELS.includes('Nouvelles'));
});
