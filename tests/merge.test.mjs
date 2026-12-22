import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildItem, groupBySource, mergeCandidates } from '../js/merge.js';
import { findByCode } from '../js/search.js';

// Candidats réduits, repris des échantillons docs/samples (BnF et Open Library, L'Étranger).
const bnf = { source: 'bnf', confidence: 0.9, fields: {
  meta: { titre: 'L\'Étranger', auteurs: ['Albert Camus'], editeur: 'Gallimard', annee: 1971, pages: 191, langue: 'fr' },
  ids: { isbn: '9782070360024', bnfArk: 'ark:/12148/cb35239866r' } } };
const ol = { source: 'openlibrary', confidence: 0.8, fields: {
  meta: { titre: 'L’étranger', auteurs: ['Albert Camus'], editeur: 'Gallimard', annee: 1972, pages: 194,
    couvertureUrl: 'https://covers.openlibrary.org/b/id/1-M.jpg' },
  ids: { isbn: '9782070360024', olid: 'OL1M' } } };

test('la BnF prime pour un livre ; Open Library complète la couverture et son identifiant', () => {
  const merged = mergeCandidates({ openlibrary: ol, bnf }, 'livre', '2026-12-19');
  assert.equal(merged.meta.titre, 'L\'Étranger');
  assert.equal(merged.meta.annee, 1971);
  assert.equal(merged.meta.couvertureUrl, 'https://covers.openlibrary.org/b/id/1-M.jpg');
  assert.deepEqual(merged.ids, { isbn: '9782070360024', bnfArk: 'ark:/12148/cb35239866r', olid: 'OL1M' });
  assert.deepEqual(merged.sources, [
    { nom: 'bnf', date: '2026-12-19', champs: ['titre', 'auteurs', 'editeur', 'annee', 'pages', 'langue', 'isbn', 'bnfArk'] },
    { nom: 'openlibrary', date: '2026-12-19', champs: ['couvertureUrl', 'olid'], accord: ['titre', 'auteurs', 'editeur', 'annee', 'pages'] }, // S53 : ce qu'elle confirme
  ]);
});

test('pour les comics, Open Library passe devant', () => {
  assert.equal(mergeCandidates({ bnf, openlibrary: ol }, 'comics', 'd').meta.annee, 1972);
});

test('une source seule suffit ; une source sans apport n\'apparaît pas dans la provenance', () => {
  assert.deepEqual(mergeCandidates({ bnf }, 'livre', 'd').sources.map(({ nom }) => nom), ['bnf']);
  const empty = { source: 'openlibrary', confidence: 0.1, fields: { meta: { titre: 'X' } } };
  assert.deepEqual(mergeCandidates({ bnf, openlibrary: empty }, 'livre', 'd').sources.map(({ nom }) => nom), ['bnf']);
});

test('groupBySource garde l\'ordre de chaque source', () => {
  const second = { ...bnf, fields: { ...bnf.fields, meta: { ...bnf.fields.meta, annee: 2000 } } };
  assert.deepEqual(groupBySource([bnf, ol, second]), { bnf: [bnf, second], openlibrary: [ol] });
});

test('buildItem produit un item valide, et refuse une fiche sans titre', () => {
  const item = buildItem(mergeCandidates({ bnf }, 'livre', 'd'), { type: 'livre', possession: 'wishlist' });
  assert.equal(item.possession, 'wishlist');
  assert.deepEqual(item.supports, ['papier']);
  assert.throws(() => buildItem({ meta: {}, ids: {}, sources: [] }, { type: 'livre', possession: 'possede' }), /titre absent/);
});

test('findByCode reconnaît ISBN-10, ISBN-13, tirets et UPC', () => {
  const items = [
    { id: 'a', ids: { isbn: '9782070360024' } },
    { id: 'b', ids: { isbn: '2-253-00422-7' } },
    { id: 'c', ids: { ean: '0602547924179' } },
  ];
  assert.deepEqual(findByCode(items, '2070360024').map(({ id }) => id), ['a']);
  assert.deepEqual(findByCode(items, '978-2-253-00422-6').map(({ id }) => id), ['b']);
  assert.deepEqual(findByCode(items, '602547924179').map(({ id }) => id), ['c']);
  assert.deepEqual(findByCode(items, '9782012101333'), []);
});

test('consistentPicks écarte un titre sans rapport, garde les variantes de casse et d\'accents', async () => {
  const { consistentPicks } = await import('../js/merge.js');
  const ref = { source: 'openlibrary', fields: { meta: { titre: 'Watchmen' } } };
  const wrong = { source: 'googlebooks', fields: { meta: { titre: 'Superman Kal' } } };
  assert.deepEqual(consistentPicks({ openlibrary: ref, googlebooks: wrong }, 'livre').rejected, ['googlebooks']);
  const variant = { source: 'googlebooks', fields: { meta: { titre: 'L’ÉTRANGER' } } };
  const bnfRef = { source: 'bnf', fields: { meta: { titre: 'L\'Étranger' } } };
  assert.deepEqual(consistentPicks({ bnf: bnfRef, googlebooks: variant }, 'livre').rejected, []);
});

test('autre édition : seule l\'œuvre est reprise ; prix imprimé noté « manuel »', async () => {
  const { asOtherEdition, withPrintedPrice } = await import('../js/merge.js');
  const found = { source: 'bnf', confidence: 0.6, fields: {
    meta: { titre: 'Pyramides', auteurs: ['Terry Pratchett'], editeur: 'Pocket', annee: 2000, pages: 412,
      prixInitial: { montant: 45, devise: 'FRF', source: 'bnf' }, couvertureUrl: 'https://example.org/c.jpg' },
    ids: { isbn: '9782266099714', bnfArk: 'ark:/x' } } };
  const adapted = asOtherEdition(found);
  assert.deepEqual(adapted.fields.meta, { titre: 'Pyramides', auteurs: ['Terry Pratchett'], editeur: 'Pocket' });
  assert.deepEqual(adapted.fields.ids, {});
  assert.equal(adapted.otherEdition, true);

  const item = buildItem(mergeCandidates({ bnf: adapted }, 'livre', 'd'), { type: 'livre', possession: 'possede' });
  const priced = withPrintedPrice(item, 7.6, '2026-12-19');
  assert.deepEqual(priced.meta.prixInitial, { montant: 7.6, devise: 'EUR', source: 'manuel' });
  assert.deepEqual(priced.sources.at(-1), { nom: 'manuel', date: '2026-12-19', champs: ['prixInitial'] });
  assert.equal(withPrintedPrice(item, null, 'd'), item);
});
