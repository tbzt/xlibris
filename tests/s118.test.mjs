// S118 : un genre et des styles, pour tout ce qui se lit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyBulk } from '../js/bulk.js';
import { completionFor } from '../js/completion.js';
import { deduceStyles, inFamily } from '../js/deduce.js';
import { driftFrom, islandsOf, linkReason } from '../js/drift.js';
import { fieldState } from '../js/evidence.js';
import { cleanStyles, genreFromLabels, stylesFromForms, stylesFromWikidata, styleSuggestions } from '../js/genre.js';
import { mergeCandidates } from '../js/merge.js';
import { buildPiles, settleCard } from '../js/piles.js';
import { filterItems, knownStyles } from '../js/search.js';

const D = '2026-12-25';
const vol = (id, type, meta = {}, more = {}) => ({ id, type, possession: 'possede', supports: ['papier'], ids: {}, meta: { titre: id, ...meta }, lecture: { statut: null }, sources: [{ nom: 'manuel', date: D, champs: Object.keys(meta) }], ...more });
const from = (source, meta) => ({ source, fields: { meta, ids: {} } });

test('Ce que nomment les sources : un genre, le reste en styles', () => {
  assert.deepEqual(genreFromLabels(['Lovecraftien / Horreur Cosmique']), { genre: 'Horreur', styles: ['Lovecraftien', 'Horreur Cosmique'] });
  assert.deepEqual(genreFromLabels(['Occulte']), { genre: 'Occulte', styles: null });
  assert.deepEqual(genreFromLabels([]), { genre: null, styles: null });
  assert.deepEqual(stylesFromForms(['Fantasy anglaise', 'Littérature humoristique']), ['Humour']);
  assert.deepEqual(stylesFromForms(['Shônen', 'Mangas']), ['Shônen']);
  assert.deepEqual(stylesFromWikidata(['wd:Q8261', 'wd:Q1093312', 'wd:Q15062348']), ['Policier', 'Historique', 'Dystopie']);
  assert.equal(cleanStyles(['Roman', 'horreur', ''], 'Horreur'), null);
});

test('Fusion : le plus précis est le genre, les autres genres deviennent des styles, chacun avec sa source', () => {
  const picks = { bnf: from('bnf', { titre: 'Un titre', genre: 'Jeunesse' }), sudoc: from('sudoc', { titre: 'Un titre', genre: 'Fantasy', styles: ['Humour'] }), inventaire: from('inventaire', { titre: 'Un titre', genre: 'Roman' }) };
  const merged = mergeCandidates(picks, 'livre', D);
  assert.equal(merged.meta.genre, 'Jeunesse');
  assert.deepEqual(merged.meta.styles, ['Fantasy', 'Humour']);
  assert.deepEqual(merged.sources.filter(({ champs }) => champs.includes('styles')).map(({ nom }) => nom), ['sudoc']);
  assert.equal(mergeCandidates(picks, 'film', D).meta.styles, undefined);
});

test('Compléter : la fiche garde son genre, celui des sources devient un style', () => {
  const item = vol('a', 'livre', { titre: 'Un titre', genre: 'Humour' });
  const found = completionFor(item, { sudoc: [from('sudoc', { titre: 'Un titre', genre: 'Fantasy', styles: ['Humour'] })] }, D);
  assert.deepEqual([found.fields, found.sources], [{ styles: ['Fantasy'] }, [{ nom: 'sudoc', date: D, champs: ['styles'] }]]);
});

test('Styles d\'une gamme : proposés aux autres volumes, marqués déduits, refusables ; jamais d\'après l\'auteur', () => {
  const items = [vol('a', 'jdr', { gamme: 'Nephilim', styles: ['Occulte', 'Enquête'] }), vol('b', 'jdr', { gamme: 'Nephilim', styles: ['occulte'] }), vol('c', 'jdr', { gamme: 'Nephilim' }),
    vol('d', 'livre', { auteurs: ['X'], styles: ['Dystopie'] }), vol('e', 'livre', { auteurs: ['X'] })];
  assert.deepEqual(deduceStyles(items[2], items).styles, ['Occulte'], 'ce que tous partagent');
  assert.equal(deduceStyles(items[4], items), null);
  const card = buildPiles(items, null, D).valider.find(({ item }) => item.id === 'c');
  const [line] = card.lignes;
  const kept = settleCard(card, { coches: new Set([line.cle]) }, null, D).item;
  assert.deepEqual([kept.meta.styles, fieldState(kept, 'styles')], [['Occulte'], 'deduit']);
  const { upkeep } = settleCard(card, { coches: new Set() }, null, D);
  assert.ok(!buildPiles(items, upkeep, D).valider.some(({ item, lignes }) => item.id === 'c' && lignes.some(({ cle }) => cle === line.cle)));
  assert.deepEqual(inFamily(vol('n', 'jdr', { gamme: 'Nephilim' }), items, D).meta.styles, ['Occulte']);
});

test('Sélection : ajouter et retirer un style, un film laissé tel quel', () => {
  const items = [vol('a', 'jdr', { styles: ['Occulte'] }), vol('b', 'livre'), vol('f', 'film')];
  const { changed, unchanged } = applyBulk(items, 'styleAdd', 'occulte, Enquête', D);
  assert.deepEqual(changed.map(({ after }) => after.meta.styles), [['Occulte', 'Enquête'], ['occulte', 'Enquête']]);
  assert.equal(unchanged, 1);
  assert.equal(applyBulk([items[0]], 'styleRemove', 'OCCULTE', D).changed[0].after.meta.styles, undefined);
});

test('Filtre et propositions', () => {
  const items = [vol('a', 'jdr', { styles: ['Occulte'] }), vol('b', 'jdr', { styles: ['Zen', 'Occulte'] }), vol('d', 'album', { styles: ['Disco'] })];
  assert.deepEqual(knownStyles(items), ['Disco', 'Occulte', 'Zen']);
  assert.deepEqual(filterItems(items, { style: 'occulte' }).map(({ id }) => id), ['a', 'b']);
  assert.deepEqual(styleSuggestions(items, 'jdr').slice(0, 3), ['Occulte', 'Zen', 'Lovecraftien']);
  assert.deepEqual([styleSuggestions(items, 'album'), styleSuggestions(items, 'film')], [['Disco'], []]);
});

test('Archipel : la gamme garde ses volumes, les styles relient ; Dériver le dit', () => {
  const items = [vol('a', 'jdr', { gamme: 'Cthulhu', genre: 'Horreur', styles: ['Lovecraftien'] }), vol('b', 'jdr', { gamme: 'Cthulhu' }),
    vol('c', 'jdr', { gamme: 'Achtung', styles: ['Lovecraftien'] }), vol('d', 'jdr', { gamme: 'Achtung' }), vol('l', 'livre', { genre: 'Horreur' })];
  const { islands, links } = islandsOf(items);
  assert.deepEqual(islands.map(({ nom, items: list }) => `${nom} ${list.length}`), ['Achtung 2', 'Cthulhu 2', 'Horreur 1']);
  assert.deepEqual(links.map(linkReason).sort(), ['1 volume tient des deux', 'style commun : Lovecraftien']);
  assert.deepEqual(driftFrom(items[0], items).voisins.map(({ item, raison }) => `${item.id} ${raison}`), ['c Même style : Lovecraftien', 'l Même genre : Horreur']);
  const wide = Array.from({ length: 14 }, (_, i) => vol(`w${i}`, 'jdr', { gamme: `G${i >> 1}`, styles: ['Aventure'] }));
  assert.equal(islandsOf(wide).links.length, 0, 'un style porté par sept îles ne relie rien');
});
