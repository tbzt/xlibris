// S163 : l'application s'appelle Tlön ; ce qui est technique garde son nom, sans quoi données, favoris et installations se perdraient.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const manifest = JSON.parse(read('manifest.webmanifest'));

test('Le nom affiché est Tlön', () => {
  assert.equal(manifest.short_name, 'Tlön');
  assert.match(manifest.name, /^Tlön/);
  assert.match(read('index.html'), /<title>Tlön<\/title>/);
  assert.match(read('js/app.js'), /— Tlön`/);
  for (const file of ['js/pageclip.js', 'js/backup.js', 'js/ui/settings.js', 'js/ui/record.js']) assert.match(read(file), /Tlön/, file);
});

test('L\'installation, les données et les favoris gardent leurs noms', () => {
  assert.deepEqual([manifest.id, manifest.start_url, manifest.scope], ['./', './', './']);
  assert.match(read('js/firebase-config.js'), /xlibris-d609f/);
  assert.match(read('js/pageclip.js'), /CLIP_PREFIX = 'XLIBRIS-PAGE '/);
  assert.match(read('js/pageclip.js'), /xlibris:'page'/);
  assert.match(read('js/ui/page-session.js'), /data\?\.xlibris !== 'page'/);
  assert.match(read('sw.js'), /`bibliotheque-\$\{VERSION\}`/);
});

test('L\'écran d\'ouverture a la couleur du manifeste ; chaque icône a la taille annoncée', () => {
  assert.equal(read('css/themes.css').match(/--splash: (#\w+)/)[1], manifest.background_color);
  assert.ok(read('index.html').includes(`name="theme-color" content="${manifest.theme_color}"`));
  for (const { src, sizes } of manifest.icons) {
    const png = readFileSync(new URL(`../${src}`, import.meta.url));
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes, src);
  }
});
