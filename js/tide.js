// Les marées (S96) : l'archipel année après année. Trois marées, chacune d'après un champ vrai de la fiche :
// - Parutions : l'année de la fiche (meta.annee) ; cumul, les îles montent du passé jusqu'à aujourd'hui. S99 (revue n° 5,
//   P2) : c'est presque toujours l'année de l'édition possédée (notice BnF, Google Books, pressage Discogs), pas celle de
//   l'œuvre ; la marée s'appelle donc « années d'édition » et le dit.
// - Arrivées : l'année d'achat saisie, sinon celle de l'entrée au catalogue (dates.ajout), et le texte le dit : une
//   bibliothèque cataloguée d'un coup arrive tout entière la même année. S99 (P3) : la phrase compte ce qui doit sa date à
//   la saisie, et le mois où beaucoup de volumes ont été saisis d'un coup est dit.
// - Lectures : l'année de chaque tampon daté (S90 : lu, vu, joué, écouté) ; l'année seule, pas de cumul.
// Les volumes sans date pour la marée choisie sont comptés et dits, jamais placés à une année devinée.
// Fonctions pures : rien n'est enregistré.

import { arrivalOf } from './arrival.js';
import { stampsOf } from './stamps.js';

export const TIDES = { parutions: 'Années d\'édition', arrivees: 'Arrivées', lectures: 'Lectures' };
const CUMULATIVE = { parutions: true, arrivees: true, lectures: false };

const yearOf = (value) => {
  const year = Number(String(value ?? '').slice(0, 4));
  return Number.isInteger(year) && year > 0 ? year : null;
};

/** Années d'un volume pour une marée : [] s'il n'en a pas. */
export function yearsOf(item, tide) {
  if (tide === 'parutions') {
    const year = Number(item.meta?.annee);
    return Number.isInteger(year) && year > 0 ? [year] : [];
  }
  if (tide === 'arrivees') {
    const year = yearOf(arrivalOf(item)?.date) ?? yearOf(item.dates?.ajout);
    return year ? [year] : [];
  }
  if (tide === 'lectures') return [...new Set(stampsOf(item).map(({ date }) => yearOf(date)).filter(Boolean))].sort((a, b) => a - b);
  return [];
}

/** Les années où il se passe quelque chose (croissant), et le nombre de volumes sans date. */
export function tideYears(items, tide) {
  const years = new Set();
  let undated = 0;
  for (const item of items) {
    const found = yearsOf(item, tide);
    if (!found.length) undated += 1;
    for (const year of found) years.add(year);
  }
  return { years: [...years].sort((a, b) => a - b), undated };
}

/** D'où vient l'année d'arrivée : 'achat' (arrivée connue, S141), 'catalogue' (entrée au catalogue) ou null. */
export function arrivalSource(item) {
  if (arrivalOf(item)) return 'achat';
  return yearOf(item.dates?.ajout) ? 'catalogue' : null;
}

const BURST_MIN = 10;

/**
 * Le mois où le plus de volumes sont entrés au catalogue (sans date d'achat), s'il pèse : au moins BURST_MIN volumes et
 * la moitié de ceux qui ont une date d'arrivée. → { month: 'AAAA-MM', count } ou null.
 */
export function catalogueBurst(items) {
  const months = new Map();
  let dated = 0;
  for (const item of items) {
    const source = arrivalSource(item);
    if (!source) continue;
    dated += 1;
    if (source !== 'catalogue') continue;
    const month = String(item.dates.ajout).slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(month)) months.set(month, (months.get(month) ?? 0) + 1);
  }
  const [month, count] = [...months].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] ?? [];
  return month && count >= BURST_MIN && count * 2 >= dated ? { month, count } : null;
}

/** « décembre 2026 » d'après 'AAAA-MM'. */
export const monthText = (month) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1))
  .toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Ce qu'une marée dit d'elle-même, sous la phrase de l'année : [phrases]. year : l'année montrée. */
export function tideNotes(items, tide, year) {
  if (tide === 'parutions') return ['D\'après l\'année de la fiche : le plus souvent celle de votre édition (le pressage pour un disque), pas la première parution de l\'œuvre.'];
  if (tide !== 'arrivees') return [];
  const notes = [];
  const byCatalogue = items.filter((item) => arrivalSource(item) === 'catalogue' && yearsOf(item, tide)[0] <= year).length;
  if (byCatalogue) notes.push(`${byCatalogue > 1 ? `${byCatalogue.toLocaleString('fr')} d'entre eux sont datés` : 'L\'un d\'eux est daté'} de leur entrée au catalogue, faute de date d'arrivée.`);
  const burst = catalogueBurst(items);
  if (burst) notes.push(`${burst.count.toLocaleString('fr')} volumes sont entrés au catalogue en ${monthText(burst.month)} : c'est la date de leur saisie, pas forcément celle de leur arrivée.`);
  return notes;
}

/** Ids des volumes visibles à cette année : parus ou arrivés jusque-là (cumul), ou lus cette année-là. */
export function shownAt(items, tide, year) {
  const cumulative = CUMULATIVE[tide];
  return new Set(items.filter((item) => {
    const found = yearsOf(item, tide);
    return cumulative ? found.some((value) => value <= year) : found.includes(year);
  }).map(({ id }) => id));
}

/** La phrase de l'année : ce que la marée montre, en mots. */
export function tideSentence(tide, year, count, islands) {
  const where = `${islands > 1 ? `sur ${islands} îles` : islands === 1 ? 'sur une île' : ''}`;
  if (!count) return tide === 'lectures' ? `${year} : aucune lecture datée.` : `${year} : rien encore.`;
  const what = {
    parutions: `${count > 1 ? `${count.toLocaleString('fr')} volumes dans une édition parue` : 'un volume dans une édition parue'} jusque-là`,
    arrivees: `${count > 1 ? `${count.toLocaleString('fr')} volumes arrivés` : 'un volume arrivé'} jusque-là`,
    lectures: `${count > 1 ? `${count.toLocaleString('fr')} volumes lus, vus, joués ou écoutés` : 'un volume lu, vu, joué ou écouté'} cette année-là`,
  }[tide];
  return `${year} : ${what}, ${where}.`;
}
