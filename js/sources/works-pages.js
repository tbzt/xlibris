// Pages d'œuvres de SensCritique et de Letterboxd (S175), adresse collée ou favori : films, séries, livres, BD, jeux vidéo, albums. Fonctions pures.
// Données schema.org (JSON-LD), relevées le 2026-12-31 (docs/samples/pages-oeuvres.json). L'ISBN d'un livre y est celui d'une édition quelconque : écarté.

import { genreFromLabels } from '../genre.js';
import { htmlToText, yearFrom } from './common.js';

const PATHS = { film: 'film', serie: 'serie', livre: 'livre', bd: 'bd', jeuvideo: 'jeuvideo', album: 'album' };
const WORKS = { Movie: 'film', TVSeries: 'serie', Book: 'livre', VideoGame: 'jeuvideo', MusicAlbum: 'album' };
const DATED = ['film', 'serie', 'jeuvideo', 'album']; // la date d'un livre n'est pas celle de votre édition
/** Genres anglais de Letterboxd (ceux de TMDB). */
const FRENCH = {
  Adventure: 'Aventure', Comedy: 'Comédie', Crime: 'Policier', Documentary: 'Documentaire', Drama: 'Drame', Family: 'Famille', Fantasy: 'Fantastique', History: 'Historique', Horror: 'Horreur',
  Music: 'Musique', Mystery: 'Mystère', 'Science Fiction': 'Science-fiction', 'TV Movie': 'Téléfilm', War: 'Guerre',
};
const names = (value) => [value ?? []].flat().map((one) => (typeof one === 'string' ? one : one?.name)?.trim()).filter(Boolean);

export function workToFields(blocks, url) {
  const work = blocks.find((block) => WORKS[block?.['@type']] && block.name);
  if (!work) return null;
  const type = PATHS[new URL(work.url ?? url).pathname.split('/')[1]] ?? WORKS[work['@type']];
  const onScreen = ['film', 'serie'].includes(type);
  const auteurs = names(onScreen ? work.director ?? work.creator : work.creator ?? work.author);
  const labels = names(work.genre).map((name) => FRENCH[name] ?? name);
  return {
    type,
    meta: {
      titre: work.name.trim(),
      titreOriginal: work.alternateName ?? null,
      serie: type === 'serie' ? work.name.trim() : null,
      auteurs: [...new Set(auteurs)],
      annee: DATED.includes(type) ? yearFrom(work.datePublished ?? (new URL(url).hostname === 'letterboxd.com' ? work.dateCreated ?? work.releasedEvent?.[0]?.startDate : null)) : null,
      ...(['livre', 'bd'].includes(type) ? genreFromLabels(labels) : { genre: labels[0] ?? null, styles: labels.slice(1) }),
      couvertureUrl: [work.image].flat()[0] ?? null,
    },
    notes: htmlToText(work.description),
    ids: { pageUrl: work.url ?? url },
  };
}
