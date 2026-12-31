// Les titres de magazines (S170) : ceux que l'on connaît déjà, et leurs époques d'après la BnF. Fonctions pures.
//
// Fiche de titre (users/{uid}/periodiques/{id}), espace personnel comme les gammes :
//   { nom, issn, editeur, periodicite, bnfArk, codes: [], extension, premier, dernier, date }
// codes : ce qui désigne le titre dans un code-barres de presse ; extension : 'numero' si elle a donné le bon numéro, 'autre' sinon (S171).
// Un magazine qui a recommencé à 1 a deux numérotations, donc deux séries : « Casus Belli » et « Casus Belli (2011) ». La BnF les réunit dans
// une seule notice, zone 207 ; l'application les propose, vous choisissez.

import { fieldsOf, first, valueOf } from './sources/unimarc.js';
import { cleanIssue, isMagazine, issueNumber, issueTitle, nextIssue, parseIssue, periodYear } from './issues.js';
import { normalize } from './search.js';

const MAX_ID = 120;
export const plainName = (text) => normalize(String(text ?? '')).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Identifiant d'un titre : le même nom donne le même document, sur deux appareils hors ligne aussi. */
export const periodicalId = (nom) => plainName(nom).replace(/ /g, '-').slice(0, MAX_ID) || null;

const yearIn = (text) => Number(text?.match(/\b(1[6-9]|20)\d{2}\b/)?.[0]) || null;

/** « n.s., n° 1 (août 2010)-n° 5 (février/mars 2011) » → { premier, dernier, debut, fin } ; null si la zone 207 ne donne pas de numéro. */
export function parseNumbering(text) {
  const parts = [...String(text ?? '').matchAll(/n°\s*(\d{1,4})\s*[\])]?\s*(?:[([]([^)\]]*)[)\]])?/gi)];
  if (!parts.length) return null;
  const [start] = parts;
  const end = parts.length > 1 ? parts.at(-1) : null;
  return { premier: Number(start[1]), dernier: end ? Number(end[1]) : null, debut: yearIn(start[2]), fin: end ? yearIn(end[2]) : null };
}

/** Éditeurs de la zone 210, avec leurs années : « 2011-[2025] ». */
const publishers = (record) => fieldsOf(record, '210').map((subs) => {
  const [debut, fin] = (valueOf(subs, 'd') ?? '').split('-').map(yearIn);
  return { nom: valueOf(subs, 'c'), debut: debut ?? null, fin: fin ?? null };
}).filter(({ nom }) => nom);

/**
 * Notice d'un périodique → une fiche de titre par numérotation : la première garde le nom, les suivantes portent leur année. L'éditeur n'est
 * dit que s'il est le seul de la notice, ou si ses années sont celles de l'époque. suivi : la notice donne une numérotation ou une
 * périodicité ; une collection de livres (« Collection "Okapi" ») n'a ni l'une ni l'autre. Échantillons : docs/samples/bnf-periodique-*.xml.
 */
export function periodicalsOf(record) {
  const title = first(record, '200', 'a');
  if (!title) return [];
  const part = first(record, '200', 'i');
  const nom = [title, part].filter(Boolean).join(' – ');
  const editors = publishers(record);
  const base = {
    issn: first(record, '011', 'a'), periodicite: first(record, '326', 'a'), bnfArk: record.getAttribute('id'),
  };
  const zones = fieldsOf(record, '207').flat().filter(({ code, text }) => code === 'a' && text).map(({ text }) => text); // une sous-zone par numérotation
  const eras = zones.map(parseNumbering).filter(Boolean);
  const suivi = Boolean(zones.length || base.periodicite);
  const editorOf = ({ debut, fin }) => (editors.length === 1 ? editors[0] : editors.find((one) => one.debut && one.debut === debut && one.fin === fin))?.nom ?? null;
  if (!eras.length) return [{ nom, ...base, editeur: editors.length === 1 ? editors[0].nom : null, premier: null, dernier: null, debut: editors[0]?.debut ?? null, fin: null, suivi, epoques: 1 }];
  return eras.map((era, index) => ({
    nom: index && era.debut ? `${nom} (${era.debut})` : nom, ...base, editeur: editorOf(era), ...era, suivi, epoques: eras.length,
  }));
}

/** Les vrais périodiques d'abord, puis le nom le plus proche de ce qui est cherché ; les collections de livres restent, à la fin. */
export function rankPeriodicals(found, text) {
  const wanted = plainName(text);
  const rank = ({ nom, suivi }) => {
    const name = plainName(nom.replace(/\s*\(\d{4}\)$/, ''));
    return (suivi ? 0 : 10) + (name === wanted ? 0 : name.startsWith(wanted) ? 1 : 2);
  };
  return found.map((entry, index) => ({ entry, index })).sort((a, b) => rank(a.entry) - rank(b.entry) || a.index - b.index).map(({ entry }) => entry);
}

/** « du n° 1 au n° 122, 1980 à 1998 · Bimensuel · Bayard presse » : ce qui distingue une proposition. */
export function periodicalFacts({ premier, dernier, debut, fin, periodicite, editeur, suivi }) {
  const span = premier == null ? '' : dernier == null ? `depuis le n° ${premier}` : `du n° ${premier} au n° ${dernier}`;
  const years = debut && fin ? (debut === fin ? `${debut}` : `${debut} à ${fin}`) : debut ? (dernier == null ? `${debut}` : `à partir de ${debut}`) : '';
  return [[span, years].filter(Boolean).join(', '), periodicite, editeur, suivi === false && 'plutôt une collection de livres'].filter(Boolean).join(' · ');
}

/** Fiche de titre à enregistrer ; sans codes tant qu'il n'y en a pas : une liste vide effacerait ceux d'un autre appareil. nom : celui que l'on garde, qui peut différer de la BnF par ses majuscules. */
export const periodicalRecord = (found, nom, date) => ({
  nom, issn: found.issn ?? null, editeur: found.editeur ?? null, periodicite: found.periodicite ?? null, bnfArk: found.bnfArk ?? null,
  ...(found.codes?.length ? { codes: found.codes } : {}), premier: found.premier ?? null, dernier: found.dernier ?? null, date,
});
export const isPeriodicalRecord = (value) => Boolean(value) && typeof value === 'object' && typeof value.nom === 'string' && Boolean(value.nom.trim())
  && (value.codes == null || (Array.isArray(value.codes) && value.codes.every((code) => typeof code === 'string')))
  && (value.extension == null || typeof value.extension === 'string')
  && ['issn', 'editeur', 'periodicite', 'bnfArk'].every((field) => value[field] == null || typeof value[field] === 'string')
  && ['premier', 'dernier'].every((field) => value[field] == null || Number.isInteger(value[field]));

/**
 * Titres connus : ceux des magazines de la bibliothèque, puis les fiches de titre. [{ id, nom, volumes: [item], fiche | null }], le dernier
 * utilisé d'abord.
 */
export function knownPeriodicals(items, records = new Map()) {
  const found = new Map([...records].filter(([, fiche]) => isPeriodicalRecord(fiche)).map(([, fiche]) => [periodicalId(fiche.nom), { id: periodicalId(fiche.nom), nom: fiche.nom, volumes: [], fiche }]));
  for (const item of items) {
    const id = isMagazine(item) && periodicalId(item.meta.serie);
    if (!id) continue;
    if (!found.has(id)) found.set(id, { id, nom: item.meta.serie.trim(), volumes: [], fiche: null });
    found.get(id).volumes.push(item);
  }
  const last = ({ volumes, fiche }) => volumes.map(({ dates }) => dates?.ajout ?? '').sort().at(-1) || fiche?.date || '';
  return [...found.values()].sort((a, b) => last(b).localeCompare(last(a)) || a.nom.localeCompare(b.nom, 'fr'));
}

/** Titres qui répondent à une saisie : tous les mots, chacun au début d'un mot du titre ; le nom exact d'abord. */
export function matchPeriodicals(known, text) {
  const wanted = plainName(text);
  if (!wanted) return known;
  const words = wanted.split(' ');
  return known.filter(({ nom }) => { const own = plainName(nom).split(' '); return words.every((word) => own.some((one) => one.startsWith(word))); })
    .sort((a, b) => (plainName(b.nom) === wanted) - (plainName(a.nom) === wanted));
}

/** Le nom que vous écrivez déjà, quand c'est le même : « Casus Belli » plutôt que « Casus belli » (BnF). */
export function nameAsWritten(nom, typed, known = []) {
  const same = known.find((entry) => plainName(entry.nom) === plainName(nom));
  if (same) return same.nom;
  const written = String(typed ?? '').replace(/\s+/g, ' ').trim();
  const rest = nom.slice(written.length); // « (2011) », « – Hors-série » : ajouté par nous ou par la BnF, gardé
  return /\p{Lu}/u.test(written) && plainName(nom.slice(0, written.length)) === plainName(written) && /^( [(–]|$)/.test(rest) ? written + rest : nom;
}

/** Numéro proposé pour un titre : celui qui suit le dernier ajouté ; '' sans numéro connu. */
export function suggestedIssue(volumes) {
  const latest = volumes.toSorted((a, b) => (b.dates?.ajout ?? '').localeCompare(a.dates?.ajout ?? ''))[0];
  return latest ? nextIssue(latest.meta.tome) : '';
}

/**
 * Le volume à ajouter. values : { nom, numero, accroche, parution, prix, ean, issn, lus, fiche } ; lus : champs tenus du code-barres (S171), vus : d'une page en photo (S178) ; lève une erreur lisible sans titre de magazine ou sans
 * numéro. Rien d'autre n'est obligatoire.
 */
export function buildIssue({ nom, numero, accroche = '', parution = '', prix = null, ean = null, fiche = null, issn = fiche?.issn, lus = [], vus = [] }, date) {
  const serie = String(nom ?? '').replace(/\s+/g, ' ').trim();
  const tome = cleanIssue(numero);
  if (!serie) throw new Error('Quel magazine ? Écrivez son titre.');
  if (!tome) throw new Error('Quel numéro ? « 58 », « 4001-4002 » ou « HS 3 ».');
  const hook = accroche.replace(/\s+/g, ' ').trim();
  const annee = periodYear(parution);
  const seen = [...vus, ...(vus.includes('parution') && annee ? ['annee'] : [])];
  const mine = ['titre', 'serie', 'tome', ...(parution ? ['parution'] : []), ...(annee ? ['annee'] : []), ...(prix != null ? ['prixInitial'] : [])].filter((field) => !lus.includes(field) && !seen.includes(field));
  return {
    type: 'magazine', possession: 'possede', supports: ['papier'],
    ids: { ...(ean ? { ean } : {}), ...(issn ? { issn } : {}) },
    meta: {
      titre: hook || issueTitle(serie, tome), serie, tome, ...(parution ? { parution } : {}), ...(annee ? { annee } : {}),
      ...(fiche?.editeur ? { editeur: fiche.editeur } : {}), ...(prix != null ? { prixInitial: { montant: prix, devise: 'EUR', source: lus.includes('prixInitial') ? 'code-barres' : 'manuel' } } : {}),
    },
    lecture: { statut: null },
    sources: [{ nom: 'manuel', date, champs: mine }, ...(lus.length ? [{ nom: 'code-barres', date, champs: lus }] : []), ...(seen.length ? [{ nom: 'photo', date, champs: seen }] : []),
      ...(fiche?.bnfArk && (fiche.editeur || fiche.issn) ? [{ nom: 'bnf', date: fiche.date ?? date, champs: [...(fiche.editeur ? ['editeur'] : []), ...(fiche.issn ? ['issn'] : [])] }] : [])],
  };
}

/** Le numéro est-il plausible dans cette époque ? false seulement si la notice dit une fin et qu'il la dépasse : une aide, pas un refus. */
export const fitsEra = ({ premier, dernier }, numero) => {
  const n = issueNumber(numero);
  return n == null || ((premier == null || n >= premier) && (dernier == null || n <= dernier));
};

/**
 * Ce que dit la saisie : { nom, numero, fiche } ou { choix: [titre connu] } quand plusieurs titres y répondent (on demande, on ne devine pas).
 * « casus 58 » sans numéro à part : le nom et le numéro ensemble. Un titre inconnu est gardé tel qu'il est écrit.
 */
export function resolveTitle(typed, numero, known) {
  const text = String(typed ?? '').replace(/\s+/g, ' ').trim();
  const together = String(numero ?? '').trim() ? null : parseIssue(text);
  const nom = together?.nom ?? text;
  const issue = together?.numero ?? cleanIssue(numero);
  const found = nom ? matchPeriodicals(known, nom) : [];
  const exact = found.find((entry) => plainName(entry.nom) === plainName(nom));
  if (exact || found.length === 1) return { nom: (exact ?? found[0]).nom, numero: issue, fiche: (exact ?? found[0]).fiche };
  return found.length ? { choix: found, nom, numero: issue } : { nom, numero: issue, fiche: null };
}
