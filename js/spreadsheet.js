// Import d'un tableur (S16) : fichier CSV lu sur l'appareil, colonnes associées aux champs, volumes prêts à ajouter.
// Fonctions pures. Aucun envoi : le fichier ne quitte pas le navigateur.

import { isArrival } from './arrival.js';
import { CATEGORY_LABELS, SUPPORT_LABELS, isMusicType, resolveKind } from './catalog.js';
import { parseTags, parseNames } from './item-edit.js';
import { ROLES, parseOthers } from './roles.js';
import { capitalize, withoutGender } from './words.js';
import { parseCode } from './isbn.js';
import { validateItem } from './schema.js';
import { DEFAULT_LENDER } from './borrow.js';
import { findByCode, normalize } from './search.js';

export const SHEET_SOURCE = 'tableur';
export const MAX_ROWS = 5000;

// S169 : une colonne par rôle (meta.contributions, js/roles.js) ; « autres » lit « Nom (rôle) ; Nom (rôle) », comme « Modifier ».
export const ROLE_FIELDS = ['scenariste', 'dessinateur', 'illustrateur', 'traducteur', 'prefacier', 'postfacier', 'adaptateur', 'annotateur', 'directeur', 'cartographe', 'photographe', 'compositeur'];
/** Leurs noms sont aussi des auteurs du volume (js/roles.js, principal) ; un illustrateur est nommé à côté. */
const AUTHOR_ROLES = ['scenariste', 'dessinateur'];

/** Champs proposés pour chaque colonne ; '' = colonne ignorée. */
export const SHEET_FIELDS = {
  '': 'Ignorer',
  titre: 'Titre',
  sousTitre: 'Sous-titre',
  auteurs: 'Auteurice(s)',
  ...Object.fromEntries(ROLE_FIELDS.map((role) => [role, capitalize(ROLES[role].mot)])),
  autres: 'Autres rôles : « Nom (rôle) ; … »',
  isbn: 'ISBN ou EAN',
  editeur: 'Éditeur',
  annee: 'Année',
  serie: 'Série',
  tome: 'Tome',
  gamme: 'Gamme',
  collection: 'Collection',
  pages: 'Pages',
  langue: 'Langue',
  type: 'Type',
  support: 'Support',
  genre: 'Genre',
  edition: 'Édition',
  possession: 'Possession',
  statut: 'Statut de lecture',
  commenceLe: 'Commencé le',
  luLe: 'Lu le',
  note: 'Note',
  avis: 'Avis',
  emplacement: 'Emplacement',
  etiquettes: 'Étiquettes',
  prixPaye: 'Prix payé',
  dateAchat: 'Date d\'achat',
  arrivee: 'Arrivé le',
  univers: 'Univers',
  notes: 'Notes',
  resume: 'Résumé',
};

// En-têtes reconnus (sans accents ni casse), dont ceux des exports Goodreads et Babelio.
const HEADER_HINTS = {
  titre: ['titre', 'title', 'nom', 'album', 'oeuvre'],
  sousTitre: ['sous titre', 'subtitle'],
  auteurs: ['auteur', 'auteurs', 'author', 'authors', 'artiste', 'artist', 'additional authors'],
  scenariste: ['scenariste', 'scenaristes', 'scenario', 'writer'],
  dessinateur: ['dessinateur', 'dessinateurs', 'dessin', 'dessins', 'penciller'],
  illustrateur: ['illustrateur', 'illustrateurs', 'illustratrice', 'illustration', 'illustrations', 'illustrator'],
  traducteur: ['traducteur', 'traducteurs', 'traductrice', 'traduction', 'traduit par', 'translator'],
  prefacier: ['prefacier', 'preface', 'prefaciere', 'auteur de la preface'],
  postfacier: ['postfacier', 'postface', 'auteur de la postface'],
  adaptateur: ['adaptateur', 'adaptation'],
  annotateur: ['edition scientifique', 'editeur scientifique', 'annotateur'],
  directeur: ['direction de publication', 'directeur de publication', 'directeur d ouvrage', 'sous la direction de'],
  cartographe: ['cartographie', 'cartographe'],
  photographe: ['photographe', 'photographie', 'photographies'],
  compositeur: ['composition', 'compositeur', 'composer'],
  autres: ['autres contributeurs', 'contributeurs', 'contributions', 'autres contributions', 'autres roles', 'roles'],
  isbn: ['isbn', 'isbn ou ean', 'isbn13', 'isbn 13', 'isbn10', 'ean', 'ean13', 'code barre', 'code barres', 'code-barres', 'gtin'],
  editeur: ['editeur', 'editeurs', 'publisher', 'label', 'maison d edition'],
  annee: ['annee', 'year', 'year published', 'original publication year', 'date de publication', 'parution', 'date de parution'],
  serie: ['serie', 'series', 'saga', 'cycle'],
  tome: ['tome', 'numero', 'volume', 'no', 'n', 'num'],
  gamme: ['gamme', 'jeu', 'game line'],
  collection: ['collection'],
  pages: ['pages', 'nombre de pages', 'number of pages', 'nb pages'],
  langue: ['langue', 'language'],
  type: ['type', 'categorie', 'format', 'genre de support'],
  support: ['support', 'supports'],
  genre: ['genre', 'genres'],
  edition: ['edition', 'mention d edition'],
  possession: ['possession', 'possede', 'wishlist', 'liste'],
  statut: ['statut', 'lecture', 'statut de lecture', 'exclusive shelf', 'etat de lecture', 'lu'],
  commenceLe: ['commence le', 'debut de lecture', 'date started'],
  luLe: ['lu le', 'date read', 'date de lecture', 'fin de lecture'],
  note: ['note', 'my rating', 'rating', 'ma note', 'etoiles'],
  avis: ['avis', 'my review', 'review', 'critique', 'commentaire'],
  emplacement: ['emplacement', 'location', 'rangement', 'etagere', 'lieu'],
  etiquettes: ['etiquettes', 'etiquette', 'tags', 'bookshelves', 'mots cles'],
  prixPaye: ['prix', 'prix paye', 'price', 'prix d achat'],
  dateAchat: ['date d achat', 'achete le', 'date acquired', 'date achat'],
  arrivee: ['arrive le', 'arrivee', 'date d arrivee'],
  univers: ['univers', 'universe', 'licence'],
  notes: ['notes', 'remarques', 'private notes'],
  resume: ['resume', 'presentation', 'synopsis', 'quatrieme de couverture'],
};

const TYPE_WORDS = {
  livre: ['livre', 'livres', 'roman', 'romans', 'book', 'essai', 'poche'],
  bd: ['bd', 'bande dessinee', 'bandes dessinees'],
  manga: ['manga', 'mangas'],
  comics: ['comics', 'comic', 'graphic novel'],
  jdr: ['jdr', 'jeu de role', 'jeux de role', 'rpg'],
  // S27 : un support suffit à dire la catégorie (« cd » → album sur CD, « dvd » → film en DVD).
  cd: ['cd', 'album cd'],
  vinyle: ['vinyle', 'vinyles', 'vinyl', 'lp', '33 tours', '45 tours'],
  'film:dvd': ['dvd', 'film dvd'],
  'film:bluray': ['blu-ray', 'bluray', 'blu ray'],
  film: ['film', 'films', 'movie'],
  serie: ['serie', 'series', 'serie tv'],
  jeu: ['jeu de societe', 'jeux de societe', 'jeu', 'board game', 'boardgame'],
  jeuvideo: ['jeu video', 'jeux video', 'video game'],
  magazine: ['magazine', 'magazines', 'revue', 'revues', 'periodique', 'journal'],
  livrejeu: ['livre jeu', 'livres jeux', 'livre dont vous etes le heros', 'ldvelh', 'gamebook'],
};
const STATUS_WORDS = {
  lu: ['lu', 'lue', 'read', 'termine', 'oui'],
  en_cours: ['en cours', 'currently reading', 'currently-reading', 'en lecture'],
  pile: ['a lire', 'pile', 'to read', 'to-read', 'pal', 'non lu'],
  abandonne: ['abandonne', 'abandon', 'did not finish', 'dnf'],
};
const WISH_WORDS = ['wishlist', 'en wishlist', 'souhait', 'envie', 'a acheter', 'liste d envies', 'non', 'wish', 'souhaite'];
// S57 : commandés, pas encore arrivés ; la date et le montant se complètent sur la fiche.
const ORDER_WORDS = ['attendu', 'commande', 'precommande', 'en commande', 'souscription', 'preorder', 'pre order'];
// S29 : emprunts à une médiathèque, importés comme déjà rendus (historique de lectures).
const BORROW_WORDS = ['emprunte', 'emprunt', 'mediatheque', 'bibliotheque municipale', 'pret mediatheque'];

const OWNED_WORDS = ['possede', 'possedee', 'owned'];

const key = (text) => normalize(String(text ?? '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const lookup = (table, value) => {
  const wanted = key(value);
  return Object.keys(table).find((name) => table[name].includes(wanted)) ?? null;
};

/** S195 : le nom affiché d'une catégorie ou d'un support, tel que l'export l'écrit. */
const labelled = (labels, value) => Object.keys(labels).find((name) => key(labels[name]) === key(value)) ?? null;

/** Séparateur probable : celui qui découpe le plus la première ligne (point-virgule, virgule, tabulation). */
function guessDelimiter(text) {
  const firstLine = text.split(/\r?\n/, 1)[0];
  return [';', ',', '\t'].map((delimiter) => [delimiter, firstLine.split(delimiter).length])
    .sort((a, b) => b[1] - a[1])[0][0];
}

/** Lecture CSV (RFC 4180 : guillemets, guillemets doublés, retours à la ligne dans un champ). */
export function parseCsv(text) {
  const source = String(text ?? '').replace(/^﻿/, '');
  const delimiter = guessDelimiter(source);
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field === '') quoted = true;
    else if (char === delimiter) {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += char;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  const nonEmpty = rows.filter((cells) => cells.some((cell) => cell.trim()));
  const [headers = [], ...data] = nonEmpty;
  return { delimiter, headers: headers.map((header) => header.trim()), rows: data };
}

/** Champ deviné pour chaque en-tête ; un champ n'est attribué qu'une fois (la première colonne qui convient). */
export function guessMapping(headers) {
  const used = new Set();
  return headers.map((header) => {
    const wanted = withoutGender(key(header)); // S185 : « Auteurice(s) », « traducteur·ices »
    const field = Object.keys(HEADER_HINTS).find((name) => !used.has(name) && HEADER_HINTS[name].includes(wanted));
    if (field) used.add(field);
    return field ?? '';
  });
}

/** « Nom (rôle) ; … » ; une entrée sans rôle reconnu est rendue à part plutôt que devinée. */
function readOthers(text) {
  const known = [];
  const unread = [];
  for (const part of String(text ?? '').split(/[;\n]/).map((one) => one.trim()).filter(Boolean)) {
    try {
      known.push(...parseOthers(part));
    } catch {
      unread.push(part);
    }
  }
  return { known, unread };
}

/** Rôles d'une ligne : { auteurs, contributions, unread }. La colonne « Auteur(s) » garde l'ordre ; scénaristes et dessinateurs s'y ajoutent. */
function rolesOf(cell) {
  const { known, unread } = readOthers(cell('autres'));
  const given = [...ROLE_FIELDS.flatMap((role) => parseNames(cell(role)).map((nom) => ({ nom, role, ...(ROLES[role].principal && !AUTHOR_ROLES.includes(role) ? { aCote: true } : {}) }))), ...known];
  const auteurs = [...new Set([...parseNames(cell('auteurs')), ...given.filter(({ role }) => AUTHOR_ROLES.includes(role)).map(({ nom }) => nom)])];
  const contributions = given.filter(({ nom, role }, index) => given.findIndex((other) => other.nom === nom && other.role === role) === index);
  return { auteurs, contributions, unread };
}

/** ISBN ou EAN d'une cellule (Goodreads écrit ="9782…"). */
function cleanCodeCell(value) {
  const text = String(value ?? '').replace(/^=?"?|"?$/g, '').replace(/[\s-]/g, '');
  return text && parseCode(text) ? text : '';
}

function parseAmount(value) {
  const text = String(value ?? '').replace(/\s|€|EUR/gi, '').replace(',', '.');
  if (!text) return undefined;
  const number = Number(text);
  return Number.isFinite(number) && number >= 0 ? number : undefined;
}

/** Date AAAA-MM-JJ depuis « 2024-03-05 », « 05/03/2024 » ou « 2024/03/05 ». */
export function parseDay(value) {
  const text = String(value ?? '').trim();
  let match = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (match) return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
  match = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (match) return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
  return undefined;
}

/** S195 : une arrivée se dit au jour, au mois ou à l'année près. */
const dayOrPeriod = (text) => (isArrival(text) ? text : parseDay(text));

/** Note sur 5 (arrondie) ; 0 ou illisible : pas de note. Une note sur 10 ou sur 20 se lit « 7/10 », « 14/20 ». */
export function parseRating(value) {
  const text = String(value ?? '').trim().replace(',', '.');
  const match = text.match(/^(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+))?$/);
  if (!match) return undefined;
  const scale = Number(match[2] ?? 5);
  const note = Math.round((Number(match[1]) / scale) * 5);
  return note >= 1 && note <= 5 ? note : undefined;
}

/**
 * Lignes → volumes (sans id). options : { type, possession, date, existing }.
 * existing : volumes de la bibliothèque, pour écarter les ISBN déjà présents (skipKnown).
 * Retourne { items, skipped: [{ line, reason }] } ; line compte à partir de 2 (ligne d'en-tête = 1).
 */
export function rowsToItems(rows, mapping, { type = 'livre', possession = 'possede', date, existing = [], skipKnown = true }) {
  const items = [];
  const skipped = [];
  const seenCodes = new Set();
  rows.slice(0, MAX_ROWS).forEach((cells, index) => {
    const line = index + 2;
    const cell = (field) => {
      const column = mapping.indexOf(field);
      return column >= 0 ? String(cells[column] ?? '').trim().replace(/^'(?=[=+\-@])/, '') : ''; // S195 : l'apostrophe de l'export
    };
    const titre = cell('titre');
    if (!titre) {
      skipped.push({ line, reason: 'titre vide' });
      return;
    }
    const kind = resolveKind((cell('type') && labelled(CATEGORY_LABELS, cell('type'))) || (lookup(TYPE_WORDS, cell('type')) ?? type));
    const itemType = kind.type;
    const given = cell('support').split(',').map((name) => labelled(SUPPORT_LABELS, name)).filter(Boolean);
    const supports = given.length ? given : kind.supports;
    const music = isMusicType(itemType);
    const code = cleanCodeCell(cell('isbn'));
    const parsedCode = code ? parseCode(code) : null;
    if (code && skipKnown && (findByCode(existing, code).length || seenCodes.has(code))) {
      skipped.push({ line, reason: `déjà présent (${code})` });
      return;
    }
    if (code) seenCodes.add(code);
    const possessionCell = key(cell('possession'));
    const wish = possessionCell && WISH_WORDS.includes(possessionCell);
    const borrowed = possessionCell && BORROW_WORDS.includes(possessionCell);
    const owned = possessionCell && OWNED_WORDS.includes(possessionCell);
    const ordered = possessionCell && ORDER_WORDS.includes(possessionCell);
    const statut = music ? null : lookup(STATUS_WORDS, cell('statut'));
    const annee = Number.parseInt(cell('annee').match(/\d{4}/)?.[0] ?? '', 10);
    const pages = Number.parseInt(cell('pages'), 10);
    const note = parseRating(cell('note'));
    const texte = cell('avis');
    const prixPaye = parseAmount(cell('prixPaye'));
    const dateAchat = parseDay(cell('dateAchat'));
    const arrivee = cell('arrivee') ? dayOrPeriod(cell('arrivee')) : undefined;
    const debut = parseDay(cell('commenceLe')) ?? null;
    const fin = parseDay(cell('luLe')) ?? null;
    const tags = parseTags(cell('etiquettes'));
    const { auteurs, contributions, unread } = rolesOf(cell);
    const meta = Object.fromEntries(Object.entries({
      titre,
      sousTitre: cell('sousTitre'),
      genre: cell('genre'),
      edition: cell('edition'),
      auteurs,
      contributions,
      editeur: cell('editeur'),
      annee: Number.isFinite(annee) ? annee : undefined,
      serie: cell('serie'),
      tome: cell('tome').replace(/\.0$/, ''),
      gamme: cell('gamme'),
      collection: cell('collection'),
      pages: Number.isFinite(pages) && pages > 0 ? pages : undefined,
      langue: cell('langue').slice(0, 2).toLowerCase(),
    }).filter(([, value]) => value !== undefined && value !== '' && !(Array.isArray(value) && !value.length)));
    const manuel = Object.fromEntries(Object.entries({
      emplacement: cell('emplacement'), prixPaye, dateAchat, arrivee, notes: [cell('notes'), unread.length && `Contributions sans rôle reconnu : ${unread.join(' ; ')}`].filter(Boolean).join('\n'),
    }).filter(([, value]) => value !== undefined && value !== ''));
    const item = {
      type: itemType,
      possession: wish ? 'wishlist' : borrowed ? 'emprunte' : ordered ? 'attendu' : owned ? 'possede' : possession,
      supports,
      meta,
      ...(parsedCode ? { ids: parsedCode.kind === 'isbn' ? { isbn: parsedCode.isbn13 } : { ean: code } } : {}),
      ...(Object.keys(manuel).length ? { manuel } : {}),
      ...(cell('resume') ? { resume: cell('resume') } : {}),
      ...(tags.length ? { etiquettes: tags } : {}),
      ...(cell('univers') ? { univers: { valeur: cell('univers'), deduit: false } } : {}),
      ...(note || texte ? { avis: { note: note ?? null, texte } } : {}),
      ...(music ? {} : { lecture: { statut: statut ?? (fin ? 'lu' : null), debut: debut && fin && debut > fin ? null : debut, fin } }),
      sources: [{ nom: SHEET_SOURCE, date, champs: [...new Set(mapping.filter(Boolean).flatMap((field) => (AUTHOR_ROLES.includes(field) ? ['auteurs', 'contributions'] : ROLE_FIELDS.includes(field) || field === 'autres' ? ['contributions'] : [field])))] }],
    };
    // Emprunt importé : rendu (dates d'emprunt inconnues), à la médiathèque par défaut, corrigeable dans Modifier.
    if (item.possession === 'emprunte') item.emprunt = { lieu: DEFAULT_LENDER, depuis: null, retour: null, rendu: date };
    const errors = validateItem({ ...item, id: 'essai' });
    if (errors.length) skipped.push({ line, reason: errors.join(', ') });
    else items.push(item);
  });
  if (rows.length > MAX_ROWS) skipped.push({ line: MAX_ROWS + 2, reason: `au-delà de ${MAX_ROWS} lignes, non lu` });
  return { items, skipped };
}
