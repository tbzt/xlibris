// Qui a fait quoi (S131) : contributions d'un volume, { nom, role, autorite? }. Fonctions pures. autorite (S132) : { isni, bnf, idref }, les
// numéros par lesquels un catalogue désigne une personne et pas son homonyme ; jamais déduits, jamais saisis.
//
// meta.auteurs reste la liste courte montrée partout (auteur, scénariste, dessinateur, artiste) ; meta.contributions, facultatif, dit le rôle
// de chacun et nomme aussi ceux qu'elle tait : traducteur, préfacier, auteur de l'œuvre adaptée… Codes de fonction : UNIMARC/B, annexe C,
// traduction de la BnF (multimedia-ext.bnf.fr/unimarcb_trad/BAnnCparcodes-6-2011.pdf, lue le 2026-12-27) ; exemples réels : docs/samples/bnf-*.xml.

import { isMusicType, rayonOfType } from './catalog.js';
import { withoutGender } from './words.js';

/** code : fonction UNIMARC ; mot : ce que la personne a fait, plus court que son métier et sans genre (S185) ; titre : la rubrique d'une page de l'Index ; principal : compte parmi les auteurs d'un volume.
 * S183 : sans code, aucun catalogue ne le donne ; il vient de vous (« Modifier », tableur) ou d'une page du GRoG (S184). */
export const ROLES = {
  auteur: { code: '070', mot: 'texte', titre: 'Textes', principal: true },
  scenariste: { code: '690', mot: 'scénario', titre: 'Scénarios', principal: true },
  dessinateur: { code: '440', mot: 'dessin', titre: 'Dessins', principal: true }, // 440 dans une bande dessinée
  illustrateur: { code: '440', mot: 'illustration', titre: 'Illustrations', principal: true },
  couverture: { mot: 'couverture', titre: 'Couvertures' }, // S183 : le GRoG la nomme à part
  realisateur: { code: '300', mot: 'réalisation', titre: 'Films', principal: true },
  artiste: { mot: 'artiste', titre: 'Disques', principal: true },
  concepteur: { code: '245', mot: 'conception', titre: 'Jeux conçus', principal: true },
  traducteur: { code: '730', mot: 'traduction', titre: 'Traductions' },
  adapte: { code: '100', mot: 'œuvre d\'origine', titre: 'Adapté par d\'autres' },
  adaptateur: { code: '010', mot: 'adaptation', titre: 'Adaptations' },
  prefacier: { code: '080', mot: 'préface', titre: 'Préfaces' },
  postfacier: { code: '075', mot: 'postface', titre: 'Postfaces' },
  annotateur: { code: '340', mot: 'édition scientifique', titre: 'Textes établis' },
  directeur: { code: '651', mot: 'direction de publication', titre: 'Direction' },
  cartographe: { mot: 'cartographie', titre: 'Plans et cartes' }, // S152 : nommé par le GRoG
  photographe: { code: '600', mot: 'photographie', titre: 'Photographies' },
  compositeur: { code: '230', mot: 'composition', titre: 'Musique' },
  coloriste: { mot: 'couleurs', titre: 'Couleurs' },
  encreur: { mot: 'encrage', titre: 'Encrages' },
  lettreur: { mot: 'lettrage', titre: 'Lettrages' },
  developpeur: { mot: 'développement', titre: 'Développement' },
  responsable: { mot: 'suivi éditorial', titre: 'Suivi éditorial' }, // l'« editor » anglophone : une personne, pas la maison d'édition
  coordinateur: { mot: 'coordination', titre: 'Coordination' },
  directeurArtistique: { mot: 'direction artistique', titre: 'Direction artistique' },
  graphiste: { mot: 'graphisme', titre: 'Graphisme' },
  maquettiste: { mot: 'maquette', titre: 'Maquettes' },
  relecteur: { mot: 'relecture', titre: 'Relectures' },
  testeur: { mot: 'test', titre: 'Tests de jeu' },
};
/** S183 : autres façons d'écrire un rôle de la liste, comme les pages et les livres les impriment. Accents, casse, pluriels
 * et formes en « -eurice », « -eureuse », « ·ice » sont ignorés (S185) : la forme en « -eur » d'un rôle se lit toujours. */
const ALSO = {
  auteur: ['autrice', 'auteure', 'texte', 'écriture', 'rédaction', 'rédacteur', 'rédactrice'],
  scenariste: ['scénario'],
  dessinateur: ['dessinatrice', 'dessin'],
  illustrateur: ['illustratrice', 'illustration', 'illustration intérieure', 'illustrateur intérieur', 'illustratrice intérieure'],
  couverture: ['illustrateur de couverture', 'illustratrice de couverture', 'illustration de couverture', 'illustration de la couverture', 'couverture'],
  realisateur: ['réalisatrice', 'réalisation'],
  concepteur: ['conceptrice', 'conception', 'créateur', 'créatrice', 'création'],
  traducteur: ['traductrice', 'traduction'],
  adaptateur: ['adaptatrice', 'adaptation'],
  prefacier: ['préfacier', 'préfacière', 'auteur de la préface', 'autrice de la préface', 'auteur de préface', 'autrice de préface'],
  postfacier: ['postfacier', 'postfacière', 'auteur de la postface', 'autrice de la postface'],
  annotateur: ['éditeur scientifique', 'éditrice scientifique', 'annotatrice'],
  directeur: ['directeur de publication', 'directrice de publication', 'directeur d\'ouvrage', 'directrice d\'ouvrage'],
  cartographe: ['cartographie', 'carte', 'plan', 'plan et carte'],
  photographe: ['photographie', 'photo'],
  compositeur: ['compositrice', 'musique'],
  coloriste: ['couleur', 'mise en couleur'],
  encreur: ['encreuse', 'encrage'],
  lettreur: ['lettreuse', 'lettrage'],
  developpeur: ['développeuse', 'développement'],
  responsable: ['responsable d\'édition', 'responsable éditorial', 'responsable éditoriale', 'éditeur', 'éditrice', 'edition', 'editor', 'direction éditoriale', 'directeur éditorial', 'directrice éditoriale'],
  coordinateur: ['coordinatrice', 'coordination', 'coordonnateur', 'coordonnatrice'],
  directeurArtistique: ['directeur artistique', 'directrice artistique'],
  graphiste: ['graphisme', 'conception graphique'],
  maquettiste: ['maquette', 'mise en page'],
  relecteur: ['relectrice', 'relecture', 'correcteur', 'correctrice', 'correction'],
  testeur: ['testeuse', 'test', 'playtest', 'playtesteur', 'playtesteuse'],
};
/** Les mots de la liste, pour « Modifier » et ses messages. */
export const ROLE_WORDS = Object.values(ROLES).map(({ mot }) => mot);
const BY_CODE = Object.fromEntries(Object.entries(ROLES).filter(([role, { code }]) => code && role !== 'dessinateur').map(([role, { code }]) => [code, role]));
const DRAWING = ['illustrateur', 'dessinateur'];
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
 * S152 : un illustrateur que la notice cite à côté des auteurs (BnF, zone 702) n'est pas dans leur liste ; il était enregistré, et jamais montré.
 * Il l'est, sauf si vous avez corrigé la liste des auteurs. aCote : nommé exprès à part, par vous ou par une page.
 */
export function contributionsOf({ type, meta = {}, sources = [] }) {
  const shown = (meta.auteurs ?? []).map(clean).filter(Boolean);
  const letters = (nom) => plain(nom).replace(/[^\p{L}\p{N}]+/gu, '');
  const listed = new Set(shown.map(letters));
  const corrected = (sources ?? []).some(({ nom, champs }) => nom === 'manuel' && champs?.includes('auteurs'));
  const beside = ({ nom, role, aCote }) => !listed.has(letters(nom)) && (aCote || (DRAWING.includes(role) && !corrected));
  const given = (meta.contributions ?? []).filter(isContribution).map((entry) => ({ ...entry, nom: clean(entry.nom) }))
    .filter((entry) => !ROLES[entry.role]?.principal || shown.includes(entry.nom) || beside(entry))
    .map(({ nom, role, autorite }) => ({ nom, role, ...(autorite ? { autorite } : {}) }));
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

/** « Jean Bonnefoy (traduction) ; Loïc Muzy (illustration) » ↔ contributions, pour « Modifier ». Un rôle inconnu lève une erreur. */
export const othersText = (item) => othersOf(item).flatMap(({ role, noms }) => noms.map((nom) => `${nom} (${ROLES[role].mot})`)).join(' ; ');
const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/œ/g, 'oe').trim();
const roleKey = (word) => withoutGender(plain(word).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()).replace(/s(?= |$)/g, '');
const ROLE_BY_WORD = new Map(Object.keys(ROLES).flatMap((role) => [role, ROLES[role].mot, ...(ALSO[role] ?? [])].map((word) => [roleKey(word), role])));
/** Rôle que dit un mot, ou le libellé d'une page ; null hors de la liste. */
export const roleNamed = (word) => ROLE_BY_WORD.get(roleKey(word)) ?? null;
/** Lecture de othersText. */
export function parseOthers(text) {
  const list = String(text ?? '').split(/[;\n]/).map(clean).filter(Boolean).map((part) => {
    const [, nom, word] = part.match(/^(.+?)\s*\(([^()]+)\)$/) ?? [];
    if (!word) throw new Error(`« ${part} » : écrivez le rôle entre parenthèses, par exemple « Jean Bonnefoy (traduction) ».`);
    const role = roleNamed(word);
    if (!role) throw new Error(`« ${word} » (${nom}) n'est pas un rôle de la liste. Rôles reconnus : ${ROLE_WORDS.join(', ')}.`);
    return { nom, role, ...(ROLES[role].principal ? { aCote: true } : {}) };
  });
  return list.filter(({ nom, role }, index) => list.findIndex((other) => other.nom === nom && other.role === role) === index);
}
