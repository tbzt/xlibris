// S140 : la Collation sans onglet, et la fiche en page sur téléphone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COLLATION_LATER, COLLATION_MIN, collationInvite } from '../js/piles.js';
import { addDays } from '../js/borrow.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const cards = (plain, versions = 0) => ({ valider: [...Array.from({ length: plain }, () => ({})), ...Array.from({ length: versions }, () => ({ versions: [1, 2] }))] });
const TODAY = '2026-12-28';

test('l\'invitation attend quelques réponses prêtes', () => {
  assert.equal(collationInvite(cards(0), undefined, TODAY), null);
  assert.equal(collationInvite(cards(COLLATION_MIN - 1), undefined, TODAY), null);
  assert.deepEqual(collationInvite(cards(COLLATION_MIN), undefined, TODAY), { volumes: COLLATION_MIN, versions: 0 });
});

test('une fiche en deux versions invite dès la première', () => {
  assert.deepEqual(collationInvite(cards(0, 1), undefined, TODAY), { volumes: 1, versions: 1 });
});

test('« Plus tard » tient deux semaines, sauf pour une nouvelle fiche en deux versions', () => {
  const dates = { plusTard: addDays(TODAY, COLLATION_LATER), versions: 1 };
  assert.equal(collationInvite(cards(30, 1), dates, TODAY), null);
  assert.equal(collationInvite(cards(0, 2), dates, TODAY).versions, 2);
  assert.ok(collationInvite(cards(30), dates, addDays(TODAY, COLLATION_LATER)));
});

test('plus d\'onglet, mais toujours une entrée dans le menu', () => {
  assert.ok(!read('index.html').includes('#/entretien'));
  assert.match(read('js/ui/home-menu.js'), /'#\/entretien', 'Collation'/);
});

test('sur téléphone, le titre d\'une fiche ou d\'une salle se règle sur son mot le plus long', () => {
  assert.match(read('js/ui/showpiece.js'), /'--long', longestWord/);
  assert.doesNotMatch(read('css/cabinet.css').match(/\.hero-title \{[^}]*\}/)[0], /hyphens: auto/);
});
