// La file du GRoG rouverte (S186) : une page lue avant les rôles de S184 revient une fois, les fiches sans couverture d'abord.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { readInto, toCopyAgain } from '../js/pages.js';
import { validateItem } from '../js/schema.js';
import { grogPageToFields } from '../js/sources/grog.js';

const PAGE = 'https://www.legrog.org/jeux/un-jeu/un-livre-fr';
const DAY = '2027-01-01';
const game = (id, roles = [], extra = {}) => ({
  id, type: 'jdr', possession: 'possede', supports: ['papier'], ids: { pageUrl: PAGE }, lecture: { statut: null },
  meta: { titre: 'Un livre', auteurs: ['Ana Vell'], contributions: [{ nom: 'Ana Vell', role: 'auteur' }, ...roles.map((role) => ({ nom: 'Bo Lind', role }))] },
  sources: [{ nom: 'grog', date: '2026-12-23', champs: ['titre', 'auteurs', 'contributions'] }], recherches: { page: '2026-12-28' }, ...extra,
});
const ids = (items) => toCopyAgain(items).map(({ id }) => id);

test('Une page déjà lue revient si la maquette manque ; sans couverture d\'abord', () => {
  assert.deepEqual(ids([game('a', ['couverture']), game('b', ['illustrateur']), game('c', ['couverture', 'maquettiste'])]), ['b', 'a']);
});

test('Ne reviennent pas : la saisie à la main, une page lue depuis S184, une page d\'un autre site', () => {
  const grog = { nom: 'grog', date: '2026-12-23', champs: ['titre'] };
  assert.deepEqual(ids([
    game('a', [], { sources: [grog, { nom: 'manuel', date: DAY, champs: ['contributions'] }] }),
    game('b', [], { sources: [{ ...grog, date: '2027-01-02' }] }),
    game('c', [], { ids: { pageUrl: 'https://www.philibertnet.com/fr/x/1-y.html' } }),
  ]), []);
});

test('Une page relue ne revient plus, même sans maquette ; la lecture d\'une boutique ne compte pas', async () => {
  const html = await readFile(new URL('../docs/samples/grog-te-deum.html', import.meta.url), 'utf8');
  const fields = grogPageToFields(html, PAGE);
  const next = readInto(game('a'), { source: 'grog', fields }, DAY);
  assert.ok(next.meta.contributions.some(({ role }) => role === 'couverture') && !next.meta.contributions.some(({ role }) => role === 'maquettiste'));
  assert.deepEqual(validateItem(next), []);
  assert.deepEqual(ids([next]), []);
  const shop = readInto(game('b'), { source: 'philibert', fields: { ids: {}, meta: { titre: 'Un livre' } } }, DAY);
  assert.deepEqual(ids([shop]), ['b']);
});
