// S120 : des styles plus fournis pour les disques — tous les pressages, tous les genres Discogs, les genres votés de MusicBrainz.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { applyCompletion, completionFor, describeFields, findingOf, markAnswered, markSearched, toSearch, withFinding } from '../js/completion.js';
import { islandsOf } from '../js/drift.js';
import { genreFromDiscogs, genreFromMusicBrainz, musicStyles } from '../js/genre.js';
import { mergeCandidates } from '../js/merge.js';
import { buildPiles, settleCard } from '../js/piles.js';
import { validateItem } from '../js/schema.js';
import { matchingResults, resultToFields, samePressings } from '../js/sources/discogs.js';
import { lookupReport } from '../js/sources/index.js';
import { barcodeForms } from '../js/isbn.js';

const D = '2026-12-25';
const sample = async (file) => JSON.parse(await readFile(new URL(`../docs/samples/${file}`, import.meta.url), 'utf8'));
const full = { auteurs: ['Daft Punk'], editeur: 'Columbia', annee: 2013, couvertureUrl: 'https://e.org/c.jpg', genre: 'Electronic' };
const disc = (id, styles, extra = {}, meta = {}) => ({
  id, type: 'album', possession: 'possede', supports: ['cd'], ids: { ean: '0888837168625' }, meta: { titre: 'Random Access Memories', ...full, ...(styles ? { styles } : {}), ...meta }, sources: [], ...extra,
});
const groups = (styles, genre = 'Electronic') => ({ discogs: [{ source: 'discogs', confidence: 0.85, fields: { type: 'cd', meta: { titre: 'Random Access Memories', genre, styles } } }] });

test('MusicBrainz : les genres les plus votés, écrits comme chez Discogs ; ni « interview » ni « non-music »', async () => {
  const { genres } = await sample('musicbrainz-release-group.json');
  assert.deepEqual(genreFromMusicBrainz(genres), { genre: 'Electronic', styles: ['Disco', 'Funk', 'Electro'] });
  assert.deepEqual(genreFromMusicBrainz([{ name: 'chanson française', count: 1 }, { name: 'rock', count: 1 }, { name: 'r&b', count: 1 }]), { genre: 'Rock', styles: ['Chanson française', 'R&B'] });
  assert.deepEqual(genreFromMusicBrainz([{ name: 'rock', count: 0 }]), { genre: null, styles: null });
  assert.deepEqual(genreFromMusicBrainz(undefined), { genre: null, styles: null });
});

test('Discogs : les styles de tous les pressages du même album', async () => {
  const forms = barcodeForms('888837168618');
  const [second, first] = matchingResults(await sample('discogs-search-vinyle.json'), forms);
  assert.deepEqual(samePressings(second, [first, second]), [first]);
  assert.ok(!second.style.includes('French House'));
  assert.deepEqual(resultToFields(second, forms, [first]).meta.styles, ['Disco', 'Funk', 'Electro', 'Synth-pop', 'French House', 'Pop']);
  assert.deepEqual(samePressings({ id: 1, master_id: 0 }, [{ id: 2, master_id: 0 }]), [], 'albums non reliés');
});

test('Noms larges en dernier, sans doublon d\'écriture ni nom à virgule', () => {
  assert.deepEqual(musicStyles(['Trip Hop'], ['Pop', 'trip-hop', 'Downtempo', 'Folk, World, & Country', 'Electronic'], 'Electronic'), ['Trip Hop', 'Downtempo', 'Pop']);
  assert.deepEqual(genreFromDiscogs({ genre: ['Reggae'], style: ['Reggae'] }), { genre: 'Reggae', styles: ['Reggae'] });
});

test('Fusion : MusicBrainz complète Discogs, et le remplace s\'il est absent', () => {
  const mb = { source: 'musicbrainz', fields: { type: 'cd', meta: { titre: 'X', genre: 'Rock', styles: ['Chanson', 'synth-pop'] } } };
  const both = mergeCandidates({ discogs: { source: 'discogs', fields: { type: 'cd', meta: { titre: 'X', genre: 'Pop', styles: ['Synth-pop'] } } }, musicbrainz: mb }, 'cd', D);
  assert.equal(both.meta.genre, 'Pop');
  assert.deepEqual(both.meta.styles, ['Synth-pop', 'Chanson', 'Rock']);
  assert.deepEqual(both.sources.filter(({ champs }) => champs.includes('styles')).map(({ nom }) => nom), ['discogs', 'musicbrainz']);
  const alone = mergeCandidates({ musicbrainz: mb }, 'cd', D);
  assert.deepEqual([alone.meta.genre, alone.meta.styles], ['Rock', ['Chanson', 'synth-pop']]);
});

test('Entretien : zéro ou un style, même déjà cherché avant S120 ; jamais des styles touchés à la main', () => {
  const ids = (items, day = D) => toSearch(items, day).map(({ id }) => id);
  const manual = { sources: [{ nom: 'manuel', date: D, champs: ['styles'] }] };
  assert.deepEqual(ids([disc('zero'), disc('un', ['Disco']), disc('deux', ['Disco', 'Funk']), disc('main', ['Disco'], manual), disc('vidé', [], manual)]), ['zero', 'un']);
  assert.deepEqual(ids([markSearched(disc('ancien', ['Disco']), 'tout', D)]), ['ancien']);
  const done = markAnswered(disc('fait', ['Disco']), [], D);
  assert.deepEqual([ids([done]), ids([done], '2027-07-01')], [[], ['fait']]);
  assert.deepEqual(ids([markAnswered(disc('panne', ['Disco']), ['musicbrainz'], D)], '2027-01-02'), ['panne']);
});

test('Des ajouts proposés, jamais un remplacement ; un style refusé ne revient pas', () => {
  const item = disc('a', ['Disco']);
  const completion = completionFor(item, groups(['disco', 'Funk', 'Pop']), D);
  assert.deepEqual(completion.fields, { styles: ['Funk', 'Pop'] });
  assert.equal(describeFields(completion.fields, item), 'styles en plus : Funk, Pop');
  const waiting = withFinding(item, completion, D);
  assert.deepEqual(validateItem(waiting), []);
  const [card] = buildPiles([waiting], null, D).valider;
  const kept = settleCard(card, { coches: new Set(['trouve:styles']) }, null, D);
  assert.deepEqual(kept.item.meta.styles, ['Disco', 'Funk', 'Pop']);
  assert.deepEqual(kept.item.sources, [{ nom: 'discogs', date: D, champs: ['styles'] }]);
  const { item: same, upkeep } = settleCard(card, { coches: new Set() }, null, D);
  assert.deepEqual(same.meta.styles, ['Disco']);
  const later = withFinding(same, completionFor(same, groups(['Funk', 'Pop', 'Electro']), D), D);
  assert.deepEqual(buildPiles([later], upkeep, D).valider[0].lignes.map(({ value }) => value), [['Electro']]);
});

test('Deux styles ou plus : seulement en comparant la fiche aux sources', () => {
  const item = disc('a', ['Disco', 'Funk']);
  assert.equal(completionFor(item, groups(['Electro']), D).status, 'none');
  const asked = completionFor(item, groups(['Electro']), D, { enrich: true });
  assert.deepEqual(applyCompletion(item, asked).meta.styles, ['Disco', 'Funk', 'Electro']);
  assert.equal(findingOf(item), null);
});

test('Archipel : « Pop » parmi les styles ne fait ni maison ni lien', () => {
  const shelf = [disc('a', ['Disco', 'Pop']), disc('b', ['Disco', 'Pop']), disc('c', ['Rare', 'Pop']), disc('d', ['Pop'], {}, { genre: 'Pop' }), disc('e', ['Pop'], {}, { genre: 'Pop' })];
  const { islands, links } = islandsOf(shelf.map((item) => ({ ...item, meta: { ...item.meta, auteurs: [] } })));
  assert.deepEqual(Object.fromEntries(islands.map(({ nom, items }) => [nom, items.map(({ id }) => id).join('')])), { Disco: 'ab', Pop: 'de', Electronic: 'c' });
  assert.deepEqual(links, []);
});

test('Recherche réelle rejouée : genres reçus, ou notice gardée et source en panne', async () => {
  const releases = await sample('musicbrainz-barcode-cd.json');
  const group = await sample('musicbrainz-release-group.json');
  const before = { fetch: globalThis.fetch, storage: globalThis.localStorage };
  const asked = [];
  let status = 200;
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null }, configurable: true });
  globalThis.fetch = async (url) => {
    asked.push(String(url));
    if (url.includes('/release-group/')) return status === 200 ? Response.json(group) : new Response('', { status });
    return url.includes('ws/2/release?') ? Response.json(releases) : new Response('', { status: 404 });
  };
  try {
    const good = await lookupReport('0888837168625');
    assert.equal(good.groups.musicbrainz[0].fields.meta.genre, 'Electronic');
    assert.equal(asked.filter((url) => url.includes('/release-group/')).length, 1, 'une seule requête de plus');
    assert.ok(!good.pannes.includes('musicbrainz'));
    status = 404;
    const partial = await lookupReport('0888837168625');
    assert.equal(partial.groups.musicbrainz[0].fields.meta.titre, 'Random Access Memories');
    assert.ok(partial.pannes.includes('musicbrainz'));
  } finally {
    globalThis.fetch = before.fetch;
    Object.defineProperty(globalThis, 'localStorage', { value: before.storage, configurable: true });
  }
});
