// S115 : « Chez vous », où mène l'ex-libris de la barre. Aucun écran ne devient inaccessible.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const app = read('js/app.js');
const page = read('js/ui/bookplate.js');
const settings = read('js/ui/settings.js');
const html = read('index.html');

test('chaque écran a un chemin : la barre, « Chez vous », ou une raison dite ici', () => {
  const routes = [...app.slice(app.indexOf('const routes'), app.indexOf('};', app.indexOf('const routes'))).matchAll(/^ {2}'(#\/[a-z-]*)'/gm)].map(([, route]) => route);
  assert.ok(routes.length > 12);
  const elsewhere = { '#/ex-libris': 'Collection d\'une autre bibliothèque', '#/sources': 'Réglages, Avancé' };
  assert.match(settings, /href="#\/sources"/);
  assert.match(read('js/ui/collection.js'), /'#\/ex-libris'/);
  for (const route of routes) {
    assert.ok(html.includes(`href="${route}"`) || page.includes(`'${route}'`) || page.includes(`${route}?ouvrir=`) || elsewhere[route], route);
  }
});

test('la barre mène à « Chez vous », plus aux Réglages', () => {
  const nav = html.slice(html.indexOf('<nav'), html.indexOf('</nav>'));
  assert.match(nav, /href="#\/chez-vous"/);
  assert.ok(!nav.includes('#/reglages'));
});

test('chaque lien « ouvrir=… » nomme un réglage qui existe, une seule fois', () => {
  const openable = [...settings.match(/const OPENABLE = \[([^\]]*)\]/)[1].matchAll(/'([a-z]+)'/g)].map(([, id]) => id);
  for (const id of openable) assert.equal(settings.split(`id="${id}"`).length, 2, id);
  const lines = [...page.slice(page.indexOf('const SETTINGS'), page.indexOf('];', page.indexOf('const SETTINGS'))).matchAll(/^ {2}\['([a-z]+)'/gm)].map(([, id]) => id);
  assert.equal(lines.length, 5);
  const linked = ['js/ui/collection.js', 'js/ui/bookplate.js', 'js/ui/inventory.js', 'js/ui/range.js', 'js/ui/record.js'].flatMap((path) => [...read(path).matchAll(/ouvrir=([a-z]+)/g)].map(([, id]) => id));
  for (const id of [...lines, ...linked]) assert.ok(openable.includes(id), id);
});
