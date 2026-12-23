// S80 : composition de l'ex-libris, propositions d'après la bibliothèque.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { suggestExlibris, shelfColors } from '../js/exlibris-ideas.js';
import { FRAMES, LETTERINGS, MOTIFS, ORNAMENTS, PAPERS, deviceLines, plateShapes } from '../js/exlibris.js';
import { COLORS, cleanProfile } from '../js/profile.js';

test('Toute combinaison se dessine, sans valeur absente ni texte hors du cadre', () => {
  for (const cadre of Object.keys(FRAMES)) for (const ornement of Object.keys(ORNAMENTS)) for (const lettrage of Object.keys(LETTERINGS)) {
    for (const [nom, devise] of [['Zoé', ''], ['Jean-Baptiste Montmorency-Laval de la Tour', 'Un livre de plus ne fera de mal à personne']]) {
      const shapes = plateShapes(cleanProfile({ nom, exlibris: { cadre, ornement, lettrage, devise, motif: 'dragon' } }));
      for (const { tag, attrs, text } of shapes) {
        assert.ok(!Object.values(attrs).some((value) => value === undefined || /NaN|undefined/.test(String(value))), `${tag} ${JSON.stringify(attrs)}`);
        if (text) assert.ok(attrs.y > 40 && attrs.y < 292, `${text} : ${attrs.y}`);
      }
    }
  }
  for (const [nom, trace] of Object.values(MOTIFS)) assert.ok(nom && /^M/.test(trace));
});

test('Devise : une ligne courte, deux lignes équilibrées sinon', () => {
  assert.deepEqual(deviceLines(''), []);
  assert.deepEqual(deviceLines('Lire, encore'), ['Lire, encore']);
  assert.deepEqual(deviceLines('Un livre de plus ne fera pas de mal'), ['Un livre de plus', 'ne fera pas de mal']);
  assert.deepEqual(deviceLines('Anticonstitutionnellement!'), ['Anticonstitutionnellement!']);
});

const volume = (genre, extra = {}) => ({ type: 'livre', possession: 'possede', meta: { titre: 'x', genre }, ...extra });
test('Propositions : les thèmes présents, le plus marqué d\'abord ; rien pour trois livres épars', () => {
  assert.deepEqual(suggestExlibris([volume('Roman'), volume('Poésie'), volume('Policier')]), []);
  const items = [...Array(9).fill(volume('Policier')), ...Array(5).fill(volume('Science-fiction')), ...Array(4).fill({ ...volume(''), type: 'jdr', meta: { titre: 'x', gamme: 'Cthulhu Hack' } }), ...Array(20).fill(volume('Policier', { possession: 'wishlist' }))];
  const ideas = suggestExlibris(items);
  assert.deepEqual(ideas.map(({ dessin }) => dessin.motif), ['loupe', 'fusee', 'tentacule']);
  assert.match(ideas[0].raison, /l'enquête\u00a0: 9\u00a0volumes/);
  for (const { dessin } of ideas) {
    const clean = cleanProfile({ nom: 'x', exlibris: dessin });
    for (const [field, value] of Object.entries(dessin)) assert.equal(clean[field], value, field); // toute proposition est un choix possible
  }
  assert.ok(Object.hasOwn(PAPERS, ideas[1].dessin.papier));
});

test('Couleur : celle des dos', () => {
  const back = (couleur) => ({ dos: { couleur } });
  assert.deepEqual(shelfColors([back('#23344f'), back('#1a2a50'), back('#6b2737'), {}, back('rouge')]).map((index) => COLORS[index]), ['Bleu nuit', 'Bordeaux']);
  assert.deepEqual(shelfColors([back('#444444')]).map((index) => COLORS[index]), ['Ardoise']);
  assert.deepEqual(shelfColors([back('#2f4a3a')]).map((index) => COLORS[index]), ['Sapin']);
});
