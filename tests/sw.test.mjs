// Service worker : la liste des fichiers gardés hors ligne doit suivre le dépôt.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { APP_VERSION } from '../js/version.js';

const root = new URL('../', import.meta.url);
const sw = await readFile(new URL('sw.js', root), 'utf8');
const listed = new Set([...sw.match(/const APP_FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(([, file]) => file));

async function files(dir) {
  const entries = await readdir(new URL(`${dir}/`, root), { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => (entry.isDirectory() ? files(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`])));
  return nested.flat();
}

test('Service worker : tous les fichiers de l\'application sont gardés hors ligne', async () => {
  const expected = [...await files('js'), ...await files('css'), ...await files('icons'), ...(await files('fonts')).filter((file) => file.endsWith('.woff2'))];
  const missing = expected.filter((file) => !listed.has(file));
  assert.deepEqual(missing, [], `à ajouter dans APP_FILES (sw.js) : ${missing.join(', ')}`);
  for (const file of ['./', 'index.html', 'manifest.webmanifest']) assert.ok(listed.has(file), file);
  const ghosts = [...listed].filter((file) => file !== './' && !expected.includes(file) && !['index.html', 'manifest.webmanifest'].includes(file));
  assert.deepEqual(ghosts, [], `fichiers absents du dépôt : ${ghosts.join(', ')}`);
});

test('Service worker : version du cache = version de l\'application', () => {
  assert.equal(sw.match(/const VERSION = '([^']+)'/)[1], APP_VERSION);
});

test('Manifeste : icônes présentes', async () => {
  const manifest = JSON.parse(await readFile(new URL('manifest.webmanifest', root), 'utf8'));
  const icons = await files('icons');
  for (const { src } of manifest.icons) assert.ok(icons.includes(src), src);
  assert.ok(manifest.icons.some(({ purpose }) => purpose === 'maskable'));
});
