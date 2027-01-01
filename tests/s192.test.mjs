// S192 : deux appareils qui ne s'écrasent plus, une mise à jour entière ou rien, une sauvegarde complète.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';
import { household, settle, volume } from './outils/appareils.mjs';
import { createBackup, parseBackup } from '../js/backup.js';
import { cleanReaders, readersPatch } from '../js/readers.js';
import { setReadingStatus } from '../js/reading.js';
import { trophiesPatch } from '../js/trophies.js';

const DAY = '2027-01-01';
const pair = async (items = [volume('v1')]) => {
  const home = await household(items);
  return { home, phone: await home.open('telephone'), desk: await home.open('ordinateur'), setting: (name) => home.server.documents.get(`users/moi/settings/${name}`) };
};
const names = ({ store }) => store.getReaders().personnes.map(({ nom }) => nom).sort();

test('Une personne ajoutée sur chaque appareil : les deux restent', async () => {
  const { phone, desk } = await pair();
  phone.cut();
  phone.store.addReader('Léa');
  desk.store.addReader('Max');
  await settle();
  assert.deepEqual(names(phone), ['Léa'], 'affichée aussitôt, hors ligne');
  await phone.reconnect();
  assert.deepEqual([names(phone), names(desk)], [['Léa', 'Max'], ['Léa', 'Max']]);
});

test('Renommer ici, ajouter et attribuer là ; puis retirer', async () => {
  const { phone, desk, setting } = await pair();
  const lea = phone.store.addReader('Léa');
  await settle();
  phone.cut();
  phone.store.renameReader(lea, 'Léa-Rose');
  desk.store.addReader('Max');
  desk.store.setLibraryReader('moi', lea);
  await settle();
  await phone.reconnect();
  assert.deepEqual(names(desk), ['Léa-Rose', 'Max']);
  assert.equal(phone.store.getLibraryReader('moi').nom, 'Léa-Rose');
  desk.store.setLibraryReader('moi', '');
  desk.store.removeReader(lea);
  await settle();
  assert.deepEqual(names(phone), ['Max']);
  assert.deepEqual(setting('lecteurs').parBibliotheque, {});
});

test('Renommée des deux côtés : une seule personne, qui se retire en entier', async () => {
  const { phone, desk, setting } = await pair();
  const lea = phone.store.addReader('Léa');
  await settle();
  phone.cut();
  phone.store.renameReader(lea, 'Léa B.');
  desk.store.renameReader(lea, 'Léa C.');
  await settle();
  await phone.reconnect();
  assert.equal(names(phone).length, 1);
  assert.deepEqual(names(phone), names(desk));
  desk.store.removeReader(lea);
  await settle();
  assert.deepEqual(setting('lecteurs').personnes, []);
});

test('Un trophée gagné sur chaque appareil : les deux restent, avec leur jour ; un palier annulé se retire seul', async () => {
  const { phone, desk, setting } = await pair();
  phone.store.saveTrophies({ obtenus: { rayons: { niveau: 1, date: null } }, ceremonie: true });
  await settle();
  const rayons = phone.store.getTrophies().obtenus.rayons;
  phone.cut();
  phone.store.saveTrophies({ obtenus: { rayons, lecteur: { niveau: 1, date: '2026-12-30' } }, ceremonie: true });
  desk.store.saveTrophies({ obtenus: { rayons, passeur: { niveau: 1, date: '2026-12-31' } }, ceremonie: true });
  await settle();
  await phone.reconnect();
  assert.deepEqual(Object.keys(setting('trophees').obtenus).sort(), ['lecteur', 'passeur', 'rayons']);
  assert.equal(desk.store.getTrophies().obtenus.lecteur.date, '2026-12-30');
  desk.store.saveTrophies({ obtenus: { rayons, passeur: { niveau: 1, date: '2026-12-31' } }, ceremonie: true });
  await settle();
  assert.deepEqual(Object.keys(phone.store.getTrophies().obtenus).sort(), ['passeur', 'rayons']);
  assert.deepEqual(trophiesPatch({ obtenus: { rayons: { date: null, niveau: 1 } }, ceremonie: true }, { ceremonie: true, obtenus: { rayons: { niveau: 1, date: null } } }), { obtenus: {} }, 'l\'ordre des champs ne compte pas');
});

test('Un rayon retiré du partage ici ne revient pas quand l\'autre appareil en montre un autre', async () => {
  const { phone, desk, setting } = await pair();
  phone.store.saveSharing({ salles: ['livres', 'bd'], envies: false });
  await settle();
  const [first, second] = phone.store.getSharing().salles;
  assert.ok(first && second, 'deux rayons connus');
  phone.cut();
  phone.store.saveSharing({ salles: [second], envies: false });
  desk.store.saveSharing({ salles: [first, second], envies: true });
  await settle();
  await phone.reconnect();
  for (const { store } of [phone, desk]) assert.deepEqual(store.getSharing(), { salles: [second], envies: true });
  assert.deepEqual(Object.keys(setting('cercle').partages), ['moi']);
});

test('Personnes : rien à écrire quand rien ne change', () => {
  const readers = cleanReaders({ personnes: [{ id: 'pabcd', nom: 'Léa' }], parBibliotheque: { moi: 'pabcd' } });
  assert.deepEqual(readersPatch(readers, readers, readers.personnes), { retires: [], ajoutes: [], parBibliotheque: {} });
});

/** sw.js, avec un réseau qui lâche après un nombre de demandes. */
async function worker({ old, allowed, flaky = false }) {
  const stores = new Map([[old, new Map([['js/store.js', 'ancien']])]]);
  const listeners = {};
  let asked = 0;
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const held = stores.get(name);
    return {
      add: async ({ url }) => { asked += 1; if (asked > allowed || (flaky && asked === 5)) throw new Error('réseau coupé'); held.set(url, 'neuf'); },
      match: async (request) => held.get(request.url ?? request), put: async (request, response) => { held.set(request.url ?? request, response); },
    };
  };
  const context = vm.createContext({
    URL, Map, Set, Promise, Error, setTimeout, Request: class { constructor(url) { this.url = url; } },
    fetch: async () => ({ ok: true, clone: () => 'page neuve' }),
    caches: { open, keys: async () => [...stores.keys()], delete: async (name) => stores.delete(name) },
    self: { addEventListener: (name, handler) => { listeners[name] = handler; }, skipWaiting: async () => {}, clients: { claim: async () => {} }, registration: { scope: 'https://x.example/app/' }, location: { origin: 'https://x.example' } },
  });
  vm.runInContext(await readFile(new URL('../sw.js', import.meta.url), 'utf8'), context);
  const fire = (name) => { let work; listeners[name]({ waitUntil: (promise) => { work = promise; } }); return work; };
  const load = async (path) => { let answer; listeners.fetch({ request: { method: 'GET', url: `https://x.example/app/${path}`, mode: 'cors' }, clientId: 'x', respondWith: (promise) => { answer = promise; } }); return answer; };
  return { stores, fire, load };
}

test('Mise à jour coupée : refusée, l\'ancienne copie reste entière', async () => {
  const { stores, fire } = await worker({ old: 'bibliotheque-1.0.0', allowed: 120 });
  await assert.rejects(fire('install'), /réseau coupé/);
  assert.equal(stores.get('bibliotheque-1.0.0').get('js/store.js'), 'ancien');
});

test('Mise à jour entière, même après un raté : elle remplace l\'ancienne', async () => {
  const { stores, fire } = await worker({ old: 'bibliotheque-1.0.0', allowed: Infinity, flaky: true });
  await fire('install');
  await fire('activate');
  const [name, ...others] = [...stores.keys()];
  assert.equal(others.length, 0);
  assert.ok(stores.get(name).has('js/store.js') && stores.get(name).has('js/volume-link.js'));
});

test('Une page lue en ligne ne glisse pas un fichier neuf dans la copie', async () => {
  const { stores, load } = await worker({ old: 'bibliotheque-1.0.0', allowed: Infinity });
  await load('js/store.js');
  assert.ok([...stores.values()].every((held) => ![...held.values()].includes('page neuve')));
});

test('Sauvegarde, puis restauration sur un compte neuf : ex-libris, partage, lectures sans fiche, bibliothèque d\'une personne', async () => {
  const { home, phone } = await pair([volume('v1'), volume('v2'), volume('v3')]);
  const { store } = phone;
  const lea = store.addReader('Léa');
  store.saveReading(setReadingStatus(store.getItem('v2'), 'lu', DAY));
  await settle();
  const reading = home.readingOnServer('v2');
  home.server.documents.set('users/moi/lectures/quittee__q1', { ...reading, bibliotheque: 'quittee', item: 'q1' });
  home.server.documents.delete('libraries/moi/items/v2'); // supprimé par quelqu'un d'autre : la lecture reste
  await phone.reconnect();
  store.setLibraryReader('moi', lea);
  await store.saveProfile({ nom: 'Camille', motif: 'livre', couleur: 2, devise: 'Lire encore' });
  store.saveSharing({ salles: ['livres'], envies: true });
  await settle();
  const text = createBackup(store.getItems(), store.getSettings(), {}, { id: 'moi', nom: 'Chez moi' }, store.getPersonalData());
  const backup = parseBackup(text);
  assert.deepEqual([backup.profil.devise, backup.partage, backup.lecteur], ['Lire encore', store.getSharing(), lea]);
  assert.deepEqual(backup.lecturesSansVolume.map(({ bibliotheque, item }) => `${bibliotheque}/${item}`).sort(), ['moi/v2', 'quittee/q1']);

  const user = { uid: 'neuf', displayName: 'Autre', email: 'neuf@exemple.fr' };
  const other = await household([], { user });
  const fresh = (await other.open('ordinateur')).store;
  await settle();
  const strays = backup.lecturesSansVolume.map((record) => (record.bibliotheque === 'moi' ? { ...record, bibliotheque: 'neuf' } : record));
  await fresh.restoreBackup({ ...backup, lecturesSansVolume: strays, lecteur: backup.lecteur });
  const { repris, undo } = await fresh.restoreIdentity(backup, { same: false, empty: true });
  await settle();
  assert.deepEqual(repris, ['votre ex-libris', 'ce que la bibliothèque montre à vos amis']);
  assert.deepEqual([fresh.getProfile().nom, fresh.getProfile().devise, fresh.getSharing(), fresh.getLibraryReader().nom], ['Camille', 'Lire encore', store.getSharing(), 'Léa']);
  assert.equal(other.server.documents.get('users/neuf/lectures/neuf__v2').lecture.statut, 'lu');
  assert.equal(other.server.documents.get('users/neuf/lectures/quittee__q1').lecture.statut, 'lu');
  assert.deepEqual((await fresh.restoreIdentity({ ...backup, profil: { ...backup.profil, devise: 'Autre' } }, { same: true, empty: true })).repris, [], 'ce qui est choisi ici reste');
  await undo();
  await settle();
  assert.equal(other.server.documents.has('users/neuf/settings/profil'), false);
  assert.deepEqual([fresh.getSharing(), fresh.getLibraryReader().id], [{ salles: [], envies: false }, '']);
});

test('Un partage ne se rétablit pas dans une autre bibliothèque que des amis verraient', async () => {
  const home = await household([volume('v1')]);
  home.server.documents.set('liens/moi__ami@exemple.fr', { de: 'moi', nom: 'T', exlibris: {}, vers: 'ami@exemple.fr', etat: 'accepte', uid: 'ami', nomVers: 'Ami', exlibrisVers: {}, cree: DAY, maj: DAY });
  const { store } = await home.open('ordinateur');
  await settle();
  assert.equal(store.getCircle().amis.length, 1);
  const partage = { salles: [], envies: true };
  assert.deepEqual((await store.restoreIdentity({ partage }, { same: false })).repris, []);
  assert.equal((await store.restoreIdentity({ partage }, { same: true })).repris.length, 1);
});

test('Une ancienne sauvegarde se lit toujours ; une lecture abîmée est laissée de côté', () => {
  const text = createBackup([volume('v1')], {}, {}, null, {});
  const { profil, exlibris, partage, lecturesSansVolume } = parseBackup(text);
  assert.deepEqual([profil, exlibris, partage, lecturesSansVolume], [null, null, null, []]);
  const broken = { ...JSON.parse(text), lecturesSansVolume: [null, { item: 'a/b' }, { item: 'x', bibliotheque: 'moi', lecture: { statut: 'nimporte' }, volume: { type: 'livre', titre: 'X' } }] };
  assert.deepEqual(parseBackup(JSON.stringify(broken)).lecturesSansVolume, []);
});
