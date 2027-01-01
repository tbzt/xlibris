// Fiche d'un ouvrage sur le Guide du Rôliste Galactique (legrog.org), lue par le relais (CLAUDE.md, S17).
// Usage non commercial admis par les conditions du site (lues par l'utilisateur le 2026-12-20).
// Pas de JSON-LD : balises meta Open Graph et « book: », bloc « Références » et « Contributeurs » de la colonne
// de droite, paragraphe « Matériel ». Échantillons : docs/samples/grog-*.html (pages enregistrées par l'utilisateur).
// Analyse par expressions régulières (pas de DOMParser) : testable sous Node, comme les autres pages produit.

import { parseCode } from '../isbn.js';
import { ROLES, roleNamed } from '../roles.js';
import { normalize } from '../search.js';
import { htmlToText, innerDiv, yearFrom } from './common.js';

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (text) => text
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
  .replace(/&([a-z]+);/gi, (match, name) => ENTITIES[name.toLowerCase()] ?? match);
// Balises remplacées par une espace ; celle laissée avant un point, une virgule ou une parenthèse fermante est retirée
// (« <em>Édition des Trônes</em>. » donnait « Trônes . »).
const plain = (html) => decode(html.replace(/<!--[\s\S]*?-->|<sup[\s\S]*?<\/sup>|<[^>]+>/g, ' ')).replace(/\s+/g, ' ').replace(/ ([.,)])/g, '$1').trim();

/** Contenu des balises meta : property → liste de valeurs (book:author est répété). */
function metas(html) {
  const found = {};
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const property = tag.match(/\bproperty="([^"]+)"/i)?.[1];
    const content = tag.match(/\bcontent="([^"]*)"/i)?.[1];
    if (property && content != null) (found[property] ??= []).push(decode(content));
  }
  return found;
}

/** Lignes « Libellé : valeur » des cartes de la colonne de droite : { libellé normalisé: [li HTML] }. */
function sidebarRows(html) {
  const rows = {};
  for (const [, section] of html.matchAll(/<section class="card sidebar-card">([\s\S]*?)<\/section>/g)) {
    for (const [, item] of section.matchAll(/<li>([\s\S]*?)<\/li>/g)) {
      const label = item.match(/<strong>([\s\S]*?)<\/strong>/)?.[1];
      if (!label) continue;
      const key = normalize(plain(label)).replace(/\s*:\s*$/, '').trim();
      (rows[key] ??= []).push(item.replace(/<strong>[\s\S]*?<\/strong>/, ''));
    }
  }
  return rows;
}

/** « France des Ombres (La) » → « La France des Ombres » ; « Arbre (L') » → « L'Arbre ». */
export const frontArticle = (title) => title.replace(/^(.*?)\s*\((L'|L’|La|Le|Les|Un|Une|Des)\)\s*$/i,
  (_, rest, article) => (/['’]$/.test(article) ? `${article}${rest}` : `${article} ${rest}`));

/** Surnoms entre apostrophes retirés : « Julien 'Kherdan' Arnaud » → « Julien Arnaud ». */
const withoutNickname = (name) => name.replace(/\s+['‘’][^'‘’]+['‘’](?=\s)/g, '').replace(/\s+/g, ' ').trim();

// Contributeurs retenus comme auteurs. S152 : traducteurs, illustrateurs et cartographes, jusque-là laissés, vont dans les contributions ;
// S184 : couverture, graphisme et maquette aussi, et tout libellé qui dit un rôle de la liste (js/roles.js).
const AUTHOR_ROLES = /cr[ée]ation|r[ée]daction|auteur|conception|[ée]criture|sc[ée]nario/;
const OTHER_ROLES = [[/^traduction/, 'traducteur'], [/^illustrations? de (la )?couverture/, 'couverture'], [/^illustration/, 'illustrateur'], [/^plans et cartes|^cartographie/, 'cartographe']];
/** Rôle d'un libellé, hors auteurs ; null s'il n'en dit aucun. */
function otherRole(label) {
  const named = roleNamed(label);
  if (named && !ROLES[named].principal) return named; // avant les auteurs : « Conception graphique » n'écrit pas
  return AUTHOR_ROLES.test(label) ? null : OTHER_ROLES.find(([words]) => words.test(label))?.[1] ?? null;
}

/**
 * Nombre de pages, seulement pour un ouvrage unique (« Livre à couverture rigide de 160 pages. ») ; un coffret
 * (« 2 livrets … de 64 et 48 pages ») n'a pas de nombre de pages unique.
 */
export function singleVolumePages(material) {
  if (!material || /coffret|\bet \d+ pages|\d+\s+(livres|livrets)/i.test(material)) return null;
  const counts = [...material.matchAll(/(\d+)\s*pages/gi)];
  return counts.length === 1 ? Number(counts[0][1]) : null;
}

/** HTML d'une fiche d'ouvrage du GRoG → champs meta / ids, ou null si ce n'en est pas une (pas d'og:type book). */
export function grogPageToFields(html, url) {
  const meta = metas(html);
  if (meta['og:type']?.[0] !== 'book' || !meta['og:title']?.[0]) return null;
  const rows = sidebarRows(html);
  const row = (label) => rows[label]?.map(plain).find(Boolean) ?? null;
  const code = parseCode(meta['book:isbn']?.[0] ?? row('ean/isbn') ?? '');
  const material = html.match(/<h3>Matériel<\/h3>\s*<div[^>]*>([\s\S]*?)<\/div>/)?.[1];
  const namesIn = (takes, link = /<a\b[^>]*>([\s\S]*?)<\/a>/g) => [...new Set(Object.entries(rows)
    .filter(([label]) => takes(label))
    .flatMap(([, items]) => items.flatMap((item) => [...item.matchAll(link)].map(([, name]) => withoutNickname(plain(name)))))
    .filter(Boolean))];
  const authors = namesIn((label) => AUTHOR_ROLES.test(label) && !otherRole(label));
  // Une personne mène à sa biographie ; la ligne « Éditeur », à une maison (/editeurs/…).
  const others = Object.keys(ROLES).flatMap((role) => namesIn((label) => otherRole(label) === role, /<a\b[^>]*\/biographies\/[^>]*>([\s\S]*?)<\/a>/g).map((nom) => ({ nom, role })));

  // S34 : description (bloc « Description », même forme que « Matériel » ; texte retiré des échantillons, balisage vu)
  // et matériel, gardés en note ; type d'ouvrage (Livre de base, Supplément, Scénario…), ligne régulière des fiches.
  const heading = html.search(/<h3>Description<\/h3>/);
  const descriptionStart = heading >= 0 ? html.indexOf('<div', heading) : -1;
  const description = descriptionStart >= 0 ? htmlToText(innerDiv(html, descriptionStart)) : null;
  const notes = [description, material && `Matériel : ${plain(material)}`].filter(Boolean).join('\n\n') || null;

  return {
    type: 'jdr', // le GRoG ne recense que des jeux de rôle : catégorie proposée (1.20.2)
    notes,
    meta: {
      titre: frontArticle(meta['og:title'][0].trim()),
      auteurs: authors,
      contributions: others.length ? [...authors.map((nom) => ({ nom, role: 'auteur' })), ...others] : null,
      editeur: row('editeur'),
      gamme: row('gamme') && frontArticle(row('gamme')), // « Trône de Fer (Le) » → « Le Trône de Fer » (1.20.2)
      edition: row('sous-gamme'),
      annee: yearFrom(meta['book:release_date']?.[0] ?? row('date de publication')),
      pages: singleVolumePages(material && plain(material)),
      langue: normalize(row('langue') ?? '') === 'francais' ? 'fr' : null,
      typeOuvrage: row('type d ouvrage'),
      couvertureUrl: meta['og:image']?.[0] ?? null,
    },
    ids: {
      isbn: code?.kind === 'isbn' ? code.isbn13 : null,
      ean: code && code.kind !== 'isbn' ? code.code : null,
      pageUrl: meta['og:url']?.[0] ?? url,
    },
  };
}
