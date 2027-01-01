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

/** Dates d'un volume pour une marée, aussi précises que la fiche le dit : 'AAAA', 'AAAA-MM' ou 'AAAA-MM-JJ' ; [] s'il n'en a pas. */
function datesOf(item, tide) {
  const clean = (value) => (yearOf(value) ? String(value).slice(0, 10) : null);
  if (tide === 'parutions') {
    const year = Number(item.meta?.annee);
    return Number.isInteger(year) && year > 0 ? [String(year).padStart(4, '0')] : [];
  }
  if (tide === 'arrivees') return [clean(arrivalOf(item)?.date) ?? clean(item.dates?.ajout)].filter(Boolean);
  if (tide === 'lectures') return stampsOf(item).map(({ date }) => clean(date)).filter(Boolean);
  return [];
}

/** Années d'un volume pour une marée : [] s'il n'en a pas. */
export const yearsOf = (item, tide) => [...new Set(datesOf(item, tide).map(yearOf))].sort((a, b) => a - b);

const GRAINS = [4, 7, 10]; // année, mois, jour : longueur de la date
const FEW = 6; // étapes : en dessous, la marée n'a rien à montrer, on regarde de plus près

/** Étapes d'un volume à ce grain ; une date moins précise : la fin de son année ou de son mois (il y était déjà), ou rien s'il n'y a pas de cumul. */
function stepsAt(item, tide, grain) {
  const late = (date) => `${date}${'-12-31'.slice(date.length - 4)}`.slice(0, grain);
  return [...new Set(datesOf(item, tide).filter((date) => date.length >= grain || CUMULATIVE[tide]).map((date) => (date.length >= grain ? date.slice(0, grain) : late(date))))];
}

const grainOf = (step) => (typeof step === 'number' ? 4 : step.length);
const asStep = (text) => (text.length === 4 ? Number(text) : text);

/** Étapes d'un volume, au même grain que step (une année en nombre, 'AAAA-MM' ou 'AAAA-MM-JJ'). */
export const stepsOf = (item, tide, step) => stepsAt(item, tide, grainOf(step)).map(asStep);

/**
 * S201 : les étapes d'une marée, et le nombre de volumes sans date. L'année ; quand il y en a trop peu (tout catalogué la même
 * année), le mois, puis le jour. → { steps: [année en nombre, ou texte], undated }.
 */
export function tideSteps(items, tide) {
  let best = null;
  for (const grain of tide === 'parutions' ? [4] : GRAINS) {
    const steps = new Set();
    let undated = 0;
    for (const item of items) {
      const found = stepsAt(item, tide, grain);
      if (!found.length) undated += 1;
      for (const step of found) steps.add(step);
    }
    if (!best || steps.size > best.steps.length) best = { steps: [...steps].sort().map(asStep), undated };
    if (best.steps.length >= FEW) break;
  }
  return best;
}

/** « 1999 », « mars 2026 », « 12 mars 2026 » ; short : mois abrégé, près du curseur. */
export function stepText(step, short = false) {
  if (typeof step === 'number') return String(step);
  return new Date(`${step.padEnd(10, '-01')}T12:00:00Z`).toLocaleDateString('fr-FR', {
    ...(step.length === 10 ? { day: 'numeric' } : {}), month: short ? 'short' : 'long', year: 'numeric', timeZone: 'UTC',
  });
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
  const byCatalogue = items.filter((item) => arrivalSource(item) === 'catalogue' && stepsOf(item, tide, year)[0] <= year).length;
  if (byCatalogue) notes.push(`${byCatalogue > 1 ? `${byCatalogue.toLocaleString('fr')} d'entre eux sont datés` : 'L\'un d\'eux est daté'} de leur entrée au catalogue, faute de date d'arrivée.`);
  const burst = catalogueBurst(items);
  if (burst) notes.push(`${burst.count.toLocaleString('fr')} volumes sont entrés au catalogue en ${monthText(burst.month)} : c'est la date de leur saisie, pas forcément celle de leur arrivée.`);
  return notes;
}

/** Ids des volumes visibles à cette année : parus ou arrivés jusque-là (cumul), ou lus cette année-là. */
export function shownAt(items, tide, year) {
  const cumulative = CUMULATIVE[tide];
  return new Set(items.filter((item) => {
    const found = stepsOf(item, tide, year);
    return cumulative ? found.some((value) => value <= year) : found.includes(year);
  }).map(({ id }) => id));
}

/** La phrase de l'année : ce que la marée montre, en mots. */
export function tideSentence(tide, year, count, islands) {
  const when = stepText(year).replace(/^./, (letter) => letter.toUpperCase());
  const where = `${islands > 1 ? `sur ${islands} îles` : islands === 1 ? 'sur une île' : ''}`;
  if (!count) return tide === 'lectures' ? `${when} : aucune lecture datée.` : `${when} : rien encore.`;
  const what = {
    parutions: `${count > 1 ? `${count.toLocaleString('fr')} volumes dans une édition parue` : 'un volume dans une édition parue'} jusque-là`,
    arrivees: `${count > 1 ? `${count.toLocaleString('fr')} volumes arrivés` : 'un volume arrivé'} jusque-là`,
    lectures: `${count > 1 ? `${count.toLocaleString('fr')} volumes lus, vus, joués ou écoutés` : 'un volume lu, vu, joué ou écouté'} ${{ 4: 'cette année-là', 7: 'ce mois-là', 10: 'ce jour-là' }[grainOf(year)]}`,
  }[tide];
  return `${when} : ${what}, ${where}.`;
}
