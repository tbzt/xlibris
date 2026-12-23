// Ex-libris proposés d'après la bibliothèque (S80) : ses thèmes donnent le motif, ses couvertures la couleur. Fonctions pures.

import { isMusicType } from './catalog.js';
import { COLORS } from './profile.js';
import { normalize } from './search.js';

/** Thème : nom, reconnaissance, habillage qui lui va. poids : un thème général cède devant un thème précis. */
const THEMES = [
  { motif: 'tentacule', nom: 'l\'horreur', test: /cthulhu|lovecraft|horreur|epouvante/, cadre: 'cartouche', ornement: 'vague', lettrage: 'capitales' },
  { motif: 'dragon', nom: 'la fantasy', test: /fantasy|dragon|donjon|sorcier|elfe/, cadre: 'arche', ornement: 'losange', lettrage: 'elzevir' },
  { motif: 'fusee', nom: 'la science-fiction', test: /science.fiction|cyberpunk|shadowrun|space|anticipation|star wars|star trek/, cadre: 'creuse', ornement: 'etoiles', lettrage: 'grasse' },
  { motif: 'loupe', nom: 'l\'enquête', test: /polic|enquete|thriller|detective|noir\b|espionnage/, cadre: 'double', ornement: 'aucun', lettrage: 'capitales' },
  { motif: 'crane', nom: 'les ombres', test: /vampire|zombie|warhammer|gothique|fantome/, cadre: 'cartouche', ornement: 'losange', lettrage: 'capitales' },
  { motif: 'epee', nom: 'la chevalerie', test: /medieval|chevali|arthur|viking|mousquetaire/, cadre: 'arche', ornement: 'losange', lettrage: 'capitales' },
  { motif: 'navire', nom: 'l\'aventure', test: /aventure|voyage|marin|pirate|exploration/, cadre: 'creuse', ornement: 'vague', lettrage: 'elzevir' },
  { motif: 'lune', nom: 'le merveilleux', test: /fantastique|conte|merveilleux|onirique/, cadre: 'perles', ornement: 'etoiles', lettrage: 'cursive' },
  { motif: 'hibou', nom: 'le savoir', test: /essai|philosophie|documentaire|sciences|histoire|biographie/, cadre: 'double', ornement: 'losange', lettrage: 'capitales' },
  { motif: 'plume', nom: 'la poésie', test: /poesie|theatre|nouvelles/, cadre: 'feuilles', ornement: 'rameau', lettrage: 'cursive' },
  { motif: 'chat', nom: 'la jeunesse', test: /jeunesse|enfant/, cadre: 'perles', ornement: 'etoiles', lettrage: 'grasse' },
  { motif: 'masque', nom: 'l\'humour', test: /humour|comedie|satire/, cadre: 'perles', ornement: 'aucun', lettrage: 'grasse' },
  { motif: 'fleur', nom: 'la nature', test: /nature|jardin|romance|cuisine/, cadre: 'feuilles', ornement: 'rameau', lettrage: 'elzevir' },
  { motif: 'vinyle', nom: 'la musique', type: isMusicType, poids: 0.7, cadre: 'double', ornement: 'losange', lettrage: 'grasse' },
  { motif: 'de', nom: 'le jeu', type: (type) => ['jdr', 'jeu', 'livrejeu'].includes(type), poids: 0.6, cadre: 'cartouche', ornement: 'losange', lettrage: 'elzevir' },
  { motif: 'livre', nom: 'le roman', test: /roman/, poids: 0.5, cadre: 'double', ornement: 'losange', lettrage: 'elzevir' },
];
const LEAST = 3; // volumes : en dessous, ce n'est pas un goût

/** Teintes des couleurs de COLORS, en degrés ; l'ardoise reçoit les gris. */
const HUES = [345, 152, 217, 37, 310, null, 22, 184];
const GREY = COLORS.indexOf('Ardoise');
function nearestColor(hex) {
  const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255);
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
  const gap = max - min;
  if (gap < 0.06) return GREY;
  const hue = ((max === r ? (g - b) / gap : max === g ? 2 + (b - r) / gap : 4 + (r - g) / gap) * 60 + 360) % 360;
  const far = (other) => (other == null ? Infinity : Math.min(Math.abs(hue - other), 360 - Math.abs(hue - other)));
  return HUES.reduce((best, other, index) => (far(other) < far(HUES[best]) ? index : best), 0);
}

/** Couleurs les plus présentes sur les dos, la première d'abord : [rang dans COLORS]. */
export function shelfColors(items) {
  const counts = new Map();
  for (const { dos } of items) {
    if (!/^#[\da-f]{6}$/i.test(dos?.couleur ?? '')) continue;
    const color = nearestColor(dos.couleur);
    counts.set(color, (counts.get(color) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([color]) => color);
}

/** Trois propositions au plus : [{ dessin: { motif, couleur, cadre, ornement, lettrage, papier }, raison }], la plus marquée d'abord. */
export function suggestExlibris(items) {
  const owned = items.filter(({ possession }) => possession === 'possede');
  const texts = owned.map(({ type, meta, univers }) => ({ type, text: normalize([meta.genre, ...(meta.styles ?? []), meta.gamme, meta.serie, meta.collection, univers?.valeur].filter(Boolean).join(' ')) }));
  const colors = shelfColors(owned);
  return THEMES.map((theme) => ({ theme, nombre: texts.filter(({ type, text }) => (theme.type ? theme.type(type) : theme.test.test(text))).length }))
    .filter(({ nombre }) => nombre >= LEAST)
    .sort((a, b) => b.nombre * (b.theme.poids ?? 1) - a.nombre * (a.theme.poids ?? 1))
    .slice(0, 3)
    .map(({ theme: { motif, cadre, ornement, lettrage, nom }, nombre }, index) => ({
      dessin: { motif, cadre, ornement, lettrage, papier: index === 1 ? 'ivoire' : 'teinte', couleur: colors[index % Math.max(1, colors.length)] ?? index },
      raison: `Pour ${nom}\u00a0: ${nombre.toLocaleString('fr')}\u00a0volumes`,
    }));
}
