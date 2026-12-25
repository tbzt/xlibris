// Trancher un désaccord (S117) : la même présentation dans l'Entretien, la fiche et le Scanner.

import { CHOICE_LABELS, COVER, answersOf, choicesOf, draftFrom, proposersOf, sameChoice, usedSources } from '../choices.js';
import { MANUAL } from '../evidence.js';
import { SOURCE_LABELS, sourcePhrase } from '../sources/index.js';
import { el } from './dom.js';
import { enumerate, valueText } from './trust-view.js';

const NUMBERS = ['annee', 'pages'];
const HINTS = { auteurs: 'séparés par des virgules', langue: 'code à deux lettres : fr, en…' };

/** « la BnF, confirmé par Google Books » ; « origine non notée » pour une fiche d'avant la mémoire des sources. */
function bearers({ sources, confirme, enPlace }) {
  const names = sources.length ? enumerate(sources.map(sourcePhrase)) : enPlace ? 'origine non notée' : '';
  return [names, confirme.length && `confirmé par ${enumerate(confirme.map(sourcePhrase))}`].filter(Boolean).join(', ');
}

/** Ce qui a servi à la fiche : une ligne par source, avec les champs qu'elle a donnés. */
const origins = (item) => el('div', { className: 'choice-origins' }, el('p', {}, 'Votre fiche vient de\u00a0:'),
  el('ul', {}, ...usedSources(item).map(({ nom, champs }) => el('li', {}, el('strong', {}, nom === null ? 'Origine non notée' : nom === MANUAL ? 'Vous' : SOURCE_LABELS[nom] ?? nom),
    ` ${champs.map((field) => CHOICE_LABELS[field].toLowerCase()).join(', ')}`))));

/**
 * draft : réponses en cours ({ champ: { valeur } ou { autre } }), modifié sur place, pour survivre à un redessin. tout : un champ sans
 * réponse garde et confirme sa valeur en place. onChange(id) : un choix a changé, id de l'élément touché ; pas pendant une saisie.
 * Retour : null sans désaccord, sinon { node, read } ; read() rend { champ: valeur } ou lève une erreur, le champ fautif au focus.
 */
export function choiceBoard(item, { prefix, draft = {}, tout = true, source = true, onChange } = {}) {
  const choices = choicesOf(item);
  if (!choices.length) return null;
  const rows = new Map();

  /** Remet boutons et saisies d'accord avec draft. */
  function show() {
    for (const [field, { radios, other, input }] of rows) {
      const given = draft[field];
      for (const { radio, option } of radios) radio.checked = given ? 'valeur' in given && sameChoice(field, given.valeur, option.valeur) : option.enPlace;
      if (!other) continue;
      other.checked = Boolean(given && 'autre' in given);
      input.hidden = !other.checked; // la case n'apparaît que si l'on en a besoin
      if (other.checked && input.value !== given.autre) input.value = given.autre;
    }
  }
  const choose = (field, answer, id) => { draft[field] = answer; show(); onChange?.(id); };

  const fields = choices.map(({ field, options }) => {
    const name = `${prefix}-${field}`;
    const cover = field === COVER;
    const radios = options.map((option, index) => {
      const id = `${name}-${index}`;
      const radio = el('input', { type: 'radio', id, name });
      radio.addEventListener('click', () => choose(field, { valeur: option.valeur }, id)); // aussi sur la valeur déjà cochée : la garder est un choix
      const line = el('div', { className: 'choice-option' }, radio, el('label', { htmlFor: id },
        cover ? '' : el('span', { className: 'choice-value' }, valueText(field, option.valeur)),
        el('span', { className: 'choice-from' }, option.enPlace ? el('b', {}, 'En place') : '', option.enPlace ? ' · ' : '', bearers(option))));
      if (cover) {
        const image = el('img', { src: option.valeur, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' });
        image.addEventListener('error', () => { if (option.enPlace) image.remove(); else if (!radio.checked) line.remove(); });
        line.querySelector('label').prepend(image);
      }
      return { radio, option, line };
    });
    if (cover) {
      rows.set(field, { radios });
      return el('fieldset', { className: 'choice-field' }, el('legend', {}, CHOICE_LABELS[field]), el('div', { className: 'choice-covers' }, ...radios.map(({ line }) => line)));
    }
    const id = `${name}-autre`;
    const other = el('input', { type: 'radio', id, name });
    const input = el('input', { type: 'text', id: `${id}-valeur`, autocomplete: 'off', 'aria-label': `${CHOICE_LABELS[field]}, autre valeur`, placeholder: HINTS[field] ?? '', ...(NUMBERS.includes(field) ? { inputMode: 'numeric' } : {}) });
    other.addEventListener('click', () => { draft[field] = { autre: input.value }; show(); input.focus(); });
    input.addEventListener('input', () => { draft[field] = { autre: input.value }; show(); });
    rows.set(field, { radios, other, input });
    return el('fieldset', { className: 'choice-field' }, el('legend', {}, CHOICE_LABELS[field]), ...radios.map(({ line }) => line),
      el('div', { className: 'choice-option is-other' }, other, el('label', { htmlFor: id }, 'Autre valeur'), input));
  });

  const proposers = proposersOf(choices);
  const take = (from) => {
    for (const field of rows.keys()) delete draft[field];
    Object.assign(draft, draftFrom(choices, from));
    show();
    onChange?.(from ? `${prefix}-tout-${from}` : `${prefix}-tout`);
  };
  const quick = choices.length > 1 ? el('div', { className: 'choice-quick', role: 'group', 'aria-labelledby': `${prefix}-tout-prendre` },
    el('span', { id: `${prefix}-tout-prendre` }, 'Tout prendre\u00a0:'),
    el('button', { type: 'button', id: `${prefix}-tout`, onclick: () => take(null) }, 'En place'),
    ...proposers.map((name) => el('button', { type: 'button', id: `${prefix}-tout-${name}`, onclick: () => take(name) }, SOURCE_LABELS[name] ?? name))) : '';
  const node = el('div', { className: 'choice-board' }, source ? origins(item) : '', quick, ...fields);
  show();
  return {
    node,
    read() {
      for (const choice of choices) { // champ par champ, pour montrer celui qui bloque
        try {
          answersOf([choice], draft, { tout });
        } catch (error) {
          rows.get(choice.field).input?.focus();
          throw error;
        }
      }
      return answersOf(choices, draft, { tout });
    },
  };
}
