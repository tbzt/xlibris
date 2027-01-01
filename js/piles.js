// L'Entretien par volume (S114) : trois piles, une carte par volume avec tout ce qui le concerne. Fonctions pures.
//
// valider : une réponse est prête (source, vos autres volumes, désaccord, doublon) ; chercher : les sources peuvent répondre ;
// remplir : à compléter à la main. Un volume est dans la première pile où il a quelque chose, et dans une seule ; les autres
// exemplaires d'un doublon sont montrés sur la carte du premier et n'ont la leur qu'une fois le doublon tranché.

import { applyCompletion, describeFields, findingOf, missingFields, styleRefusal, toCover, toPlace, toSearch, toSharpen, withoutFinding } from './completion.js';
import { isMusicType, rayonOfType } from './catalog.js';
import { diagnose, incomplete, markNormal } from './diagnosis.js';
import { findDuplicates, markWanted } from './duplicates.js';
import { settleAll } from './choices.js';
import { disagreements } from './evidence.js';
import { conflictsOf } from './revision.js';
import { parseCode } from './isbn.js';
import { applyEdit } from './item-edit.js';
import { applyBulk } from './bulk.js';
import { needlessWishes } from './filing.js';
import { localProposals } from './proposals.js';
import { withRule } from './spellings.js';
import { findingKey, isLeft, isPostponed, leaveAsIs, postpone, refuseGenre, refusedFor } from './upkeep.js';

export const PILES = ['valider', 'chercher', 'remplir'];

/** Champs à remplir dans la carte : ceux qui manquent (au regard de sa catégorie) et ceux qui paraissent faux. */
function fieldsToFill(item, problems, proposed) {
  const fields = new Set();
  if (problems.code || problems.autre) fields.add(item.ids?.isbn && (problems.autre || !parseCode(item.ids.isbn)) ? 'isbn' : 'ean');
  if (problems.titre || problems.autre) fields.add('titre');
  if (problems.tome) for (const field of ['serie', 'tome']) fields.add(field);
  if (problems.incomplet) {
    const comic = ['bd', 'manga', 'comics'].includes(item.type);
    const useful = ['auteurs', 'editeur', 'annee', 'genre', ...(comic ? ['serie', 'tome'] : []), ...(item.type === 'jdr' ? ['gamme'] : []), 'couvertureUrl'];
    const missing = missingFields(item);
    for (const field of useful) if (missing.includes(field)) fields.add(field);
  }
  return [...fields].filter((field) => !proposed.has(field));
}

/**
 * Répartit la bibliothèque. absents : volumes dont la recherche vient d'échouer (on ne les redemande pas tout de suite).
 * → { valider: [carte], chercher: [volume], remplir: [carte] } ; carte : { item, lignes, problemes, champs, doublon }.
 *   lignes : [{ cle, sorte: 'trouve' | 'local' | 'desaccord' | 'autre', texte, sur, … }], sur : cochée d'avance ;
 *   problemes : [{ anomalie, texte }], ce qui demande un regard ; champs : cases à remplir ; doublon : groupe de findDuplicates.
 */
export function buildPiles(items, upkeep, today, absents = new Set()) {
  const shown = (id) => !isPostponed(upkeep, id, today);
  const cards = new Map();
  const cardOf = (item) => {
    if (!cards.has(item.id)) cards.set(item.id, { item, lignes: [], problemes: [], champs: [], doublon: null });
    return cards.get(item.id);
  };
  const absorbed = new Set();
  for (const group of findDuplicates(items)) {
    if (!group.items.every(({ id }) => shown(id))) continue;
    cardOf(group.items[0]).doublon = group;
    for (const { id } of group.items.slice(1)) absorbed.add(id);
  }
  const here = items.filter(({ id }) => shown(id) && !absorbed.has(id));
  const visible = new Set(here.map(({ id }) => id));

  const proposals = new Map();
  for (const proposal of localProposals(items, upkeep, today)) {
    const { id } = proposal.item;
    if (visible.has(id)) proposals.set(id, [...(proposals.get(id) ?? []), proposal]);
  }
  const found = new Map();
  for (const item of here) {
    const finding = findingOf(item, refusedFor(upkeep, item.id));
    const mine = proposals.get(item.id) ?? [];
    if (finding) {
      found.set(item.id, finding);
      const fromTitle = mine.some(({ cle }) => cle.startsWith('tome:')); // le titre dit déjà la série et le tome
      for (const [field, value] of Object.entries(finding.fields)) {
        if (fromTitle && ['serie', 'tome'].includes(field)) continue;
        cardOf(item).lignes.push({ cle: `trouve:${field}`, sorte: 'trouve', field, value, texte: describeFields({ [field]: value }, item), sources: finding.sources.filter(({ champs }) => champs.includes(field)).map(({ nom }) => nom), sur: true });
      }
    }
    for (const proposal of mine) {
      if (proposal.kind === 'genre' && finding?.fields.genre) continue; // un seul genre à la fois : celui de la source
      if (proposal.kind === 'styles' && finding?.fields.styles) continue;
      cardOf(item).lignes.push({ cle: proposal.cle, sorte: 'local', texte: proposal.text, proposal, sur: !proposal.unsure });
    }
  }
  for (const { anomalie, volumes } of diagnose(items)) {
    for (const { item, texte } of volumes) {
      if (!visible.has(item.id)) continue;
      const card = cardOf(item);
      if (anomalie === 'desaccord') {
        for (const conflict of disagreements(item)) card.lignes.push({ cle: `desaccord:${conflict.field}`, sorte: 'desaccord', texte: '', conflict, sur: false });
        continue;
      }
      card.problemes.push({ anomalie, texte });
      if (anomalie === 'autre') card.lignes.push({ cle: 'autre', sorte: 'autre', texte: 'C\'est bien le bon ouvrage', sur: false });
    }
  }
  for (const item of here) if (conflictsOf(item).length) cardOf(item).versions = true; // S129 : modifié sur deux appareils à la fois
  for (const { item, raison } of needlessWishes(items)) if (visible.has(item.id) && !isLeft(upkeep, `envie:${item.id}`)) cardOf(item).envie = raison; // S173
  // Ce que la réponse des sources laisse vide se remplit sur la même carte.
  for (const [id, finding] of found) {
    const card = cards.get(id);
    const texte = card.item.possession === 'possede' && !card.item.verifie?.incomplet && incomplete(applyCompletion(withoutFinding(card.item), finding));
    if (texte) card.problemes.push({ anomalie: 'incomplet', texte });
  }

  const piles = { valider: [], chercher: [], remplir: [] };
  for (const card of cards.values()) {
    const problems = Object.fromEntries(card.problemes.map(({ anomalie }) => [anomalie, true]));
    const proposed = new Set(card.lignes.flatMap(({ field, proposal }) => proposal?.champs ?? [field]));
    card.champs = fieldsToFill(card.item, problems, proposed);
    if (card.versions || card.doublon || card.envie || card.lignes.some(({ sorte }) => sorte !== 'autre')) piles.valider.push(card);
  }
  const answered = new Set(piles.valider.map(({ item }) => item.id));
  const byCode = toSearch(here, today);
  const coded = new Set(byCode);
  piles.chercher = [...byCode, ...[...new Set([...toSharpen(here, today), ...toPlace(here, today), ...toCover(here, today)])].filter((item) => !coded.has(item))].filter(({ id }) => !answered.has(id) && !absents.has(id));
  const searched = new Set(piles.chercher.map(({ id }) => id));
  piles.remplir = [...cards.values()].filter(({ item }) => !answered.has(item.id) && !searched.has(item.id));
  const weight = ({ lignes, versions }) => (versions ? -1 : ['trouve', 'local', 'desaccord'].findIndex((sorte) => lignes.some((ligne) => ligne.sorte === sorte)) >>> 0); // doublon seul : à la fin
  piles.valider.sort((a, b) => weight(a) - weight(b));
  return piles;
}

/** Cases toujours offertes quand un volume se collationne depuis sa fiche : ce qui le range. */
function placingFields({ type }) {
  if (isMusicType(type) || rayonOfType(type) === 'films') return ['titre', 'auteurs', 'genre'];
  if (type === 'jdr') return ['type', 'titre', 'gamme', 'genre'];
  return ['jeu', 'jeuvideo', 'magazine'].includes(type) ? ['titre'] : ['type', 'titre', 'auteurs', 'serie', 'tome', 'genre'];
}
/**
 * Un seul volume, depuis sa fiche (S173) : sa carte, même s'il est remis à plus tard ou s'il n'a rien à se reprocher ; null s'il n'est plus là.
 * Les doublons sont montrés aussi quand sa fiche n'est pas la première du groupe.
 */
export function singleCard(items, upkeep, today, id) {
  const item = items.find((entry) => entry.id === id);
  if (!item) return null;
  const group = findDuplicates(items).find((entry) => entry.items.some((member) => member.id === id));
  const here = group ? items.filter((entry) => entry.id === id || !group.items.some((member) => member.id === entry.id)) : items;
  const { [id]: _, ...later } = upkeep?.plusTard ?? {};
  const { valider, remplir } = buildPiles(here, { ...upkeep, plusTard: later }, today);
  const card = [...valider, ...remplir].find((entry) => entry.item.id === id) ?? { item, lignes: [], problemes: [], champs: [], doublon: null };
  const taken = new Set(card.lignes.flatMap(({ sorte, field, proposal, conflict }) => (sorte === 'desaccord' ? [conflict.field] : proposal?.champs ?? [field])));
  return { ...card, seul: true, doublon: group ?? null, champs: [...new Set([...placingFields(item).filter((field) => !taken.has(field)), ...card.champs])] };
}

export const COLLATION_MIN = 5; // réponses prêtes avant d'inviter : une ou deux attendent sans déranger
export const COLLATION_LATER = 14; // jours, après « Plus tard »
/**
 * La Collation n'a pas d'onglet (S140) : la Collection y invite quand des réponses sont prêtes. dates : { plusTard, versions }, ce qui
 * a été remis. Une fiche modifiée sur deux appareils invite dès la première, même après « Plus tard » si elle est nouvelle.
 * → { volumes, versions } ou null.
 */
export function collationInvite({ valider }, dates, today) {
  const versions = valider.filter((card) => card.versions).length;
  const waiting = Boolean(dates?.plusTard && today < dates.plusTard);
  if (versions > (waiting ? dates.versions ?? 0 : 0)) return { volumes: valider.length, versions };
  return !waiting && valider.length >= COLLATION_MIN ? { volumes: valider.length, versions } : null;
}

/** Un seul genre à trancher et rien d'autre : la carte peut se glisser (S110). */
export const isSingleGenre = ({ lignes, champs, problemes, doublon, versions, envie }) => !versions && !doublon && !envie && !champs.length && !problemes.length && lignes.length === 1 && lignes[0].proposal?.kind === 'genre';

/**
 * Applique une carte en une fois. coches : clés des lignes cochées ; choix : { champ: valeur } des désaccords ; saisies : { champ: texte },
 * seulement ce qui a été tapé. Une ligne décochée est refusée pour ce volume, sauf avec partiel (validation en liste).
 * → { item, upkeep }. Lève une erreur lisible si une saisie n'est pas valide.
 */
export function settleCard({ item: before, lignes }, { coches, choix = {}, saisies = {}, partiel = false }, upkeep, today) {
  for (const field of ['isbn', 'ean']) if (saisies[field]?.trim() && !parseCode(saisies[field].replace(/[\s-]/g, ''))) throw new Error('Ce code n\'est pas valide : un chiffre est sans doute faux.');
  let item = before;
  let memory = upkeep;
  const found = lignes.filter(({ sorte }) => sorte === 'trouve');
  if (found.length) {
    const kept = found.filter(({ cle }) => coches.has(cle));
    item = applyCompletion(item, { fields: Object.fromEntries(kept.map(({ field, value }) => [field, value])), sources: item.trouve.sources });
    item = withoutFinding(item);
    for (const { cle, field, value, texte } of partiel ? [] : found) {
      if (coches.has(cle)) continue;
      // S120 : les styles d'un disque se refusent un par un, pour ne pas revenir dans une liste un peu différente.
      if (field === 'styles' && isMusicType(item.type)) for (const style of value) memory = leaveAsIs(memory, findingKey(item.id, ...styleRefusal(style)), { id: item.id, texte: `style : ${style}` }, today);
      else memory = leaveAsIs(memory, findingKey(item.id, field, value), { id: item.id, texte }, today);
    }
  }
  for (const { cle, proposal } of lignes.filter(({ sorte }) => sorte === 'local')) {
    if (coches.has(cle)) {
      item = proposal.apply(item);
      if (proposal.regle) memory = withRule(memory, proposal.regle, today); // S182 : la réponse sert aussi aux autres volumes
    }
    else if (!partiel) memory = leaveProposal(memory, proposal, today);
  }
  item = settleAll(item, choix, today);
  const { type, ...typed } = saisies;
  if (type) item = applyBulk([item], 'type', type, today).changed[0]?.after ?? item; // S173 : avec les supports de sa nouvelle catégorie
  if (Object.keys(typed).length) item = applyEdit(item, typed, today);
  if (coches.has('autre') && item.soupcon) item = markNormal(item, 'autre', today);
  return { item, upkeep: memory };
}

/** Une proposition de vos volumes, écartée pour de bon : un genre (S110) ou une correction (S113). */
export const leaveProposal = (upkeep, { item, kind, genre, cle, text }, today) => (kind === 'genre' ? refuseGenre(upkeep, item.id, genre) : leaveAsIs(upkeep, cle, { id: item.id, texte: text }, today));

/** « Laisser tel quel » pour tout le volume : rien de ce que montre la carte ne reviendra. → { changed: [volume], upkeep }. */
export function leaveCard(card, upkeep, today) {
  const { item, upkeep: settled } = settleCard(card, { coches: new Set() }, upkeep, today);
  const memory = card.envie ? leaveAsIs(settled, `envie:${item.id}`, { id: item.id, texte: 'envie gardée' }, today) : settled;
  const names = [...card.problemes.map(({ anomalie }) => anomalie), ...(card.lignes.some(({ sorte }) => sorte === 'desaccord') ? ['desaccord'] : [])];
  const normal = names.reduce((current, anomalie) => markNormal(current, anomalie, today), item);
  if (!card.doublon) return { changed: normal === card.item ? [] : [normal], upkeep: memory };
  return { changed: card.doublon.items.map((member) => markWanted(member.id === item.id ? normal : member)), upkeep: memory };
}

/**
 * Après une carte enregistrée, ce qui y reste sans réponse (case laissée vide, doublon non tranché) ne revient pas aussitôt : le volume
 * est remis à plus tard. S'il peut maintenant être cherché, il va dans « À chercher ». → { upkeep, reste }.
 */
export function putOffRest(items, id, upkeep, today) {
  const piles = buildPiles(items, upkeep, today);
  const reste = [...piles.valider, ...piles.remplir].some(({ item }) => item.id === id);
  return { upkeep: reste ? postpone(upkeep, [id], today) : upkeep, reste };
}
