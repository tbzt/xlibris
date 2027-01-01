import test from 'node:test';
import assert from 'node:assert/strict';
import { household, settle, volume } from './outils/appareils.mjs';
import { alreadyHere } from '../js/already.js';
import { CATEGORY_LABELS } from '../js/catalog.js';
import { itemsToCsv } from '../js/spreadsheet-export.js';
import { guessMapping, parseCsv, rowsToItems } from '../js/spreadsheet.js';
import { changedSince } from '../js/removals.js';
import { keepCopy } from '../js/keep-copy.js';

const spaced = (lines) => lines.map((line) => line.replace(/\u00a0/g, ' '));
const book = (id, meta, rest = {}) => ({ ...volume(id), ids: {}, meta: { auteurs: ['Ana Roux'], ...meta }, ...rest });

test('Autour d\'un absent : la série dit sa place, chacun n\'est compté qu\'une fois', () => {
  const items = [
    ...[1, 2, 4].map((tome) => book(`s${tome}`, { titre: `Marées ${tome}`, serie: 'Marées', tome: String(tome) })),
    ...['Aube', 'Brume', 'Cendre', 'Digue'].map((titre) => book(titre, { titre })),
    book('w', { titre: 'Écume' }, { possession: 'wishlist' }),
    book('autre', { titre: 'Zinc', auteurs: ['Ben Sol'] }),
  ];
  assert.deepEqual(spaced(alreadyHere(items, { type: 'livre', meta: { titre: 'Marées 3', serie: 'Marées', tome: '3', auteurs: ['Ana Roux'] } })),
    ['Marées : vous avez les tomes 1, 2, 4. Celui-ci est le tome 3.', 'D\'Ana Roux, vous avez « Aube », « Brume », « Cendre » et 1 autre.']);
  assert.match(alreadyHere(items, { type: 'livre', meta: { titre: 'Autre titre', serie: 'Marées', tome: '2' } })[0], /donc déjà un tome 2/);
  assert.deepEqual(alreadyHere(items, { type: 'livre', meta: { titre: 'Seul', auteurs: ['Inconnue'] } }), []);
  assert.deepEqual(alreadyHere(items, { type: 'livre', meta: { titre: 'Sans rien' } }), []);
});

test('Autour d\'un absent : la gamme d\'un jeu de rôle', () => {
  const items = [book('g1', { titre: 'Livre de base', gamme: 'Les Brumes' }, { type: 'jdr' }), book('g2', { titre: 'Écran', gamme: 'Brumes' }, { type: 'jdr' })];
  assert.deepEqual(spaced(alreadyHere(items, { type: 'jdr', meta: { titre: 'Campagne', gamme: 'Les Brumes', auteurs: ['Ana Roux'] } })), ['Gamme Les Brumes : vous avez « Écran » et « Livre de base ».']);
});

test('Tableur : exporté puis importé, un volume garde ce que les colonnes portent', () => {
  const full = {
    ...volume('a'), supports: ['papier', 'pdf'], resume: 'Ligne un ;\n« deux », "trois"', etiquettes: ['signé', 'à relire'], univers: { valeur: 'Brume', deduit: false },
    meta: { titre: '=Somme(1)', sousTitre: 'Essai', auteurs: ['Ana Roux', 'Ben Sol'], contributions: [{ nom: 'Cy Lune', role: 'traducteur' }, { nom: 'Di Mer', role: 'lettreur' }], editeur: 'La Volte', annee: 2004, genre: 'Fantasy', edition: 'Poche', serie: 'Marées', tome: '3', pages: 300, langue: 'fr', collection: 'Rouge' },
    manuel: { emplacement: 'Salon', prixPaye: 12.5, dateAchat: '2026-03-02', arrivee: '2026-03', notes: '- une note' },
    avis: { note: 4, texte: 'Bien' }, lecture: { statut: 'lu', debut: '2026-04-01', fin: '2026-04-09' },
  };
  const csv = itemsToCsv([full]);
  assert.ok(csv.startsWith('\ufeff') && csv.includes('"\'=Somme(1)"') === false && csv.includes('\'=Somme(1)'), 'une formule reste du texte');
  const { headers, rows } = parseCsv(csv);
  const mapping = guessMapping(headers);
  assert.deepEqual(headers.filter((_, index) => !mapping[index]), ['Prêté à', 'Fiche créée le']);
  const { items: [back], skipped } = rowsToItems(rows, mapping, { type: 'bd', possession: 'wishlist', date: '2027-01-01' });
  assert.deepEqual(skipped, []);
  for (const field of ['type', 'possession', 'supports', 'resume', 'etiquettes', 'univers', 'avis', 'lecture', 'manuel', 'ids']) assert.deepEqual(back[field], full[field], field);
  assert.deepEqual(back.meta, full.meta);
});

test('Tableur : chaque catégorie et chaque possession se relisent', () => {
  for (const type of Object.keys(CATEGORY_LABELS)) {
    const { headers, rows } = parseCsv(itemsToCsv([{ ...volume('a'), type, possession: 'attendu' }]));
    const { items: [back] } = rowsToItems(rows, guessMapping(headers), { date: '2027-01-01' });
    assert.deepEqual([back.type, back.possession], [type, 'attendu']);
  }
});

test('Tableur : « Date Read » d\'un export Goodreads n\'est plus perdue', () => {
  const { headers, rows } = parseCsv('Title,Author,Date Read,Exclusive Shelf\nAube,Ana Roux,2024/05/06,read\n');
  assert.deepEqual(rowsToItems(rows, guessMapping(headers), { date: '2027-01-01' }).items[0].lecture, { statut: 'lu', debut: null, fin: '2024-05-06' });
});

// --- Suppression hors ligne : deux appareils ---
const pair = async (items, options) => { const home = await household(items, options); return { home, phone: await home.open('telephone'), desk: await home.open('ordinateur') }; };
const offline = (device) => { device.cut(); device.store.getItems(); };
const shown = ({ store }) => store.getItems().map(({ id }) => id).sort();

test('Supprimé hors ligne, avis écrit ailleurs : il revient avec son avis, et la question se pose', async () => {
  const { home, phone, desk } = await pair([volume('v1'), volume('v2')]);
  offline(phone);
  await settle();
  phone.store.deleteItem('v1');
  assert.deepEqual(shown(phone), ['v2'], 'caché tout de suite');
  assert.equal(phone.store.getSync().pendingWrites, true, 'la ligne d\'état dit qu\'il reste à envoyer');
  desk.store.saveItem({ ...desk.store.getItem('v1'), avis: { note: 5, texte: 'Long avis' } });
  await settle();
  await phone.reconnect();
  await settle(60);
  assert.equal(home.readingOnServer('v1').avis.texte, 'Long avis');
  assert.deepEqual(shown(phone), ['v1', 'v2']);
  const [question] = phone.store.getDisputedRemovals();
  assert.ok(question.change.champs.some((path) => path.startsWith('avis')));
  assert.match(question.change.par, /^ordinateur-/);
  phone.store.keepDisputed(question);
  assert.deepEqual(phone.store.getDisputedRemovals(), []);
  assert.ok(home.itemOnServer('v1'));
});

test('Supprimé hors ligne, modifié ailleurs, « quand même » : il disparaît partout', async () => {
  const { home, phone, desk } = await pair([volume('v1'), volume('v2')]);
  offline(phone);
  await settle();
  phone.store.deleteItem('v1');
  desk.store.saveItem({ ...desk.store.getItem('v1'), etiquettes: ['signé'] });
  await settle();
  await phone.reconnect();
  await settle(60);
  assert.equal(phone.store.getDisputedRemovals().length, 1);
  phone.store.deleteItem('v1');
  await settle(60);
  assert.equal(home.itemOnServer('v1'), undefined);
  assert.deepEqual([shown(phone), shown(desk), phone.store.getDisputedRemovals()], [['v2'], ['v2'], []]);
});

test('Supprimé hors ligne, inchangé ailleurs, après un geste d\'ici : supprimé au retour, sans question', async () => {
  const { home, phone, desk } = await pair([volume('v1'), volume('v2')]);
  offline(phone);
  await settle();
  phone.store.saveItem({ ...phone.store.getItem('v1'), etiquettes: ['ici'], lecture: { statut: 'lu', debut: null, fin: null } });
  phone.store.deleteItem('v1');
  await settle();
  await phone.reconnect();
  await settle(60);
  assert.deepEqual([home.itemOnServer('v1'), home.readingOnServer('v1')], [undefined, undefined]);
  assert.deepEqual([shown(phone), shown(desk), phone.store.getDisputedRemovals()], [['v2'], ['v2'], []]);
  assert.equal(phone.store.getSync().pendingWrites, false);
});

test('Supprimé hors ligne puis annulé : rien ne part ; annulé après le retour du réseau : il renaît', async () => {
  const { home, phone } = await pair([volume('v1', { etiquettes: ['signé'] }), volume('v2')]);
  offline(phone);
  await settle();
  const item = phone.store.getItem('v1');
  phone.store.deleteItem('v1');
  phone.store.restoreItem(item);
  assert.deepEqual(shown(phone), ['v1', 'v2']);
  await phone.reconnect();
  await settle(60);
  assert.ok(home.itemOnServer('v1'));
  phone.cut();
  await settle();
  phone.store.deleteItem('v1');
  await phone.reconnect();
  await settle(60);
  assert.equal(home.itemOnServer('v1'), undefined);
  phone.store.restoreItem(item);
  await settle(60);
  assert.deepEqual(home.itemOnServer('v1').etiquettes, ['signé']);
});

test('Parti hors ligne, modifié ailleurs : gardé, son souvenir de départ s\'efface', async () => {
  const { home, phone, desk } = await pair([volume('v1'), volume('v2')]);
  offline(phone);
  await settle();
  phone.store.departItems([phone.store.getItem('v1')], { comment: 'donne', a: 'Max', le: '2027-01-01' });
  desk.store.saveItem({ ...desk.store.getItem('v1'), etiquettes: ['signé'] });
  await settle();
  await phone.reconnect();
  await settle(60);
  const [question] = phone.store.getDisputedRemovals();
  assert.ok(question.depart);
  phone.store.keepDisputed(question);
  await settle(60);
  assert.deepEqual([phone.store.getDepartures().length, Boolean(home.itemOnServer('v1'))], [0, true]);
});

test('Une application fermée avant le retour du réseau garde sa suppression', async () => {
  const { home, phone } = await pair([volume('v1'), volume('v2')]);
  offline(phone);
  await settle();
  phone.store.deleteItem('v1');
  const again = await home.open('tablette').catch((error) => error); // même stockage : ce que l'appareil retrouverait en rouvrant
  await settle(60);
  assert.ok(again instanceof Error || !again.store.getItem('v1'));
  assert.equal(home.itemOnServer('v1'), undefined);
});

test('changedSince : une réunion de révisions n\'est le geste de personne ; une lecture apparue en est un', () => {
  assert.equal(changedSince([{ vus: ['a'], data: { revisions: [{ id: 'a' }, { id: 'r', par: 'reunion' }] } }, { vus: null, data: undefined }]), null);
  assert.ok(changedSince([{ vus: [], data: {} }, { vus: null, data: { avis: {} } }]));
});

test('Copie hors ligne : demandée une fois, jamais bloquante', async () => {
  let asked = 0;
  assert.equal(await keepCopy({ persisted: async () => true, persist: async () => { asked += 1; } }), true);
  assert.equal(asked, 0);
  assert.equal(await keepCopy({ persisted: async () => false, persist: async () => true }), true);
  assert.equal(await keepCopy(undefined), null);
  assert.equal(await keepCopy({ persisted: async () => { throw new Error('non'); } }), null);
});
