// Pages gardées par les fiches (S153) : relire la page d'un site dont l'adresse est déjà là, et ranger ce qu'elle dit. Fonctions pures.
//
// Philibert, Black Book, SensCritique et Letterboxd (S176) se relisent par le relais, à la suite, quand on le demande dans la Collation (js/background-search.js). Le GRoG, jamais
// à la suite : chaque page y est ouverte, et envoyée d'un geste sur le favori (js/ui/page-session.js).
// Contributeurs : ajoutés. Champs vides : « À valider ». Rien de rempli n'est remplacé. recherches.page : jour de la dernière lecture ; recherches.grog : celle du GRoG avec ses rôles (S186).

import { completionFor, markSearched, withFinding } from './completion.js';
import { addRoles, isOwnField } from './recheck.js';
import { normalize } from './search.js';

const SHOPS = { 'shop.black-book-editions.fr': /^\/produit\//, 'www.philibertnet.com': /^\/fr\/.+\.html$/,
  'www.senscritique.com': /^\/(?:film|serie|livre|bd|jeuvideo|album)\/[^/]+\/\d+$/, 'letterboxd.com': /^\/film\/[a-z0-9-]+\/$/ }; // S176, comme worker/relay.js
const urlOf = (text) => { try { return new URL(text); } catch { return null; } };

export const isGrogPage = (text) => { const url = urlOf(text); return url?.protocol === 'https:' && url.hostname === 'www.legrog.org'; };
/** Adresse de la page d'une fiche (boutique, SensCritique, Letterboxd), telle que le relais l'admet ; null sinon. */
export function shopPageOf({ ids }) {
  const url = urlOf(ids?.pageUrl);
  return url && SHOPS[url.hostname]?.test(url.pathname) ? `https://${url.hostname}${url.pathname}` : null;
}

const readSince = (item, since) => (item.recherches?.page ?? '') >= since;
/** Pages de boutique jamais relues : ce que le bouton propose. */
export const toReadFirst = (items) => items.filter((item) => shopPageOf(item) && !item.recherches?.page);
/** Celles qui restent, depuis le jour où la lecture a été lancée (rien si elle ne l'est pas). */
export const toReadPages = (items, since) => (since ? items.filter((item) => shopPageOf(item) && !readSince(item, since)) : []);
export function pagesProgress(items, since) {
  const all = items.filter(shopPageOf);
  return { total: all.length, faites: all.filter((item) => readSince(item, since)).length };
}

/** Dernier jour où une page du GRoG a pu être lue sans ses rôles : couverture, graphisme et maquette ne sont gardés que depuis S184. */
const ROLES_UNREAD = '2027-01-01';
const names = ({ meta }, role) => Boolean(meta.contributions?.some((entry) => entry.role === role));
/**
 * Fiches du GRoG dont la page a été lue avant S184 et qui ne disent pas la maquette (S186) ; d'abord celles sans illustration de couverture.
 * Une page relue ne revient pas, même si elle ne nomme personne (recherches.grog) ; des contributions corrigées à la main ne sont pas redemandées.
 */
export function toCopyAgain(items) {
  const left = items.filter((item) => isGrogPage(item.ids?.pageUrl) && !item.recherches?.grog && !names(item, 'maquettiste') && !isOwnField(item, 'contributions')
    && item.sources?.some(({ nom, date }) => nom === 'grog' && !(date > ROLES_UNREAD)));
  return [...left.filter((item) => !names(item, 'couverture')), ...left.filter((item) => names(item, 'couverture'))];
}

const pathOf = (text) => { const url = urlOf(text); return url && `${url.hostname}${url.pathname.replace(/\/+$/, '')}`.toLowerCase(); };
const words = (text) => new Set(normalize(text ?? '').split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2));
const SMALL = new Set(['les', 'des', 'une', 'aux', 'sur', 'par', 'pour', 'dans', 'avec', 'the', 'and', 'tome', 'livre', 'edition']);
/** Ce qui distingue un titre : ni petits mots, ni le nom de la gamme ou de la série, que tous leurs volumes portent ; sauf s'il ne reste rien. */
function ownWords({ titre, serie, gamme }) {
  const all = [...words(titre)].filter((word) => !SMALL.has(word));
  const shared = words([serie, gamme].filter(Boolean).join(' '));
  const own = all.filter((word) => !shared.has(word));
  return own.length ? own : all;
}
const addressesOf = (page, url) => [page.fields.ids?.pageUrl, url].map(pathOf).filter(Boolean);
const sameCode = (item, page) => ['isbn', 'ean'].some((code) => page.fields.ids?.[code] && page.fields.ids[code] === item.ids?.[code]);

/** La page parle-t-elle de cette fiche ? Même adresse ou même code ; à défaut un mot du titre, si vous avez ouvert la page depuis la fiche. */
export function speaksOf(item, page, url, { loose = false } = {}) {
  if (sameCode(item, page) || (item.ids?.pageUrl && addressesOf(page, url).includes(pathOf(item.ids.pageUrl)))) return true;
  const theirs = words(page.fields.meta.titre);
  return loose && ownWords(item.meta).some((word) => theirs.has(word));
}
/** La fiche d'une page reçue : celle qu'on attend si elle convient, sinon une autre qui a cette adresse ou ce code ; null sans fiche. */
export const itemForPage = (items, page, url, expected = null) => [expected, ...items].find((item) => item && speaksOf(item, page, url)) ?? null;

/** Range la page dans la fiche. page : candidat de productpage.js, { source, fields }. */
export function readInto(item, page, date, { refused = () => false } = {}) {
  const { source, fields } = page;
  let next = addRoles(item, source, fields.meta.contributions, date);
  const address = fields.ids?.pageUrl;
  if (!item.ids?.pageUrl && address) {
    const entries = next.sources ?? [];
    const known = entries.some(({ nom }) => nom === source);
    next = { ...next, ids: { ...next.ids, pageUrl: address },
      sources: (known ? entries : [...entries, { nom: source, date, champs: [] }]).map((entry) => (entry.nom === source ? { ...entry, champs: [...new Set([...(entry.champs ?? []), 'pageUrl'])] } : entry)) };
  }
  const completion = completionFor(next, { [source]: [page] }, date);
  if (completion.status === 'found') {
    const { champs = {}, sources = [] } = next.trouve ?? {};
    const fresh = Object.fromEntries(Object.entries(completion.fields).filter(([field, value]) => !(field in champs) && !refused(field, value))); // une réponse qui attend déjà reste
    const credit = completion.sources.map((entry) => ({ ...entry, champs: entry.champs.filter((field) => field in fresh) })).filter((entry) => entry.champs.length);
    if (credit.length) {
      const others = sources.filter(({ nom }) => nom !== source);
      const before = sources.find(({ nom }) => nom === source)?.champs ?? [];
      next = withFinding(next, { fields: { ...champs, ...fresh }, sources: [...others, ...credit.map((entry) => (entry.nom === source ? { ...entry, champs: [...before, ...entry.champs] } : entry))] }, date);
    }
  }
  return markSearched(source === 'grog' ? markSearched(next, 'grog', date) : next, 'page', date);
}

/** Ce que la lecture a changé, en une phrase. */
export function gainText(before, after) {
  const people = (after.meta.contributions?.length ?? 0) - (before.meta.contributions?.length ?? 0);
  const fields = Object.keys(after.trouve?.champs ?? {}).length - Object.keys(before.trouve?.champs ?? {}).length;
  const said = [people > 0 && `${people} nom${people > 1 ? 's' : ''} noté${people > 1 ? 's' : ''}`, fields > 0 && `${fields} champ${fields > 1 ? 's' : ''} à valider`].filter(Boolean);
  return said.length ? said.join(', ') : 'rien de nouveau';
}
