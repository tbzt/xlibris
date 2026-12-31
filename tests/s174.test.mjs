// S174 : la couverture qui arrive après l'ajout, et celle qu'une source muette avait fait manquer.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { completeLate, coverAnswer, findingOf, toCover } from '../js/completion.js';

const D = '2026-12-31';
const IMAGE = 'https://exemple.org/image.jpg';
const base = (more = {}) => ({ id: 'a', type: 'livre', possession: 'possede', ids: { isbn: '9782070360024' }, meta: { titre: 'La Tour noire', auteurs: ['Ada Lune'] }, sources: [{ nom: 'bnf', date: D, champs: ['titre', 'auteurs'] }], ...more });
const from = (source, meta) => ({ [source]: [{ source, confidence: 0.5, fields: { meta, ids: {} } }] });

test('Ajouté trop vite : les champs vides se remplissent, les autres restent', () => {
  const item = base({ meta: { titre: 'La Tour noire', auteurs: ['Ada Lune'], editeur: 'Le mien' } });
  const next = completeLate(item, from('inventaire', { titre: 'La Tour noire', auteurs: ['Ada Lune'], editeur: 'Brume', couvertureUrl: IMAGE }), D);
  assert.deepEqual([next.meta.couvertureUrl, next.meta.editeur, next.trouve], [IMAGE, 'Le mien', undefined]);
  assert.deepEqual(next.sources.at(-1), { nom: 'inventaire', date: D, champs: ['couvertureUrl'] });
  assert.equal(completeLate(item, from('inventaire', { titre: 'Cuisine facile', couvertureUrl: IMAGE }), D), item, 'un autre ouvrage');
  const photo = base({ manuel: { photoCouverture: D } });
  assert.equal(completeLate(photo, from('inventaire', { titre: 'La Tour noire', couvertureUrl: IMAGE }), D).meta.couvertureUrl, undefined, 'votre photo reste');
});

test('Sans couverture après une panne : redemandée sans attendre sept jours', () => {
  const ask = (item) => toCover([item], D).length;
  assert.equal(ask(base({ recherches: { panne: D, reprise: D } })), 1);
  assert.equal(ask(base({ recherches: { tout: '2026-12-01' } })), 0, 'toutes les sources ont répondu');
  assert.equal(ask(base({ recherches: { panne: D, couverture: '2026-12-20' } })), 0);
  assert.equal(ask(base({ recherches: { panne: '2026-11-01', couverture: '2026-11-01' } })), 1, 'un mois plus tard');
  assert.equal(ask(base({ meta: { titre: 'La Tour noire', couvertureUrl: IMAGE } })), 0);
  assert.equal(ask(base({ ids: {} })), 0);
});

test('La couverture trouvée attend votre accord ; une source muette ne clôt rien', () => {
  const found = coverAnswer(base(), { groups: from('inventaire', { titre: 'Cycle Tome 1', auteurs: ['Ada Lune'], couvertureUrl: IMAGE }), pannes: [] }, D);
  assert.deepEqual(findingOf(found), { fields: { couvertureUrl: IMAGE }, sources: [{ nom: 'inventaire', date: D, champs: ['couvertureUrl'] }] });
  assert.equal(found.meta.couvertureUrl, undefined);
  assert.equal(found.recherches.couverture, D);
  assert.equal(coverAnswer(base(), { groups: from('inventaire', { titre: 'Cuisine facile', auteurs: ['Un Autre'], couvertureUrl: IMAGE }), pannes: [] }, D).trouve, undefined);
  const silent = coverAnswer(base(), { groups: {}, pannes: ['inventaire'] }, D);
  assert.equal(toCover([silent], D).length, 1);
  const joined = coverAnswer(base({ trouve: { date: D, champs: { annee: 2001 }, sources: [{ nom: 'inventaire', date: D, champs: ['annee'] }] } }), { groups: from('inventaire', { titre: 'La Tour noire', couvertureUrl: IMAGE }), pannes: [] }, D);
  assert.deepEqual([joined.trouve.champs, joined.trouve.sources], [{ annee: 2001, couvertureUrl: IMAGE }, [{ nom: 'inventaire', date: D, champs: ['annee', 'couvertureUrl'] }]]);
});
