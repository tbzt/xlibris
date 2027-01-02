// Une collection de la forme d'une vraie (S204) : une centaine d'îles, des gammes, des disques à plusieurs styles qui relient des îles dont
// certaines n'émergent que bien plus tard. Tirage fixe d'après seed.
const STYLES = ['Alternative Rock', 'Math Rock', 'Garage Rock', 'Indie Rock', 'Folk Rock', 'Hardcore', 'Emo', 'Jazz', 'Country', 'Experimental', 'Shoegaze', 'Ambient', 'Post Rock', 'Noise', 'Dub', 'Techno', 'House', 'Soul', 'Funk', 'Punk'];
const GENRES = ['Fantasy', 'Fantastique', 'Historique', 'Policier', 'Humour', 'Science Fiction', 'Urban fantasy', 'Pulp / Aventure', 'Essai', 'Poésie'];

export function variedShelf(seed = 1, count = 500) {
  let state = seed * 7919 + 1;
  const draw = (n) => { state = (state * 16807) % 2147483647; return state % n; };
  return Array.from({ length: count }, (_, i) => {
    const kind = ['jdr', 'jdr', 'jdr', 'album', 'album', 'livre', 'bd'][draw(7)];
    const size = Math.min(draw(70), draw(70)); // quelques grandes gammes, beaucoup de petites
    const styles = kind === 'album' ? [...new Set(Array.from({ length: 1 + draw(4) }, () => STYLES[draw(STYLES.length)]))] : kind === 'livre' && draw(2) ? [GENRES[draw(GENRES.length)]] : [];
    const month = String(1 + draw(12)).padStart(2, '0');
    return {
      id: `s${seed}v${i}`, type: kind, possession: 'possede', supports: [kind === 'album' ? 'vinyle' : 'papier'], sources: [], dates: { ajout: `2026-${month}-11T10:00:00Z` },
      lecture: draw(4) ? { statut: null } : { statut: 'lu', fin: `2026-${month}-19` },
      meta: { titre: `Volume ${i}`, auteurs: [`Nom ${draw(150)}`], styles, ...(draw(9) ? { annee: 1975 + draw(50) } : {}), ...(kind === 'jdr' ? { gamme: `Gamme ${size}` } : {}), ...(kind === 'livre' && draw(5) ? { genre: GENRES[draw(GENRES.length)] } : {}), ...(kind === 'album' ? { genre: 'Rock' } : {}) },
    };
  });
}
