// Genre d'un livre d'après ses autres éditions (S123) : la BnF donne leurs ISBN (titre et auteur), puis le Sudoc (forme et genre,
// zone 608) et Inventaire (genre de l'œuvre, P136) disent ce qu'elles sont. Services déjà utilisés, sans clé ni relais.
// Essai du 2026-12-26 : 25 titres sur 30 ont ainsi un genre précis, contre à peu près un sur deux avec une seule édition.

import { parseCode } from '../isbn.js';
import { electSeries } from '../filing.js';
import { electGenre, sameBook } from '../precise.js';
import { editionsOf } from './bnf.js';
import { genresOfIsbns as fromInventaire } from './inventaire.js';
import { genresOfIsbns as fromSudoc } from './sudoc.js';

/** S173 : la série et le tome qu'une autre édition porte, à la BnF ; une seule requête. → { serie, tome? } ou null. */
export async function findSeries(item, items) {
  return electSeries(await editionsOf(item.meta.titre, item.meta.auteurs[0]), item, items);
}

const MAX_EDITIONS = 8;

/** → { genre, sources } ou null si aucune édition n'en dit un. Lève une erreur si une source n'a pas répondu : à redemander. */
export async function findGenre({ meta, ids }) {
  const author = meta.auteurs?.[0];
  if (!meta.titre || !author) return null;
  const own = parseCode(ids?.isbn ?? '')?.isbn13;
  const others = (await editionsOf(meta.titre, author)).filter((record) => sameBook(record, meta.titre)).map((record) => record.ids.isbn);
  const isbns = [...new Set([own, ...others].filter(Boolean))].slice(0, MAX_EDITIONS);
  if (!isbns.length) return null;
  const [inventaire, sudoc] = await Promise.all([fromInventaire(isbns), fromSudoc(isbns)]);
  return electGenre([...inventaire.map((genre) => ({ genre, source: 'inventaire' })), ...sudoc.map((genre) => ({ genre, source: 'sudoc' }))]);
}
