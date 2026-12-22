// S55 : gammes de jeu de rôle — page de Philibert, réunion des listes, ce qui manque.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compareRange, mergeReading, nameKey, rangeId, rangesOf, splitName, stillListed, wishlistVolume } from '../js/ranges.js';
import { isProductUrl, parseRangePage, rangeOfProduct, rangeUrl } from '../js/sources/philibertrange.js';
import { belongsToRange } from '../js/sources/bnf.js';
import { validateItem } from '../js/schema.js';
import { checkTarget } from '../worker/relay.js';

const sample = (file) => readFile(new URL(`../docs/samples/${file}`, import.meta.url), 'utf8');
const CTHULHU = 'L\'Appel de Cthulhu';
const cthulhu = parseRangePage(await sample('page-philibert-gamme.html'));
const co = parseRangePage(await sample('page-philibert-gamme-p1.html'));
const read = (page, nom, range, date = '2026-12-22') => mergeReading(range, { source: 'philibert', date, volumes: page.volumes, lecture: { nom: page.nom } }, nom);
const rpg = (id, gamme, meta = {}, ids = {}) => ({ id, type: 'jdr', possession: 'possede', supports: ['papier'], meta: { titre: id, gamme, ...meta }, ids });
const titles = (entries) => entries.map(({ volume }) => volume.titre);

test('Page de gamme : titres sans la gamme, éditeur, prix, code, adresse', () => {
  assert.equal(cthulhu.nom, 'Appel de Cthulhu');
  assert.equal(cthulhu.volumes.length, 29);
  assert.equal(cthulhu.suite, null);
  const arkham = cthulhu.volumes.find(({ titre }) => titre === 'Arkham');
  assert.equal(arkham.ligne, CTHULHU);
  assert.equal(arkham.ean, '3558380117735');
  assert.equal(arkham.prix, 49.99);
  assert.match(arkham.url, /^https:\/\/www\.philibertnet\.com\/fr\/.+3558380117735\.html$/);
  assert.equal(cthulhu.volumes.find(({ titre }) => titre === 'Boîte de base').ligne, CTHULHU); // « Gamme : titre »
  assert.equal(cthulhu.volumes.filter(({ accessoire }) => accessoire).length, 3); // sets de dés
});

test('Page de gamme : suite, prix absent, code interne à la boutique', () => {
  assert.equal(co.volumes.length, 48);
  assert.equal(co.suite, 'https://www.philibertnet.com/fr/9653-chroniques-oubliees?p=2');
  const tree = co.volumes.find(({ titre }) => titre.startsWith('Les Enfants'));
  assert.deepEqual([tree.prix, tree.isbn, tree.ean], [null, null, null]);
  assert.equal(co.volumes.find(({ titre }) => titre === 'Bestiaire').isbn, '9782382277386');
  assert.equal(parseRangePage('<html>autre page</html>'), null);
});

test('Adresses : gamme, produit, le reste refusé ; même règle au relais', async () => {
  assert.equal(rangeUrl('https://www.philibertnet.com/fr/943-appel-de-cthulhu?orderby=price#x'), 'https://www.philibertnet.com/fr/943-appel-de-cthulhu');
  for (const bad of ['https://www.philibertnet.com/fr/recherche?search_query=x', 'https://evil.example/fr/943-x', 'https://www.philibertnet.com/fr/content/2-mentions', 'x']) assert.equal(rangeUrl(bad), null);
  assert.ok(isProductUrl('https://www.philibertnet.com/fr/iello/181602-x-3701551706799.html'));
  assert.ok(checkTarget('https://www.philibertnet.com/fr/943-appel-de-cthulhu').url);
  assert.ok(checkTarget(co.suite).url);
  for (const bad of ['?orderby=price', '?p=2&n=100', '?n=100', '?id_currency=2']) assert.match(checkTarget(`https://www.philibertnet.com/fr/943-appel-de-cthulhu${bad}`).error, /chemin/);
  assert.match(checkTarget('https://www.philibertnet.com/fr/panier').error, /chemin/);
  assert.deepEqual(rangeOfProduct(await sample('page-philibert-jdr.html')), { nom: 'Les Chroniques de l\'étrange', url: 'https://www.philibertnet.com/fr/15729-les-chroniques-de-l-etrange' });
  assert.equal(rangeOfProduct(await sample('page-philibert-jeu.html')), null); // jeu de société
});

test('Noms : article, accents et ponctuation ignorés ; ligne plus précise que la gamme', () => {
  assert.equal(nameKey('L’Appel de Cthulhu'), nameKey('Appel de Cthulhu'));
  assert.equal(rangeId('Vampire, la mascarade'), rangeId('Vampire : La Mascarade'));
  assert.equal(rangeId(' … '), null);
  assert.deepEqual(splitName('Vampire : la Mascarade V5 - Sabbat', 'Vampire la Mascarade'), { ligne: 'Vampire : la Mascarade V5', titre: 'Sabbat' });
  assert.deepEqual(splitName('Set de 7 Dés Call of Cthulhu', 'Appel de Cthulhu'), { ligne: null, titre: 'Set de 7 Dés Call of Cthulhu' });
});

test('Sans liste : étendue inconnue, aucun manque annoncé', () => {
  const found = compareRange(undefined, [rpg('a', CTHULHU)], CTHULHU);
  assert.equal(found.connue, false);
  assert.deepEqual(found.manquants, []);
  assert.deepEqual(found.horsListe, []);
});

test('Manquants : code, titre ou sous-titre reconnus ; dés mis de côté ; volume inconnu de la liste signalé', () => {
  const items = [
    rpg('par code', CTHULHU, {}, { ean: '3558380117735' }), // Arkham
    rpg('Manuel du Gardien', 'Appel de Cthulhu', { editeur: 'Edge' }, { isbn: '9788416357840' }), // ISBN contre EAN du fabricant
    rpg('s', CTHULHU, { titre: CTHULHU, sousTitre: 'Pulp Cthulhu' }),
    rpg('Les 5 Supplices', CTHULHU),
    rpg('Berlin la Dépravée', 'Autre gamme'),
  ];
  const found = compareRange(read(cthulhu, CTHULHU), items, CTHULHU);
  assert.deepEqual(titles(found.presents).sort(), ['Arkham', 'Manuel du Gardien', 'Pulp Cthulhu']);
  assert.equal(found.ecartes.length, 3);
  assert.equal(found.manquants.length, 29 - 3 - 3);
  assert.ok(titles(found.manquants).includes('Berlin la Dépravée')); // même titre, autre gamme
  assert.deepEqual(found.horsListe.map(({ id }) => id), ['Les 5 Supplices']);
});

test('Autre édition : dite, pas comptée comme un manque', () => {
  const items = [rpg('Manuel du gardien', CTHULHU, { editeur: 'Jeux Descartes', annee: 1994 }, { isbn: '9782740800904' })];
  const found = compareRange(read(cthulhu, CTHULHU), items, CTHULHU);
  assert.deepEqual(titles(found.autresEditions), ['Manuel du Gardien']);
  assert.ok(!titles(found.manquants).includes('Manuel du Gardien'));
});

test('Page plus large que la gamme : les autres lignes sont mises de côté, et se remettent', () => {
  const nom = 'Chroniques Oubliées Fantasy';
  const range = read(co, nom);
  const found = compareRange(range, [], nom);
  assert.deepEqual(titles(found.ecartes), ['Les Enfants de l’arbre', 'Pointe noire']); // Chroniques Oubliées Aventures
  const back = compareRange({ ...range, remis: [found.ecartes[1].volume.cle] }, [], nom);
  assert.ok(titles(back.manquants).includes('Pointe noire'));
  assert.equal(compareRange(read(co, 'Chroniques Oubliées'), [], 'Chroniques Oubliées').ecartes.length, 0);
});

test('Choix de l\'utilisateur : mis de côté, relié ; un lien vers un volume disparu ne compte plus', () => {
  const range = read(cthulhu, CTHULHU);
  const [first, second] = compareRange(range, [], CTHULHU).manquants.map(({ volume }) => volume);
  const chosen = { ...range, ecartes: [first.cle], liens: { [second.cle]: 'x' } };
  const found = compareRange(chosen, [rpg('x', CTHULHU, { titre: 'Tout autre titre' })], CTHULHU);
  assert.ok(titles(found.ecartes).includes(first.titre));
  assert.ok(titles(found.presents).includes(second.titre));
  assert.ok(titles(compareRange(chosen, [], CTHULHU).manquants).includes(second.titre));
});

test('Relecture : rien ne disparaît, le prix suit, un volume retiré de la page est daté ; choix gardés', () => {
  const before = { ...read(cthulhu, CTHULHU, undefined, '2026-01-10'), ecartes: ['z'] };
  const later = { nom: cthulhu.nom, volumes: cthulhu.volumes.slice(1).map((volume) => ({ ...volume, prix: 10 })) };
  const after = read(later, CTHULHU, before, '2026-12-22');
  assert.equal(after.volumes.length, 29);
  assert.deepEqual(after.ecartes, ['z']);
  assert.equal(stillListed(after, after.volumes[0], 'philibert'), false);
  assert.equal(stillListed(after, after.volumes[1], 'philibert'), true);
  assert.equal(after.volumes[1].prix, 10);
  assert.equal(before.volumes[1].prix, 49.99); // l'ancienne liste n'est pas modifiée : « Annuler » la rend
});

test('Deux sources : même code réuni, même titre d\'un autre éditeur distinct', () => {
  const range = read(co, 'Chroniques Oubliées');
  const bnf = [
    { titre: 'Bestiaire', editeur: 'Black book éditions', annee: 2025, isbn: '9782382277386', url: 'https://catalogue.bnf.fr/ark:/x' },
    { titre: 'Bestiaire', editeur: 'Autre maison', annee: 1990, isbn: '9782740800904' },
  ];
  const both = mergeReading(range, { source: 'bnf', date: '2026-12-22', volumes: bnf });
  assert.equal(both.volumes.length, 49);
  const same = both.volumes.find(({ isbn }) => isbn === '9782382277386');
  assert.deepEqual(Object.keys(same.vus), ['philibert', 'bnf']);
  assert.equal(same.annee, 2025);
  assert.equal(same.editeur, 'Black Book');
});

test('BnF : ensemble parent au nom de la gamme, ou livre de base sans parent', () => {
  const record = (meta) => ({ meta, ids: {} });
  assert.ok(belongsToRange(record({ titre: 'France', gamme: 'Shadowrun' }), 'Shadowrun'));
  assert.ok(belongsToRange(record({ titre: 'Vampire, la mascarade' }), 'Vampire : la Mascarade'));
  assert.ok(!belongsToRange(record({ titre: 'Shadowrun, le guide', gamme: 'Mondes & héros' }), 'Shadowrun'));
  assert.ok(!belongsToRange(record({ titre: 'Vampires' }), 'Vampire'));
});

test('Wishlist : fiche valide, avec source, prix et lien ; reconnue ensuite dans la liste', () => {
  const range = read(co, 'Chroniques Oubliées');
  const volume = range.volumes.find(({ titre }) => titre === 'Bestiaire');
  const wished = { id: 'w1', ...wishlistVolume(volume, 'Chroniques Oubliées', rpg('m', 'Chroniques Oubliées')) };
  assert.deepEqual(validateItem(wished), []);
  assert.equal(wished.meta.edition, '2e édition');
  assert.equal(wished.sources[0].nom, 'philibert');
  assert.equal(wished.souhait.lien, volume.vus.philibert.url);
  assert.ok(titles(compareRange(range, [wished], 'Chroniques Oubliées').presents).includes('Bestiaire'));
});

test('Gammes de la bibliothèque : orthographes réunies', () => {
  const found = rangesOf([rpg('a', CTHULHU), rpg('b', CTHULHU), rpg('c', 'Appel de Cthulhu'), rpg('d', 'Ars Magica'), { ...rpg('e', ''), meta: { titre: 'e' } }]);
  assert.deepEqual(found.map(({ nom, volumes }) => [nom, volumes.length]), [['Ars Magica', 1], [CTHULHU, 3]]);
});
