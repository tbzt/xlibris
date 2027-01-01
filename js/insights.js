// Statistiques enrichies du Bilan (S18) : lectures par auteur, univers, éditeur ; dépenses par mois ;
// évolution de la collection d'année en année. Fonctions pures.

import { MAGAZINE_WEIGHT, weightOf } from './issues.js';
import { orderSpending } from './orders.js';
import { normalize } from './search.js';
import { agree, countOf } from './words.js';

const yearOf = (day) => (typeof day === 'string' && /^\d{4}/.test(day) ? Number(day.slice(0, 4)) : null);

/**
 * Lectures (volumes simplifiés de readingsAsItems) complétées par les volumes complets de la bibliothèque affichée :
 * une lecture enregistrée avant S18 ne garde ni éditeur ni univers ; le volume, s'il est sous la main, les donne.
 * byKey : Map clé de lecture (libId__itemId) → volume complet.
 */
export function enrichReadings(readings, byKey) {
  return readings.map((reading) => {
    const full = byKey.get(reading.id);
    if (!full) return reading;
    return {
      ...reading,
      meta: { ...full.meta, ...reading.meta, auteurs: reading.meta.auteurs?.length ? reading.meta.auteurs : full.meta.auteurs ?? [] },
      univers: reading.univers ?? full.univers,
      possession: full.possession, // S29 : « dont N empruntés à la médiathèque » dans le Bilan
    };
  });
}

/** Les n valeurs les plus fréquentes (casse et accents ignorés) : [{ nom, nombre }]. lists : une liste par volume ; weights : le poids de chacun, pour l'ordre (S170). */
export function topValues(lists, n = 5, weights = []) {
  const counts = new Map();
  for (const [index, values] of lists.entries()) {
    for (const value of new Set((values ?? []).map((v) => String(v ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean))) {
      const key = normalize(value);
      const entry = counts.get(key) ?? { nom: value, nombre: 0, poids: 0 };
      entry.nombre += 1;
      entry.poids += weights[index] ?? 1;
      counts.set(key, entry);
    }
  }
  return [...counts.values()].sort((a, b) => b.poids - a.poids || b.nombre - a.nombre || a.nom.localeCompare(b.nom, 'fr')).slice(0, n)
    .map(({ nom, nombre }) => ({ nom, nombre }));
}

/** Lectures terminées → auteurs, univers et éditeurs les plus lus. */
export function readingTops(read, n = 5) {
  const weights = read.map(weightOf);
  return {
    auteurs: topValues(read.map(({ meta }) => meta.auteurs ?? []), n, weights),
    univers: topValues(read.map(({ univers }) => [univers?.valeur]), n, weights),
    editeurs: topValues(read.map(({ meta }) => [meta.editeur]), n, weights),
  };
}

export const MONTH_NAMES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
// Singulier et pluriel, pour « 1 jeu de rôle, 3 BD ».
const TYPE_WORDS = {
  livre: ['livre', 'livres'], bd: ['BD', 'BD'], comics: ['comics', 'comics'], manga: ['manga', 'mangas'],
  jdr: ['jeu de rôle', 'jeux de rôle'], livrejeu: ['livre-jeu', 'livres-jeux'], magazine: ['magazine', 'magazines'],
};
const listOf = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}` : parts[0] ?? '');

/**
 * L'année en phrases (S49), d'après yearStats() et readingTops() : [phrase principale, ...suites]. Rien n'est dit qui ne soit
 * compté. nom : personne sans compte (S61), sinon « vous » ; pas de comparaison, pas de « record » ; un mois ou un auteur n'est cité que s'il se détache vraiment.
 */
export function yearStory(stats, tops, currentYear, nom = '') {
  const { year, lus, lusParType, lusParMois, lusEmpruntes, pages, sansPages, commences, abandonnes } = stats;
  const others = [commences && `${countOf(commences, 'lecture commencée', 'lectures commencées')}`, abandonnes && countOf(abandonnes, 'abandonnée')].filter(Boolean);
  const rest = others.length ? [`${listOf(others)}.`] : [];
  if (!lus) return [year === currentYear ? `Aucune lecture terminée en ${year} pour l'instant.` : `Aucune lecture terminée en ${year}.`, ...rest];
  const heavy = ([type, count]) => count * (type === 'magazine' ? MAGAZINE_WEIGHT : 1); // S170 : les magazines ne passent pas devant
  const types = Object.entries(lusParType).sort((a, b) => heavy(b) - heavy(a))
    .map(([type, count]) => countOf(count, ...(TYPE_WORDS[type] ?? [type, type])));
  const what = types.length > 1 ? `${countOf(lus, 'lecture')}\u00a0: ${listOf(types)}` : types[0];
  const sentences = [`En ${year}, ${nom ? `${nom} a` : 'vous avez'} terminé ${what}.`];
  if (stats.relectures) sentences.push(`Dont ${countOf(stats.relectures, 'relecture')}.`); // S60
  if (pages) {
    sentences.push(sansPages ? `Au moins ${countOf(pages, 'page')}\u00a0: ${countOf(sansPages, 'titre')} n'${agree(sansPages, 'a', 'ont')} pas de nombre de pages.`
      : `En tout, ${countOf(pages, 'page')}.`);
  }
  const weights = stats.poidsParMois ?? lusParMois;
  const best = Math.max(...weights);
  const month = weights.indexOf(best);
  if (best > 1 && lusParMois[month] < lus && weights.filter((weight) => weight === best).length === 1) {
    sentences.push(`Le mois le plus rempli\u00a0: ${MONTH_NAMES[month]}, avec ${countOf(lusParMois[month], 'lecture')}.`);
  }
  const [first, second] = tops.auteurs;
  if (first?.nombre > 1 && first.nombre > (second?.nombre ?? 0)) sentences.push(`En tête des lectures\u00a0: ${first.nom}, ${countOf(first.nombre, 'titre')}.`);
  if (lusEmpruntes) sentences.push(`${countOf(lusEmpruntes, 'titre')} ${agree(lusEmpruntes, 'venait', 'venaient')} de la médiathèque.`);
  return [...sentences, ...rest];
}

/** Prix payés par mois de l'année (date d'achat), en euros : 12 montants. */
export function monthlySpending(items, year) {
  const months = Array(12).fill(0);
  for (const { manuel } of items) {
    if (yearOf(manuel?.dateAchat) !== year || !Number.isFinite(manuel?.prixPaye)) continue;
    months[Number(manuel.dateAchat.slice(5, 7)) - 1] += manuel.prixPaye;
  }
  for (const { date, montant } of orderSpending(items)) if (yearOf(date) === year) months[Number(date.slice(5, 7)) - 1] += montant; // S57
  return months.map((amount) => Math.round(amount * 100) / 100);
}

/**
 * Collection d'année en année (volumes possédés) : entrée datée par l'achat, sinon par l'ajout dans l'application.
 * [{ annee, entres, depense, volumes, depenseCumulee }], de la plus ancienne à la plus récente ; sansDate : volumes non datés.
 */
export function collectionHistory(items) {
  const owned = items.filter(({ possession }) => possession === 'possede');
  const byYear = new Map();
  let sansDate = 0;
  for (const { manuel, dates } of owned) {
    const year = yearOf(manuel?.dateAchat) ?? yearOf(manuel?.arrivee) ?? yearOf(dates?.ajout);
    if (!year) {
      sansDate += 1;
      continue;
    }
    const entry = byYear.get(year) ?? { annee: year, entres: 0, depense: 0 };
    entry.entres += 1;
    entry.depense += Number.isFinite(manuel?.prixPaye) ? manuel.prixPaye : 0;
    byYear.set(year, entry);
  }
  // S57 : une commande compte dans son année, même si rien n'est encore arrivé.
  for (const { date, montant } of orderSpending(items)) {
    const entry = byYear.get(yearOf(date)) ?? { annee: yearOf(date), entres: 0, depense: 0 };
    entry.depense += montant;
    byYear.set(entry.annee, entry);
  }
  let volumes = sansDate;
  let depenseCumulee = 0;
  const years = [...byYear.values()].sort((a, b) => a.annee - b.annee).map((entry) => {
    volumes += entry.entres;
    depenseCumulee += entry.depense;
    return { ...entry, depense: Math.round(entry.depense * 100) / 100, volumes, depenseCumulee: Math.round(depenseCumulee * 100) / 100 };
  });
  return { years, sansDate };
}

/**
 * Champs saisis à la main (S50), d'après la provenance : [{ champ, corriges, completes }], les plus fréquents d'abord.
 * corriges : une source avait donné une valeur, remplacée ; completes : aucune source ne l'avait donnée. Dit où les
 * sources se trompent ou se taisent.
 */
export function manualFields(items) {
  const counts = new Map();
  for (const { sources = [] } of items) {
    const given = new Set(sources.filter(({ nom }) => nom !== 'manuel').flatMap(({ champs }) => champs ?? []));
    for (const champ of new Set(sources.filter(({ nom }) => nom === 'manuel').flatMap(({ champs }) => champs ?? []))) {
      const entry = counts.get(champ) ?? { champ, corriges: 0, completes: 0 };
      entry[given.has(champ) ? 'corriges' : 'completes'] += 1;
      counts.set(champ, entry);
    }
  }
  return [...counts.values()].sort((a, b) => (b.corriges + b.completes) - (a.corriges + a.completes) || a.champ.localeCompare(b.champ, 'fr'));
}
