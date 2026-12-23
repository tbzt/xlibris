// S82 : cercle d'amis — copie limitée, liens, recherche.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { acceptedLink, asItem, buildCatalogue, catalogueKey, cleanSharing, friendVolume, friendsWith, newLink, readLinks, searchVolumes, sharesNothing } from '../js/circle.js';
import { newRequest } from '../js/requests.js';

const secret = {
  id: 'v1', type: 'jdr', possession: 'possede', supports: ['papier'], ids: { isbn: '9782070612758' },
  meta: { titre: 'Lanternes', tome: '2', auteurs: ['Idris Vane'], gamme: 'Lanternes', couvertureUrl: 'https://covers.test/1.jpg', prixInitial: { montant: 40, devise: 'EUR' } },
  manuel: { prixPaye: 123, notes: 'SECRET-note', emplacement: 'SECRET-lieu', dateAchat: '2026-01-01' }, etiquettes: ['SECRET-étiquette'], prets: [{ a: 'SECRET-Paul', depuis: '2026-01-01', rendu: null }],
  avis: { note: 5, texte: 'SECRET-avis' }, lecture: { statut: 'lu', fin: '2026-02-02' }, suivi: { page: 3 }, jdr: { etats: ['mene'], parties: [{ date: '2026-01-01', role: 'mene', avec: 'SECRET-Bo' }] },
  estimation: { min: 777 }, souhait: { prixVise: 55 }, avenir: 'SECRET-champ futur',
};
const all = { salles: ['jdr', 'livres'], envies: true };
const me = { uid: 'moi', nom: 'Thomas', motif: 'dragon', couleur: 1 };

test('Copie : seulement les champs admis ; prêté, sans dire à qui', () => {
  const copy = buildCatalogue(me, { id: 'L', nom: 'Maison' }, [secret], all, ['ami'], '2026-12-23');
  assert.doesNotMatch(JSON.stringify(copy), /SECRET|123|777|2026-0[12]|lecture|avis|prixInitial/);
  assert.deepEqual(copy.volumes[0], { id: 'v1', type: 'jdr', titre: 'Lanternes', tome: '2', gamme: 'Lanternes', auteurs: ['Idris Vane'], code: '9782070612758', couverture: 'https://covers.test/1.jpg', prete: true });
  assert.deepEqual(copy.lecteurs, ['ami']);
});

test('Rien par défaut ; un rayon, la wishlist, un volume retiré', () => {
  assert.ok(sharesNothing(cleanSharing(undefined)));
  assert.equal(friendVolume(secret, cleanSharing({})), null);
  assert.equal(friendVolume(secret, { salles: ['livres'], envies: true }), null);
  assert.equal(friendVolume({ ...secret, horsCercle: true }, all), null);
  assert.equal(friendVolume({ ...secret, possession: 'wishlist' }, { salles: ['jdr'], envies: false }), null);
  assert.equal(friendVolume({ ...secret, possession: 'wishlist' }, all).voulu, true);
  for (const possession of ['emprunte', 'attendu']) assert.equal(friendVolume({ ...secret, possession }, all), null, possession);
  assert.deepEqual(cleanSharing({ salles: ['jdr', 'cave'], envies: 'oui' }), { salles: ['jdr'], envies: false });
});

test('Copie inchangée : reconnue, quel que soit l\'ordre des champs et la date', () => {
  const copy = buildCatalogue(me, { id: 'L', nom: 'Maison' }, [secret], all, ['ami'], '2026-12-23');
  const back = Object.fromEntries(Object.entries({ ...copy, publie: '2026-01-01' }).reverse());
  assert.equal(catalogueKey(copy), catalogueKey(back));
  assert.notEqual(catalogueKey(copy), catalogueKey({ ...copy, lecteurs: [] }));
});

test('Liens : invitations dans les deux sens, un ami une seule fois', () => {
  const zoe = { uid: 'zoe', nom: 'Zoé', motif: 'phare', couleur: 2 };
  const sent = { ...newLink(me, 'zoe@x.test', 'a'), id: '1' };
  assert.equal(readLinks([sent], 'moi').envoyees.length, 1);
  assert.equal(readLinks([sent], 'zoe').recues[0].nom, 'Thomas');
  const both = [{ ...acceptedLink(sent, zoe, 'b'), id: '1' }, { ...newLink(zoe, 'moi@x.test', 'a'), id: '2' }];
  const mine = readLinks(both, 'moi');
  assert.deepEqual([mine.amis.length, mine.amis[0].profil.nom, mine.amis[0].profil.motif, mine.recues.length], [1, 'Zoé', 'phare', 0]);
  assert.equal(readLinks(both, 'zoe').amis[0].profil.nom, 'Thomas');
  assert.equal(mine.amis[0].liens.length, 2, 'les deux liens partent ensemble');
});

test('« Zoé l\'a » : par code, ou par titre et tome ; pas ce qu\'elle désire', () => {
  const copies = [{ de: 'zoe', nom: 'Zoé', volumes: [friendVolume(secret, all), { id: 'w', titre: 'Kumo', voulu: true }] }];
  assert.equal(friendsWith(copies, { code: '2070612759' }).length, 1, 'ISBN-10');
  assert.equal(friendsWith(copies, { titre: 'lanternes', tome: 2 }).length, 1);
  assert.equal(friendsWith(copies, { titre: 'lanternes', tome: 3 }).length, 0);
  assert.equal(friendsWith(copies, { titre: 'Kumo' }).length, 0);
  assert.equal(friendsWith(copies, {}).length, 0);
  assert.equal(searchVolumes(copies[0].volumes, 'idris lanternes').length, 1);
  assert.equal(newRequest({ uid: 'moi', nom: 'T' }, asItem(copies[0].volumes[0]), {}, 'x').titre, 'Lanternes, tome 2');
});
