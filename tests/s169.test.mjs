// S169 : l'œuvre et ses éditions, la fiche par nature, une seule liste de propositions, les rôles du tableur, le magasin découpé.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { findDuplicates } from '../js/duplicates.js';
import { settle as settleTrips } from '../js/expeditions.js';
import { natureOf, noticeTitles, orderFor, sortRows } from '../js/nature.js';
import { activitiesNow, canSwap, cardsNow, drawFor, swapPick } from '../js/now.js';
import { contributionsOf } from '../js/roles.js';
import { guessMapping, parseCsv, rowsToItems } from '../js/spreadsheet.js';
import { leaveAsIs, setAside } from '../js/upkeep.js';
import { sameWork } from '../js/verify.js';
import { rayonOfType } from '../js/catalog.js';
import { linkEditions, otherEditions, proposedEditions, refusalKey, unlinkEdition } from '../js/work.js';
import { household, settle } from './outils/appareils.mjs';

const T = '2026-12-30';
const book = (id, meta = {}, extra = {}) => ({ id, type: 'livre', possession: 'possede', supports: ['papier'], ids: {}, lecture: { statut: null }, dates: { ajout: '2026-01-01T00:00:00.000Z' }, ...extra, meta: { titre: 'Germinal', auteurs: ['Émile Zola'], ...meta } });
const apply = (items, changed) => items.map((item) => changed.find(({ id }) => id === item.id) ?? item);

test('Œuvre : le titre et l\'auteur proposent, ils ne relient jamais seuls', () => {
  const items = [book('a', { editeur: 'Folio' }), book('b', { editeur: 'Pocket' }), book('c', { auteurs: ['Quelqu\'un Autre'] }), book('d', { titre: 'Nana' })];
  assert.deepEqual(otherEditions(items, items[0]), []);
  assert.deepEqual(proposedEditions(items, items[0]).map(({ item }) => item.id), ['b']);
});

test('Œuvre : la traduction se reconnaît au titre original que dit sa notice ; un prénom commun ne suffit pas', () => {
  const vo = book('vo', { titre: 'Neuromancer', auteurs: ['William Gibson'] });
  const vf = book('vf', { titre: 'Neuromancien', titreOriginal: 'Neuromancer', auteurs: ['William Gibson'] });
  assert.deepEqual(proposedEditions([vo, vf], vo).map(({ raison }) => raison), ['original']);
  assert.deepEqual(proposedEditions([vo, vf], vf).map(({ raison }) => raison), ['original']);
  assert.deepEqual(proposedEditions([book('a', { auteurs: ['Jean Martin'] }), book('b', { auteurs: ['Jean Durand'] })], book('a', { auteurs: ['Jean Martin'] })), []);
});

test('Œuvre : deux tomes, deux éditions d\'un jeu de rôle, ou le même code ne se proposent pas', () => {
  const pair = (x, y) => proposedEditions([x, y], x).length;
  assert.equal(pair(book('a', { tome: '1' }), book('b', { tome: '2' })), 0);
  const phb = (id, edition) => book(id, { titre: 'Manuel des joueurs', gamme: 'Donjons & Dragons', auteurs: [], edition }, { type: 'jdr' });
  assert.equal(pair(phb('a', '4e édition'), phb('b', '5e édition')), 0);
  assert.equal(pair(phb('a', '5e édition'), phb('b', '5e édition')), 1);
  assert.equal(pair(book('a', {}, { ids: { isbn: '9782253004226' } }), book('b', {}, { ids: { isbn: '2253004227' } })), 0);
});

test('Œuvre : relier réunit les groupes, la clé ne dépend pas du sens ; séparer défait, sans laisser de clé orpheline', () => {
  const items = ['a', 'b', 'c'].map((id) => book(id));
  assert.deepEqual(linkEditions(items, items[0], items[1]).map(({ id, oeuvre }) => [id, oeuvre]).sort(), linkEditions(items, items[1], items[0]).map(({ id, oeuvre }) => [id, oeuvre]).sort());
  const two = apply(items, linkEditions(items, items[1], items[2]));
  const three = apply(two, linkEditions(two, two[2], two[0]));
  assert.deepEqual(otherEditions(three, three[0]).map(({ id }) => id).sort(), ['b', 'c']);
  const left = apply(three, unlinkEdition(three, three[0]));
  assert.deepEqual([otherEditions(left, left[0]).length, otherEditions(left, left[1]).length], [0, 1]);
  assert.ok(unlinkEdition(two, two[1]).every((item) => !('oeuvre' in item)));
  assert.equal(unlinkEdition(two, two[1]).length, 2);
});

test('Œuvre : Discogs et MusicBrainz relient les pressages d\'un album, de proche en proche', () => {
  const disc = (id, ids) => book(id, { titre: 'RAM' }, { type: 'album', ids });
  const items = [disc('cd', { discogsMaster: '1' }), disc('lp', { discogsMaster: '1', mbGroupe: 'g' }), disc('k7', { mbGroupe: 'g' }), disc('x', { discogsMaster: '2' })];
  assert.deepEqual(otherEditions(items, items[0]).map(({ id }) => id), ['lp', 'k7']);
});

test('Œuvre : un refus tient dans les deux sens et se retrouve sous « Mis de côté »', () => {
  const items = [book('a'), book('b')];
  const upkeep = leaveAsIs(null, refusalKey(items[1], items[0]), { id: 'a', texte: 'autre édition : Germinal' }, T);
  assert.deepEqual([proposedEditions(items, items[0], upkeep), proposedEditions(items, items[1], upkeep)], [[], []]);
  assert.equal(setAside(upkeep, items, T).length, 1);
});

test('Doublon ou autre édition : la fiche tranche quand elle le dit, sinon on demande', () => {
  const groups = (...items) => findDuplicates(items).map(({ items: members }) => members.map(({ id }) => id));
  assert.deepEqual(groups(book('a'), book('b')), [['a', 'b']]);
  assert.deepEqual(groups(book('a', { editeur: 'Gallimard' }), book('b', { editeur: 'Éditions Gallimard' })), [['a', 'b']], 'un seul écart peut être une saisie');
  assert.deepEqual(groups(book('a', { langue: 'fr' }), book('b', { langue: 'en' })), []);
  assert.deepEqual(groups(book('a', {}, { type: 'album', supports: ['cd'] }), book('b', {}, { type: 'album', supports: ['vinyle'] })), []);
  assert.deepEqual(groups(book('a', { editeur: 'Folio', annee: 1978 }), book('b', { editeur: 'Pocket', annee: 1990 }), book('c', { editeur: 'Folio', annee: 1978 })), [['a', 'c']]);
  assert.deepEqual(groups(book('a', {}, { oeuvre: 'a' }), book('b', {}, { oeuvre: 'a' })), [], 'reliées par vous');
  const code = { oeuvre: 'a', ids: { isbn: '9782253004226' } };
  assert.deepEqual(groups(book('a', {}, code), book('b', {}, code)), [['a', 'b']], 'le même code reste un doublon');
});

test('Vérifier en librairie : l\'édition originale reliée prévient aussi', () => {
  const items = [book('vf', { titre: 'Neuromancien', auteurs: ['William Gibson'] }, { oeuvre: 'k' }), book('vo', { titre: 'Neuromancer', auteurs: ['William Gibson'] }, { oeuvre: 'k', possession: 'wishlist' })];
  assert.deepEqual(sameWork(items, { type: 'livre', meta: { titre: 'Neuromancer', auteurs: ['William Gibson'] } }, rayonOfType).map(({ id }) => id).sort(), ['vf', 'vo']);
});

test('Deux appareils relient les deux mêmes volumes, chacun hors de vue de l\'autre : un seul lien, aucun conflit', async () => {
  const home = await household([book('a'), book('b')]);
  const [phone, desk] = [await home.open('telephone'), await home.open('ordinateur')];
  const link = ({ store }, x, y) => store.putItems(linkEditions(store.getItems(), store.getItem(x), store.getItem(y)));
  phone.cut();
  link(phone, 'a', 'b').catch(() => {});
  link(desk, 'b', 'a');
  await settle();
  await phone.reconnect();
  for (const id of ['a', 'b']) assert.deepEqual([home.itemOnServer(id).oeuvre, home.itemOnServer(id).conflits], ['a', undefined]);
});

test('Nature : un disque ne se range pas comme un jeu de rôle, et aucun bloc ne se perd', () => {
  assert.deepEqual(['livre', 'manga', 'jdr', 'jeu', 'bo', 'docu', 'livrejeu'].map((type) => natureOf({ type })), ['texte', 'planches', 'jdr', 'jeu', 'disque', 'film', 'texte']);
  const orders = ['livre', 'bd', 'jdr', 'jeu', 'album', 'film'].map((type) => orderFor({ type }).verso);
  for (const order of orders) assert.deepEqual([...order].sort(), ['ailleurs', 'derive', 'editions', 'liens', 'suite']);
  assert.deepEqual([orderFor({ type: 'album' }).verso[0], orderFor({ type: 'jdr' }).verso[0]], ['editions', 'suite']);
  assert.deepEqual([noticeTitles({ type: 'album' }), noticeTitles({ type: 'jdr' })], [['L\'album', 'Ce pressage'], ['Le jeu', 'Cet ouvrage']]);
  assert.deepEqual(Object.keys(sortRows({ type: 'jdr' }, { Catégorie: 1, 'Auteur(s)': 1, Genre: 1, Gamme: 1, 'Système de jeu': 1 })), ['Catégorie', 'Gamme', 'Système de jeu', 'Auteur(s)', 'Genre']);
});

test('Et maintenant ? : une liste, trois cartes au plus, un volume une seule fois', () => {
  const pile = ['a', 'b', 'c', 'd', 'e'].map((id, n) => book(id, { titre: id }, { lecture: { statut: 'pile' }, dates: { ajout: `2026-0${n + 1}-01T00:00:00.000Z` } }));
  const loan = book('m', { titre: 'm' }, { possession: 'emprunte', emprunt: { lieu: 'Médiathèque', depuis: T, retour: '2027-01-05', rendu: null } });
  const items = [...pile, loan];
  const trips = [{ kind: 'reveil', cle: 'a', depuis: T }, { kind: 'tome', cle: 'x', n: 2, depuis: T }];
  const options = { totals: new Map(), kinds: ['collection', 'personnel'], today: T };
  assert.deepEqual(activitiesNow(items, trips, T), ['lire', 'completer']);
  const picks = drawFor('lire', items, () => 0, T);
  const cards = cardsNow('lire', items, { trips, picks, options });
  assert.deepEqual([cards.length, cards[0].cible.item, cards[1].trip], [3, 'm', 0], 'ce qui se rend, puis ce qui est gardé');
  assert.equal(new Set(cards.map(({ cible }) => cible.item)).size, 3);

  const card = cards[2];
  assert.ok(canSwap(card, 'lire', items, { cards, trips, options, today: T }));
  const swapped = swapPick(card.pick, 'lire', items, { picks, cards, random: () => 0, today: T });
  const after = cardsNow('lire', items, { trips, picks: swapped.picks, options });
  assert.deepEqual(after.slice(0, 2).map(({ cible }) => cible.item), ['m', 'a'], 'les autres cartes restent');
  assert.ok(after[2].cible.item !== card.cible.item);
  assert.ok(swapped.passed.has(card.pick));
});

test('Expéditions : un tome qui manque est toujours dans la liste, quel que soit le tirage', () => {
  const tome = (n) => book(`t${n}`, { titre: `Tome ${n}`, serie: 'Les Cités', tome: String(n) }, { type: 'bd', lecture: { statut: n === 1 ? 'lu' : null } });
  const items = [tome(1), tome(2), tome(4), ...['a', 'b'].map((id) => book(id, { titre: id, genre: `Genre ${id}` }, { lecture: { statut: 'pile' } }))];
  for (const at of [0, 0.3, 0.6, 0.99]) assert.ok(settleTrips(null, items, { kinds: ['collection', 'personnel'], random: () => at, today: T }).entry.liste.some(({ kind }) => kind === 'tome'));
});

test('Tableur : une colonne par rôle, et « Nom (rôle) »', () => {
  const { headers, rows } = parseCsv('Titre;Auteur;Traducteur;Illustrateur;Contributeurs\nNeuromancien;William Gibson;Laurent Queyssi;Josan Gonzalez;"Gérard Klein (préfacier) ; Mystère (chef)"');
  const mapping = guessMapping(headers);
  assert.deepEqual(mapping, ['titre', 'auteurs', 'traducteur', 'illustrateur', 'autres']);
  const { items: [item], skipped } = rowsToItems(rows, mapping, { date: T });
  assert.deepEqual(skipped, []);
  assert.deepEqual(item.meta.auteurs, ['William Gibson']);
  assert.deepEqual(contributionsOf(item).map(({ nom, role }) => `${nom}/${role}`).sort(), ['Gérard Klein/prefacier', 'Josan Gonzalez/illustrateur', 'Laurent Queyssi/traducteur', 'William Gibson/auteur']);
  assert.match(item.manuel.notes, /Mystère \(chef\)/, 'un rôle inconnu n\'est ni deviné ni perdu');
  assert.deepEqual(item.sources[0].champs, ['titre', 'auteurs', 'contributions']);
});

test('Tableur : scénariste et dessinateur sont les auteurs d\'une bande dessinée', () => {
  const { headers, rows } = parseCsv('Titre;Type;Scénariste;Dessinateur\nLe Combat ordinaire;BD;Manu Larcenet;Manu Larcenet\nBlacksad;BD;Juan Díaz Canales;Juanjo Guarnido');
  const { items } = rowsToItems(rows, guessMapping(headers), { date: T });
  assert.deepEqual(items.map(({ meta }) => meta.auteurs), [['Manu Larcenet'], ['Juan Díaz Canales', 'Juanjo Guarnido']]);
  assert.deepEqual(contributionsOf(items[1]).map(({ role }) => role), ['scenariste', 'dessinateur']);
});

test('Magasin : js/store.js reste la seule porte, sous mille lignes', async () => {
  const root = new URL('../js/', import.meta.url);
  assert.ok((await readFile(new URL('store.js', root), 'utf8')).split('\n').length < 1000);
  for (const file of await readdir(root, { recursive: true })) {
    if (!file.endsWith('.js') || file === 'store.js' || file.startsWith('store/')) continue;
    assert.doesNotMatch(await readFile(new URL(file, root), 'utf8'), /from '[^']*\/store\/[^']+'/, file);
  }
});
