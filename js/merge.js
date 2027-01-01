// Fusion des candidats renvoyés par les sources, avec la provenance de chaque champ (BRIEF.md § 4).

import { isMusicType, rayonOfType, resolveKind } from './catalog.js';
import { evidence } from './evidence.js';
import { validateItem } from './schema.js';
import { cleanStyles, mostPrecise, musicStyles } from './genre.js';
import { printed } from './media.js';
import { normalize } from './search.js';
import { cleanNotice, nameBook } from './filing.js';
import { withVolume } from './volume.js';

/** Ordre de confiance des sources par type ; une source absente de la liste passe après. */
export const SOURCE_PRIORITY = {
  livre: ['bnf', 'sudoc', 'openlibrary', 'googlebooks', 'inventaire'],
  bd: ['bnf', 'sudoc', 'openlibrary', 'googlebooks', 'inventaire'],
  // Page de la boutique de l'éditeur (adresse collée, S17) : après la BnF, avant les bases généralistes.
  jdr: ['bnf', 'grog', 'blackbook', 'sudoc', 'openlibrary', 'googlebooks', 'philibert', 'page', 'inventaire'],
  comics: ['openlibrary', 'bnf', 'sudoc', 'googlebooks', 'inventaire'],
  cd: ['discogs', 'musicbrainz'],
  vinyle: ['discogs', 'musicbrainz'],
  manga: ['bnf', 'sudoc', 'openlibrary', 'googlebooks', 'inventaire'],
  livrejeu: ['bnf', 'sudoc', 'openlibrary', 'googlebooks', 'inventaire'],
  magazine: ['bnf', 'sudoc'], // S170 : le titre seulement ; aucune source ne connaît les numéros
  // S31 : films et séries d'après la BnF ; un DVD de concert peut aussi être connu de Discogs.
  film: ['bnf', 'discogs', 'musicbrainz'],
  serie: ['bnf', 'discogs', 'musicbrainz'],
  // S35 : la page Philibert décrit l'édition en main (éditeur, langue, prix) ; Wikidata, le jeu en général.
  jeu: ['philibert', 'page', 'wikidata'],
};
// S27 : catégories de musique (album, single…) → même ordre que les disques.
// Le type peut porter un support (« single:cd ») : la priorité suit la catégorie.
const priorityOf = (kind) => {
  const { type } = resolveKind(kind);
  return SOURCE_PRIORITY[kind] ?? SOURCE_PRIORITY[type] ?? (isMusicType(type) ? SOURCE_PRIORITY.cd : []);
};

/** Choix d'ajout proposé par les sources : celui qui précise la catégorie (« single:cd ») l'emporte sur le support seul. */
export function detectedKind(picks) {
  const kinds = Object.values(picks).map(({ fields }) => fields?.type).filter(Boolean);
  // S52 : la catégorie la plus précise, quel que soit l'ordre des sources (Firestore rend les champs dans l'ordre alphabétique).
  const rank = (kind) => (kind.includes(':') ? 0 : ['jdr', 'manga', 'comics', 'bd'].indexOf(kind) + 1 || (kind === 'livre' ? 9 : 5));
  return [...kinds].sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

/**
 * Exceptions par champ. Couverture : d'abord les images dont les pixels se lisent (teinte du dos), pas celles de Discogs ni
 * de Google Books. S51 : celles de la BnF sont les plus sûres (demandées par notice) mais son service est annoncé « en version
 * bêta », adresses susceptibles de changer ; une fiche garde l'adresse, les sources stables passent donc devant.
 */
const FIELD_PRIORITY = { couvertureUrl: ['musicbrainz', 'openlibrary', 'inventaire', 'bnf'] };
/** Année : le Sudoc en dernier (S51) ; sa notice peut décrire un retirage (Watchmen de 1987 daté de 2005). */
const FIELD_LAST = { annee: ['sudoc'] };

const META_FIELDS = [
  'titre', 'sousTitre', 'auteurs', 'contributions', 'editeur', 'collection', 'serie', 'tome', 'gamme', 'edition',
  'annee', 'pages', 'hauteur', 'langue', 'couvertureUrl', 'prixInitial', 'genre', 'forme', 'styles', 'systeme', 'typeOuvrage', 'titreOriginal',
  'joueursMin', 'joueursMax', 'dureeMin', 'dureeMax', 'ageMin', 'mecanismes', // S35 : jeux
];

/** Regroupe des candidats par source, dans l'ordre reçu. */
export function groupBySource(candidates) {
  const groups = {};
  for (const candidate of candidates) (groups[candidate.source] ??= []).push(candidate);
  return groups;
}

const significantWords = (title) => new Set(normalize(title ?? '').split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2));

/** Mots du titre et de la série d'un candidat ; vide si la source ne donne pas de titre. */
const titleWords = ({ fields }) => significantWords([fields.meta?.titre, fields.meta?.serie].filter(Boolean).join(' '));
const shareWord = (a, b) => [...a].some((word) => b.has(word));

/** Pour chaque notice d'une source, nombre d'autres sources dont le titre s'accorde avec elle. */
function agreement(groups, source) {
  const others = Object.entries(groups).filter(([other, list]) => other !== source && list?.length).map(([, list]) => list.map(titleWords));
  return groups[source].map((item) => others.filter((candidates) => candidates.some((words) => shareWord(titleWords(item), words))).length);
}

/** Notices d'une source restant en balance : aussi confirmées l'une que l'autre par les autres sources (S52). */
export function contenders(groups, source) {
  const scores = agreement(groups, source);
  return groups[source].filter((_, index) => scores[index] === Math.max(...scores));
}

/**
 * Notice à retenir pour chaque source qui en a plusieurs pour le même code (S51) : la première dont le titre s'accorde avec le
 * plus d'autres sources ; à égalité, la première. La BnF attribue l'ISBN 9782344036846 à « Lewis & Clark » et à « L'appel du
 * Pacifique » : les autres sources confirment le second. groups : { [source]: [candidats] } → { [source]: indice }.
 */
export function agreeingChoice(groups) {
  return Object.fromEntries(Object.keys(groups).filter((source) => groups[source]?.length).map((source) => {
    const scores = agreement(groups, source);
    return [source, scores.indexOf(Math.max(...scores))];
  }));
}

/** Candidat retenu par source, sans choix de l'utilisateur. */
export function defaultPicks(groups) {
  const choice = agreeingChoice(groups);
  return Object.fromEntries(Object.entries(choice).map(([source, index]) => [source, groups[source][index]]));
}

/**
 * Écarte les candidats dont le titre ne partage aucun mot avec celui de la référence : une base peut attribuer un ISBN au
 * mauvais livre (Google Books : « Superman Kal » pour Watchmen). La référence est la source prioritaire, sauf si elle est
 * seule de son avis face à deux autres au moins qui s'accordent (S51). Le nom de la série compte comme titre : une source
 * peut nommer un tome « One Piece » et une autre « Opération régicide ».
 * trusted : source dont l'utilisateur a choisi la notice ; elle sert toujours de référence.
 * Retourne { picks, rejected: [source…] }.
 */
export function consistentPicks(picks, type, { trusted = null } = {}) {
  const order = [...new Set([...priorityOf(type), ...Object.keys(picks)])].filter((source) => picks[source]);
  const words = Object.fromEntries(order.map((source) => [source, titleWords(picks[source])]));
  const titled = order.filter((source) => words[source].size);
  const agree = (a, b) => shareWord(words[a], words[b]);
  const support = (source) => titled.filter((other) => other !== source && agree(source, other)).length;
  const [first] = titled;
  if (!first) return { picks, rejected: [] };
  const reference = titled.includes(trusted) ? trusted : support(first) ? first : titled.find((source) => support(source) >= 1) ?? first;
  const rejected = titled.filter((source) => source !== reference && !agree(reference, source));
  return { picks: Object.fromEntries(Object.entries(picks).filter(([source]) => !rejected.includes(source))), rejected };
}

/**
 * picks : { [source]: candidat retenu }. Chaque champ vient de la première source, dans l'ordre
 * de priorité du type, qui le fournit. Retourne { meta, ids, sources, resume } ; resume : description d'une page produit
 * (S34), gardée en note de la fiche.
 */
export function mergeCandidates(picks, type, date) {
  // S54 : un titre qui porte son tome (« James Cook - Tome 01 ») donne la série et le numéro. Pas pour un disque ni un film.
  const { type: category } = resolveKind(type);
  if (!isMusicType(category) && rayonOfType(category) !== 'films') {
    const known = nameBook(Object.values(picks).flatMap(({ fields }) => (fields.meta?.contributions ?? []).map(({ nom }) => nom))); // S173
    picks = Object.fromEntries(Object.entries(picks).map(([source, pick]) => [source, { ...pick, fields: { ...pick.fields, meta: withVolume(cleanNotice(pick.fields.meta, known)) } }]));
  }
  const order = [...new Set([...priorityOf(type), ...Object.keys(picks)])].filter((source) => picks[source]);
  const meta = {};
  const ids = {};
  const given = new Map(order.map((source) => [source, []]));

  for (const field of META_FIELDS) {
    if (field === 'styles') continue; // réunis plus bas
    if (field === 'forme' && category !== 'livre') continue; // S122 : ailleurs, la catégorie la dit déjà
    const last = FIELD_LAST[field] ?? [];
    const fieldOrder = [...new Set([...(FIELD_PRIORITY[field] ?? []), ...order.filter((name) => !last.includes(name)), ...last])].filter((name) => picks[name]);
    // Un sous-titre qui répète le titre n'apprend rien (S51).
    const repeats = (value) => field === 'sousTitre' && meta.titre && normalize(value) === normalize(meta.titre);
    // Genre (S54) : le plus précis ; « Roman » (BnF) cède la place à « Policier » (Sudoc).
    // Forme (S122) : de même, la BnF classe en romans des recueils de nouvelles que les autres reconnaissent.
    const precise = ['genre', 'forme'].includes(field) ? mostPrecise(fieldOrder.map((name) => picks[name].fields.meta?.[field])) : null;
    // Tome (S54) : celui d'une autre série que la série retenue ne la numérote pas.
    const foreign = (name) => field === 'tome' && meta.serie && picks[name].fields.meta.serie && normalize(meta.serie) !== normalize(picks[name].fields.meta.serie)
      && !shareWord(significantWords(meta.serie), significantWords(picks[name].fields.meta.serie));
    // Série (S54) : une notice qui nomme la série comme le volume (« New Delhi », 2) s'efface devant celle qui en donne le nom.
    const titled = (value) => normalize(value ?? '') === normalize(meta.titre ?? '');
    const named = field === 'serie' && fieldOrder.some((name) => picks[name].fields.meta?.serie && !titled(picks[name].fields.meta.serie));
    const source = fieldOrder.find((name) => picks[name].fields.meta?.[field] !== undefined && !foreign(name) && !(named && titled(picks[name].fields.meta.serie)) && !repeats(picks[name].fields.meta[field])
      && (!precise || picks[name].fields.meta[field] === precise));
    if (!source) continue;
    meta[field] = picks[source].fields.meta[field];
    given.get(source).push(field);
  }
  // S122 : « Roman » (BnF) ne contredit pas une autre forme reconnue par une autre source ; elle tient lieu de genre.
  if (meta.genre === 'Roman' && meta.forme && meta.forme !== 'Roman') {
    meta.genre = meta.forme;
    for (const [source, champs] of given) {
      if (champs.includes('genre')) champs.splice(champs.indexOf('genre'), 1);
      if (champs.includes('forme')) given.get(source).push('genre');
    }
  }
  // Styles d'un disque (S120) : ceux de la première source, complétés par les autres, qui donnent aussi leur genre s'il diffère.
  if (isMusicType(category)) {
    let styles = null;
    for (const source of order) {
      const { genre } = picks[source].fields.meta ?? {};
      const named = picks[source].fields.meta?.styles ?? [];
      const next = musicStyles(styles ?? named, styles ? [...named, genre] : [genre], meta.genre);
      if ((next?.length ?? 0) > (styles?.length ?? 0)) given.get(source).push('styles');
      styles = next;
    }
    if (styles) meta.styles = styles;
  }
  // Styles d'un volume qui se lit (S118) : ceux de toutes les sources, et les genres qui n'ont pas été retenus.
  if (!isMusicType(category)) {
    // S122 : la forme retenue n'est pas aussi un style (« Nouvelles »).
    const named = (source) => [picks[source].fields.meta?.genre, ...(picks[source].fields.meta?.styles ?? [])].filter((name) => !meta.forme || name !== meta.forme);
    const styles = printed(category) ? cleanStyles(order.flatMap((source) => named(source)), meta.genre) : null;
    if (styles) meta.styles = styles;
    for (const source of styles ? order : []) {
      if (cleanStyles(named(source), meta.genre)) given.get(source).push('styles');
    }
  }
  for (const source of order) {
    for (const [key, value] of Object.entries(picks[source].fields.ids ?? {})) {
      if (key in ids) continue;
      ids[key] = value;
      given.get(source).push(key);
    }
  }
  // S189 : une accroche d'une ligne (BnF) cède la place à un vrai résumé (Sudoc).
  const told = (source) => picks[source].fields.notes?.length ?? 0;
  const notesFrom = order.find((source) => told(source) >= 120) ?? order.find(told);
  if (notesFrom) given.get(notesFrom).push('resume');
  const sources = order
    .filter((source) => given.get(source).length)
    .map((nom) => ({ nom, date, champs: given.get(nom) }));
  // S53 : ce que les autres sources confirment ou contredisent n'est plus perdu.
  const trust = evidence(picks, { meta, sources }, date);
  return { meta, ids, sources: trust.sources, ...(Object.keys(trust.preuves).length ? { preuves: trust.preuves } : {}), ...(notesFrom ? { resume: picks[notesFrom].fields.notes } : {}) };
}

/** Item prêt pour store.addItem (sans id) ; lève une erreur si le modèle n'est pas respecté. */
export function buildItem({ meta, ids, sources, resume, preuves }, { type: kind, possession }) {
  // S27 : « cd », « vinyle » → album avec ce support ; « film:dvd » → film en DVD ; sinon le support par défaut du rayon.
  const { type, supports } = resolveKind(kind);
  const music = isMusicType(type);
  const item = { type, possession, supports, ids, meta, sources, ...(preuves ? { preuves } : {}) };
  if (!music) item.lecture = { statut: null }; // statuts de lecture masqués pour la musique (BRIEF.md § 3)
  if (resume) item.resume = resume; // S187 : plus dans vos notes
  const errors = validateItem({ ...item, id: 'nouveau' });
  if (errors.length) throw new Error(`Fiche incomplète : ${errors.join(', ')}.`);
  return item;
}

// Champs qui décrivent l'œuvre plutôt que l'édition : seuls repris d'une autre édition.
// La langue en est exclue : l'autre édition peut être l'original ou une traduction.
const WORK_FIELDS = ['titre', 'sousTitre', 'auteurs', 'editeur', 'collection', 'serie', 'tome', 'gamme', 'genre', 'forme', 'styles', 'systeme', 'typeOuvrage', 'titreOriginal',
  'joueursMin', 'joueursMax', 'dureeMin', 'dureeMax', 'ageMin', 'mecanismes'];

/**
 * Candidat d'une autre édition (trouvé par titre) adapté au code scanné : on garde l'œuvre,
 * on écarte ce qui dépend de l'édition (année, pages, prix, couverture, identifiants).
 * Le code scanné est ajouté ensuite par l'appelant, sans être attribué à cette source.
 */
export function asOtherEdition(found) {
  const meta = Object.fromEntries(WORK_FIELDS.filter((field) => found.fields.meta?.[field] !== undefined)
    .map((field) => [field, found.fields.meta[field]]));
  return { ...found, otherEdition: true, fields: { type: found.fields.type, meta, ids: {} } };
}

/** Prix imprimé saisi à la main (euros) ; met à jour la provenance. Sans effet si le montant est inchangé. */
export function withPrintedPrice(item, amount, date) {
  if (amount == null || amount === item.meta.prixInitial?.montant) return item;
  const sources = item.sources ?? [];
  const manual = sources.find(({ nom }) => nom === 'manuel');
  const champs = [...new Set([...(manual?.champs ?? []), 'prixInitial'])];
  return {
    ...item,
    meta: { ...item.meta, prixInitial: { montant: amount, devise: 'EUR', source: 'manuel' } },
    sources: [...sources.filter(({ nom }) => nom !== 'manuel'), { nom: 'manuel', date, champs }],
  };
}

/**
 * Fiche d'un PDF : support « pdf » (et « papier » si l'exemplaire existe aussi), lien de partage facultatif.
 * Le fichier lui-même n'est jamais conservé.
 */
export function withPdf(item, { link = '', service = null, paper = false } = {}) {
  const lien = link.trim();
  const next = { ...item, supports: paper ? ['papier', 'pdf'] : ['pdf'] };
  if (lien) next.pdf = { lien, ...(service ? { service } : {}) };
  return next;
}

/** Rattache un PDF à une fiche existante : ajoute le support, garde le lien existant si aucun n'est donné. */
export function attachPdf(item, { link = '', service = null } = {}) {
  const lien = link.trim();
  const supports = [...new Set([...(item.supports ?? []), 'pdf'])];
  return { ...item, supports, ...(lien ? { pdf: { lien, ...(service ? { service } : {}) } } : {}) };
}
