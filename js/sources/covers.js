// La couverture seule (S174) : les sources de livres qui en donnent, redemandées quand l'une d'elles n'avait pas répondu.
// Services déjà utilisés, sans relais ; la BnF n'est demandée que par l'ark que la fiche garde, sans relire la notice.

import { coverUrl } from './bnf.js';
import { candidate, imageAt } from './common.js';
import { currentKeys } from './index.js';
import * as googlebooks from './googlebooks.js';
import * as inventaire from './inventaire.js';
import * as openlibrary from './openlibrary.js';

/** → { groups, pannes }, comme lookupReport ; seules les notices avec une image sont rendues. */
export async function lookupCovers({ ids, meta }) {
  const keys = currentKeys();
  const sources = [openlibrary, inventaire, googlebooks];
  const [bnf, ...outcomes] = await Promise.allSettled([
    ids.bnfArk ? imageAt(coverUrl(ids.bnfArk)) : null,
    ...sources.map((source) => source.lookupByCode(ids.isbn, keys)),
  ]);
  const groups = Object.fromEntries(sources.map(({ name }, index) => [name, (outcomes[index].value ?? []).filter(({ fields }) => fields.meta?.couvertureUrl)]));
  if (bnf.value) groups.bnf = [candidate('bnf', 0.9, { meta: { titre: meta.titre, auteurs: meta.auteurs, couvertureUrl: bnf.value } })];
  return { groups, pannes: sources.filter((_, index) => outcomes[index].status === 'rejected').map(({ name }) => name) };
}
