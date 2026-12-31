// Récit de l'année (S71) : ce qui s'est passé, mois par mois. Fonctions pures ; rien n'est dit qui ne soit daté dans les fiches.

import { activityOfType } from './catalog.js';
import { readingsAsItems } from './libraries.js';
import { expandReadings, isMusic, listeningDays } from './reading.js';
import { yearPlays } from './play.js';
import { isMagazine } from './issues.js';
import { seriesId, tomeNumber } from './series.js';
import { salleOf } from './style.js';
import { countOf } from './words.js';

const inYear = (day, year) => typeof day === 'string' && day.startsWith(`${year}-`);
const monthOf = (day) => Number(day.slice(5, 7));

/**
 * Séries dont tous les tomes possédés sont lus depuis cette année : Map mois → [{ serie, tomes }]. Il en faut deux au moins, sans
 * trou depuis le tome 1. On ne dit pas « série terminée » : l'application ignore si d'autres tomes paraîtront.
 */
function seriesCaughtUp(items, year) {
  const groups = new Map();
  for (const item of items) {
    const key = item.possession === 'possede' && !isMagazine(item) && tomeNumber(item.meta.tome) != null ? seriesId(item) : null;
    if (key) groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const months = new Map();
  for (const volumes of groups.values()) {
    const tomes = new Set(volumes.map(({ meta }) => tomeNumber(meta.tome)));
    const last = volumes.map(({ lecture }) => lecture?.fin ?? '').sort().at(-1);
    if (tomes.size < 2 || Math.max(...tomes) !== tomes.size || !inYear(last, year)) continue;
    if (!volumes.every(({ lecture }) => lecture?.statut === 'lu')) continue;
    months.set(monthOf(last), [...(months.get(monthOf(last)) ?? []), { serie: volumes[0].meta.serie.trim(), tomes: tomes.size }]);
  }
  return months;
}

/** Prêts et emprunts datés d'un volume (S88) : [{ genre: 'prets' | 'emprunts', date, avec, rendu }] ; sans date de départ, rien n'est dit. */
const loansOf = ({ prets = [], emprunt, emprunts = [] }) => [
  ...prets.map(({ a, depuis, rendu }) => ({ genre: 'prets', date: depuis, avec: a, rendu: rendu ?? null })),
  ...[...emprunts, ...(emprunt ? [emprunt] : [])].map(({ lieu, depuis, rendu }) => ({ genre: 'emprunts', date: depuis, avec: lieu, rendu: rendu ?? null })),
].filter(({ date }) => /^\d{4}-\d{2}-\d{2}$/.test(date ?? ''));

/** Années où il s'est passé quelque chose en dehors des lectures et des achats (S86) : parties, passages notés, écoutes, et prêts
 * ou emprunts d'items (S88). */
export const eventYears = (records, items = []) => [...new Set([...items.flatMap((item) => loansOf(item).map(({ date }) => date)), ...records.flatMap(({ parties = [], suivi, ecoute }) => [
  ...parties.map(({ date }) => date), ...(suivi?.notes ?? []).map(({ date }) => date), ...listeningDays({ ecoute }),
])].filter((day) => /^\d{4}-/.test(day ?? '')).map((day) => Number(day.slice(0, 4))))];

/**
 * L'année, mois par mois, du premier au dernier : [{ mois, salle, finis, parties, passages, ecoutes, achats, prets, emprunts, series }], sans les mois où rien n'est daté.
 * records : lectures personnelles d'une personne (getReadings), toutes bibliothèques ; items : volumes de la bibliothèque affichée ;
 * volumeOf : clé de lecture → volume complet, ou rien.
 * purchases : false pour une personne dont ce n'est pas la bibliothèque : ces achats ne sont pas les siens.
 * finis : lectures, visionnages et parties terminés [{ cle, activite, volume, ici, debut, fin, relecture, avis }] ;
 * parties : [{ volume, ici, date, role, avec, souvenir }] (S73) ; passages : [{ volume, ici, date, page | pourcent, texte }] (S75) ; ecoutes : [{ volume, ici, jours }] ; achats : volumes possédés, à leur date d'achat (jamais à celle de leur ajout, qui date le catalogage) ;
 * prets et emprunts : [{ volume, date, avec, rendu }] (S88), au jour du départ, comme les achats ceux de cette bibliothèque.
 */
export function yearChronicle({ records, items, volumeOf = () => null, purchases = true }, year) {
  const months = new Map();
  const chapter = (day) => {
    const mois = monthOf(day);
    if (!months.has(mois)) months.set(mois, { mois, finis: [], parties: [], passages: [], ecoutes: [], achats: [], prets: [], emprunts: [], series: [] });
    return months.get(mois);
  };
  for (const record of records) {
    const [simple] = readingsAsItems([record]);
    const full = volumeOf(simple.id);
    const volume = full ?? simple;
    for (const { record: ignored, ...play } of yearPlays([record], year)) chapter(play.date).parties.push({ volume, ici: Boolean(full), ...play });
    for (const note of record.suivi?.notes ?? []) if (inYear(note.date, year)) chapter(note.date).passages.push({ volume, ici: Boolean(full), ...note });
    if (isMusic(simple)) {
      const days = listeningDays(record).filter((day) => inYear(day, year));
      for (const day of new Map(days.map((value) => [monthOf(value), value])).values()) { // un jour par mois écouté
        chapter(day).ecoutes.push({ volume, ici: Boolean(full), jours: days.filter((value) => monthOf(value) === monthOf(day)).length });
      }
      continue;
    }
    // L'avis est unique par volume : il accompagne la lecture la plus récente, pas chacune des relectures.
    const finished = expandReadings([simple]).filter(({ lecture }) => lecture?.statut === 'lu' && lecture.fin);
    const latest = finished.map(({ lecture }) => lecture.fin).sort().at(-1);
    for (const { lecture, relecture = false } of finished) {
      if (!inYear(lecture.fin, year)) continue;
      chapter(lecture.fin).finis.push({
        cle: `${simple.id}/${lecture.fin}`, activite: activityOfType(simple.type), volume, ici: Boolean(full), debut: lecture.debut ?? null, fin: lecture.fin, relecture,
        avis: lecture.fin === latest ? record.avis ?? null : null,
      });
    }
  }
  for (const item of purchases ? items : []) {
    const day = item.manuel?.dateAchat;
    if (item.possession === 'possede' && inYear(day, year)) chapter(day).achats.push(item);
    for (const { genre, ...loan } of loansOf(item)) if (inYear(loan.date, year)) chapter(loan.date)[genre].push({ volume: item, ...loan });
  }
  for (const [mois, series] of seriesCaughtUp(items, year)) chapter(`${year}-${String(mois).padStart(2, '0')}-01`).series = series;
  return [...months.values()].sort((a, b) => a.mois - b.mois).map((month) => {
    month.finis.sort((a, b) => a.fin.localeCompare(b.fin));
    month.parties.sort((a, b) => a.date.localeCompare(b.date));
    month.passages.sort((a, b) => a.date.localeCompare(b.date));
    month.achats.sort((a, b) => a.manuel.dateAchat.localeCompare(b.manuel.dateAchat));
    for (const list of [month.prets, month.emprunts]) list.sort((a, b) => a.date.localeCompare(b.date));
    month.ecoutes.sort((a, b) => b.jours - a.jours);
    return { ...month, salle: mainSalle(month) };
  });
}

/** Salle la plus présente dans le mois : d'abord ce qui a été lu, vu ou joué, puis écouté, puis acheté, puis emprunté ou prêté. */
function mainSalle({ finis, parties, passages, ecoutes, achats, prets, emprunts }) {
  const types = [finis, parties, passages, ecoutes].find((list) => list.length)?.map(({ volume }) => volume.type)
    ?? (achats.length ? achats : [...emprunts, ...prets].map(({ volume }) => volume)).map(({ type }) => type);
  const counts = new Map();
  for (const type of types) counts.set(salleOf(type), (counts.get(salleOf(type)) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'livres';
}

/** « 3 lectures, dont 1 relecture, 1 film ou série vu » ; '' si rien n'a été terminé ce mois-là. */
export function monthSummary({ finis, parties }) {
  const count = (activite) => finis.filter((entry) => entry.activite === activite).length;
  const again = finis.filter(({ activite, relecture }) => activite === 'lecture' && relecture).length;
  return [
    count('lecture') && `${countOf(count('lecture'), 'lecture')}${again ? `, dont ${countOf(again, 'relecture')}` : ''}`,
    count('film') && countOf(count('film'), 'film ou série vu', 'films ou séries vus'),
    parties.length && countOf(parties.length, 'partie'),
    count('jeu') && countOf(count('jeu'), 'jeu joué', 'jeux joués'),
  ].filter(Boolean).join(', ');
}

const dayText = (day, withYear) => {
  const [year, month, date] = day.split('-').map(Number);
  const text = new Date(year, month - 1, date, 12).toLocaleDateString('fr', { day: 'numeric', month: 'long', ...(withYear ? { year: 'numeric' } : {}) });
  return date === 1 ? text.replace(/^1 /, '1er ') : text;
};

/** « le 14 mars », « du 2 au 14 mars », « du 20 février au 3 mars », « du 28 décembre 2025 au 3 janvier 2026 ». */
export function spanText(debut, fin) {
  if (!debut || debut >= fin) return `le ${dayText(fin)}`;
  if (debut.slice(0, 7) === fin.slice(0, 7)) return `du ${dayText(debut).split(' ')[0]} au ${dayText(fin)}`;
  const years = debut.slice(0, 4) !== fin.slice(0, 4);
  return `du ${dayText(debut, years)} au ${dayText(fin, years)}`;
}
