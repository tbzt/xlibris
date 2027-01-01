// S35 : jeux de société sans BoardGameGeek — page Philibert (joueurs, durée, âge, thème, mécanismes), Wikidata (titre, code).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ageText, durationText, minutesText, parseRange, philibertTopFeatures, playersText } from '../js/games.js';
import { applyEdit } from '../js/item-edit.js';
import { buildItem, mergeCandidates } from '../js/merge.js';
import { pageToFields } from '../js/sources/productpage.js';
import { gameToFields, isGame, referencedIds } from '../js/sources/wikidatagames.js';

const sample = (name) => readFileSync(new URL(`../docs/samples/${name}`, import.meta.url), 'utf8');
const entities = JSON.parse(sample('wikidata-jeux-entites.json')).entities;
const labels = JSON.parse(sample('wikidata-jeux-libelles.json')).entities;

test('Intervalles : joueurs, durées, âges écrits à la main ou lus chez Philibert', () => {
  assert.deepEqual(parseRange('2 à 4'), [2, 4]);
  assert.deepEqual(parseRange('2-5'), [2, 5]);
  assert.deepEqual(parseRange('3'), [3, 3]);
  assert.deepEqual(parseRange('dès 10'), [10, null]);
  assert.deepEqual(parseRange('jusqu\'à 30', 'minutes'), [null, 30]);
  assert.deepEqual(parseRange('1h à 2h', 'minutes'), [60, 120]);
  assert.deepEqual(parseRange(''), [null, null]);
  assert.throws(() => parseRange('beaucoup'), /illisible/);
  assert.throws(() => parseRange('5 à 2'), /plus petit/);
  assert.deepEqual(philibertTopFeatures(['Français', 'à partir de 10 ans', 'moins de 30mn', '2 à 5 joueurs']),
    { ageMin: 10, dureeMin: null, dureeMax: 30, joueursMin: 2, joueursMax: 5 });
  assert.deepEqual(philibertTopFeatures(['30mn à 1h', '1 joueur']), { dureeMin: 30, dureeMax: 60, joueursMin: 1, joueursMax: 1 });
  assert.equal(playersText({ joueursMin: 1, joueursMax: 1 }), '1 joueureuse');
  assert.equal(durationText({ dureeMin: 30, dureeMax: 90 }), '30 min à 1 h 30');
  assert.equal(minutesText(75), '1 h 15');
  assert.equal(ageText({ ageMin: 8 }), 'dès 8 ans');
});

test('Page Philibert d\'un jeu de société : catégorie, joueurs, durée, âge, thème, mécanismes, prix, description', () => {
  const { type, meta, ids, notes } = pageToFields(sample('page-philibert-jeu.html'), 'https://www.philibertnet.com/fr/catch-up-games/188385-x.html');
  assert.equal(type, 'jeu');
  assert.deepEqual({ joueursMin: meta.joueursMin, joueursMax: meta.joueursMax, dureeMin: meta.dureeMin, dureeMax: meta.dureeMax, ageMin: meta.ageMin },
    { joueursMin: 2, joueursMax: 5, dureeMin: null, dureeMax: 30, ageMin: 10 });
  assert.equal(meta.genre, 'Médiéval'); // ligne « Thème »
  assert.deepEqual(meta.mecanismes, ['Cartes', 'Combinaison']);
  assert.deepEqual(meta.auteurs, ['Grégory GRARD', 'Mathieu Roussel']);
  assert.equal(meta.editeur, 'Catch Up Games');
  assert.deepEqual(meta.prixInitial, { montant: 5.9, devise: 'EUR', source: 'philibert' });
  assert.equal(ids.ean, '3760273010645');
  assert.match(notes, /^Château Combo - Sacrés Bestiaux ! : une extension animalière/);
  // Ancien échantillon (jeu sans bandeau) : catégorie seule.
  assert.equal(pageToFields(sample('page-philibert.html'), 'https://www.philibertnet.com/fr/x.html').type, 'jeu');
});

test('Wikidata : un jeu en champs de fiche (concepteurs selon la propriété, durées, code-barres, BGG), sans éditeur', () => {
  assert.equal(isGame(entities.Q228308), true);
  assert.ok(referencedIds([entities.Q228308]).includes('Q431402'));
  const rail = gameToFields(entities.Q228308, labels);
  assert.deepEqual(rail.meta, {
    titre: 'Les Aventuriers du Rail', auteurs: ['Alan R. Moon'], annee: 2004, genre: 'Eurogame',
    joueursMin: 2, joueursMax: 5, dureeMin: 30, dureeMax: 60, ageMin: 8,
  });
  assert.deepEqual(rail.ids, { ean: '0824968717813', wikidata: 'Q228308', bggId: '9209' });
  assert.equal(rail.type, 'jeu');
  assert.equal('editeur' in rail.meta, false);
  // Auteur sous P50 (Catane), concepteur sous P287 (Azul), une seule durée (75 min).
  const catan = gameToFields(entities.Q17271, labels);
  assert.deepEqual([catan.meta.auteurs, catan.meta.dureeMin, catan.meta.dureeMax], [['Klaus Teuber'], 75, 75]);
  assert.deepEqual(gameToFields(entities.Q44367843, labels).meta.auteurs, ['Michael Kiesling']);
});

test('Fiche d\'un jeu : ajout depuis Wikidata (boîte), puis joueurs et durée corrigés dans Modifier', () => {
  const fields = gameToFields(entities.Q133832348, labels);
  const item = buildItem(mergeCandidates({ wikidata: { source: 'wikidata', fields } }, 'jeu', '2026-12-20'), { type: 'jeu', possession: 'possede' });
  assert.deepEqual([item.type, item.supports], ['jeu', ['boite']]);
  assert.deepEqual([item.meta.dureeMin, item.meta.dureeMax, item.ids.bggId], [10, 25, '416851']);
  const next = applyEdit({ ...item, id: 'x' }, { joueurs: '1 à 5', duree: '15 à 30', ageMin: '8', mecanismes: 'Cartes, Combinaison' }, '2026-12-21');
  assert.deepEqual([next.meta.joueursMin, next.meta.joueursMax, next.meta.dureeMin, next.meta.dureeMax, next.meta.ageMin, next.meta.mecanismes],
    [1, 5, 15, 30, 8, ['Cartes', 'Combinaison']]);
  assert.throws(() => applyEdit({ ...item, id: 'x' }, { joueurs: 'plein' }, '2026-12-21'), /illisible/);
});
