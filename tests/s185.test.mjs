// Mots de personne féminisés (S185) : ce qui s'affiche change, ce qui est enregistré non ; les anciennes écritures se lisent toujours.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRange } from '../js/games.js';
import { ROLES, parseOthers } from '../js/roles.js';
import { searchItems } from '../js/search.js';
import { guessMapping } from '../js/spreadsheet.js';
import { withoutGender } from '../js/words.js';

const roleOf = (word) => parseOthers(`A (${word})`)[0].role;

test('Rôles : toutes les écritures d\'un mot disent le même rôle, dont celles d\'avant', () => {
  for (const word of ['traducteurice', 'traducteurices', 'traducteur', 'traductrice', 'Traducteur·ice', 'traducteur·rice', 'traducteur·ice·s', 'traducteur.trice']) assert.equal(roleOf(word), 'traducteur', word);
  for (const word of ['encreureuse', 'encreur', 'encreuse', 'encreur·euse']) assert.equal(roleOf(word), 'encreur', word);
  const before = { auteur: 'auteur', dessinateur: 'dessinateur', illustrateur: 'illustrateur', 'illustrateur de couverture': 'couverture', réalisateur: 'realisateur', concepteur: 'concepteur', adaptateur: 'adaptateur',
    préfacier: 'prefacier', 'auteur de la postface': 'postfacier', 'éditeur scientifique': 'annotateur', 'directeur de publication': 'directeur', compositeur: 'compositeur', lettreur: 'lettreur', développeur: 'developpeur',
    'responsable éditorial': 'responsable', coordinateur: 'coordinateur', 'directeur artistique': 'directeurArtistique', relecteur: 'relecteur', testeur: 'testeur' };
  for (const [word, role] of Object.entries(before)) assert.equal(roleOf(word), role, word);
  assert.ok(Object.values(ROLES).every(({ mot }) => !/teur|reur/.test(mot)), 'un rôle dit l\'activité, pas la personne');
  for (const word of ['illustrateurice de couverture', 'auteurice de la préface']) assert.ok(roleOf(word), word);
});

test('Tableur : les en-têtes d\'avant et les nouveaux sont reconnus', () => {
  assert.deepEqual(guessMapping(['Titre', 'Auteurice(s)', 'Traducteurice', 'Illustrateur·ices', 'Autres contributeurices', 'Éditeur']), ['titre', 'auteurs', 'traducteur', 'illustrateur', 'autres', 'editeur']);
  const roles = ['scenariste', 'dessinateur', 'illustrateur', 'traducteur', 'prefacier', 'postfacier', 'adaptateur', 'annotateur', 'directeur', 'cartographe', 'photographe', 'compositeur'];
  assert.deepEqual(guessMapping(roles.map((role) => ROLES[role].mot)), roles, 'le mot affiché est un en-tête reconnu');
  assert.deepEqual(guessMapping(['Autres contributions']), ['autres']);
  assert.deepEqual(guessMapping(['Titre', 'Auteur(s)', 'Traductrice', 'Illustrateurs', 'Contributeurs']), ['titre', 'auteurs', 'traducteur', 'illustrateur', 'autres']);
});

test('Joueureuses : compris dans la recherche et dans la fiche, comme « joueurs »', () => {
  const game = { id: 'g', type: 'jeu', possession: 'possede', ids: {}, meta: { titre: 'Un jeu', joueursMin: 2, joueursMax: 4 } };
  for (const query of ['4 joueurs', '4 joueureuses', '3 joueuses']) assert.equal(searchItems([game], { query }).length, 1, query);
  assert.equal(searchItems([game], { query: '6 joueureuses' }).length, 0);
  assert.deepEqual(parseRange('2 à 4 joueureuses'), parseRange('2 à 4 joueurs'));
  assert.equal(withoutGender('hauteur fleur lecteur'), 'hauteur fleur lecteur');
});
