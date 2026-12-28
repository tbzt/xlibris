// S151 : page d'une gamme, Étiquettes et Accès sur téléphone.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Étiquettes : la feuille montrée a le même nombre d\'étiquettes que celle qu\'on imprime, et ne s\'imprime pas', () => {
  const code = read('js/ui/labels.js');
  assert.match(code, /sheet\.replaceChildren\(\.\.\.labels\(\)\)/);
  assert.match(code, /page\.replaceChildren\(\.\.\.labels\(\)\)/);
  assert.match(code, /bookplate-page no-print' \}, sample, page/);
  assert.match(read('css/base.css'), /\.labels-sheet, \.labels-page \{ display: none; \}/); // hors téléphone, l'écran d'avant
});

test('Étiquettes : la feuille montrée est à l\'échelle (45 et 60 mm sur 210)', () => {
  const css = read('css/pages-phone.css');
  assert.match(css, /aspect-ratio: 210 \/ 297/);
  const inside = 1 - 2 * 0.0476; // marges de 10 mm sur 210
  for (const [share, width] of [[/labels-page \{[^}]*?var\(--columns\), ([\d.]+)%/, 45], [/labels-page\.is-grande \{[^}]*?var\(--columns\), ([\d.]+)%/, 60]]) {
    assert.ok(Math.abs(Number(css.match(share)[1]) / 100 * inside * 210 - width) < 0.2, String(width));
  }
});

test('Gamme : les tablettes d\'années au Rayonnage sur téléphone, et l\'écoute cesse en partant', () => {
  const code = read('js/ui/range.js');
  assert.match(code, /style === 'rayonnage' && phoneScreen\.matches/);
  assert.match(code, /phoneScreen\.addEventListener\('change', refresh\)/);
  assert.match(code, /phoneScreen\.removeEventListener\('change', refresh\)/);
  assert.match(code, /let view = getSettings\(\)\.style === 'cabinet' \? 'chronologie' : 'manques'/); // la vue d'ouverture ne change pas
});

test('Accès : le nom, l\'adresse et la date restent dits dans cet ordre', () => {
  assert.match(read('js/ui/access.js'), /el\('strong', \{\}, nom\).*access-comma.*access-email.*demandée/);
});
