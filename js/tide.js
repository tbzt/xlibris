// Les marées (S96) : l'archipel année après année. Trois marées, chacune d'après un champ vrai de la fiche :
// - Parutions : l'année de parution (meta.annee) ; cumul, les îles montent du passé jusqu'à aujourd'hui.
// - Arrivées : l'année d'achat saisie, sinon celle de l'entrée au catalogue (dates.ajout), et le texte le dit : une
//   bibliothèque cataloguée d'un coup arrive tout entière la même année.
// - Lectures : l'année de chaque tampon daté (S90 : lu, vu, joué, écouté) ; l'année seule, pas de cumul.
// Les volumes sans date pour la marée choisie sont comptés et dits, jamais placés à une année devinée.
// Fonctions pures : rien n'est enregistré.

import { stampsOf } from './stamps.js';

export const TIDES = { parutions: 'Parutions', arrivees: 'Arrivées', lectures: 'Lectures' };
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
    const year = yearOf(item.manuel?.dateAchat) ?? yearOf(item.dates?.ajout);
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
    parutions: `${count > 1 ? `${count.toLocaleString('fr')} volumes parus` : 'un volume paru'} jusque-là`,
    arrivees: `${count > 1 ? `${count.toLocaleString('fr')} volumes arrivés` : 'un volume arrivé'} jusque-là`,
    lectures: `${count > 1 ? `${count.toLocaleString('fr')} volumes lus, vus, joués ou écoutés` : 'un volume lu, vu, joué ou écouté'} cette année-là`,
  }[tide];
  return `${year} : ${what}, ${where}.`;
}
