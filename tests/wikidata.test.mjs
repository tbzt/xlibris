// Wikidata : analyse des réponses réelles (docs/samples/wikidata-*).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { exactItems, namesFor, searchQuery, withoutEdition, worksFromSparql } from '../js/sources/wikidata.js';

const sample = async (file) => JSON.parse(await readFile(new URL(`../docs/samples/${file}`, import.meta.url), 'utf8'));

test('Wikidata : recherche, seuls les libellés ou alias exacts (casse et accents ignorés), le plus pertinent d\'abord', async () => {
  const row = (id, match, rang) => ({ item: { value: `http://www.wikidata.org/entity/${id}` }, match: { value: match }, rang: { value: String(rang) } });
  const response = { results: { bindings: [row('Q3', 'Le Trône de fer', 4), row('Q1', 'Le Trône de Fer, l\'intégrale - 3', 0), row('Q2', 'Le Trône de Fer', 1), row('Q2', 'Le Trône de Fer', 1)] } };
  assert.deepEqual(exactItems(response, 'le trone de FER'), ['Q2', 'Q3']);
  assert.deepEqual(exactItems({}, 'x'), []);
  assert.deepEqual(exactItems(await sample('wikidata-gamme.json'), 'L\'appel de Cthulhu'), ['Q1027121', 'Q1141815']);
});

test('Wikidata : le nom cherché ne sort pas de ses guillemets', () => {
  assert.ok(searchQuery('Dit "le \\ Rouge"').includes('mwapi:search "Dit \\"le \\\\ Rouge\\"" ;'));
  assert.match(searchQuery('x'), /P14656/);
});

test('Wikidata : jeux de rôle, liens GRoG et RPGGeek, univers dans l\'ordre de précision', async () => {
  const response = await sample('wikidata-sparql.json');
  const order = ['Q677281', 'Q21233639', 'Q400488'] /* l'ordre de la recherche */;
  const works = worksFromSparql(response, 'jdr', order);
  assert.equal(works.length, 2);
  assert.equal(works[0].wikidata, 'Q677281'); // classé avant Q21233639 par la recherche
  assert.deepEqual(works[0].ids, { grog: 'jeux/game-of-thrones', rpggeek: 'rpg/703' });
  assert.deepEqual(works[0].links, [
    { label: 'GRoG', url: 'https://www.legrog.org/jeux/game-of-thrones' },
    { label: 'RPGGeek', url: 'https://rpggeek.com/rpg/703' },
  ]);
  assert.deepEqual(works[0].univers, ['univers du Trône de fer', 'Le Trône de fer']);
  assert.equal(works[1].ids.rpggeek, 'rpgitem/44778'); // plusieurs RPGGeek : le premier gardé
  assert.deepEqual(worksFromSparql(response, 'bd', order), []); // pas de série BD Gest'
});

test('Wikidata : BD, lien Bédéthèque, pas d\'univers', async () => {
  const [blacksad] = worksFromSparql(await sample('wikidata-sparql-bd.json'), 'bd');
  assert.equal(blacksad.label, 'Blacksad');
  assert.deepEqual(blacksad.links, [{ label: 'Bédéthèque', url: 'https://www.bedetheque.com/serie-500-BD-.html' }]);
  assert.deepEqual(blacksad.univers, []);
  assert.deepEqual(worksFromSparql(await sample('wikidata-sparql-bd.json'), 'jdr'), []);
});

test('Wikidata : noms essayés pour une fiche', () => {
  assert.deepEqual(namesFor({ type: 'jdr', meta: { titre: 'Livre de base', gamme: 'Earthdawn' } }), ['Earthdawn', 'Livre de base']);
  assert.deepEqual(namesFor({ type: 'bd', meta: { titre: 'Quelque part', serie: 'Blacksad', tome: '1' } }), ['Blacksad', 'Quelque part']);
});

test('Wikidata : mention d\'édition retirée des noms essayés', () => {
  assert.equal(withoutEdition('Chroniques Oubliées Contemporain 2e édition'), 'Chroniques Oubliées Contemporain');
  assert.equal(withoutEdition('Earthdawn (4ème édition)'), 'Earthdawn');
  assert.equal(withoutEdition('Vampire - nouvelle édition'), 'Vampire');
  assert.equal(withoutEdition('Édition spéciale'), 'Édition spéciale');
  assert.deepEqual(namesFor({ type: 'jdr', meta: { titre: 'Blockbusters', gamme: 'Chroniques Oubliées Contemporain 2e édition' } }),
    ['Chroniques Oubliées Contemporain 2e édition', 'Chroniques Oubliées Contemporain', 'Blockbusters']);
});
