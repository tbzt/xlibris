// S24 : raccourcis d'application, repères « personnel » / « commun ».
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { sharesLibrary } from '../js/family.js';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('Raccourcis d\'application : chaque adresse du manifeste est une route connue de app.js', async () => {
  const manifest = JSON.parse(await read('manifest.webmanifest'));
  const app = await read('js/app.js');
  const urls = manifest.shortcuts.map(({ url }) => url);
  assert.deepEqual(urls, ['./#/ajouter']);
  assert.ok(app.includes('\'#/verifier\''), 'une icône posée avant la S188 marche encore');
  for (const url of urls) assert.ok(app.includes(`'${url.slice(2)}'`), `${url} absent de app.js`);
  for (const shortcut of manifest.shortcuts) assert.ok(shortcut.name && shortcut.icons?.length);
});

test('Bibliothèque partagée : d\'autres membres que soi', () => {
  assert.equal(sharesLibrary({ membres: { moi: 'proprietaire' } }, 'moi'), false);
  assert.equal(sharesLibrary({ membres: { moi: 'proprietaire', alix: 'lecteur' } }, 'moi'), true);
  assert.equal(sharesLibrary(null, 'moi'), false);
  assert.equal(sharesLibrary({}, 'moi'), false);
});
