// Résumés d'un livre (S189), cherchés à part du reste. Services sans relais, une requête après l'autre : la BnF refuse les rafales (429).
// Deux usages : findSummary() garde le premier qui convient (recherche de fond) ; eachSummary() les rend tous, pour choisir dans la fiche (S190).
//
// Essai du 2027-01-01, 130 notices au hasard : la BnF ou le Sudoc résument 24 des 41 livres parus en 2019 et 2023, mais 6 des 44 parus de 1985
// à 2003. Inventaire (S190) n'a pas de résumé à lui : il rend ceux d'Open Library ou de la BnF, et surtout l'article de Wikipédia sur l'œuvre
// (11 des 12 livres connus essayés).

import { bestSummary, sameText, summaryFromEditions, tidySummary } from '../blurb.js';
import { parseCode } from '../isbn.js';
import { editionsOf, noticesOfIsbn as fromBnf } from './bnf.js';
import { fetchFrom } from './common.js';
import { lookupByCode as fromGoogle, search as searchGoogle } from './googlebooks.js';
import { summariesOf } from './inventaire.js';
import { lookupByCode as fromSudoc } from './sudoc.js';

const named = ({ meta: told = {} }, { meta }) => [told.titre, told.serie].some((name) => name && [meta.titre, meta.serie, meta.gamme].some((mine) => mine && sameText(mine, name)));
const WIKIPEDIA = 'https://fr.wikipedia.org';
const withoutParenthesis = (title) => title.replace(/\s*\([^)]*\)$/, '');

/** Les premières lignes d'un article, sans la suite, qui raconte souvent la fin. docs/samples/wikipedia-intro.json ; CORS par origin=*. */
export async function wikipediaIntro(title) {
  const params = new URLSearchParams({ action: 'query', prop: 'extracts', exintro: 1, explaintext: 1, redirects: 1, titles: title, format: 'json', formatversion: 2, origin: '*' });
  return (await fetchFrom('wikipedia', `${WIKIPEDIA}/w/api.php?${params}`)).query?.pages?.[0]?.extract ?? null;
}

/** Les démarches, dans l'ordre de confiance : chacune rend [{ texte, source, lien?, doute? }]. doute : à montrer, jamais à prendre d'office. */
function stepsFor(item, keys) {
  const { meta, ids } = item;
  const isbn = parseCode(ids?.isbn ?? '')?.isbn13;
  const author = meta.auteurs?.[0];
  const from = (source, texts) => texts.map((texte) => ({ texte, source }));
  let linked = null; // réponse d'Inventaire, lue une fois pour deux démarches
  const inventaire = () => (linked ??= summariesOf({ isbn, wikidata: ids?.wikidata }).catch((error) => { linked = null; throw error; }));
  return [
    isbn && (async () => from('bnf', (await fromBnf(isbn)).filter((fields) => named(fields, item)).map(({ notes }) => notes))),
    isbn && (async () => from('sudoc', (await fromSudoc(isbn)).filter(({ fields }) => named(fields, item)).map(({ fields }) => fields.notes))),
    meta.titre && author && (async () => from('bnf', summaryFromEditions(await editionsOf(meta.titre, author), item, { all: true }))),
    keys.googlebooks && isbn && (async () => from('googlebooks', (await fromGoogle(isbn, keys)).filter(({ fields }) => named(fields, item)).map(({ fields }) => fields.notes))),
    keys.googlebooks && meta.titre && author && (async () => from('googlebooks', summaryFromEditions((await searchGoogle(`intitle:"${meta.titre}" inauthor:"${author}"`, keys)).map(({ fields }) => fields), item, { all: true }))),
    (isbn || ids?.wikidata) && (async () => (await inventaire()).filter(({ texte }) => texte)),
    (isbn || ids?.wikidata) && (async () => {
      const article = (await inventaire()).find(({ article: title }) => title);
      if (!article) return [];
      return [{ texte: await wikipediaIntro(article.article), source: 'wikipedia', lien: article.lien, doute: !sameText(withoutParenthesis(article.article), meta.titre) }];
    }),
  ].filter(Boolean);
}

const PATIENCE_MS = 4000;
/** Une démarche ; refusée parce qu'on va trop vite (429), elle est retentée une fois, un peu plus tard. */
async function patiently(ask, patience) {
  try {
    return await ask();
  } catch (error) {
    if (error.status !== 429) throw error;
    await new Promise((resolve) => { setTimeout(resolve, patience); });
    return ask();
  }
}

/** → { resume, source, lien? } ou null. Lève une erreur si rien n'est trouvé et qu'une source n'a pas répondu : à redemander. */
export async function findSummary(item, keys = {}, { patience = PATIENCE_MS } = {}) {
  let failure = null;
  let short = null; // une ligne seulement : gardée si personne ne dit mieux
  for (const ask of stepsFor(item, keys)) {
    try {
      const told = (await patiently(ask, patience)).filter(({ doute }) => !doute);
      const resume = bestSummary(told.map(({ texte }) => texte), { langue: item.meta.langue });
      if (!resume) continue;
      const { source, lien } = told.find(({ texte }) => tidySummary(texte) === resume);
      const found = { resume, source, ...(lien ? { lien } : {}) };
      if (resume.length >= 120) return found;
      if (resume.length > (short?.resume.length ?? 0)) short = found;
    } catch (error) {
      failure ??= error;
    }
  }
  if (!short && failure) throw failure;
  return short;
}

const PER_SOURCE = 3; // un classique en a dix à la BnF
/** Les résumés différents, trois par source au plus, un par un, à mesure qu'ils arrivent ({ resume, source, lien? }) ; une source muette est nommée à la fin : { pannes }. */
export async function* eachSummary(item, keys = {}, { patience = PATIENCE_MS } = {}) {
  const given = {};
  const seen = [item.resume].filter(Boolean);
  const pannes = [];
  for (const ask of stepsFor(item, keys)) {
    let told = [];
    try {
      told = await patiently(ask, patience);
    } catch (error) {
      pannes.push(error.message.split(' : ')[0]);
    }
    for (const { texte, source, lien } of told) {
      const resume = tidySummary(texte);
      if (!resume || given[source] >= PER_SOURCE || seen.some((other) => sameText(other.slice(0, 90), resume.slice(0, 90)))) continue;
      seen.push(resume);
      given[source] = (given[source] ?? 0) + 1;
      yield { resume, source, ...(lien ? { lien } : {}) };
    }
  }
  yield { pannes: [...new Set(pannes)] };
}
