// S178 : ce qu'une page lue en photo propose. Pages inventées.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bookClues, issueIn, knownNames, magazineClues, magazinesIn, periodIn } from '../js/page-clues.js';
import { withTitles } from '../js/page-text.js';
import { buildIssue } from '../js/periodicals.js';

const DAY = '2026-12-31';
const known = [
  { nom: 'Le Dragon Bleu', volumes: [], fiche: { issn: '0317-8471' } }, { nom: 'Spirale', volumes: [], fiche: null }, { nom: 'Le Dragon Bleu Junior', volumes: [], fiche: null },
];
const at = (...entries) => ({ texte: entries.map(([texte]) => texte).join('\n'), lignes: entries.map(([texte, taille]) => ({ texte, taille })) });

test('Le numéro : près du titre ou seul sur sa ligne, jamais une rubrique ni le numéro suivant', () => {
  assert.equal(issueIn('EN DIRECT #7 la chronique\n#48 ÉTÉ 2024\nDans Le Dragon Bleu n°49', 'Le Dragon Bleu'), '48');
  assert.equal(issueIn('Le Dragon Bleu n° 12 - juin 2019'  , 'Le Dragon Bleu'), '12');
  assert.equal(issueIn('N246 / Juin / 2019'), '246');
  assert.equal(issueIn('Hors-série n° 3'), 'HS 3');
  assert.equal(issueIn('n° 4001-4002'), '4001-4002');
  assert.equal(issueIn('n° 12\nn° 14'), '', 'deux numéros : on ne choisit pas');
  assert.equal(issueIn('EN DIRECT #7'), '');
});

test('La parution, pas la date d\'impression', () => {
  assert.equal(periodIn('Imprimé en août 2024\nJuillet - Août 2024'), '2024-07/2024-08');
  assert.equal(periodIn('N246 / Juin / 2019'), '2019-06');
  assert.equal(periodIn('#48 ÉTÉ 2024'), '2024');
  assert.equal(periodIn('Dépôt légal : mars 2020'), '');
});

test('Le magazine : ISSN, nom entier, ou grandes lettres même coupées', () => {
  const names = (texte, lignes) => magazinesIn(texte, lignes, known).map(({ nom }) => nom);
  assert.deepEqual(names('ISSN 0317-8471'), ['Le Dragon Bleu']);
  assert.deepEqual(names('Lisez le dragon bleu chaque mois'), ['Le Dragon Bleu']);
  assert.deepEqual(names('Le Dragon Bleu Junior n° 4'), ['Le Dragon Bleu Junior']);
  assert.deepEqual(names('Une longue spirale de violence'), [], 'un nom d\'un mot, dans une phrase');
  assert.deepEqual(names('SPIRALE n° 5'), ['Spirale']);
  const cover = at(['YEAR ZERO', 0.04], ['dragon', 0.1]);
  assert.deepEqual(names(cover.texte, cover.lignes), ['Le Dragon Bleu', 'Le Dragon Bleu Junior']);
  assert.deepEqual(names('dragon', [{ texte: 'dragon', taille: 0.02 }]), []);
  assert.deepEqual(magazineClues('M 03868 - 246 - F: 6,50 €', [], known), { titres: [], numero: '246', parution: '', presse: { titre: '03868', numero: 246 }, sommaire: false });
  assert.equal(magazineClues('SOMMAIRE\nCritique 12', [], known).sommaire, true);
});

const names = knownNames([
  { type: 'livre', meta: { auteurs: ['Jeanne Morel'], editeur: 'Nuits Claires' } }, { type: 'livre', meta: { auteurs: ['Colette'], editeur: 'Actes' } }, { type: 'magazine', meta: { editeur: 'Presse Bleue' } },
]);

test('Une page de titre : la plus grande ligne, les noms déjà connus', () => {
  const page = at(['JEANNE MOREL', 0.02], ['Les Marées', 0.06], ['du silence', 0.055], ['roman', 0.015], ['Nuits claires', 0.02]);
  const found = bookClues(page.texte, page.lignes, names, DAY);
  assert.deepEqual([found.titre, found.auteurs, found.editeur, found.annee], ['Les Marées du silence', 'Jeanne Morel', 'Nuits Claires', '']);
});

test('Une page de copyright : pas de titre inventé, l\'année de cette édition', () => {
  const page = at(['Titre original : The Tides', 0.012], ['© 1984 Jeanne Morel', 0.012], ['© 2019, Nuits Claires, pour la traduction', 0.012], ['Dépôt légal :', 0.012], ['mars 2020', 0.012], ['ISBN 978-2-07-036822-8', 0.012]);
  const found = bookClues(page.texte, page.lignes, names, DAY);
  assert.deepEqual([found.titre, found.annee, found.editeur, found.isbn], ['', '2020', 'Nuits Claires', ['9782070368228']]);
  assert.equal(bookClues('© 1984 Untel\n© 2019 Autre', [], names, DAY).annee, '2019');
  assert.equal(bookClues('Actes de violence', [], names, DAY).editeur, '', 'un éditeur d\'un seul mot, dans une phrase');
});

test('Les grandes lettres s\'ajoutent sans répéter', () => {
  const read = { texte: 'YEAR ZERO\nGods', lignes: [{ texte: 'YEAR ZERO', taille: 0.04 }, { texte: 'Gods', taille: 0.01 }], confiance: 80 };
  const next = withTitles(read, { lignes: [{ texte: 'Year zéro', taille: 0.04 }, { texte: 'dragon', taille: 0.1 }, { texte: 'Cods', taille: 0.01 }] });
  assert.equal(next.texte, 'dragon\nYEAR ZERO\nGods');
  assert.equal(withTitles(read, { lignes: [] }), read);
});

test('Le numéro et la date lus en photo portent leur provenance', () => {
  const item = buildIssue({ nom: 'Spirale', numero: '5', parution: '2019-06', vus: ['tome', 'parution'] }, DAY);
  assert.deepEqual(item.sources, [{ nom: 'manuel', date: DAY, champs: ['titre', 'serie'] }, { nom: 'photo', date: DAY, champs: ['tome', 'parution', 'annee'] }]);
});
