// Ce que vos volumes disent les uns des autres (S54, S63 ; module à part depuis S114) : genre, tome resté dans le titre, série ou
// gamme écrite de deux façons. Fonctions pures, aucune source interrogée.

import { applyBulk } from './bulk.js';
import { CATEGORY_LABELS, isMusicType, rayonOf } from './catalog.js';
import { deduceGenre, deduceStyles, genreIndex, styleIndex, withDeducedGenre, withDeducedStyles } from './deduce.js';
import { harmonize } from './diagnosis.js';
import { markManual } from './item-edit.js';
import { normalize } from './search.js';
import { isLeft, isRefused } from './upkeep.js';
import { withVolume } from './volume.js';

/** Ce que la bibliothèque dit d'elle-même (S54), sans interroger personne : genre des autres tomes, tome resté dans le titre. */
export function localProposals(items, refusals, date) {
  const index = genreIndex(items);
  const genres = items.map((item) => ({ item, found: deduceGenre(item, items, index) }))
    .filter(({ item, found }) => found && !isRefused(refusals, item.id, found.genre)) // S110 : un genre écarté ne revient pas
    .map(({ item, found }) => ({
    item,
    kind: 'genre', cle: `genre:${item.id}:${found.genre}`, champs: ['genre'], genre: found.genre, // S110 : se tranche d'un glissement
    raison: `comme ${found.nombre > 1 ? `vos ${found.nombre} autres volumes` : 'votre autre volume'} ${found.raison}`,
    text: `genre : ${found.genre}, comme ${found.nombre > 1 ? `vos ${found.nombre} autres volumes` : 'votre autre volume'} ${found.raison}`,
    apply: (current) => withDeducedGenre(current, found, date),
  }));
  // S118 : les styles que partagent les autres volumes de la série ou de la gamme.
  const styled = styleIndex(items);
  const styles = items.map((item) => ({ item, found: deduceStyles(item, items, styled) })).filter(({ found }) => found).map(({ item, found }) => ({
    item, kind: 'styles', cle: `styles:${item.id}:${found.styles.map(normalize).sort().join(',')}`, champs: ['styles'],
    text: `styles : ${found.styles.join(', ')}, comme ${found.nombre > 1 ? `${found.nombre} autres volumes` : 'un autre volume'} ${found.raison}`,
    apply: (current) => withDeducedStyles(current, found, date),
  }));
  const volumes = items.filter(({ type, meta }) => !isMusicType(type) && rayonOf({ type }) !== 'films' && withVolume(meta) !== meta).map((item) => {
    const meta = withVolume(item.meta);
    return {
      item, cle: `tome:${item.id}`, champs: ['serie', 'tome'],
      text: `titre « ${meta.titre} », série « ${meta.serie} », tome ${meta.tome}`,
      apply: (current) => {
        const next = withVolume(current.meta);
        const changed = ['titre', 'serie', 'tome'].filter((field) => next[field] !== current.meta[field]);
        return { ...current, meta: next, sources: markManual(current.sources ?? [], changed, date) };
      },
    };
  });
  // S63 : une série écrite de deux façons, ou un manga rangé en bande dessinée ; la catégorie, moins sûre, n'est pas cochée.
  const uniform = harmonize(items).map(({ item, champ, valeur, nombre }) => (champ === 'type' ? {
    item, unsure: true, cle: `accord:${item.id}:type:${valeur}`, champs: ['type'],
    text: `à ranger en ${CATEGORY_LABELS[valeur]}, comme ${nombre > 1 ? `${nombre} autres tomes` : 'un autre tome'} de « ${item.meta.serie.trim()} »`,
    apply: (current) => applyBulk([current], 'type', valeur, date).changed[0]?.after ?? current,
  } : {
    item, cle: `accord:${item.id}:${champ}:${valeur}`, champs: [champ],
    text: `${champ === 'serie' ? 'série' : 'gamme'} « ${item.meta[champ].trim()} », écrite « ${valeur} » ailleurs`,
    apply: (current) => {
      const alsoTitle = current.meta.titre === current.meta[champ]; // titre repris du nom de la série : ils restent les mêmes
      return { ...current, meta: { ...current.meta, [champ]: valeur, ...(alsoTitle ? { titre: valeur } : {}) }, sources: markManual(current.sources ?? [], alsoTitle ? [champ, 'titre'] : [champ], date) };
    },
  }));
  return [...[...volumes, ...uniform, ...styles].filter(({ cle }) => !isLeft(refusals, cle)), ...genres];
}
