// S138 : le classement au sein d'une catégorie (js/order.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrangeItems, shelfRuns } from '../js/arrangement.js';
import { leavesOf, orderText } from '../js/notice.js';
import { authorOf, compareItems, filingTitle, letterOfName, sortItems, splitPerson } from '../js/order.js';
import { spineName } from '../js/spine.js';

const make = (type) => (titre, meta = {}) => ({ id: titre, type, possession: 'possede', supports: ['papier'], meta: { titre, auteurs: [], ...meta } });
const [book, bd, jdr] = ['livre', 'bd', 'jdr'].map(make);
const titles = (items) => items.map(({ meta }) => meta.titre);
const by = (...auteurs) => ({ auteurs });

test('Titre : l\'article et les guillemets ne comptent pas, un mot qui leur ressemble compte', () => {
  assert.deepEqual(['La Horde du Contrevent', 'L’Affaire', "L'Affaire", '« Les Furtifs »', 'Une vie', 'The Wire', 'Lautrec', 'Les', 'Des souris', '1984'].map((title) => filingTitle(title)),
    ['Horde du Contrevent', 'Affaire', 'Affaire', 'Furtifs »', 'vie', 'Wire', 'Lautrec', 'Les', 'Des souris', '1984']);
  assert.equal(filingTitle('A la recherche du temps perdu', 'fr'), 'A la recherche du temps perdu');
  assert.equal(filingTitle('A Wizard of Earthsea', 'en'), 'Wizard of Earthsea');
});

test('Nom : particules, nom déjà inversé, Jr.', () => {
  assert.deepEqual(['Ursula K. Le Guin', 'Honoré de Balzac', 'Joachim du Bellay', 'Gibson, William', 'Kurt Vonnegut Jr.', 'Homère'].map((nom) => splitPerson(nom).famille),
    ['Le Guin', 'Balzac', 'du Bellay', 'Gibson', 'Vonnegut', 'Homère']);
  assert.equal(authorOf(book('x', by('Collectif'))), null);
});

test('Livres : à l\'auteur, puis série ou titre ; sans auteur, au titre ; d\'Ormesson à O', () => {
  const items = [
    book('Le Guide du voyageur galactique', by('Douglas Adams')), book('La Zone du Dehors', by('Alain Damasio')), book('La Horde du Contrevent', by('Alain Damasio')),
    book('Les Furtifs', by('Alain Damasio')), book('Neuromancien', by('William Gibson')), book('Au plaisir de Dieu', by('Jean d\'Ormesson')),
    book('Le Livre des merveilles', by('Collectif')), book('Terremer', by('Ursula K. Le Guin')),
  ];
  assert.deepEqual(titles(sortItems(items)), ['Le Guide du voyageur galactique', 'Les Furtifs', 'La Horde du Contrevent', 'La Zone du Dehors', 'Neuromancien', 'Terremer', 'Le Livre des merveilles', 'Au plaisir de Dieu']);
});

test('Une série de livres reste entière quand un tome a un autre auteur, ou aucun', () => {
  const tome = (n, ...auteurs) => book(`T${n}`, { serie: 'La Saga', tome: String(n), auteurs });
  const items = [tome(3, 'Zoé Zed'), book('Autre', by('Marc Mil')), tome(2), tome(1, 'Ann Abel'), tome(4, 'Ann Abel')];
  assert.deepEqual(titles(sortItems(items)), ['T1', 'T2', 'T3', 'T4', 'Autre']);
  assert.equal(shelfRuns(sortItems(items))[0].name, 'La Saga', 'plusieurs auteurs : la plaque dit la série, pas l\'un d\'eux');
});

test('BD : à la série sans article, tomes dans l\'ordre, romains compris, hors-série à la fin', () => {
  const tome = (n) => bd(`Tour ${n}`, { serie: 'Les Cités obscures', tome: n, auteurs: ['François Schuiten'] });
  const items = [tome('HS'), tome('IX'), tome('T. 10'), tome('V'), tome('2'), bd('Arzach', by('Moebius')), bd('L\'Incal', by('Moebius'))];
  assert.deepEqual(titles(sortItems(items)), ['Arzach', 'Tour 2', 'Tour V', 'Tour IX', 'Tour T. 10', 'Tour HS', 'L\'Incal']);
});

test('Jeu de rôle : une gamme n\'est pas coupée par ses séries', () => {
  const items = [jdr('Campagne 1', { gamme: 'Shadowrun', serie: 'Zurich', tome: '1' }), jdr('Trail', { gamme: 'Tir' }), jdr('Base', { gamme: 'Shadowrun' })];
  assert.deepEqual(titles(sortItems(items)), ['Base', 'Campagne 1', 'Trail']);
});

test('L\'ordre ne se contredit jamais, quel que soit le mélange', () => {
  const pool = [];
  for (const type of ['livre', 'bd', 'jdr', 'album', 'film']) for (const serie of [null, 'La Série']) for (const gamme of [null, 'Gamme']) for (const tome of [null, '2', 'HS']) for (const edition of [null, '6e']) for (const annee of [null, 1990]) {
    pool.push(make(type)(`T${pool.length % 7}`, { serie, gamme, tome, edition, annee, auteurs: pool.length % 3 ? ['Ann Abel'] : [] }));
  }
  const sign = (a, b) => Math.sign(compareItems(a, b)) + 0;
  for (let index = 0; index < 20000; index += 1) {
    const [a, b, c] = [1, 7, 13].map((step) => pool[(index * step + (index % 11) * step * 3) % pool.length]);
    assert.equal(sign(a, b), -sign(b, a) + 0);
    if (sign(a, b) <= 0 && sign(b, c) <= 0) assert.ok(sign(a, c) <= 0);
  }
});

test('Un univers réunit d\'abord les catégories ; le dos et la plaque nomment l\'auteur', () => {
  const univers = { valeur: 'U' };
  const items = [bd('Aa'), book('Zz', by('Ann Abel')), jdr('Mm'), book('Yy', by('Ann Abel')), book('Bb', by('Bo Bix'))].map((item) => ({ ...item, univers }));
  const [group] = arrangeItems(items, 'univers');
  assert.deepEqual(titles(group.items), ['Yy', 'Zz', 'Bb', 'Aa', 'Mm']);
  assert.deepEqual(shelfRuns(group.items).slice(0, 2).map(({ name, items: { length } }) => [name, length]), [['Abel', 2], [null, 1]]);
  assert.equal(spineName(items[4]), 'Bix');
  assert.equal(spineName(items[0]), '');
});

test('Catalogue : même ordre que l\'étagère, la tête dit ce qui range', () => {
  const items = [bd('La Tour', { serie: 'Les Cités obscures', tome: '3', auteurs: ['François Schuiten'] }), bd('Arzach', by('Moebius')), bd('Brüsel', { serie: 'Les Cités obscures', tome: '5' })];
  const [{ notices, lettres }] = leavesOf(items);
  assert.deepEqual(notices.map(({ item }) => item.id), titles(sortItems(items)));
  assert.deepEqual(notices.map(({ tete }) => tete), [null, { famille: 'Cités obscures', prenom: 'Les' }, null]);
  assert.deepEqual([...lettres], ['A', 'C']);
  assert.equal(orderText(items), 'par série');
  assert.equal(letterOfName('1984'), '#');
});
