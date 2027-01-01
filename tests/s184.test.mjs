// Rôles lus au GRoG (S184) : couverture, graphisme, maquette ; l'éditeur reste une maison ; une fiche déjà lue gagne les rôles.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { pageFormPlan } from '../js/item-edit.js';
import { readInto } from '../js/pages.js';
import { othersText, parseOthers } from '../js/roles.js';
import { validateItem } from '../js/schema.js';
import { grogPageToFields } from '../js/sources/grog.js';

const html = (name) => readFile(new URL(`../docs/samples/grog-${name}.html`, import.meta.url), 'utf8');
const URL_OF = 'https://www.legrog.org/jeux/x';
const read = async (name) => grogPageToFields(await html(name), URL_OF);
const named = ({ meta }, role) => meta.contributions.filter((entry) => entry.role === role).map(({ nom }) => nom);

test('Couverture, graphisme et maquette sont lus à part des illustrations', async () => {
  const cahier = await read('premier-cahier-gris');
  assert.deepEqual(named(cahier, 'couverture'), ['Franck Achard', 'Julien Delval']);
  assert.deepEqual([named(cahier, 'graphiste'), named(cahier, 'maquettiste')], [['Franck Achard'], ['Franck Achard']]);
  assert.ok(named(cahier, 'illustrateur').includes('Maud Chalmel'));
  assert.deepEqual(named(await read('france-des-ombres'), 'maquettiste'), ['Romano Garnier']);
  const throne = await read('trone-de-fer');
  assert.deepEqual(named(throne, 'couverture'), ['Michael Komarck']);
});

test('La ligne « Éditeur » est une maison, jamais un responsable éditorial', async () => {
  for (const name of ['premier-cahier-gris', 'france-des-ombres', 'te-deum', 'trone-de-fer']) {
    const fields = await read(name);
    assert.deepEqual(named(fields, 'responsable'), [], name);
    assert.deepEqual(named(fields, 'auteur'), fields.meta.auteurs, name);
  }
});

test('Un autre libellé qui dit un rôle de la liste est lu ; « Conception graphique » n\'écrit pas ; un libellé inconnu est laissé', async () => {
  const page = await html('premier-cahier-gris');
  const as = (label) => grogPageToFields(page.replace('Graphisme :', `${label} :`), URL_OF);
  assert.deepEqual(named(as('Direction artistique'), 'directeurArtistique'), ['Franck Achard']);
  const drawn = as('Conception graphique');
  assert.deepEqual(named(drawn, 'graphiste'), ['Franck Achard']);
  assert.ok(!drawn.meta.auteurs.includes('Franck Achard'));
  assert.equal(as('Remerciements').meta.contributions.length, as('Graphisme').meta.contributions.length - 1);
});

test('Dans « Modifier », le texte proposé se relit ; une fiche déjà lue gagne les rôles sans rien perdre', async () => {
  const fields = await read('premier-cahier-gris');
  const [, value] = pageFormPlan(fields, () => '').fill.find(([name]) => name === 'autres');
  assert.ok(value.includes('Franck Achard (maquettiste)') && parseOthers(value).length);
  const contributions = fields.meta.contributions.filter(({ role }) => ['auteur', 'illustrateur', 'cartographe'].includes(role));
  const item = { id: 'x', type: 'jdr', possession: 'possede', supports: ['papier'], ids: { pageUrl: URL_OF }, meta: { titre: fields.meta.titre, auteurs: fields.meta.auteurs, contributions }, sources: [{ nom: 'grog', date: '2026-12-01', champs: ['titre', 'contributions'] }] };
  const next = readInto(item, { source: 'grog', fields }, '2027-01-01');
  assert.deepEqual(validateItem(next), []);
  assert.equal(next.meta.contributions.length, fields.meta.contributions.length);
  assert.match(othersText(next), /Julien Delval \(illustrateur de couverture\)/);
});
