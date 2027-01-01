// Modèle d'un item (BRIEF.md § 3) : valeurs admises et validation.

import { isArrival } from './arrival.js';
import { isPeriod } from './issues.js';
import { progressErrors } from './progress.js';
import { CATEGORY_LABELS, SUPPORT_LABELS, migrateItem } from './catalog.js';
import { wishErrors } from './wish.js';
import { borrowErrors } from './borrow.js';
import { orderErrors } from './orders.js';
import { handsErrors } from './hands.js';
import { isContribution } from './roles.js';
import { textErrors } from './texts.js';

// S27 : le type est la catégorie (catalog.js) ; rayons, supports et libellés y sont définis.
export const TYPE_LABELS = CATEGORY_LABELS;
export { SUPPORT_LABELS };

export const POSSESSION_LABELS = { possede: 'Possédé', wishlist: 'En wishlist', emprunte: 'Emprunté', attendu: 'Attendu' }; // S29 : médiathèque ; S57 : commandé, pas encore arrivé
export const READING_LABELS = { pile: 'À lire', en_cours: 'En cours', lu: 'Lu', abandonne: 'Abandonné' };
export const RPG_STATE_LABELS = { a_mener: 'À mener', mene: 'Mené', joue: 'Joué', parcouru: 'Parcouru' };
export const TAG_MAX = 40; // longueur d'une étiquette
export const REVIEW_MAX = 2000; // longueur d'un avis

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isListOf = (value, labels) => Array.isArray(value) && value.every((v) => Object.hasOwn(labels, v));

function isWebUrl(value) {
  try {
    return ['https:', 'http:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

export const isDay = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** Contraintes de Firestore sur un identifiant de document. */
const isDocumentId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 700
  && !id.includes('/') && id !== '.' && id !== '..' && !/^__.*__$/.test(id);

/** Retourne la liste des erreurs ; vide si l'item est valide. */
export function validateItem(raw) {
  if (!isObject(raw)) return ['item illisible'];
  const item = migrateItem(raw); // S27 : un volume d'avant (cd, vinyle) est valide, converti à la lecture
  const errors = [];

  if (!isDocumentId(item.id)) errors.push('id absent ou invalide');
  if (!Object.hasOwn(TYPE_LABELS, item.type)) errors.push('type inconnu');
  if (!Object.hasOwn(POSSESSION_LABELS, item.possession)) errors.push('possession inconnue');
  if (!isListOf(item.supports, SUPPORT_LABELS)) errors.push('supports invalides');
  if (typeof item.meta?.titre !== 'string' || !item.meta.titre.trim()) errors.push('titre absent');
  if (item.meta?.auteurs != null
    && !(Array.isArray(item.meta.auteurs) && item.meta.auteurs.every((a) => typeof a === 'string'))) {
    errors.push('auteurices invalides');
  }

  // systeme, typeOuvrage (S34) : jeux de rôle — système de jeu, type d'ouvrage (Livre de base, Supplément…).
  for (const field of ['sousTitre', 'editeur', 'collection', 'serie', 'tome', 'gamme', 'langue', 'genre', 'forme', 'systeme', 'typeOuvrage', 'titreOriginal']) {
    if (item.meta?.[field] != null && typeof item.meta[field] !== 'string') errors.push(`${field} : texte attendu`);
  }
  if (item.meta?.parution != null && !isPeriod(item.meta.parution)) errors.push('parution : AAAA-MM attendu'); // S170 : « 2019-06 », « 2025-01/2025-02 »
  // S35, jeux : joueurs, durée d'une partie (minutes) et âge minimum.
  for (const field of ['annee', 'pages', 'hauteur', 'joueursMin', 'joueursMax', 'dureeMin', 'dureeMax', 'ageMin']) {
    if (item.meta?.[field] != null && !Number.isFinite(item.meta[field])) errors.push(`${field} : nombre attendu`);
  }
  if (item.meta?.mecanismes != null && !(Array.isArray(item.meta.mecanismes) && item.meta.mecanismes.every((s) => typeof s === 'string' && s.trim()))) {
    errors.push('mécanismes invalides');
  }
  if (item.meta?.contributions != null && !(Array.isArray(item.meta.contributions) && item.meta.contributions.every(isContribution))) errors.push('contributions invalides'); // S131
  if (item.conflits != null && !(isObject(item.conflits) && Object.values(item.conflits).every((versions) => Array.isArray(versions) && versions.every((version) => isObject(version) && isObject(version.valeurs))))) errors.push('versions en conflit invalides'); // S129
  if (item.meta?.styles != null && !(Array.isArray(item.meta.styles) && item.meta.styles.every((s) => typeof s === 'string' && s.trim()))) {
    errors.push('styles invalides');
  }

  for (const section of ['ids', 'univers', 'dos', 'lecture', 'jdr', 'estimation', 'manuel', 'pdf', 'dates']) {
    if (item[section] != null && !isObject(item[section])) errors.push(`${section} invalide`);
  }
  if (item.lecture?.statut != null && !Object.hasOwn(READING_LABELS, item.lecture.statut)) {
    errors.push('statut de lecture inconnu');
  }
  for (const field of ['debut', 'fin']) {
    if (item.lecture?.[field] != null && !isDay(item.lecture[field])) errors.push(`lecture.${field} : date AAAA-MM-JJ attendue`);
  }
  if (item.lecture?.debut && item.lecture?.fin && item.lecture.fin < item.lecture.debut) errors.push('lecture terminée avant d\'avoir commencé');
  // S60 : lectures et emprunts passés, jours d'écoute.
  const passees = item.lecture?.passees;
  if (passees != null && !(Array.isArray(passees) && passees.every((past) => isObject(past) && ['lu', 'abandonne'].includes(past.statut)
    && [past.debut, past.fin].every((day) => day == null || isDay(day))))) errors.push('lectures passées invalides');
  if (item.emprunts != null && !(Array.isArray(item.emprunts) && item.emprunts.every((past) => isObject(past) && typeof past.lieu === 'string'
    && [past.depuis, past.rendu].every((day) => day == null || isDay(day))))) errors.push('emprunts passés invalides');
  if (item.jdr?.etats != null && !isListOf(item.jdr.etats, RPG_STATE_LABELS)) errors.push('états JdR invalides');
  if (item.jdr?.parties != null && !(Array.isArray(item.jdr.parties) && item.jdr.parties.every((play) => isObject(play) && isDay(play.date) && ['mene', 'joue'].includes(play.role)
    && [play.avec, play.souvenir].every((text) => text == null || typeof text === 'string')))) errors.push('parties invalides'); // S73
  if (item.dos?.couleur != null && !/^#[0-9a-f]{6}$/i.test(item.dos.couleur)) errors.push('couleur de dos invalide');
  if (item.sources != null && !Array.isArray(item.sources)) errors.push('sources invalides');
  // S54 : dates des recherches sans résultat, par rubrique de l'Entretien.
  if (item.recherches != null && !(isObject(item.recherches) && Object.values(item.recherches).every(isDay))) errors.push('recherches invalides');
  // S113 : réponse des sources à valider.
  if (item.trouve != null && !(isObject(item.trouve) && isDay(item.trouve.date) && isObject(item.trouve.champs) && Array.isArray(item.trouve.sources))) errors.push('réponse des sources invalide');
  // S63 : soupçon « autre ouvrage » et anomalies dites normales.
  if (item.soupcon != null && !(isObject(item.soupcon) && typeof item.soupcon.titre === 'string')) errors.push('soupçon invalide');
  if (item.verifie != null && !(isObject(item.verifie) && Object.values(item.verifie).every(isDay))) errors.push('vérifications invalides');
  // S53 : valeurs concurrentes des sources, par champ.
  if (item.preuves != null && !(isObject(item.preuves) && Object.values(item.preuves).every((values) => Array.isArray(values)
    && values.every((entry) => isObject(entry) && typeof entry.source === 'string' && entry.valeur != null)))) errors.push('preuves invalides');
  if (item.oeuvre != null && !(typeof item.oeuvre === 'string' && item.oeuvre && item.oeuvre.length <= 700)) errors.push('œuvre invalide'); // S169
  if (item.univers != null && !(typeof item.univers.valeur === 'string' && item.univers.valeur.trim())) errors.push('univers invalide');
  errors.push(...textErrors(item.textes)); // S172
  errors.push(...wishErrors(item.souhait)); // S25 : envie, prix visé, lien
  errors.push(...borrowErrors(item.emprunt)); // S29 : médiathèque
  errors.push(...orderErrors(item.commande)); // S57 : précommande, financement participatif
  if (item.possession === 'emprunte' && !item.emprunt) errors.push('emprunt : lieu attendu');
  if (item.ecoute != null && !(isObject(item.ecoute)
    && (item.ecoute.prefere == null || typeof item.ecoute.prefere === 'boolean')
    && (item.ecoute.passees == null || (Array.isArray(item.ecoute.passees) && item.ecoute.passees.every(isDay)))
    && (item.ecoute.derniere == null || isDay(item.ecoute.derniere)))) errors.push('écoute invalide'); // S26, disques
  const estimation = item.estimation;
  if (estimation != null && !(Array.isArray(estimation.comparables) && estimation.comparables.length
    && estimation.comparables.every((entry) => isObject(entry) && isWebUrl(entry.url) && Number.isFinite(entry.prix) && isDay(entry.date)))) {
    errors.push('estimation sans annonce sourcée (adresse, prix, date)');
  }
  const price = item.meta?.prixInitial;
  if (price != null && !(Number.isFinite(price.montant) && price.montant >= 0 && typeof price.devise === 'string')) errors.push('prix d\'origine invalide');
  if (item.prets != null && !(Array.isArray(item.prets) && item.prets.every((pret) => (
    isObject(pret) && typeof pret.a === 'string' && pret.a.trim() && isDay(pret.depuis) && (pret.rendu == null || isDay(pret.rendu))
    && (pret.uid == null || (typeof pret.uid === 'string' && pret.uid.length > 0)))))) {
    errors.push('prêts invalides');
  }
  if (item.etiquettes != null && !(Array.isArray(item.etiquettes)
    && item.etiquettes.every((tag) => typeof tag === 'string' && tag.trim() && tag.length <= TAG_MAX))) errors.push('étiquettes invalides');
  if (item.manuel?.emplacement != null && typeof item.manuel.emplacement !== 'string') errors.push('emplacement : texte attendu');
  if (item.manuel?.arrivee != null && !isArrival(item.manuel.arrivee)) errors.push('date d\'arrivée illisible'); // S141
  if (item.avis != null && !(isObject(item.avis)
    && (item.avis.note == null || (Number.isInteger(item.avis.note) && item.avis.note >= 1 && item.avis.note <= 5))
    && (item.avis.texte == null || (typeof item.avis.texte === 'string' && item.avis.texte.length <= REVIEW_MAX)))) errors.push('avis invalide');
  errors.push(...progressErrors(item.suivi)); // S75
  errors.push(...handsErrors(item)); // S91 : vignette apposée, mains, mots de retour
  if (item.coteHistorique != null && !(Array.isArray(item.coteHistorique) && item.coteHistorique.every((point) => (
    isObject(point) && isDay(point.date) && Number.isFinite(point.prix) && typeof point.devise === 'string')))) errors.push('historique des cotes invalide');
  if (item.manuel?.photoCouverture != null && typeof item.manuel.photoCouverture !== 'string') errors.push('photo de couverture invalide');

  const urls = {
    'meta.couvertureUrl': item.meta?.couvertureUrl,
    'manuel.photoUrl': item.manuel?.photoUrl,
    'manuel.justificatifUrl': item.manuel?.justificatifUrl,
    'pdf.lien': item.pdf?.lien,
  };
  for (const [path, url] of Object.entries(urls)) {
    if (url != null && url !== '' && !isWebUrl(url)) errors.push(`${path} : lien http(s) attendu`);
  }
  return errors;
}
