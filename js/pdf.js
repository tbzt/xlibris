// Identification d'un PDF, entièrement dans le navigateur : le fichier n'est ni envoyé ni conservé.
// Ordre (BRIEF.md § 2) : 1. métadonnées internes, 2. ISBN dans les premières et dernières pages, 3. nom du fichier.

import { cleanCode, isValidEan13, isValidIsbn10, isbn10To13 } from './isbn.js';

// pdf.js (Mozilla), version épinglée. Le worker est chargé par pdf.js lui-même via une enveloppe blob: (origine différente).
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build';
const FIRST_PAGES = 6;
const LAST_PAGES = 3;

let pdfjsPromise = null;
function loadPdfjs() {
  pdfjsPromise ??= import(`${PDFJS}/pdf.min.mjs`).then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS}/pdf.worker.min.mjs`;
    return pdfjs;
  }).catch((error) => {
    pdfjsPromise = null;
    throw new Error(`Impossible de charger pdf.js (${error.message}).`);
  });
  return pdfjsPromise;
}

/**
 * ISBN-13 trouvés dans un texte, sans doublon, dans l'ordre d'apparition.
 * 13 chiffres en 978/979 (avec tirets ou espaces) : clé de contrôle vérifiée.
 * 10 caractères : seulement après la mention « ISBN » (trop de faux positifs sinon).
 */
export function findIsbns(text) {
  const found = [];
  const add = (isbn) => { if (isbn && !found.includes(isbn)) found.push(isbn); };
  for (const match of text.matchAll(/(?<![\d-])97[89](?:[\s‐-]?\d){10}(?![\d-])/g)) {
    const code = cleanCode(match[0]);
    if (isValidEan13(code)) add(code);
  }
  for (const match of text.matchAll(/ISBN(?:-10)?[\s:]*((?:\d[\s‐-]?){9}[\dXx])(?![\d-])/g)) {
    const code = cleanCode(match[1]);
    if (code.length === 10 && isValidIsbn10(code)) add(isbn10To13(code));
  }
  return found;
}

const JUNK_TITLE = /^(untitled|sans titre|document\d*|titre|title|microsoft word.*|untitled-\d+|\d+|.*\.(pdf|docx?|indd|qxd|odt))$/i;

/** Titre des métadonnées, s'il est utilisable (pas « Untitled », pas un nom de fichier de traitement de texte). */
export function usableTitle(title) {
  const text = String(title ?? '').replace(/\s+/g, ' ').trim();
  if (text.length < 2 || JUNK_TITLE.test(text)) return null;
  return text;
}

/** « Mork_Borg-Cult_Feretory_v1.2 (2021) [FR].pdf » → « Mork Borg Cult Feretory ». */
export function titleFromFileName(fileName) {
  const text = String(fileName)
    .replace(/\.pdf$/i, '')
    .replace(/[[(][^\])]*[\])]/g, ' ') // [FR], (2021), (z-lib.org)…
    .replace(/[_.+]+/g, ' ')
    .replace(/\s-\s|-{2,}|(?<=[a-zà-ÿ])-(?=[A-Z])/g, ' ')
    .replace(/\b(v|ver|version|rev)\s?\d+(\s\d+)*\b/gi, ' ')
    .replace(/\b(ebook|e-book|pdf|scan|hq|hd|final|print|web|fr|en|vf|vo)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length >= 2 ? text : null;
}

/** Texte d'une page (pdf.js), lignes conservées. */
async function pageText(document, number) {
  const page = await document.getPage(number);
  const content = await page.getTextContent();
  page.cleanup();
  return content.items.map((item) => `${item.str ?? ''}${item.hasEOL ? '\n' : ' '}`).join('');
}

/**
 * Lit un fichier PDF (File ou ArrayBuffer) et rassemble les indices.
 * → { pages, info: { titre, auteur, sujet, motsCles }, isbns: [{ isbn, from }], titles: [{ text, from }] }
 */
export async function identifyPdf(file, fileName = file.name) {
  const pdfjs = await loadPdfjs();
  const data = file instanceof ArrayBuffer ? file : await file.arrayBuffer();
  const task = pdfjs.getDocument({ data, isEvalSupported: false });
  let document;
  try {
    document = await task.promise;
  } catch (error) {
    if (error.name === 'PasswordException') throw new Error('Ce PDF est protégé par un mot de passe : identification impossible, cherchez le titre.');
    throw new Error(`PDF illisible (${error.message}).`);
  }
  try {
    const { info = {}, metadata } = await document.getMetadata().catch(() => ({}));
    const xmpTitle = metadata?.get?.('dc:title');
    const meta = {
      titre: usableTitle(info.Title) ?? usableTitle(xmpTitle),
      auteur: String(info.Author ?? metadata?.get?.('dc:creator') ?? '').trim() || null,
      sujet: String(info.Subject ?? '').trim() || null,
      motsCles: String(info.Keywords ?? '').trim() || null,
    };

    const isbns = [];
    const addIsbns = (text, from) => {
      for (const isbn of findIsbns(text)) if (!isbns.some((entry) => entry.isbn === isbn)) isbns.push({ isbn, from });
    };
    addIsbns([meta.titre, meta.sujet, meta.motsCles, info.Title].filter(Boolean).join('\n'), 'métadonnées');

    const count = document.numPages;
    const numbers = [...new Set([
      ...Array.from({ length: Math.min(FIRST_PAGES, count) }, (_, index) => index + 1),
      ...Array.from({ length: Math.min(LAST_PAGES, count) }, (_, index) => count - index),
    ])];
    for (const number of numbers) {
      try {
        addIsbns(await pageText(document, number), `page ${number}`);
      } catch {
        // Page illisible (police manquante, image seule) : on passe à la suivante.
      }
    }

    const titles = [];
    if (meta.titre) titles.push({ text: [meta.titre, meta.auteur].filter(Boolean).join(' '), from: 'métadonnées' });
    const fromName = titleFromFileName(fileName);
    if (fromName && !titles.some(({ text }) => text.toLowerCase().includes(fromName.toLowerCase()))) {
      titles.push({ text: fromName, from: 'nom du fichier' });
    }
    return { pages: count, info: meta, isbns, titles };
  } finally {
    task.destroy(); // libère le worker et la mémoire du document
  }
}

/** Nom du service d'après l'adresse de partage (indicatif, corrigeable). */
export function cloudService(url) {
  let host;
  try {
    host = new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
  if (/(^|\.)(drive|docs)\.google\.com$/.test(host)) return 'Google Drive';
  if (/(^|\.)dropbox(usercontent)?\.com$|^db\.tt$/.test(host)) return 'Dropbox';
  if (/(^|\.)(onedrive\.live\.com|1drv\.ms|sharepoint\.com)$/.test(host)) return 'OneDrive';
  if (/(^|\.)icloud\.com$/.test(host)) return 'iCloud';
  if (/(^|\.)proton\.me$/.test(host)) return 'Proton Drive';
  if (/(^|\.)pcloud\.(com|link)$/.test(host)) return 'pCloud';
  if (/nextcloud|owncloud|cloud\./.test(host) || /\/s\/[\w-]+/.test(new URL(url).pathname)) return 'Nextcloud';
  return host;
}
