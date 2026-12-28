// S148 : Ajouter, Colophon, Séries et Florilèges sur grand écran.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const css = read('css/tools-wide.css');
const cabinet = read('css/cabinet.css');
const scan = read('js/ui/scan.js');
const stats = read('js/ui/stats.js');
const anthologies = read('js/ui/anthologies.js');

test('la feuille est chargée après celles qu\'elle complète, et gardée hors ligne', () => {
  const page = read('index.html');
  assert.ok(page.indexOf('css/tools-wide.css') > page.indexOf('css/life.css'));
  assert.match(read('sw.js'), /'css\/tools-wide\.css'/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b(?!\w*")/i); // couleurs : variables de thème seulement
});

test('hors du grand écran, un florilège ne montre que sa couverture', () => {
  const [before] = css.split('@media (min-width: 64rem)');
  assert.match(before, /\.anthology-faces > :nth-child\(n \+ 2\) \{ display: none; \}/);
  assert.match(anthologies, /wideScreen\.matches \? FACES : 1/);
});

test('le viseur ouvre « Ajouter » dans les trois styles dès qu\'une caméra existe', () => {
  assert.match(scan, /const viewfinder = hasCamera\(\) \?/);
  for (const style of ['rayonnage', 'classique']) assert.match(css.split(`:root[data-style="${style}"] {`)[1], /> \.viewfinder \{/);
});

test('le meuble de douze cases et la table des lectures n\'existent qu\'en grand, chacun dans son style', () => {
  assert.match(stats, /const spread = wideScreen\.matches && read\.length > 0/);
  assert.match(stats, /asCase = spread && style === 'rayonnage'/);
  assert.match(stats, /asContents = spread && style === 'classique'/);
  assert.match(stats, /read\.length && !asContents \? el\('details'/); // la liste repliée reste partout où la table n'est pas
});

test('changer de largeur recompose, quitter l\'écran cesse d\'écouter', () => {
  for (const code of [stats, anthologies]) {
    assert.match(code, /wideScreen\.addEventListener\('change'/);
    assert.match(code, /wideScreen\.removeEventListener\('change'/);
  }
});

test('Cabinet : Séries et Florilèges ont la marge que leurs bandes annulent', () => {
  const rule = cabinet.split('\n').find((line) => line.includes('--gut: max(1.25rem, calc(50vw - 36rem))'));
  assert.match(rule, /data-screen="serie"/);
  assert.match(rule, /data-screen="florileges"/);
});

test('carte culturelle : le dessin et les noms ont la même hauteur', () => {
  const map = read('js/ui/culture-map.js');
  assert.ok(map.indexOf("canvas.style.minHeight = '0'") > 0 && map.indexOf("canvas.style.minHeight = '0'") < map.indexOf("lines.setAttribute('viewBox'"));
});
