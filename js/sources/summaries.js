// Résumé d'un livre (S189), cherché à part du reste : son édition à la BnF et au Sudoc (zone 330), puis une autre édition du même livre à la
// BnF, puis Google Books si une clé est saisie. Services déjà utilisés, sans relais. Une requête après l'autre : la BnF refuse les rafales (429).
//
// Essai du 2027-01-01, 130 notices au hasard : la BnF ou le Sudoc résument 24 des 41 livres parus en 2019 et 2023, mais 6 des 44 parus de 1985
// à 2003. Open Library n'en donnait que 5 sur 130, souvent en anglais : non demandé.

import { parseCode } from '../isbn.js';
import { bestSummary, sameText, summaryFromEditions } from '../blurb.js';
import { editionsOf, noticesOfIsbn as fromBnf } from './bnf.js';
import { lookupByCode as fromGoogle } from './googlebooks.js';
import { lookupByCode as fromSudoc } from './sudoc.js';

const notesOf = (candidates) => candidates.map(({ fields }) => fields.notes);
const titled = (list, { meta }) => list.filter(({ meta: told = {} }) => [told.titre, told.serie].some((name) => name && [meta.titre, meta.serie, meta.gamme].some((mine) => mine && sameText(mine, name))));

/** → { resume, source } ou null. Lève une erreur si rien n'est trouvé et qu'une source n'a pas répondu : à redemander. */
export async function findSummary(item, keys = {}) {
  const { meta, ids } = item;
  const isbn = parseCode(ids?.isbn ?? '')?.isbn13;
  const author = meta.auteurs?.[0];
  const french = { langue: meta.langue };
  let failure = null;
  const steps = [
    isbn && ['bnf', async () => titled(await fromBnf(isbn), item).map(({ notes }) => notes)],
    isbn && ['sudoc', async () => notesOf((await fromSudoc(isbn)).filter(({ fields }) => titled([fields], item).length))],
    meta.titre && author && ['bnf', async () => [summaryFromEditions(await editionsOf(meta.titre, author), item)]],
    isbn && keys.googlebooks && ['googlebooks', async () => notesOf((await fromGoogle(isbn, keys)).filter(({ fields }) => titled([fields], item).length))],
  ].filter(Boolean);
  let short = null; // une ligne seulement : gardée si personne ne dit mieux
  for (const [source, ask] of steps) {
    try {
      const resume = bestSummary(await ask(), french);
      if (resume?.length >= 120) return { resume, source };
      if (resume && resume.length > (short?.resume.length ?? 0)) short = { resume, source };
    } catch (error) {
      failure ??= error;
    }
  }
  if (!short && failure) throw failure;
  return short;
}
