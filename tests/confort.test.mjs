// S16 : étiquettes, emplacement, note et avis, tomes manquants, doublons, import d'un tableur.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findDuplicates, markWanted } from '../js/duplicates.js';
import { applyEdit, parseTags, withReview } from '../js/item-edit.js';
import { overlayItem, readingRecord, splitItem } from '../js/libraries.js';
import { validateItem } from '../js/schema.js';
import { filterItems, knownPlaces, knownTags, NO_PLACE } from '../js/search.js';
import { formatNumbers, missingTomes, tomeNumber, wishlistTome } from '../js/series.js';
import { guessMapping, parseCsv, parseDay, parseRating, rowsToItems } from '../js/spreadsheet.js';

const book = (id, meta, extra = {}) => ({
  id, type: 'bd', possession: 'possede', supports: ['papier'], meta: { titre: 'T', ...meta }, lecture: { statut: null }, ...extra,
});

test('Étiquettes et emplacement : saisie, validation, filtres, recherche', () => {
  assert.deepEqual(parseTags(' à vendre, Noël ;A vendre,, noel '), ['à vendre', 'Noël']);
  const edited = applyEdit(book('a', {}), { etiquettes: 'à vendre, Noël', emplacement: '  Salon,   étagère haute ' }, '2026-12-20');
  assert.deepEqual(edited.etiquettes, ['à vendre', 'Noël']);
  assert.equal(edited.manuel.emplacement, 'Salon, étagère haute');
  assert.equal(applyEdit(edited, { etiquettes: '' }, '2026-12-20').etiquettes, undefined);
  assert.deepEqual(validateItem({ ...edited, etiquettes: [''] }), ['étiquettes invalides']);
  const items = [edited, book('b', {}, { etiquettes: ['noel'], manuel: { emplacement: 'salon, étagère haute' } }), book('c', {})];
  assert.deepEqual(knownTags(items), ['à vendre', 'Noël']);
  assert.deepEqual(knownPlaces(items), ['Salon, étagère haute']);
  assert.deepEqual(filterItems(items, { etiquette: 'NOËL' }).map(({ id }) => id), ['a', 'b']);
  assert.deepEqual(filterItems(items, { emplacement: 'Salon, étagère haute' }).map(({ id }) => id), ['a', 'b']);
  assert.deepEqual(filterItems(items, { emplacement: NO_PLACE }).map(({ id }) => id), ['c']);
  assert.deepEqual(filterItems(items, { query: 'vendre' }).map(({ id }) => id), ['a']);
});

test('Note et avis : personnels, gardés avec la lecture, filtre', () => {
  const rated = withReview(book('a', {}), { note: 4 });
  assert.deepEqual(rated.avis, { note: 4, texte: '' });
  assert.deepEqual(withReview(rated, { texte: ' Superbe ' }).avis, { note: 4, texte: 'Superbe' });
  assert.equal(withReview(rated, { note: null }).avis, undefined);
  assert.throws(() => withReview(rated, { note: 6 }), /1 à 5/);
  const { shared, personal } = splitItem(rated);
  assert.equal(shared.avis, undefined);
  assert.deepEqual(personal.avis, { note: 4, texte: '' });
  assert.deepEqual(overlayItem(shared, personal).avis, { note: 4, texte: '' });
  assert.deepEqual(readingRecord('L', rated, 'x').avis, { note: 4, texte: '' });
  const disc = { id: 'd', type: 'cd', possession: 'possede', supports: ['cd'], meta: { titre: 'Album' }, avis: { note: 5, texte: '' } };
  const music = splitItem(disc);
  assert.deepEqual(overlayItem(music.shared, music.personal).avis, { note: 5, texte: '' });
  assert.deepEqual(validateItem(rated), []);
  assert.deepEqual(validateItem({ ...rated, avis: { note: 0 } }), ['avis invalide']);
  const items = [rated, withReview(book('b', {}), { note: 2 }), book('c', {})];
  assert.deepEqual(filterItems(items, { note: '4' }).map(({ id }) => id), ['a']);
  assert.deepEqual(filterItems(items, { note: 'sans' }).map(({ id }) => id), ['c']);
});

test('Tomes manquants : séries numérotées, wishlist comptée, ajout préparé', () => {
  assert.equal(tomeNumber('T03'), 3);
  assert.equal(tomeNumber('tome 12'), 12);
  assert.equal(tomeNumber('HS 1'), null);
  assert.equal(tomeNumber('2019'), null);
  assert.equal(formatNumbers([1, 2, 3, 5, 7, 8]), '1 à 3, 5, 7, 8');
  const items = [
    book('1', { serie: 'Blacksad', tome: '1', auteurs: ['Díaz Canales'], editeur: 'Dargaud' }),
    book('2', { serie: 'blacksad ', tome: '2' }),
    book('5', { serie: 'Blacksad', tome: '5' }),
    book('4', { serie: 'Blacksad', tome: '4' }, { possession: 'wishlist' }),
    book('x', { serie: 'Complète', tome: '1' }), book('y', { serie: 'Complète', tome: '2' }),
    book('w', { serie: 'Souhaitée', tome: '3' }, { possession: 'wishlist' }),
  ];
  const [blacksad, ...others] = missingTomes(items);
  assert.equal(others.length, 0);
  assert.deepEqual([blacksad.serie, blacksad.possedes, blacksad.wishlist, blacksad.manquants], ['Blacksad', [1, 2, 5], [4], [3]]);
  const wish = wishlistTome(blacksad.modele, 3, '2026-12-20');
  assert.deepEqual(wish.meta, { titre: 'Blacksad', serie: 'Blacksad', tome: '3', auteurs: ['Díaz Canales'], editeur: 'Dargaud' });
  assert.equal(wish.possession, 'wishlist');
  assert.deepEqual(validateItem({ ...wish, id: 'n' }), []);
});

test('Doublons : même code, même titre ; exemplaires voulus', () => {
  const items = [
    book('a', { titre: 'Dune' }, { ids: { isbn: '9782221252055' } }),
    book('b', { titre: 'Dune (poche)' }, { ids: { isbn: '2221252055' } }), // même ISBN en 10 chiffres
    book('c', { titre: 'L\'Incal', tome: '1' }), book('d', { titre: 'l incal', tome: '1' }),
    book('e', { titre: 'L\'Incal', tome: '2' }),
    book('f', { titre: 'Ravage' }, { ids: { isbn: '9782070360383' } }), book('g', { titre: 'Ravage' }, { ids: { isbn: '9782070368549' } }),
  ];
  const groups = findDuplicates(items);
  assert.deepEqual(groups.map(({ raison, items: members }) => [raison, members.map(({ id }) => id)]), [['code', ['a', 'b']], ['titre', ['c', 'd']]]);
  const wanted = items.map((item) => (['a', 'b'].includes(item.id) ? markWanted(item) : item));
  assert.deepEqual(findDuplicates(wanted).map(({ items: members }) => members[0].id), ['c']);
});

test('Tableur : CSV avec guillemets, colonnes devinées (Goodreads), lignes écartées', () => {
  const csv = '﻿Title,Author,ISBN13,My Rating,Publisher,Year Published,Exclusive Shelf,Bookshelves,My Review\n'
    + '"Dune, tome 1",Frank Herbert,"=""9782221252055""",5,Robert Laffont,2012,read,"sf, à relire","Un ""classique""\nmajeur"\n'
    + 'Fondation,Isaac Asimov,,0,Denoël,1966,to-read,,\n'
    + ',Sans titre,,,,,,,\n'
    + 'Déjà là,X,9782070360383,,,,,,\n';
  const { delimiter, headers, rows } = parseCsv(csv);
  assert.equal(delimiter, ',');
  assert.equal(rows.length, 4);
  const mapping = guessMapping(headers);
  assert.deepEqual(mapping, ['titre', 'auteurs', 'isbn', 'note', 'editeur', 'annee', 'statut', 'etiquettes', 'avis']);
  const existing = [book('z', { titre: 'Ravage' }, { ids: { isbn: '9782070360383' } })];
  const { items, skipped } = rowsToItems(rows, mapping, { type: 'livre', date: '2026-12-20', existing });
  assert.deepEqual(skipped.map(({ line }) => line), [4, 5]);
  const [dune, fondation] = items;
  assert.equal(dune.meta.titre, 'Dune, tome 1');
  assert.deepEqual(dune.ids, { isbn: '9782221252055' });
  assert.deepEqual(dune.avis, { note: 5, texte: 'Un "classique"\nmajeur' });
  assert.deepEqual(dune.etiquettes, ['sf', 'à relire']);
  assert.equal(dune.lecture.statut, 'lu');
  assert.equal(dune.meta.annee, 2012);
  assert.equal(fondation.lecture.statut, 'pile');
  assert.equal(fondation.avis, undefined);
  assert.equal(dune.sources[0].nom, 'tableur');
});

test('Tableur : point-virgule, type et possession lus, dates et notes', () => {
  const { headers, rows } = parseCsv('Titre;Type;Possession;Prix;Date d\'achat;Emplacement\nBlacksad;BD;wishlist;14,95 €;05/03/2024;\nAbbey Road;vinyle;;25;2024-01-02;Salon\n');
  const { items } = rowsToItems(rows, guessMapping(headers), { date: '2026-12-20' });
  assert.deepEqual(items.map(({ type, possession, supports }) => [type, possession, supports]), [['bd', 'wishlist', ['papier']], ['vinyle', 'possede', ['vinyle']]]);
  assert.deepEqual(items[0].manuel, { prixPaye: 14.95, dateAchat: '2024-03-05' });
  assert.equal(items[1].lecture, undefined);
  assert.equal(items[1].manuel.emplacement, 'Salon');
  assert.equal(parseDay('2024/3/5'), '2024-03-05');
  assert.equal(parseRating('7/10'), 4);
  assert.equal(parseRating('14/20'), 4);
  assert.equal(parseRating('0'), undefined);
});
