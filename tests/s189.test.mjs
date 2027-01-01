// S189 : les résumés des catalogues, pour tous les livres.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bestSummary, lacksSummary, looksEnglish, summaryFromEditions, tidySummary, toSummarize, withSummary } from '../js/blurb.js';
import { applyEdit } from '../js/item-edit.js';
import { mergeCandidates } from '../js/merge.js';
import { validateItem } from '../js/schema.js';
import { volumeToFields } from '../js/sources/googlebooks.js';
import { findSummary } from '../js/sources/summaries.js';
import { resumeSource } from '../js/summary.js';

const LONG = 'Un jeune garçon trouve la carte d\'une île dans le coffre d\'un vieux marin, et part sur la mer avec un équipage dont la moitié est faite de pirates.';
const ADAPTATION = `${LONG} La bande dessinée reprend les planches du feuilleton.`;
const book = (more = {}) => ({ id: 'a', type: 'livre', possession: 'possede', supports: ['papier'], ids: { isbn: '9782070360024' }, meta: { titre: 'L\'Île au trésor', auteurs: ['R. L. Stevenson'], langue: 'fr' }, sources: [{ nom: 'bnf', date: '2026-12-01', champs: ['titre'] }], lecture: { statut: null }, ...more });

test('un texte abîmé est remis en état, un faux résumé écarté', () => {
  assert.equal(tidySummary('<p style="text-align: justify">Il est rare qu un livre change la face des choses. Celui-ci l a fait.On en parle encore.</p>'), 'Il est rare qu\'un livre change la face des choses. Celui-ci l\'a fait. On en parle encore.');
  assert.equal(tidySummary('La 4e de couv. indique : "C\'est la marâtre la plus détestée de toute l\'histoire du royaume."'), 'C\'est la marâtre la plus détestée de toute l\'histoire du royaume.');
  assert.equal(tidySummary('Product Dimensions: 11.3 x 8.7 x 0.3 inches Weight: 0.9 Lb. and more words to be long'), null);
  assert.equal(tidySummary('Roman.'), null);
  assert.ok(tidySummary(`${`${LONG} `.repeat(13)}Puis le récit s'arr`).endsWith('pirates.'));
  assert.ok(!/l'a|d'a/.test(tidySummary('Le plan d a été gardé tel quel dans cette phrase assez longue.')), 'une seule occurrence ne prouve rien');
});

test('un résumé anglais n\'est gardé que pour un livre qui n\'est pas en français', () => {
  const english = 'The story of a young boy and his life on the island, from the day he finds the map of the treasure to the end of the trip.';
  assert.ok(looksEnglish(english) && !looksEnglish(LONG));
  assert.equal(bestSummary([english], { langue: 'fr' }), null);
  assert.equal(bestSummary([english], { langue: 'en' }), english);
  assert.equal(bestSummary(['Une courte accroche, de moins de cent vingt signes.', LONG]), LONG);
});

test('une autre édition : même titre, même tome, même sorte d\'ouvrage, pas une version facile', () => {
  const record = (type, notes, meta = {}) => ({ type, notes, meta: { titre: 'L\'île au trésor', langue: 'fr', ...meta } });
  assert.equal(summaryFromEditions([record('bd', ADAPTATION), record(undefined, LONG)], book()), LONG);
  assert.equal(summaryFromEditions([record('bd', ADAPTATION)], book()), null);
  assert.equal(summaryFromEditions([record('livre', LONG, { collection: 'Lire en français facile' })], book()), null);
  assert.equal(summaryFromEditions([record('livre', LONG, { tome: '2' })], book()), null);
  assert.equal(summaryFromEditions([record('livre', LONG, { titre: 'L\'île mystérieuse' })], book()), null);
  const quote = `— Monsieur le directeur, ${LONG}`;
  assert.equal(summaryFromEditions([record('livre', quote), record('livre', LONG)], book()), LONG);
});

test('qui n\'a pas de résumé, et quand le redemander', () => {
  assert.ok(lacksSummary(book()));
  assert.ok(lacksSummary(book({ ids: {} })), 'sans code : titre et auteur suffisent');
  for (const other of [{ resume: LONG }, { type: 'magazine' }, { type: 'album' }, { soupcon: { titre: 'Autre', date: '2026-12-01' } }]) assert.ok(!lacksSummary(book(other)));
  const emptied = applyEdit(book({ resume: LONG }), { resume: '' }, '2027-01-01');
  assert.ok(!lacksSummary(emptied), 'un résumé que vous avez effacé ne revient pas');
  const vain = withSummary(book(), null, '2027-01-01');
  assert.deepEqual([toSummarize([vain], '2027-02-01').length, toSummarize([vain], '2027-08-01').length], [0, 1]);
});

test('le résumé trouvé entre dans la fiche sous sa source, sans rien remplacer', () => {
  const next = withSummary(book(), { resume: LONG, source: 'sudoc' }, '2027-01-01');
  assert.deepEqual([next.resume, resumeSource(next).source.nom, validateItem(next)], [LONG, 'sudoc', []]);
  assert.deepEqual(withSummary(book(), { resume: LONG, source: 'bnf' }, '2027-01-01').sources, [{ nom: 'bnf', date: '2026-12-01', champs: ['titre', 'resume'] }]);
  const mine = book({ resume: 'Le mien.' });
  assert.equal(withSummary(mine, { resume: LONG, source: 'bnf' }, '2027-01-01').resume, 'Le mien.');
});

test('un livre ajouté reçoit le vrai résumé plutôt que l\'accroche, et jamais les dimensions du paquet', () => {
  const pick = (source, notes) => ({ source, confidence: 0.9, fields: { meta: { titre: 'L\'Île au trésor' }, ids: {}, notes } });
  const merged = mergeCandidates({ bnf: pick('bnf', 'Une chasse au trésor sur une île des Caraïbes.'), sudoc: pick('sudoc', LONG) }, 'livre', '2027-01-01');
  assert.equal(merged.resume, LONG);
  assert.ok(merged.sources.find(({ nom }) => nom === 'sudoc').champs.includes('resume'));
  assert.equal(volumeToFields({ id: 'x', volumeInfo: { title: 'Astérix', language: 'fr', description: 'Product Dimensions: 11.3 x 8.7 x 0.3 inches Weight: 0.9 Lb.' } }).notes, null);
});

test('une source en panne : erreur, donc à redemander ; rien trouvé partout : null', async (t) => {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async () => new Response('', { status: 429 });
  await assert.rejects(findSummary(book(), {}, { patience: 0 }), /quota/);
  await assert.rejects(findSummary(book({ ids: {} }), {}, { patience: 0 }), /quota/);
});
