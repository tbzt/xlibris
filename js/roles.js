// Qui a fait quoi (S131) : contributions d'un volume, { nom, role, autorite? }. Fonctions pures. autorite (S132) : { isni, bnf, idref }, les
// numéros par lesquels un catalogue désigne une personne et pas son homonyme ; jamais déduits, jamais saisis.
//
// meta.auteurs reste la liste courte montrée partout (auteur, scénariste, dessinateur, artiste) ; meta.contributions, facultatif, dit le rôle
// de chacun et nomme aussi ceux qu'elle tait : traducteur, préfacier, auteur de l'œuvre adaptée… Codes de fonction : UNIMARC/B, annexe C,
// traduction de la BnF (multimedia-ext.bnf.fr/unimarcb_trad/BAnnCparcodes-6-2011.pdf, lue le 2026-12-27) ; exemples réels : docs/samples/bnf-*.xml.

import { isMusicType, rayonOfType } from './catalog.js';

/** code : fonction UNIMARC ; titre : la rubrique d'une page de l'Index ; principal : compte parmi les auteurs d'un volume. */
export const ROLES = {
  auteur: { code: '070', mot: 'auteur', titre: 'Textes', principal: true },
  scenariste: { code: '690', mot: 'scénariste', titre: 'Scénarios', principal: true },
  dessinateur: { code: '440', mot: 'dessinateur', titre: 'Dessins', principal: true }, // 440 dans une bande dessinée
  illustrateur: { code: '440', mot: 'illustrateur', titre: 'Illustrations', principal: true },
  realisateur: { code: '300', mot: 'réalisateur', titre: 'Films', principal: true },
  artiste: { mot: 'artiste', titre: 'Disques', principal: true },
  concepteur: { code: '245', mot: 'concepteur', titre: 'Jeux conçus', principal: true },
  traducteur: { code: '730', mot: 'traducteur', titre: 'Traductions' },
  adapte: { code: '100', mot: 'œuvre d\'origine', titre: 'Adapté par d\'autres' },
  adaptateur: { code: '010', mot: 'adaptateur', titre: 'Adaptations' },
  prefacier: { code: '080', mot: 'préfacier', titre: 'Préfaces' },
  postfacier: { code: '075', mot: 'auteur de la postface', titre: 'Postfaces' },
  annotateur: { code: '340', mot: 'éditeur scientifique', titre: 'Textes établis' },
  directeur: { code: '651', mot: 'directeur de publication', titre: 'Direction' },
  photographe: { code: '600', mot: 'photographe', titre: 'Photographies' },
  compositeur: { code: '230', mot: 'compositeur', titre: 'Musique' },
};
const BY_CODE = Object.fromEntries(Object.entries(ROLES).filter(([role, { code }]) => code && role !== 'dessinateur').map(([role, { code }]) => [code, role]));
const DRAWN = ['bd', 'manga', 'comics'];

/** Rôle d'un code UNIMARC pour cette catégorie de volume ; null s'il ne dit rien d'utile ici (éditeur commercial, acteur…). */
export const roleOfCode = (code, type) => (code === '440' && DRAWN.includes(type) ? 'dessinateur' : BY_CODE[code] ?? null);

const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
export const isContribution = (entry) => entry !== null && typeof entry === 'object' && typeof entry.nom === 'string' && Boolean(entry.nom.trim()) && typeof entry.role === 'string'
  && (entry.autorite == null || (typeof entry.autorite === 'object' && Object.values(entry.autorite).every((value) => typeof value === 'string')));

/** Rôle supposé d'un nom de meta.auteurs quand aucune source ne le dit : ce que la catégorie entend par « auteur ». */
const usualRole = (type) => (isMusicType(type) ? 'artiste' : rayonOfType(type) === 'films' ? 'realisateur' : 'auteur');

/**
 * Contributions d'un volume, sans doublon. La liste des auteurs l'emporte, elle se corrige à la main : un nom principal qu'elle n'a plus
 * est oublié, un nom qu'elle ajoute a le rôle habituel de la catégorie.
 */
export function contributionsOf({ type, meta = {} }) {
  const shown = (meta.auteurs ?? []).map(clean).filter(Boolean);
  const given = (meta.contributions ?? []).filter(isContribution).map(({ nom, role, autorite }) => ({ nom: clean(nom), role, ...(autorite ? { autorite } : {}) }))
    .filter(({ nom, role }) => !ROLES[role]?.principal || shown.includes(nom));
  const named = new Set(given.map(({ nom }) => nom));
  const all = [...given, ...shown.filter((nom) => !named.has(nom)).map((nom) => ({ nom, role: usualRole(type) }))];
  return all.filter(({ nom, role }, index) => all.findIndex((other) => other.nom === nom && other.role === role) === index);
}

/** Ceux que la liste des auteurs ne nomme pas : [{ role, noms }], dans l'ordre des rôles. */
export function othersOf(item) {
  const shown = new Set((item.meta?.auteurs ?? []).map(clean));
  const others = contributionsOf(item).filter(({ nom }) => !shown.has(nom));
  return Object.keys(ROLES).map((role) => ({ role, noms: others.filter((entry) => entry.role === role).map(({ nom }) => nom) })).filter(({ noms }) => noms.length);
}

/** « Jean Bonnefoy (traducteur) ; Loïc Muzy (illustrateur) » ↔ contributions, pour « Modifier ». Un rôle inconnu lève une erreur. */
export const othersText = (item) => othersOf(item).flatMap(({ role, noms }) => noms.map((nom) => `${nom} (${ROLES[role].mot})`)).join(' ; ');
const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/œ/g, 'oe').toLowerCase().trim();
export function parseOthers(text) {
  return String(text ?? '').split(/[;\n]/).map(clean).filter(Boolean).map((part) => {
    const [, nom, word] = part.match(/^(.+?)\s*\(([^()]+)\)$/) ?? [];
    const role = word && Object.keys(ROLES).find((key) => [plain(ROLES[key].mot), key].includes(plain(word)));
    if (!role) throw new Error(`« ${part} » : écrivez le rôle entre parenthèses, par exemple « Jean Bonnefoy (traducteur) ».`);
    return { nom, role };
  });
}
