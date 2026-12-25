// Trancher un désaccord (S117) : pour chaque champ, la valeur en place et ce qui la porte, les autres valeurs et leurs sources, ou une
// valeur saisie. Partagé par l'Entretien, la fiche et le Scanner. Fonctions pures.

import { COMPARED, MANUAL, disagreements, otherCovers, settleField } from './evidence.js';
import { parseNames } from './item-edit.js';
import { normalize } from './search.js';

export const COVER = 'couvertureUrl';
export const CHOICE_LABELS = { ...COMPARED, [COVER]: 'Couverture' };

const spell = (field, valeur) => (field === COVER ? String(valeur) : normalize([valeur].flat().join(', ')));
/** Même valeur, à la casse et aux accents près. Deux valeurs voisines (1968, 1969) restent deux choix : chacune à sa source. */
export const sameChoice = (field, a, b) => spell(field, a) === spell(field, b);

/** Valeurs distinctes, avec les sources de chacune : [{ valeur, sources: [nom] }]. */
export function groupedValues(field, values) {
  const groups = [];
  for (const { source, valeur } of values) {
    const same = groups.find((group) => sameChoice(field, group.valeur, valeur));
    if (!same) groups.push({ valeur, sources: [source] });
    else if (!same.sources.includes(source)) same.sources.push(source);
  }
  return groups;
}

/** Source qui a donné la valeur en place ; null si son origine n'a pas été notée (fiche ancienne). */
const giverOf = (item, field) => item.sources?.find(({ nom, champs }) => nom !== MANUAL && champs?.includes(field))?.nom ?? null;

/**
 * Ce qu'il y a à trancher : [{ field, options: [{ valeur, sources, confirme, enPlace }] }], la valeur en place d'abord. confirme :
 * sources qui la donnent aussi. Les couvertures ne s'ajoutent qu'à un désaccord, et jamais devant une photo prise par l'utilisateur.
 */
export function choicesOf(item) {
  const list = disagreements(item).map(({ field, values }) => ({
    field,
    options: [
      { valeur: item.meta[field], sources: [giverOf(item, field)].filter(Boolean), confirme: (item.sources ?? []).filter(({ accord }) => accord?.includes(field)).map(({ nom }) => nom), enPlace: true },
      ...groupedValues(field, values.slice(1)).map((option) => ({ ...option, confirme: [], enPlace: false })),
    ],
  }));
  const covers = otherCovers(item);
  if (list.length && covers.length && !item.manuel?.photoCouverture) {
    const current = item.meta[COVER];
    list.push({ field: COVER, options: [
      ...(current ? [{ valeur: current, sources: [giverOf(item, COVER)].filter(Boolean), confirme: [], enPlace: true }] : []),
      ...groupedValues(COVER, covers).map((option) => ({ ...option, confirme: [], enPlace: false })),
    ] });
  }
  return list;
}

/** Sources à qui l'on peut tout prendre : celles qui proposent au moins une autre valeur. */
export const proposersOf = (choices) => [...new Set(choices.flatMap(({ options }) => options.filter(({ enPlace }) => !enPlace).flatMap(({ sources }) => sources)))];

/** Choix tout prêts : ceux d'une source, là où elle propose autre chose ; la valeur en place ailleurs, et partout sans source. */
export const draftFrom = (choices, source = null) => Object.fromEntries(choices.flatMap(({ field, options }) => {
  const option = (source && options.find(({ enPlace, sources }) => !enPlace && sources.includes(source))) ?? options.find(({ enPlace }) => enPlace);
  return option ? [[field, { valeur: option.valeur }]] : [];
}));

/** Valeur saisie → valeur du champ. Lève une erreur lisible. */
export function parseChoice(field, text) {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim();
  const refuse = (why) => { throw new Error(`${CHOICE_LABELS[field]}\u00a0: ${why}`); };
  if (!value) refuse('écrivez une valeur, ou choisissez-en une autre.');
  if (field === 'auteurs') return parseNames(value).length ? parseNames(value) : refuse('écrivez au moins un nom.');
  if (!['annee', 'pages'].includes(field)) return value;
  return /^\d{1,5}$/.test(value) && Number(value) > 0 ? Number(value) : refuse('écrivez un nombre.');
}

/**
 * Réponses données : { champ: valeur }. draft : { champ: { valeur } ou { autre: texte } }. Sans réponse, un champ garde sa valeur en
 * place : tranché quand même avec tout (Entretien, fiche), laissé ouvert sinon (Scanner). Une couverture gardée ne s'écrit pas.
 */
export function answersOf(choices, draft, { tout = true } = {}) {
  const answers = {};
  for (const { field, options } of choices) {
    const kept = options.find(({ enPlace }) => enPlace)?.valeur;
    const given = draft[field];
    if (!given && (!tout || field === COVER)) continue;
    const valeur = given ? ('autre' in given ? parseChoice(field, given.autre) : given.valeur) : kept;
    if (field === COVER && valeur === kept) continue;
    answers[field] = valeur;
  }
  return answers;
}
export const settleAll = (item, answers, date) => Object.entries(answers).reduce((next, [field, valeur]) => settleField(next, field, valeur, date), item);

/** Sources qui ont servi à la fiche, et pour quels champs comparés : [{ nom, champs }] ; nom null : origine non notée. */
export function usedSources(item) {
  const fields = Object.keys(CHOICE_LABELS).filter((field) => { const value = item.meta[field]; return value != null && value !== '' && !(Array.isArray(value) && !value.length); });
  const used = new Map();
  for (const field of fields) {
    const manual = item.sources?.some(({ nom, champs }) => nom === MANUAL && champs?.includes(field));
    const nom = manual ? MANUAL : giverOf(item, field);
    used.set(nom, [...(used.get(nom) ?? []), field]);
  }
  return [...used].map(([nom, champs]) => ({ nom, champs })).sort((a, b) => (a.nom === null) - (b.nom === null));
}
