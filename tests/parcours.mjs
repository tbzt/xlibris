// Parcours dans un vrai navigateur (S131), Firebase remplacé par le double : node tests/parcours.mjs
// Playwright n'est pas une dépendance : PLAYWRIGHT=/chemin/playwright/index.mjs, CHROME=/chemin/chrome. Hors de « node --test » : une minute environ.
import assert from 'node:assert/strict';
import { openApp, serve } from './outils/navigateur.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const site = await serve();
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), args: ['--no-sandbox'] });
let failed = 0;
async function parcours(name, options, body) {
  const start = Date.now();
  let app;
  try {
    app = await openApp(browser, site.url, options);
    const note = await body(app);
    assert.deepEqual(app.problems, [], 'erreurs dans la page');
    console.log(`ok   ${name}${note ? ` — ${note}` : ''} (${Date.now() - start} ms)`);
  } catch (error) {
    failed += 1;
    console.log(`RATÉ ${name}\n     ${error.message.split('\n').slice(0, 6).join('\n     ')}`);
    if (process.env.CAPTURES) await app?.page.screenshot({ path: `${process.env.CAPTURES}/rate-${failed}.png` });
  } finally {
    await app?.page.context().close();
  }
}
const phone = { width: 375, height: 812, isMobile: true, hasTouch: true };
const SCREENS = ['#/', '#/scanner', '#/bilan', '#/entretien', '#/inventaire', '#/gamme', '#/serie', '#/index', '#/index?sorte=personne&nom=hp+lovecraft', '#/index?sorte=univers&nom=mythe+de+cthulhu', '#/index?sorte=personne&nom=inconnu', '#/trophees', '#/florileges', '#/recit', '#/cercle', '#/etiquettes', '#/vitrine', '#/reglages'];
const serverItem = (page, id) => page.evaluate((one) => globalThis.__double.server.documents.get(`libraries/moi/items/${one}`), id);

for (const style of ['cabinet', 'rayonnage', 'classique']) {
  await parcours(`Tous les écrans sur téléphone, style ${style} : aucune erreur, rien ne dépasse`, { settings: { style }, ...phone }, async ({ page, go }) => {
    for (const hash of SCREENS) {
      await go(hash);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(over <= 0, `${hash} dépasse de ${over} px`);
      assert.ok(await page.locator('#view').innerText(), `${hash} est vide`);
    }
    return `${SCREENS.length} écrans`;
  });
}

await parcours('De la fiche au traducteur, puis à un autre de ses livres', { settings: { vue: 'mur' } }, async ({ page }) => {
  await page.click('.tile[data-id="neuromancien-3"]');
  await page.click('.record-text a:has-text("Jean Bonnefoy")');
  await page.waitForSelector('.name-page h1');
  assert.equal(await page.innerText('.name-page h1'), 'Jean Bonnefoy');
  await page.click('.name-years a[aria-label*="Le Guide du voyageur"]');
  await page.waitForSelector('.record:not([hidden]) h2');
  assert.match(await page.innerText('.record h2'), /Guide du voyageur/);
  await page.goBack();
  await page.waitForSelector('.name-page h1');
});

await parcours('Chercher « bonnefoy » propose sa page et trouve ses traductions', {}, async ({ page }) => {
  await page.fill('input[name="query"]', 'bonnefoy');
  await page.waitForSelector('.search-names a:has-text("Jean Bonnefoy")');
  assert.match(await page.innerText('.search-names'), /traducteur/);
});

await parcours('Modifier : ajouter un préfacier, avec son rôle', phone, async ({ page }) => {
  await page.tap('.tile[data-id="neuromancien-3"], .spine[data-id="neuromancien-3"]');
  await page.click('.record-actions button:has-text("Modifier")');
  await page.click('.edit-form .more-fields', { timeout: 1500 }).catch(() => {});
  await page.fill('.edit-form [name="autres"]', 'Jean Bonnefoy (traducteur) ; Gérard Klein (préfacier)');
  await page.click('.edit-form .save-bar button.primary, .edit-form button.primary');
  await page.waitForSelector('.record:not([data-mode="edit"]) h2');
  const { meta } = await serverItem(page, 'neuromancien-3');
  assert.deepEqual(meta.contributions.map(({ role }) => role), ['auteur', 'traducteur', 'prefacier']);
});

await parcours('Prêt rendu, puis « Annuler » : le prêt revient, un geste fait ailleurs entre-temps reste', { settings: { vue: 'mur' } }, async ({ page }) => {
  await page.click('.tile[data-id="neuromancien-3"]');
  await page.click('button:has-text("Marquer comme rendu")');
  await page.waitForTimeout(100);
  assert.ok((await serverItem(page, 'neuromancien-3')).prets[0].rendu);
  await page.evaluate(() => { // un autre appareil pose une étiquette
    const { server } = globalThis.__double;
    const path = 'libraries/moi/items/neuromancien-3';
    server.documents.set(path, { ...server.documents.get(path), etiquettes: ['à relire'] });
    for (const device of server.devices) device.receive();
  });
  await page.click('.undo-bar button:has-text("Annuler")');
  await page.waitForTimeout(150);
  const { prets, etiquettes } = await serverItem(page, 'neuromancien-3');
  assert.equal(prets[0].rendu, null);
  assert.deepEqual(etiquettes, ['à relire']);
});

await parcours('Deux versions : la fiche demande laquelle garder, l\'Entretien aussi, un geste suffit', { settings: { vue: 'mur' } }, async ({ page, go }) => {
  await page.evaluate(async () => {
    const { server } = globalThis.__double;
    const path = 'libraries/moi/items/neuromancien-3';
    const item = server.documents.get(path);
    const avant = item.meta.titre;
    const revision = (id, apres, le, par) => ({ id, parents: [], le, par, champs: { 'meta.titre': { avant, apres } } });
    server.documents.set(path, { ...item, meta: { ...item.meta, titre: 'Neuromancer' }, revisions: [revision('a', 'Neuromancien (poche)', '2026-12-26T10:00:00.000Z', 'telephone-aaaaaa'), revision('b', 'Neuromancer', '2026-12-26T11:00:00.000Z', 'ordinateur-bbbbbb')] });
    for (const device of server.devices) device.receive();
  });
  await go('#/entretien');
  await page.waitForSelector('.upkeep-card .version');
  assert.match(await page.innerText('.upkeep-card h2'), /Deux versions/);
  if (process.env.CAPTURES) await page.screenshot({ path: `${process.env.CAPTURES}/versions-entretien.png` });
  await go('#/');
  await page.click('.tile[data-id="neuromancien-3"]');
  if (process.env.CAPTURES) await page.screenshot({ path: `${process.env.CAPTURES}/versions-fiche.png` });
  await page.click('.record .version:has-text("poche")');
  await page.waitForTimeout(150);
  const kept = await serverItem(page, 'neuromancien-3');
  assert.equal(kept.meta.titre, 'Neuromancien (poche)');
  assert.equal(kept.conflits, undefined);
  assert.equal(await page.locator('.record .version').count(), 0);
});

await parcours('Entretien : la question dit les deux années ; enregistrer passe au suivant, la bande en choisit un autre, « Annuler » revient', {}, async ({ page, go }) => {
  await page.evaluate(() => {
    const { server } = globalThis.__double;
    for (const id of ['comte-zero-4', 'neuromancien-3', 'malpertuis-13']) {
      const path = `libraries/moi/items/${id}`;
      const item = server.documents.get(path);
      server.documents.set(path, { ...item, preuves: { annee: [{ source: 'bnf', valeur: item.meta.annee }, { source: 'sudoc', valeur: item.meta.annee + 4 }] } });
    }
    for (const device of server.devices) device.receive();
  });
  await go('#/entretien');
  assert.match(await page.innerText('#upkeep-task'), /Quelle année, \d{4} ou \d{4}/);
  const first = await page.innerText('.upkeep-volume strong');
  await page.click('.upkeep-queue button >> nth=0');
  const second = await page.innerText('.upkeep-volume strong');
  assert.notEqual(second, first);
  await page.click('.choice-option:not(.is-other) >> nth=1');
  await page.click('.upkeep-card button:has-text("Enregistrer et suivant")');
  await page.waitForTimeout(150);
  assert.notEqual(await page.innerText('.upkeep-volume strong'), second);
  await page.click('.undo-bar button:has-text("Annuler")');
  await page.waitForTimeout(150);
  assert.equal(await page.innerText('.upkeep-volume strong'), second);
});

await parcours('Fiche : un livre relié par son traducteur s\'ouvre d\'un toucher', { settings: { vue: 'mur' }, ...phone }, async ({ page }) => {
  await page.tap('.tile[data-id="neuromancien-3"]');
  await page.tap('.tie:has(a:has-text("Jean Bonnefoy")) button[aria-label*="Le Guide du voyageur"]');
  await page.waitForFunction(() => /Guide du voyageur/.test(document.querySelector('.record h2')?.textContent));
});

await parcours('Réserve : elle mène à un volume, même dans une salle repliée ; au clavier, Entrée seulement', { settings: { vue: 'mur' } }, async ({ page }) => {
  await page.click('button:has-text("Tout replier")');
  const slider = page.locator('#reserve');
  await slider.focus();
  await page.keyboard.press('End');
  await page.waitForTimeout(100);
  assert.equal(await page.locator('.is-reached').count(), 0);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  assert.ok(await page.locator('.is-reached').isVisible());
  const box = await page.locator('.is-reached').boundingBox();
  assert.ok(box.height > 40 && box.y >= 0 && box.y < 860, JSON.stringify(box));
});

await parcours('Réserve : absente du téléphone, où la première couverture passe avant (S40, D9)', { settings: { vue: 'mur' }, ...phone }, async ({ page }) => {
  await page.waitForSelector('.hero .tile');
  assert.equal(await page.locator('#reserve').count(), 0);
});

await parcours('Mur : aucun nom de transition en double, l\'animation d\'ouverture avorterait', { settings: { vue: 'mur' }, reducedMotion: 'no-preference' }, async ({ page }) => {
  const names = await page.evaluate(() => [...document.querySelectorAll('.tile')].map((tile) => tile.style.viewTransitionName).filter(Boolean));
  assert.equal(new Set(names).size, names.length);
});

await parcours('Séries : ajouter le tome manquant depuis sa ligne', {}, async ({ page, go }) => {
  await go('#/serie');
  await page.click('button:has-text("Ajouter le tome 4 en wishlist")');
  await page.waitForTimeout(150);
  assert.equal(await page.locator('.series-strip .is-empty').count(), 0);
});

await parcours('Un nom devient un florilège', {}, async ({ page, go }) => {
  await go('#/index?sorte=personne&nom=hp+lovecraft');
  await page.click('button:has-text("En faire un florilège")');
  await page.waitForSelector('.anthology-list');
  assert.equal(await page.innerText('h1'), 'H. P. Lovecraft');
});

await parcours('3 000 volumes : l\'Index, une page de nom, les Séries et la recherche restent vifs', { copies: 60, settings: { vue: 'liste' } }, async ({ page }) => {
  const times = await page.evaluate(async () => {
    const wait = () => new Promise((resolve) => { requestAnimationFrame(() => setTimeout(resolve)); });
    const measure = async (hash) => { const start = performance.now(); location.hash = hash; await wait(); await wait(); return Math.round(performance.now() - start); };
    const found = { index: await measure('#/index'), nom: await measure('#/index?sorte=univers&nom=mythe+de+cthulhu'), series: await measure('#/serie'), collection: await measure('#/') };
    const field = document.querySelector('input[name="query"]');
    const start = performance.now();
    field.value = 'bonnefoy';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await wait();
    return { ...found, recherche: Math.round(performance.now() - start) };
  });
  for (const [name, time] of Object.entries(times)) assert.ok(time < 3000, `${name} : ${time} ms`);
  return Object.entries(times).map(([name, time]) => `${name} ${time} ms`).join(', ');
});

// Les vraies notices d'exemple, lues par l'analyseur du navigateur.
await parcours('BnF : les rôles des notices d\'exemple', {}, async ({ page }) => {
  const roles = await page.evaluate(async () => {
    const { parseResponse } = await import('/js/sources/bnf.js');
    const read = async (file) => parseResponse(await (await fetch(`/docs/samples/${file}`)).text());
    const all = [...await read('bnf-isbn.xml'), ...await read('bnf-gamme.xml'), ...await read('bnf-jdr.xml'), ...await read('bnf-film-ean.xml')];
    return all.map(({ type, meta }) => ({ type, titre: meta.titre, auteurs: meta.auteurs, contributions: meta.contributions }));
  });
  const has = (nom, role) => roles.some(({ contributions }) => contributions?.some((entry) => entry.nom === nom && entry.role === role));
  assert.ok(has('Armand Lanoux', 'prefacier'));
  assert.ok(has('Colette Becker', 'annotateur'));
  assert.ok(has('Guillaume Fournier', 'traducteur'));
  assert.ok(has('Guillaume Fournier', 'illustrateur'));
  assert.ok(roles.every(({ auteurs }) => !auteurs.includes('Armand Lanoux')), 'la liste des auteurs ne change pas');
  return `${roles.filter(({ contributions }) => contributions).length} notices sur ${roles.length} avec des rôles`;
});

await browser.close();
site.close();
console.log(failed ? `${failed} parcours en échec` : 'Tous les parcours passent.');
process.exit(failed ? 1 : 0);
