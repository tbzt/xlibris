// Inventaire (inventaire.io), base libre et collaborative de livres, reliée à Wikidata (S51). Échantillon :
// docs/samples/inventaire-isbn.json. Sans clé, CORS ouvert pour l'API ; plus pour les images (relevé du 2026-12-25) : affichées, mais ni gardées hors ligne ni lisibles pour la teinte du dos.
// Notices souvent maigres (titre et couverture), d'où sa place en fin de priorité ; mais elle connaît des JdR français
// récents ou épuisés que les catalogues ignorent, et c'est la source qui donne le plus de couvertures.

import { formFromWikidata, genreFromWikidata, stylesFromWikidata } from '../genre.js';
import { parseCode } from '../isbn.js';
import { normalize } from '../search.js';
import { candidate, fetchFrom, yearFrom } from './common.js';

export const name = 'inventaire';
export const handles = ['livre', 'bd', 'comics', 'manga', 'jdr'];
export const codes = ['isbn'];

const SERVICE = 'https://inventaire.io';
// Entités liées demandées avec l'édition : œuvre, auteur, scénariste, illustrateur, éditeur, série.
const RELATIVES = ['P629', 'P50', 'P58', 'P110', 'P123', 'P179'].map((property) => `wdt:${property}`).join('|');
// Langues : identifiants Wikidata.
const LANGUAGES = {
  Q150: 'fr', Q1860: 'en', Q188: 'de', Q1321: 'es', Q652: 'it', Q5287: 'ja', Q5146: 'pt', Q7411: 'nl',
};

/** Réponse de /api/entities/by-uris → champs de l'édition, ou null si l'ISBN est inconnu. */
export function editionToFields(response, isbn13) {
  const entities = response?.entities ?? {};
  const uri = `isbn:${isbn13}`;
  const edition = entities[response?.redirects?.[uri] ?? uri];
  const all = (entity, property) => entity?.claims?.[`wdt:${property}`] ?? [];
  const title = all(edition, 'P1476')[0];
  if (!title) return null;
  const labelOf = (id) => {
    const labels = entities[id]?.labels ?? {};
    return labels.fr ?? labels.fromclaims ?? labels.en ?? Object.values(labels)[0] ?? null;
  };
  const works = all(edition, 'P629');
  const work = works.length === 1 ? entities[works[0]] : null; // un recueil de plusieurs œuvres n'a pas une série ni un tome
  // Un nom commun en minuscules est une description de Wikidata, pas un titre de série (« philosophie d'Albert Camus »).
  const serieLabel = labelOf(all(work, 'P179')[0]);
  const serie = serieLabel && !/^\p{Ll}/u.test(serieLabel) ? serieLabel : null;
  // « One Piece » pour l'édition, « Opération régicide » pour l'œuvre : le titre propre du tome est celui de l'œuvre.
  const workTitle = work && labelOf(works[0]);
  const isSerieName = serie && normalize(title) === normalize(serie);
  const people = works.flatMap((id) => ['P50', 'P58', 'P110'].flatMap((property) => all(entities[id], property)));
  const image = edition.claims['invp:P2']?.[0];
  return {
    meta: {
      titre: isSerieName && workTitle ? workTitle : title,
      sousTitre: all(edition, 'P1680')[0],
      auteurs: [...new Set(people)].map(labelOf).filter(Boolean),
      editeur: labelOf(all(edition, 'P123')[0]),
      serie,
      tome: serie ? all(work, 'P1545')[0] : null,
      annee: yearFrom(all(edition, 'P577')[0]),
      genre: work ? genreFromWikidata(all(work, 'P136')) : null, // S54
      forme: work ? formFromWikidata(all(work, 'P7937')) : null, // S122
      styles: work ? stylesFromWikidata(all(work, 'P136')) : null, // S118
      pages: all(edition, 'P1104')[0],
      langue: LANGUAGES[all(edition, 'P407')[0]?.replace('wd:', '')] ?? null,
      couvertureUrl: image ? `${SERVICE}/img/entities/500x500/${image}` : null, // côté maximal ; proportions gardées
    },
    ids: { isbn: isbn13 },
  };
}

export async function lookupByCode(code) {
  const parsed = parseCode(code);
  if (parsed?.kind !== 'isbn') return [];
  const params = new URLSearchParams({ uris: `isbn:${parsed.isbn13}`, relatives: RELATIVES, attributes: 'labels|claims', lang: 'fr' });
  const fields = editionToFields(await fetchFrom(name, `${SERVICE}/api/entities/by-uris?${params}`), parsed.isbn13);
  return fields ? [candidate(name, 0.5, fields)] : [];
}

const TELLERS = { OpenLibrary: 'openlibrary', BNF: 'bnf' };
/** Réponse de /api/data/summaries → [{ texte, source } | { article, lien }] (docs/samples/inventaire-resumes*.json). */
export const toldBy = ({ summaries = [] } = {}) => summaries.flatMap(({ text, name: teller, key, sitelink, link }) => (text ? [{ texte: text, source: TELLERS[teller] ?? name }]
  : key === 'frwiki' && sitelink?.title && link?.startsWith('https://fr.wikipedia.org/') ? [{ article: sitelink.title, lien: link }] : []));
/** S190 : ce qu'Inventaire sait raconter d'une édition, puis de son œuvre. Il n'a pas de texte à lui : il rend ceux d'autres bases, ou l'article. */
export async function summariesOf({ isbn, wikidata }) {
  let uris = wikidata ? [`wd:${wikidata}`] : [];
  if (isbn) {
    const params = new URLSearchParams({ uris: `isbn:${isbn}`, relatives: 'wdt:P629', attributes: 'claims', lang: 'fr' });
    const { entities = {} } = await fetchFrom(name, `${SERVICE}/api/entities/by-uris?${params}`);
    const editions = Object.entries(entities).filter(([, { claims }]) => claims?.['wdt:P629']);
    const works = new Set(editions.flatMap(([, { claims }]) => claims['wdt:P629']));
    if (works.size > 1) return []; // un recueil : aucun de ces textes ne dit le volume
    if (editions.length) uris = [editions[0][0], ...works];
  }
  const answers = [];
  for (const uri of uris) answers.push(...toldBy(await fetchFrom(name, `${SERVICE}/api/data/summaries?${new URLSearchParams({ uri, langs: 'fr' })}`)));
  return answers;
}

/** Genres des œuvres dont ces ISBN sont des éditions (S123), un par œuvre ; une seule requête. */
export function workGenres({ entities = {} } = {}) {
  const works = new Set(Object.values(entities).flatMap(({ claims }) => claims?.['wdt:P629'] ?? []));
  return [...works].map((id) => genreFromWikidata(entities[id]?.claims?.['wdt:P136'] ?? [])).filter(Boolean);
}
export async function genresOfIsbns(isbns) {
  const params = new URLSearchParams({ uris: isbns.map((isbn) => `isbn:${isbn}`).join('|'), relatives: 'wdt:P629', attributes: 'claims', lang: 'fr' });
  return workGenres(await fetchFrom(name, `${SERVICE}/api/entities/by-uris?${params}`));
}

/** Recherche par titre non utilisée : elle ne rend que des œuvres sans auteur ni éditeur, indiscernables entre elles. */
export const search = async () => [];
