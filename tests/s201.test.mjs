// S201 : la carte à chaque année d'une marée — les îles grandissent, dérivent et se rejoignent, d'après les seuls volumes découverts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { archipelago } from '../js/drift.js';
import { shownAt, tideSentence, tideSteps } from '../js/tide.js';
import { between, neckPath, radiusAt, tideEvent, tideFilm, wholeFrame } from '../js/tide-map.js';

const vol = (id, genre, annee, auteurs = [], more = {}) => ({ id, type: 'livre', possession: 'possede', supports: ['papier'], sources: [], lecture: { statut: null }, meta: { titre: id, genre, auteurs, ...(annee ? { annee } : {}) }, ...more });
// Conte et Roman : rien en commun avant 1970 (Alba), 1980 (Borg) ; Essai toujours seul
const small = [
  vol('c1', 'Conte', 1950, ['Alba']), vol('c2', 'Conte', 1960, ['Borg']), vol('c3', 'Conte', 1990, ['Seul']),
  vol('r1', 'Roman', 1955, ['Cato']), vol('r2', 'Roman', 1970, ['Alba']), vol('r3', 'Roman', 1980, ['Borg']),
  vol('e1', 'Essai', 1952, ['Dora']), vol('e2', 'Essai', 1990, ['Dora']), vol('x', 'Essai', null, ['Alba', 'Borg']),
];
const big = Array.from({ length: 300 }, (_, i) => vol(`v${i}`, ['Roman', 'Poésie', 'Essai', 'Histoire', 'SF', 'Conte', 'Policier'][(i * i) % 7], 1950 + ((i * 37) % 60), [`A${i % 23}`]));
const film = (items, mode = 'parutions') => {
  const map = archipelago(items, { minWidth: 900 });
  return { map, ...tideFilm(map, items, mode) };
};
const at = (found, year) => found.frames[found.years.indexOf(year)];

test('Une île ne montre que ses volumes découverts ; sans date, un volume reste hors du film', () => {
  const found = film(small);
  assert.deepEqual([...at(found, 1960).isles.get('conte').form.at.keys()], ['c1', 'c2']);
  assert.equal(at(found, 1950).isles.get('roman').alpha, 0);
  assert.equal(found.undated, 1);
  assert.ok(found.frames.every(({ isles }) => [...isles.values()].every(({ form }) => !form.at.has('x'))));
});

test('Deux îles se rejoignent l\'année où elles partagent un nom, pas avant ; le volume sans date n\'attache rien', () => {
  const found = film(small);
  assert.deepEqual([...at(found, 1960).ties.keys()], []);
  assert.deepEqual(at(found, 1970).joined.map(({ a, b, names }) => [a, b, names]), [['conte', 'roman', ['Alba']]]);
  const names = new Map(found.map.islands.map(({ id, nom }) => [id, nom]));
  assert.equal(tideEvent(at(found, 1970), names), 'Conte et Roman se rejoignent (Alba)');
  assert.deepEqual([...at(found, 1990).ties.keys()], ['conte\u0000roman']); // Essai reste seule
});

test('Tout catalogué la même année : la marée va par mois, puis par jour ; assez d\'années : par année', () => {
  const monthly = Array.from({ length: 60 }, (_, i) => vol(`m${i}`, 'Roman', null, [], { dates: { ajout: `2026-${String((i % 12) + 1).padStart(2, '0')}-11T10:00:00Z` } }));
  const { steps } = tideSteps(monthly, 'arrivees');
  assert.deepEqual([steps.length, steps[0], steps.at(-1)], [12, '2026-01', '2026-12']);
  const found = film(monthly, 'arrivees');
  assert.deepEqual(found.frames.map(({ count }) => count), Array.from({ length: 12 }, (_, i) => (i + 1) * 5));
  assert.equal(tideSentence('arrivees', '2026-03', 15, 1), 'Mars 2026 : 15 volumes arrivés jusque-là, sur une île.');
  const daily = monthly.map((item, i) => ({ ...item, dates: { ajout: `2026-12-${String((i % 9) + 1).padStart(2, '0')}T10:00:00Z` } }));
  assert.equal(tideSteps(daily, 'arrivees').steps[0], '2026-12-01');
  const yearly = monthly.map((item, i) => ({ ...item, dates: { ajout: `${2018 + (i % 8)}-05-01T10:00:00Z` } }));
  assert.equal(tideSteps(yearly, 'arrivees').steps[0], 2018);
});

test('Une date moins précise que l\'étape : au plus tard à sa fin pour les arrivées, hors de la marée pour les lectures', () => {
  const months = Array.from({ length: 8 }, (_, i) => vol(`a${i}`, 'Roman', null, [], { dates: { ajout: `2026-0${i + 1}-11T10:00:00Z` }, lecture: { statut: 'lu', fin: `2026-0${i + 1}-02` } }));
  const vague = vol('flou', 'Roman', null, [], { manuel: { arrivee: '2026' }, lecture: { statut: 'lu', fin: '2026' } });
  assert.equal(tideSteps([...months, vague], 'arrivees').steps.at(-1), '2026-12');
  assert.equal(shownAt([...months, vague], 'arrivees', '2026-08').has('flou'), false);
  assert.equal(tideSteps([...months, vague], 'lectures').undated, 1);
});

test('À la dernière année, le poids de chaque lien est celui de la carte entière', () => {
  const dated = big;
  const found = film(dated);
  assert.deepEqual(found.frames.at(-1).weights, found.map.links.map(({ poids }) => poids));
});

test('Un volume garde sa place dans l\'île tant qu\'elle grandit', () => {
  const found = film(big);
  found.frames.slice(1).forEach((frame, index) => {
    for (const [id, { form }] of found.frames[index].isles) for (const [item, spot] of form.at) assert.equal(frame.isles.get(id).form.at.get(item), spot);
  });
});

test('Aucune île n\'en couvre une autre, aucune ne quitte la carte ; les mêmes volumes, le même film', () => {
  const found = film(big);
  for (const { year, isles } of found.frames) {
    const up = [...isles].filter(([, { alpha }]) => alpha);
    up.forEach(([id, one], index) => {
      assert.ok(one.x - one.form.reach > -1 && one.x + one.form.reach < found.map.width + 1, `${id} en ${year}`);
      for (const [other, two] of up.slice(index + 1)) {
        const angle = Math.atan2(two.y - one.y, two.x - one.x);
        const sea = Math.hypot(two.x - one.x, two.y - one.y) - radiusAt(one.form.radii, angle) - radiusAt(two.form.radii, angle + Math.PI);
        assert.ok(sea > -12, `${id} et ${other} en ${year} : ${sea}`); // moins que la plage (12) : aucune case couverte
      }
    });
  }
  const again = film([...big].reverse());
  assert.deepEqual(again.frames.map(({ isles }) => [...isles].map(([id, { x, y }]) => [id, x, y]).sort()), found.frames.map(({ isles }) => [...isles].map(([id, { x, y }]) => [id, x, y]).sort()));
});

test('Entre deux années, tout glisse ; une île émerge là où elle sera', () => {
  const found = film(small);
  const [from, to] = found.frames;
  const half = between(from, to, 0.5);
  assert.equal(half.isles.get('essai').alpha, 0.5);
  assert.equal(half.isles.get('essai').x, to.isles.get('essai').x);
  assert.equal(between(from, to, 0), from);
  assert.equal(between(from, to, 1), to);
});

test('La langue de terre n\'apparaît que près, et le retour est la carte entière', () => {
  const found = film(small);
  const form = at(found, 1950).isles.get('conte').form;
  const isle = (x) => ({ x, y: 0, alpha: 1, form });
  assert.equal(neckPath(isle(0), isle(900)), '');
  assert.match(neckPath(isle(0), isle(form.reach * 2)), /^M.*Z$/);
  const whole = wholeFrame(found.map);
  for (const island of found.map.islands) {
    const { x, y, form: { box, at: cells } } = whole.isles.get(island.id);
    assert.deepEqual([x + box[0], y + box[1], box[2], box[3]], [island.x, island.y, island.width, island.height]);
    for (const { item, x: left, y: top } of island.cells) assert.ok(Math.hypot(cells.get(item.id)[0] - box[0] - left, cells.get(item.id)[1] - box[1] - top) < 1.5);
  }
});
