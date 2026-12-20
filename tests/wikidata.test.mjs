// Wikidata : analyse des réponses réelles (docs/samples/wikidata-*).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { exactMatches, namesFor, sparqlFor, withoutEdition, worksFromSparql } from '../js/sources/wikidata.js';

const sample = async (file) => JSON.parse(await readFile(new URL(`../docs/samples/${file}`, import.meta.url), 'utf8'));

test('Wikidata : recherche, seuls les libellés ou alias exacts (casse et accents ignorés)', async () => {
  const ids = exactMatches(await sample('wikidata-search.json'), 'le trone de FER');
  assert.ok(ids.includes('Q677281') && ids.includes('Q21233639') && ids.includes('Q400488')); // alias « Le Trône de Fer »
  assert.ok(!ids.includes('Q431927')); // « Le Trône de Fer, l'intégrale - 3 »
  assert.ok(!ids.includes('Q124453945')); // « … : le jeu de cartes »
  assert.deepEqual(exactMatches({ search: [] }, 'x'), []);
});

test('Wikidata : requête SPARQL limitée aux entités trouvées', () => {
  const query = sparqlFor(['Q1', 'Q2']);
  assert.match(query, /VALUES \?item \{ wd:Q1 wd:Q2 \}/);
  assert.match(query, /P14656/);
});

test('Wikidata : jeux de rôle, liens GRoG et RPGGeek, univers dans l\'ordre de précision', async () => {
  const response = await sample('wikidata-sparql.json');
  const order = exactMatches(await sample('wikidata-search.json'), 'Le Trône de fer');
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
