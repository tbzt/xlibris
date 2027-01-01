// La vie de la bibliothèque (S141, docs/brief-recit.md) : des faits datés, et des fils qui s'ouvrent, durent et se referment. Fonctions
// pures. Rien n'est dit qui ne se déduise d'une date des fiches ; une date approchée se dit « vers », une borne « depuis au moins ».
//
// Un fait : { cle, rang, sur, repere, date, genre, titre, note, salle, volumes, ouvert, fil: { sorte, de, jours, borne } | null, grand, moment,
// mots, phrases, raconte }. cle, rang et repere servent d'attache aux phrases : prêts, parties et lectures n'ont pas d'identifiant à eux.

import { titleWithTome } from './issues.js';
import { arrivalOf, arrivalText, isFullDay, middleOf, presentSince } from './arrival.js';
import { activityOfType } from './catalog.js';
import { localDay } from './day.js';
import { TASTE_NAMES } from './exlibris-ideas.js';
import { cleanGuardian, shownPearls, shownTraits } from './guardian.js';
import { handText } from './hands.js';
import { overlayItem } from './libraries.js';
import { archived, doubtfulReadings, isMusic, listeningDays } from './reading.js';
import { seriesAlbum, seriesDocId } from './series.js';
import { SALLES, salleOf } from './style.js';
import { cleanTrophies, stepText, trophyOf } from './trophies.js';
import { capitalize, countOf } from './words.js';

/** Hypothèses, à régler sur la vraie collection (« Relever mon récit », Essai des sources) : jours, sauf mention. */
export const THRESHOLDS = {
  sommeil: 365, lecture: 90, pret: 90, souhait: 180, commande: 90,
  tomes: 3, parties: 3, // série, campagne
  arrivees: 10, departs: 5, // en un seul jour : un seul fait
  parAn: 12, // faits racontés par année, hors phrases de l'utilisateur
  recit: 8, // faits racontés à partir desquels l'écran s'ouvre sur le Récit
};

const DAY_MS = 86400000;
const time = (day) => Date.parse(`${day}T12:00:00Z`);
export const daysFrom = (a, b) => Math.round((time(b) - time(a)) / DAY_MS);

const UNITS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf', 'vingt'];
const inWords = (number) => UNITS[number] ?? number.toLocaleString('fr');

/** « sept ans », « un an et demi », « neuf mois », « trois semaines », « deux jours ». */
export function spanWords(days) {
  if (days >= 730) return `${inWords(Math.floor(days / 365.25 + 0.003))} ans`;
  if (days >= 548) return 'un an et demi';
  if (days >= 365 && days < 396) return 'un an';
  if (days >= 60) return `${inWords(Math.floor(days / 30.4))} mois`;
  if (days >= 14) return `${inWords(Math.floor(days / 7))} semaines`;
  return days > 1 ? `${inWords(days)} jours` : 'un jour';
}

const formatted = (day, options) => new Date(`${day}T12:00:00`).toLocaleDateString('fr', options);
const monthText = (day) => formatted(day, { month: 'long', year: 'numeric' });
const dayText = (day) => formatted(day, { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ');
/** « De janvier à septembre », « De novembre 2031 à mars 2032 ». */
const monthsBetween = (from, to) => `De ${formatted(from, { month: 'long', ...(from.slice(0, 4) === to.slice(0, 4) ? {} : { year: 'numeric' }) })} à ${from.slice(0, 4) === to.slice(0, 4) ? formatted(to, { month: 'long' }) : monthText(to)}`
  .replace(/^De (?=[aeiouyâéèêô])/i, 'D\'');

export const nameOf = ({ type, meta }) => titleWithTome({ ...meta, titre: meta?.titre ?? 'Sans titre' }, type);
const DONE = { lecture: ['lu', 'relu', 'Première lecture notée'], film: ['vu', 'revu', null], jeu: ['joué', 'rejoué', null] };

/** Un volume parti, tel qu'il était : sa fiche courte et la lecture de cette personne (js/departures.js). */
export function departedVolume(departure, reader = '') {
  const record = (departure.lectures ?? []).find(({ lecteur = '' }) => lecteur === reader);
  return { ...overlayItem({ ...departure.fiche, id: departure.volume, possession: 'possede' }, record), depart: departure };
}

/** Arrivées, départs et volumes sans date, salle par salle : l'évolution de la bibliothèque. */
function flows(volumes) {
  const sol = new Map(); // salle → volumes arrivés sans date
  const moves = []; // { at, salle, by }
  const known = new Map(); // salle → arrivées connues
  for (const item of volumes) {
    if (item.possession !== 'possede') continue;
    const salle = salleOf(item.type);
    const arrival = arrivalOf(item);
    if (arrival) {
      const day = middleOf(arrival.date);
      moves.push({ at: time(day), day, salle, by: 1 });
      known.set(salle, [...(known.get(salle) ?? []), { item, day, exact: isFullDay(arrival.date) }]);
    } else sol.set(salle, [...(sol.get(salle) ?? []), item]);
    if (item.depart) moves.push({ at: Math.max(time(item.depart.le), arrival ? time(middleOf(arrival.date)) : 0), day: item.depart.le, salle, by: -1 });
  }
  moves.sort((a, b) => a.at - b.at);
  return { sol, moves, known };
}

/** Nombre de volumes par salle, à un instant (ms). */
export function countsAt({ sol, mouvements }, at) {
  const counts = Object.fromEntries(Object.keys(SALLES).map((salle) => [salle, sol[salle] ?? 0]));
  for (const move of mouvements) {
    if (move.at > at) break;
    counts[move.salle] += move.by;
  }
  return counts;
}

function readingFacts(item, doubtful) {
  const [done, again, first] = DONE[activityOfType(item.type)] ?? DONE.lecture;
  const readings = archived(item);
  const current = item.lecture?.statut === 'en_cours' ? item.lecture : null;
  const sur = readings.length + (current ? 1 : 0);
  const facts = [];
  // Le sommeil : seulement si aucune lecture terminée n'est sans date, ni antérieure à l'arrivée.
  const finished = readings.map((reading, rang) => ({ ...reading, rang })).filter(({ statut }) => statut === 'lu');
  const earliest = finished.filter(({ fin }) => fin).sort((a, b) => a.fin.localeCompare(b.fin))[0];
  const arrival = arrivalOf(item);
  const bound = arrival ? middleOf(arrival.date) : presentSince(item);
  const sleeps = earliest && bound && finished.every(({ fin }) => fin) && bound <= (earliest.debut ?? earliest.fin)
    && !['mene', 'joue', 'lu'].some((state) => item.jdr?.etats?.includes(state) && !item.jdr.parties?.length);
  readings.forEach(({ statut, debut, fin }, rang) => {
    if (!fin || doubtful.has(`${item.id}~${fin}`)) return;
    const read = statut === 'lu';
    const relu = read && finished.some((other) => other.rang !== rang && (!other.fin || other.fin < fin));
    const threads = [];
    if (sleeps && rang === earliest.rang) {
      const until = debut ?? fin;
      threads.push({ sorte: 'sommeil', de: bound, jours: daysFrom(bound, until), borne: !arrival, environ: Boolean(arrival) && !isFullDay(arrival.date) });
    }
    if (read && debut && debut < fin) threads.push({ sorte: 'lecture', de: debut, jours: daysFrom(debut, fin) });
    const fil = longest(threads);
    const base = { cle: `lecture~${item.id}`, rang, sur, repere: fin, date: fin, genre: read ? 'lecture' : 'abandon', item, fil };
    if (fil?.sorte === 'sommeil') {
      facts.push({ ...base, titre: `${nameOf(item)}, enfin ${done}`, note: fil.borne ? `Il était là depuis au moins ${monthText(fil.de)}.` : `Il attendait sur l'étagère depuis ${fil.environ ? 'environ ' : ''}${spanWords(fil.jours)}.` });
    } else if (fil) facts.push({ ...base, titre: `${nameOf(item)}, ${relu ? again : done} en ${spanWords(fil.jours)}`, note: `${monthsBetween(debut, fin)}.` });
    else facts.push({ ...base, premier: read && !relu ? first : null, titre: `${nameOf(item)}, ${read ? (relu ? again : done) : 'abandonné'}`, note: `Le ${dayText(fin)}.` });
  });
  if (current && !item.depart) {
    facts.push({ cle: `lecture~${item.id}`, rang: readings.length, sur, repere: current.debut ?? null, date: current.debut ?? null, genre: 'lecture', item, ouvert: true, titre: `${nameOf(item)}, en cours`, note: current.debut ? `Depuis le ${dayText(current.debut)}.` : '' });
  }
  return facts;
}
const longest = (threads) => threads.filter(({ sorte, jours }) => jours >= THRESHOLDS[sorte]).sort((a, b) => b.jours - a.jours)[0] ?? null;

function playFacts(item) {
  const plays = item.jdr?.parties ?? [];
  const facts = plays.map(({ date, role, souvenir }, rang) => ({
    cle: `partie~${item.id}`, rang, sur: plays.length, repere: date, date, genre: 'partie', item, premier: 'Première partie notée', titre: `${nameOf(item)}, une partie ${role === 'mene' ? 'menée' : 'jouée'}`, note: `Le ${dayText(date)}.`, mots: souvenir ? [souvenir] : [],
  }));
  if (plays.length < THRESHOLDS.parties) return facts;
  const [de, date] = [plays[0].date, plays.at(-1).date];
  const roles = new Set(plays.map(({ role }) => role));
  const how = roles.size > 1 ? 'Menées et jouées' : roles.has('mene') ? 'Menées' : 'Jouées';
  const said = plays.findLast(({ souvenir }) => souvenir)?.souvenir;
  // Jamais dite « finie » : la dernière partie notée n'est que la plus récente.
  return [...facts, {
    cle: `campagne~${item.id}`, rang: 0, sur: 1, repere: null, date, genre: 'campagne', item, titre: `${nameOf(item)}, ${inWords(plays.length)} parties`,
    note: de === date ? `${how} le même jour.` : `${how} en ${spanWords(daysFrom(de, date))}.`, mots: said ? [said] : [],
    fil: { sorte: 'campagne', de, jours: Math.max(1, daysFrom(de, date)), perles: plays.map((play) => play.date) },
  }];
}

function arrivalFact(item) {
  const arrival = arrivalOf(item);
  if (!arrival || item.possession !== 'possede') return [];
  const date = middleOf(arrival.date);
  const { commandeLe } = item.commande ?? {};
  const added = localDay(item.dates?.ajout ?? '');
  const threads = [];
  if (arrival.source === 'commande' && isFullDay(commandeLe) && commandeLe <= date) threads.push({ sorte: 'commande', de: commandeLe, jours: daysFrom(commandeLe, date) });
  // Un souhait acheté ne se reconnaît qu'à sa saisie, antérieure à l'achat ; un emprunt acheté ensuite lui ressemble, et le dit.
  else if (arrival.source === 'achat' && isFullDay(added) && added < date && !item.emprunts?.length) threads.push({ sorte: 'souhait', de: added, jours: daysFrom(added, date) });
  const fil = longest(threads);
  const hand = (item.mains ?? []).toSorted((a, b) => (a.date ?? '').localeCompare(b.date ?? '')).at(-1);
  const how = hand ? `${handText(hand)}, ` : { commande: 'Reçu ', achat: 'Acheté ', main: '', dite: '' }[arrival.source];
  return [{
    cle: `arrivee~${item.id}`, rang: 0, sur: 1, repere: null, date, genre: 'arrivee', item, fil, dite: arrival.source === 'dite' ? arrival.date : null, exact: isFullDay(arrival.date), titre: `${nameOf(item)} arrive`,
    note: fil ? (fil.sorte === 'commande' ? `Commandé ${spanWords(fil.jours)} plus tôt.` : `Souhaité pendant ${spanWords(fil.jours)}.`) : capitalize(`${how}${isFullDay(arrival.date) ? `le ${dayText(arrival.date)}` : arrivalText(arrival.date)}.`),
  }];
}

function loanFacts(item) {
  const loans = item.prets ?? [];
  const facts = loans.map(({ a, depuis, rendu, mot }, rang) => {
    const base = { cle: `pret~${item.id}`, rang, sur: loans.length, repere: depuis, genre: 'pret', item, mots: mot ? [mot] : [] };
    if (!rendu) return { ...base, date: depuis, ouvert: !item.depart, titre: `${nameOf(item)} part chez ${a}`, note: item.depart ? `Le ${dayText(depuis)}.` : 'Il y est toujours.' };
    const jours = daysFrom(depuis, rendu);
    return { ...base, date: rendu, fil: longest([{ sorte: 'pret', de: depuis, jours }]), titre: `${nameOf(item)} revient de chez ${a}`, note: `Prêté ${jours > 0 ? spanWords(jours) : 'la journée'}.` };
  });
  const borrowed = [...(item.emprunts ?? []), ...(item.emprunt ? [item.emprunt] : [])];
  borrowed.forEach(({ lieu, depuis, rendu }, rang) => {
    const base = { cle: `emprunt~${item.id}`, rang, sur: borrowed.length, repere: depuis ?? null, genre: 'emprunt', item };
    if (rendu) facts.push({ ...base, date: rendu, titre: `${nameOf(item)}, rendu`, note: `Emprunté à « ${lieu} ».` });
    else if (item.possession === 'emprunte') facts.push({ ...base, date: depuis ?? null, ouvert: true, titre: `${nameOf(item)}, emprunté`, note: `À « ${lieu} »${depuis ? `, le ${dayText(depuis)}` : ''}.` });
  });
  if (item.possession === 'attendu') {
    const day = isFullDay(item.commande?.commandeLe) ? item.commande.commandeLe : null;
    facts.push({ cle: `arrivee~${item.id}`, rang: 0, sur: 1, repere: null, date: day, genre: 'commande', item, ouvert: true, titre: `${nameOf(item)}, en route`, note: day ? `Commandé le ${dayText(day)}.` : '' });
  }
  return facts;
}

const GONE = { donne: 'donné', vendu: 'vendu', perdu: 'perdu' };
const GONE_MANY = { donne: 'Donnés', vendu: 'Vendus', perdu: 'Perdus' };
const goneText = ({ comment, a }, word = GONE[comment]) => `${word}${a && comment !== 'perdu' ? ` à ${a}` : ''}`;

function departureFacts(volumes) {
  const gone = volumes.filter(({ depart }) => depart);
  const facts = gone.map((item) => ({
    cle: `depart~${item.id}`, rang: 0, sur: 1, repere: null, date: item.depart.le, genre: 'depart', item, moment: true, titre: `${nameOf(item)}, ${goneText(item.depart)}`, note: `Le ${dayText(item.depart.le)}.`,
  }));
  for (const [day, group] of Map.groupBy(gone, ({ depart }) => depart.le)) {
    if (group.length < THRESHOLDS.departs) continue;
    for (const fact of facts) if (fact.date === day) fact.moment = false; // le groupe les dit
    const ways = new Set(group.map(({ depart }) => goneText(depart, GONE_MANY[depart.comment])));
    facts.push({ cle: `departs~${day}`, rang: 0, sur: 1, repere: null, date: day, genre: 'departs', salle: mainSalle(group), volumes: group, nombre: group.length, moment: true, grand: true, titre: `${capitalize(inWords(group.length))} volumes s'en vont`, note: ways.size === 1 ? `${[...ways][0]}.` : `Le ${dayText(day)}.` });
  }
  return facts;
}
const mainSalle = (items) => [...Map.groupBy(items, ({ type }) => salleOf(type))].sort((a, b) => b[1].length - a[1].length)[0][0];

function massArrivals(volumes) {
  const dated = volumes.filter((item) => item.possession === 'possede' && isFullDay(arrivalOf(item)?.date));
  return [...Map.groupBy(dated, (item) => arrivalOf(item).date)].filter(([, group]) => group.length >= THRESHOLDS.arrivees).map(([day, group]) => {
    const names = new Set(group.map(({ mains }) => mains?.at(-1)?.nom ?? ''));
    const from = names.size === 1 ? [...names][0] : '';
    return { cle: `arrivees~${day}`, rang: 0, sur: 1, repere: null, date: day, genre: 'arrivees', salle: mainSalle(group), volumes: group, nombre: group.length, moment: true, grand: true, titre: `${capitalize(inWords(group.length))} volumes arrivent`, note: from ? `De ${from}, le ${dayText(day)}.` : `Le ${dayText(day)}.` };
  });
}

/** Une série au complet : seulement si son nombre de tomes est dit, et si l'on sait quel tome l'a complétée. */
function seriesFacts(volumes, totals) {
  const groups = Map.groupBy(volumes.filter((item) => !item.depart && item.possession === 'possede' && seriesDocId(item)), seriesDocId);
  return [...groups].flatMap(([id, members]) => {
    const total = totals.get(id);
    const album = total && seriesAlbum(members, id, total);
    if (!album?.complete || album.total < THRESHOLDS.tomes) return [];
    const tomes = [...new Set(album.slots.map(({ item }) => item))].map((item) => ({ item, arrival: arrivalOf(item), since: presentSince(item) }));
    const known = tomes.filter(({ arrival }) => arrival && isFullDay(arrival.date)).sort((a, b) => a.arrival.date.localeCompare(b.arrival.date));
    const last = known.at(-1)?.arrival.date;
    if (!last || tomes.some((tome) => !known.includes(tome) && !(tome.since && tome.since <= last))) return [];
    const whole = known.length === tomes.length;
    const de = known[0].arrival.date;
    return [{
      cle: `serie~${id}`, rang: 0, sur: 1, repere: null, date: last, genre: 'serie', salle: salleOf(album.type), volumes: tomes.map(({ item }) => item), grand: true, moment: true,
      titre: `${album.nom}, au complet`, note: `${capitalize(inWords(album.total))} tomes${whole && daysFrom(de, last) >= 60 ? `, réunis en ${spanWords(daysFrom(de, last))}` : ''}.`,
      fil: whole && de < last ? { sorte: 'serie', de, jours: daysFrom(de, last) } : null,
    }];
  });
}

/** Une salle s'ouvre : seulement si tous ses volumes sont datés ; sinon son premier est inconnaissable. */
function roomFacts({ sol, known }) {
  return [...known].filter(([salle, list]) => !sol.has(salle) && list.every(({ exact }) => exact)).map(([salle, list]) => {
    const [first] = list.toSorted((a, b) => a.day.localeCompare(b.day));
    return { cle: `salle~${salle}`, rang: 0, sur: 1, repere: null, date: first.day, genre: 'salle', salle, volumes: [first.item], moment: true, grand: true, titre: `Une salle s'ouvre\u00a0: ${SALLES[salle]}`, note: `Avec ${nameOf(first.item)}.` };
  });
}

function trophyFacts(trophies) {
  const facts = [];
  const undated = [];
  for (const [id, { niveau, date, paliers = {} }] of Object.entries(cleanTrophies(trophies).obtenus)) {
    for (let step = 1; step <= niveau; step += 1) {
      const day = step === niveau ? date : paliers[step];
      const titre = `${trophyOf(id).nom}, ${['premier', 'deuxième', 'troisième'][step - 1]} palier`;
      if (day) facts.push({ cle: `trophee~${id}~${step}`, rang: 0, sur: 1, repere: null, date: day, genre: 'trophee', trophee: id, moment: true, titre, note: `${capitalize(stepText(id, step))}.` });
      else if (step === niveau) undated.push({ id, titre });
    }
  }
  return { facts, undated };
}

/** Le gardien (docs/brief-gardien.md § 6) : son baptême et ses traits, des moments ; ses perles, au fil des jours. « Déjà là » n'a pas de date, donc rien à dire. */
function guardianFacts(stored) {
  const { nom, baptise } = cleanGuardian(stored);
  const { coiffe, objet, ailes } = shownTraits(stored);
  const he = nom || 'Le gardien';
  const fact = (cle, date, titre, note, more = {}) => date && { cle: `gardien~${cle}`, rang: 0, sur: 1, repere: null, date, genre: 'gardien', moment: true, titre, note, ...more };
  return [
    nom && fact('bapteme', baptise, `Le gardien s'appelle ${nom}`, `Baptisé le ${dayText(baptise ?? '')}.`),
    coiffe && fact('coiffe', coiffe.date, `${he} a pris un satellite`, `Pour ${TASTE_NAMES[coiffe.motif]}.`),
    objet && fact('objet', objet.date, `${he} a trouvé son objet`, `Pour le rayon « ${SALLES[objet.motif]} ».`),
    ailes && fact('ailes', ailes.date, `${he} a pris des ailes`, `Pour ${TASTE_NAMES[ailes.motif]}.`),
    ...shownPearls(stored).map(({ motif, date }) => fact(`perle~${motif}`, date, `${he} a gagné une perle`, `Pour ${TASTE_NAMES[motif]}, un goût qui dure.`, { moment: false })),
  ].filter(Boolean);
}

function otherFacts(item) {
  const facts = [];
  if (isFullDay(item.vignette?.apposee)) facts.push({ cle: `vignette~${item.id}`, rang: 0, sur: 1, repere: null, date: item.vignette.apposee, genre: 'vignette', item, premier: 'Premier ex-libris apposé', titre: `${nameOf(item)} reçoit votre ex-libris`, note: `Le ${dayText(item.vignette.apposee)}.` });
  const days = isMusic(item) ? listeningDays(item).toReversed() : [];
  days.forEach((date, rang) => facts.push({ cle: `ecoute~${item.id}`, rang, sur: days.length, repere: date, date, genre: 'ecoute', item, titre: `${nameOf(item)}, écouté`, note: `Le ${dayText(date)}.` }));
  return facts;
}

/**
 * Attache chaque phrase à son fait : même jour d'abord ; sinon même rang, si le nombre n'a pas changé (une date corrigée). Sans fait, elle
 * reste, à part : une phrase ne se perd jamais. Retourne les phrases sans fait.
 */
export function attachPhrases(facts, phrases) {
  const byKey = Map.groupBy(facts, ({ cle }) => cle);
  const alone = [];
  for (const phrase of [...phrases].sort((a, b) => (a.le ?? '').localeCompare(b.le ?? ''))) {
    const { cle, rang = 0, sur = 1, repere = null } = phrase.fait ?? {};
    const there = byKey.get(cle) ?? [];
    const sameDay = repere ? there.filter((fact) => fact.repere === repere) : [];
    const fact = sameDay.find((other) => other.rang === rang) ?? sameDay[0] ?? there.find((other) => other.rang === rang && other.sur === sur);
    if (fact) fact.phrases.push(phrase);
    else alone.push(phrase);
  }
  return alone;
}
/** L'attache d'un fait, telle qu'une phrase la garde. */
export const anchorOf = ({ cle, rang, sur, repere, titre, date }) => ({ cle, rang, sur, repere: repere ?? null, titre, date: date ?? null });

/**
 * Toute la vie d'une bibliothèque. items : volumes, avec les lectures de la personne ; departures : volumes partis ; collection : false pour
 * une personne sans compte, dont on ne raconte que les lectures, parties et écoutes.
 * → { faits, annees: [{ annee, racontes, autres, volumes, arrives }], ouverts, sansDate, racines, sol, mouvements, debut, ouverture, seuls, trophees }
 * annees : la plus récente d'abord, les faits aussi.
 */
export function buildStory({ items, departures = [], totals = new Map(), trophies = null, guardian = null, phrases = [], reader = '', collection = true, today }) {
  const volumes = [...items, ...departures.map((departure) => departedVolume(departure, reader))];
  const doubtful = new Set();
  for (const year of new Set(items.map(({ lecture }) => lecture?.fin?.slice(0, 4)).filter(Boolean))) {
    for (const { id, lecture } of doubtfulReadings(items, year)) doubtful.add(`${id}~${lecture.fin}`);
  }
  const flow = flows(collection ? volumes : []);
  const trophyList = collection ? trophyFacts(trophies) : { facts: [], undated: [] };
  const ouverture = volumes.map(({ dates }) => localDay(dates?.ajout ?? '')).filter(isFullDay).sort()[0] ?? null;
  const faits = [
    ...volumes.flatMap((item) => [...readingFacts(item, doubtful), ...playFacts(item), ...otherFacts(item).filter(({ genre }) => collection || genre === 'ecoute')]),
    ...(collection ? [
      ...volumes.flatMap((item) => [...arrivalFact(item), ...loanFacts(item)]),
      ...departureFacts(volumes), ...massArrivals(volumes), ...seriesFacts(volumes, totals), ...roomFacts(flow), ...trophyList.facts, ...guardianFacts(guardian),
      ...(ouverture ? [{ cle: 'catalogue', rang: 0, sur: 1, repere: null, date: ouverture, genre: 'catalogue', moment: true, titre: 'Le catalogue s\'ouvre', note: `Le ${dayText(ouverture)}.` }] : []),
    ] : []),
  ].filter(({ date }) => !date || date <= today).map((fact) => ({
    ouvert: false, fil: null, moment: false, mots: [], phrases: [], ...fact, grand: Boolean(fact.grand || fact.fil), // un fil assez long
    salle: fact.salle ?? (fact.item ? salleOf(fact.item.type) : null), volumes: fact.volumes ?? (fact.item ? [fact.item] : []),
  }));

  // « Première … notée » : la plus ancienne de sa sorte.
  for (const group of Map.groupBy(faits.filter(({ premier }) => premier), ({ premier }) => premier).values()) {
    const first = group.reduce((a, b) => (b.date < a.date ? b : a));
    if (faits.some((fact) => fact.genre === first.genre && fact.date && fact.date < first.date && !fact.ouvert)) continue;
    Object.assign(first, { moment: true, titre: `${first.premier}\u00a0: ${nameOf(first.item)}` });
  }
  // Un volume ne donne qu'un fait en grand, le plus long.
  for (const group of Map.groupBy(faits.filter(({ item, grand }) => item && grand), ({ item }) => item.id).values()) {
    group.sort((a, b) => b.fil.jours - a.fil.jours).slice(1).forEach((fact) => { fact.grand = false; });
  }
  const seuls = attachPhrases(faits, phrases);

  // Racines : une arrivée dite, d'avant le catalogue ; au pied de l'arbre, pas dans une année.
  const isRoot = (fact) => fact.genre === 'arrivee' && fact.dite && ouverture && fact.date < ouverture;
  const racines = faits.filter(isRoot).sort((a, b) => a.date.localeCompare(b.date));
  const dated = faits.filter((fact) => fact.date && !isRoot(fact));
  const weight = (fact) => [fact.phrases.length ? 1 : 0, fact.ouvert ? 1 : 0, fact.grand ? 1 : 0, fact.moment ? 1 : 0, fact.nombre ?? 0, fact.fil?.jours ?? 0];
  const rarest = (a, b) => { const [x, y] = [weight(a), weight(b)]; const at = x.findIndex((value, index) => value !== y[index]); return at < 0 ? 0 : y[at] - x[at]; };
  const isTold = (fact) => fact.phrases.length > 0 || fact.ouvert || fact.grand || fact.moment;
  const mouvements = flow.moves;
  const sol = Object.fromEntries([...flow.sol].map(([salle, list]) => [salle, list.length]));
  const latest = (a, b) => b.date.localeCompare(a.date) || Number(b.ouvert) - Number(a.ouvert);
  const annees = [...Map.groupBy(dated, ({ date }) => date.slice(0, 4))].sort((a, b) => b[0].localeCompare(a[0])).map(([annee, list]) => {
    const told = list.filter(isTold).sort(rarest).filter((fact, index) => fact.phrases.length || index < THRESHOLDS.parAn);
    for (const fact of told) fact.raconte = true;
    const end = `${annee}-12-31`;
    return {
      annee: Number(annee), racontes: told.sort(latest), autres: list.filter((fact) => !fact.raconte).sort(latest),
      // Avant le catalogue, le nombre de volumes est inconnaissable : on ne dit que les arrivées datées.
      volumes: ouverture && collection && end >= ouverture ? Object.values(countsAt({ sol, mouvements }, time(end < today ? end : today))).reduce((a, b) => a + b, 0) : null,
      arrives: list.filter(({ genre }) => genre === 'arrivee').length,
    };
  });
  const racontes = annees.flatMap((year) => year.racontes);
  return {
    faits, annees, racines, seuls, sol, mouvements, ouverture, trophees: trophyList.undated, today,
    ouverts: faits.filter(({ ouvert }) => ouvert), sansDate: faits.filter(({ ouvert, date }) => ouvert && !date), racontes,
    debut: [ouverture, ...racontes.map(({ date }) => date), ...annees.slice(-1).map(({ annee }) => `${annee}-12-31`)].filter(Boolean).sort()[0] ?? today,
    douteuses: doubtful.size,
  };
}

/** Assez à raconter pour ouvrir l'écran sur le Récit ? */
export const isTellable = (story) => story.racontes.length + story.racines.length >= THRESHOLDS.recit;

/** « Relever mon récit » : des nombres seulement, ni titre ni nom. */
export function storySurveyText(story, { version = '' } = {}) {
  const threads = ['sommeil', 'lecture', 'pret', 'souhait', 'commande', 'serie', 'campagne'];
  const names = { sommeil: 'Sommeils', lecture: 'Lectures longues', pret: 'Prêts longs', souhait: 'Souhaits', commande: 'Commandes', serie: 'Séries au complet', campagne: 'Campagnes' };
  const undated = Object.values(story.sol).reduce((a, b) => a + b, 0);
  const longestOf = (list) => Math.max(...list.map(({ fil }) => fil.jours));
  return [
    `Relevé du récit${version ? `, version ${version}` : ''}`,
    `Volumes arrivés sans date : ${undated}. Arrivées datées : ${story.mouvements.filter(({ by }) => by > 0).length}. Départs notés : ${story.mouvements.filter(({ by }) => by < 0).length}. Débuts racontés : ${story.racines.length}.`,
    ...threads.map((sorte) => {
      const list = story.faits.filter(({ fil }) => fil?.sorte === sorte);
      return `${names[sorte]} : ${list.length}${list.length ? `, le plus long ${longestOf(list)} jours` : ''}.`;
    }),
    `Fils ouverts : ${story.ouverts.length}. Phrases : ${story.faits.reduce((sum, { phrases }) => sum + phrases.length, 0) + story.seuls.length}. Lectures écartées, sans doute datées du catalogage : ${story.douteuses}.`,
    ...story.annees.map(({ annee, racontes, autres }) => `${annee} : ${countOf(racontes.length, 'fait raconté', 'faits racontés')}, dont ${racontes.filter(({ grand }) => grand).length} en grand ; ${autres.length} autres.`),
    `Seuils : ${Object.entries(THRESHOLDS).map(([name, value]) => `${name} ${value}`).join(', ')}.`,
  ].join('\n');
}
