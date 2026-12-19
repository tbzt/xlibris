// Essai des sources : interroge chaque adaptateur et affiche les candidats bruts, sans rien enregistrer.

import { parseCode } from '../isbn.js';
import { SOURCE_LABELS, activeSources, currentKeys, sourcesForCode } from '../sources/index.js';
import { el } from './dom.js';

const FIELD_LABELS = {
  titre: 'Titre', sousTitre: 'Sous-titre', auteurs: 'Auteur(s)', editeur: 'Éditeur', collection: 'Collection',
  serie: 'Série', tome: 'Tome', annee: 'Année', pages: 'Pages', langue: 'Langue', prixInitial: 'Prix d\'origine',
  edition: 'Édition', ean: 'EAN', mbid: 'MusicBrainz', isbn: 'ISBN', bnfArk: 'Notice BnF', olid: 'Open Library', googleId: 'Google Books',
};

function display(key, value) {
  if (key === 'prixInitial') return `${value.montant.toLocaleString('fr')} ${value.devise}`;
  if (key === 'bnfArk') return el('a', { href: `https://catalogue.bnf.fr/${value}`, target: '_blank', rel: 'noopener noreferrer' }, value);
  if (key === 'googleId') return el('a', { href: `https://books.google.com/books?id=${encodeURIComponent(value)}`, target: '_blank', rel: 'noopener noreferrer' }, value);
  if (key === 'mbid') return el('a', { href: `https://musicbrainz.org/release/${encodeURIComponent(value)}`, target: '_blank', rel: 'noopener noreferrer' }, value);
  if (key === 'olid') return el('a', { href: `https://openlibrary.org/books/${value}`, target: '_blank', rel: 'noopener noreferrer' }, value);
  return Array.isArray(value) ? value.join(', ') : String(value);
}

function candidateCard({ confidence, fields }) {
  const { couvertureUrl, ...meta } = fields.meta ?? {};
  const rows = Object.entries({ ...meta, ...fields.ids }).filter(([key]) => FIELD_LABELS[key]);
  return el('li', { className: 'candidate' },
    couvertureUrl && el('img', { src: couvertureUrl, alt: '', loading: 'lazy' }),
    el('dl', {},
      ...rows.map(([key, value]) => el('div', {}, el('dt', {}, FIELD_LABELS[key]), el('dd', {}, display(key, value)))),
      el('div', {}, el('dt', {}, 'Confiance'), el('dd', {}, confidence.toLocaleString('fr')))));
}

async function runSource(source, input, isCode, keys) {
  const started = performance.now();
  try {
    const candidates = await (isCode ? source.lookupByCode(input, keys) : source.search(input, keys));
    return { source, candidates, ms: performance.now() - started };
  } catch (error) {
    return { source, error: error.message, ms: performance.now() - started };
  }
}

function sourceSection({ source, candidates, error, ms }) {
  const time = `${(ms / 1000).toLocaleString('fr', { maximumFractionDigits: 1 })} s`;
  const summary = error ?? (candidates.length > 1 ? `${candidates.length} notices` : `${candidates.length} notice`);
  return el('section', { className: 'source-result' },
    el('h2', {}, SOURCE_LABELS[source.name], el('span', { className: 'note' }, ` — ${summary}, ${time}`)),
    candidates?.length ? el('ol', { className: 'candidates' }, ...candidates.map(candidateCard)) : null);
}

export function renderSourcesTest(root) {
  const input = el('input', { id: 'source-query', type: 'search', autocomplete: 'off', placeholder: 'ISBN, ou titre et auteur' });
  const status = el('p', { role: 'status' });
  const results = el('div');
  const form = el('form', {},
    el('div', { className: 'field' },
      el('label', { htmlFor: 'source-query' }, 'ISBN ou recherche'),
      el('div', { className: 'field-row' }, input, el('button', { className: 'primary' }, 'Interroger'))));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    const code = parseCode(text);
    const isCode = Boolean(code);
    if (/^[\d\s-]{9,}X?$/i.test(text) && !code) {
      status.textContent = 'Ce numéro n\'est ni un ISBN ni un code-barres valide (clé de contrôle).';
      return;
    }
    status.textContent = isCode ? `Recherche du code ${code.isbn13 ?? code.code}…` : `Recherche de « ${text} »…`;
    results.replaceChildren();
    const keys = currentKeys();
    const sources = isCode ? sourcesForCode(code.kind, keys) : activeSources(keys);
    const outcomes = await Promise.all(sources.map((source) => runSource(source, text, isCode, keys)));
    status.textContent = 'Terminé. Rien n\'a été ajouté à la bibliothèque.';
    results.replaceChildren(...outcomes.map(sourceSection));
  });

  root.replaceChildren(
    el('h1', {}, 'Essai des sources'),
    el('p', { className: 'note' }, 'Outil de mise au point : affiche ce que chaque source renvoie (livres par ISBN, disques par EAN), sans fusion ni enregistrement.'),
    form, status, results);
}
