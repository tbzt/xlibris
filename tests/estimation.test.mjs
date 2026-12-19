import test from 'node:test';
import assert from 'node:assert/strict';
import { addComparable, estimationFrom, removeComparable, searchLinks, siteOf } from '../js/estimation.js';
import { applyEdit, knownUniverses, seriesKey, seriesSiblings, withUniverse } from '../js/item-edit.js';
import { validateItem } from '../js/schema.js';

const book = {
  id: 'a', type: 'livre', possession: 'possede', supports: ['papier'],
  meta: { titre: 'Pyramides', auteurs: ['Terry Pratchett'], serie: 'Les Annales du Disque-monde', tome: '7' },
  ids: { isbn: '9782266211871' }, sources: [],
};

test('searchLinks : Leboncoin, Vinted, AbeBooks par ISBN, eBay vendus, ISBN-10', () => {
  const links = searchLinks(book);
  assert.deepEqual(links.map(({ label }) => label), ['Leboncoin', 'Vinted', 'AbeBooks', 'eBay (vendus)', 'Leboncoin (ISBN)']);
  assert.equal(links[0].url, 'https://www.leboncoin.fr/recherche?text=Pyramides%20tome%207%20Terry%20Pratchett');
  assert.equal(links[2].url, 'https://www.abebooks.fr/servlet/SearchResults?isbn=9782266211871');
  assert.match(links[3].url, /LH_Sold=1&LH_Complete=1$/);
  assert.equal(links[4].url, 'https://www.leboncoin.fr/recherche?text=2266211870');
  assert.match(searchLinks({ ...book, ids: {} })[2].url, /kn=Pyramides/);
});

test('annonces : ajout sourcé, fourchette, remplacement par adresse, retrait', () => {
  let item = addComparable(book, { url: ' https://www.leboncoin.fr/ad/livres/1 ', prix: '18 €', etat: 'Bon' }, '2026-12-19');
  item = addComparable(item, { url: 'https://www.ebay.fr/itm/2', prix: '7,50', vendu: true }, '2026-12-19');
  assert.deepEqual(item.estimation, {
    min: 7.5, max: 18, devise: 'EUR', date: '2026-12-19', methode: 'manuel', confiance: 'faible',
    comparables: [
      { url: 'https://www.leboncoin.fr/ad/livres/1', prix: 18, date: '2026-12-19', source: 'leboncoin.fr', etat: 'Bon', vendu: false },
      { url: 'https://www.ebay.fr/itm/2', prix: 7.5, date: '2026-12-19', source: 'ebay.fr', etat: null, vendu: true },
    ],
  });
  assert.deepEqual(validateItem(item), []);
  const replaced = addComparable(item, { url: 'https://www.ebay.fr/itm/2', prix: '9' }, '2026-12-20');
  assert.equal(replaced.estimation.comparables.length, 2);
  assert.equal(replaced.estimation.min, 9);
  const one = removeComparable(item, 'https://www.ebay.fr/itm/2', '2026-12-20');
  assert.equal(one.estimation.min, 18);
  assert.equal(removeComparable(one, 'https://www.leboncoin.fr/ad/livres/1', 'd').estimation, undefined);
});

test('annonces : adresse et prix obligatoires ; estimation sans annonce refusée par le schéma', () => {
  assert.throws(() => addComparable(book, { url: 'leboncoin', prix: '3' }, 'd'), /adresse/);
  assert.throws(() => addComparable(book, { url: 'https://a.fr/x', prix: 'gratuit' }, 'd'), /prix/);
  assert.equal(estimationFrom([], 'd'), null);
  assert.equal(siteOf('pas une adresse'), null);
  assert.match(validateItem({ ...book, estimation: { min: 3, comparables: [] } }).join(), /sourcée/);
});

test('univers : saisie manuelle, suggestions, série par série ou gamme', () => {
  const edited = applyEdit(book, { univers: '  Disque-monde ' }, 'd');
  assert.deepEqual(edited.univers, { valeur: 'Disque-monde', deduit: false });
  assert.equal(applyEdit(edited, { univers: '' }, 'd').univers, undefined);
  const items = [
    edited,
    { ...book, id: 'b', meta: { titre: 'Eric', serie: 'les annales du disque-monde' } },
    { ...book, id: 'c', meta: { titre: 'Autre' }, univers: { valeur: 'disque-monde' } },
    { ...book, id: 'd', meta: { titre: 'Kit', gamme: 'Mörk Borg' }, univers: { valeur: 'Mörk Borg' } },
  ];
  assert.equal(seriesKey(items[3]), 'mork borg');
  assert.deepEqual(seriesSiblings(items, edited).map(({ id }) => id), ['b']);
  assert.deepEqual(knownUniverses(items), ['Disque-monde', 'Mörk Borg']);
  assert.deepEqual(withUniverse(items[1], 'Disque-monde').univers, { valeur: 'Disque-monde', deduit: false });
  assert.equal(withUniverse(edited, 'Disque-monde'), edited);
  assert.equal(withUniverse(items[1], '').univers, undefined);
});
