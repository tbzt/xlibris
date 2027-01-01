// Modification d'un item : champs corrigés à la main, prêts. Fonctions pures.

import { cloudService } from './pdf.js';
import { parseRange, rangeText } from './games.js';
import { COMPARED, deducedStyles, isManual } from './evidence.js';
import { parseCode } from './isbn.js';
import { formNamedBy } from './catalog.js';
import { closeBorrow } from './borrow.js';
import { cleanIssue, issueTitle, parsePeriod, periodYear } from './issues.js';
import { validateItem } from './schema.js';
import { normalize } from './search.js';
import { ROLES, contributionsOf, othersText, parseOthers } from './roles.js';
import { resumeOf, withResumeApart } from './summary.js';

export const MANUAL_SOURCE = 'manuel';

const TEXT_FIELDS = ['titre', 'sousTitre', 'editeur', 'collection', 'serie', 'tome', 'gamme', 'edition', 'langue', 'couvertureUrl', 'genre', 'forme', 'systeme', 'typeOuvrage', 'titreOriginal'];
const NUMBER_FIELDS = ['annee', 'pages', 'ageMin'];
const ID_FIELDS = ['isbn', 'ean', 'issn'];
const cleanId = (field, text) => { const code = text.replace(/[\s-]/g, ''); if (field === 'isbn') return parseCode(code)?.isbn13 ?? code; // S181 : un ISBN à dix chiffres prend sa forme actuelle
  return field === 'issn' ? code.toUpperCase().replace(/^(\d{4})(\d{3}[\dX])$/, '$1-$2') : code; }; // l'ISSN garde son trait d'union

const sameValue = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const withoutEmpty = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => (
  value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && !value.length))));

/** Liste d'auteurs saisie « A, B ; C » → ['A', 'B', 'C']. */
export const parseNames = (text) => String(text ?? '').split(/[;,\n]/).map((name) => name.trim()).filter(Boolean);

function parseNumber(text) {
  const value = String(text ?? '').trim();
  if (!value) return undefined;
  const number = Number(value.replace(',', '.'));
  return Number.isFinite(number) ? number : NaN;
}

/**
 * Applique les valeurs d'un formulaire (chaînes) à l'item. Retourne l'item complet, prêt à enregistrer ;
 * les champs de meta et ids réellement changés sont ajoutés à la provenance « manuel ».
 * Lève une erreur lisible si le résultat n'est pas valide.
 */
export function applyEdit(item, values, date) {
  if ('resume' in values) item = withResumeApart(item); // S187 : le formulaire montre le résumé et les notes chacun de son côté
  const meta = { ...item.meta };
  for (const field of TEXT_FIELDS) if (field in values) meta[field] = values[field].trim();
  if ('parution' in values) { // S170 : « juin 2019 » ; elle donne l'année
    const period = parsePeriod(values.parution);
    if (period === null) throw new Error('Parution illisible : « juin 2019 » ou « janvier-février 2025 ».');
    meta.parution = period || undefined;
  }
  for (const field of NUMBER_FIELDS) if (field in values) meta[field] = parseNumber(values[field]);
  if ((values.type ?? item.type) === 'magazine') { // S170
    if (meta.parution && meta.parution !== item.meta.parution) meta.annee = periodYear(meta.parution);
    if ('tome' in values) meta.tome = cleanIssue(meta.tome);
    // Le titre ordinaire d'un numéro suit son magazine et son numéro ; une accroche reste.
    if (meta.titre === item.meta.titre && meta.titre === issueTitle(item.meta.serie, item.meta.tome)) meta.titre = issueTitle(meta.serie, meta.tome) || meta.titre;
  }
  // S122 : le genre saisi nomme une autre forme que celle d'une source (« Essai ») → la forme suit le genre, sauf si vous l'avez choisie.
  const formFollows = Boolean(item.meta.forme) && !isManual(item, 'forme') && (meta.forme ?? '') === item.meta.forme
    && (meta.genre ?? '') !== (item.meta.genre ?? '') && ![null, meta.forme].includes(formNamedBy(meta.genre));
  if (formFollows) delete meta.forme;
  if ('auteurs' in values) meta.auteurs = parseNames(values.auteurs);
  if ('autres' in values && values.autres.trim() !== othersText(item)) { // S131 : traducteur, préfacier… ; les rôles principaux suivent la liste des auteurs
    const main = contributionsOf({ ...item, meta }).filter(({ nom, role }) => ROLES[role]?.principal && meta.auteurs?.includes(nom));
    const known = new Map(contributionsOf(item).filter(({ autorite }) => autorite).map(({ nom, autorite }) => [nom, autorite])); // le même nom garde son numéro
    meta.contributions = [...main, ...parseOthers(values.autres).map((entry) => (known.has(entry.nom) ? { ...entry, autorite: known.get(entry.nom) } : entry))];
  }
  if ('styles' in values) meta.styles = parseTags(values.styles); // musique (S22) : styles Discogs, corrigeables
  // S35, jeux : « 2 à 4 » joueurs, « 30 à 60 » minutes (ou « 1h »), mécanismes séparés par des virgules.
  if ('joueurs' in values) [meta.joueursMin, meta.joueursMax] = parseRange(values.joueurs);
  if ('duree' in values) [meta.dureeMin, meta.dureeMax] = parseRange(values.duree, 'minutes');
  if ('mecanismes' in values) meta.mecanismes = parseTags(values.mecanismes);

  if ('prixInitial' in values) {
    const amount = parseNumber(values.prixInitial);
    if (amount === undefined) delete meta.prixInitial;
    else if (amount !== item.meta.prixInitial?.montant) meta.prixInitial = { montant: amount, devise: 'EUR', source: MANUAL_SOURCE };
  }

  const ids = { ...item.ids };
  for (const field of ID_FIELDS) if (field in values) ids[field] = cleanId(field, values[field]);

  const manuel = { ...item.manuel };
  for (const field of ['etat', 'notes', 'dateAchat', 'arrivee', 'emplacement']) if (field in values) manuel[field] = values[field].replace(/[ \t]+/g, ' ').trim();
  if ('prixPaye' in values) manuel.prixPaye = parseNumber(values.prixPaye);

  const next = {
    ...item,
    type: values.type ?? item.type,
    possession: values.possession ?? item.possession,
    supports: values.supports ?? item.supports,
    meta: withoutEmpty(meta),
    ids: withoutEmpty(ids),
    manuel: withoutEmpty(manuel),
    lecture: {
      ...item.lecture,
      statut: 'statut' in values ? (values.statut || null) : (item.lecture?.statut ?? null),
      ...('debut' in values && { debut: values.debut || null }),
      ...('fin' in values && { fin: values.fin || null }),
    },
  };
  if ('resume' in values) next.resume = values.resume.replace(/[ \t]+/g, ' ').trim();
  if (!next.resume) delete next.resume;
  if ('pdf' in values) {
    const lien = values.pdf.trim();
    next.pdf = withoutEmpty({ ...item.pdf, lien, service: lien ? (lien === item.pdf?.lien ? item.pdf.service : cloudService(lien)) : undefined });
  }
  if ('etiquettes' in values) {
    const tags = parseTags(values.etiquettes);
    if (tags.length) next.etiquettes = tags;
    else delete next.etiquettes;
  }
  if ('univers' in values) {
    const valeur = values.univers.replace(/\s+/g, ' ').trim();
    if (!valeur) delete next.univers;
    else if (valeur !== item.univers?.valeur) next.univers = { valeur, deduit: false };
  }
  // Emprunt (S29) : gardé seulement pour un volume emprunté ; dates vides → null.
  if (next.possession !== 'emprunte') {
    delete next.emprunt;
    Object.assign(next, closeBorrow(item, date)); // S60 : l'emprunt terminé reste connu
  }
  else if ('empruntLieu' in values) {
    next.emprunt = {
      lieu: values.empruntLieu.replace(/\s+/g, ' ').trim(),
      depuis: values.empruntDepuis || null,
      retour: values.empruntRetour || null,
      rendu: values.empruntRendu || null,
    };
  }
  // Commande (S57) : gardée par un volume attendu ou arrivé ; sans objet pour un souhait ou un emprunt.
  if (next.possession === 'attendu') {
    const { recu, ...commande } = item.commande ?? {}; // S86 : pas de date de commande devinée
    next.commande = commande;
  } else if (['wishlist', 'emprunte'].includes(next.possession)) delete next.commande;
  else if (item.possession === 'attendu') next.commande = { ...item.commande, recu: date };
  for (const section of ['ids', 'manuel', 'pdf']) if (next[section] && !Object.keys(next[section]).length) delete next[section];
  // Une nouvelle adresse de couverture invalide l'ancienne teinte, recalculée ensuite.
  if (!sameValue(item.meta.couvertureUrl, next.meta.couvertureUrl) && next.dos?.couleur) {
    next.dos = { ...next.dos };
    delete next.dos.couleur;
  }

  const changed = [
    ...Object.keys({ ...item.meta, ...next.meta }).filter((field) => !sameValue(item.meta[field], next.meta[field]) && !(field === 'forme' && formFollows)),
    ...ID_FIELDS.filter((field) => !sameValue(item.ids?.[field], next.ids?.[field])),
  ];
  next.sources = markManual(stillDeduced(item, next.meta, changed), changed, date);
  if (formFollows) next.sources = next.sources.map((source) => (source.champs?.includes('forme') ? { ...source, champs: source.champs.filter((field) => field !== 'forme') } : source));
  if (!sameValue(item.resume, next.resume)) next.sources = markManual(next.sources, ['resume'], date);
  // S116 : une description reprise d'une source, puis retouchée, le dit.
  if (!sameValue(item.manuel?.notes, next.manuel?.notes) && item.sources?.some(({ champs }) => champs?.includes('notes'))) next.sources = markManual(next.sources, ['notes'], date);
  // S63 : titre ou code corrigé, le soupçon « autre ouvrage » tombe et la fiche peut être comparée de nouveau.
  if (changed.some((field) => ['titre', ...ID_FIELDS].includes(field))) {
    delete next.soupcon;
    delete next.controle;
    delete next.verifie;
  }
  // S113 : un autre code, ou un titre corrigé après un soupçon, appelle une nouvelle recherche.
  if (changed.some((field) => ID_FIELDS.includes(field)) || (item.soupcon && changed.includes('titre'))) {
    delete next.recherches;
    delete next.trouve;
  }
  // S53 : la valeur donnée par une source et corrigée ici reste connue (« corrigé par vous ; la BnF : … »).
  for (const field of changed) {
    const from = (item.sources ?? []).find(({ nom, champs }) => nom !== MANUAL_SOURCE && champs?.includes(field))?.nom;
    if (!from || !COMPARED[field] || item.preuves?.[field] || item.meta[field] == null) continue;
    next.preuves = { ...next.preuves, [field]: [{ source: from, valeur: item.meta[field] }] };
  }

  const errors = validateItem(next);
  if (errors.length) throw new Error(`Modification refusée : ${errors.join(', ')}.`);
  return next;
}

/** Provenance après une correction (S119) : le genre corrigé n'est plus déduit ; des styles déduits, ceux qu'on a gardés le restent. */
function stillDeduced(item, meta, changed) {
  if (!changed.includes('genre') && !changed.includes('styles')) return item.sources ?? [];
  const styles = deducedStyles(item).filter((style) => meta.styles?.includes(style));
  return (item.sources ?? []).flatMap((source) => {
    if (!source.deduit) return [source];
    const { styles: before, ...rest } = source;
    const champs = (source.champs ?? []).filter((field) => !(field === 'genre' && changed.includes('genre')) && !(field === 'styles' && !styles.length));
    return champs.length ? [{ ...rest, champs, ...(champs.includes('styles') ? { styles } : {}) }] : [];
  });
}

/** Étiquettes saisies « à vendre, Noël » → sans doublon (casse et accents ignorés), dans l'ordre saisi. */
export function parseTags(text) {
  const seen = new Set();
  return String(text ?? '').split(/[,;\n]/).map((tag) => tag.replace(/\s+/g, ' ').trim()).filter((tag) => {
    const key = normalize(tag);
    if (!tag || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Note (1 à 5, ou null) et avis personnels ; l'avis disparaît quand les deux sont vides. */
export function withReview(item, { note = item.avis?.note ?? null, texte = item.avis?.texte ?? '' } = {}) {
  const clean = String(texte ?? '').trim();
  if (note != null && !(Number.isInteger(note) && note >= 1 && note <= 5)) throw new Error('Note de 1 à 5 étoiles.');
  const { avis, ...rest } = item;
  return note || clean ? { ...rest, avis: { note: note || null, texte: clean } } : rest;
}

/** Ajoute des champs à l'entrée « manuel » de la provenance (créée au besoin). */
export function markManual(sources, fields, date) {
  if (!fields.length) return sources;
  const manual = sources.find(({ nom }) => nom === MANUAL_SOURCE);
  const others = sources.filter(({ nom }) => nom !== MANUAL_SOURCE);
  const champs = [...new Set([...(manual?.champs ?? []), ...fields])];
  return [...others, { nom: MANUAL_SOURCE, date, champs }];
}

/** Prêt en cours (sans date de retour), ou null. */
export const currentLoan = (item) => item.prets?.find(({ rendu }) => !rendu) ?? null;

const DIGITAL = ['pdf', 'numerique'];
/** Un volume possédé, chez soi, et pas seulement numérique (S33, R14) : il peut se prêter. */
export const canLend = (item) => item.possession === 'possede' && !currentLoan(item) && !(item.supports?.length && item.supports.every((support) => DIGITAL.includes(support)));
/** À qui l'on a déjà prêté, le dernier d'abord (S159). */
export function knownBorrowers(items) {
  const last = new Map();
  for (const { a, depuis } of items.flatMap(({ prets }) => prets ?? [])) if (a && !((last.get(a) ?? '') > (depuis ?? ''))) last.set(a, depuis ?? '');
  return [...last].sort((one, two) => two[1].localeCompare(one[1]) || one[0].localeCompare(two[0], 'fr')).map(([name]) => name);
}

/** Prête le volume ; member ({ uid }) relie le prêt au compte d'un membre de la famille (S15). */
export function lend(item, to, date, member = null) {
  const a = String(to ?? '').trim();
  if (!a) throw new Error('Indiquez à qui le volume est prêté.');
  if (currentLoan(item)) throw new Error('Ce volume est déjà prêté.');
  return { ...item, prets: [...(item.prets ?? []), { a, depuis: date, rendu: null, ...(member?.uid ? { uid: member.uid } : {}) }] };
}

export function giveBack(item, date) {
  return { ...item, prets: (item.prets ?? []).map((pret) => (pret.rendu ? pret : { ...pret, rendu: date })) };
}

// ——— Univers ———

/** Clé de série : série, sinon gamme (JdR), comparée sans accents ni casse ; null si aucune. */
export function seriesKey({ meta }) {
  const name = (meta.serie || meta.gamme || '').trim();
  return name ? normalize(name).replace(/\s+/g, ' ') : null;
}

/** Autres volumes de la même série ou gamme. */
export function seriesSiblings(items, item) {
  const key = seriesKey(item);
  if (!key) return [];
  return items.filter((other) => other.id !== item.id && seriesKey(other) === key);
}

/** Univers déjà utilisés, sans doublon (casse et accents), triés. */
export function knownUniverses(items) {
  const names = new Map();
  for (const { univers } of items) {
    const valeur = univers?.valeur?.trim();
    if (valeur && !names.has(normalize(valeur))) names.set(normalize(valeur), valeur);
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b, 'fr'));
}

/** Même univers (saisi à la main) ; l'item est rendu tel quel s'il l'a déjà. */
export function withUniverse(item, valeur) {
  if (!valeur) {
    if (!item.univers) return item;
    const { univers, ...rest } = item;
    return rest;
  }
  if (item.univers?.valeur === valeur && !item.univers.deduit) return item;
  return { ...item, univers: { valeur, deduit: false } };
}

/**
 * Univers proposé par une source (Wikidata) et accepté d'un geste : marqué déduit (CLAUDE.md), corrigeable dans
 * « Modifier » ; l'identifiant de l'œuvre et la provenance sont ajoutés. Une entrée « wikidata » antérieure est remplacée.
 */
export function withDeducedUniverse(item, valeur, { source, id }, date) {
  const sources = (item.sources ?? []).filter(({ nom }) => nom !== source);
  return {
    ...item,
    univers: { valeur, deduit: true },
    ids: { ...item.ids, [source]: id },
    sources: [...sources, { nom: source, date, champs: ['univers', source] }],
  };
}

// ——— Page produit lue depuis Modifier (S34) : tous les champs, pas seulement la couverture ———

/** Champs du formulaire Modifier qu'une page (GRoG, Philibert, Black Book) peut remplir, avec leur libellé. */
export const PAGE_FIELDS = {
  titre: 'Titre', sousTitre: 'Sous-titre', auteurs: 'Auteurices', autres: 'Autres contributions', gamme: 'Gamme', edition: 'Édition', editeur: 'Éditeur',
  annee: 'Année', pages: 'Pages', langue: 'Langue', isbn: 'ISBN', ean: 'EAN',
  // S34 : ce qui sert pour un JdR — genre, système, type d'ouvrage, prix, description (gardée en résumé).
  genre: 'Genre', styles: 'Styles', systeme: 'Système de jeu', typeOuvrage: 'Type d\'ouvrage', titreOriginal: 'Titre original', prixInitial: 'Prix d\'origine', resume: 'Résumé',
  joueurs: 'Joueureuses', duree: 'Durée (min)', ageMin: 'Âge minimum', mecanismes: 'Mécanismes', // S35 : jeux
};
// Champs du formulaire qui regroupent deux champs de la fiche (provenance : les deux).
const FORM_PAIRS = { autres: ['contributions'], joueurs: ['joueursMin', 'joueursMax'], duree: ['dureeMin', 'dureeMax'] };

/** Valeur d'un champ de page dans des champs de source ({ meta, ids, notes }) ou dans une fiche ({ meta, ids, manuel }). */
function fieldValue(record, name) {
  if (name === 'isbn' || name === 'ean') return record.ids?.[name];
  if (name === 'resume') return record.notes ?? resumeOf(record); // .notes : le nom du champ dans une source
  if (name === 'prixInitial') return record.meta?.prixInitial?.montant;
  if (name === 'autres') return othersText(record); // S152 : traducteurs, illustrateurs…
  if (name in FORM_PAIRS) return rangeText(...FORM_PAIRS[name].map((field) => record.meta?.[field]));
  return record.meta?.[name];
}

const formText = (value) => (Array.isArray(value) ? value.join(', ') : value == null ? '' : String(value).trim());
const sameText = (a, b) => formText(a).toLocaleLowerCase('fr') === formText(b).toLocaleLowerCase('fr');

/** Valeurs de la page telles que le formulaire les écrit : { champ: texte }, champs vides écartés. */
export function pageFormValues(fields) {
  const values = {};
  for (const name of Object.keys(PAGE_FIELDS)) {
    const text = formText(fieldValue(fields, name));
    if (text) values[name] = text;
  }
  return values;
}

/**
 * Ce que la page apporte au formulaire. current(name) : valeur affichée du champ.
 * current(name) undefined : champ absent du formulaire, ignoré.
 * fill : champs vides de la fiche, remplis d'office ; differ : champs déjà remplis autrement, repris sur demande.
 */
export function pageFormPlan(fields, current) {
  const fill = [];
  const differ = [];
  for (const [name, value] of Object.entries(pageFormValues(fields))) {
    if (current(name) === undefined) continue; // champ absent du formulaire (gamme d'un disque…)
    const shown = formText(current(name));
    if (name === 'autres' && shown) { // S152 : ceux de la page s'ajoutent, aucun n'est retiré
      const had = shown.split(';').map((part) => part.trim().toLocaleLowerCase('fr'));
      const more = value.split(' ; ').filter((part) => !had.includes(part.toLocaleLowerCase('fr')));
      if (more.length) differ.push([name, shown, [shown, ...more].join(' ; ')]);
      continue;
    }
    if (!shown) fill.push([name, value]);
    else if (!sameText(shown, value)) differ.push([name, shown, value]);
  }
  return { fill, differ };
}

/**
 * Provenance après enregistrement : les champs dont la valeur est celle de la page sont attribués à son site
 * (et retirés de « manuel ») ; l'adresse de la page est gardée dans ids.pageUrl.
 */
export function withPageProvenance(item, { source, fields }, date) {
  const page = pageFormValues(fields);
  const taken = Object.keys(page).filter((name) => sameText(fieldValue(item, name), page[name]));
  const pageUrl = fields.ids?.pageUrl;
  if (!taken.length && !pageUrl) return item;
  const champs = [...taken.flatMap((name) => FORM_PAIRS[name] ?? [name]), ...(pageUrl ? ['pageUrl'] : [])];
  const others = (item.sources ?? [])
    .map((entry) => (entry.nom === 'manuel' ? { ...entry, champs: entry.champs.filter((name) => !champs.includes(name)) } : entry))
    .filter((entry) => entry.nom !== source && (entry.nom !== 'manuel' || entry.champs.length));
  const previous = (item.sources ?? []).find(({ nom }) => nom === source)?.champs ?? [];
  // Prix repris : sa source est le site, plus « manuel » (applyEdit l'a marqué ainsi à la saisie).
  const meta = taken.includes('prixInitial') ? { ...item.meta, prixInitial: { ...item.meta.prixInitial, source } } : item.meta;
  return {
    ...item,
    meta,
    ids: pageUrl ? { ...item.ids, pageUrl } : item.ids,
    sources: [...others, { nom: source, date, champs: [...new Set([...previous, ...champs])] }],
  };
}
