// Contributions et Index (S131) : rôles, écritures d'un même nom, page d'un nom, correction à la main.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyEdit, markManual } from '../js/item-edit.js';
import { alphabet, gatherNames, keyOf, mayBeSame, namePage, namesMatching, personKey, splitPerson } from '../js/names.js';
import { compareToSources, lacksRoles } from '../js/recheck.js';
import { contributionsOf, othersOf, othersText, parseOthers, roleOfCode } from '../js/roles.js';
import { filterItems, searchItems } from '../js/search.js';
import { validateItem } from '../js/schema.js';
import { essai } from './outils/collection.mjs';

const { items } = essai();
const find = (titre) => items.find(({ meta }) => meta.titre === titre);
const DAY = '2026-12-27';

test('Collection d\'essai : toutes les fiches sont valides', () => {
  assert.deepEqual(items.flatMap((item) => validateItem(item)), []);
});

test('Codes UNIMARC : le 440 est un dessinateur en bande dessinée, un illustrateur ailleurs ; un éditeur commercial n\'est rien', () => {
  assert.deepEqual([roleOfCode('440', 'bd'), roleOfCode('440', 'livre'), roleOfCode('730', 'jdr'), roleOfCode('650', 'livre')], ['dessinateur', 'illustrateur', 'traducteur', null]);
});

test('Contributions : la liste des auteurs, corrigée à la main, l\'emporte sur la source', () => {
  const item = { type: 'livre', meta: { auteurs: ['William Gibson', 'Bruce Sterling'], contributions: [{ nom: 'W. Gibson', role: 'auteur' }, { nom: 'William Gibson', role: 'auteur' }, { nom: 'Jean Bonnefoy', role: 'traducteur' }] } };
  assert.deepEqual(contributionsOf(item).map(({ nom, role }) => `${nom}:${role}`), ['William Gibson:auteur', 'Jean Bonnefoy:traducteur', 'Bruce Sterling:auteur']);
  assert.deepEqual(othersOf(item), [{ role: 'traducteur', noms: ['Jean Bonnefoy'] }]);
  assert.deepEqual(contributionsOf({ type: 'album', meta: { auteurs: ['Radiohead'] } }), [{ nom: 'Radiohead', role: 'artiste' }], 'une fiche d\'avant reste lisible');
});

test('Modifier les autres contributeurs : aller et retour, rôle inconnu refusé avec un exemple', () => {
  const item = find('Neuromancien');
  assert.equal(othersText(item), 'Jean Bonnefoy (traducteur)');
  const next = applyEdit(item, { autres: 'Jean Bonnefoy (traducteur) ; Gérard Klein (Préfacier)' }, DAY);
  assert.deepEqual(next.meta.contributions, [{ nom: 'William Gibson', role: 'auteur' }, { nom: 'Jean Bonnefoy', role: 'traducteur' }, { nom: 'Gérard Klein', role: 'prefacier' }]);
  assert.ok(next.sources.find(({ nom }) => nom === 'manuel').champs.includes('contributions'));
  assert.equal(applyEdit(item, { autres: othersText(item) }, DAY).meta.contributions, item.meta.contributions, 'inchangé : rien n\'est marqué manuel');
  assert.throws(() => parseOthers('Jean Bonnefoy'), /rôle entre parenthèses/);
});

test('Une même personne : initiales, ordre du nom ; une abréviation est une piste, jamais une fusion d\'office', () => {
  assert.equal(personKey('H.P. Lovecraft'), personKey('H. P. Lovecraft'));
  assert.equal(personKey('Le Guin, Ursula K.'), personKey('Ursula K. Le Guin'));
  assert.notEqual(personKey('Jean Ray'), personKey('Jean Rey'));
  const same = (a, b) => mayBeSame(personKey(a), personKey(b));
  assert.ok(same('H. P. Lovecraft', 'Howard Phillips Lovecraft'));
  assert.ok(same('Philip Dick', 'Philip K. Dick'));
  assert.equal(same('Jean Bonnefoy', 'Yves Bonnefoy'), false);
  assert.equal(same('Alan Moore', 'Ada Moore'), false);
  assert.deepEqual(splitPerson('Ursula K. Le Guin'), { prenom: 'Ursula K.', famille: 'Le Guin' });
});

test('Page d\'un traducteur : ce qu\'il a fait, avec qui, dans l\'ordre des années', () => {
  const page = namePage(items, 'personne', keyOf('personne', 'Jean Bonnefoy'));
  assert.deepEqual(page.roles.map(({ role, volumes }) => [role, volumes.length]), [['traducteur', 4]]);
  assert.deepEqual(page.annees, [1982, 2015]);
  assert.deepEqual(page.avec.map(({ entry, communs }) => [entry.nom, communs]), [['William Gibson', 2], ['Douglas Adams', 1]]);
  assert.equal(namePage(items, 'personne', 'personne de connu'), null);
});

test('Un univers relie livres, bandes dessinées, jeux de rôle et jeux', () => {
  const page = namePage(items, 'univers', keyOf('univers', 'Mythe de Cthulhu'));
  assert.ok(page.salles.length >= 4, page.salles.map(({ nom }) => nom).join());
  assert.ok(page.ensembles.some(({ nom, sorte }) => nom === 'L\'Appel de Cthulhu' && sorte === 'gamme'));
});

test('Index : rangé au nom de famille, un groupe à son propre nom', () => {
  const letterOf = (nom) => alphabet(items).find(({ noms }) => noms.some((entry) => entry.nom === nom)).lettre;
  assert.deepEqual(['Ursula K. Le Guin', 'Massive Attack', 'William Gibson'].map(letterOf), ['L', 'M', 'G']);
  assert.equal(alphabet(items).flatMap(({ noms }) => noms).some(({ nom }) => nom === 'Collectif'), false);
});

test('Recherche : un traducteur se trouve dans la Collection, pas dans Vérifier', () => {
  assert.equal(searchItems(items, { query: 'bonnefoy' }).length, 4);
  assert.equal(filterItems(items, { query: 'planchat' }).length, 0, 'en boutique, on ne croit pas posséder un livre pour son traducteur');
  assert.deepEqual(namesMatching(items, 'bonne').map(({ nom }) => nom), ['Jean Bonnefoy']);
  assert.deepEqual(namesMatching(items, 'le'), []);
});

test('Réunir deux écritures : tous les volumes, tous les rôles, et la provenance', () => {
  const other = { ...find('Malpertuis'), id: 'x', meta: { ...find('Malpertuis').meta, auteurs: ['Howard Phillips Lovecraft'], contributions: undefined } };
  const all = [...items, other];
  const page = namePage(all, 'personne', keyOf('personne', 'H. P. Lovecraft'));
  const [twin] = page.jumeaux;
  const [[before, after]] = gatherNames(twin, page.nom, DAY, markManual);
  assert.equal(before, other);
  assert.deepEqual(after.meta.auteurs, ['H. P. Lovecraft']);
  assert.deepEqual(after.sources.find(({ nom }) => nom === 'manuel').champs, ['auteurs']);
});

test('Comparer aux sources apprend les rôles d\'une fiche d\'avant, une fois, sans toucher aux auteurs', () => {
  const { contributions, ...meta } = find('Neuromancien').meta;
  const old = { ...find('Neuromancien'), meta, sources: [{ nom: 'bnf', date: DAY, champs: ['titre', 'auteurs'] }] };
  assert.ok(lacksRoles(old));
  const groups = { bnf: [{ source: 'bnf', confidence: 0.9, fields: { meta: { titre: 'Neuromancien', auteurs: ['William Gibson'], contributions }, ids: {} } }] };
  const { item } = compareToSources(old, groups, DAY);
  assert.deepEqual(item.meta.contributions, contributions);
  assert.deepEqual(item.meta.auteurs, old.meta.auteurs);
  assert.ok(item.sources.find(({ nom }) => nom === 'bnf').champs.includes('contributions'));
  const without = compareToSources(old, { bnf: [{ ...groups.bnf[0], fields: { meta: { titre: 'Neuromancien' }, ids: {} } }] }, DAY).item;
  assert.equal(lacksRoles(without), false, 'la BnF ne dit rien : pas redemandé à chaque fois');
  assert.deepEqual(validateItem(without), []);
});

test('Rôles : une fiche que les catalogues ne connaissent pas, ou confondent, n\'est pas redemandée à chaque passage', () => {
  const old = { id: 'x', type: 'livre', possession: 'possede', ids: { isbn: '9782290308202' }, meta: { titre: 'Neuromancien' }, sources: [{ nom: 'bnf', date: DAY, champs: ['titre'] }] };
  assert.ok(lacksRoles(old));
  const other = compareToSources(old, { bnf: [{ source: 'bnf', type: 'livre', fields: { meta: { titre: 'Recettes de cuisine' }, ids: {} } }] }, DAY);
  assert.equal(other.status, 'mismatch');
  assert.equal(lacksRoles(other.item), false);
  const none = compareToSources(old, {}, DAY);
  assert.equal(none.status, 'none');
  assert.equal(lacksRoles(none.item), false);
  assert.equal(none.item.controle, DAY);
});

test('Rôles : la BnF en panne pendant la comparaison sera redemandée', () => {
  const old = { id: 'x', type: 'livre', possession: 'possede', ids: { isbn: '9782290308202' }, meta: { titre: 'Neuromancien' }, sources: [{ nom: 'bnf', date: DAY, champs: ['titre'] }] };
  const groups = { bnf: [], openlibrary: [{ source: 'openlibrary', type: 'livre', fields: { meta: { titre: 'Neuromancien' }, ids: {} } }] };
  const { status, item } = compareToSources(old, groups, DAY, { pannes: ['bnf'] });
  assert.equal(status, 'found');
  assert.ok(lacksRoles(item));
  assert.equal(lacksRoles(compareToSources(old, groups, DAY).item), false);
});
