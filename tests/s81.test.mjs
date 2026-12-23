// S81 : l'ex-libris signe une vitrine, sur accord.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { newAnthology } from '../js/anthology.js';
import { buildAnthologyShowcase, buildShowcase, fingerprint, readShowcase } from '../js/showcase.js';
import { rulesDatabase } from './outils/regles.mjs';

const wish = { id: 'a', type: 'jdr', possession: 'wishlist', supports: ['papier'], meta: { titre: 'Lanternes' } };
const mark = { nom: 'Thomas B.', motif: 'dragon', couleur: 2, cadre: 'arche', ornement: 'losange', lettrage: 'elzevir', papier: 'ivoire', devise: 'Lire, encore', email: 'secret@exemple.test' };
const day = '2026-12-23';

test('Non signée par défaut ; signée, sans rien d\'autre du profil', () => {
  const plain = buildShowcase([wish], { titre: 'Envies' }, day);
  assert.equal(JSON.stringify(plain).includes('signature'), false);
  assert.equal(readShowcase(plain).signature, null);
  const signed = buildShowcase([wish], { titre: 'Envies', signature: mark }, day);
  assert.equal(JSON.stringify(signed).includes('secret'), false);
  const { email, ...shown } = mark;
  assert.deepEqual(readShowcase(signed).signature, shown);
  assert.equal(readShowcase(signed).volumes.length, 1, 'la signature n\'est pas un volume');
  assert.notEqual(fingerprint(plain), fingerprint(signed), 'signer, c\'est changer la vitrine');
});

test('Florilège : présentation et signature ensemble', () => {
  const anthology = { ...newAnthology('L', 'Pour débuter', ['a'], day), presentation: 'Trois jeux.' };
  const page = readShowcase(buildAnthologyShowcase(anthology, [wish], day, mark));
  assert.deepEqual([page.presentation, page.signature.nom, page.volumes.length], ['Trois jeux.', 'Thomas B.', 1]);
});

test('Signature reçue : valeurs inconnues écartées', () => {
  const page = readShowcase({ format: 1, titre: 'x', volumes: [{ signature: { nom: 'A', motif: '<script>', couleur: 'red' } }, { titre: 'y' }] });
  assert.equal(page.signature.motif, 'livre');
  assert.ok(Number.isInteger(page.signature.couleur));
});

test('Les règles publiées l\'admettent déjà', async () => {
  const db = rulesDatabase(await readFile(new URL('../firestore.rules', import.meta.url), 'utf8'), { 'config/acces': { emails: ['o@exemple.test'] } });
  const id = '0123456789abcdef0123456789abcdef';
  assert.ok(db.write({ uid: 'o', email: 'o@exemple.test' }, { key: `vitrines/${id}/prive/proprietaire`, data: { uid: 'o' } }, { key: `vitrines/${id}`, data: buildShowcase([wish], { titre: 'Envies', signature: mark }, day) }));
});

test('La page publique ne charge ni le store ni la connexion', async () => {
  const seen = new Set();
  const walk = async (path) => {
    if (seen.has(path)) return;
    seen.add(path);
    const source = await readFile(new URL(path, new URL('../js/', import.meta.url)), 'utf8');
    for (const [, target] of source.matchAll(/from '(\.[^']+)'/g)) await walk(new URL(target, `file:///${path}`).pathname.slice(1));
  };
  await walk('vitrine.js');
  assert.ok(seen.has('ui/plate.js'));
  assert.equal([...seen].some((path) => /store|sign-in/.test(path)), false, [...seen].join(' '));
});
