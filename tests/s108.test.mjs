// S108 : les expéditions — tirées des fiches, accomplies d'après les fiches, « Une autre » sans reprendre l'écartée.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alternatives, candidates, cleanEntry, describe, replace, settle, stateOf } from '../js/expeditions.js';

const vol = (id, meta = {}, more = {}) => ({ id, type: 'livre', possession: 'possede', supports: ['papier'], sources: [], lecture: { statut: null }, meta: { titre: id, ...meta }, ...more });
const lu = { lecture: { statut: 'lu', debut: null, fin: '2026-03-01', passees: [] } };
const pile = { lecture: { statut: 'pile' } };
const first = () => 0;

test('Ouvrir un genre : un genre sûr où rien n\'est lu ; le plus court d\'abord ; un genre déduit n\'ouvre rien', () => {
  const items = [
    vol('p1', { genre: 'Poésie', pages: 96 }), vol('p2', { genre: 'poésie', pages: 240 }),
    vol('r1', { genre: 'Roman' }, lu), vol('r2', { genre: 'Roman' }),
    vol('s1', { genre: 'SF' }, { sources: [{ nom: 'Déduit', champs: ['genre'], deduit: true }] }),
  ];
  const { genre } = candidates(items, { random: first });
  assert.deepEqual(genre.map(({ cle, item }) => [cle, item]), [['poesie', 'p1']]);
  const text = describe(genre[0], items).phrase;
  assert.match(text, /2 volumes en Poésie vous attendent, aucun n'est lu\. Le plus court : « p1 », 96 pages\./);
  assert.equal(stateOf(genre[0], items), 'ouverte');
  const after = items.map((item) => (item.id === 'p2' ? { ...item, ...lu } : item));
  assert.equal(stateOf(genre[0], after), 'accomplie', 'n\'importe quel volume du genre lu');
  assert.match(describe(genre[0], after, { state: 'accomplie' }).phrase, /C'est fait/);
});

test('Le tome qui manque : le plus petit numéro absent ; accompli quand il est sur l\'étagère ; chez soi seulement', () => {
  const tome = (n, more = {}) => vol(`t${n}`, { serie: 'La garde', tome: String(n) }, { type: 'bd', ...more });
  const items = [tome(1), tome(2), tome(4), tome(5, { possession: 'attendu' })];
  const { tome: found } = candidates(items);
  assert.equal(found.length, 1);
  assert.equal(found[0].n, 3);
  assert.match(describe(found[0], items).phrase, /La garde : il manque le tome 3\./);
  assert.equal(stateOf(found[0], [...items, tome(3)]), 'accomplie');
  assert.equal(candidates(items, { kinds: ['personnel'] }).tome.length, 0, 'bibliothèque d\'un autre : pas de collection');
  assert.equal(stateOf(found[0], items, { kinds: ['personnel'] }), null);
});

test('Réveiller un livre : la plus ancienne vraie date d\'achat d\'abord ; sans date, pas de durée', () => {
  const items = [
    vol('b', {}, { ...pile, manuel: { dateAchat: '2023-05-02' } }),
    vol('a', {}, { ...pile, manuel: { dateAchat: '2021-03-10' } }),
    vol('c', {}, pile),
    vol('d', {}, { ...pile, prets: [{ a: 'Lucie', depuis: '2026-01-01', rendu: false }] }),
  ];
  const { reveil } = candidates(items);
  assert.deepEqual(reveil.map(({ cle }) => cle), ['a', 'b', 'c'], 'un volume prêté n\'est pas proposé');
  assert.match(describe(reveil[0], items).phrase, /« a » attend depuis mars 2021, date d'achat ; aucune lecture notée\./);
  assert.match(describe(reveil[2], items).phrase, /« c » est dans votre pile ; aucune lecture notée\./);
  assert.equal(stateOf(reveil[0], items.map((item) => (item.id === 'a' ? { ...item, lecture: { statut: 'en_cours' } } : item))), 'accomplie');
  assert.equal(stateOf(reveil[0], items.filter(({ id }) => id !== 'a')), null, 'volume retiré : l\'expédition s\'efface');
});

test('Finir une série : entamée, des tomes chez soi non lus ; accomplie quand tous sont lus', () => {
  const tome = (n, more = {}) => vol(`g${n}`, { serie: 'Les Sept', tome: String(n) }, more);
  const items = [tome(1, lu), tome(2), tome(3)];
  const { serie } = candidates(items);
  assert.equal(serie.length, 1);
  assert.match(describe(serie[0], items).phrase, /Les Sept : 1 tome lu sur 3 chez vous\. Le suivant : tome 2\./);
  assert.equal(stateOf(serie[0], items.map((item) => ({ ...item, ...lu }))), 'accomplie');
  assert.equal(candidates([tome(1), tome(2)]).serie.length, 0, 'rien de lu : pas entamée');
});

test('Trois au plus, de sortes différentes ; une liste valable ne change pas ; « Une autre » écarte', () => {
  const items = [
    vol('p1', { genre: 'Poésie', pages: 80 }), vol('h1', { genre: 'Histoire', pages: 300 }),
    vol('x', {}, pile), vol('y', {}, pile),
    vol('t1', { serie: 'S', tome: '1' }, lu), vol('t2', { serie: 'S', tome: '2' }), vol('t4', { serie: 'S', tome: '4' }),
  ];
  const { entry, changed } = settle(null, items, { random: first, today: '2026-12-24' });
  assert.equal(changed, true);
  assert.equal(entry.liste.length, 3);
  assert.equal(new Set(entry.liste.map(({ kind }) => kind)).size, 3);
  assert.ok(entry.liste.every(({ depuis }) => depuis === '2026-12-24'));
  assert.equal(settle(entry, items, { random: first }).changed, false, 'rien ne bouge tant que tout a un sens');
  const gone = entry.liste[1];
  const next = replace(entry, 1, items, { random: first });
  assert.equal(next.liste.length, 3);
  assert.ok(!next.liste.some(({ kind, cle }) => kind === gone.kind && cle === gone.cle));
  assert.equal(next.ecartees[0], `${gone.kind}:${gone.cle}`);
  assert.equal(settle(next, items, { random: first }).changed, false);
});

test('Liste lue : formes inconnues écartées', () => {
  const clean = cleanEntry({ liste: [{ kind: 'genre', cle: 'poesie', item: 'p1', depuis: '2026-12-24' }, { kind: 'tome', cle: 's' }, { kind: 'autre', cle: 'x' }, { kind: 'reveil', cle: 'a', depuis: 'hier' }], ecartees: ['genre:x', 3] });
  assert.deepEqual(clean, { liste: [{ kind: 'genre', cle: 'poesie', item: 'p1', depuis: '2026-12-24' }, { kind: 'reveil', cle: 'a', depuis: '' }], ecartees: ['genre:x'] });
});

test('« Une autre » : les écartées reviennent quand il n\'y a plus rien d\'autre, jamais celle qu\'on vient d\'écarter', () => {
  const items = [vol('x', {}, pile), vol('y', {}, pile), vol('z', {}, pile), vol('w', {}, pile)];
  const { entry } = settle(null, items, { random: first });
  assert.equal(alternatives(entry, items), 1);
  const once = replace(entry, 0, items, { random: first });
  assert.equal(once.liste[0].cle, 'z', 'la pile par titre : w, x, y tirés d\'abord');
  const twice = replace(once, 0, items, { random: first });
  assert.equal(twice.liste[0].cle, 'w', 'l\'écartée d\'avant revient, pas « z »');
  const three = items.slice(0, 3);
  const full = settle(null, three, { random: first }).entry;
  assert.equal(alternatives(full, three), 0);
  assert.deepEqual(replace(full, 1, three, { random: first }).liste, full.liste, 'rien d\'autre : la carte reste');
});
