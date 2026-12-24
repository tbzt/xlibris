// S101 : le relevé de la carte — l'archipel, les marées et Dériver mesurés sur la collection, sans titre ni auteur.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { surveyCollection, surveyDrift, surveyText } from '../js/map-survey.js';

const vol = (id, type, meta = {}, more = {}) => ({ id, type, possession: 'possede', supports: ['papier'], sources: [], lecture: { statut: null }, meta: { titre: `Titre secret ${id}`, auteurs: [], ...meta }, ...more });

const items = [
  vol('a', 'livre', { genre: 'Policier', auteurs: ['Auteur secret'], annee: 1990 }, { dates: { ajout: '2026-12-02' } }),
  vol('b', 'livre', { genre: 'Policier', auteurs: ['Auteur secret'], annee: 2001 }, { manuel: { dateAchat: '2010-04-01' } }),
  vol('c', 'livre', { genre: 'Roman', annee: 2001 }),
  vol('d', 'bd', {}, { dates: { ajout: '2026-12-03' } }),
  vol('e', 'livre'),
  vol('w', 'livre', { genre: 'Policier' }, { possession: 'wishlist' }),
];

test('La carte et les marées, sur les seuls volumes de l\'étagère', () => {
  const { carte, marees } = surveyCollection(items);
  assert.deepEqual({ ...carte, plusGrandes: carte.plusGrandes.map(({ nom, volumes }) => `${nom} ${volumes}`) },
    { volumes: 5, genres: 2, categories: 1, gammes: 0, volumesEnGamme: 0, jdrSansGamme: 0, ilesDeStyle: 0, disquesParStyle: 0, disquesParGenre: 0, rivage: 1, plusGrandes: ['Policier 2', 'Bandes dessinées 1', 'Roman 1'], uneSeule: 1, liens: 0, dense: false });
  assert.deepEqual(marees.parutions, { premiere: 1990, derniere: 2001, annees: 2, sansDate: 2 });
  assert.equal(marees.arriveesParAchat, 1);
  assert.equal(marees.arriveesParSaisie, 2);
  assert.equal(marees.grandeSaisie, null);
});

test('Dériver : un échantillon régulier, les raisons comptées', () => {
  const shelf = items.filter(({ possession }) => possession === 'possede');
  const { echantillon, raisons, sansVoisin } = surveyDrift(shelf, 50);
  assert.equal(echantillon, 5);
  assert.equal(raisons.auteur, 2); // a ↔ b
  assert.ok(sansVoisin >= 1);
  assert.equal(surveyDrift(Array.from({ length: 200 }, (_, i) => vol(`x${i}`, 'livre')), 50).echantillon, 50);
});

test('Le texte copié : ni titre ni auteur ; les noms d\'îles peuvent être retirés', () => {
  const survey = surveyCollection(items);
  const text = surveyText(survey, { largeur: 390, ouvertureMs: 120, zoomMs: 30, nomsAffiches: 3, nomsTotal: 4 }, { version: '1.83.0' });
  assert.doesNotMatch(text, /secret/);
  assert.match(text, /^Relevé de la carte, version 1\.83\.0/);
  assert.match(text, /Plus grandes îles : Policier 2, Bandes dessinées \(catégorie\) 1, Roman 1\./);
  assert.match(text, /Cet appareil \(390 px\) : ouverture 120 ms/);
  const anonymous = surveyText(survey, null, { withNames: false });
  assert.match(anonymous, /Plus grandes îles : île 1 2, île 2 \(catégorie\) 1, île 3 1\./);
  assert.match(anonymous, /Cet appareil : non mesuré\./);
});
