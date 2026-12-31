// La question que pose une carte de l'Entretien (S133) : une vraie phrase, avec les réponses possibles quand elles sont courtes. Pures.

import { isMusicType, rayonOfType } from './catalog.js';
import { choicesOf } from './choices.js';
import { FIELD_LABELS, missingFields } from './completion.js';
import { isSingleGenre } from './piles.js';

const SHORT = 14; // au-delà, les réponses se lisent mieux dans la carte que dans la question
const RIGHT = {
  titre: 'Est-ce le bon titre', auteurs: 'Est-ce le bon nom', editeur: 'Est-ce le bon éditeur', collection: 'Est-ce la bonne collection', annee: 'Est-ce la bonne année', pages: 'Est-ce le bon nombre de pages',
  genre: 'Est-ce le bon genre', styles: 'Sont-ce les bons styles', forme: 'Est-ce la bonne forme', serie: 'Est-ce la bonne série', tome: 'Est-ce le bon tome', gamme: 'Est-ce la bonne gamme', couvertureUrl: 'Est-ce la bonne couverture', langue: 'Est-ce la bonne langue',
};
const WHICH = {
  titre: 'Quel titre', editeur: 'Quel éditeur', annee: 'Quelle année', pages: 'Combien de pages', genre: 'Quel genre', serie: 'Quelle série', tome: 'Quel tome', gamme: 'Quelle gamme', couvertureUrl: 'Quelle couverture', langue: 'Quelle langue',
  isbn: 'Quel ISBN', ean: 'Quel code-barres',
};
/** « Qui l'a écrit », « De qui est ce disque », selon ce que c'est. */
const who = ({ type }) => (isMusicType(type) ? 'De qui est ce disque' : rayonOfType(type) === 'films' ? 'De qui est ce film' : ['jeu', 'jeuvideo'].includes(type) ? 'Qui l\'a créé' : 'Qui l\'a écrit');
const which = (field, item) => (field === 'auteurs' ? who(item) : WHICH[field]);
const ask = (text) => `${text}\u00a0?`;

/** Deux valeurs courtes tiennent dans la question : « Quelle année, 1988 ou 1992 ? » */
function between({ field, options }, item) {
  const values = options.map(({ valeur }) => String(valeur ?? ''));
  const start = which(field, item) ?? 'Laquelle';
  return ask(values.length === 2 && field !== 'langue' && field !== 'couvertureUrl' && values.every((value) => value && value.length <= SHORT) ? `${start}, ${values[0]} ou ${values[1]}` : start);
}

/** Titre de la carte : une question précise s'il n'y a qu'un point à trancher, sinon ce qui l'attend en un mot. */
export function questionOf(card) {
  const { item, lignes, champs, doublon, versions } = card;
  if (card.seul && !versions && !lignes.length && !card.problemes.length && !doublon && !card.envie) return 'Tout est-il juste\u00a0?'; // S173
  if (versions) return 'Deux versions\u00a0: laquelle garder\u00a0?';
  if (isSingleGenre(card)) return 'Quel genre\u00a0?';
  if (card.envie) return 'Encore une envie\u00a0?';
  const conflicts = lignes.filter(({ sorte }) => sorte === 'desaccord');
  const found = lignes.filter(({ sorte }) => sorte === 'trouve' || sorte === 'local');
  if (doublon && !found.length && !conflicts.length && !champs.length) return 'Un doublon\u00a0?';
  if (found.length) {
    const fields = found[0].proposal?.champs ?? [found[0].field];
    return found.length === 1 && !conflicts.length && !champs.length && fields.length === 1 && RIGHT[fields[0]] ? ask(RIGHT[fields[0]]) : 'Est-ce juste\u00a0?';
  }
  if (conflicts.length === 1) {
    const choice = choicesOf(item).find(({ field }) => field === conflicts[0].conflict.field);
    if (choice) return between(choice, item);
  }
  if (conflicts.length) return 'Qui dit vrai\u00a0?';
  if (champs.length === 1 && which(champs[0], item)) return ask(which(champs[0], item));
  if (!champs.length && lignes.some(({ sorte }) => sorte === 'autre')) return 'Est-ce le bon ouvrage\u00a0?';
  return champs.length ? 'Que manque-t-il\u00a0?' : 'À regarder';
}

const MARK_LABELS = { ...FIELD_LABELS, collection: 'collection', auteurs: 'auteur', titre: 'titre', isbn: 'ISBN', ean: 'code-barres', forme: 'forme' };
const labelOf = (field) => MARK_LABELS[field] ?? field;
const filled = (value) => [value].flat().some((part) => part != null && part !== '');
const short = (value) => { const text = [value].flat().join(', '); return text && text.length <= 24 && !/^https?:/.test(text) ? text : ''; };

/**
 * La marque d'un volume dans sa pile (S137), signet du Rayonnage ou correction en marge du Classique : { signet, marge, detail, field, faux }.
 * signet : un mot ; marge : la correction elle-même, si elle est courte ; faux : la valeur en place est mise en doute (elle se barre), sinon elle
 * manque. sourceName(nom) : nom lisible d'une source. rows de « À chercher » : le volume seul.
 */
export function markOf(card, sourceName = (name) => name) {
  const { item, lignes = [], champs = [], doublon, versions } = card;
  const mark = (signet, marge, detail, field = null, faux = false) => ({ signet, marge: marge || signet, detail, field, faux });
  if (versions) return mark('2 versions', '', 'modifié sur deux appareils');
  if (card.envie) return mark(ask('envie'), '', 'n\'a sans doute plus lieu d\'être');
  const conflict = lignes.find(({ sorte }) => sorte === 'desaccord');
  const found = lignes.find(({ sorte }) => sorte === 'trouve' || sorte === 'local');
  if (found) {
    const field = found.field ?? found.proposal?.champs?.[0] ?? (found.proposal?.kind === 'genre' ? 'genre' : null);
    const value = short(found.value ?? found.proposal?.genre ?? '');
    const from = found.sorte === 'trouve' && found.sources?.length ? `d'après ${found.sources.map(sourceName).join(', ')}` : 'd\'après vos volumes';
    return mark(field ? ask(labelOf(field)) : 'à voir', value, field ? `${labelOf(field)}, ${from}` : from, field, Boolean(field) && filled(item.meta[field]));
  }
  if (conflict) {
    const { field } = conflict.conflict;
    const options = choicesOf(item).find((choice) => choice.field === field)?.options ?? [];
    const values = options.map(({ valeur }) => short(valeur));
    const names = [...new Set(options.flatMap(({ sources }) => sources))].map(sourceName);
    return mark(ask(labelOf(field)), values.length === 2 && values.every(Boolean) ? ask(values.join(' ou ')) : '', names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names.at(-1)} diffèrent` : 'les sources diffèrent', field, true);
  }
  if (doublon) return mark(ask('doublon'), '', `${doublon.items.length} fiches semblables`);
  if (lignes.some(({ sorte }) => sorte === 'autre')) return mark(ask('ouvrage'), ask('autre ouvrage'), 'le code en désigne un autre', 'titre', true);
  const fields = champs.length ? champs : missingFields(item);
  if (!fields.length) return mark('à préciser', '', 'à préciser');
  const wrong = champs.length > 0 && filled(item.meta[fields[0]] ?? item.ids?.[fields[0]]);
  return mark(wrong ? ask(labelOf(fields[0])) : labelOf(fields[0]), '', fields.length > 1 ? `et ${fields.length - 1} autre${fields.length > 2 ? 's' : ''} à remplir` : wrong ? 'à vérifier' : 'à remplir', fields[0], wrong);
}
