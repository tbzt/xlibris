// Vitrine publique de la wishlist (S64) : ce qu'un visiteur sans compte peut lire. Fonctions pures.
//
// La vitrine est une copie à part (vitrines/{identifiant}), jamais la bibliothèque. Elle est construite champ par champ : un
// champ absent de cette liste ne peut pas y entrer, même ajouté plus tard aux fiches. Ni prix payé, ni prêt, ni emplacement, ni
// étiquette, note, avis, photo personnelle, réservation de cadeau, courriel ou identifiant de compte.

import { titleWithTome } from './issues.js';
import { categoryOf } from './catalog.js';
import { anthologyItems } from './anthology.js';
import { cleanProfile } from './profile.js';
import { WISH_LABELS, compareWish } from './wish.js';

export const SHOWCASE_FORMAT = 1;
export const TITLE_MAX = 80;
export const VOLUMES_MAX = 1000;
const BYTES_MAX = 900_000; // un document Firestore tient en 1 Mio

/** Champs publics d'un volume. prixVise et lien : seulement si l'utilisateur l'a coché. */
export const PUBLIC_FIELDS = ['titre', 'sousTitre', 'tome', 'auteurs', 'editeur', 'annee', 'categorie', 'rang', 'envie', 'couverture', 'prixVise', 'lien'];
/** Florilège (S66) : ni envie, ni prix, ni lien, ni catégorie ; le mot écrit pour ce volume. */
export const ANTHOLOGY_FIELDS = ['titre', 'sousTitre', 'tome', 'auteurs', 'editeur', 'annee', 'couverture', 'mot'];

const SIGNED = /^(token|sid|session.*|access.*|password|pwd)$/i;
/**
 * Adresse d'image publiable (décidé par l'utilisateur le 2026-12-25 : toutes les couvertures, plus seulement celles de la BnF).
 * L'image reste sur son site, rien n'est copié. Refusées : une adresse non chiffrée, locale, ou qui porte un mot de passe ou un
 * jeton ; et les photos personnelles, qui ne sont pas des adresses. Une plaque titrée les remplace.
 */
export function publicCover(url) {
  try {
    const { protocol, hostname, username, password, searchParams } = new URL(url);
    const isPublicSite = /\.[a-z][a-z0-9-]*$/i.test(hostname) && !/\.(local|localhost|lan|home|internal|test)$/i.test(hostname);
    return protocol === 'https:' && isPublicSite && !username && !password && ![...searchParams.keys()].some((name) => SIGNED.test(name)) ? url : null;
  } catch {
    return null;
  }
}
/** Couverture du Catalogue général de la BnF : sa Licence Ouverte demande de citer la source. */
export const isBnfCover = (url) => url?.startsWith('https://openapi.bnf.fr/') ?? false;

const TRACKING = /^(utm_.*|ref|fbclid|gclid|mc_.*|aff.*|partner.*|session.*|token|sid)$/i;
/** Lien « vu chez » sans paramètres de suivi ni identifiants ; null s'il n'est pas une adresse web. */
export function publicLink(url) {
  try {
    const link = new URL(url);
    if (!['http:', 'https:'].includes(link.protocol)) return null;
    for (const name of [...link.searchParams.keys()]) if (TRACKING.test(name)) link.searchParams.delete(name);
    link.username = '';
    link.password = '';
    link.hash = '';
    return link.toString();
  } catch {
    return null;
  }
}

/** Titre et tome ; un numéro de magazine à accroche dit son magazine dans le titre (S170), que la vitrine n'a pas autrement. */
const named = (type, meta) => (type === 'magazine' ? { titre: titleWithTome(meta, type) } : { titre: meta.titre, tome: meta.tome });

/** Un volume de la wishlist → ses champs publics. */
export function publicVolume(item, { prix = false, liens = false } = {}) {
  const { meta, souhait = {} } = item;
  const category = categoryOf(item);
  const volume = {
    ...named(item.type, meta),
    sousTitre: meta.sousTitre,
    auteurs: meta.auteurs?.length ? [...meta.auteurs] : null,
    editeur: meta.editeur,
    annee: meta.annee,
    categorie: category.plural,
    rang: category.rank,
    envie: Object.hasOwn(WISH_LABELS, souhait.envie) ? Number(souhait.envie) : null,
    couverture: publicCover(meta.couvertureUrl),
    prixVise: prix ? souhait.prixVise : null,
    lien: liens ? publicLink(souhait.lien) : null,
  };
  return Object.fromEntries(PUBLIC_FIELDS.map((field) => [field, volume[field]]).filter(([, value]) => value != null && value !== ''));
}

/** Un volume d'un florilège → ses champs publics. Rien ne dit s'il est possédé, souhaité ou emprunté. */
export function anthologyVolume({ type, meta }, mot = '') {
  const volume = {
    ...named(type, meta), sousTitre: meta.sousTitre, auteurs: meta.auteurs?.length ? [...meta.auteurs] : null,
    editeur: meta.editeur, annee: meta.annee, couverture: publicCover(meta.couvertureUrl), mot,
  };
  return Object.fromEntries(ANTHOLOGY_FIELDS.map((field) => [field, volume[field]]).filter(([, value]) => value != null && value !== ''));
}

/** Volumes en wishlist, dans l'ordre de la vitrine : par catégorie, puis par envie. */
export const wishes = (items) => items.filter(({ possession }) => possession === 'wishlist')
  .sort((a, b) => categoryOf(a).rank - categoryOf(b).rank || compareWish(a, b) || a.meta.titre.localeCompare(b.meta.titre, 'fr', { numeric: true }));

/**
 * Document public. options : { titre, prix, liens, exclus: [id] }. Lève une erreur lisible si rien n'est à montrer ou si la
 * copie est trop lourde.
 */
export function buildShowcase(items, { titre, prix = false, liens = false, exclus = [], signature = null }, date) {
  const name = String(titre ?? '').replace(/\s+/g, ' ').trim();
  if (!name) throw new Error('Donnez un titre à la vitrine.');
  if (name.length > TITLE_MAX) throw new Error(`Titre trop long (${TITLE_MAX} caractères au plus).`);
  return finish(name, wishes(items).filter(({ id }) => !exclus.includes(id)).map((item) => publicVolume(item, { prix, liens })), date, { signature });
}

/**
 * Document public d'un florilège : son ordre, ses mots, sa présentation. La présentation est la première entrée de volumes,
 * seule sans titre : la forme du document admise par les règles Firestore (version 5) ne change pas.
 */
export function buildAnthologyShowcase(anthology, items, date, signature = null) {
  const volumes = anthologyItems(anthology, items).map((item) => anthologyVolume(item, anthology.mots?.[item.id]));
  return finish(anthology.titre, volumes, date, { presentation: anthology.presentation, signature });
}

/** L'ex-libris (S81), sur accord : ses choix, le nom et la devise ; rien d'autre du profil. */
function finish(name, volumes, date, { presentation = '', signature = null }) {
  if (!volumes.length) throw new Error('Aucun volume à montrer.');
  if (volumes.length > VOLUMES_MAX) throw new Error(`Une vitrine montre ${VOLUMES_MAX} volumes au plus.`);
  const showcase = { format: SHOWCASE_FORMAT, titre: name, publieLe: date, volumes: presentation || signature ? [{ ...(presentation ? { presentation } : {}), ...(signature ? { signature: cleanProfile(signature) } : {}) }, ...volumes] : volumes };
  if (new TextEncoder().encode(JSON.stringify(showcase)).length > BYTES_MAX) throw new Error('Vitrine trop lourde : retirez quelques volumes.');
  return showcase;
}

/** Empreinte du contenu montré, date exclue : dit si la wishlist a changé depuis la publication. */
export function fingerprint({ titre, volumes }) {
  const text = JSON.stringify([titre, volumes]);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193) >>> 0;
  return `${text.length}-${hash.toString(36)}`;
}

/** Identifiant de vitrine : 32 caractères tirés au hasard (128 bits), impossible à deviner. */
export const newShowcaseId = (random = crypto.getRandomValues(new Uint8Array(16))) => [...random].map((byte) => byte.toString(16).padStart(2, '0')).join('');
export const isShowcaseId = (id) => /^[0-9a-f]{32}$/.test(id ?? '');

/** Contenu reçu par le visiteur, relu avec la même liste : rien d'autre ne s'affiche. null si ce n'est pas une vitrine. */
export function readShowcase(data) {
  if (data?.format !== SHOWCASE_FORMAT || typeof data.titre !== 'string' || !Array.isArray(data.volumes)) return null;
  const text = (value) => (typeof value === 'string' && value.trim() ? value : null);
  const volumes = data.volumes.filter((volume) => text(volume?.titre)).map((volume) => ({
    titre: volume.titre, mot: text(volume.mot), sousTitre: text(volume.sousTitre), tome: text(volume.tome), editeur: text(volume.editeur), categorie: text(volume.categorie) ?? 'Volumes',
    auteurs: Array.isArray(volume.auteurs) ? volume.auteurs.filter(text) : [], annee: Number.isFinite(volume.annee) ? volume.annee : null,
    envie: Object.hasOwn(WISH_LABELS, volume.envie) ? volume.envie : null, couverture: publicCover(volume.couverture),
    prixVise: Number.isFinite(volume.prixVise) ? volume.prixVise : null, lien: volume.lien ? publicLink(volume.lien) : null,
  }));
  const head = data.volumes.find((entry) => entry && !text(entry.titre));
  const presentation = text(head?.presentation);
  const signature = head?.signature && typeof head.signature === 'object' ? cleanProfile(head.signature) : null;
  return { titre: data.titre, presentation, signature, publieLe: /^\d{4}-\d{2}-\d{2}$/.test(data.publieLe) ? data.publieLe : null, volumes };
}
