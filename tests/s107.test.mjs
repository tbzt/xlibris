// S107 (premier temps) : les mesures des trophées, recalculées d'après les fiches ; un champ déduit ne fait pas avancer.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TROPHIES, gaps, progress, trophySurveyText } from '../js/trophies.js';

const vol = (id, meta = {}, more = {}) => ({ id, type: 'livre', possession: 'possede', supports: ['papier'], sources: [], lecture: { statut: null }, meta: { titre: id, ...meta }, ...more });
const read = (fin = '2026-03-01', passees = []) => ({ lecture: { statut: 'lu', debut: null, fin, passees } });

test('Onze trophées, chacun mesuré', () => {
  assert.equal(TROPHIES.length, 11);
  const values = progress([]);
  assert.deepEqual(Object.keys(values).sort(), TROPHIES.map(({ id }) => id).sort());
});

test('Collection : volumes sur l\'étagère, sortes, décennies, genres et auteurs sûrs seulement', () => {
  const items = [
    vol('a', { annee: '1987', genre: 'Polar', auteurs: ['Ellroy'] }),
    vol('b', { annee: '1989', genre: 'polar', auteurs: ['ellroy', 'Autre'] }, { type: 'bd' }),
    vol('c', { annee: '2004', genre: 'SF' }, { sources: [{ nom: 'Déduit', champs: ['genre'], deduit: true }] }),
    vol('w', { annee: '1950', genre: 'Western' }, { possession: 'wishlist' }),
  ];
  const values = progress(items);
  assert.equal(values.catalogue, 3);
  assert.equal(values.rayons, 2);
  assert.equal(values.siecle, 2, '1980 et 2000 ; la wishlist ne compte pas');
  assert.equal(values.explorateur, 1, 'Polar une fois, SF déduit écarté');
  assert.equal(values.rencontres, 2);
  assert.equal(gaps(items).genresDeduits, 1);
});

test('Lire : relectures, genres lus, belle endormie seulement avec une vraie date d\'achat', () => {
  const items = [
    vol('a', { genre: 'Polar' }, { ...read('2026-02-01', [{ statut: 'lu', debut: null, fin: null }]), manuel: { dateAchat: '2024-01-10' } }),
    vol('b', { genre: 'SF' }, { ...read('2026-02-01'), dates: { ajout: '2020-01-01' } }),
    vol('c', {}, { ...read(null) }),
  ];
  const values = progress(items);
  assert.equal(values.lecteur, 4);
  assert.equal(values.premiersPas, 2);
  assert.equal(values.endormie, 1, 'l\'entrée au catalogue ne compte pas');
  assert.equal(gaps(items).lecturesSansFin, 2);
});

test('Séries : complète et lue en entier seulement avec un total dit', () => {
  const t = (id, n, more = {}) => vol(id, { serie: 'Saga', tome: String(n) }, more);
  const items = [t('1', 1, read()), t('2', 2, read())];
  const totals = new Map([['livre~saga', { total: 2 }]]);
  assert.equal(progress(items).integrale, 0);
  assert.equal(progress(items).traite, 0);
  assert.equal(progress(items, totals).integrale, 1);
  assert.equal(progress(items, totals).traite, 1);
  assert.equal(gaps(items).seriesLuesSansTotal, 1);
});

test('Passeur : prêts rendus seulement ; le relevé ne porte que des nombres', () => {
  const items = [vol('a', { auteurs: ['Secret'] }, { prets: [{ a: 'Lucie', depuis: '2026-01-01', rendu: '2026-02-01' }, { a: 'Paul', depuis: '2026-03-01' }] })];
  assert.equal(progress(items).passeur, 1);
  const text = trophySurveyText(progress(items), gaps(items), { own: false, version: '1.88.1' });
  assert.match(text, /Passeur \(prêts rendus\) : 1/);
  assert.match(text, /partagée avec vous/);
  assert.doesNotMatch(text, /Lucie|Secret|Paul/);
});

test('Paliers : seuils du relevé, palier suivant, rien au dernier', async () => {
  const { levelOf, nextStep, THRESHOLDS } = await import('../js/trophies.js');
  assert.deepEqual(THRESHOLDS.catalogue, [100, 500, 1000]);
  assert.equal(levelOf('catalogue', 395), 1);
  assert.equal(levelOf('rencontres', 629), 2);
  assert.equal(levelOf('integrale', 0), 0);
  assert.deepEqual(nextStep('catalogue', 395, 1), { cible: 500, valeur: 395, palier: 2 });
  assert.equal(nextStep('passeur', 20, 3), null);
});

test('Paliers nouveaux : seulement au-dessus de ce qui est gagné ; en bibliothèque partagée, lectures et prêts seulement', async () => {
  const { newLevels } = await import('../js/trophies.js');
  const values = { catalogue: 395, lecteur: 52, passeur: 0, rencontres: 629 };
  assert.deepEqual(newLevels(values, { catalogue: { niveau: 1 } }), [{ id: 'rencontres', niveau: 2 }, { id: 'lecteur', niveau: 1 }]);
  assert.deepEqual(newLevels(values, {}, ['personnel']), [{ id: 'lecteur', niveau: 1 }]);
});

test('Document enregistré nettoyé ; annonce en mots', async () => {
  const { cleanTrophies, announceText } = await import('../js/trophies.js');
  assert.deepEqual(cleanTrophies({ obtenus: { lecteur: { niveau: 2, date: '2026-12-24' }, faux: { niveau: 1 }, passeur: { niveau: 4 } }, ceremonie: true }),
    { obtenus: { lecteur: { niveau: 2, date: '2026-12-24' } }, ceremonie: true });
  assert.deepEqual(cleanTrophies(null), { obtenus: {}, ceremonie: false });
  assert.equal(announceText('lecteur', 2), 'Trophée : Lecteurice, deuxième palier — 100 lectures terminées.');
});

test('Au singulier pour un seuil de 1', async () => {
  const { stepText } = await import('../js/trophies.js');
  assert.equal(stepText('passeur', 1), '1 prêt rendu');
  assert.equal(stepText('passeur', 2), '5 prêts rendus');
});
