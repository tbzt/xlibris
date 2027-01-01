// Bédéthèque (S175) : une page de série donne tous ses albums (tome, auteurs, éditeur, ISBN, couverture). Fonctions pures.
// Lue par le relais, à la demande (js/sources/bedetheque-series.js). Échantillons : docs/samples/bedetheque-*.html (relevé du 2026-12-31).
// Sa recherche ne rend rien hors d'un navigateur ; son index par lettre nomme toutes les séries, avec leur langue et souvent leur éditeur.

import { genreFromLabels } from '../genre.js';
import { parseCode } from '../isbn.js';
import { registrantPrefix } from '../publisher.js';
import { normalize } from '../search.js';

const HOST = 'https://www.bedetheque.com';
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const textOf = (html) => String(html ?? '').replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
  .replace(/&([a-z]+);/gi, (all, name) => ENTITIES[name.toLowerCase()] ?? all).replace(/\s+/g, ' ').trim();
const LANGUAGES = { France: 'fr', USA: 'en', UK: 'en', Japan: 'ja', Germany: 'de', Spain: 'es', Italy: 'it' };
const ROLES = { Scénario: 'scenariste', Dessin: 'dessinateur', Traduction: 'traducteur', Préface: 'prefacier', Postface: 'postfacier' };
const plain = (text) => normalize(String(text ?? '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** « Díaz Canalès, Juan » → « Juan Díaz Canalès » ; « <Indéterminé> » n'est personne. */
function personName(html) {
  const name = textOf(html);
  if (!name || /^[<(&]|ind[ée]termin|^collectif$/i.test(name)) return null;
  const [last, first] = name.split(/,\s+/);
  return first ? `${first} ${last}` : name;
}

/** « Tour noire (La) » → « La Tour noire » ; « (Panini Comics) », « (1997) » sont à part. */
export function seriesName(label) {
  const notes = [];
  let article = '';
  const name = label.replace(/\s*\(([^()]*)\)/g, (_, note) => {
    if (/^(?:l'|l’|le|la|les|the|a|an|un|une|des|el|los|las)$/i.test(note.trim())) article = note.trim();
    else notes.push(note.trim());
    return '';
  }).trim();
  return { nom: article ? `${article}${/['’]$/.test(article) ? '' : ' '}${name}` : name, notes };
}

/** Une page d'index → [{ url, nom, notes, langue }]. */
export function indexEntries(html) {
  return [...html.matchAll(/href="(https:\/\/www\.bedetheque\.com\/serie-\d+-BD-[^"]*\.html)"[^>]*>([\s\S]*?)<\/a>/g)].flatMap(([, url, inner]) => {
    const label = textOf(inner.match(/bdt-liste-libelle"[^>]*>([\s\S]*?)<\/b>/)?.[1]);
    return label ? [{ url, ...seriesName(label), langue: LANGUAGES[inner.match(/flags\/(\w+)\./)?.[1]] ?? null }] : [];
  });
}

const withoutArticle = (name) => plain(name).replace(/^(?:l|le|la|les|the|a|an|un|une) (?=\S)/, '');
/** Page d'index où chercher cette série ; null si son nom ne commence ni par une lettre ni par un chiffre. */
export function indexUrl(serie) {
  const first = withoutArticle(serie)[0]?.toUpperCase();
  return /[A-Z]/.test(first ?? '') ? `${HOST}/bandes_dessinees_${first}.html` : /\d/.test(first ?? '') ? `${HOST}/bandes_dessinees_0.html` : null;
}

/** Séries de ce nom, la plus probable d'abord : votre langue, puis vos auteurs (« Titre (Lune/Brume) ») et votre éditeur. */
export function seriesNamed(entries, serie, { langue = 'fr', editeurs = [], auteurs = [] } = {}) {
  const wanted = withoutArticle(serie);
  const mine = editeurs.map(plain).filter(Boolean);
  const people = auteurs.map((nom) => plain(nom).split(' ').at(-1)).filter((nom) => nom?.length > 2);
  const score = (entry) => (entry.langue === langue ? 4 : 0) + (entry.notes.some((note) => plain(note).split(' ').some((word) => people.includes(word))) ? 2 : 0) + (entry.notes.some((note) => mine.some((name) => plain(note).includes(name) || name.includes(plain(note)))) ? 1 : 0);
  return entries.filter(({ nom }) => withoutArticle(nom) === wanted).sort((a, b) => score(b) - score(a));
}

/** Adresse d'une série avec tous ses albums sur une page. */
export const wholeSeries = (url) => url.replace(/(?:__\d+)?\.html$/, '__10000.html');

/** Ce que l'en-tête d'une page de série dit d'elle : { serie, finie } ; finie : true, false (en cours), ou null si la page n'en dit rien. */
export function seriesState(html) {
  const heading = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? '';
  const state = plain(textOf(html.match(/class="bdt-sh-parution"[^>]*>([\s\S]*?)<\/b>/)?.[1]));
  return { serie: seriesName(textOf(heading.replace(/<span class="bdt-ah-type">[\s\S]*?<\/span>/, ''))).nom || null, finie: /\bfinie\b/.test(state) ? true : /\ben cours\b/.test(state) ? false : null };
}

const editionBlocks = (html) => [...html.matchAll(/<article class="bdt-edition[^"]*"[^>]*id="ed-(\d+)"[^>]*>([\s\S]*?)<\/article>/g)];

/** Les albums d'une page (série ou album) → [{ id, type?, meta, ids }]. */
export function albumsOf(html) {
  const heading = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? '';
  const { nom: serie } = seriesName(textOf(heading.replace(/<span class="bdt-ah-type">[\s\S]*?<\/span>/, '')));
  const langue = LANGUAGES[html.match(/title="Langue de parution"[\s\S]{0,120}?flags\/(\w+)\./)?.[1]] ?? null;
  const genres = [...html.matchAll(/class="bdt-tag bdt-sh-genre"[^>]*>([^<]*)</g)].map(([, name]) => textOf(name));
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1] ?? null;
  return editionBlocks(html).flatMap(([, id, block]) => {
    const rows = new Map(); // libellé → valeurs ; une deuxième personne n'a pas de libellé
    let label = '';
    for (const [, term, value] of block.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)) {
      label = textOf(term) || label;
      rows.set(label, [...(rows.get(label) ?? []), value]);
    }
    const row = (name) => textOf(rows.get(name)?.[0]) || null;
    const link = block.match(/<h3>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    // Page de série : « 1. Titre », « HS. Titre », « INT01. Titre ». Page d'album : chaque réédition, avec ses lignes Titre et Tome.
    const [, mark, named] = textOf(link?.[2]).match(/^(\d+[a-z]{0,2}\d*|(?:HS|INT|TL|COF|BO|TT|PUB|Cof|Pub)[^.\s]{0,12})\s*\.\s*(.+)$/) ?? [null, link ? '' : textOf(block.match(/<h3>([\s\S]*?)<\/h3>/)?.[1]).replace(/^Tome\s+/, ''), textOf(link?.[2]) || row('Titre')];
    if (!named) return [];
    const ownSeries = row('Série') ? seriesName(row('Série')).nom : serie || null;
    const people = [];
    for (const [name, role] of Object.entries(ROLES)) for (const value of rows.get(name) ?? []) {
      const nom = personName(value);
      if (nom && !people.some((one) => one.nom === nom && one.role === role)) people.push({ nom, role });
    }
    const code = parseCode(row('EAN/ISBN') ?? '');
    const year = Number((block.match(/itemprop="datePublished" content="(\d{4})/) ?? row('Dépôt légal')?.match(/\b(\d{4})\b/))?.[1]);
    return [{
      id,
      meta: {
        titre: named, serie: ownSeries === null || (!mark && plain(ownSeries) === plain(named)) ? null : ownSeries, tome: mark.match(/^\d+/)?.[0] ?? null, // un album seul n'est pas une série
        auteurs: [...new Set(people.filter(({ role }) => ['scenariste', 'dessinateur'].includes(role)).map(({ nom }) => nom))],
        contributions: people,
        editeur: row('Éditeur'),
        annee: year > 1500 ? year : null,
        langue, couvertureUrl: block.match(/href="(https:\/\/www\.bedetheque\.com\/media\/Couvertures\/[^"]+)"/)?.[1] ?? null, ...(genres.length ? genreFromLabels(genres) : {}),
      },
      ids: { isbn: code?.kind === 'isbn' ? code.isbn13 : null, pageUrl: link?.[1] ?? canonical },
    }];
  });
}

/** Page d'un album (adresse collée, favori) → ses champs ; une page de série n'en désigne aucun. */
export function bedethequePageToFields(html, url) {
  const id = new URL(url).pathname.match(/^\/BD-.*-(\d+)\.html$/)?.[1];
  const album = id && albumsOf(html).find((one) => one.id === id);
  return album ? { type: album.meta.langue === 'ja' ? 'manga' : 'bd', meta: album.meta, ids: album.ids } : null;
}

const samePerson = (one, other) => (one ?? []).some((nom) => (other ?? []).some((autre) => plain(nom) === plain(autre)));
const samePublisher = (one, other) => { const [a, b] = [plain(one), plain(other)]; return !a || !b || a.includes(b) || b.includes(a) || a.split(' ')[0] === b.split(' ')[0]; };
/**
 * L'album de la page qui est ce volume : { album, sur, proche } ou null. Même ISBN : sûr. Sinon même titre et un même auteur, ou même tome de la même
 * série chez le même auteur : une autre impression, dont on ne reprend pas l'année ; chez un autre éditeur (proche: false), ni la couverture non plus.
 * S181 : sans éditeur sur la fiche, le préfixe de l'ISBN dit si c'est le même ; et la page d'un autre ISBN n'est pas celle de ce volume.
 */
export function albumFor(item, albums) {
  const isbn = item.ids?.isbn;
  const exact = isbn && albums.find(({ ids }) => ids.isbn === isbn);
  if (exact) return { album: exact, sur: true, proche: true };
  const near = albums.filter(({ meta }) => samePerson(meta.auteurs, item.meta.auteurs));
  const titled = near.filter(({ meta }) => plain(meta.titre) === plain(item.meta.titre) && (!item.meta.tome || !meta.tome || Number(meta.tome) === Number(item.meta.tome)));
  const numbered = item.meta.serie && item.meta.tome ? near.filter(({ meta }) => withoutArticle(meta.serie) === withoutArticle(item.meta.serie) && Number(meta.tome) === Number(item.meta.tome)) : [];
  const ours = ({ meta, ids }) => (item.meta.editeur || !isbn || !ids.isbn ? samePublisher(meta.editeur, item.meta.editeur) : registrantPrefix(ids.isbn) === registrantPrefix(isbn));
  const album = titled.find(ours) ?? titled[0] ?? (numbered.length === 1 ? numbered[0] : null);
  if (!album) return null;
  const proche = ours(album);
  const { annee, editeur, couvertureUrl, ...work } = album.meta;
  return { album: { ...album, meta: proche ? { ...work, editeur, couvertureUrl } : work, ids: { isbn: null, pageUrl: proche && !(isbn && album.ids.isbn) ? album.ids.pageUrl : null } }, sur: false, proche };
}
