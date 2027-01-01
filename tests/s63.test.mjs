import test from 'node:test';
import assert from 'node:assert/strict';
import { ANOMALIES, diagnose, harmonize, markNormal, titleProblem, withoutSuspicion } from '../js/diagnosis.js';
import { applyEdit } from '../js/item-edit.js';
import { compareToSources, replaceNotice } from '../js/recheck.js';
import { validateItem } from '../js/schema.js';

const D = '2026-12-22';
const full = { auteurs: ['A'], editeur: 'E', couvertureUrl: 'https://example.org/c.jpg' };
const book = (id, meta = {}, rest = {}) => ({ id, type: 'livre', possession: 'possede', supports: ['papier'], meta: { titre: `Titre ${id}`, ...full, ...meta }, ids: { isbn: '9782012101333' }, sources: [], ...rest });
const found = (items) => Object.fromEntries(diagnose(items).map(({ anomalie, volumes }) => [anomalie, volumes.map(({ item }) => item.id)]));
const notice = (titre) => ({ bnf: [{ source: 'bnf', score: 1, fields: { type: 'livre', meta: { titre }, ids: { isbn: '9782012101333' } } }] });

test('Une fiche saine ne dit rien ; chaque anomalie est reconnue, de la plus grave à la moins grave', () => {
  assert.deepEqual(diagnose([book('a')]), []);
  const items = [
    book('sans-code', { auteurs: [], couvertureUrl: undefined }, { ids: {} }),
    book('b', {}, { ids: { isbn: '9782012101334' } }),
    book('c', { titre: 'LE PHARE DES BRUMES' }),
    book('d', { tome: '3' }),
    book('e', {}, { soupcon: { titre: 'Autre chose', date: D } }),
    book('f', { annee: 1996 }, { preuves: { annee: [{ source: 'bnf', valeur: 1996 }, { source: 'sudoc', valeur: 2004 }] }, sources: [{ nom: 'bnf', champs: ['annee'] }] }),
  ];
  assert.deepEqual(found(items), { autre: ['e'], code: ['b'], titre: ['c'], tome: ['d'], desaccord: ['f'], incomplet: ['sans-code'] });
  assert.deepEqual(diagnose(items).map(({ anomalie }) => anomalie), Object.keys(ANOMALIES));
  assert.equal(diagnose(items).at(-1).volumes[0].texte, 'Sans auteurice ni couverture.');
  assert.deepEqual(diagnose(items.map((item) => ({ ...item, possession: 'wishlist' }))), [], 'volumes possédés seulement');
});

test('Incomplet : seulement ce qu\'une recherche groupée ne trouvera pas', () => {
  const bare = { auteurs: undefined };
  assert.deepEqual(found([book('a', bare)]), {}, 'avec un code : « Fiches à compléter »');
  assert.deepEqual(found([book('a', bare, { recherches: { champs: D } })]), { incomplet: ['a'] }, 'cherché en vain');
  assert.deepEqual(found([book('a', bare, { type: 'jeu', ids: {} })]), {}, 'un jeu de société sans auteur');
  assert.deepEqual(found([book('a', { gamme: undefined }, { type: 'jdr', ids: {} })]), { incomplet: ['a'] });
});

test('Titres suspects, sans accuser les titres courts en capitales', () => {
  for (const titre of ['9782012101333', 'Sans titre', 'LE SEIGNEUR DES ANNEAUX', 'Le phare /', 'Astérix &amp; Obélix']) assert.ok(titleProblem(book('a', { titre })), titre);
  for (const titre of ['SPQR', 'XIII', '1984', '300', 'Le Phare', 'V pour Vendetta', 'Fahrenheit 451', '進撃の巨人 一 二 三 四 五']) assert.equal(titleProblem(book('a', { titre })), null, titre);
  assert.equal(titleProblem(book('a', { titre: 'BLUE PERIOD CLUB', serie: 'Blue Period Club' })), null);
});

test('Même tome, deux titres ; le même titre deux fois reste un doublon', () => {
  const tome = (id, titre) => book(id, { titre, serie: 'Les Brumes', tome: '2' }, { type: 'bd' });
  assert.deepEqual(found([tome('a', 'L\'Aube'), tome('b', 'Le Soir')]), { tome: ['a', 'b'] });
  assert.deepEqual(found([tome('a', 'L\'Aube'), tome('b', 'L\'aube')]), {});
});

test('« C\'est normal » éteint une anomalie, pas les autres ; une correction la rallume si besoin', () => {
  const wrong = book('a', { titre: 'LE PHARE DES BRUMES', tome: '3' });
  const seen = markNormal(wrong, 'titre', D);
  assert.deepEqual([found([seen]), validateItem(seen)], [{ tome: ['a'] }, []]);
  assert.equal(applyEdit(seen, { titre: 'LE PHARE DES OMBRES' }, D).verifie, undefined);
});

test('Autre ouvrage : le soupçon survit à l\'écran et tombe avec la correction', () => {
  const outcome = compareToSources(book('a', { titre: 'Le Phare' }), notice('Recettes de cuisine'), D);
  assert.deepEqual([outcome.status, outcome.item.soupcon, outcome.item.meta.titre], ['mismatch', { titre: 'Recettes de cuisine', date: D }, 'Le Phare']);
  assert.deepEqual(validateItem(outcome.item), []);
  assert.equal(compareToSources(outcome.item, notice('Le Phare'), D).item.soupcon, undefined);
  const edited = applyEdit(outcome.item, { isbn: '9782070360024' }, D);
  assert.deepEqual([edited.soupcon, edited.controle], [undefined, undefined], 'à comparer de nouveau');
  const groups = notice('Recettes de cuisine');
  assert.equal(replaceNotice(outcome.item, { source: 'bnf', candidate: groups.bnf[0] }, groups, D).soupcon, undefined);
  const plain = book('a');
  assert.equal(withoutSuspicion(plain), plain);
});

test('Séries et catégories : la majorité propose, une égalité ne propose rien', () => {
  const tome = (id, serie, type = 'manga') => book(id, { serie, tome: id }, { type });
  const items = [tome('1', 'L\'Atelier'), tome('2', 'L\'Atelier'), tome('3', 'l\'atelier'), tome('4', 'L\'Atelier', 'bd')];
  assert.deepEqual(harmonize(items).map(({ item, champ, valeur, nombre }) => [item.id, champ, valeur, nombre]), [['3', 'serie', 'L\'Atelier', 2], ['4', 'type', 'manga', 3]]);
  assert.deepEqual(harmonize([tome('1', 'A b'), tome('2', 'a B')]), []);
  assert.deepEqual(harmonize([tome('1', 'Dune', 'livre'), tome('2', 'Dune', 'bd'), tome('3', 'Dune', 'bd')]), [], 'un roman et son adaptation');
});
