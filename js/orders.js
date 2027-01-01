// Commandes en attente (S57) : précommandes et financements participatifs, payés mais pas encore arrivés. Fonctions pures.
//
// possession: 'attendu' ; commande: { lien, campagne, montant (€, pour toute la commande), commandeLe, livraison (AAAA-MM),
// recu (jour d'arrivée) } — section commune du volume. Une campagne apporte souvent plusieurs objets : chacun a son volume,
// réunis par le nom de la campagne ; ses informations sont les mêmes partout et son montant n'est compté qu'une fois.
// Arrivé, le volume devient possédé et garde sa commande (recu) : on sait d'où il vient, et ce que la campagne a coûté.

import { closeBorrow } from './borrow.js';
import { normalize } from './search.js';
import { resumeOf } from './summary.js';

const isDay = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isMonth = (value) => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
const isWebUrl = (value) => {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};
const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
const withoutEmpty = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => value != null && value !== ''));
const cents = (amount) => Math.round(amount * 100) / 100;

export const isAwaited = ({ possession }) => possession === 'attendu';

/** Erreurs de la section commande (pour validateItem). */
export function orderErrors(commande) {
  if (commande == null) return [];
  if (typeof commande !== 'object' || Array.isArray(commande)) return ['commande invalide'];
  const errors = [];
  if (commande.lien != null && !isWebUrl(commande.lien)) errors.push('commande : le lien doit commencer par https://');
  if (commande.campagne != null && typeof commande.campagne !== 'string') errors.push('commande : nom de souscription illisible');
  if (commande.montant != null && !(Number.isFinite(commande.montant) && commande.montant >= 0)) errors.push('commande : montant illisible (un nombre, par exemple 90)');
  if (commande.livraison != null && !isMonth(commande.livraison)) errors.push('commande : mois de livraison illisible (par exemple 03/2027)');
  for (const field of ['commandeLe', 'recu']) if (commande[field] != null && !isDay(commande[field])) errors.push('commande : date illisible');
  return errors;
}

/** « 2027-03 », « 03/2027 », « mars 2027 » → 2027-03 ; null si vide ; le texte tel quel s'il est illisible (refusé ensuite). */
export function parseMonth(text) {
  const value = clean(text);
  if (!value) return null;
  const year = value.match(/\b\d{4}\b/)?.[0];
  const rest = normalize(value.replace(year ?? '', '')).replace(/[^\p{L}\d]+/gu, '');
  const names = Array.from({ length: 12 }, (_, month) => normalize(new Date(2000, month, 1).toLocaleDateString('fr', { month: 'long' })));
  const month = /^\d{1,2}$/.test(rest) ? Number(rest) : names.indexOf(rest) + 1;
  return year && month >= 1 && month <= 12 ? `${year}-${String(month).padStart(2, '0')}` : value;
}

/** '2027-03' → « mars 2027 ». */
export const monthText = (month) => new Date(`${month}-15T12:00:00`).toLocaleDateString('fr', { month: 'long', year: 'numeric' });

/** Le mois annoncé est-il passé, sans que l'objet soit arrivé ? */
export const isLate = (item, today) => isAwaited(item) && Boolean(item.commande?.livraison) && item.commande.livraison < today.slice(0, 7);

/** « prévu en mars 2027 », « annoncé pour mars 2026, en retard » ; '' sans date annoncée. */
export function deliveryText(item, today) {
  const { livraison } = item.commande ?? {};
  if (!livraison) return '';
  return isLate(item, today) ? `annoncé pour ${monthText(livraison)}, en retard` : `prévu en ${monthText(livraison)}`;
}

/** Valeurs d'un formulaire (textes) → section commande ; lève une erreur lisible. */
export function readOrder({ lien, campagne, montant, commandeLe, livraison }) {
  const amount = clean(montant).replace(/\s*€$/, '').replace(/\s/g, '').replace(',', '.');
  const commande = withoutEmpty({ lien: clean(lien), campagne: clean(campagne), montant: amount ? Number(amount) : null, commandeLe: commandeLe || null, livraison: parseMonth(livraison) });
  const [error] = orderErrors(commande);
  if (error) throw new Error(`${error.replace(/^commande : /, '').replace(/^./, (letter) => letter.toUpperCase())}.`);
  return commande;
}

/**
 * Volume commandé, pas encore arrivé. Le souhait et l'emprunt n'ont plus d'objet. commandeLe : aujourd'hui s'il n'est pas
 * précisé ; donné vide, la commande reste sans date (S86). Lève une erreur lisible.
 */
export function placeOrder(item, details, today) {
  const { souhait, emprunt, commande, ...rest } = item;
  return { ...rest, ...closeBorrow(item, today), possession: 'attendu', commande: readOrder({ ...details, commandeLe: details.commandeLe ?? today }) };
}

const campaignKey = ({ id, commande }) => (commande?.campagne ? normalize(commande.campagne) : `#${id}`);

/** Volumes de la même campagne (celui-ci compris), arrivés ou non. */
export const campaignMembers = (items, item) => items.filter((other) => other.commande && (other.id === item.id || campaignKey(other) === campaignKey(item)));

/** Autres volumes de la campagne à remettre d'accord avec commande (lien, montant, dates) ; chacun garde son jour d'arrivée. */
export function alignCampaign(others, commande) {
  return others.map((other) => ({ ...other, commande: { ...commande, ...(other.commande.recu ? { recu: other.commande.recu } : {}) } }))
    .filter((other, index) => JSON.stringify(withoutEmpty(other.commande)) !== JSON.stringify(withoutEmpty(others[index].commande)));
}

/** Noms des campagnes en cours, la commande la plus récente d'abord. */
export function knownCampaigns(items) {
  const awaited = items.filter((item) => isAwaited(item) && item.commande?.campagne)
    .sort((a, b) => (b.commande.commandeLe ?? '').localeCompare(a.commande.commandeLe ?? ''));
  return [...new Map(awaited.map((item) => [campaignKey(item), item.commande])).values()];
}

/**
 * C'est arrivé : possédé, acheté le jour de la commande (la dépense reste dans son année) ; sans jour de commande connu, seul
 * celui de l'arrivée (recu) est noté, l'achat reste sans date (S86). alone : seul objet de la commande,
 * le montant devient alors son prix payé. Un prix déjà saisi n'est pas remplacé.
 */
export function receiveOrder(item, today, { alone = false } = {}) {
  if (!isAwaited(item)) throw new Error('Ce volume n\'est pas attendu.');
  const { commande = {}, ...rest } = item;
  const manuel = { ...item.manuel };
  if (!manuel.dateAchat && commande.commandeLe) manuel.dateAchat = commande.commandeLe;
  if (alone && commande.montant != null && manuel.prixPaye == null) manuel.prixPaye = commande.montant;
  return { ...rest, possession: 'possede', ...(Object.keys(manuel).length || item.manuel ? { manuel } : {}), commande: { ...commande, recu: today } };
}

/** Sources dont l'image est la bannière de la campagne, pas la couverture de l'objet. */
export const CAMPAIGN_SOURCES = ['gameontabletop', 'ulule', 'kickstarter', 'gamefound'];

/**
 * Objet attendu, arrivé et scanné : la notice trouvée (volume sans id) complète la fiche. Rien de ce qui est déjà rempli
 * n'est remplacé, sauf la bannière de la campagne par la vraie couverture.
 */
export function receiveWith(item, notice, today, options) {
  const banner = (item.sources ?? []).some(({ nom, champs }) => CAMPAIGN_SOURCES.includes(nom) && champs?.includes('couvertureUrl'));
  const empty = (value) => value == null || value === '' || (Array.isArray(value) && !value.length);
  const taken = (known, given) => Object.entries(given ?? {}).filter(([field, value]) => !empty(value)
    && (empty(known?.[field]) || (field === 'couvertureUrl' && banner))).map(([field]) => field);
  const metaFields = taken(item.meta, notice.meta);
  const idFields = taken(item.ids, notice.ids);
  const pick = (object, fields) => Object.fromEntries(fields.map((field) => [field, object[field]]));
  const resume = notice.resume && !resumeOf(item) ? notice.resume : null;
  const added = new Set([...metaFields, ...idFields, ...(resume ? ['resume'] : [])]);
  const sources = (item.sources ?? []).map((entry) => (added.has('couvertureUrl') && CAMPAIGN_SOURCES.includes(entry.nom)
    ? { ...entry, champs: entry.champs.filter((field) => field !== 'couvertureUrl') } : entry));
  for (const { nom, date, champs = [], ...rest } of notice.sources ?? []) {
    const given = champs.filter((field) => added.has(field));
    if (!given.length) continue;
    const index = sources.findIndex((entry) => entry.nom === nom);
    if (index >= 0) sources[index] = { ...sources[index], date, champs: [...new Set([...(sources[index].champs ?? []), ...given])] };
    else sources.push({ nom, date, champs: given, ...rest });
  }
  const next = { ...item, meta: { ...item.meta, ...pick(notice.meta ?? {}, metaFields) }, ids: { ...item.ids, ...pick(notice.ids ?? {}, idFields) }, sources };
  if (added.has('couvertureUrl') && next.dos?.couleur) {
    const { couleur, ...dos } = next.dos;
    next.dos = dos;
  }
  if (resume) next.resume = resume;
  return receiveOrder(next, today, options);
}

/** Campagnes : [{ montant, commandeLe, volumes }], une par campagne (ou par commande sans nom). */
function campaigns(items) {
  const groups = new Map();
  for (const item of items) if (item.commande) groups.set(campaignKey(item), [...(groups.get(campaignKey(item)) ?? []), item]);
  return [...groups.values()].map((volumes) => ({
    volumes,
    montant: volumes.find(({ commande }) => commande.montant != null)?.commande.montant ?? null,
    commandeLe: volumes.find(({ commande }) => commande.commandeLe)?.commande.commandeLe ?? null,
  }));
}

/** Ce qui est attendu : { objets, commandes, engage (€ des commandes dont il reste un objet à recevoir), sansMontant }. */
export function awaitedSummary(items) {
  const open = campaigns(items).filter(({ volumes }) => volumes.some(isAwaited));
  return {
    objets: items.filter(isAwaited).length,
    commandes: open.length,
    engage: cents(open.reduce((sum, { montant }) => sum + (montant ?? 0), 0)),
    sansMontant: open.filter(({ montant }) => montant == null).length,
  };
}

/**
 * Dépenses des commandes que les prix payés ne disent pas encore : [{ date, montant }]. Le montant d'une campagne moins les
 * prix saisis sur ses volumes ; rien si chacun a le sien.
 */
export function orderSpending(items) {
  return campaigns(items).flatMap(({ volumes, montant, commandeLe }) => {
    if (montant == null || !commandeLe || volumes.every(({ manuel }) => Number.isFinite(manuel?.prixPaye))) return [];
    const left = cents(montant - volumes.reduce((sum, { manuel }) => sum + (manuel?.prixPaye ?? 0), 0));
    return left > 0 ? [{ date: commandeLe, montant: left }] : [];
  });
}
