// La réserve (S135, style Cabinet, grand écran) : toute la collection affichée, un trait par volume, dans l'ordre du mur. Fonctions pures.
// Pas sur téléphone : la première couverture doit y venir vite (S40, D9 : barre d'accès aux rayons retirée à la demande de l'utilisateur).

import { tileScale } from './spine.js';

export const RESERVE_MIN = 40; // en dessous, le mur se parcourt d'un geste
const MAX_STICKS = 420; // un trait par volume jusque-là ; au-delà, un volume sur tant est dessiné, sinon les traits se confondent

/**
 * groups : groupes du mur, réunis par salle ({ salle, rayon, items }). → { volumes: [item] (dans l'ordre), salles: [{ salle, nom, debut, nombre }],
 * traits: [{ salle, d }] } ; d : un tracé par salle, dans un cadre de volumes.length sur 100, posé en pied.
 */
export function reserveOf(groups) {
  const volumes = [];
  const salles = [];
  for (const { salle, rayon, items } of groups) {
    if (salles.at(-1)?.salle !== salle) salles.push({ salle, nom: rayon, debut: volumes.length, nombre: 0 });
    salles.at(-1).nombre += items.length;
    volumes.push(...items);
  }
  const step = Math.max(1, volumes.length / MAX_STICKS);
  const heights = volumes.map(tileScale);
  const tallest = Math.max(...heights, 1);
  const traits = salles.map(({ salle, debut, nombre }) => {
    let d = '';
    for (let at = debut; at < debut + nombre - 1e-6; at += step) {
      const index = Math.floor(at);
      const uneven = 1 - ((Math.imul(index + 1, 2654435761) >>> 28) / 15) * .22; // des dos voisins ne sont jamais tout à fait de niveau
      const height = Math.round((heights[index] / tallest) * uneven * 1000) / 10;
      d += `M${round(at)} 100V${round(100 - height)}H${round(Math.min(at + step * .72, debut + nombre))}V100Z`;
    }
    return { salle, d };
  });
  return { volumes, salles, traits };
}
const round = (value) => Math.round(value * 100) / 100;
