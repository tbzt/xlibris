// S177 : la couverture d'un volume, cherchée à la Bédéthèque depuis sa fiche.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { coversOfVolume } from '../js/sources/bedetheque-series.js';

const SERIE = readFileSync(new URL('../docs/samples/bedetheque-serie.html', import.meta.url), 'utf8');
const INDEX = '<a href="https://www.bedetheque.com/serie-500-BD-Blacksad.html"><span class="bdt-liste-flag"><img src="https://www.bdgest.com/skin/flags/France.png"></span><span class="bdt-liste-libelle"><b>Blacksad</b></span></a>';
const volume = (meta, ids = {}) => ({ id: 'a', type: 'bd', possession: 'possede', ids, sources: [], meta: { titre: 'Quelque part entre les ombres', serie: 'Blacksad', tome: '1', auteurs: ['Juanjo Guarnido'], editeur: 'Dargaud', ...meta } });

test('La couverture vient de la page de la série, avec ou sans ISBN, et seulement chez son éditeur', async (t) => {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (url) => new Response(decodeURIComponent(String(url)).includes('bandes_dessinees_B') ? INDEX : SERIE, { status: 200 });
  const ask = async (item) => (await coversOfVolume(item, 'https://relais.test/')).map(({ source, fields }) => [source, fields.meta.couvertureUrl.split('/').at(-1)]);
  assert.deepEqual(await ask(volume({ titre: 'Autre titre' }, { isbn: '9782205049657' })), [['bedetheque', 'Couv_15161.jpg']]);
  assert.deepEqual(await ask(volume({})), [['bedetheque', 'Couv_15161.jpg']]);
  assert.deepEqual(await ask(volume({ editeur: 'Brume' })), []);
  assert.deepEqual(await ask(volume({ serie: 'Brume et Lune' })), []);
  globalThis.fetch = async () => new Response('non', { status: 429 });
  await assert.rejects(ask(volume({})), /refuse/);
});
