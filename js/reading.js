// Lecture, états JdR, wishlist et bilan annuel. Fonctions pures.

import { weightOf } from './issues.js';
import { localDay } from './day.js';
import { activityOfType, isMusicType } from './catalog.js';
import { closeBorrow } from './borrow.js';
import { forgetPlace } from './progress.js';
import { RPG_STATE_LABELS } from './schema.js';
import { awaitedSummary, isAwaited, orderSpending } from './orders.js';

export const isMusic = ({ type }) => isMusicType(type);

// --- Écoute (S26) : gestes personnels d'un disque, à la place du statut de lecture ---

export const RECENT_DAYS = 30;

/** Préféré : coché ou décoché. */
export function toggleFavorite(item) {
  if (!isMusic(item)) return item;
  const ecoute = { ...item.ecoute, prefere: !item.ecoute?.prefere };
  if (!ecoute.prefere) delete ecoute.prefere;
  const { ecoute: ignored, ...rest } = item;
  return Object.keys(ecoute).length ? { ...rest, ecoute } : rest;
}

/** Écouté ce jour ; l'écoute d'avant rejoint les écoutes passées (S60) au lieu d'être oubliée. */
export function markListened(item, date) {
  if (!isMusic(item)) return item;
  const { derniere, passees = [] } = item.ecoute ?? {};
  const older = [...new Set([...passees, derniere].filter((day) => day && day !== date))].sort();
  return { ...item, ecoute: { ...item.ecoute, derniere: date, ...(older.length ? { passees: older } : {}) } };
}

/** Jours d'écoute notés, du plus récent au plus ancien. */
export const listeningDays = ({ ecoute }) => [...new Set([...(ecoute?.passees ?? []), ecoute?.derniere].filter(Boolean))].sort().reverse();

/** Retire un jour d'écoute ; la dernière écoute redevient la plus récente de celles qui restent. */
export function removeListening(item, day) {
  const [derniere, ...older] = listeningDays(item).filter((other) => other !== day);
  const { derniere: last, passees, ...rest } = item.ecoute ?? {};
  const ecoute = { ...rest, ...(derniere ? { derniere } : {}), ...(older.length ? { passees: older.reverse() } : {}) };
  const { ecoute: ignored, ...without } = item;
  return Object.keys(ecoute).length ? { ...without, ecoute } : without;
}

/** Écouté dans les 30 derniers jours (dates AAAA-MM-JJ). */
export function listenedRecently(item, today) {
  const last = item.ecoute?.derniere;
  if (!last) return false;
  const days = (Date.parse(today) - Date.parse(last)) / 86400000;
  return days >= 0 && days <= RECENT_DAYS;
}

const FINISHED = ['lu', 'abandonne'];

/**
 * Lecture suivie dans l'application (S56) : à lire, en cours, déjà datée, ou emprunt encore à la maison. Un volume possédé
 * que l'on marque « Lu » sans étape avant est presque toujours un livre lu autrefois, que l'on catalogue : il n'a pas de date.
 */
const isFollowed = ({ lecture, possession, emprunt }) => ['pile', 'en_cours'].includes(lecture?.statut) || Boolean(lecture?.fin)
  || (possession === 'emprunte' && !emprunt?.rendu);

// --- Lectures passées (S60) : relire un livre n'efface plus la lecture d'avant ---
//
// lecture.passees : [{ statut: 'lu' | 'abandonne', debut, fin }], de la plus ancienne à la plus récente ; sans date (null) pour
// un livre lu avant d'être catalogué. Personnel, comme le reste de la lecture.

const withPast = (lecture, passees) => (passees?.length ? { ...lecture, passees } : lecture);

/** Lectures passées, celle en place comprise si elle est terminée (S90 : exportée pour la fiche de dates). */
export function archived({ lecture }) {
  const { statut, debut = null, fin = null } = lecture ?? {};
  const passees = lecture?.passees ?? [];
  return FINISHED.includes(statut) ? [...passees, { statut, debut, fin }] : passees;
}

/** Relu (revu, rejoué) ce jour : la lecture en place rejoint les lectures passées, une nouvelle est terminée aujourd'hui. */
export function repeatReading(item, date) {
  if (!FINISHED.includes(item.lecture?.statut)) return item;
  return { ...item, lecture: withPast({ statut: 'lu', debut: null, fin: date }, archived(item)) };
}

/** Retire une lecture passée, par son rang. */
export function removePastReading(item, index) {
  const { passees = [], ...lecture } = item.lecture ?? {};
  return { ...item, lecture: withPast(lecture, passees.filter((_, rank) => rank !== index)) };
}

/** Nombre de fois où le volume a été lu en entier. */
export const timesRead = (item) => archived(item).filter(({ statut }) => statut === 'lu').length;

/**
 * Une entrée par lecture terminée (S60), pour compter les relectures : la lecture en place, puis les passées qui ont une date.
 * relecture : le volume avait déjà été lu en entier.
 */
export function expandReadings(readings) {
  return readings.flatMap((reading) => {
    const { passees = [], ...lecture } = reading.lecture ?? {};
    if (!passees.length) return [reading];
    const events = passees.map((past, index) => ({ ...reading, lecture: past, relecture: passees.slice(0, index).some(({ statut }) => statut === 'lu') }));
    return [{ ...reading, lecture, relecture: passees.some(({ statut }) => statut === 'lu') }, ...events.filter(({ lecture: { fin } }) => fin)];
  });
}

/** Lecture terminée (ou abandonnée) datée de ce jour, ou sans date (date null) ; le statut ne change pas. */
export function dateReading(item, date) {
  if (!FINISHED.includes(item.lecture?.statut)) return item;
  const { statut, debut, passees } = item.lecture;
  return { ...item, lecture: withPast({ statut, debut: date && debut && debut <= date ? debut : null, fin: date }, passees) };
}

/**
 * Lectures de l'année sans doute datées à tort (S56) : volumes marqués « Lu » au moment du catalogage, avant que la règle
 * ci-dessus n'existe. Jamais passées par « En cours » (ou le même jour), et terminées le jour de l'ajout, le lendemain, ou
 * à trois et plus dans la même journée. Une simple proposition : l'utilisateur tranche. Les plus récentes d'abord.
 */
export function doubtfulReadings(items, year) {
  const candidates = items.filter(({ type, possession, lecture }) => activityOfType(type) === 'lecture' && possession !== 'emprunte'
    && FINISHED.includes(lecture?.statut) && lecture.fin?.startsWith(`${year}-`) && (!lecture.debut || lecture.debut === lecture.fin));
  const perDay = countBy(candidates, ({ lecture }) => lecture.fin);
  return candidates.filter(({ lecture, dates }) => {
    const days = dates?.ajout ? (Date.parse(lecture.fin) - Date.parse(localDay(dates.ajout))) / 86400000 : NaN;
    return perDay[lecture.fin] >= 3 || days === 0 || days === 1;
  }).sort((a, b) => b.lecture.fin.localeCompare(a.lecture.fin));
}

/**
 * Change le statut de lecture et tient les dates à jour :
 * - en cours : début = aujourd'hui, sauf lecture déjà commencée (relecture d'un livre lu ou abandonné : nouveau début) ;
 * - lu, abandonné : fin = aujourd'hui si la lecture était suivie ici (le début reste tel quel), sinon sans date ;
 * - à lire, non renseigné : dates effacées.
 * Une lecture terminée un autre jour n'est pas perdue (S60) : recommencée, remise à lire ou retirée, elle rejoint les lectures
 * passées. Terminée le jour même, c'est un geste corrigé : elle est remplacée.
 * dated : true ou false pour décider à la place de isFollowed().
 */
export function setReadingStatus(item, statut, date, { dated = isFollowed(item) } = {}) {
  if (isMusic(item)) return item; // statuts masqués pour la musique (BRIEF.md § 3)
  const previous = item.lecture ?? {};
  let lecture;
  if (statut === 'en_cours') {
    const restart = !previous.debut || previous.statut === 'lu' || previous.statut === 'abandonne';
    lecture = { statut, debut: restart ? date : previous.debut, fin: null };
  } else if (statut === 'lu' || statut === 'abandonne') {
    lecture = dated ? { statut, debut: previous.debut ?? null, fin: date } : { statut, debut: null, fin: null };
  } else {
    lecture = { statut: statut || null, debut: null, fin: null };
  }
  const closed = FINISHED.includes(previous.statut) && !FINISHED.includes(statut) && previous.fin !== date && (statut || previous.fin);
  // S75 : la place notée n'a plus de sens une fois le livre lu ; elle reste si on le met de côté.
  const kept = statut === 'lu' || !statut ? forgetPlace(item) : item;
  return { ...kept, lecture: withPast(lecture, closed ? archived(item) : previous.passees) };
}

/** Coche ou décoche un état JdR (cumulables entre eux et avec le statut de lecture). */
export function toggleRpgState(item, state) {
  if (!Object.hasOwn(RPG_STATE_LABELS, state)) throw new Error(`État JdR inconnu : ${state}`);
  const current = item.jdr?.etats ?? [];
  const etats = current.includes(state) ? current.filter((value) => value !== state) : [...current, state];
  // Ordre stable, celui des libellés.
  const ordered = Object.keys(RPG_STATE_LABELS).filter((value) => etats.includes(value));
  return { ...item, jdr: { ...item.jdr, etats: ordered } };
}

/**
 * Wishlist → bibliothèque : date d'achat, prix payé facultatif (nombre ou null). Une date d'achat déjà saisie n'est jamais
 * remplacée ; dated: false (plusieurs volumes d'un coup, S86) : l'achat reste sans date, il n'a pas forcément lieu ce jour.
 */
export function markBought(item, date, prixPaye = null, { dated = true } = {}) {
  if (prixPaye != null && !(Number.isFinite(prixPaye) && prixPaye >= 0)) throw new Error('Prix payé illisible.');
  const manuel = { ...item.manuel };
  if (dated && !manuel.dateAchat) manuel.dateAchat = date;
  if (prixPaye != null) manuel.prixPaye = prixPaye;
  const { souhait, emprunt, commande, ...rest } = item; // envie, prix visé (S25) et emprunt (S29) n'ont plus d'objet une fois le volume acheté
  return { ...rest, ...closeBorrow(item, date), possession: 'possede', ...(Object.keys(manuel).length || item.manuel ? { manuel } : {}) };
}

const yearOf = (day) => (typeof day === 'string' && /^\d{4}/.test(day) ? Number(day.slice(0, 4)) : null);

/**
 * Années pour lesquelles il y a quelque chose à dire, de la plus récente à la plus ancienne.
 * readings : lectures personnelles (toutes bibliothèques), par défaut celles des items.
 */
export function statYears(items, currentYear, readings = items) {
  const years = new Set([currentYear]);
  for (const { lecture, manuel, dates } of [...items, ...readings]) {
    for (const day of [lecture?.debut, lecture?.fin, manuel?.dateAchat, dates?.ajout]) {
      const year = yearOf(day);
      if (year) years.add(year);
    }
  }
  return [...years].sort((a, b) => b - a);
}

const countBy = (list, key) => list.reduce((counts, item) => {
  counts[key(item)] = (counts[key(item)] ?? 0) + 1;
  return counts;
}, {});

/**
 * Bilan d'une année. items : volumes de la bibliothèque affichée (ajouts, achats, pile, wishlist).
 * readings : volumes portant les lectures personnelles, toutes bibliothèques (lus, commencés, abandonnés, en cours).
 */
export function yearStats(items, year, readings = items) {
  const inYear = (day) => yearOf(day) === year;
  // S27 : le Bilan compte les lectures (livres, JdR, livres-jeux), pas les films vus ni les jeux joués.
  const isReading = ({ type }) => activityOfType(type) === 'lecture';
  const books = items.filter(isReading);
  const readBooks = readings.filter(isReading);
  const read = readBooks.filter(({ lecture }) => lecture?.statut === 'lu' && inYear(lecture.fin));
  const bought = items.filter(({ manuel }) => inYear(manuel?.dateAchat));
  const ordered = orderSpending(items).filter(({ date }) => inYear(date)); // S57 : montants que les prix payés ne disent pas
  const months = Array(12).fill(0);
  const weights = Array(12).fill(0); // S170 : le mois le plus rempli se juge au poids (js/issues.js)
  for (const item of read) { const month = Number(item.lecture.fin.slice(5, 7)) - 1; months[month] += 1; weights[month] += weightOf(item); }
  return {
    year,
    lus: read.length,
    lusParType: countBy(read, ({ type }) => type),
    lusEmpruntes: read.filter(({ possession }) => possession === 'emprunte').length, // S29 : médiathèque
    lusParMois: months,
    poidsParMois: weights,
    relectures: read.filter(({ relecture }) => relecture).length, // S60
    lusSansDate: readBooks.filter(({ lecture }) => lecture?.statut === 'lu' && !lecture.fin).length, // S56 : lus avant
    pages: read.reduce((sum, { meta }) => sum + (meta.pages ?? 0), 0),
    sansPages: read.filter(({ meta }) => !meta.pages).length,
    commences: readBooks.filter(({ lecture }) => inYear(lecture?.debut)).length,
    abandonnes: readBooks.filter(({ lecture }) => lecture?.statut === 'abandonne' && inYear(lecture.fin)).length,
    ajoutes: items.filter(({ dates }) => inYear(dates?.ajout)).length,
    // S43 (revue design n° 5, D32) : parmi les ajouts, ceux qui ne sont pas possédés (wishlist, emprunts).
    ajoutesWishlist: items.filter(({ dates, possession }) => inYear(dates?.ajout) && possession === 'wishlist').length,
    ajoutesEmprunts: items.filter(({ dates, possession }) => inYear(dates?.ajout) && possession === 'emprunte').length,
    achats: bought.length,
    depense: bought.reduce((sum, { manuel }) => sum + (manuel.prixPaye ?? 0), 0) + ordered.reduce((sum, { montant }) => sum + montant, 0),
    achatsSansPrix: bought.filter(({ manuel, commande }) => manuel.prixPaye == null && commande?.montant == null).length,
    commandes: items.filter((item) => isAwaited(item) && inYear(item.commande?.commandeLe)).length,
    ajoutesAttendus: items.filter((item) => isAwaited(item) && inYear(item.dates?.ajout)).length,
    attendus: awaitedSummary(items),
    pile: books.filter(({ lecture, possession }) => lecture?.statut === 'pile' && possession === 'possede').length,
    enCours: readBooks.filter(({ lecture }) => lecture?.statut === 'en_cours').length,
    wishlist: items.filter(({ possession }) => possession === 'wishlist').length,
    titresLus: read.sort((a, b) => b.lecture.fin.localeCompare(a.lecture.fin)),
  };
}
