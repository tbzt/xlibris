// S179 : les lots de souscription.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { alreadyIn, lotMeta, lotVolumes, nameInCampaign, sharePrice, splitLot } from '../js/lots.js';
import { awaitedSummary, campaignMembers, orderSpending } from '../js/orders.js';
import { validateItem } from '../js/schema.js';
import { campaignFromPage, campaignFromUlule } from '../js/sources/campaign.js';

const D = '2026-12-31';
const sample = (name) => readFile(new URL(`../docs/samples/${name}`, import.meta.url), 'utf8');
const short = (volumes) => volumes.map(({ titre, serie, tome, coche }) => `${coche ? '' : '- '}${tome ? `${serie} ${tome}${titre === serie ? '' : ` : ${titre}`}` : titre}`);

test('Ulule : les contreparties, leur prix, leur contenu', async () => {
  const seed = campaignFromUlule(JSON.parse(await sample('ulule-contreparties.json')), 'https://fr.ulule.com/thorgal-le-jeu-de-role/');
  assert.deepEqual(seed.lots.map(({ nom, montant }) => [nom, montant]), [['FREYJA', 50], ['FRIGG', 125], ['THOR', 165], ['ODIN', 180]]);
  const campagne = 'Thorgal, le jeu de rôle';
  assert.equal(nameInCampaign(campagne), 'Thorgal');
  const volumes = short(lotVolumes(seed.lots[3].texte, { campagne, commun: 'Thorgal' }));
  assert.deepEqual(volumes.slice(0, 4), ['Livre de base, version collector', 'Récits du Northland', 'Écran du MJ', '- Cartes d\'aides de jeu et de pouvoirs atlantes']);
  assert.ok(volumes.includes('Livret Supplément divin') || volumes.includes('Supplément divin'));
  assert.ok(volumes.some((text) => /^- .*numériques/.test(text)) && volumes.some((text) => /^- .*dés/.test(text)));
});

test('Game On Tabletop : prix, mois de livraison, une ligne de « + »', async () => {
  const seed = campaignFromPage(`${await sample('page-gameontabletop-contreparties.html')}<p>Une boutique [Ville]</p>`, 'https://www.gameontabletop.com/cf6159/imperium-horizons.html');
  assert.equal(seed.lots.length, 6);
  const last = seed.lots.at(-1);
  assert.equal(last.livraison, '2027-02');
  assert.ok(last.montant > 1);
  assert.deepEqual(short(lotVolumes(last.texte)).slice(0, 4), ['Imperium : Antique', 'Imperium : Légendes', 'Imperium : Horizons', '- Booster de mise à jour']);
});

test('Collé à la main : tomes, exemplaires, puces', () => {
  const read = (text, options) => short(lotVolumes(text, options));
  assert.deepEqual(read('Les Brumes tomes 1 à 3'), ['Les Brumes 1', 'Les Brumes 2', 'Les Brumes 3']);
  assert.deepEqual(read('Tomes 1 et 2\nTome 3 : Le Gouffre', { commun: 'Les Brumes' }), ['Les Brumes 1', 'Les Brumes 2', 'Les Brumes 3 : Le Gouffre']);
  assert.deepEqual(read('Les tomes 2-3 de Valbrume'), ['Valbrume 2', 'Valbrume 3']);
  assert.deepEqual(read('- Livre du joueur\n• 1 marque-page\n\n---\n3) Frais de port'), ['Livre du joueur', '- 1 marque-page', '- Frais de port']);
  assert.deepEqual(lotVolumes('2x Livre du joueur').map(({ titre, exemplaires }) => [titre, exemplaires]), [['Livre du joueur', 2]]);
  assert.deepEqual(read('Le Dernier Rivage\nLa Nuit'), ['Le Dernier Rivage', 'La Nuit'], 'l\'article d\'un vrai titre reste');
  assert.deepEqual(read('Livre de base + Écran\nCampagne'), ['Livre de base', 'Écran', 'Campagne']);
  assert.deepEqual(read('  \n'), []);
  assert.deepEqual(lotMeta({ titre: 'Écran' }, { type: 'jdr', commun: 'Valbrume' }), { titre: 'Écran', gamme: 'Valbrume' });
  assert.deepEqual(lotMeta({ titre: 'Écran' }, { type: 'bd', commun: 'Valbrume' }), { titre: 'Écran' });
});

const lot = (more = {}) => ({
  id: 'a', type: 'jdr', possession: 'attendu', supports: ['papier'], ids: {}, lecture: { statut: null },
  meta: { titre: 'Valbrume', editeur: 'Nuits', couvertureUrl: 'https://exemple.fr/b.jpg' }, sources: [{ nom: 'ulule', date: D, champs: ['titre', 'editeur', 'couvertureUrl'] }],
  commande: { campagne: 'Valbrume', montant: 100, commandeLe: '2026-03-01' }, ...more,
});

test('Un lot noté comme un objet s\'éclate : une seule souscription, un seul montant', () => {
  const { premier, autres } = splitLot(lot({ manuel: { notes: 'cadeau' } }), lotVolumes('Livre de base\nÉcran\nCampagne'), { commun: 'Valbrume', date: D });
  const all = [premier, ...autres.map((item, index) => ({ ...item, id: `n${index}` }))];
  assert.deepEqual(all.map(validateItem), [[], [], []]);
  assert.equal(premier.id, 'a');
  assert.equal(premier.manuel.notes, 'cadeau');
  assert.equal(premier.meta.couvertureUrl, undefined, 'la bannière de la campagne n\'est pas sa couverture');
  assert.deepEqual(all.map(({ meta }) => [meta.titre, meta.gamme, meta.editeur]), [['Livre de base', 'Valbrume', 'Nuits'], ['Écran', 'Valbrume', 'Nuits'], ['Campagne', 'Valbrume', 'Nuits']]);
  assert.equal(campaignMembers(all, premier).length, 3);
  assert.deepEqual(awaitedSummary(all), { objets: 3, commandes: 1, engage: 100, sansMontant: 0 });
  assert.ok(alreadyIn(all, { titre: 'ecran' }));
  assert.throws(() => splitLot(lot(), [], { date: D }), /Cochez/);
});

test('Déjà arrivé, sans nom de campagne : le titre du lot la nomme, son prix ne reste pas sur un seul volume', () => {
  const arrived = lot({ possession: 'possede', commande: { montant: 100, commandeLe: '2026-03-01', recu: D }, manuel: { prixPaye: 100, dateAchat: '2026-03-01' } });
  const { premier, autres } = splitLot(arrived, lotVolumes('Livre de base\nÉcran\nCampagne'), { date: D });
  assert.equal(premier.commande.campagne, 'Valbrume');
  assert.equal(premier.manuel.prixPaye, undefined);
  assert.deepEqual(autres.map(({ possession, manuel }) => [possession, manuel]), [['possede', { dateAchat: '2026-03-01' }], ['possede', { dateAchat: '2026-03-01' }]]);
  const all = [premier, ...autres];
  assert.deepEqual(orderSpending(all), [{ date: '2026-03-01', montant: 100 }]);
  const shared = sharePrice(all);
  assert.deepEqual(shared.map(({ manuel }) => manuel.prixPaye), [33.33, 33.34, 33.33]);
  assert.deepEqual(orderSpending(shared), []);
});

test('Le partage suit les prix imprimés, et laisse ce qui est déjà dit', () => {
  const at = (prix, more = {}) => lot({ possession: 'possede', meta: { titre: 'x', ...(prix ? { prixInitial: { montant: prix, devise: 'EUR' } } : {}) }, ...more });
  assert.deepEqual(sharePrice([at(60), at(20)]).map(({ manuel }) => manuel.prixPaye), [75, 25]);
  assert.deepEqual(sharePrice([at(60), at(20), at(0, { manuel: { prixPaye: 40 } })]).map(({ manuel }) => manuel.prixPaye), [45, 15]);
  assert.deepEqual(sharePrice([at(60), lot()]), [], 'un volume est encore attendu');
  assert.deepEqual(sharePrice([at(60)]), []);
});
