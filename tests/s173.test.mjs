// S173 : au bon rayon. Catégorie du scan d'avant, série prise dans le titre, noms mal écrits, collation d'un seul volume.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerItem, answerWithPlace, placeAnswer, toPlace } from '../js/completion.js';
import { betterType, cleanAuthors, cleanPublisher, cleanTitle, electSeries, nameBook, needlessWishes, seriesProposals, supposedType } from '../js/filing.js';
import { mergeCandidates } from '../js/merge.js';
import { buildPiles, leaveCard, settleCard, singleCard } from '../js/piles.js';
import { localProposals } from '../js/proposals.js';
import { questionOf } from '../js/question.js';
import { apartFromSeries, missingTomes, tomeNumber } from '../js/series.js';
import { postpone } from '../js/upkeep.js';
import { withVolume } from '../js/volume.js';

const D = '2026-12-31';
const book = (id, type, meta = {}, extra = {}) => ({ id, type, possession: 'possede', supports: ['papier'], ids: {}, meta: { titre: `Titre ${id}`, ...meta }, sources: [], lecture: { statut: null }, ...extra });
const tome = (id, type, n, more = {}) => book(id, type, { serie: 'La Tour noire', tome: String(n), auteurs: ['Ada Lune'], ...more });
const given = (meta) => ({ sources: [{ nom: 'bnf', date: D, champs: Object.keys(meta) }] });

test('Un tome de comics scanné en « Livre » rejoint sa série ; un roman et son adaptation restent chacun chez soi', () => {
  const shelf = [tome('1', 'comics', 1), tome('2', 'comics', 2), tome('4', 'comics', 4)];
  const lost = tome('3', 'livre', 3);
  assert.deepEqual([betterType(lost, shelf).valeur, betterType(lost, shelf).sur], ['comics', true]);
  assert.equal(supposedType('livre', lost, shelf), 'comics');
  assert.equal(supposedType('bd', lost, shelf), 'comics', 'aucun tome n\'est en BD');
  assert.equal(supposedType('jdr', lost, shelf), 'jdr');
  assert.equal(betterType(tome('3', 'livre', 3, { genre: 'Fantasy' }), shelf), null, 'le roman');
  assert.equal(betterType(tome('3', 'livre', 3, { auteurs: ['Un Autre'] }), shelf), null, 'même nom, autre série');
  const [line] = localProposals([...shelf, lost], null, D);
  assert.match(line.text, /ranger en Comics : comme 3 autres tomes/);
  assert.equal(line.apply(lost).type, 'comics');
});

test('Un roman scanné en « BD » est rendu aux romans, un album dessiné non', () => {
  const meta = { titre: 'Les Vagues', genre: 'Roman' };
  assert.equal(betterType(book('a', 'bd', meta, given(meta)), []).valeur, 'livre');
  const drawn = { ...meta, contributions: [{ nom: 'Léo Trait', role: 'illustrateur' }] };
  assert.equal(betterType(book('a', 'bd', drawn, given(drawn)), []), null);
});

test('Collection et gamme : une piste, sûre seulement à plusieurs', () => {
  const shelf = ['1', '2'].map((id) => book(id, 'comics', { collection: 'Encre graphics' }));
  assert.equal(betterType(book('x', 'livre', { collection: 'Encre graphics' }), shelf).sur, false);
  assert.equal(supposedType('livre', { meta: { titre: 'X', collection: 'Encre graphics' } }, shelf), 'livre');
  const games = ['1', '2'].map((id) => book(id, 'jdr', { gamme: 'Brumes' }));
  assert.deepEqual([betterType(book('x', 'livre', { gamme: 'Brumes' }), games).valeur, betterType(book('x', 'livre', { gamme: 'Brumes', genre: 'Roman' }), games)], ['jdr', null]);
});

test('Trois tomes dont chaque titre sert de série : réunis, et aucun faux tome manquant', () => {
  const novel = (id, titre, more = {}) => book(id, 'livre', { titre, auteurs: ['Ada Lune'], genre: 'Roman', ...more });
  const shelf = [novel('1', 'Les Ombres de Valbrume'), novel('2', 'Les Masques de Valbrume', { serie: 'Les Masques de Valbrume', tome: '2' }), novel('3', 'Le Chevalier de Valbrume', { serie: 'Le Chevalier de Valbrume', tome: '3' })];
  assert.deepEqual(apartFromSeries(shelf).map(({ serie, volumes }) => [serie, volumes.length]), [['Valbrume', 3]]);
  assert.deepEqual(missingTomes(shelf), []);
  const lines = localProposals(shelf, null, D).filter(({ cle }) => cle.startsWith('serie:'));
  assert.ok(lines.every(({ unsure }) => unsure));
  const after = shelf.map((item) => lines.filter((line) => line.item.id === item.id).reduce((now, line) => line.apply(now), item));
  assert.deepEqual(after.map(({ meta }) => [meta.serie, meta.tome]), [['Valbrume', '1'], ['Valbrume', '2'], ['Valbrume', '3']]);
  assert.deepEqual(localProposals(after, null, D).filter(({ cle }) => cle.startsWith('serie:')), []);
  assert.equal(apartFromSeries([novel('1', 'Paris la nuit'), novel('2', 'Un hiver à Paris')]).length, 0, 'deux romans sans numéro');
});

test('Un tome rangé en livre n\'est pas dit manquant', () => {
  const shelf = [tome('1', 'comics', 1), tome('2', 'livre', 2), tome('4', 'comics', 4)];
  assert.deepEqual(missingTomes(shelf).map(({ type, manquants }) => [type, manquants]), [['comics', [3]]]);
});

test('Tomes en chiffres romains ou en sous-titre', () => {
  assert.deepEqual(['I', 'IV', 'IX', 'XII', 'VI', 'X', ''].map(tomeNumber), [1, 4, 9, 12, 6, 10, null]);
  assert.deepEqual(withVolume({ titre: 'Le Comte', sousTitre: 'Tome ll' }), { titre: 'Le Comte', serie: 'Le Comte', tome: '2' });
  const plain = { titre: 'Le Comte', sousTitre: 'Roman' };
  assert.equal(withVolume(plain), plain);
});

test('Noms, titres et éditeurs mal écrits', () => {
  const known = nameBook(['Ada Lune', 'Max Ferro', 'J. G. Bell', 'Jean Bell']);
  assert.deepEqual(cleanAuthors(['LUNE-A'], known), ['Ada Lune']);
  assert.deepEqual(cleanAuthors(['LUNE-A+BELL-JG'], known), ['Ada Lune', 'J. G. Bell']);
  assert.deepEqual(cleanAuthors(['NOIR-P']), ['P. Noir']);
  assert.deepEqual(cleanAuthors(['Ferro Max'], known), ['Max Ferro']);
  assert.deepEqual(cleanAuthors(['Lune, Ada, Ferro Jr, Max']), ['Ada Lune', 'Max Ferro Jr']);
  assert.deepEqual(cleanAuthors(['Ada Lune Auteur', 'Encre Comics']), ['Ada Lune']);
  const right = ['A. Auteur', 'Lune, Ada', 'Jean-Paul', 'Encre Comics'].map((name) => cleanAuthors([name]));
  assert.deepEqual(right, [['A. Auteur'], ['Lune, Ada'], ['Jean-Paul'], ['Encre Comics']], 'laissés tels quels');
  assert.deepEqual(['Nuit T2 (ENCRE COMICS)', 'Nuit (French Edition)', 'la nuit vient"', '[Nuit]', 'Nuit (intégrale)', 'Dites "oui"'].map(cleanTitle), ['Nuit T2', 'Nuit', 'La nuit vient', '[Nuit]', 'Nuit (intégrale)', 'Dites "oui"']);
  assert.deepEqual(['ENCRE (\uFFFDDITIONS)', '\uFFFDditions Encre', 'Encre'].map(cleanPublisher), ['ENCRE', 'Éditions Encre', 'Encre']);
});

test('À l\'ajout, la notice arrive déjà propre ; ce que vous avez saisi reste', () => {
  const merged = mergeCandidates({ openlibrary: { source: 'openlibrary', fields: { meta: { titre: 'Nuit T2 (ENCRE COMICS)', auteurs: ['LUNE-A'] }, ids: {} } }, bnf: { source: 'bnf', fields: { meta: { titre: 'Nuit', contributions: [{ nom: 'Ada Lune', role: 'auteur' }] }, ids: {} } } }, 'comics', D);
  assert.deepEqual([merged.meta.titre, merged.meta.serie, merged.meta.tome, merged.meta.auteurs], ['Nuit', 'Nuit', '2', ['Ada Lune']]);
  const own = book('a', 'livre', { titre: 'nuit"' }, { sources: [{ nom: 'manuel', date: D, champs: ['titre'] }] });
  assert.deepEqual(localProposals([own], null, D), []);
});

test('Collationner depuis la fiche : une carte même quand tout va bien, ou remis à plus tard', () => {
  const full = { auteurs: ['Ada Lune'], editeur: 'E', annee: 2000, genre: 'Fantasy', couvertureUrl: 'https://e.org/c.jpg' };
  const items = [book('ok', 'livre', full), book('d1', 'livre', { ...full, titre: 'Double' }), book('d2', 'livre', { ...full, titre: 'Double' }), book('faux', 'livre', { titre: 'Nuit T2 (ENCRE COMICS)', auteurs: ['Ada Lune'] })];
  assert.equal(singleCard(items, null, D, 'parti'), null);
  const fine = singleCard(items, null, D, 'ok');
  assert.deepEqual([fine.lignes, fine.problemes, fine.champs.slice(0, 5), questionOf(fine)], [[], [], ['type', 'titre', 'auteurs', 'serie', 'tome'], 'Tout est-il juste\u00a0?']);
  const later = postpone(null, ['faux'], D);
  const card = singleCard(items, later, D, 'faux');
  assert.ok(card.lignes.some(({ texte }) => texte === 'titre « Nuit », série « Nuit », tome 2'));
  assert.equal(card.champs.includes('titre') || card.champs.includes('tome'), false, 'ce qui est proposé ne se saisit pas deux fois');
  assert.deepEqual(singleCard(items, null, D, 'd2').doublon.items.map(({ id }) => id), ['d1', 'd2']);
  assert.equal(singleCard(items, null, D, 'd2').item.id, 'd2');
});

test('La carte change la catégorie et la série d\'un geste', () => {
  const items = [book('a', 'livre', { auteurs: ['Ada Lune'] })];
  const { item } = settleCard(singleCard(items, null, D, 'a'), { coches: new Set(), saisies: { type: 'comics', serie: 'La Tour noire', tome: '3' } }, null, D);
  assert.deepEqual([item.type, item.meta.serie, item.meta.tome, item.supports], ['comics', 'La Tour noire', '3', ['papier']]);
});

const edition = (titre, serie, n, more = {}) => ({ type: null, ids: { isbn: '9782253030331' }, meta: { titre, serie, tome: n, auteurs: ['Ada Lune'], ...more } });

test('Série et tome d\'après une autre édition ; la vôtre l\'emporte, un doute ne propose rien', () => {
  const lone = book('x', 'livre', { titre: 'L\'épée de brume', auteurs: ['Ada Lune'] }, { ids: { isbn: '9782070360024' } });
  const shelf = [lone, tome('1', 'livre', 1), tome('2', 'livre', 2)];
  const found = electSeries([edition('L\'Épée de brume', 'La Tour Noire', '3'), edition('L\'Épée de brume', 'Autre cycle', '8')], lone, shelf);
  assert.deepEqual(found, { serie: 'La Tour noire', tome: '3' });
  assert.equal(electSeries([edition('L\'Épée de brume', 'Cycle A', '3'), edition('L\'Épée de brume', 'Cycle B', '8')], lone, [lone]), null);
  assert.deepEqual(electSeries([edition('L\'Épée de brume', 'Cycle A', '3'), edition('L\'Épée de brume', 'Cycle A', '4')], lone, [lone]), { serie: 'Cycle A' });
  assert.equal(electSeries([edition('Autre titre', 'La Tour noire', '3'), edition('L\'Épée de brume', 'La Tour noire', '3', { auteurs: ['Un Autre'] })], lone, shelf), null);
  const answered = placeAnswer(lone, found, D);
  assert.deepEqual([answered.trouve.champs, answered.trouve.sources, answered.meta.serie], [found, [{ nom: 'bnf', date: D, champs: ['serie', 'tome'] }], undefined], 'proposé, pas écrit');
  assert.deepEqual([toPlace([lone], D).length, toPlace([placeAnswer(lone, null, D)], D).length], [1, 0], 'pas redemandé');
  assert.equal(toPlace([{ ...lone, sources: [{ nom: 'bnf', date: D, champs: ['titre'] }] }], D).length, 0);
});

test('« La nouvelle… » rejoint la série d\'origine, au tome libre', () => {
  const old = (n) => tome(`a${n}`, 'livre', n);
  const next = (n) => tome(`n${n}`, 'livre', n, { serie: 'La nouvelle Tour noire' });
  const given = (items) => seriesProposals(items).map(({ item, serie, tome: n }) => [item.id, serie, n]);
  assert.deepEqual(given([old(1), old(2), old(4), next(5)]), [['n5', 'La Tour noire', '5']]);
  assert.deepEqual(given([old(1), old(2), old(4), next(2)]), [['n2', 'La Tour noire', '3']]);
  assert.deepEqual(given([old(1), old(2), next(2)]), [], 'aucune place : rien');
  assert.deepEqual(missingTomes([old(1), old(2), next(2)]), []);
  const pending = book('x', 'livre', { titre: 'L\'épée', auteurs: ['Ada Lune'] }, { ids: { isbn: '9782070360024' } });
  assert.deepEqual(given([old(1), old(2), old(4), next(2), pending]), [], 'la place 3 est peut-être celle d\'un volume encore cherché');
  assert.deepEqual(given([old(1), old(2), old(4), next(2), placeAnswer(pending, { serie: 'La Tour noire', tome: '3' }, D)]), [], 'ou à valider');
  assert.equal(given([old(1), old(2), old(4), next(2), placeAnswer(pending, null, D)]).length, 1);
});

test('Une envie née d\'une série mal nommée, ou d\'un tome déjà là', () => {
  const wish = (id, serie, n) => ({ ...book(id, 'livre', { titre: serie, serie, tome: String(n), auteurs: ['Ada Lune'] }), possession: 'wishlist', sources: [{ nom: 'manuel', date: D, champs: ['titre'] }] });
  const items = [
    book('m', 'livre', { titre: 'Les Masques de Valbrume', serie: 'Valbrume', tome: '2', auteurs: ['Ada Lune'] }), wish('w1', 'Les Masques de Valbrume', 1),
    tome('t3', 'livre', 3), wish('w3', 'La Tour noire', 3), wish('w4', 'La Tour noire', 4),
  ];
  assert.deepEqual(needlessWishes(items).map(({ item }) => item.id), ['w1', 'w3'], 'le tome 4 manque vraiment');
  assert.deepEqual(needlessWishes([items[2], { ...items[3], ids: { isbn: '9782253030331' } }]), [], 'une édition choisie');
  const card = buildPiles(items, null, D).valider.find(({ item }) => item.id === 'w3');
  assert.equal(questionOf(card), 'Encore une envie\u00a0?');
  const { upkeep } = leaveCard(card, null, D);
  assert.equal(buildPiles(items, upkeep, D).valider.some(({ item }) => item.id === 'w3'), false);
});

test('Une source qui nomme le volume par sa série n\'est pas un autre ouvrage', () => {
  const lone = book('x', 'comics', { titre: 'Le grand retour', auteurs: ['Ada Lune'] }, { ids: { isbn: '9782070360024' } });
  const groups = (titre) => ({ inventaire: [{ source: 'inventaire', confidence: 0.5, fields: { meta: { titre, auteurs: ['Ada Lune'], editeur: 'Brume' }, ids: { isbn: '9782070360024' } } }] });
  const withSuspicion = (item, titre, date) => ({ ...item, soupcon: { titre, date } });
  const answer = (titre) => (item) => answerItem(item, { groups: groups(titre), pannes: [] }, D, { withSuspicion, refused: () => false });
  const found = { serie: 'Valbrume', tome: '1' };
  const good = answerWithPlace(lone, answer('Valbrume Tome 1'), found, D);
  assert.deepEqual([good.soupcon, good.meta, good.trouve.champs.serie, good.trouve.champs.tome, good.trouve.champs.editeur], [undefined, lone.meta, 'Valbrume', '1', 'Brume']);
  const other = answerWithPlace(lone, answer('Cuisine facile'), found, D);
  assert.deepEqual([other.soupcon.titre, other.trouve], ['Cuisine facile', undefined], 'un vrai doute reste');
  assert.equal(placeAnswer({ ...lone, soupcon: { titre: 'Valbrume Tome 1', date: D } }, found, D).soupcon, undefined, 'un soupçon déjà noté se lève aussi');
});
