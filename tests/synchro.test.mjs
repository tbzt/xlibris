// Deux appareils, un compte (S129) : le vrai js/store.js, chargé deux fois, sur un double de Firebase dont on coupe le réseau.
// Chaque essai rejoue une perte plausible ; les six premiers perdaient une donnée sans rien dire avant la 1.110.0.
import { applyBulk } from '../js/bulk.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { household, settle, volume } from './outils/appareils.mjs';
import { applyEdit, giveBack, lend, withReview } from '../js/item-edit.js';
import { withText, withoutText } from '../js/texts.js';
import { addPlay } from '../js/play.js';
import { conflictsOf, headsOf } from '../js/revision.js';
import { setReadingStatus } from '../js/reading.js';
import { shownTraits, withName, withTraits, withoutTrait, withPearl } from '../js/guardian.js';

const DAY = '2026-12-27';
const pair = async (items, options) => {
  const home = await household(items, options);
  return { home, phone: await home.open('telephone'), desk: await home.open('ordinateur') };
};
const edit = ({ store }, id, values) => store.saveItem(applyEdit(store.getItem(id), values, DAY));

test('Un prêt noté sur l\'ordinateur survit au retour d\'un téléphone qui ne le connaissait pas', async () => {
  const { home, phone, desk } = await pair([volume('v1')]);
  phone.cut();
  edit(phone, 'v1', { emplacement: 'Salon' });
  desk.store.saveItem(lend(desk.store.getItem('v1'), 'Julien', DAY));
  await settle();
  await phone.reconnect();
  const kept = home.itemOnServer('v1');
  assert.equal(kept.prets[0].a, 'Julien');
  assert.equal(kept.manuel.emplacement, 'Salon');
  for (const { store } of [phone, desk]) {
    assert.equal(store.getItem('v1').prets[0].a, 'Julien');
    assert.equal(store.getItem('v1').manuel.emplacement, 'Salon');
    assert.deepEqual(conflictsOf(store.getItem('v1')), []);
  }
  assert.equal(headsOf(kept.revisions).length, 1, 'les deux branches sont réunies');
});

test('Deux corrections simultanées gardent toutes deux leur provenance « manuel »', async () => {
  const { home, phone, desk } = await pair([volume('v1')]);
  phone.cut();
  edit(phone, 'v1', { titre: 'La Horde du contrevent' });
  edit(desk, 'v1', { annee: '2005' });
  await settle();
  await phone.reconnect();
  const { meta, sources } = home.itemOnServer('v1');
  assert.deepEqual([meta.titre, meta.annee], ['La Horde du contrevent', 2005]);
  assert.deepEqual(sources.find(({ nom }) => nom === 'manuel').champs.sort(), ['annee', 'titre'], 'sans quoi une recherche de fond pourrait reprendre la valeur corrigée');
});

test('Deux parties notées le même soir sur deux appareils sont toutes deux au carnet', async () => {
  const { home, phone, desk } = await pair([volume('j1', { type: 'jdr', jdr: {} })]);
  phone.cut();
  phone.store.saveReading(addPlay(phone.store.getItem('j1'), { date: DAY, role: 'mene', avec: 'Léa', souvenir: 'Le dragon' }));
  desk.store.saveReading(addPlay(desk.store.getItem('j1'), { date: '2026-12-20', role: 'joue', avec: 'Max', souvenir: '' }));
  await settle();
  await phone.reconnect();
  assert.deepEqual(home.readingOnServer('j1').parties.map(({ avec }) => avec).sort(), ['Léa', 'Max']);
  assert.equal(phone.store.getItem('j1').jdr.parties.length, 2);
});

test('Un avis et un statut écrits chacun de son côté restent', async () => {
  const { home, phone, desk } = await pair([volume('v1')]);
  phone.cut();
  phone.store.saveReading(withReview(phone.store.getItem('v1'), { note: 5, texte: 'Le vent.' }));
  desk.store.saveReading(setReadingStatus(desk.store.getItem('v1'), 'lu', DAY));
  await settle();
  await phone.reconnect();
  const kept = home.readingOnServer('v1');
  assert.deepEqual([kept.lecture.statut, kept.avis.note, kept.item, kept.bibliotheque], ['lu', 5, 'v1', 'moi']);
});

test('Une fiche restée ouverte n\'écrase pas ce qu\'un autre appareil vient d\'y changer, même en ligne', async () => {
  const { home, phone, desk } = await pair([volume('v1')]);
  const opened = phone.store.getItem('v1'); // formulaire « Modifier » ouvert
  edit(desk, 'v1', { emplacement: 'Bureau' });
  await settle();
  phone.store.saveItem(applyEdit(opened, { notes: 'Dédicacé.' }, DAY));
  await settle();
  assert.deepEqual(home.itemOnServer('v1').manuel, { emplacement: 'Bureau', notes: 'Dédicacé.' });
});

test('« Annuler » ne défait que son propre geste', async () => {
  const { home, phone, desk } = await pair([volume('v1')]);
  const before = phone.store.getItem('v1');
  edit(phone, 'v1', { emplacement: 'Salon' });
  await settle();
  desk.store.saveItem(lend(desk.store.getItem('v1'), 'Julien', DAY));
  await settle();
  phone.store.saveItem(before); // le bandeau « Annuler » remet la fiche d'avant
  await settle();
  const kept = home.itemOnServer('v1');
  assert.equal(kept.manuel?.emplacement, undefined);
  assert.equal(kept.prets[0].a, 'Julien');
});

test('Prêter plusieurs volumes d\'un geste, puis « Annuler » : aucun ne reste prêté (S159)', async () => {
  const { home, phone } = await pair([volume('v1'), volume('v2'), volume('v3')]);
  const { changed } = applyBulk(['v1', 'v2', 'v3'].map((id) => phone.store.getItem(id)), 'lend', { a: 'Ambre' }, DAY);
  phone.store.putItems(changed.map(({ after }) => after));
  await settle();
  assert.equal(home.itemOnServer('v2').prets[0].a, 'Ambre');
  phone.store.putItems(changed.map(({ before }) => before));
  await settle();
  assert.deepEqual(['v1', 'v2', 'v3'].map((id) => home.itemOnServer(id).prets), [undefined, undefined, undefined]);
});

test('Le même champ, deux valeurs : la plus récente s\'affiche, l\'autre attend un choix, puis le conflit est levé partout', async () => {
  const { home, phone, desk } = await pair([volume('v1')]);
  phone.cut();
  edit(phone, 'v1', { titre: 'Titre du téléphone' });
  await settle(5);
  edit(desk, 'v1', { titre: 'Titre de l\'ordinateur' });
  await settle();
  await phone.reconnect();
  const seen = [phone, desk].map(({ store }) => store.getItem('v1'));
  assert.equal(JSON.stringify(seen[0]), JSON.stringify(seen[1]), 'les deux appareils montrent la même chose');
  assert.equal(seen[0].meta.titre, 'Titre de l\'ordinateur');
  const [{ unit, versions }] = conflictsOf(seen[0]);
  assert.equal(unit, 'meta.titre');
  assert.deepEqual(versions.map(({ valeurs }) => valeurs['meta.titre']), ['Titre de l\'ordinateur', 'Titre du téléphone']);
  desk.store.keepVersion(seen[1], 'meta.titre', 1);
  await settle();
  assert.equal(home.itemOnServer('v1').meta.titre, 'Titre du téléphone');
  assert.deepEqual(conflictsOf(phone.store.getItem('v1')), []);
});

test('Acheté ici, envie changée là : possession et souhait viennent du même geste', async () => {
  const wish = volume('v1', { possession: 'wishlist', souhait: { envie: 2 } });
  const { home, phone, desk } = await pair([wish]);
  phone.cut();
  const { souhait, ...rest } = phone.store.getItem('v1');
  phone.store.saveItem({ ...rest, possession: 'possede' });
  await settle(5);
  desk.store.saveItem({ ...desk.store.getItem('v1'), souhait: { envie: 3 } });
  await settle();
  await phone.reconnect();
  const kept = home.itemOnServer('v1');
  assert.ok((kept.possession === 'possede') === (kept.souhait === undefined), 'jamais un volume possédé avec un souhait en cours');
  assert.equal(conflictsOf(kept)[0].unit, 'possession');
});

test('Prêt rendu sur un appareil, nouveau prêt sur l\'autre', async () => {
  const { home, phone, desk } = await pair([volume('v1', { prets: [{ a: 'Julien', depuis: '2026-11-01', rendu: null }] })]);
  phone.cut();
  phone.store.saveItem(giveBack(phone.store.getItem('v1'), DAY));
  desk.store.saveItem({ ...desk.store.getItem('v1'), etiquettes: ['à relire'], prets: [...desk.store.getItem('v1').prets, { a: 'Max', depuis: DAY, rendu: null }] });
  await settle();
  await phone.reconnect();
  assert.deepEqual(home.itemOnServer('v1').prets.map(({ a, rendu }) => [a, rendu]), [['Julien', DAY], ['Max', null]]);
});

test('Volume supprimé ailleurs, modifié ici hors ligne : il revient entier, rien n\'est perdu', async () => {
  const { home, phone, desk } = await pair([volume('v1'), volume('v2')]);
  phone.cut();
  edit(phone, 'v1', { notes: 'Exemplaire de grand-père' });
  edit(phone, 'v2', { notes: 'Autre' });
  desk.store.deleteItem('v1');
  await settle();
  await phone.reconnect();
  assert.equal(home.itemOnServer('v1').meta.titre, 'La Horde du Contrevent');
  assert.equal(home.itemOnServer('v1').manuel.notes, 'Exemplaire de grand-père');
  assert.equal(home.itemOnServer('v2').manuel.notes, 'Autre', 'le refus du premier n\'emporte pas le second');
});

test('S187 : douze prêts hors ligne, un volume supprimé ailleurs, un redémarrage : les onze autres arrivent', async () => {
  const ids = Array.from({ length: 12 }, (_, index) => `v${index + 1}`);
  const { home, phone, desk } = await pair(ids.map((id) => volume(id)));
  phone.cut();
  phone.store.putItems(ids.map((id) => lend(phone.store.getItem(id), 'Julien', DAY)));
  desk.store.deleteItem('v1');
  await settle();
  phone.restart();
  await phone.reconnect();
  await settle();
  assert.deepEqual(ids.filter((id) => home.itemOnServer(id)?.prets?.[0]?.a === 'Julien'), ids.slice(1));
});

test('Trois appareils, gestes en série et retours dans le désordre : tout le monde finit d\'accord', async () => {
  const { home, phone, desk } = await pair([volume('v1')]);
  const tablet = await home.open('tablette');
  phone.cut();
  tablet.cut();
  for (const emplacement of ['A', 'B', 'C']) edit(phone, 'v1', { emplacement });
  edit(tablet, 'v1', { etiquettes: 'cadeau' });
  edit(tablet, 'v1', { notes: 'Tablette' });
  edit(desk, 'v1', { etiquettes: 'signé' });
  await settle();
  await tablet.reconnect();
  await phone.reconnect();
  await settle(60);
  const kept = home.itemOnServer('v1');
  assert.deepEqual([...kept.etiquettes].sort(), ['cadeau', 'signé']);
  assert.deepEqual(kept.manuel, { emplacement: 'C', notes: 'Tablette' });
  assert.equal(headsOf(kept.revisions).length, 1);
  assert.equal(kept.conflits, undefined);
});

test('Les révisions restent peu nombreuses, et ne sortent ni dans les fiches ni dans la sauvegarde', async () => {
  const { home, phone } = await pair([volume('v1')]);
  for (let turn = 0; turn < 30; turn += 1) edit(phone, 'v1', { emplacement: `Rayon ${turn}` });
  await settle(60);
  assert.ok(home.itemOnServer('v1').revisions.length <= 8, String(home.itemOnServer('v1').revisions.length));
  assert.equal(phone.store.getItem('v1').revisions, undefined);
  assert.equal((await phone.store.getLibraryItems('moi'))[0].revisions, undefined);
});

test('Enregistrer sans rien changer n\'écrit rien', async () => {
  const { home, phone } = await pair([volume('v1')]);
  const writes = home.server.writes;
  phone.store.saveItem({ ...phone.store.getItem('v1') });
  await settle();
  assert.equal(home.server.writes, writes);
});

test('Supprimer puis « Annuler » rend le volume, sa lecture et de quoi le modifier encore', async () => {
  const { home, phone } = await pair([volume('v1')]);
  phone.store.saveReading(setReadingStatus(phone.store.getItem('v1'), 'lu', DAY));
  await settle();
  const item = phone.store.getItem('v1');
  phone.store.deleteItem('v1');
  await settle();
  phone.store.restoreItem(item);
  await settle();
  assert.equal(home.itemOnServer('v1').meta.titre, item.meta.titre);
  assert.equal(home.readingOnServer('v1').lecture.statut, 'lu');
  edit(phone, 'v1', { notes: 'Revenu' });
  await settle();
  assert.equal(home.itemOnServer('v1').manuel.notes, 'Revenu');
});

test('Restaurer une sauvegarde remet la fiche du fichier, champs en trop compris', async () => {
  const { home, phone } = await pair([volume('v1')]);
  const saved = JSON.parse(JSON.stringify(phone.store.getItems()));
  edit(phone, 'v1', { titre: 'Changé', notes: 'En trop' });
  await settle();
  await phone.store.restoreBackup({ items: saved, lecteur: '' });
  await settle();
  const kept = home.itemOnServer('v1');
  assert.equal(kept.meta.titre, 'La Horde du Contrevent');
  assert.equal(kept.manuel?.notes, undefined);
});

test('Réglages : deux appareils ne s\'effacent pas leurs choix', async () => {
  const { home, phone, desk } = await pair([volume('v1')]);
  phone.store.saveSettings({ ...phone.store.getSettings(), vue: 'mur' });
  await settle();
  phone.cut();
  phone.store.saveSettings({ ...phone.store.getSettings(), raccourcis: ['à relire'] });
  desk.store.saveSettings({ ...desk.store.getSettings(), vue: 'liste' });
  await settle();
  await phone.reconnect();
  const kept = home.server.documents.get('users/moi/settings/ui');
  assert.deepEqual([kept.vue, kept.raccourcis], ['liste', ['à relire']]);
});

test('Corriger à la main un champ resté avec deux versions vaut réponse ; « Annuler » rend la question', async () => {
  const { home, phone, desk } = await pair([volume('v1')]);
  phone.cut();
  edit(phone, 'v1', { titre: 'La Horde (téléphone)' });
  edit(desk, 'v1', { titre: 'La Horde (ordinateur)' });
  await settle();
  await phone.reconnect();
  assert.equal(conflictsOf(desk.store.getItem('v1')).length, 1);
  const before = desk.store.getItem('v1');
  edit(desk, 'v1', { emplacement: 'Salon' });
  await settle();
  assert.equal(conflictsOf(phone.store.getItem('v1')).length, 1, 'un autre champ ne répond pas à la question');
  edit(desk, 'v1', { titre: 'La Horde du Contrevent, édition 2015' });
  await settle();
  assert.equal(home.itemOnServer('v1').conflits, undefined);
  assert.equal(home.itemOnServer('v1').meta.titre, 'La Horde du Contrevent, édition 2015');
  desk.store.saveItem(before);
  await settle();
  assert.equal(conflictsOf(home.itemOnServer('v1')).length, 1);
});

test('Un départ, une phrase et une arrivée notés hors ligne ne s\'effacent pas d\'un appareil à l\'autre (S141 à S143)', async () => {
  const { home, phone, desk } = await pair([volume('v1'), volume('v2')]);
  const { phraseOn } = await import('../js/phrases.js');
  const say = ({ store }, cle, texte) => store.savePhrase(null, phraseOn({ cle, rang: 0, sur: 1, repere: null, date: DAY, titre: 'Un fait' }, texte, { bibliotheque: 'moi', lecteur: '', now: `${DAY}T10:00:00.000Z` }));
  phone.cut();
  phone.store.departItems([phone.store.getItem('v1')], { comment: 'donne', a: 'Sam', le: DAY });
  say(phone, 'lecture~v2', 'Lu au téléphone.');
  say(desk, 'arrivee~v2', 'Écrit au bureau.');
  desk.store.saveItem({ ...desk.store.getItem('v2'), manuel: { ...desk.store.getItem('v2').manuel, arrivee: '2008' } });
  await settle();
  assert.equal(phone.store.getItems().some(({ id }) => id === 'v1'), false, 'parti aussitôt, même hors ligne');
  await phone.reconnect();
  assert.equal(home.itemOnServer('v1'), undefined);
  assert.equal(home.itemOnServer('v2').manuel.arrivee, '2008');
  for (const { store } of [phone, desk]) {
    assert.deepEqual(store.getDepartures().map(({ volume: id, a }) => [id, a]), [['v1', 'Sam']]);
    assert.equal(store.getPhrases().length, 2);
  }
});

test('Annuler un départ rend le volume et sa lecture (S143)', async () => {
  const { home, phone, desk } = await pair([volume('v1')], { readings: { v1: { bibliotheque: 'moi', item: 'v1', lecture: { statut: 'lu', debut: '2026-12-02', fin: '2026-12-10' } } } });
  const before = phone.store.getItem('v1');
  const ids = phone.store.departItems([before], { comment: 'vendu', le: DAY });
  await settle();
  assert.equal(desk.store.getDepartedReadings()[0].lecture.fin, '2026-12-10', 'la lecture compte encore');
  phone.store.undoDepartures(ids, [before], [null]);
  await settle();
  assert.equal(home.itemOnServer('v1').meta.titre, 'La Horde du Contrevent');
  assert.equal(home.readingOnServer('v1').lecture.fin, '2026-12-10');
  assert.equal(desk.store.getDepartures().length, 0);
});

test('Le gardien : deux coiffes gagnées hors ligne restent, la plus ancienne se montre ; le nom donné ailleurs aussi', async () => {
  const { home, phone, desk } = await pair([volume('v1')]);
  await desk.store.saveGuardian({ suivi: '2027-01-01', traits: { objet: { livres: null } } });
  await settle();
  phone.cut();
  phone.store.saveGuardian(withTraits(phone.store.getGuardian(), [{ place: 'coiffe', motif: 'dragon' }], '2027-02-01'));
  desk.store.saveGuardian(withName(withTraits(desk.store.getGuardian(), [{ place: 'coiffe', motif: 'fusee' }], '2027-02-03'), 'Orbis', '2027-02-03'));
  await settle();
  await phone.reconnect();
  for (const { store } of [phone, desk]) {
    const kept = store.getGuardian();
    assert.deepEqual(shownTraits(kept), { coiffe: { motif: 'dragon', date: '2027-02-01' }, objet: { motif: 'livres', date: null }, ailes: null });
    assert.equal(kept.nom, 'Orbis');
  }
  desk.store.saveGuardian(withoutTrait(desk.store.getGuardian(), { place: 'coiffe', motif: 'dragon' }));
  await settle();
  assert.deepEqual(home.server.documents.get('users/moi/settings/gardien').traits.coiffe, { fusee: '2027-02-03' });
});

test('Le gardien : deux perles gagnées hors ligne restent toutes les deux', async () => {
  const { home, phone, desk } = await pair([volume('v1')]);
  await desk.store.saveGuardian({ suivi: '2027-01-01', traits: { coiffe: { fusee: null } } });
  await settle();
  phone.cut();
  phone.store.saveGuardian(withPearl(phone.store.getGuardian(), 'loupe', '2027-04-01'));
  desk.store.saveGuardian(withPearl(desk.store.getGuardian(), 'dragon', '2027-04-03'));
  await settle();
  await phone.reconnect();
  assert.deepEqual(home.server.documents.get('users/moi/settings/gardien').perles, { loupe: '2027-04-01', dragon: '2027-04-03' });
  assert.deepEqual(Object.keys(phone.store.getGuardian().perles).sort(), ['dragon', 'loupe']);
});

test('Le gardien : en ligne, son absence est confirmée ; celui d\'un autre appareil arrive au retour du réseau', async () => {
  const { phone, desk } = await pair([volume('v1')]);
  assert.equal(phone.store.getGuardian(), null, 'en ligne, le serveur confirme');
  phone.cut();
  await desk.store.saveGuardian({ suivi: '2027-01-01', nom: 'Orbis' });
  await phone.reconnect();
  assert.equal(phone.store.getGuardian().nom, 'Orbis');
});

test('Magazines (S170) : deux numéros ajoutés hors ligne et leurs fiches de titre arrivent des deux côtés ; un code ajouté ailleurs reste', async () => {
  const { home, phone, desk } = await pair([volume('v1')]);
  const issue = (tome) => ({ type: 'magazine', possession: 'possede', supports: ['papier'], ids: {}, meta: { titre: `Spirou n° ${tome}`, serie: 'Spirou', tome }, lecture: { statut: null }, sources: [] });
  phone.cut();
  phone.store.addItem(issue('4000'));
  phone.store.savePeriodical('spirou', { nom: 'Spirou', issn: '0771-8071', date: '2026-12-31' });
  desk.store.addItem(issue('4001-4002'));
  desk.store.savePeriodical('spirou', { nom: 'Spirou', codes: ['15488'], date: '2026-12-31' });
  desk.store.savePeriodical('okapi', { nom: 'Okapi', codes: [], date: '2026-12-31' });
  await settle();
  await phone.reconnect();
  await settle();
  const tomes = (store) => store.getItems().filter(({ type }) => type === 'magazine').map(({ meta }) => meta.tome).sort();
  assert.deepEqual([tomes(phone.store), tomes(desk.store)], [['4000', '4001-4002'], ['4000', '4001-4002']]);
  const saved = home.server.documents.get('users/moi/periodiques/spirou');
  assert.deepEqual([saved.issn, saved.codes], ['0771-8071', ['15488']]);
  assert.deepEqual([...phone.store.getPeriodicals().keys()].sort(), ['okapi', 'spirou']);
  assert.deepEqual(Object.keys(phone.store.getPersonalData().periodiques).sort(), ['okapi', 'spirou']);
});

test('Code de presse (S171) : deux codes du même titre appris hors ligne restent ; deux numéros au même prix ne s\'écrasent pas dans la file', async () => {
  const { home, phone, desk } = await pair([volume('v1')]);
  const entry = (extension) => ({ code: `3781548805957-${extension}`, ean: '3781548805957', extension, kind: 'periodique', bibliotheque: 'moi', ajoute: '2026-12-31', statut: 'inconnu', essais: 0 });
  phone.cut();
  phone.store.savePeriodical('svd', { nom: 'S&V Découvertes', codes: ['37815488'], extension: 'numero', date: '2026-12-31' });
  phone.store.putBurstEntry(entry('03370'));
  desk.store.savePeriodical('svd', { nom: 'S&V Découvertes', codes: ['37915488'], date: '2026-12-31' });
  desk.store.putBurstEntry(entry('03380'));
  await settle();
  await phone.reconnect();
  await settle();
  const saved = home.server.documents.get('users/moi/periodiques/svd');
  assert.deepEqual([[...saved.codes].sort(), saved.extension], [['37815488', '37915488'], 'numero']);
  for (const { store } of [phone, desk]) {
    assert.deepEqual([...store.getPeriodicals().get('svd').codes].sort(), ['37815488', '37915488']);
    assert.deepEqual(store.getBurst().map(({ extension }) => extension).sort(), ['03370', '03380']);
  }
});

test('S172 : deux textes gardés sur deux appareils restent tous les deux ; en corriger un n\'écrit que lui', async () => {
  const { home, phone, desk } = await pair([volume('v1')]);
  phone.cut();
  const add = ({ store }, id, texte) => store.saveItem(withText(store.getItem('v1'), { id, texte, origine: 'ocr' }, DAY));
  add(phone, 'a', 'Le club des poneys');
  add(desk, 'b', 'Tralaland');
  await settle();
  await phone.reconnect();
  assert.deepEqual(Object.keys(home.itemOnServer('v1').textes).sort(), ['a', 'b']);
  assert.deepEqual(conflictsOf(phone.store.getItem('v1')), []);
  desk.store.saveItem(withText(desk.store.getItem('v1'), { id: 'b', texte: 'Tralala' }, DAY));
  await settle();
  const last = home.itemOnServer('v1').revisions.at(-1);
  assert.deepEqual(Object.keys(last.champs), ['textes.b']);
  for (const id of ['a', 'b']) { desk.store.saveItem(withoutText(desk.store.getItem('v1'), id)); await settle(); }
  assert.equal(phone.store.getItem('v1').textes, undefined);
});
