// S84 : une porte par usage — Collection, recherche, navigation (revue d'expérience n° 3, F1, F2, F3, F10, F13).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { filterItems, searchExamples, searchItems, stateView } from '../js/search.js';

const make = (id, type, meta = {}, extra = {}) => ({ id, type, possession: 'possede', supports: ['papier'], ids: {}, meta: { titre: id, ...meta }, lecture: { statut: null }, ...extra });
const items = [
  make('Emeraude', 'jdr', { gamme: 'Shadowrun', typeOuvrage: 'Scénario', annee: 1996, auteurs: ['Tom Dowd'] }, { prets: [{ a: 'Julien', depuis: '2026-06-01', rendu: null }] }),
  make('Seattle', 'jdr', { gamme: 'Shadowrun', typeOuvrage: 'Supplément', annee: 1996, langue: 'en', auteurs: ['Tom Dowd'] }),
  make('Lanterne', 'jdr', { gamme: 'Lanternes' }, { possession: 'attendu', commande: { campagne: 'Kickstarter Lanternes' } }),
  make('Kumo', 'bd', { auteurs: ['Auteur fictif'] }, { lecture: { statut: 'en_cours' }, etiquettes: ['à offrir'] }),
];

test('Mots d\'état : la vue qu\'ils désignent, quelle que soit leur écriture', () => {
  assert.deepEqual(stateView('en cours')?.values, { possession: '', statut: 'en_cours' });
  assert.equal(stateView('  En  Cours ')?.label, 'En cours');
  assert.equal(stateView('Wishlist')?.label, 'Wishlist');
  assert.equal(stateView('prêtés')?.label, 'Prêtés');
  assert.equal(stateView('à lire')?.label, 'Pile à lire');
  assert.equal(stateView('commandés')?.label, 'Attendus');
  assert.equal(stateView('à rendre')?.label, 'À rendre');
  assert.equal(stateView('germinal'), null);
  assert.equal(stateView('en cours de route'), null, 'seulement la phrase entière');
  assert.equal(searchItems(items, stateView('en cours').values).length, 1);
});

test('Emprunteur et campagne : trouvés par la Collection, pas par Vérifier', () => {
  assert.deepEqual(searchItems(items, { query: 'julien' }).map(({ id }) => id), ['Emeraude']);
  assert.deepEqual(searchItems(items, { query: 'kickstarter' }).map(({ id }) => id), ['Lanterne']);
  assert.deepEqual(filterItems(items, { query: 'julien' }), [], 'Vérifier reste strict');
  assert.deepEqual(filterItems(items, { query: 'kickstarter' }), []);
});

test('Exemples de recherche : pris dans la collection, chacun trouve un volume, quatre au plus', () => {
  const examples = searchExamples(items);
  assert.ok(examples.length >= 3 && examples.length <= 4, examples.join(' | '));
  assert.ok(examples.includes('Shadowrun'));
  assert.ok(examples.includes('Dowd'), 'nom de l\'auteur le plus présent');
  assert.ok(!examples.some((query) => /fictif/i.test(query)), 'un auteur de remplissage n\'est pas un exemple');
  for (const query of examples) assert.ok(searchItems(items, { query }).length > 0, query);
  assert.deepEqual(searchExamples([]), []);
  assert.ok(searchExamples(items, 6).includes('Shadowrun -Scénario'), 'une exclusion, quand la gamme a plusieurs types d\'ouvrage');
});

test('Collection : la ligne des raccourcis ne garde que des vues ; le sommaire est sur la page de garde', () => {
  const collection = readFileSync(new URL('../js/ui/collection.js', import.meta.url), 'utf8');
  const row = collection.slice(collection.indexOf("'aria-label': 'Raccourcis'"), collection.indexOf("'Que lire ensuite ?')"));
  assert.ok(!/anthologiesLink|rangesLink/.test(row), 'Gammes et Florilèges quittent la ligne');
  assert.match(collection, /circleLink\.hidden = !recues\.length/, 'Cercle : seulement avec une invitation reçue');
  assert.match(collection, /button\.hidden = \(!total \|\| \(onlyIfAlert && !old\)\) && !shortcutActive\(values\)/, 'une vue vide est cachée');
  for (const label of ['Wishlist', 'Attendus', 'Médiathèque']) assert.match(collection, new RegExp(`label: '${label}'.*onlyIfAlert: true`), `${label} : sur alerte seulement`);
  assert.match(collection, /line\.append\(displayToggle, filtersToggle, bar,/, 'grand écran : l\'affichage derrière son bouton');
  assert.match(collection, /function showReadOnly\(\)/);
  const bookplate = readFileSync(new URL('../js/ui/bookplate.js', import.meta.url), 'utf8');
  for (const href of ['#/gamme', '#/florileges', '#/inventaire', '#/recit', '#/cercle', '#/vitrine']) assert.ok(bookplate.includes(`'${href}'`), href);
});
