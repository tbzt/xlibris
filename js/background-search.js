// Recherche de fond (S123) : tant que l'application est ouverte, ce qui manque aux fiches se cherche tout seul, d'un volume à
// l'autre, sans lots à relancer. Rien n'est écrit dans la fiche sans validation : la réponse y attend (« trouve »), comme depuis S113.
//
// Trois volumes à la fois au plus, dont un seul disque ; MusicBrainz garde sa propre cadence (une requête par seconde). Le relais de lecture n'y
// sert que sur demande (S153) : « Relire les pages » Philibert et Black Book gardées par vos fiches, une à la fois, jamais le GRoG. En suspens : hors ligne, page cachée, Scanner ouvert, données mobiles ou économie de données (sauf accord), pause.
// Un seul onglet (navigator.locks), un seul appareil à la fois (js/lease.js, S130).
// Seuls les champs de la recherche sont écrits : une fiche modifiée au même moment sur un autre appareil n'est pas écrasée.

import { isMusicType } from './catalog.js';
import { answerItem, answerWithPlace, codeOf, coverAnswer, findingOf, genreAnswer, lacksPlace, toCover, toPlace, toSearch, toSharpen } from './completion.js';
import { localDay } from './day.js';
import { withSuspicion } from './diagnosis.js';
import { disagreements } from './evidence.js';
import { buildPiles } from './piles.js';
import { getRelay } from './keys.js';
import { pagesProgress, readInto, shopPageOf, speaksOf, toReadFirst, toReadPages } from './pages.js';
import { compareToSources, lacksRoles } from './recheck.js';
import { currentKeys, lookupReport } from './sources/index.js';
import { findSummary } from './sources/summaries.js';
import { toSummarize, withSummary } from './blurb.js';
import { repriseProgress, reviseItem, toRevise, universeAsWritten, wantsUniverse } from './reprise.js';
import { lookupCovers } from './sources/covers.js';
import { findGenre, findSeries } from './sources/editions.js';
import { fromUrl } from './sources/productpage.js';
import { findForItem, rangeNamesFor } from './sources/wikidata.js';
import { parseCode } from './isbn.js';
import { RENEW_MS } from './lease.js';
import { canEditLibrary, claimSearch, getItems, getLibrary, getStatus, getSync, getUpkeep, patchItems, releaseSearch, saveUpkeep, subscribe } from './store.js';
import { refusedFor, withReprise } from './upkeep.js';

const WORKERS = 3;
const WAKE_MS = 4000; // sans changement avant de reprendre : la bibliothèque a fini d'arriver, un ajout a fini de s'écrire
const FLUSH_COUNT = 20;
const FLUSH_MS = 15000;
const BREAKDOWN = 3; // recherches de suite sans aucune réponse : les sources ou le réseau ne vont pas, on attend
const ELSEWHERE_MS = 60 * 1000;
const REST_MS = 5 * 60 * 1000; // doublé à chaque attente sans réponse entre-temps, une heure au plus
const MAX_REST_MS = 60 * 60 * 1000;
const SAME_SOURCE_DOWN = 5; // volumes de suite où la même source manque : on l'attend une fois, plutôt que de tout reporter de sept jours
const IDLE_MS = 30 * 1000; // sans geste : l'écran peut être redessiné
const PAGE_GAP_MS = 4000; // entre deux pages d'une boutique
const SLOW_GAP_MS = 10000; // SensCritique, Letterboxd (S176)
const SUMMARY_GAP_MS = 3000; // entre deux résumés : la BnF refuse les rafales (S189)
const PAGES_KEY = 'bibliotheque.relecture'; // { bibliothèque: jour } ; sur cet appareil, comme l'adresse du relais
const MOBILE_KEY = 'bibliotheque.horsWifi'; // sur cet appareil
const PAUSE_KEY = 'bibliotheque.rechercheEnPause'; // sur cet appareil

const today = () => localDay();
const newCount = () => ({ faits: 0, found: 0, none: 0, down: 0, others: 0, errors: [], resumes: 0, comparees: 0, conflits: 0 });
const state = { running: false, elsewhere: false, comparing: false, allowMobile: false, current: new Map(), ...newCount() };
const failed = new Set(); // aucune source n'a répondu pendant cette visite : on passe aux suivants
const tried = new Set(); // déjà cherchés pendant cette visite, sous ce code
const compared = new Set();
const revised = new Set(); // S152 : repris pendant cette visite, ou essayés sans réponse (revisedInVain)
const revisedInVain = new Map(); // id → sources qui manquaient
const pagesTried = new Map(); // S153 : id → erreur, ou null ; pages lues ou essayées pendant cette visite
let lastPage = 0;
const summarized = new Set(); // S189 : résumés demandés pendant cette visite
let lastSummary = 0;
const summaryFailed = new Set();
const refusing = new Set(); // sites qui ont refusé une page : on ne leur demande plus rien avant la prochaine ouverture (S176)
const hostOf = (item) => new URL(shopPageOf(item)).hostname;
const listeners = new Set();
let results = []; // réponses pas encore écrites : [{ id, code, apply }]
let inHand = null; // fiche affichée dans l'Entretien : ce qu'on y coche ou tape ne doit pas être redessiné
let flushTimer = 0;
let wakeTimer = 0;
let misses = 0;
let restUntil = 0;
let restMs = REST_MS;
let restTimer = 0;
let lastGesture = 0;
const downInRow = new Map(); // source → volumes de suite où elle n'a pas répondu
const waitedFor = new Set(); // sources déjà attendues pendant cette visite
let openLibrary = null;

const notify = () => { for (const listener of listeners) listener(); };
export function onSearch(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let memo = null;
const pilesKey = () => [getItems(), getUpkeep(), today(), failed.size];
const isCurrent = (key) => Boolean(memo) && key.every((value, index) => value === memo.key[index]);
/** Les piles de l'Entretien, calculées une fois tant que rien ne change. */
export function pilesNow() {
  const key = pilesKey();
  if (!isCurrent(key)) memo = { key, library: getLibrary()?.id, piles: buildPiles(getItems(), getUpkeep() ?? null, today(), failed) };
  return memo.piles;
}
/** S198 : ce que l'on sait déjà, sans rien calculer → { piles, current } ; piles : les dernières de cette bibliothèque, ou null. */
export const pilesKnown = () => ({ piles: memo?.library === getLibrary()?.id ? memo?.piles ?? null : null, current: isCurrent(pilesKey()) });

export const isPaused = () => { try { return localStorage.getItem(PAUSE_KEY) === '1'; } catch { return false; } };
/** Données mobiles ou économie de données, quand le navigateur le dit (Chrome). */
export const isMetered = () => Boolean(navigator.connection?.saveData || navigator.connection?.type === 'cellular');

/** Hors Wi-Fi aussi (S153) : réglé dans la Collation, retenu sur cet appareil. */
export const isMobileAllowed = () => { try { return localStorage.getItem(MOBILE_KEY) === '1'; } catch { return false; } };

/** Pourquoi la recherche attend : 'pause', 'horsLigne', 'mobile', 'panne', 'ailleurs' (un autre onglet s'en charge), 'appareil' (un autre appareil), ou null si elle peut avancer. */
function hold() {
  if (isPaused()) return 'pause';
  if (!navigator.onLine) return 'horsLigne';
  if (isMetered() && !state.allowMobile && !isMobileAllowed()) return 'mobile';
  if (Date.now() < restUntil) return 'panne';
  return { onglet: 'ailleurs', appareil: 'appareil' }[state.elsewhere] ?? null;
}
const isReady = () => getStatus() === 'ready' && canEditLibrary() && getUpkeep() !== undefined && !getSync().fromCache;
export const screenName = () => document.getElementById('view')?.dataset.screen;
/** Réseau coupé ou page cachée : ce qui échoue à ce moment-là ne dit rien des catalogues. */
export const isCutOff = () => !navigator.onLine || document.visibilityState !== 'visible';
const mayRun = () => isReady() && [null, 'ailleurs', 'appareil'].includes(hold()) && !isCutOff() && screenName() !== 'scanner';

const keyOf = (item) => `${item.id}|${codeOf(item)}`;
/** « Tout reprendre » (S152) : jour où la reprise de cette bibliothèque a été lancée, ou null ; fiches qui l'attendent encore. */
const repriseDay = () => getUpkeep()?.reprise?.[getLibrary()?.id] ?? null;
const toRedo = () => toRevise(getItems(), repriseDay()).filter(({ id }) => !revised.has(id));
/** Une fiche à reprendre n'est pas aussi cherchée : les mêmes sources seraient interrogées deux fois. */
function waiting() {
  const redo = new Set(toRedo().map(({ id }) => id));
  return pilesNow().chercher.filter((item) => !redo.has(item.id) && !tried.has(keyOf(item)));
}
/** Pages de boutique (S153) : jour où leur lecture a été lancée ici, ou null ; celles qui restent. */
const readDays = () => { try { return JSON.parse(localStorage.getItem(PAGES_KEY)) ?? {}; } catch { return {}; } };
const pagesDay = () => readDays()[getLibrary()?.id] ?? null;
const pagesLeft = () => (getRelay() ? toReadPages(getItems(), pagesDay()).filter((item) => !pagesTried.has(item.id) && !refusing.has(hostOf(item))) : []);
function pagesState() {
  const depuis = pagesDay();
  const { total, faites } = pagesProgress(getItems(), depuis ?? '');
  const ready = results.filter(({ kind }) => kind === 'page').length;
  return { depuis, total, faites: depuis ? Math.min(total, faites + ready) : 0, nouvelles: toReadFirst(getItems()).length, relais: Boolean(getRelay()), erreurs: [...pagesTried.values()].filter(Boolean) };
}
/** Résumés qui manquent (S189), cherchés tout seuls après le reste : une fiche à la fois. */
const summariesLeft = () => toSummarize(getItems(), today()).filter(({ id }) => !summarized.has(id));
/** Fiches jamais comparées aux sources ; un disque ne se compare pas. */
const toCompare = () => getItems().filter((item) => (!item.controle || lacksRoles(item)) && codeOf(item) && !compared.has(item.id) && !isMusicType(item.type));

/** Les réponses pas encore écrites comptent : la barre suit chaque fiche, l'écriture vient par lots. */
function repriseState() {
  const depuis = repriseDay();
  if (!depuis) return null;
  const { total, faites } = repriseProgress(getItems(), depuis);
  const ready = results.filter(({ id, kind }) => kind === 'revise' && !revisedInVain.has(id)).length;
  return { depuis, enVain: revisedInVain.size, absentes: [...new Set([...revisedInVain.values()].flat())], total, faites: Math.min(total, faites + ready) };
}

/** Où en est la recherche, pour l'Entretien. */
export const getSearch = () => ({
  ...state, attente: hold(), reste: new Set([...waiting(), ...toRedo(), ...pagesLeft(), ...summariesLeft()].map(({ id }) => id)).size + [...state.current.values()].filter(({ kind }) => kind !== 'compare').length,
  titre: [...state.current.values()][0]?.item.meta.titre ?? null, aComparer: toCompare().length,
  reprise: repriseState(), pages: pagesState(),
});

const refused = (id) => refusedFor(getUpkeep(), id);

function keep(result) {
  results.push(result);
  if (results.length >= FLUSH_COUNT) flushWhenQuiet();
  else flushTimer ||= setTimeout(flushWhenQuiet, FLUSH_MS);
}

/** Écrire redessine l'écran ouvert : ailleurs que dans l'Entretien, on attend trente secondes sans geste, ou qu'on change d'écran. */
function flushWhenQuiet() {
  clearTimeout(flushTimer);
  flushTimer = 0;
  if (screenName() === 'entretien' || Date.now() - lastGesture >= IDLE_MS) flush();
  else if (results.length) flushTimer = setTimeout(flushWhenQuiet, WAKE_MS);
}

/** Les catalogues ne vont pas : on attend, puis on reprend ce qui n'a pas eu de réponse. */
function rest() {
  restUntil = Date.now() + restMs;
  misses = 0;
  clearTimeout(restTimer);
  restTimer = setTimeout(retry, restMs);
  restMs = Math.min(restMs * 2, MAX_REST_MS);
}
function retry() {
  clearTimeout(restTimer);
  restUntil = 0;
  misses = 0;
  for (const id of failed) for (const key of tried) if (key.startsWith(`${id}|`)) tried.delete(key);
  failed.clear();
  for (const id of revisedInVain.keys()) revised.delete(id);
  revisedInVain.clear();
  for (const [id, error] of pagesTried) if (error) pagesTried.delete(id);
  for (const id of summaryFailed) summarized.delete(id);
  summaryFailed.clear();
  notify();
  wake();
}
/** Une même source absente cinq volumes de suite : on l'attend une fois ; si elle manque encore après, on continue sans elle. */
function noteOutages(pannes) {
  for (const name of downInRow.keys()) if (!pannes.includes(name)) downInRow.delete(name);
  for (const name of pannes) {
    downInRow.set(name, (downInRow.get(name) ?? 0) + 1);
    if (downInRow.get(name) < SAME_SOURCE_DOWN || waitedFor.has(name)) continue;
    waitedFor.add(name);
    rest();
  }
}

/** Fiche en cours de saisie, ou null : sa réponse attend qu'on l'ait quittée pour s'écrire. */
export function holdItem(id) {
  if (id === inHand) return;
  inHand = id;
  if (results.length) flushTimer ||= setTimeout(flushWhenQuiet, WAKE_MS);
}

/** Écrit les réponses sur les fiches telles qu'elles sont maintenant ; un volume supprimé ou dont le code a changé est laissé. */
function flush() {
  clearTimeout(flushTimer);
  flushTimer = 0;
  const ready = results.filter(({ id }) => id !== inHand);
  results = results.filter(({ id }) => id === inHand);
  if (!ready.length || getLibrary()?.id !== openLibrary || !canEditLibrary()) return;
  const byId = new Map(getItems().map((item) => [item.id, item]));
  const pairs = ready.flatMap(({ id, code, apply }) => {
    const item = byId.get(id);
    if (!item || codeOf(item) !== code) return [];
    const next = apply(item);
    return next === item ? [] : [[item, next]];
  });
  if (pairs.length) patchItems(pairs);
}

/** Les sources de couvertures viennent d'être demandées avec les autres : une seule muette, et l'image se redemandera (S174). */
const withReportCover = (item, report, date) => (toCover([item], date).length ? coverAnswer(item, report, date) : item);

/** Un volume : ce que disent les sources de son code, puis le genre de ses autres éditions s'il n'en a toujours pas de précis. */
async function search(item) {
  const date = today();
  const steps = [];
  const apply = (current) => steps.reduce((now, step) => step(now), current);
  let pannes = [];
  let other = false;
  if (toSearch([item], date).length) { // sinon, déjà cherché sous son code : il ne lui manque qu'un genre précis
    const report = await lookupReport(codeOf(item));
    pannes = report.pannes;
    if (pannes.length && isCutOff()) throw new Error('connexion perdue');
    const answer = (current) => withReportCover(answerItem(current, report, date, { withSuspicion, refused: refused(current.id) }), report, date);
    other = Boolean(answer(item).soupcon) && !item.soupcon;
    steps.push(answer);
  }
  if (toPlace([apply(item)], date).length) { // avant le genre : la série peut lever un soupçon
    try {
      const place = await findSeries(item, getItems());
      const answer = steps.pop() ?? ((current) => current);
      steps.push((current) => answerWithPlace(current, answer, place, date));
      other = Boolean(apply(item).soupcon) && !item.soupcon;
    } catch (error) {
      if (!steps.length) throw error;
      pannes = [...new Set([...pannes, 'bnf'])];
    }
  }
  if (!steps.length && toCover([item], date).length) {
    const covers = await lookupCovers(item);
    if (covers.pannes.length && isCutOff()) throw new Error('connexion perdue');
    pannes = covers.pannes;
    steps.push((current) => coverAnswer(current, covers, date));
  }
  if (!other && toSharpen([apply(item)], date).length) {
    try {
      const found = await findGenre(item);
      steps.push((current) => genreAnswer(current, found, date));
    } catch (error) {
      if (!steps.length) throw error;
      pannes = [...pannes, 'editions']; // la première réponse est gardée ; le genre se redemandera à la prochaine visite
      failed.add(item.id);
    }
  }
  noteOutages(pannes);
  const next = apply(item);
  const found = Boolean(findingOf(next, refused(item.id)));
  state[other ? 'others' : found ? 'found' : pannes.length ? 'down' : 'none'] += 1;
  return apply;
}

async function compare(item) {
  const { groups, pannes } = await lookupReport(codeOf(item));
  const date = today();
  const apply = (current) => compareToSources(current, groups, date, { pannes }).item; // inconnue des sources : notée comme contrôlée
  const next = apply(item);
  state.comparees += 1;
  if (next.soupcon) state.others += 1;
  else if (disagreements(next).length) state.conflits += 1;
  return apply;
}

/** S152 : la fiche entière, redemandée à ses sources, et son univers à Wikidata. */
async function revise(item) {
  const date = today();
  const [asked, found, placed] = await Promise.allSettled([
    parseCode(codeOf(item)) ? lookupReport(codeOf(item)) : null,
    wantsUniverse(item) ? findForItem(item, rangeNamesFor(item)) : null,
    lacksPlace(item) ? findSeries(item, getItems()) : null,
  ]);
  if (asked.status === 'rejected') throw asked.reason;
  const report = asked.value;
  const pannes = [...new Set([...(report?.pannes ?? []), ...(found.status === 'rejected' ? ['wikidata'] : []), ...(placed.status === 'rejected' ? ['bnf'] : [])])];
  if (pannes.length && isCutOff()) throw new Error('connexion perdue');
  const work = found.value?.monde ? { wikidata: found.value.wikidata, univers: universeAsWritten(found.value.monde, getItems()) } : null;
  noteOutages(pannes);
  const apply = (current) => {
    const answer = (now) => {
      const next = reviseItem(now, { report, work, pannes }, date, { refused: refused(now.id) });
      return report ? withReportCover(next, report, date) : next;
    };
    return placed.status === 'fulfilled' && lacksPlace(current) ? answerWithPlace(current, answer, placed.value, date) : answer(current);
  };
  const next = apply(item);
  if (!next.recherches?.reprise || next.recherches.reprise < date) revisedInVain.set(item.id, pannes); // une source nécessaire manquait
  if (next.soupcon && !item.soupcon) state.others += 1;
  else if (findingOf(next, refused(item.id))) state.found += 1;
  return apply;
}

/** S173 : un volume collationné depuis sa fiche, demandé tout de suite aux catalogues. → sources qui n'ont pas répondu. */
export async function collateNow(id) {
  const item = getItems().find((entry) => entry.id === id);
  revisedInVain.delete(id);
  const apply = await revise(item);
  const current = getItems().find((entry) => entry.id === id);
  const next = current && codeOf(current) === codeOf(item) ? apply(current) : current;
  if (next !== current) patchItems([[current, next]]);
  results = results.filter((entry) => entry.id !== id); // la même réponse, demandée plus tôt en fond
  tried.add(keyOf(item));
  revised.add(id);
  const pannes = revisedInVain.get(id) ?? [];
  notify();
  return pannes;
}

/** S153 : la page de boutique que la fiche garde, relue par le relais. */
async function readPage(item) {
  const date = today();
  const url = shopPageOf(item);
  await new Promise((resolve) => { setTimeout(resolve, Math.max(0, lastPage + (/senscritique|letterboxd/.test(url) ? SLOW_GAP_MS : PAGE_GAP_MS) - Date.now())); });
  if (isCutOff()) throw new Error('connexion perdue');
  lastPage = Date.now();
  let page;
  try {
    [page] = await fromUrl(url, getRelay());
  } catch (error) {
    if (error.status === 429) refusing.add(new URL(url).hostname);
    if (![200, 404].includes(error.status)) throw error;
    pagesTried.set(item.id, `${item.meta.titre} : ${error.message}`);
    return (current) => ({ ...current, recherches: { ...current.recherches, page: date } }); // page retirée ou devenue autre chose : inutile d'y revenir
  }
  if (!speaksOf(item, page, page.fields.ids?.pageUrl, { loose: true })) {
    pagesTried.set(item.id, `${item.meta.titre} : la page parle de « ${page.fields.meta.titre} »`);
    return (current) => ({ ...current, recherches: { ...current.recherches, page: date } });
  }
  const apply = (current) => readInto(current, page, date, { refused: refused(current.id) });
  if (findingOf(apply(item), refused(item.id))) state.found += 1;
  return apply;
}

/** S189 : le résumé va droit dans la fiche, sous sa source ; il ne remplace rien, et « Modifier » le corrige ou l'efface. */
async function summarize(item) {
  await new Promise((resolve) => { setTimeout(resolve, Math.max(0, lastSummary + SUMMARY_GAP_MS - Date.now())); });
  if (isCutOff()) throw new Error('connexion perdue');
  lastSummary = Date.now();
  const found = await findSummary(item, currentKeys());
  if (found) state.resumes += 1;
  const date = today();
  return (current) => withSummary(current, found, date);
}

function nextJob() {
  // Un disque à la fois : MusicBrainz et Discogs comptent les requêtes à la minute.
  const music = [...state.current.values()].some(({ item }) => isMusicType(item.type));
  const left = waiting();
  const item = left.find(({ type }) => !music || !isMusicType(type));
  if (item) {
    tried.add(keyOf(item));
    return { item, kind: 'search' };
  }
  const redo = toRedo();
  const again = redo.find(({ type }) => !music || !isMusicType(type));
  if (again) {
    revised.add(again.id);
    return { item: again, kind: 'revise' };
  }
  if (![...state.current.values()].some(({ kind }) => kind === 'page')) { // une page à la fois
    const [kept] = pagesLeft();
    if (kept) {
      pagesTried.set(kept.id, null);
      return { item: kept, kind: 'page' };
    }
  }
  if (!left.length && !redo.length && ![...state.current.values()].some(({ kind }) => kind === 'summary')) {
    const [bare] = summariesLeft();
    if (bare) {
      summarized.add(bare.id);
      return { item: bare, kind: 'summary' };
    }
  }
  if (left.length || redo.length || !state.comparing) return null; // il ne reste que des disques, et l'un d'eux est en cours
  const [other] = toCompare();
  if (!other) return null;
  compared.add(other.id);
  return { item: other, kind: 'compare' };
}

let leaseLost = false; // un autre appareil a repris la recherche (celui-ci dormait)

async function worker(rank) {
  while (mayRun() && !leaseLost && getLibrary()?.id === openLibrary) {
    const job = nextJob();
    if (!job) return;
    state.current.set(rank, job);
    notify();
    const { item } = job;
    try {
      const apply = await { search, revise, compare, page: readPage, summary: summarize }[job.kind](item);
      misses = 0;
      if (Date.now() >= restUntil) restMs = REST_MS;
      if (getLibrary()?.id === openLibrary) keep({ id: item.id, code: codeOf(item), apply, kind: job.kind });
    } catch (error) {
      if (isCutOff()) { // à reprendre tel quel au retour
        ({ search: tried, revise: revised, compare: compared, page: pagesTried, summary: summarized })[job.kind].delete(job.kind === 'search' ? keyOf(item) : item.id);
      } else {
        if (job.kind === 'search') failed.add(item.id);
        if (job.kind === 'revise') revisedInVain.set(item.id, []);
        if (job.kind === 'summary') summaryFailed.add(item.id);
        if (job.kind === 'page') pagesTried.set(item.id, `${item.meta.titre} : ${error.message}`);
        state.errors.push(`${item.meta.titre} : ${error.message}`);
        misses += 1;
        if (misses >= BREAKDOWN) rest();
      }
    } finally {
      state.faits += 1;
      state.current.delete(rank);
      notify();
    }
  }
}

async function run() {
  if (state.running || !mayRun()) return;
  if (getLibrary()?.id !== openLibrary) { // autre bibliothèque : tout repart de zéro
    if (openLibrary) state.comparing = false; // demandée pour l'autre ; à la première recherche, la demande vient d'être faite ici
    openLibrary = getLibrary()?.id;
    results = [];
    for (const memory of [failed, tried, compared, revised, revisedInVain, pagesTried, summarized, summaryFailed]) memory.clear();
  }
  if (!waiting().length && !toRedo().length && !pagesLeft().length && !summariesLeft().length && !state.comparing) return;
  state.running = true;
  Object.assign(state, newCount());
  notify();
  const work = async (lock) => {
    state.elsewhere = lock === null ? 'onglet' : false;
    if (state.elsewhere) return;
    const library = openLibrary;
    state.elsewhere = await claimSearch(library) ? false : 'appareil';
    if (state.elsewhere) return;
    leaseLost = false;
    const renewing = setInterval(async () => {
      if (isCutOff()) return;
      leaseLost = !await claimSearch(library);
      if (leaseLost) state.elsewhere = 'appareil';
    }, RENEW_MS);
    try {
      await Promise.all(Array.from({ length: WORKERS }, (_, rank) => worker(rank)));
    } finally {
      clearInterval(renewing);
      if (!leaseLost) releaseSearch(library);
    }
  };
  try {
    if (navigator.locks) await navigator.locks.request('bibliotheque-recherche', { ifAvailable: true }, work);
    else await work();
  } finally {
    flushWhenQuiet();
    if (state.comparing && !toCompare().length) state.comparing = false;
    state.running = false;
    notify();
    wake(state.elsewhere ? ELSEWHERE_MS : WAKE_MS); // une fiche a pu changer pendant ce temps ; sans rien à chercher, rien ne part
  }
}

function wake(delay = WAKE_MS) {
  clearTimeout(wakeTimer);
  wakeTimer = setTimeout(run, delay);
}

/** Pause ou reprise, retenue sur cet appareil. */
export function pauseSearch(paused) {
  try {
    if (paused) localStorage.setItem(PAUSE_KEY, '1');
    else localStorage.removeItem(PAUSE_KEY);
  } catch { /* stockage refusé : la pause ne tient que le temps de le dire */ }
  if (paused) state.comparing = false;
  else wake(0);
  notify();
}
/** Chercher maintenant, même en données mobiles, jusqu'à la fermeture de l'application. */
export function searchNow() {
  state.allowMobile = true;
  if (restUntil) retry(); // les volumes restés sans réponse sont repris aussi
  wake(0);
  notify();
}
/** S152 : reprend toute la bibliothèque, ou s'arrête là ; ce qui est déjà repris le reste. */
export function reviseAll(on = true) {
  revised.clear();
  revisedInVain.clear();
  saveUpkeep(withReprise(getUpkeep(), getLibrary().id, on ? today() : null));
  if (on && isPaused()) pauseSearch(false);
  if (on) searchNow();
  else notify();
}
/** S153 : relit par le relais les pages de boutique que vos fiches gardent, ou s'arrête là. Continue à la prochaine ouverture, sur cet appareil. */
export function readPages(on = true) {
  pagesTried.clear();
  const days = readDays();
  const { [getLibrary().id]: _, ...others } = days;
  // Des pages jamais relues : celles-là seulement, à partir du premier jour possible ; sinon toutes, à partir d'aujourd'hui.
  const since = toReadFirst(getItems()).length ? '0001-01-01' : today();
  try { localStorage.setItem(PAGES_KEY, JSON.stringify(on ? { ...others, [getLibrary().id]: since } : others)); } catch { /* stockage refusé : rien ne se lance */ }
  if (on && isPaused()) pauseSearch(false);
  if (on) searchNow();
  else notify();
}
/** S153 : chercher aussi hors Wi-Fi, ou l'attendre de nouveau. */
export function allowMobileData(on) {
  try {
    if (on) localStorage.setItem(MOBILE_KEY, '1');
    else localStorage.removeItem(MOBILE_KEY);
  } catch { /* stockage refusé : le réglage ne tient pas */ }
  state.allowMobile = on;
  if (on) wake(0);
  notify();
}
/** Compare aussi les fiches jamais contrôlées, à la suite ; à la demande seulement. */
export function compareAll(on = true) {
  if (on && isPaused()) pauseSearch(false); // demandé exprès : la pause est levée
  state.comparing = on;
  if (on) searchNow();
  else notify();
}

/** Lancé une fois par l'application. */
export function watchSearch() {
  let seen = '';
  let seenItems = null;
  subscribe(() => {
    if (state.running) return;
    const items = getItems();
    const key = [getStatus(), getLibrary()?.id, items.length, getSync().fromCache, getUpkeep() !== undefined].join();
    if (key === seen && items === seenItems) return;
    seen = key;
    seenItems = items;
    wake();
  });
  window.addEventListener('online', () => { notify(); wake(); });
  window.addEventListener('offline', notify);
  window.addEventListener('hashchange', () => { flush(); wake(); }); // le Scanner vient peut-être de se fermer
  const gesture = () => { lastGesture = Date.now(); };
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove']) window.addEventListener(type, gesture, { passive: true, capture: true });
  navigator.connection?.addEventListener?.('change', () => { notify(); wake(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') wake();
    else flush();
  });
  window.addEventListener('pagehide', flush);
}
