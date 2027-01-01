// Ce que vos volumes disent les uns des autres (S54, S63 ; module à part depuis S114) : genre, tome resté dans le titre, série ou
// gamme écrite de deux façons. Fonctions pures, aucune source interrogée.

import { applyBulk } from './bulk.js';
import { CATEGORY_LABELS, isMusicType, rayonOf } from './catalog.js';
import { deduceGenre, deduceStyles, genreIndex, outdatedGenre, outdatedStyles, styleIndex, withDeducedGenre, withDeducedStyles, withDeducedSystem } from './deduce.js';
import { genreSpellings, harmonize } from './diagnosis.js';
import { deducedStyles, isEmptied, solidGenre, solidStyles } from './evidence.js';
import { betterType, nameBook, seriesProposals, typeText, writtenBetter } from './filing.js';
import { spellingKey } from './genre.js';
import { markManual } from './item-edit.js';
import { personKey } from './names.js';
import { genreInStyles, sharpen } from './precise.js';
import { normalize } from './search.js';
import { openPairs, pairKey, respelled, speller } from './spellings.js';
import { deduceSystem } from './systems.js';
import { isLeft, isRefused } from './upkeep.js';
import { withVolume } from './volume.js';

/** « comme vos 3 autres volumes de la série « … » ». */
const asOthers = ({ nombre, raison }) => `comme ${nombre > 1 ? `vos ${nombre} autres volumes` : 'votre autre volume'} ${raison}`;

/** Même volume, genre et styles à l'écriture retenue (S119) ; un nom déduit le reste. chosen : genreSpellings(). */
function respell(item, chosen, date) {
  const rename = (name) => chosen.get(name.trim()) ?? name;
  const genre = item.meta.genre?.trim() ? rename(item.meta.genre) : item.meta.genre;
  const seen = new Set(genre ? [spellingKey(genre)] : []);
  const styles = (item.meta.styles ?? []).map(rename).filter((name) => { const key = spellingKey(name); return !seen.has(key) && seen.add(key); });
  const deduced = deducedStyles(item).map(rename).filter((name) => styles.includes(name));
  const changed = [
    ...(genre !== item.meta.genre && solidGenre(item) ? ['genre'] : []),
    ...(solidStyles(item).some((name) => rename(name) !== name) ? ['styles'] : []),
  ];
  const meta = { ...item.meta, ...(genre ? { genre } : {}), styles };
  if (!styles.length) delete meta.styles;
  const sources = (item.sources ?? []).map((source) => (source.deduit && source.champs?.includes('styles') ? { ...source, styles: deduced } : source));
  return { ...item, meta, sources: markManual(sources, changed, date) };
}

const TIDIED = { sousTitre: 'sous-titre', collection: 'collection', gamme: 'gamme', edition: 'édition', systeme: 'système' }; // S181

/** Ce que la bibliothèque dit d'elle-même (S54), sans interroger personne : genre des autres tomes, tome resté dans le titre. */
export function localProposals(items, refusals, date) {
  const index = genreIndex(items);
  const genres = items.map((item) => ({ item, found: deduceGenre(item, items, index) ?? outdatedGenre(item, index) }))
    .filter(({ item, found }) => found && !isRefused(refusals, item.id, found.genre)) // S110 : un genre écarté ne revient pas
    .map(({ item, found }) => ({
    item,
    kind: 'genre', cle: `genre:${item.id}:${found.genre}`, champs: ['genre'], genre: found.genre, // S110 : se tranche d'un glissement
    raison: `${found.ancien ? `au lieu de « ${found.ancien} », déduit, ` : ''}${asOthers(found)}`,
    text: `genre : ${found.genre}${found.ancien ? ` au lieu de « ${found.ancien} » (déduit)` : ''}, ${asOthers(found)}`,
    apply: (current) => withDeducedGenre(current, found, date),
  }));
  // S123 : « Roman », avec « Policier » parmi ses styles : le genre est déjà sur la fiche, il n'est qu'à la mauvaise place.
  const taken = new Set(genres.map(({ item }) => item.id));
  for (const item of items) {
    const genre = taken.has(item.id) ? null : genreInStyles(item, solidStyles(item));
    if (!genre || isRefused(refusals, item.id, genre)) continue;
    const raison = `au lieu de « ${item.meta.genre.trim()} » : c'est déjà un de ses styles`;
    genres.push({
      item, kind: 'genre', cle: `genre:${item.id}:${genre}`, champs: ['genre'], genre, raison, text: `genre : ${genre}, ${raison}`,
      apply: (current) => {
        const giver = (current.sources ?? []).find(({ champs, deduit }) => !deduit && champs?.includes('styles'))?.nom;
        const next = sharpen(current, genre);
        return { ...next, sources: next.sources.map((source) => (source.nom === giver ? { ...source, champs: [...source.champs, 'genre'] } : source)) };
      },
    });
  }
  // S118 : les styles que partagent les autres volumes de la série ou de la gamme.
  const styled = styleIndex(items);
  const styles = items.map((item) => ({ item, found: deduceStyles(item, items, styled) ?? outdatedStyles(item, styled) })).filter(({ found }) => found).map(({ item, found }) => ({
    item, kind: 'styles', cle: `styles:${item.id}:${found.styles.map(normalize).sort().join(',')}`, champs: ['styles'],
    text: `styles : ${found.styles.join(', ')}${found.ancien ? ` au lieu de « ${found.ancien.join(', ')} » (${found.ancien.length > 1 ? 'déduits' : 'déduit'})` : ''}, comme ${found.nombre > 1 ? `${found.nombre} autres volumes` : 'un autre volume'} ${found.raison}`,
    apply: (current) => withDeducedStyles(current, found, date),
  }));
  // S173 : ce qu'un catalogue a mal écrit ; le tome que le titre portait suit du même coup.
  const known = nameBook(items.flatMap(({ meta }) => (meta.contributions ?? []).map(({ nom }) => nom)));
  const written = items.filter(({ type }) => !isMusicType(type) && rayonOf({ type }) !== 'films').map((item) => ({ item, better: writtenBetter(item, known) })).filter(({ better }) => better).map(({ item, better: { meta, champs } }) => ({
    item, cle: `${champs.includes('tome') ? 'tome' : 'ecrit'}:${item.id}:${champs.join(',')}`, champs,
    text: [champs.includes('titre') && `titre « ${meta.titre} »`, champs.includes('serie') && `série « ${meta.serie} »`, champs.includes('tome') && `tome ${meta.tome}`,
      champs.includes('auteurs') && `${meta.auteurs.length > 1 ? 'auteurices' : 'auteurice'} : ${meta.auteurs.join(', ')}`, champs.includes('editeur') && `éditeur : ${meta.editeur}`,
      ...Object.entries(TIDIED).map(([field, label]) => champs.includes(field) && (meta[field] ? `${label} « ${meta[field]} »` : `sans ${label} « ${item.meta[field]} »`))].filter(Boolean).join(', '),
    apply: (current) => {
      const next = writtenBetter(current, known);
      return next ? { ...current, meta: next.meta, sources: markManual(current.sources ?? [], next.champs, date) } : current;
    },
  }));
  const rewritten = new Set(written.filter(({ champs }) => champs.includes('titre')).map(({ item }) => item.id));
  const volumes = items.filter(({ id }) => !rewritten.has(id)).filter(({ type, meta }) => !isMusicType(type) && rayonOf({ type }) !== 'films' && withVolume(meta) !== meta).map((item) => {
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
  // S181, S182 : un nom écrit de plusieurs façons, ou que le carnet écrit autrement ; puis le système de jeu du reste de la gamme.
  const write = speller(items, refusals);
  const named = items.map((item) => ({ item, next: respelled(item, write) })).filter(({ next }) => next).map(({ item, next: { meta, champs } }) => {
    const pairs = ['auteurs', 'contributions'].flatMap((field) => (!champs.includes(field) ? [] : item.meta[field].map((entry) => entry.nom ?? entry)))
      .filter((name, index, all) => all.indexOf(name) === index && write.person(name) !== name);
    const text = [...pairs.map((name) => `« ${name} » à écrire « ${write.person(name)} »`),
      champs.includes('editeur') && `éditeur « ${item.meta.editeur.trim()} », à écrire « ${meta.editeur} »`, champs.includes('collection') && `collection « ${meta.collection} »`,
      !pairs.length && (champs.includes('auteurs') || champs.includes('contributions')) && 'un nom en double'].filter(Boolean).join(' ; ');
    return {
      item, cle: `ecriture:${item.id}:noms:${pairs.map((name) => write.person(name)).join(',')}:${champs.includes('editeur') ? meta.editeur : ''}`, champs, text,
      apply: (current) => {
        const again = respelled(current, write);
        return again ? { ...current, meta: again.meta, sources: markManual(current.sources ?? [], again.champs, date) } : current;
      },
    };
  });
  // S182 : une seule question par paire de noms, dans les deux sens ; la réponse vaut pour tous les volumes, par le carnet.
  const people = openPairs(items, refusals).filter(({ volumes: held }) => held.length).flatMap(({ de, vers, raison, volumes: [item] }) => [[de, vers], [vers, de]].map(([from, to]) => ({
    item, unsure: true, cle: pairKey(from, to), champs: ['auteurs', 'contributions'], regle: { sorte: 'personne', de: from, vers: to },
    text: `« ${from} » s'écrit « ${to} » : la même personne ? (${raison})`,
    apply: (current) => {
      const again = respelled(current, { person: (name) => (personKey(name) === personKey(from) ? to : name), house: (name) => ({ vers: name }) });
      return again ? { ...current, meta: again.meta, sources: markManual(current.sources ?? [], again.champs, date) } : current;
    },
  })));
  const systems = items.filter((item) => item.type === 'jdr' && !isEmptied(item, 'systeme')).map((item) => ({ item, found: deduceSystem(item, items) })).filter(({ found }) => found).map(({ item, found }) => ({
    item, cle: `systeme:${item.id}:${found.systeme}`, champs: ['systeme'], text: `système : ${found.systeme}, ${found.raison}`,
    apply: (current) => withDeducedSystem(current, found, date),
  }));
  // S173 : au bon rayon, d'après la notice ou vos volumes ; la série d'un tome qui n'en a pas, ou qui porte son propre titre.
  const placed = items.map((item) => ({ item, better: betterType(item, items) })).filter(({ better }) => better).map(({ item, better }) => ({
    item, unsure: !better.sur, cle: `accord:${item.id}:type:${better.valeur}`, champs: ['type'], text: typeText(better),
    apply: (current) => applyBulk([current], 'type', better.valeur, date).changed[0]?.after ?? current,
  }));
  const already = new Set(placed.map(({ cle }) => cle));
  const joined = seriesProposals(items).map(({ item, serie, tome, raison }) => ({
    item, unsure: true, cle: `serie:${item.id}:${serie}`, champs: ['serie', ...(tome ? ['tome'] : [])],
    text: `série « ${serie} »${tome ? `, tome ${tome}` : ''} : ${raison}`,
    apply: (current) => ({ ...current, meta: { ...current.meta, serie, ...(tome ? { tome } : {}) }, sources: markManual(current.sources ?? [], ['serie', ...(tome ? ['tome'] : [])], date) }),
  }));
  // S119 : genres et styles écrits de plusieurs façons ; un volume dont le genre ou les styles sont déjà à revoir attend son tour.
  const chosen = genreSpellings(items);
  const busy = new Set([...genres, ...styles].map(({ item }) => item.id));
  const spelled = !chosen.size ? [] : items.filter((item) => !isMusicType(item.type) && !busy.has(item.id)).flatMap((item) => {
    const wrong = [...new Set([item.meta.genre, ...(item.meta.styles ?? [])].filter((name) => name && chosen.has(name.trim())).map((name) => name.trim()))];
    if (!wrong.length) return [];
    return [{
      item, cle: `ecriture:${item.id}:${wrong.map((name) => `${name}>${chosen.get(name)}`).join(',')}`,
      champs: [...(wrong.includes(item.meta.genre?.trim()) ? ['genre'] : []), ...(item.meta.styles?.some((name) => wrong.includes(name.trim())) ? ['styles'] : [])],
      text: wrong.map((name) => `« ${name} » à écrire « ${chosen.get(name)} », comme ailleurs`).join(' ; '),
      apply: (current) => respell(current, chosen, date),
    }];
  });
  return [...[...written, ...volumes, ...placed, ...joined, ...uniform.filter(({ cle }) => !already.has(cle)), ...styles, ...spelled, ...named, ...people, ...systems].filter(({ cle }) => !isLeft(refusals, cle)), ...genres];
}
