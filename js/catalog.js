// Rayons, catégories et supports (S27) : la segmentation de la collection, comme en médiathèque.
// Rayon (Livres, Musique, Films, Ludothèque) > catégorie (champ `type` du volume) > genre (meta.genre).
// Le support (papier, CD, DVD, boîte…) dit sur quoi le volume est enregistré, pas ce qu'il est.
// Fonctions pures.

import { bestCover } from './cover-url.js';

export const RAYON_LABELS = { livres: 'Livres', musique: 'Musique', films: 'Films', ludotheque: 'Ludothèque' };

/**
 * Catégories, dans l'ordre d'affichage. activite : ce que l'on fait du volume (statuts proposés) ;
 * lecture (pages, Bilan), ecoute (pas de statut, bloc Écoute), film (à voir, vu), jeu (à jouer, joué).
 */
export const CATEGORIES = {
  livre: { label: 'Livre', plural: 'Livres', rayon: 'livres', activite: 'lecture' },
  bd: { label: 'Bande dessinée', plural: 'Bandes dessinées', rayon: 'livres', activite: 'lecture' },
  comics: { label: 'Comics', plural: 'Comics', rayon: 'livres', activite: 'lecture' },
  manga: { label: 'Manga', plural: 'Mangas', rayon: 'livres', activite: 'lecture' },
  magazine: { label: 'Magazine', plural: 'Magazines', rayon: 'livres', activite: 'lecture' }, // S170 : par titre (meta.serie), puis numéro (js/issues.js)
  album: { label: 'Album', plural: 'Albums', rayon: 'musique', activite: 'ecoute' },
  single: { label: 'Single, EP', plural: 'Singles et EP', rayon: 'musique', activite: 'ecoute' },
  compilation: { label: 'Compilation', plural: 'Compilations', rayon: 'musique', activite: 'ecoute' },
  bo: { label: 'Bande originale', plural: 'Bandes originales', rayon: 'musique', activite: 'ecoute' },
  film: { label: 'Film', plural: 'Films', rayon: 'films', activite: 'film' },
  serie: { label: 'Série', plural: 'Séries', rayon: 'films', activite: 'film' },
  docu: { label: 'Documentaire', plural: 'Documentaires', rayon: 'films', activite: 'film' },
  spectacle: { label: 'Spectacle', plural: 'Spectacles', rayon: 'films', activite: 'film' },
  jdr: { label: 'Jeu de rôle', plural: 'Jeux de rôle', rayon: 'ludotheque', activite: 'lecture' },
  jeu: { label: 'Jeu de société', plural: 'Jeux de société', rayon: 'ludotheque', activite: 'jeu', support: 'boite' },
  livrejeu: { label: 'Livre-jeu', plural: 'Livres-jeux', rayon: 'ludotheque', activite: 'lecture' },
  jeuvideo: { label: 'Jeu vidéo', plural: 'Jeux vidéo', rayon: 'ludotheque', activite: 'jeu', support: 'boite' },
};

/** Libellés des catégories (listes de choix, validation). */
export const CATEGORY_LABELS = Object.fromEntries(Object.entries(CATEGORIES).map(([key, { label }]) => [key, label]));

export const SUPPORT_LABELS = {
  papier: 'Papier', pdf: 'PDF', numerique: 'Numérique', audio: 'Livre audio',
  cd: 'CD', vinyle: 'Vinyle', cassette: 'Cassette',
  dvd: 'DVD', bluray: 'Blu-ray', boite: 'Boîte',
};

/** Supports proposés par rayon ; le premier est celui d'un volume ajouté sans précision. */
export const SUPPORTS_BY_RAYON = {
  livres: ['papier', 'pdf', 'numerique', 'audio'],
  musique: ['cd', 'vinyle', 'cassette', 'numerique'],
  films: ['dvd', 'bluray', 'numerique'],
  ludotheque: ['papier', 'pdf', 'boite', 'numerique'],
};

// Anciennes catégories (avant S27) : le support servait de type pour la musique.
const LEGACY = { cd: { type: 'album', support: 'cd' }, vinyle: { type: 'album', support: 'vinyle' } };

/**
 * Choix d'ajout → { type, supports }. Accepte une catégorie (« livre », « jeu »), un ancien type (« cd »)
 * ou une catégorie suivie de son support (« film:dvd »). Une valeur inconnue est rendue telle quelle (la validation la refusera).
 */
export function resolveKind(value) {
  if (LEGACY[value]) return { type: LEGACY[value].type, supports: [LEGACY[value].support] };
  const [type, support] = String(value ?? '').split(':');
  const category = CATEGORIES[type];
  const fallback = category?.support ?? (category ? SUPPORTS_BY_RAYON[category.rayon][0] : 'papier'); // support propre (boîte d'un jeu), sinon celui du rayon
  return { type, supports: [support && SUPPORT_LABELS[support] ? support : fallback] };
}

/** Miniature enregistrée avant 1.58.1 → grande image (cover-url.js), pour la couverture et celles proposées à côté. */
function withBestCover(item) {
  const url = item?.meta?.couvertureUrl;
  const others = item?.preuves?.couvertureUrl;
  const small = (value) => bestCover(value) !== value;
  if (!small(url) && !(Array.isArray(others) && others.some((other) => small(other?.valeur)))) return item;
  return {
    ...item,
    meta: { ...item.meta, ...(url ? { couvertureUrl: bestCover(url) } : {}) },
    ...(Array.isArray(others) ? { preuves: { ...item.preuves, couvertureUrl: others.map((other) => ({ ...other, valeur: bestCover(other?.valeur) })) } } : {}),
  };
}

/** Volume d'avant S27 → forme actuelle (cd, vinyle → album, avec le support). Sans effet sur un volume à jour. */
export function migrateItem(raw) {
  const item = withBestCover(raw);
  const legacy = LEGACY[item?.type];
  if (!legacy) return item;
  const supports = Array.isArray(item.supports) ? item.supports : [];
  return { ...item, type: legacy.type, supports: supports.includes(legacy.support) ? supports : [...supports, legacy.support] };
}

export const rayonOfType = (type) => CATEGORIES[type]?.rayon ?? (LEGACY[type] ? 'musique' : 'livres');
export const rayonOf = (item) => rayonOfType(item.type);
export const activityOfType = (type) => CATEGORIES[type]?.activite ?? (LEGACY[type] ? 'ecoute' : 'lecture');
export const isMusicType = (type) => rayonOfType(type) === 'musique';

// Livres (type « livre ») : la catégorie affichée est la forme (Roman, Essai…), donnée par une source ou choisie dans Modifier
// (meta.forme, S122), sinon déduite du genre.
const BOOK_FORMS = [
  { label: 'Roman', plural: 'Romans', genres: ['roman', 'policier', 'thriller', 'science-fiction', 'fantasy', 'fantastique', 'horreur', // S119 : préciser le genre d'un roman ne le sort pas des Romans
    'western', 'romance', 'aventure', 'espionnage', 'roman policier', 'roman noir', 'roman historique', 'polar', 'sf', 'dystopie', 'uchronie', 'space opera', 'cyberpunk', 'steampunk', 'urban fantasy'] },
  { label: 'Nouvelles', plural: 'Nouvelles', genres: ['nouvelles'] },
  { label: 'Poésie', plural: 'Poésie', genres: ['poesie'] },
  { label: 'Théâtre', plural: 'Théâtre', genres: ['theatre'] },
  { label: 'Essai', plural: 'Essais', genres: ['essai', 'critique litteraire'] },
  { label: 'Documentaire', plural: 'Documentaires', genres: ['documentaire', 'biographie', 'pratique'] },
  { label: 'Jeunesse', plural: 'Jeunesse', genres: ['jeunesse', 'album jeunesse'] },
  { label: 'Beau livre', plural: 'Beaux livres', genres: ['beau livre'] },
];
const OTHER_BOOKS = { label: 'Livre', plural: 'Autres livres' };
const plain = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Formes qu'un livre peut avoir (meta.forme, S122). */
export const BOOK_FORM_LABELS = BOOK_FORMS.map(({ label }) => label);

/** Forme d'un livre d'après son genre : { label, plural }. */
function bookForm(genre) {
  const key = plain(genre);
  return BOOK_FORMS.find(({ genres }) => genres.includes(key)) ?? OTHER_BOOKS;
}

/** Forme que ce genre nomme lui-même (« Essai », « Roman policier »), ou null : « Policier » n'en nomme aucune, il la laisse deviner. */
export function formNamedBy(genre) {
  const { label } = bookForm(genre);
  return label === OTHER_BOOKS.label || (label === 'Roman' && !/^roman\b/.test(plain(genre))) ? null : label;
}

/** Forme d'un livre (S122) : { label, plural, deduit } ; deduit : lue dans le genre, jamais écrite dans la fiche. null pour un autre type. */
export function formOf(item) {
  if (item.type !== 'livre') return null;
  const given = BOOK_FORMS.find(({ label }) => label === item.meta?.forme);
  const { label, plural } = given ?? bookForm(item.meta?.genre);
  return { label, plural, deduit: !given };
}

const ORDER = Object.keys(CATEGORIES);
const FORM_ORDER = [...BOOK_FORMS.map(({ label }) => label), OTHER_BOOKS.label];

/**
 * Catégorie affichée d'un volume : { key, label, plural, rayon, rank } ; rank sert au tri (rayon, puis catégorie).
 * Un livre prend sa forme (« Roman »), les autres leur catégorie.
 */
export function categoryOf(item) {
  const type = migrateItem(item).type;
  const category = CATEGORIES[type] ?? CATEGORIES.livre;
  const base = ORDER.indexOf(CATEGORIES[type] ? type : 'livre') * 100;
  if (type !== 'livre') return { key: type, label: category.label, plural: category.plural, rayon: category.rayon, rank: base };
  const form = formOf(item);
  return { key: `livre:${form.label}`, label: form.label, plural: form.plural, rayon: 'livres', rank: base + FORM_ORDER.indexOf(form.label) };
}

/** « Livres › Roman » : chemin lisible d'un volume. */
export const categoryPath = (item) => `${RAYON_LABELS[rayonOf(item)]} › ${categoryOf(item).label}`;

/** Catégories présentes, dans l'ordre : [label] (filtre Catégorie). */
export function knownCategories(items) {
  const seen = new Map();
  for (const item of items) {
    const { label, rank } = categoryOf(item);
    if (!seen.has(label) || seen.get(label) > rank) seen.set(label, rank);
  }
  return [...seen].sort((a, b) => a[1] - b[1]).map(([label]) => label);
}

// Statuts : mêmes valeurs stockées (pile, en_cours, lu, abandonne), mots selon l'activité.
const STATUS_WORDS = {
  lecture: { pile: 'À lire', en_cours: 'En cours', lu: 'Lu', abandonne: 'Abandonné' },
  film: { pile: 'À voir', en_cours: 'En cours', lu: 'Vu', abandonne: 'Abandonné' },
  jeu: { pile: 'À jouer', en_cours: 'En cours', lu: 'Joué', abandonne: 'Abandonné' },
};

/** Libellés des statuts pour un volume ; null pour la musique (pas de statut, bloc Écoute). */
export const statusLabelsFor = (item) => STATUS_WORDS[activityOfType(item.type)] ?? null;

/**
 * Statuts proposés pour un volume (S87, décision de l'utilisateur) : « À jouer » et « Joué » seulement pour un jeu de société,
 * qu'on ressort sans le « finir ». Un autre statut déjà enregistré reste visible sur le volume qui le porte.
 */
export function statusChoicesFor(item) {
  const labels = statusLabelsFor(item);
  if (!labels || item.type !== 'jeu') return labels;
  return Object.fromEntries(Object.entries(labels).filter(([value]) => ['pile', 'lu'].includes(value) || value === item.lecture?.statut));
}

/** Intitulé du bloc de statut (« Lecture », « Visionnage », « Partie »). */
export const ACTIVITY_LABELS = { lecture: 'Lecture', film: 'Visionnage', jeu: 'Partie', ecoute: 'Écoute' };

/** Intitulé des personnes : Auteur(s), Artiste(s), Réalisation. */
export function peopleLabel(item) {
  const rayon = rayonOf(item);
  if (rayon === 'musique') return 'Artiste(s)';
  if (rayon === 'films') return 'Réalisation';
  return 'Auteurice(s)';
}

/** Intitulé de l'éditeur : Label (musique), Éditeur. */
export const publisherLabel = (item) => (rayonOf(item) === 'musique' ? 'Label' : 'Éditeur');

/** Libellé d'un choix d'ajout : « Single, EP — CD » pour « single:cd », « Album — CD » pour « cd ». */
export function kindLabel(kind) {
  const { type, supports } = resolveKind(kind);
  return [CATEGORIES[type]?.label ?? type, SUPPORT_LABELS[supports[0]]].filter(Boolean).join(' — ');
}

/**
 * Choix proposés à l'ajout : par ISBN ou titre (livres et JdR, mémorisé dans les réglages), par un autre code
 * (disque, film, jeu, et S50 : boîte ou livret de JdR, livre ou magazine sans ISBN (S170 : chacun le sien) ; la valeur porte le support, résolue par
 * resolveKind).
 */
export const ADD_CHOICES = {
  livre: [['livre', 'Livre'], ['bd', 'Bande dessinée'], ['comics', 'Comics'], ['manga', 'Manga'], ['jdr', 'Jeu de rôle'], ['livrejeu', 'Livre-jeu']],
  code: [['cd', 'Album — CD'], ['vinyle', 'Album — vinyle'], ['film:dvd', 'Film — DVD'], ['film:bluray', 'Film — Blu-ray'],
    ['serie:dvd', 'Série — DVD'], ['jdr:boite', 'Jeu de rôle — boîte'], ['jdr', 'Jeu de rôle — livret'], ['jeu', 'Jeu de société'], ['jeuvideo', 'Jeu vidéo'], ['magazine', 'Magazine'], ['livre', 'Livre']],
};
