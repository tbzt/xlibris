// S152 : « Tout reprendre », rôles jusque-là perdus (BnF en second, GRoG, Philibert), univers et faits de Wikidata.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { applyCompletion, findingOf, withoutFinding } from '../js/completion.js';
import { applyEdit, pageFormPlan, withPageProvenance } from '../js/item-edit.js';
import { buildPiles, settleCard } from '../js/piles.js';
import { canRevise, repriseProgress, reviseItem, toRevise, universeAsWritten } from '../js/reprise.js';
import { toCopyAgain } from '../js/pages.js';
import { contributionsOf, othersText } from '../js/roles.js';
import { validateItem } from '../js/schema.js';
import { grogPageToFields } from '../js/sources/grog.js';
import { pageToFields } from '../js/sources/productpage.js';
import { rangeNamesFor, worksFromSparql } from '../js/sources/wikidata.js';
import { bnfWithKey, personFromSparql, personQuery, universeFromName, universeFromSparql } from '../js/sources/wikidatafacts.js';
import { cleanUpkeep, refusedFor, upkeepPatch, withReprise } from '../js/upkeep.js';

const DAY = '2026-12-28';
const text = (file) => readFile(new URL(`../docs/samples/${file}`, import.meta.url), 'utf8');
const sample = async (file) => JSON.parse(await text(file));
const book = (extra = {}) => ({
  id: 'x', type: 'livre', possession: 'possede', supports: ['papier'], ids: { isbn: '9782290308202' }, lecture: { statut: null },
  meta: { titre: 'Neuromancien', auteurs: ['William Gibson'], editeur: 'J\'ai lu', annee: 2001 }, sources: [{ nom: 'bnf', date: '2026-01-01', champs: ['titre', 'auteurs'] }], ...extra,
});
const told = [{ nom: 'William Gibson', role: 'auteur', autorite: { bnf: '11904823' } }, { nom: 'Jean Bonnefoy', role: 'traducteur' }, { nom: 'Ana Vell', role: 'illustrateur' }];
const report = (meta = {}, pannes = []) => ({ pannes, groups: { bnf: [{ source: 'bnf', confidence: 0.9, fields: { meta: { titre: 'Neuromancien', auteurs: ['William Gibson'], contributions: told, ...meta }, ids: {} } }] } });

test('Un illustrateur cité à côté des auteurs se voit ; il s\'efface si vous avez corrigé les auteurs', () => {
  const item = book({ meta: { ...book().meta, contributions: told } });
  assert.equal(othersText(item), 'Jean Bonnefoy (traduction) ; Ana Vell (illustration)'.split(' ; ').reverse().join(' ; '));
  const corrected = { ...item, sources: [{ nom: 'manuel', date: DAY, champs: ['auteurs'] }] };
  assert.equal(othersText(corrected), 'Jean Bonnefoy (traduction)');
});

test('Un illustrateur écrit à la main dans « Autres contributeurs » n\'est plus perdu', () => {
  const next = applyEdit(book({ sources: [{ nom: 'manuel', date: DAY, champs: ['auteurs'] }] }), { autres: 'Loïc Muzy (illustrateur)' }, DAY);
  assert.equal(othersText(next), 'Loïc Muzy (illustration)');
  assert.deepEqual(validateItem(next), []);
  assert.equal(othersText(applyEdit(next, { autres: '' }, DAY)), '', 'et il s\'efface');
});

test('GRoG : traducteurs, illustrateurs et cartographes sont lus ; les auteurs ne changent pas', async () => {
  const { meta } = grogPageToFields(await text('grog-trone-de-fer.html'), 'https://www.legrog.org/x');
  const named = (role) => meta.contributions.filter((entry) => entry.role === role).map(({ nom }) => nom);
  assert.ok(named('traducteur').includes('Sandy Julien') && named('illustrateur').includes('Ted Galaday') && named('couverture').includes('Michael Komarck') && named('cartographe').includes('Jared Blando'));
  assert.deepEqual(named('auteur'), meta.auteurs);
  assert.ok(!meta.auteurs.includes('Sandy Julien'));
});

test('Une page collée dans « Modifier » remplit les autres contributeurs, ou s\'ajoute à eux, et garde sa provenance', async () => {
  const fields = grogPageToFields(await text('grog-te-deum.html'), 'https://www.legrog.org/x');
  const { fill } = pageFormPlan(fields, () => '');
  const [, value] = fill.find(([name]) => name === 'autres');
  const item = withPageProvenance(applyEdit(book({ type: 'jdr', meta: { titre: 'Te Deum', auteurs: fields.meta.auteurs } }), { autres: value }, DAY), { source: 'grog', fields }, DAY);
  assert.ok(item.sources.find(({ nom }) => nom === 'grog').champs.includes('contributions'));
  assert.ok(contributionsOf(item).some(({ role }) => role === 'illustrateur'));
  const { differ } = pageFormPlan(fields, (name) => (name === 'autres' ? 'Ana Vell (traducteur)' : ''));
  assert.ok(differ.find(([name]) => name === 'autres')[2].startsWith('Ana Vell (traducteur) ; '));
});

test('Philibert : la ligne « Illustrations » donne les illustrateurs', async () => {
  const { meta } = pageToFields(await text('page-philibert-jdr-systeme.html'), 'https://www.philibertnet.com/fr/x.html');
  assert.ok(meta.contributions.some(({ role }) => role === 'illustrateur'));
});

test('Reprise : une fiche complète et déjà contrôlée gagne ce qui lui manque, sans perdre ce qu\'elle a', () => {
  const item = book({ controle: '2026-06-01', recherches: { roles: '2026-06-01', tout: '2026-06-01' }, meta: { ...book().meta, contributions: [{ nom: 'William Gibson', role: 'auteur' }] } });
  const next = reviseItem(item, { report: report({ annee: 1985, pages: 320 }), work: { wikidata: 'Q1', univers: 'La Conurb' } }, DAY);
  assert.deepEqual(next.meta.contributions, told, 'le numéro de l\'auteur, le traducteur et l\'illustrateur');
  assert.equal(next.meta.annee, 2001, 'une valeur en place ne change pas');
  assert.ok(next.preuves.annee, 'le désaccord est noté');
  assert.equal(next.univers, undefined, 'l\'univers attend votre accord');
  assert.deepEqual([next.trouve.champs.pages, next.trouve.champs.univers, next.trouve.oeuvre], [320, 'La Conurb', 'Q1']);
  assert.equal(next.recherches.reprise, DAY);
  assert.deepEqual(validateItem(next), []);
  assert.deepEqual(reviseItem(next, { report: report({ annee: 1985, pages: 320 }), work: null }, DAY).meta, next.meta, 'une seconde fois n\'ajoute rien');
});

test('Reprise : des contributeurs saisis à la main restent les vôtres', () => {
  const item = book({ meta: { ...book().meta, contributions: [{ nom: 'William Gibson', role: 'auteur' }, { nom: 'Bo Lind', role: 'traducteur' }] }, sources: [{ nom: 'manuel', date: DAY, champs: ['contributions'] }] });
  const { contributions } = reviseItem(item, { report: report() }, DAY).meta;
  assert.deepEqual(contributions, [told[0], { nom: 'Bo Lind', role: 'traducteur' }]);
});

test('Reprise : une source nécessaire en panne, la fiche sera redemandée ; un autre ouvrage ne la remplit pas', () => {
  assert.equal(reviseItem(book(), { report: report({}, ['sudoc']) }, DAY).recherches.reprise, undefined);
  assert.equal(reviseItem(book(), { report: report({}, ['googlebooks']) }, DAY).recherches.reprise, DAY);
  assert.equal(reviseItem(book(), { report: null, pannes: ['wikidata'] }, DAY).recherches, undefined);
  const other = report({ titre: 'Recettes de cuisine', contributions: [{ nom: 'Un Chef', role: 'auteur' }] });
  const next = reviseItem(book(), { report: other }, DAY);
  assert.ok(next.soupcon && !next.meta.contributions);
  const confirmed = book({ verifie: { autre: '2026-02-01' } });
  assert.deepEqual(reviseItem(confirmed, { report: other }, DAY), { ...confirmed, recherches: { reprise: DAY } });
});

test('Reprise : une réponse qui attendait déjà n\'est pas perdue', () => {
  const item = book({ trouve: { date: '2026-12-01', champs: { genre: 'Science-fiction' }, sources: [{ nom: 'inventaire', date: '2026-12-01', champs: ['genre'] }] } });
  const next = reviseItem(item, { report: report({ pages: 320 }) }, DAY);
  assert.deepEqual(next.trouve.champs, { genre: 'Science-fiction', pages: 320 });
  assert.deepEqual(next.trouve.sources.map(({ nom }) => nom), ['inventaire', 'bnf']);
});

test('Univers : à valider, noté déduit ; refusé, il ne revient pas', () => {
  const item = reviseItem(book(), { work: { wikidata: 'Q1', univers: 'La Conurb' } }, DAY);
  const card = buildPiles([item], null, DAY).valider[0];
  const line = card.lignes.find(({ cle }) => cle === 'trouve:univers');
  assert.equal(line.texte, 'univers : La Conurb');
  const kept = settleCard(card, { coches: new Set(['trouve:univers']) }, null, DAY).item;
  assert.deepEqual([kept.univers, kept.ids.wikidata, kept.meta.univers, kept.trouve], [{ valeur: 'La Conurb', deduit: true }, 'Q1', undefined, undefined]);
  const { upkeep } = settleCard(card, { coches: new Set() }, null, DAY);
  assert.equal(reviseItem(withoutFinding(item), { work: { wikidata: 'Q1', univers: 'La Conurb' } }, DAY, { refused: refusedFor(upkeep, 'x') }).trouve, undefined);
  assert.equal(findingOf({ ...item, univers: { valeur: 'Le mien' } }), null, 'le vôtre l\'emporte');
  assert.equal(applyCompletion(item, { fields: { univers: 'La Conurb' }, sources: item.trouve.sources }).sources.at(-1).nom, 'wikidata');
  assert.equal(universeAsWritten('mythe de Cthulhu', [{ univers: { valeur: 'Mythe de Cthulhu' } }]), 'Mythe de Cthulhu');
});

test('Reprise : elle continue où elle en était, et recommence quand on la relance', () => {
  const items = [book(), book({ id: 'y', recherches: { reprise: DAY } }), { ...book({ id: 'z', type: 'jeu' }), ids: {} }];
  assert.equal(canRevise(items[2]), false);
  assert.deepEqual(toRevise(items, DAY).map(({ id }) => id), ['x']);
  assert.deepEqual(repriseProgress(items, DAY), { total: 2, faites: 1 });
  assert.equal(toRevise(items, '2027-06-01').length, 2);
  assert.deepEqual(toRevise(items, null), []);
  const memory = withReprise({ refus: {}, reprise: { autre: '2026-01-01' } }, 'moi', DAY);
  assert.deepEqual(cleanUpkeep(memory).reprise, { autre: '2026-01-01', moi: DAY });
  assert.deepEqual(upkeepPatch(memory, withReprise(memory, 'moi', null), 'effacer'), { reprise: { moi: 'effacer' } });
});

test('GRoG à recopier : seulement les fiches qui en viennent et ne disent pas la maquette', () => {
  const old = book({ type: 'jdr', ids: { pageUrl: 'https://www.legrog.org/jeux/x' }, sources: [{ nom: 'grog', date: DAY, champs: ['titre'] }] });
  assert.equal(toCopyAgain([old, book(), { ...old, meta: { ...old.meta, contributions: [{ nom: 'Ana Vell', role: 'maquettiste' }] } }]).length, 1);
});

test('Wikidata : un roman est reconnu à son titre et à son auteur', async () => {
  const response = await sample('wikidata-roman.json');
  const [work] = worksFromSparql(response, 'livre', [], ['J.R.R. Tolkien']);
  assert.deepEqual([work.monde, work.annee], ['Légendaire de Tolkien', 1954]);
  assert.deepEqual(worksFromSparql(response, 'livre', [], ['Autre Personne']), []);
  assert.deepEqual(worksFromSparql(response, 'jdr'), []);
  const [game] = worksFromSparql(await sample('wikidata-gamme.json'), 'jdr');
  assert.deepEqual([game.monde, game.annee, game.auteurs], ['mythe de Cthulhu', 1981, ['Sandy Petersen']]);
  assert.deepEqual(rangeNamesFor({ type: 'jdr', meta: { titre: 'Livre de base', gamme: 'Ptolus' } }), ['Ptolus']);
});

test('Wikidata : une personne par son numéro, jamais par son nom', async () => {
  assert.deepEqual(['11888092', '11913507', '11911659'].map(bnfWithKey), ['11888092r', '11913507k', '11911659m']); // relevés sur Wikidata
  assert.equal(personQuery(undefined), null);
  assert.equal(personQuery({ bnf: '1" } #' }), null);
  assert.match(personQuery({ bnf: '11911659' }), /wdt:P268 "11911659m"/);
  const response = await sample('wikidata-personne.json');
  const facts = personFromSparql(response);
  assert.deepEqual([facts.naissance, facts.mort, facts.pays], [1929, 2018, ['États-Unis']]);
  const [row] = response.results.bindings;
  assert.equal(personFromSparql({ results: { bindings: [row, { ...row, item: { value: 'http://www.wikidata.org/entity/Q1' } }] } }), null, 'deux personnes : on ne choisit pas');
  assert.equal(personFromSparql({ results: { bindings: [{ ...row, naissanceP: { value: '7' } }] } }).naissance, null, 'un siècle n\'est pas une année');
  assert.deepEqual(universeFromSparql(await sample('wikidata-univers.json'), 'Mythe de Cthulhu').auteurs, ['H. P. Lovecraft']);
});

test('Reprise : le nom de la notice prend l\'écriture de vos auteurs', () => {
  const item = book({ meta: { titre: 'Neuromancien', auteurs: ['J. R. R. Tolkien'] } });
  const { contributions } = reviseItem(item, { report: report({ contributions: [{ nom: 'John Ronald Reuel Tolkien', role: 'auteur', autorite: { bnf: '11926763' } }] }) }, DAY).meta;
  assert.deepEqual(contributions, [{ nom: 'J. R. R. Tolkien', role: 'auteur', autorite: { bnf: '11926763' } }]);
});

test('Wikidata : un univers saisi à la main se trouve par son nom exact ; deux réponses, aucune', async () => {
  const response = await sample('wikidata-univers-nom.json');
  assert.deepEqual([universeFromName(response, 'Mythe de Cthulhu').wikidata, universeFromName(response, 'Cthulhu')], ['Q621596', null]);
  const [row] = response.results.bindings;
  assert.equal(universeFromName({ results: { bindings: [row, { ...row, item: { value: 'http://www.wikidata.org/entity/Q1' } }] } }, 'Mythe de Cthulhu'), null);
});
