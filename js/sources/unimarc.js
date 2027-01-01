// Lecture d'une notice UNIMARC : outils communs à la BnF (réponse SRU, espace de noms marcxchange) et au Sudoc (sans espace de
// noms). Extrait de bnf.js en S51. Échantillons : docs/samples/bnf-*.xml, sudoc-*.xml.

import { normalize } from '../search.js';
import { volumeNumber } from '../volume.js';
import { splitEdition } from '../words.js';
import { roleOfCode } from '../roles.js';
import { bestSummary } from '../blurb.js';
import { languageFrom } from './common.js';

// Rôles UNIMARC retenus comme auteurs : auteur (070), illustrateur (440), scénariste (690), rôle absent.
// Les traducteurs (730), préfaciers, directeurs de publication (zone 702) sont écartés.
const AUTHOR_ROLES = ['070', '440', '690', null];

/** Retire les caractères de non-tri (« \x88Une \x89aventure ») et les espaces superflus. */
export const clean = (text) => text?.replace(/[\u0088\u0089\u0098\u009C]/g, '').replace(/\s+/g, ' ').trim() || null;

/** Zones d'une étiquette : chacune est la liste de ses sous-zones { code, text }. */
export const fieldsOf = (record, tag) => [...record.getElementsByTagNameNS('*', 'datafield')]
  .filter((field) => field.getAttribute('tag') === tag)
  .map((field) => [...field.getElementsByTagNameNS('*', 'subfield')]
    .map((sub) => ({ code: sub.getAttribute('code'), text: clean(sub.textContent) })));
/** Zone codée lue telle quelle : les positions comptent, les blancs aussi (105 $a). */
export const rawCoded = (record, tag) => {
  const field = [...record.getElementsByTagNameNS('*', 'datafield')].find((node) => node.getAttribute('tag') === tag);
  const sub = field && [...field.getElementsByTagNameNS('*', 'subfield')].find((node) => node.getAttribute('code') === 'a');
  return sub?.textContent ?? null;
};
export const valueOf = (subfields, code) => subfields.find((sub) => sub.code === code)?.text ?? null;
export const first = (record, tag, code) => fieldsOf(record, tag).map((subs) => valueOf(subs, code)).find(Boolean) ?? null;

export const names = (record, tags, roles) => tags.flatMap((tag) => fieldsOf(record, tag))
  .filter((subs) => roles.includes(valueOf(subs, '4')))
  .map((subs) => [valueOf(subs, 'b'), valueOf(subs, 'a')].filter(Boolean).join(' '))
  .filter(Boolean);
// Les recueils (coffrets de JdR) n'ont souvent ni 700 ni 701 : les auteurs sont en 702, rôle explicite exigé
// (docs/samples/bnf-recueil.xml : 070 auteurs, 651 directeur de publication écarté).
export const authors = (record) => {
  const main = names(record, ['700', '701'], AUTHOR_ROLES);
  return main.length ? main : names(record, ['702'], AUTHOR_ROLES.filter(Boolean));
};

/**
 * Tous les contributeurs, avec leur rôle (S131) : [{ nom, role }], ou null. Une personne peut porter plusieurs codes ($4 répété : texte et
 * dessin) ; un code sans intérêt ici (éditeur commercial, acteur) est laissé. Personnes seulement (zones 70X).
 */
export function contributors(record, type, scheme) {
  const found = ['700', '701', '702'].flatMap((tag) => fieldsOf(record, tag)).flatMap((subs) => {
    const nom = [valueOf(subs, 'b'), valueOf(subs, 'a')].filter(Boolean).join(' ');
    // S132 : la notice d'autorité dit de qui il s'agit : $3, son numéro dans ce catalogue (BnF, ou IdRef pour le Sudoc) ; $o, l'ISNI (BnF).
    const isni = valueOf(subs, 'o')?.match(/^(?:ISNI)?\s*(\d{15}[\dX])$/)?.[1];
    const number = valueOf(subs, '3');
    const autorite = { ...(isni ? { isni } : {}), ...(scheme && /^\d{6,9}[\dX]?$/.test(number ?? '') ? { [scheme]: number } : {}) };
    return nom ? subs.filter(({ code }) => code === '4').map(({ text }) => ({ nom, role: roleOfCode(text, type), ...(Object.keys(autorite).length ? { autorite } : {}) })).filter(({ role }) => role) : [];
  });
  const once = found.filter(({ nom, role }, index) => found.findIndex((other) => other.nom === nom && other.role === role) === index);
  return once.length ? once : null;
}

/** Résumé (zone 330 $a, S189), s'il y en a un de lisible ; en français de préférence. */
export const summary = (record) => bestSummary(fieldsOf(record, '330').map((subs) => valueOf(subs, 'a')), { langue: languageFrom(first(record, '101', 'a')) });

/** « [Recueil. Emysfer] », « [Recueil. Ptolus » → « Emysfer », « Ptolus » ; null pour un autre titre entre crochets. */
export const recueilName = (title) => title?.match(/^\[Recueil\.\s*([^\]]+?)\s*\]?$/)?.[1] ?? null;

/** « 25 EUR », « 19,50 F » → { montant, devise }. */
export function price(text, source) {
  const match = text?.match(/(\d+(?:[.,]\d+)?)\s*(EUR\b|€|FRF\b|F\b)/i);
  if (!match) return null;
  return { montant: Number(match[1].replace(',', '.')), devise: /^F/i.test(match[2]) ? 'FRF' : 'EUR', source };
}

/** « 1 vol. (332 p.) », « 1 volume/48 pages » → nombre de pages. */
export const pages = (text) => Number(text?.match(/(\d+)\s*(?:p\.|pages)/)?.[1]) || null;
/** S132 : « 30 cm », « 24 x 32 cm » (215 $d : hauteur, puis largeur) → hauteur en centimètres. Hors de 5 à 80 cm, une erreur de saisie. */
export const heightCm = (text) => { const value = Number(text?.match(/(\d+(?:[.,]\d+)?)(?:\s*[x×]\s*\d+(?:[.,]\d+)?)?\s*cm/i)?.[1]?.replace(',', '.')); return value >= 5 && value <= 80 ? value : null; };

// Jeux de rôle (S50) : la BnF les décrit bien, mais pas dans les zones d'un livre ordinaire. Relevé du 2026-12-22 sur les
// 887 notices de sujet « jeux de rôle (jeux) ».
const RPG_PARENT = /^\[Recueil\.\s*jeux de rôles?\]/i; // rattachement des notices récentes : « [Recueil. Jeux de rôles] / Les 12 singes »

/**
 * La notice décrit-elle un jeu de rôle ? Sujet « Jeux de rôle (jeux) » sans subdivision (avec : un livre sur le jeu de
 * rôle, « -- Histoire »), ou rattachement au recueil des jeux de rôle d'un éditeur.
 */
export const isRoleplaying = (record) => fieldsOf(record, '606').some((subs) => /^jeux de rôle \(jeux\)$/i.test(valueOf(subs, 'a') ?? '') && !valueOf(subs, 'x'))
  || fieldsOf(record, '461').some((subs) => RPG_PARENT.test(valueOf(subs, 't') ?? ''));

/**
 * Gamme d'un jeu de rôle : ensemble parent (zone 461), sans la ponctuation du catalogue ; la mention d'édition en est
 * détachée (« Shadowrun deuxième édition. » → gamme « Shadowrun », édition « deuxième édition »). La zone 225 seule n'est
 * pas lue comme gamme : c'est presque toujours une collection d'éditeur (« Guide Prima », « Mondes & héros »).
 */
export function rangeFromParent(title) {
  if (!title || RPG_PARENT.test(title)) return { gamme: null, edition: null };
  const name = (recueilName(title.replace(/\s+\/.*$/, '')) ?? title).replace(/\s*\.$/, '').replace(/^"([^"]+)"$/, '$1').trim();
  const { name: gamme, edition } = splitEdition(name);
  return { gamme: gamme || null, edition };
}

// Classes du cadre de classement (686) qui disent un livre de texte : poésie, théâtre, roman, essai, jeunesse.
const TEXT_CLASSES = ['801', '802', '803', '804', '809'];
const COMIC_FORMS = /^(bandes dessinées|mangas?|romans? graphiques?|sh[oôō]nen|sh[oôō]jo|seinen|josei)\b/i;
const MANGA_FORMS = /^(mangas?|sh[oôō]nen|sh[oôō]jo|seinen|josei)\b/i;

/**
 * Catégorie que dit la notice (S52), ou null : jeu de rôle ; manga, comics ou bande dessinée ; livre. Une bande dessinée se
 * reconnaît à la zone 105 (nature du contenu « t »), à la classe 805 ou à la forme 608 du Sudoc (« Mangas ») ; l'origine
 * japonaise, coréenne ou chinoise en fait un manga, l'origine anglaise un comics. Sans signe net, rien n'est affirmé : la
 * BnF code « z » (texte courant) certains mangas récents.
 */
export function categoryOfRecord(record) {
  if (isRoleplaying(record)) return 'jdr';
  const forms = fieldsOf(record, '608').map((subs) => valueOf(subs, 'a') ?? '');
  const classes = fieldsOf(record, '686').map((subs) => valueOf(subs, 'a')?.trim());
  const comic = rawCoded(record, '105')?.slice(4, 8).includes('t') || classes.includes('805') || forms.some((form) => COMIC_FORMS.test(form));
  if (comic) {
    const origin = first(record, '101', 'c') ?? first(record, '101', 'a');
    if (forms.some((form) => MANGA_FORMS.test(form)) || ['jpn', 'kor', 'chi'].includes(origin)) return 'manga';
    return origin === 'eng' ? 'comics' : 'bd';
  }
  return classes.some((code) => TEXT_CLASSES.includes(code)) ? 'livre' : null;
}

const tidy = (text) => text?.replace(/\s*\.$/, '').replace(/^"([^"]+)"$/, '$1').trim() || null;
export const sameText = (a, b) => normalize(a ?? '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() === normalize(b ?? '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Série, tome et titre propre d'un ouvrage (S54), dans l'ordre de sûreté :
 *   1. zone 461 numérotée (« Black squaw », 2) ;
 *   2. zone 200 : ensemble en $a, numéro en $h (« L'atelier des sorciers », 10), titre propre en $i s'il existe ;
 *   3. zone 461 sans numéro (« Les aventures de Tintin ») : la série, sans tome ; ignorée si elle répète le titre ou
 *      rassemble un recueil de la BnF.
 * La zone 225 n'est pas lue : c'est la collection de l'éditeur. Retour : { titre, sousTitre, serie, tome }.
 */
export function seriesOf(record, { rpg = false } = {}) {
  const [title = []] = fieldsOf(record, '200');
  const head = valueOf(title, 'a');
  const own = valueOf(title, 'i');
  const number = volumeNumber(valueOf(title, 'h'));
  const parents = fieldsOf(record, '461').map((subs) => ({ name: tidy(valueOf(subs, 't')), volume: valueOf(subs, 'v') })).filter(({ name }) => name);
  const numbered = parents.find(({ volume }) => volume);
  const plain = { titre: head, sousTitre: valueOf(title, 'e') };
  if (numbered) {
    const volume = { serie: numbered.name, tome: volumeNumber(numbered.volume) ?? numbered.volume.replace(/^tome\s*/i, '') };
    // « One piece », 86, « Opération régicide » : le titre propre. Une année ou une période (« 1973 ») n'en est pas un.
    if (own && sameText(head, numbered.name) && /\p{L}{3}/u.test(own)) return { ...plain, titre: own, ...volume };
    return { ...plain, sousTitre: plain.sousTitre ?? own, ...volume };
  }
  if (!rpg && (number || own)) return { ...plain, titre: own ?? head, serie: head, tome: number };
  if (rpg) return { ...plain, serie: null, tome: null }; // l'ensemble parent est la gamme (rangeFromParent)
  const parent = parents.find(({ name }) => !name.startsWith('[') && !sameText(name, head));
  return { ...plain, serie: parent?.name ?? null, tome: null };
}
