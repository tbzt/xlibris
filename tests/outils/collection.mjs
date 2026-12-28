// Collection d'essai (S131) : ouvrages réels pour les titres et les noms, exemplaires, dates, prêts et lectures inventés.
const L = (titre, contributions, editeur, annee, more = {}) => ({ type: 'livre', titre, contributions, editeur, annee, ...more });
const people = (text) => text.split(' ; ').map((part) => { const [nom, role = 'auteur'] = part.split(' / '); return { nom, role: KEYS[role] ?? role }; });
const KEYS = { scénariste: 'scenariste', réalisateur: 'realisateur', 'auteur adapté': 'adapte' };
const RAW = [
  L('La Horde du Contrevent', 'Alain Damasio', 'La Volte', 2004, { genre: 'Science-fiction', pages: 521 }),
  L('Les Furtifs', 'Alain Damasio', 'La Volte', 2019, { genre: 'Science-fiction', pages: 688 }),
  L('La Zone du Dehors', 'Alain Damasio', 'La Volte', 2007, { genre: 'Science-fiction', pages: 490 }),
  L('Neuromancien', 'William Gibson ; Jean Bonnefoy / traducteur', 'J\'ai lu', 1988, { genre: 'Science-fiction', titreOriginal: 'Neuromancer', univers: 'La Conurb', pages: 320 }),
  L('Comte Zéro', 'William Gibson ; Jean Bonnefoy / traducteur', 'J\'ai lu', 1988, { genre: 'Science-fiction', titreOriginal: 'Count Zero', univers: 'La Conurb', pages: 320 }),
  L('Le Guide du voyageur galactique', 'Douglas Adams ; Jean Bonnefoy / traducteur', 'Denoël', 1982, { genre: 'Science-fiction', titreOriginal: 'The Hitchhiker\'s Guide to the Galaxy', pages: 272 }),
  L('La Main gauche de la nuit', 'Ursula K. Le Guin ; Jean Bailhache / traducteur', 'Le Livre de poche', 2006, { genre: 'Science-fiction', titreOriginal: 'The Left Hand of Darkness', pages: 352 }),
  L('Les Dépossédés', 'Ursula K. Le Guin ; Henry-Luc Planchat / traducteur', 'Le Livre de poche', 2006, { genre: 'Science-fiction', titreOriginal: 'The Dispossessed', pages: 448 }),
  L('Terremer', 'Ursula K. Le Guin ; Philippe Hupp / traducteur ; Françoise Maillet / traducteur', 'Le Livre de poche', 2007, { genre: 'Fantasy', pages: 703 }),
  L('L\'Affaire Charles Dexter Ward', 'H. P. Lovecraft ; Jacques Papy / traducteur', 'J\'ai lu', 1972, { genre: 'Horreur', univers: 'Mythe de Cthulhu', pages: 185 }),
  L('Dans l\'abîme du temps', 'H. P. Lovecraft ; Jacques Papy / traducteur', 'Denoël', 1991, { genre: 'Horreur', univers: 'Mythe de Cthulhu', pages: 250 }),
  L('Les Montagnes hallucinées', 'H. P. Lovecraft ; François Baranger / illustrateur', 'Bragelonne', 2019, { genre: 'Horreur', univers: 'Mythe de Cthulhu', pages: 64 }),
  L('L\'Appel de Cthulhu illustré', 'H. P. Lovecraft ; François Baranger / illustrateur ; Maxime Le Dain / traducteur', 'Bragelonne', 2017, { genre: 'Horreur', univers: 'Mythe de Cthulhu', pages: 64 }),
  L('Malpertuis', 'Jean Ray', 'Alma', 2017, { genre: 'Fantastique', pages: 280 }),
  L('Si par une nuit d\'hiver un voyageur', 'Italo Calvino ; Danièle Sallenave / traducteur ; François Wahl / traducteur', 'Seuil', 1981, { genre: 'Roman', pages: 288 }),
  L('Les Villes invisibles', 'Italo Calvino ; Jean Thibaudeau / traducteur', 'Seuil', 1974, { genre: 'Roman', pages: 189 }),
  L('Espèces d\'espaces', 'Georges Perec', 'Galilée', 1974, { genre: 'Essai', pages: 128 }),
  L('La Vie mode d\'emploi', 'Georges Perec', 'Hachette', 1978, { genre: 'Roman', pages: 700 }),
  L('Penser/Classer', 'Georges Perec', 'Hachette', 1985, { genre: 'Essai', pages: 185 }),
  ...[1, 2, 3, 5, 6].map((tome) => ({ type: 'bd', titre: ['', 'La Mort blanche', 'La Fièvre d\'Urbicande', 'La Tour', '', 'Brüsel', 'L\'Enfant penchée'][tome], contributions: 'Benoît Peeters / scénariste ; François Schuiten / dessinateur', editeur: 'Casterman', annee: 1983 + tome * 2, serie: 'Les Cités obscures', tome: String(tome), univers: 'Les Cités obscures', genre: 'Fantastique' })),
  { type: 'bd', titre: 'L\'Incal noir', contributions: 'Alejandro Jodorowsky / scénariste ; Moebius / dessinateur', editeur: 'Les Humanoïdes associés', annee: 1981, serie: 'L\'Incal', tome: '1', genre: 'Science-fiction' },
  { type: 'bd', titre: 'L\'Incal lumière', contributions: 'Alejandro Jodorowsky / scénariste ; Moebius / dessinateur', editeur: 'Les Humanoïdes associés', annee: 1982, serie: 'L\'Incal', tome: '2', genre: 'Science-fiction' },
  { type: 'bd', titre: 'Arzach', contributions: 'Moebius', editeur: 'Les Humanoïdes associés', annee: 1976, genre: 'Fantastique' },
  { type: 'bd', titre: 'Le Garage hermétique', contributions: 'Moebius', editeur: 'Les Humanoïdes associés', annee: 1979, genre: 'Science-fiction' },
  { type: 'comics', titre: 'Watchmen', contributions: 'Alan Moore / scénariste ; Dave Gibbons / dessinateur ; Jean-Patrick Manchette / traducteur', editeur: 'Zenda', annee: 1987, genre: 'Super-héros' },
  { type: 'comics', titre: 'From Hell', contributions: 'Alan Moore / scénariste ; Eddie Campbell / dessinateur ; Jean-Paul Jennequin / traducteur', editeur: 'Delcourt', annee: 2000, genre: 'Policier' },
  { type: 'comics', titre: 'Providence', contributions: 'Alan Moore / scénariste ; Jacen Burrows / dessinateur', editeur: 'Panini Comics', annee: 2016, genre: 'Horreur', univers: 'Mythe de Cthulhu', serie: 'Providence', tome: '1' },
  ...[1, 2, 3, 4].map((tome) => ({ type: 'manga', titre: `L'Atelier des sorciers`, contributions: 'Kamome Shirahama ; Fédoua Lamodière / traducteur', editeur: 'Pika', annee: 2017 + tome, serie: 'L\'Atelier des sorciers', tome: String(tome), genre: 'Fantasy' })),
  { type: 'manga', titre: 'Les Montagnes hallucinées', contributions: 'Gou Tanabe ; H. P. Lovecraft / auteur adapté', editeur: 'Ki-oon', annee: 2018, serie: 'Les chefs-d\'œuvre de Lovecraft', tome: '1', genre: 'Horreur', univers: 'Mythe de Cthulhu' },
  ...['Livre de base', 'Manuel du Gardien', 'Les Masques de Nyarlathotep', 'Terres de Lovecraft'].map((sous, index) => ({ type: 'jdr', titre: index ? sous : 'L\'Appel de Cthulhu', sousTitre: index ? undefined : sous, contributions: `Sandy Petersen${index ? ' ; Loïc Muzy / illustrateur' : ' ; Lynn Willis ; Loïc Muzy / illustrateur'}`, editeur: 'Edge', annee: 2015 + index, gamme: 'L\'Appel de Cthulhu', univers: 'Mythe de Cthulhu', styles: ['Horreur', 'Enquête'] })),
  ...['Shadowrun, 6e édition', 'Berlin 2080', 'Tir Tairngire'].map((titre, index) => ({ type: 'jdr', titre, contributions: index === 2 ? 'Nigel D. Findley' : 'Collectif', editeur: index === 2 ? 'Descartes' : 'Black Book Éditions', annee: [2020, 2021, 1996][index], gamme: 'Shadowrun', univers: 'Sixième Monde', styles: ['Cyberpunk'] })),
  { type: 'jdr', titre: 'Ptolus', contributions: 'Monte Cook ; Loïc Muzy / illustrateur', editeur: 'Black Book Éditions', annee: 2009, gamme: 'Ptolus', styles: ['Médiéval-fantastique'] },
  { type: 'album', titre: 'Kid A', contributions: 'Radiohead', editeur: 'Parlophone', annee: 2000, genre: 'Electronic', styles: ['Alternative Rock', 'Experimental'], supports: ['vinyle'] },
  { type: 'album', titre: 'In Rainbows', contributions: 'Radiohead', editeur: 'XL Recordings', annee: 2007, genre: 'Rock', styles: ['Alternative Rock'], supports: ['cd'] },
  { type: 'album', titre: 'Mezzanine', contributions: 'Massive Attack', editeur: 'Virgin', annee: 1998, genre: 'Electronic', styles: ['Trip Hop'], supports: ['vinyle'] },
  { type: 'album', titre: 'Dummy', contributions: 'Portishead', editeur: 'Go! Beat', annee: 1994, genre: 'Electronic', styles: ['Trip Hop'], supports: ['cd'] },
  { type: 'film', titre: 'Stalker', contributions: 'Andreï Tarkovski / réalisateur', editeur: 'Potemkine', annee: 2017, supports: ['bluray'], genre: 'Science-fiction' },
  { type: 'film', titre: 'Dune', contributions: 'David Lynch / réalisateur', editeur: 'Opening', annee: 2001, supports: ['dvd'], genre: 'Science-fiction' },
  { type: 'jeu', titre: 'Horreur à Arkham', contributions: 'Richard Launius', editeur: 'Edge', annee: 2006, supports: ['boite'], univers: 'Mythe de Cthulhu', joueursMin: 1, joueursMax: 8 },
  { type: 'livre', titre: 'Le Chant de la mutation', contributions: 'Jean Bonnefoy / traducteur', editeur: 'Inculte', annee: 2015, genre: 'Roman', possession: 'wishlist' },
];
const slug = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w]+/g, '-').toLowerCase();
/** copies : combien de fois la collection est répétée (essai de tenue sur plusieurs milliers de volumes). */
export function essai(copies = 1) {
  const items = [];
  const readings = {};
  for (let copy = 0; copy < copies; copy += 1) RAW.forEach(({ type, possession = 'possede', supports = ['papier'], contributions, univers, ...meta }, index) => {
    const id = `${slug(meta.titre)}-${meta.tome ?? index}${copy ? `-c${copy}` : ''}`;
    const month = String((index % 12) + 1).padStart(2, '0');
    const roles = people(contributions).map((entry) => (type === 'album' ? { ...entry, role: 'artiste' } : entry));
    const main = roles.filter(({ role }) => !['traducteur', 'adapte'].includes(role)).map(({ nom }) => nom);
    if (copy) meta = { ...meta, titre: `${meta.titre} (${copy})`, ...(meta.serie ? { serie: `${meta.serie} ${copy}` } : {}) };
    items.push({
      id, type, possession, supports, ids: {},
      meta: { langue: 'fr', ...meta, auteurs: main.length ? main : roles.map(({ nom }) => nom), contributions: roles, ...(index % 7 === 5 ? {} : { couvertureUrl: `https://couvertures.exemple/${id}.svg` }) },
      ...(univers ? { univers: { valeur: univers, deduit: false } } : {}),
      ...(index === 3 ? { prets: [{ a: 'Julien', depuis: '2026-08-02', rendu: null }] } : {}),
      dos: { couleur: ['#6b3a2e', '#2f4a54', '#54603a', '#5a3f5e', '#7a5a2c', '#33415c'][index % 6] },
      sources: [{ nom: type === 'album' ? 'discogs' : 'bnf', date: '2026-11-02', champs: Object.keys(meta).concat('auteurs', 'contributions') }],
      dates: { ajout: `2026-${month}-05T10:00:00.000Z`, maj: `2026-${month}-05T10:00:00.000Z` },
    });
    if (index % 3 === 0 && !['album', 'film', 'jeu'].includes(type)) readings[id] = { bibliotheque: 'moi', item: id, lecture: { statut: index % 2 ? 'pile' : 'lu', debut: null, fin: index % 2 ? null : `2026-${month}-20` }, etats: [], volume: { type, titre: meta.titre }, maj: '2026-12-01T00:00:00.000Z' };
  });
  return { items, readings };
}

/** Couverture dessinée d'après l'adresse demandée : aucun réseau, aucune image d'éditeur. */
export function couverture(url) {
  const name = decodeURIComponent(url.split('/').at(-1));
  let seed = 7;
  for (const char of name) seed = (seed * 31 + char.codePointAt(0)) % 100003;
  const [ground, figure] = [['#d9482b', '#f3e4c4'], ['#1f3c4d', '#e9b949'], ['#efe6d5', '#23201c'], ['#2f5d50', '#efc9a0'], ['#7a2438', '#f0dcc4'], ['#c7b299', '#3a2a4d']][seed % 6];
  const shape = [`<circle cx="150" cy="200" r="${70 + seed % 60}"/>`, `<path d="M30 ${330 - seed % 90}L150 ${70 + seed % 80}L270 ${330 - seed % 90}Z"/>`, `<path d="M40 90H260V130H40ZM40 170H${120 + seed % 140}V210H40ZM40 250H260V290H40Z"/>`, `<path d="M150 60a140 140 0 0 1 0 280z"/>`][seed % 4];
  const [w, h] = /kid-a|rainbows|mezzanine|dummy/.test(name) ? [300, 300] : [300, 440];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${ground}"/><g fill="${figure}">${shape}</g></svg>`;
}
