// S54 : genre, série et tome — lecture des sources, titres qui portent leur tome, déductions, recherche par lots.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GENRE_SEARCH, SERIES_SEARCH, completionFor, markSearched, toComplete } from '../js/completion.js';
import { deduceGenre, inFamily, withDeducedGenre } from '../js/deduce.js';
import { genreFromForms, genreFromWikidata, mostPrecise } from '../js/genre.js';
import { mergeCandidates } from '../js/merge.js';
import { validateItem } from '../js/schema.js';
import { splitVolume, volumeNumber, withVolume } from '../js/volume.js';

const pick = (source, meta) => ({ source, confidence: 1, fields: { meta, ids: {} } });
const book = (id, meta, extra = {}) => ({ id, type: 'bd', possession: 'possede', supports: ['papier'], meta: { titre: id, ...meta }, ids: {}, ...extra });

test('Numéro de tome : les écritures des catalogues', () => {
  assert.deepEqual(['Tome 1', 'n°3', '[86]', '10', 'T03', 'vol. 2', 'tome IV', 'Tome [2]', '0'].map(volumeNumber), ['1', '3', '86', '10', '3', '2', '4', '2', '0']);
  assert.deepEqual(['hors-série', '1973-1974', 'III', '', null].map(volumeNumber), [null, null, null, null, null]);
});

test('Titre qui porte son tome ; un nombre seul n\'en est pas un', () => {
  assert.deepEqual(splitVolume('James Cook - Tome 01'), { base: 'James Cook', tome: '1', rest: null });
  assert.deepEqual(splitVolume('Harry Potter, tome 3 : Le prisonnier d\'Azkaban'), { base: 'Harry Potter', tome: '3', rest: 'Le prisonnier d\'Azkaban' });
  assert.deepEqual(splitVolume('Naruto T. 12').tome, '12');
  assert.deepEqual(splitVolume('Fondation, tome IV').tome, '4');
  for (const title of ['1984', 'Marie #3', 'Les 4 filles du docteur March', 'L\'atelier 13', 'Volume 3', 'Tome 5', 'Le Tome 1 du monde', 'Le temps volé']) assert.equal(splitVolume(title), null, title);
});

test('Champs tirés du titre : rien n\'est écrasé ni contredit', () => {
  assert.deepEqual(withVolume({ titre: 'Blacksad - Tome 2 : Arctic-Nation' }), { titre: 'Arctic-Nation', serie: 'Blacksad', tome: '2' });
  assert.deepEqual(withVolume({ titre: 'Zettai - Tome 61', serie: 'Zettai Karen Children', tome: '61' }), { titre: 'Zettai', serie: 'Zettai Karen Children', tome: '61' });
  const other = { titre: 'Sailor V, Volume 2', tome: '4' };
  assert.equal(withVolume(other), other); // la notice donne un autre numéro
  const plain = { titre: 'Dune' };
  assert.equal(withVolume(plain), plain);
});

test('Fusion : tome dans le titre pour un livre, pas pour un disque ; tome d\'une autre série refusé', () => {
  assert.deepEqual(mergeCandidates({ openlibrary: pick('openlibrary', { titre: 'James Cook - Tome 01' }) }, 'bd', 'd').meta, { titre: 'James Cook', serie: 'James Cook', tome: '1' });
  assert.equal(mergeCandidates({ musicbrainz: pick('musicbrainz', { titre: 'Greatest Hits, Volume 2' }) }, 'cd', 'd').meta.titre, 'Greatest Hits, Volume 2');
  const tintin = mergeCandidates({
    bnf: pick('bnf', { titre: 'Les bijoux de la Castafiore', serie: 'Les aventures de Tintin' }),
    inventaire: pick('inventaire', { titre: 'Les Bijoux de la Castafiore', serie: 'Tintin', tome: '21' }),
  }, 'bd', 'd').meta;
  assert.deepEqual([tintin.serie, tintin.tome], ['Les aventures de Tintin', '21']);
  const named = mergeCandidates({
    bnf: pick('bnf', { titre: 'New Delhi', serie: 'New Delhi', tome: '2' }), inventaire: pick('inventaire', { titre: 'New Delhi', serie: 'Uchronie(s)', tome: '2' }),
  }, 'bd', 'd').meta;
  assert.deepEqual([named.serie, named.tome], ['Uchronie(s)', '2']);
  const mixed = mergeCandidates({
    bnf: pick('bnf', { titre: 'Ki-Adi-Mundi', serie: 'Jedi' }), inventaire: pick('inventaire', { titre: 'Ki-Adi-Mundi', serie: 'Star Wars', tome: '40' }),
  }, 'bd', 'd').meta;
  assert.equal(mixed.tome, undefined);
});

test('Genres du Sudoc et de Wikidata : le plus précis', () => {
  assert.equal(genreFromForms(['Roman de science-fiction pour la jeunesse']), 'Science-fiction');
  assert.equal(genreFromForms(['Roman français', 'Roman policier historique']), 'Policier');
  assert.equal(genreFromForms(['Fantasy anglaise', 'Littérature humoristique']), 'Fantasy');
  assert.equal(genreFromForms(['Roman pour la jeunesse']), 'Jeunesse');
  assert.equal(genreFromForms(['Romans']), 'Roman');
  assert.equal(genreFromForms(['Bandes dessinées', 'Mangas', 'Seinen', 'Romans graphiques']), null);
  assert.equal(genreFromWikidata(['wd:Q8261', 'wd:Q132311']), 'Fantasy');
  assert.equal(genreFromWikidata(['wd:Q1']), null);
  assert.equal(mostPrecise(['Roman', null, 'Policier']), 'Policier');
  assert.equal(mostPrecise(['Jeunesse', 'Science-fiction']), 'Jeunesse'); // seul « Roman » cède la place
});

test('Fusion : « Roman » de la BnF cède à un genre précis, avec sa provenance', () => {
  const merged = mergeCandidates({ bnf: pick('bnf', { titre: 'Le nom de la rose', genre: 'Roman' }), sudoc: pick('sudoc', { titre: 'Le nom de la rose', genre: 'Policier' }) }, 'livre', 'd');
  assert.equal(merged.meta.genre, 'Policier');
  assert.ok(merged.sources.find(({ nom }) => nom === 'sudoc').champs.includes('genre'));
});

test('Genre déduit : série ou gamme, sinon auteur, seulement si tous s\'accordent', () => {
  const lune = (id, genre) => book(id, { serie: 'Chroniques de la lune noire', auteurs: ['Froideval'], ...(genre ? { genre } : {}) });
  const items = [lune('1', 'Fantasy'), lune('2', 'Fantasy'), lune('3')];
  const found = deduceGenre(items[2], items);
  assert.deepEqual([found.genre, found.nombre, found.sure], ['Fantasy', 2, true]);
  assert.equal(deduceGenre(lune('4'), [lune('1', 'Fantasy'), lune('2', 'Humour')]), null);
  assert.equal(deduceGenre(items[0], items), null); // déjà renseigné
  const novel = (id, genre) => book(id, { auteurs: ['Terry Pratchett'], ...(genre ? { genre } : {}) }, { type: 'livre' });
  assert.equal(deduceGenre(novel('a'), [novel('b', 'Fantasy')]), null); // un seul autre livre
  assert.equal(deduceGenre(novel('a'), [novel('b', 'Fantasy'), novel('c', 'Fantasy')]).sure, false);
  const item = withDeducedGenre(items[2], found, 'd');
  assert.deepEqual(item.sources, [{ nom: 'vos-volumes', date: 'd', champs: ['genre'], deduit: true }]);
  assert.deepEqual(validateItem(item), []);
});

test('Nouveau volume : genre et nom de la série comme ses autres tomes ; l\'auteur seul ne suffit pas', () => {
  const shelf = [book('1', { serie: 'Les Aventures de Tintin', genre: 'Aventure' })];
  const next = inFamily(book('n', { serie: 'Les aventures de tintin' }), shelf, 'd');
  assert.deepEqual([next.meta.serie, next.meta.genre], ['Les Aventures de Tintin', 'Aventure']);
  const alone = book('n', { serie: 'Blacksad' });
  assert.equal(inFamily(alone, shelf, 'd'), alone);
});

test('Séries à trouver : BD sans série ou sans tome, JdR sans gamme ; cherché en vain, pas reproposé', () => {
  const ids = { isbn: '9782344027523' };
  const items = [
    book('sans', {}, { ids }), book('sans tome', { serie: 'S' }, { ids }), book('complet', { serie: 'S', tome: '1' }, { ids }),
    book('jdr', {}, { ids, type: 'jdr' }), book('jdr classé', { gamme: 'G' }, { ids, type: 'jdr' }), book('roman', {}, { ids, type: 'livre' }), book('sans code', {}),
  ];
  const names = (list, options) => toComplete(list, { ...SERIES_SEARCH, ...options }).map(({ item: { id } }) => id).sort();
  assert.deepEqual(names(items), ['jdr', 'sans', 'sans tome']);
  const searched = markSearched(items[0], 'serie', '2026-12-22');
  assert.deepEqual(validateItem(searched), []);
  assert.deepEqual(names([searched], { mode: 'serie', today: '2027-01-10' }), []);
  assert.deepEqual(names([searched], { mode: 'serie', today: '2027-08-01' }), ['sans']); // six mois plus tard
  assert.equal(toComplete([{ ...searched, type: 'livre' }], { ...GENRE_SEARCH, mode: 'genre', today: '2027-01-10' }).length, 1); // une rubrique n'en masque pas une autre
});

test('Complétion : un tome nommé d\'après sa série est reconnu', () => {
  const groups = { bnf: [pick('bnf', { titre: 'Opération régicide', serie: 'One piece', tome: '86' })] };
  assert.deepEqual(completionFor(book('One Piece', {}), groups, 'd', SERIES_SEARCH).fields, { serie: 'One piece', tome: '86' });
});
