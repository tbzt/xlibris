// S190 : les résumés d'Inventaire et de Wikipédia, et le choix dans la fiche. Réponses réelles : docs/samples.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { chooseSummary, toSummarize } from '../js/blurb.js';
import { validateItem } from '../js/schema.js';
import { toldBy } from '../js/sources/inventaire.js';
import { eachSummary, findSummary } from '../js/sources/summaries.js';
import { ownNotes, resumeSource } from '../js/summary.js';

const sample = (name) => JSON.parse(readFileSync(new URL(`../docs/samples/${name}.json`, import.meta.url), 'utf8'));
const book = (more = {}) => ({ id: 'a', type: 'livre', possession: 'possede', supports: ['papier'], ids: { wikidata: 'Q1018063' }, meta: { titre: 'La nuit des temps', langue: 'fr' }, sources: [], lecture: { statut: null }, ...more });
/** Inventaire et Wikipédia répondent par leurs exemples réels. */
function online(t, { down = false } = {}) {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (url) => (String(url).includes('wikipedia.org') ? down ? new Response('', { status: 503 }) : Response.json(sample('wikipedia-intro')) : Response.json(sample('inventaire-resumes-oeuvre')));
}

test('Inventaire : un texte sous le nom de qui l\'a écrit, ou l\'article de Wikipédia', () => {
  assert.deepEqual(toldBy(sample('inventaire-resumes')).map(({ source }) => source), ['bnf']);
  assert.deepEqual(toldBy(sample('inventaire-resumes-oeuvre')), [{ article: 'La Nuit des temps', lien: 'https://fr.wikipedia.org/wiki/La_Nuit_des_temps' }]);
  assert.deepEqual(toldBy({ summaries: [{ key: 'frwiki', sitelink: { title: 'X' }, link: 'javascript:alert(1)' }] }), []);
});

test('l\'article sert en dernier recours, avec son lien ; celui d\'un autre titre n\'est que proposé', async (t) => {
  online(t);
  const found = await findSummary(book());
  assert.deepEqual([found.source, found.lien], ['wikipedia', 'https://fr.wikipedia.org/wiki/La_Nuit_des_temps']);
  const other = book({ meta: { titre: 'Un autre titre' } });
  assert.equal(await findSummary(other), null);
  const shown = await Array.fromAsync(eachSummary(other));
  assert.deepEqual([shown[0].source, shown.at(-1).pannes], ['wikipedia', []]);
});

test('le résumé déjà sur la fiche n\'est pas proposé de nouveau ; une source muette est nommée', async (t) => {
  online(t);
  const { resume } = await findSummary(book());
  assert.deepEqual(await Array.fromAsync(eachSummary(book({ resume }))), [{ pannes: [] }]);
  online(t, { down: true });
  assert.deepEqual(await Array.fromAsync(eachSummary(book())), [{ pannes: ['wikipedia'] }]);
});

test('choisir un résumé remplace le texte et sa source ; les notes et les autres champs restent', () => {
  const old = book({ manuel: { notes: 'Dédicacé.' }, resume: 'Ancien.', sources: [{ nom: 'bnf', date: '2026-12-01', champs: ['titre', 'resume'] }, { nom: 'sudoc', date: '2026-12-01', champs: ['resume'] }] });
  const next = chooseSummary(old, { resume: 'Nouveau.', source: 'wikipedia', lien: 'https://fr.wikipedia.org/wiki/X' }, '2027-01-02');
  assert.deepEqual(next.sources, [{ nom: 'bnf', date: '2026-12-01', champs: ['titre'] }, { nom: 'wikipedia', date: '2027-01-02', champs: ['resume'], lien: 'https://fr.wikipedia.org/wiki/X' }]);
  assert.deepEqual([next.resume, ownNotes(next), resumeSource(next).source.nom, validateItem(next)], ['Nouveau.', 'Dédicacé.', 'wikipedia', []]);
});

test('un livre cherché en vain avant ces sources se redemande', () => {
  assert.equal(toSummarize([book({ ids: { isbn: '9782266230919' }, recherches: { resume: '2027-01-01' } })], '2027-01-01').length, 1);
  assert.equal(toSummarize([book({ ids: { isbn: '9782266230919' }, recherches: { resumes: '2027-01-01' } })], '2027-01-01').length, 0);
});

test('refusée pour être allée trop vite, une demande est retentée une fois', async (t) => {
  online(t);
  const answer = globalThis.fetch;
  let refusals = 0;
  globalThis.fetch = async (url) => (refusals++ ? answer(url) : new Response('', { status: 429 }));
  assert.equal((await findSummary(book(), {}, { patience: 0 })).source, 'wikipedia');
});
