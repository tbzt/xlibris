// S83 : la fiche et le Scanner disent quoi faire (revue d'expérience n° 3, F4 à F8).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { newEntry, queuedMatches } from '../js/burst.js';
import { tableSummary } from '../js/play.js';

const found = (code, meta) => ({ ...newEntry(code, 'moi', '2026-12-22T10:00:00Z'), statut: 'trouve', fiche: { meta } });

test('Vérifier : un code resté dans la file est retrouvé, quelle que soit son écriture', () => {
  const queue = [found('9782253004226', { titre: 'Germinal' }), newEntry('9782070368228', 'moi', '2026-12-22T10:00:00Z')];
  assert.equal(queuedMatches(queue, { code: '978-2-253-00422-6' }).length, 1);
  assert.equal(queuedMatches(queue, { code: '2253004227' }).length, 1, 'ISBN-10 du même livre');
  assert.equal(queuedMatches(queue, { code: '9782070368228' }).length, 1, 'pas encore cherché : le code suffit');
  assert.deepEqual(queuedMatches(queue, { code: '9782070612758' }), []);
  assert.deepEqual(queuedMatches(queue, { code: 'illisible' }), []);
});

test('Vérifier par titre : mots et tome, dans la fiche trouvée ou le titre noté d\'un objet sans code', () => {
  const queue = [
    found('9782253004226', { titre: 'Germinal', serie: 'Les Rougon-Macquart', tome: '13' }),
    { code: 'objet-1', kind: 'sans-code', bibliotheque: 'moi', ajoute: '2026-12-22T10:00:00Z', statut: 'inconnu', titre: 'Écran du meneur' },
  ];
  assert.equal(queuedMatches(queue, { title: 'germinal' }).length, 1);
  assert.equal(queuedMatches(queue, { title: 'rougon macquart 13' }).length, 1);
  assert.equal(queuedMatches(queue, { title: 'rougon macquart 12' }).length, 0, 'autre tome');
  assert.equal(queuedMatches(queue, { title: 'ecran meneur' }).length, 1, 'sans accents');
  assert.equal(queuedMatches(queue, { title: '' }).length, 0);
});

test('« À la table » se résume en une ligne', () => {
  const day = (date) => `le ${date}`.slice(3);
  assert.equal(tableSummary({ type: 'jdr' }), 'Ni mené ni joué');
  assert.equal(tableSummary({ type: 'jdr', jdr: { etats: ['parcouru', 'mene'] } }), 'Mené, parcouru');
  assert.equal(tableSummary({ type: 'jdr', jdr: { etats: ['mene'], parties: [{ date: '2026-03-01', role: 'mene' }, { date: '2026-03-12', role: 'mene' }] } }, day),
    'Mené · 2 parties, la dernière le 2026-03-12');
});

test('Fiche : le PDF sous le titre, le prêt en cours avant la lecture, « C\'est arrivé » avant la liste de la campagne', () => {
  const source = readFileSync(new URL('../js/ui/record.js', import.meta.url), 'utf8');
  const render = source.slice(source.indexOf('export function renderRecord'));
  assert.ok(render.indexOf('pdfLead(item') < render.indexOf("strate('record-own'"), 'PDF dans l\'en-tête');
  assert.ok(render.indexOf("lendingNow && !staged ? loan : ''") < render.indexOf('readingBlock(item'), 'prêt en cours d\'abord');
  assert.ok(render.indexOf("className: 'record-side'") < render.indexOf("className: 'record-first'"), 'sur grand écran aussi (S137)');
  const order = source.slice(source.indexOf('function orderBlock'), source.indexOf('function wishlistBlock'));
  const last = order.slice(order.lastIndexOf("return el('div', { className: 'record-order' }"));
  assert.ok(last.indexOf('button)') < last.indexOf('checklist'), 'bouton avant la liste');
});
