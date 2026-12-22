// Confiance dans une fiche, en clair (S53) : phrase de synthèse, désaccords à trancher, autres couvertures, notices.
// Partagé par la fiche, le Scanner et l'Entretien.

import { COMPARED, contradicts, disagreements, fieldState, otherCovers, trustSummary } from '../evidence.js';
import { distinctions } from '../triage.js';
import { countOf } from '../words.js';
import { sourcePhrase } from '../sources/index.js';
import { el } from './dom.js';

const LANGUAGES = { fr: 'français', en: 'anglais', de: 'allemand', es: 'espagnol', it: 'italien', ja: 'japonais', pt: 'portugais', nl: 'néerlandais' };

/** Valeur d'un champ comparé, telle qu'on la lit : « Zola, Hugo », « 503 p. », « français ». */
export function valueText(field, value) {
  if (Array.isArray(value)) return value.join(', ');
  if (field === 'pages') return `${value} p.`;
  if (field === 'langue') return LANGUAGES[value] ?? value;
  return String(value);
}

/** Valeurs distinctes d'un désaccord, avec toutes les sources de chacune : [{ valeur, sources: [nom] }]. */
export function groupedValues(field, values) {
  const groups = [];
  for (const { source, valeur } of values) {
    const same = groups.find((group) => !contradicts(field, group.valeur, valeur));
    if (same) same.sources.push(source);
    else groups.push({ valeur, sources: [source] });
  }
  return groups;
}

const enumerate = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names.at(-1)}` : names[0]);
const from = (sources) => enumerate(sources.map((name) => (name === 'manuel' ? 'votre fiche' : sourcePhrase(name))));

/** « Année : 2000 (la BnF) ou 1969 (Open Library) » : un désaccord en une phrase. */
export const disagreementText = ({ field, values }) => `${COMPARED[field]} : ${groupedValues(field, values)
  .map(({ valeur, sources }) => `${valueText(field, valeur)} (${from(sources)})`).join(' ou ')}`;

/**
 * Désaccords à trancher : une ligne par champ, un bouton par valeur ; la valeur de la fiche est marquée. onPick(field, valeur) ;
 * sans onPick (consultation), texte seul.
 */
export function disagreementList(item, onPick) {
  const list = disagreements(item);
  if (!list.length) return '';
  return el('ul', { className: 'trust-list' }, ...list.map(({ field, values }) => {
    if (!onPick) return el('li', {}, disagreementText({ field, values }));
    const labelId = `trust-${item.id ?? 'fiche'}-${field}`;
    return el('li', { role: 'group', 'aria-labelledby': labelId },
      el('span', { id: labelId, className: 'trust-field' }, COMPARED[field]),
      ...groupedValues(field, values).map(({ valeur, sources }, index) => el('button', {
        type: 'button', className: 'trust-value', onclick: () => onPick(field, valeur),
      },
      el('span', {}, `${index ? 'Prendre' : 'Garder'} ${valueText(field, valeur)}`), el('small', {}, from(sources)))));
  }));
}

/** Autres couvertures trouvées, à choisir d'un geste. onPick(adresse). Une image qui ne se charge pas se retire. */
export function coverChoices(item, onPick) {
  const covers = otherCovers(item);
  if (!covers.length || !onPick) return '';
  return el('div', {}, el('p', { className: 'note' }, item.meta.couvertureUrl ? (covers.length > 1 ? 'Autres couvertures trouvées :' : 'Autre couverture trouvée :') : 'Couverture à choisir :'), el('div', { className: 'cover-choices trust-covers' }, ...covers.map(({ source, valeur }) => {
    const button = el('button', { type: 'button', className: 'cover-choice', 'aria-label': `Prendre la couverture trouvée par ${sourcePhrase(source)}`, onclick: () => onPick(valeur) });
    const image = el('img', { src: valeur, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' });
    image.addEventListener('error', () => button.remove());
    button.append(image, el('small', {}, sourcePhrase(source).replace(/^l[ae] /, '')));
    return button;
  })));
}

/** « 5 champs confirmés par plusieurs sources, 1 d'une seule source, 1 en désaccord, 1 de votre main. » ; '' sans rien à dire. */
export function trustSentence(item) {
  const { confirme, source, desaccord, vous, deduit, inconnu } = trustSummary(item);
  const parts = [
    confirme && `${countOf(confirme, 'champ confirmé', 'champs confirmés')} par plusieurs sources`,
    source && `${countOf(source, 'champ')} d'une seule source`,
    desaccord && `${countOf(desaccord, 'champ')} en désaccord`,
    vous && `${countOf(vous, 'champ')} de votre main`,
    deduit && `${countOf(deduit, 'champ déduit', 'champs déduits')}`,
    inconnu && `${countOf(inconnu, 'champ')} d'origine inconnue`,
  ].filter(Boolean);
  return parts.length ? `${parts.join(', ')}.` : '';
}

/** Vos corrections, avec ce que disait la source : « Année : 1996, corrigé par vous (la BnF : 1995) ». */
export function correctionList(item) {
  const rows = Object.keys(COMPARED).filter((field) => fieldState(item, field) === 'corrige').map((field) => {
    const before = (item.preuves?.[field] ?? []).filter(({ source }) => source !== 'manuel');
    const said = before.map(({ source, valeur }) => `${sourcePhrase(source)} : ${valueText(field, valeur)}`).join(' ; ');
    return el('li', {}, `${COMPARED[field]} : ${valueText(field, item.meta[field] ?? '—')}, corrigé par vous${said ? ` (${said})` : ''}`);
  });
  return rows.length ? el('ul', { className: 'record-list' }, ...rows) : '';
}

/** Notices reçues pour un code, avec ce qui les distingue. onPick({ source, candidate }). */
export function noticeList(notices, onPick) {
  // Titre et tome sont déjà dans le nom de la notice : restent l'année, l'éditeur, la collection…
  const texts = distinctions(notices.map(({ candidate }) => ({ fields: { meta: { ...candidate.fields.meta, titre: null, tome: null } } })));
  return el('ul', { className: 'trust-notices' }, ...notices.map((notice, index) => {
    const { meta } = notice.candidate.fields;
    const name = [meta.titre, meta.tome && `tome ${meta.tome}`].filter(Boolean).join(', ');
    return el('li', {},
      el('div', {}, el('strong', {}, name), el('span', { className: 'note' }, ` ${[sourcePhrase(notice.source), texts[index]].filter(Boolean).join(' · ')}`)),
      el('button', { type: 'button', 'aria-label': `Prendre la notice « ${name} » de ${sourcePhrase(notice.source)}`, onclick: () => onPick(notice) }, 'Prendre'));
  }));
}
