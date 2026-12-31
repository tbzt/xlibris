// Un lot de souscription (S179) : ce qu'une contrepartie contient, un volume par ligne, et le prix du lot partagé. Fonctions pures.

import { CAMPAIGN_SOURCES } from './orders.js';
import { normalize } from './search.js';

const MAX_TOMES = 60;
const NUMBERS = { deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6 };
const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
const upper = (text) => text.replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Ce qui accompagne les volumes sans en être : proposé, mais pas coché. */
const EXTRA = /(?<!\p{L})(?:d[ée]s|posters?|affiches?|cartes?|playmats?|tapis|jetons?|tokens?|figurines?|marque-pages?|signets?|ex-libris|goodies|badges?|autocollants?|stickers?|t-shirts?|tote bags?|sacs?|mugs?|pdf|num[ée]riques?|epub|fiches? de personnages?|frais|livraison|port|remerciements?|votre nom|d[ée]dicaces?|booster|soutien libre|acc[èe]s aux options)(?!\p{L})/iu;

const OBJECT = /^(?:livre d[eu]|livret|[ée]cran|bo[îi]te|coffret|kit|manuel|guide|booster|playmat|jeu)(?!\p{L})/iu; // la nature de l'objet, pas un titre

/** Le jeu ou la série derrière le nom d'une campagne : « Thorgal, le jeu de rôle » → « Thorgal ». À corriger s'il le faut. */
export const nameInCampaign = (campagne) => clean(clean(campagne).replace(/\s*[,:–-]?\s*(?:le|un) jeu de (?:r[ôo]le|soci[ée]t[ée]|plateau)\b.*$/iu, '').replace(/\s*[-–:]\s*(?:souscription|pr[ée]commande|financement participatif|campagne)\b.*$/iu, ''));

/** « 1 à 4 », « 1-4 », « 1, 2 et 5 » → numéros ; null si ce n'en est pas. */
function numbersIn(text) {
  const range = text.match(/^(\d{1,3})\s*(?:à|a|au|-|–)\s*(?:t(?:ome)?\.?\s*)?(\d{1,3})$/i);
  if (range) {
    const [from, to] = [Number(range[1]), Number(range[2])];
    return to > from && to - from < MAX_TOMES ? Array.from({ length: to - from + 1 }, (_, index) => from + index) : null;
  }
  const list = text.split(/\s*(?:,|&|\+|\bet\b)\s*/i);
  return list.every((part) => /^\d{1,3}$/.test(part)) ? list.map(Number) : null;
}
const TOMES = '(?:tomes?|volumes?|vol\\.?|t\\.?(?=\\s*\\d))\\s*((?:\\d{1,3})(?:\\s*(?:à|au|-|–|,|&|\\+|et)\\s*(?:t\\.?\\s*)?\\d{1,3})*)';

/** Une ligne de contrepartie → volumes : [{ titre, serie?, tome?, coche, exemplaires }]. */
function volumesOfLine(raw, { campagne, commun }) {
  let line = clean(raw.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '')).replace(/^(?:[-–•*·>✓✔+]|\d+[.)](?=\s))\s*/u, '').replace(/^(?:et|plus)\s+/i, '').replace(/[\s.;,]+$/, '');
  if (!/\p{L}/u.test(line)) return [];
  const coche = !EXTRA.test(line);
  const times = line.match(/^(\d{1,2})\s*[x×]\s+/i) ?? line.match(/\s+[x×]\s*(\d{1,2})$/i);
  if (times) line = clean(line.replace(times[0], ' '));
  const exemplaires = times ? Math.max(1, Math.min(10, Number(times[1]))) : 1;
  const made = (more) => ({ coche, exemplaires, ...more });

  // « Les 3 opus d'Imperium (Antique, Légendes et Horizons) »
  const several = line.match(/^(?:les\s+)?(\d{1,2}|deux|trois|quatre|cinq|six)\s+\p{L}+\s+(?:de la |de l['’]|des |du |de |d['’])(.+?)\s*\((.+)\)$/iu);
  const parts = several?.[3].split(/\s*(?:,|\bet\b)\s*/iu).filter(Boolean);
  if (several && parts.length === (NUMBERS[several[1].toLowerCase()] ?? Number(several[1]))) return parts.map((part) => made({ titre: `${several[2].trim()} : ${part}` }));

  const tomes = line.match(new RegExp(`^(.*?)[\\s,:(–-]*(?<!\\p{L})${TOMES}(?!\\p{L}|\\d)\\)?\\s*(.*)$`, 'iu'));
  const numbers = tomes && numbersIn(tomes[2]);
  if (numbers) {
    const before = clean(tomes[1]).replace(/^(?:les|le|la|l['’])$/i, '');
    const after = clean(tomes[3]).replace(/^(?:de la |de l['’]|des |du |de |d['’])/i, '').replace(/^[:–-]\s*/, '');
    const serie = before || (numbers.length > 1 || !commun ? after : '') || commun;
    const own = numbers.length === 1 && after && after !== serie ? after : '';
    if (serie) return numbers.map((n) => made({ titre: upper(own || serie), serie: upper(serie), tome: String(n) }));
  }

  // Le nom de la campagne n'apprend rien dans chaque titre ; l'article et la nature de l'objet non plus.
  for (const name of [campagne, commun].filter(Boolean)) line = clean(line.replace(new RegExp(`\\s+(?:de la |de l['’]|des |du |de |d['’])${escaped(name)}(?!\\p{L})`, 'iu'), ''));
  line = line.replace(/^(?:la campagne|le livret|le suppl[ée]ment|le roman|l['’]album|le recueil|le sc[ée]nario)\s+(?=[\p{Lu}«"])/iu, '').replace(/^(?:l['’]|(?:le|la|les|un|une)\s+)(?=\p{L})/iu, (article) => {
    const rest = line.slice(article.length);
    return /^\p{Lu}/u.test(rest) && !/^un/i.test(article) && !OBJECT.test(rest) ? article : ''; // « Le Dernier Rivage » garde le sien
  });
  const titre = upper(clean(line).replace(/\s+,/g, ','));
  return titre ? [made({ titre })] : [];
}

/**
 * Le contenu d'un lot, une ligne par objet (« A + B + C » en fait trois) → volumes à créer. campagne : nom de la souscription ; commun : série ou
 * gamme des volumes, pour « Tomes 1 à 4 » sans autre nom.
 */
export function lotVolumes(texte, { campagne = '', commun = '' } = {}) {
  const lines = String(texte ?? '').split('\n').filter((line) => line.trim());
  return lines.flatMap((line) => line.split(/\s+\+\s+/)).flatMap((line) => volumesOfLine(line, { campagne: clean(campagne), commun: clean(commun) }));
}

/** Champs d'un volume du lot : la gamme pour un jeu de rôle, la série pour un tome numéroté. */
export function lotMeta({ titre, serie, tome }, { type, commun = '', editeur = '' }) {
  const range = clean(commun);
  return {
    titre: clean(titre), ...(tome ? { serie: clean(serie) || range || clean(titre), tome: clean(tome) } : {}),
    ...(type === 'jdr' && range ? { gamme: range } : {}), ...(clean(editeur) ? { editeur: clean(editeur) } : {}),
  };
}

/**
 * Un lot déjà noté comme un seul objet, éclaté : { premier, autres }. La fiche devient le premier volume et garde ses notes ; les autres ont la même
 * souscription, les mêmes dates et le même état. Le montant reste celui du lot : un prix payé qui n'en était que la copie s'efface.
 */
export function splitLot(item, volumes, { commun = '', date }) {
  if (!volumes.length) throw new Error('Cochez au moins un volume.');
  const { titre, serie, tome, gamme, couvertureUrl, ...meta } = item.meta;
  const commande = { ...item.commande, campagne: item.commande?.campagne || titre };
  const banner = (item.sources ?? []).some(({ nom, champs }) => CAMPAIGN_SOURCES.includes(nom) && champs?.includes('couvertureUrl'));
  const { prixPaye, ...manuel } = item.manuel ?? {};
  const paid = prixPaye != null && prixPaye !== commande.montant ? { prixPaye } : {};
  const own = volumes.map((volume) => lotMeta(volume, { type: item.type, commun: commun || gamme, editeur: item.meta.editeur }));
  const sources = (item.sources ?? []).map((entry) => ({ ...entry, champs: (entry.champs ?? []).filter((field) => !(field in own[0]) || field === 'editeur').filter((field) => !(banner && field === 'couvertureUrl')) })).filter(({ champs }) => champs.length);
  const typed = (fields) => ({ nom: 'manuel', date, champs: Object.keys(fields).filter((field) => field !== 'editeur') });
  const premier = {
    ...item, meta: { ...meta, ...own[0], ...(couvertureUrl && !banner ? { couvertureUrl } : {}) }, commande, sources: [...sources, typed(own[0])],
    ...(item.manuel ? { manuel: { ...manuel, ...paid } } : {}),
  };
  const bought = { ...(manuel.dateAchat ? { dateAchat: manuel.dateAchat } : {}) };
  const autres = own.slice(1).map((fields) => ({
    type: item.type, possession: item.possession, supports: [...item.supports], ids: {}, meta: fields, commande: { ...commande }, lecture: { statut: null },
    ...(Object.keys(bought).length ? { manuel: bought } : {}), sources: [{ nom: 'manuel', date, champs: Object.keys(fields) }],
  }));
  return { premier, autres };
}

/**
 * Le montant du lot partagé entre ses volumes sans prix : selon leur prix imprimé si tous en ont un, en parts égales sinon, au centime près.
 * → volumes changés ; [] tant qu'un volume est attendu, sans montant, ou si tout est déjà dit.
 */
export function sharePrice(members) {
  const montant = members.find(({ commande }) => commande?.montant != null)?.commande.montant;
  const without = members.filter(({ manuel }) => !Number.isFinite(manuel?.prixPaye));
  if (members.length < 2 || montant == null || !without.length || members.some(({ possession }) => possession === 'attendu')) return [];
  const left = Math.round((montant - members.reduce((sum, { manuel }) => sum + (manuel?.prixPaye ?? 0), 0)) * 100);
  if (left <= 0) return [];
  const printed = without.map(({ meta }) => (meta.prixInitial?.devise === 'EUR' ? meta.prixInitial.montant : null));
  const weights = printed.every((price) => price > 0) ? printed : without.map(() => 1);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let given = 0;
  let passed = 0;
  return without.map((item, index) => {
    passed += weights[index];
    const upTo = Math.round((left * passed) / total);
    const cents = upTo - given;
    given = upTo;
    return { ...item, manuel: { ...item.manuel, prixPaye: cents / 100 } };
  });
}

/** « Récits du Northland » et « récits du northland » : le même, déjà noté dans cette souscription. */
export const alreadyIn = (members, { titre, serie, tome }) => members.some(({ meta }) => (tome ? normalize(meta.serie ?? '') === normalize(serie ?? '') && meta.tome === tome : normalize(meta.titre) === normalize(titre)));
