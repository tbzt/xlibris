// S114 : l'Entretien par volume — trois piles, une carte, tout en une fois.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markSearched, withFinding } from '../js/completion.js';
import { diagnose } from '../js/diagnosis.js';
import { buildPiles, isSingleGenre, leaveCard, putOffRest, settleCard } from '../js/piles.js';
import { localProposals } from '../js/proposals.js';
import { findDuplicates } from '../js/duplicates.js';
import { postpone } from '../js/upkeep.js';

const D = '2026-12-25';
const ean = (text) => text + ((10 - ([...text].reduce((sum, digit, index) => sum + digit * (index % 2 ? 3 : 1), 0) % 10)) % 10);
const FULL = { auteurs: ['A. Auteur'], editeur: 'E', annee: 2000, couvertureUrl: 'https://e.org/c.jpg' };
const book = (id, meta = {}, extra = {}) => ({
  id, type: 'livre', possession: 'possede', supports: ['papier'], ids: {}, meta: { titre: `Titre ${id}`, ...meta }, sources: [], lecture: { statut: null }, ...extra,
});
const isbn = (n) => ({ ids: { isbn: ean(`97822530330${String(n).padStart(1, '0')}`) } });
const found = (id, n, champs) => withFinding(markSearched(book(id, {}, isbn(n)), 'tout', D), { fields: champs, sources: [{ nom: 'bnf', date: D, champs: Object.keys(champs) }] }, D);

const SHARPENED = { recherches: { precis: D } }; // S123 : genre déjà cherché dans les autres éditions
const library = () => [
  found('trouve', 1, { editeur: 'Gallimard', annee: 1990 }),
  book('cherche', {}, isbn(2)),
  book('vain', {}, { ...isbn(3), recherches: { tout: D } }),
  book('g1', { ...FULL, auteurs: ['Leblanc'], genre: 'Policier' }), book('g2', { ...FULL, auteurs: ['Leblanc'], genre: 'Policier' }), book('g3', { ...FULL, auteurs: ['Leblanc'] }, SHARPENED),
  book('faux', { ...FULL }, { ids: { isbn: '9782253033135' } }),
  book('d1', { ...FULL, titre: 'Double' }, SHARPENED), book('d2', { ...FULL, titre: 'Double' }, SHARPENED),
  book('conflit', { ...FULL }, { ...SHARPENED, sources: [{ nom: 'bnf', date: D, champs: ['annee'] }], preuves: { annee: [{ source: 'bnf', valeur: 2000 }, { source: 'openlibrary', valeur: 1969 }] } }),
  book('nu'),
];
const names = ({ valider, chercher, remplir }) => ({ valider: valider.map(({ item }) => item.id), chercher: chercher.map(({ id }) => id), remplir: remplir.map(({ item }) => item.id) });

test('Chaque volume dans une seule pile, et rien de perdu', () => {
  const items = library();
  const piles = buildPiles(items, null, D);
  assert.deepEqual(names(piles), { valider: ['trouve', 'g3', 'conflit', 'd1'], chercher: ['cherche'], remplir: ['faux', 'nu', 'vain'] });
  const all = Object.values(names(piles)).flat();
  assert.equal(new Set(all).size, all.length);
  const concerned = new Set([...diagnose(items).flatMap(({ volumes }) => volumes.map(({ item }) => item.id)), ...localProposals(items, null, D).map(({ item }) => item.id), ...findDuplicates(items).map(({ items: [first] }) => first.id)]);
  for (const id of concerned) assert.ok(all.includes(id), id);
  assert.deepEqual(names(buildPiles(items, null, D, new Set(['cherche']))).chercher, [], 'recherche en échec : pas redemandé tout de suite');
});

test('La carte réunit tout : réponse des sources et cases qui restent', () => {
  const card = buildPiles(library(), null, D).valider.find(({ item }) => item.id === 'trouve');
  assert.deepEqual(card.lignes.map(({ cle }) => cle), ['trouve:editeur', 'trouve:annee']);
  assert.deepEqual(card.champs, ['auteurs', 'genre', 'couvertureUrl']);
  const { item, upkeep } = settleCard(card, { coches: new Set(['trouve:editeur']), saisies: { auteurs: 'Zola' } }, null, D);
  assert.deepEqual([item.meta.editeur, item.meta.annee, item.meta.auteurs, item.trouve], ['Gallimard', undefined, ['Zola'], undefined]);
  assert.deepEqual(item.sources.map(({ nom, champs }) => [nom, champs]), [['bnf', ['editeur']], ['manuel', ['auteurs']]]);
  assert.equal(Object.keys(upkeep.laisses).length, 1, 'la valeur décochée est refusée');
  assert.deepEqual(settleCard(card, { coches: new Set(['trouve:editeur']), partiel: true }, null, D).upkeep, null, 'en liste, rien n\'est refusé');
});

test('Ce qui reste vide ne revient pas aussitôt ; un code corrigé se cherche', () => {
  const items = library();
  const vain = buildPiles(items, null, D).remplir.find(({ item }) => item.id === 'vain');
  const { item } = settleCard(vain, { coches: new Set(), saisies: { editeur: 'X' } }, null, D);
  const after = items.map((other) => (other.id === 'vain' ? item : other));
  const { upkeep, reste } = putOffRest(after, 'vain', null, D);
  assert.equal(reste, true);
  assert.equal(names(buildPiles(after, upkeep, D)).remplir.includes('vain'), false);

  const wrong = buildPiles(items, null, D).remplir.find(({ item: { id } }) => id === 'faux');
  assert.deepEqual(wrong.champs, ['isbn']);
  assert.throws(() => settleCard(wrong, { coches: new Set(), saisies: { isbn: '978-2-253-03313-6' } }, null, D), /pas valide/);
  const fixed = settleCard(wrong, { coches: new Set(), saisies: { isbn: ean('978225303313') } }, null, D).item;
  const next = items.map((other) => (other.id === 'faux' ? fixed : other));
  assert.equal(putOffRest(next, 'faux', null, D).reste, false);
  assert.ok(names(buildPiles(next, null, D)).chercher.includes('faux'));
});

test('« Laisser tel quel » : plus rien de la carte ne revient ; un doublon garde ses deux exemplaires', () => {
  const items = library();
  let upkeep = null;
  let current = items;
  for (const card of [...buildPiles(items, null, D).valider, ...buildPiles(items, null, D).remplir]) {
    const left = leaveCard(card, upkeep, D);
    upkeep = left.upkeep;
    current = current.map((item) => left.changed.find(({ id }) => id === item.id) ?? item);
  }
  assert.deepEqual(names(buildPiles(current, upkeep, D)), { valider: [], chercher: ['cherche'], remplir: [] });
  assert.equal(current.length, items.length);
});

test('« Plus tard » retire le volume des trois piles ; un genre seul se glisse', () => {
  const items = library();
  const all = Object.values(names(buildPiles(items, postpone(null, ['cherche', 'vain', 'g3', 'd2'], D), D))).flat();
  for (const id of ['cherche', 'vain', 'g3', 'd1']) assert.equal(all.includes(id), false, id);
  const { valider } = buildPiles(items, null, D);
  assert.deepEqual(valider.filter(isSingleGenre).map(({ item }) => item.id), ['g3']);
});
