// S52 : file unique du Scanner — tri, catégories, objets sans code. (Catégories lues dans les notices : navigateur.html.)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { entryToItem, newEntry, newObject, resolveEntry, toResolve } from '../js/burst.js';
import { detectedKind } from '../js/merge.js';
import { distinctions, triage } from '../js/triage.js';

const pick = (source, meta, extra = {}) => ({ source, confidence: 1, fields: { meta, ids: {}, ...extra } });
const found = (groups, patch = {}) => ({ ...resolveEntry(newEntry('9782253004226', 'L', 'd'), groups, { type: 'livre', date: 'd' }), ...patch });
const label = (source) => ({ bnf: 'BnF', sudoc: 'Sudoc', openlibrary: 'Open Library', inventaire: 'Inventaire' })[source] ?? source;

test('Sûr : catalogue de référence, ou deux sources d\'accord ; la raison est dite', () => {
  const alone = triage(found({ bnf: [pick('bnf', { titre: 'Germinal' })] }), { label });
  assert.deepEqual([alone.etat, alone.raisons, alone.confirme], ['sur', [], 'D\'après BnF']);
  const both = triage(found({ openlibrary: [pick('openlibrary', { titre: 'Germinal' })], inventaire: [pick('inventaire', { titre: 'Germinal' })] }), { label });
  assert.deepEqual([both.etat, both.confirme], ['sur', 'Confirmé par Open Library et Inventaire']);
});

test('À confirmer : source seule, autre ouvrage, déjà possédé, catégorie inconnue', () => {
  assert.match(triage(found({ inventaire: [pick('inventaire', { titre: 'Germinal' })] }), { label }).raisons[0], /Une seule source, à vérifier : Inventaire/);
  const other = triage(found({ bnf: [pick('bnf', { titre: 'Germinal' })], openlibrary: [pick('openlibrary', { titre: 'Superman' })] }), { label });
  assert.deepEqual([other.etat, other.raisons], ['confirmer', ['Open Library donne un autre ouvrage : « Superman ».']]);
  const owned = triage(found({ bnf: [pick('bnf', { titre: 'Germinal' })] }), { label, owned: 'Vous possédez déjà ce titre.' });
  assert.deepEqual([owned.etat, owned.raisons], ['confirmer', ['Vous possédez déjà ce titre.']]);
  const box = resolveEntry(newEntry('3770001234564', 'L', 'd'), { bnf: [pick('bnf', { titre: 'Boîte' })] }, { type: 'livre', date: 'd' });
  assert.match(triage(box, { label }).raisons[0], /Catégorie à choisir/);
  assert.equal(triage({ ...box, choix: 'jdr:boite' }, { label }).etat, 'sur');
});

test('Éditions : seules les différences sont dites ; des notices indiscernables ne font pas un choix', () => {
  const zola = { titre: 'Germinal', editeur: 'Le Livre de poche', auteurs: ['Émile Zola'] };
  const three = [1979, 2000, 1983].map((annee) => pick('bnf', { ...zola, annee }));
  assert.deepEqual(distinctions(three), ['1979', '2000', '1983']);
  assert.match(triage(found({ bnf: three }), { label }).raisons[0], /^3 éditions possibles : 1979 ; 2000 ; 1983$/);
  assert.equal(triage(found({ bnf: [three[0], three[0]] }), { label }).etat, 'sur');
  assert.deepEqual(distinctions([pick('bnf', zola), pick('bnf', { ...zola, annee: 1990 })]), ['année inconnue', '1990']);
});

test('Deux ouvrages sous un même code : à trancher, sauf si les autres sources tranchent', () => {
  const two = [pick('bnf', { titre: 'Lewis & Clark' }), pick('bnf', { titre: 'L\'appel du Pacifique' })];
  assert.equal(triage(found({ bnf: two }), { label }).etat, 'confirmer');
  const settled = triage(found({ bnf: two, sudoc: [pick('sudoc', { titre: 'L\'appel du Pacifique' })] }), { label });
  assert.deepEqual([settled.etat, settled.confirme], ['sur', 'Confirmé par BnF et Sudoc']);
});

test('À identifier et en attente', () => {
  const entry = newEntry('9782253004226', 'L', 'd');
  assert.equal(triage(entry).etat, 'attente');
  assert.equal(triage({ ...entry, statut: 'erreur' }).etat, 'attente');
  assert.equal(triage({ ...entry, statut: 'inconnu' }).etat, 'identifier');
  assert.match(triage({ ...entry, statut: 'inconnu', refusee: true }).raisons[0], /Notice écartée/);
  // Entrée d'avant S52 : fiche sans les notices.
  const old = { ...entry, statut: 'trouve', fiche: { meta: { titre: 'X' }, ids: {}, sources: [{ nom: 'bnf', champs: ['titre'] }] } };
  assert.deepEqual([triage(old, { label }).etat, triage(old, { label }).confirme], ['sur', 'D\'après BnF']);
});

test('Objet sans code : photo ou titre gardés, jamais cherché comme un code', () => {
  const object = newObject({ photo: 'data:image/jpeg;base64,AA', titre: ' Casus Belli ' }, 'L', 'd', 'u1');
  assert.deepEqual([object.code, object.kind, object.titre, object.statut], ['objet-u1', 'sans-code', 'Casus Belli', 'inconnu']);
  assert.deepEqual(toResolve([object]), []);
  assert.equal(triage(object).etat, 'identifier');
  assert.equal('photo' in newObject({ titre: 'A' }, 'L', 'd', 'u2'), false);
});

test('Catégorie : le choix fait dans la file, puis la source, puis celle du moment du scan', () => {
  const groups = { bnf: [pick('bnf', { titre: 'One piece' }, { type: 'manga' })] };
  const typeOf = (entry) => entryToItem(entry, { bookType: 'livre', possession: 'possede' }).type;
  assert.equal(typeOf(found(groups)), 'manga');
  assert.equal(typeOf(found(groups, { choix: 'bd' })), 'bd');
  assert.equal(typeOf(found({ bnf: [pick('bnf', { titre: 'X' })] }, { defaut: 'jdr' })), 'jdr');
});

test('Catégorie la plus précise, quel que soit l\'ordre des sources', () => {
  const kinds = (...types) => detectedKind(Object.fromEntries(types.map((type, index) => [`s${index}`, { fields: { type } }])));
  assert.equal(kinds('livre', 'manga'), 'manga');
  assert.equal(kinds('bd', 'manga'), kinds('manga', 'bd'));
  assert.equal(kinds('livre', 'jdr'), 'jdr');
  assert.equal(kinds('cd', 'single:cd'), 'single:cd');
  assert.equal(kinds('livre'), 'livre');
  assert.equal(kinds(), null);
});
