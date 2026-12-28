// Ce que Wikidata dit d'une personne, d'un univers, d'une gamme ou d'une série (S152), sous le titre de leur page. Chargé après la page ;
// sans réponse, rien ne s'affiche. Toujours attribué.

import { nameHref } from '../names.js';
import { capitalize } from '../words.js';
import { el } from './dom.js';

const outside = (href, text) => el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
const year = (value) => (value < 0 ? `${-value} av. J.-C.` : String(value));

/** « 1929-2018 », « naissance en 1954 », « décès en 1937 » : le genre d'une personne ne se devine pas. */
export function lifeText({ naissance = null, mort = null }) {
  if (naissance !== null && mort !== null) return `${year(naissance)}-${year(mort)}`;
  if (naissance !== null) return `naissance en ${year(naissance)}`;
  return mort !== null ? `décès en ${year(mort)}` : '';
}

/** promise : les faits, ou null. universe : nom de l'univers écrit chez vous, s'il y a sa page. */
export function factsBlock(promise, { universe = null } = {}) {
  const node = el('div', { className: 'name-facts', hidden: true });
  promise.then((facts) => {
    if (!facts) return;
    const { description, pays = [], annee, auteurs = [], links = [], article, wikidata } = facts;
    const details = [lifeText(facts), pays.join(', '), annee && `première parution en ${annee}`, auteurs.length && `de ${auteurs.join(', ')}`].filter(Boolean);
    if (!description && !details.length && !links.length && !article) return;
    node.replaceChildren(
      description ? el('p', {}, `${capitalize(description)}.`) : '',
      details.length ? el('p', {}, `${capitalize(details.join(' · '))}.`) : '',
      universe ? el('p', {}, 'Univers : ', el('a', { href: nameHref('univers', universe) }, universe), '.') : '',
      el('p', { className: 'note' }, ...[article && ['Wikipédia', article], ...links.map(({ label, url }) => [label, url])].filter(Boolean).flatMap(([label, url]) => [outside(url, label), ' · ']),
        'd\'après ', outside(`https://www.wikidata.org/wiki/${wikidata}`, 'Wikidata')));
    node.hidden = false;
  }).catch(() => {}); // Wikidata injoignable : la page se passe de lui
  return node;
}
