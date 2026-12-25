// S18 : complétion des fiches, statistiques enrichies, liens vers les pages JdR.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyCompletion, completionFor, describeFields, missingFields, toComplete } from '../js/completion.js';
import { collectionHistory, enrichReadings, monthlySpending, readingTops, topValues } from '../js/insights.js';
import { readingRecord, readingsAsItems } from '../js/libraries.js';
import { validateItem } from '../js/schema.js';
import { pageSearchLinks } from '../js/sources/productpage.js';

const book = (id, meta, extra = {}) => ({
  id, type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre: 'T', ...meta }, lecture: { statut: null }, ...extra,
});
const candidate = (source, meta, ids = {}) => ({ source, confidence: 1, fields: { meta, ids } });

test('Complétion : champs vides seulement, provenance par source, titre vérifié', () => {
  const imported = book('a', { titre: 'Dune', auteurs: ['Frank Herbert'] }, { ids: { isbn: '9782221252055' }, sources: [{ nom: 'tableur', date: 'x', champs: ['titre'] }] });
  assert.deepEqual(missingFields(imported), ['editeur', 'annee', 'pages', 'couvertureUrl', 'collection', 'serie', 'tome', 'langue', 'genre', 'styles']); // styles : S118
  assert.deepEqual(missingFields({ ...imported, manuel: { photoCouverture: 'd' } }).includes('couvertureUrl'), false);
  assert.deepEqual(toComplete([imported, book('b', { titre: 'Sans code' })]).map(({ item }) => item.id), ['a']);

  const groups = {
    bnf: [candidate('bnf', { titre: 'Dune', auteurs: ['Herbert, Frank'], editeur: 'Robert Laffont', annee: 2012, pages: 832 })],
    openlibrary: [candidate('openlibrary', { titre: 'Dune', couvertureUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg', editeur: 'Autre' })],
    googlebooks: [],
  };
  const completion = completionFor(imported, groups, '2026-12-20');
  assert.equal(completion.status, 'found');
  assert.deepEqual(completion.fields, { editeur: 'Robert Laffont', annee: 2012, pages: 832, couvertureUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg' });
  assert.equal(completion.fields.auteurs, undefined); // déjà rempli : jamais remplacé
  assert.deepEqual(completion.sources, [
    { nom: 'bnf', date: '2026-12-20', champs: ['editeur', 'annee', 'pages'] },
    { nom: 'openlibrary', date: '2026-12-20', champs: ['couvertureUrl'] },
  ]);
  const completed = applyCompletion(imported, completion, ['editeur', 'couvertureUrl']);
  assert.equal(completed.meta.editeur, 'Robert Laffont');
  assert.equal(completed.meta.annee, undefined);
  assert.deepEqual(completed.sources.map(({ nom, champs }) => [nom, champs]), [['tableur', ['titre']], ['bnf', ['editeur']], ['openlibrary', ['couvertureUrl']]]);
  assert.deepEqual(validateItem(completed), []);
  assert.equal(describeFields({ editeur: 'Dargaud', pages: 48, couvertureUrl: 'u' }), 'éditeur : Dargaud ; 48 pages ; couverture');

  assert.equal(completionFor(imported, { bnf: [candidate('bnf', { titre: 'Les Misérables', editeur: 'X' })] }, 'd').status, 'mismatch');
  assert.equal(completionFor(imported, { bnf: [] }, 'd').status, 'none');
  assert.equal(completionFor(imported, { bnf: [candidate('bnf', { titre: 'Dune', auteurs: ['Autre'] })] }, 'd').status, 'none');
});

test('Statistiques : plus lus, dépenses par mois, collection d\'année en année', () => {
  assert.deepEqual(topValues([['Moebius', 'Jodorowsky'], ['moebius'], ['Jodorowsky'], ['Jodorowsky'], []], 2),
    [{ nom: 'Jodorowsky', nombre: 3 }, { nom: 'Moebius', nombre: 2 }]);
  const read = [
    { meta: { auteurs: ['A'], editeur: 'Dargaud' }, univers: { valeur: 'Incal' } },
    { meta: { auteurs: ['A', 'B'], editeur: 'dargaud' } },
  ];
  const tops = readingTops(read);
  assert.deepEqual(tops.auteurs, [{ nom: 'A', nombre: 2 }, { nom: 'B', nombre: 1 }]);
  assert.deepEqual(tops.editeurs, [{ nom: 'Dargaud', nombre: 2 }]);
  assert.deepEqual(tops.univers, [{ nom: 'Incal', nombre: 1 }]);

  const items = [
    book('a', {}, { manuel: { dateAchat: '2026-03-02', prixPaye: 12.5 } }),
    book('b', {}, { manuel: { dateAchat: '2026-03-20', prixPaye: 7.25 } }),
    book('c', {}, { manuel: { dateAchat: '2025-12-01', prixPaye: 30 } }),
    book('d', {}, { dates: { ajout: '2026-06-01T10:00:00Z' } }),
    book('e', {}, { possession: 'wishlist', dates: { ajout: '2026-01-01' } }),
    book('f', {}),
  ];
  assert.deepEqual(monthlySpending(items, 2026), [0, 0, 19.75, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const history = collectionHistory(items);
  assert.equal(history.sansDate, 1);
  assert.deepEqual(history.years, [
    { annee: 2025, entres: 1, depense: 30, volumes: 2, depenseCumulee: 30 },
    { annee: 2026, entres: 3, depense: 19.75, volumes: 5, depenseCumulee: 49.75 },
  ]);
});

test('Lectures : éditeur et univers gardés ; lectures anciennes complétées par le volume', () => {
  const item = book('i', { titre: 'L\'Incal', auteurs: ['Jodorowsky'], editeur: 'Les Humanoïdes associés' }, {
    univers: { valeur: 'Jodoverse' }, lecture: { statut: 'lu', debut: null, fin: '2026-02-01' },
  });
  const record = readingRecord('L', item, 'x');
  assert.equal(record.volume.editeur, 'Les Humanoïdes associés');
  assert.equal(record.volume.univers, 'Jodoverse');
  const [asItem] = readingsAsItems([{ ...record, key: 'L__i' }]);
  assert.equal(asItem.meta.editeur, 'Les Humanoïdes associés');
  assert.deepEqual(asItem.univers, { valeur: 'Jodoverse' });
  const old = { id: 'L__i', type: 'bd', meta: { titre: 'L\'Incal', auteurs: [] }, lecture: item.lecture };
  const [enriched] = enrichReadings([old], new Map([['L__i', item]]));
  assert.equal(enriched.meta.editeur, 'Les Humanoïdes associés');
  assert.deepEqual(enriched.meta.auteurs, ['Jodorowsky']);
  assert.deepEqual(enriched.univers, { valeur: 'Jodoverse' });
});

test('Pages JdR : liens de recherche (GRoG et Philibert par leur recherche, Black Book par recherche web)', () => {
  const links = pageSearchLinks('Donjons & Chatons');
  assert.deepEqual(links.map(({ label }) => label), ['GRoG', 'Philibert', 'Black Book']);
  assert.equal(links[0].url, 'https://www.legrog.org/recherche?q=Donjons%20%26%20Chatons');
  assert.equal(links[1].url, 'https://www.philibertnet.com/fr/recherche?search_query=Donjons%20%26%20Chatons');
  assert.match(links[2].url, /^https:\/\/www\.google\.com\/search\?q=Donjons%20%26%20Chatons%20site%3Ashop\.black-book-editions\.fr$/);
  assert.deepEqual(pageSearchLinks('9782487985179').map(({ label }) => label), ['Philibert', 'Black Book']);
  assert.deepEqual(pageSearchLinks('  '), []);
});

test('Librairies : Fnac, Decitre, Cultura par recherche web limitée au site', async () => {
  const { bookshopSearchLinks } = await import('../js/sources/productpage.js');
  const links = bookshopSearchLinks(' 9782487985179 ');
  assert.deepEqual(links.map(({ label }) => label), ['Fnac', 'Decitre', 'Cultura']);
  assert.equal(links[1].url, 'https://www.google.com/search?q=9782487985179%20site%3Adecitre.fr');
  assert.deepEqual(bookshopSearchLinks(''), []);
});
