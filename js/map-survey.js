// Le relevé de la carte (S101, suite de docs/revue-experience-5.md) : l'archipel, les marées et Dériver mesurés sur la vraie
// collection, pour que les essais T1 à T4 de la revue se fassent en deux minutes. Fonctions pures, sur l'appareil : rien
// n'est enregistré ni envoyé ; le texte à copier ne porte que des nombres et les noms des plus grandes îles (genres ou
// catégories), jamais un titre ni un auteur.

import { driftFrom, isDense, islandsOf } from './drift.js';
import { isOnShelf } from './finds.js';
import { compareItems } from './spine.js';
import { TIDES, arrivalSource, catalogueBurst, monthText, tideYears } from './tide.js';

export const DRIFT_SAMPLE = 50;
const TOP = 5;

/** La carte : îles de genre ou de style, de catégorie, rivage, plus grandes îles, liens. items : ceux sur l'étagère. */
export function surveyMap(items) {
  const { islands, links } = islandsOf(items);
  const shore = islands.find(({ id }) => id === '');
  return {
    volumes: items.length,
    genres: islands.filter(({ id, categorie, gamme }) => id && !categorie && !gamme).length,
    categories: islands.filter(({ categorie }) => categorie).length,
    gammes: islands.filter(({ gamme }) => gamme).length, // S102
    volumesEnGamme: islands.filter(({ gamme }) => gamme).reduce((sum, { items: members }) => sum + members.length, 0),
    jdrSansGamme: islands.find(({ id }) => id === '§jdr')?.items.length ?? 0,
    ilesDeStyle: islands.filter(({ parStyle }) => parStyle).length, // S103 : îles où un disque est rangé par un style partagé
    disquesParStyle: islands.reduce((sum, { parStyle }) => sum + parStyle, 0),
    disquesParGenre: islands.reduce((sum, { parGenre }) => sum + parGenre, 0),
    rivage: shore?.items.length ?? 0,
    plusGrandes: islands.filter(({ id }) => id).slice(0, TOP).map(({ nom, categorie, gamme, items: members }) => ({ nom, categorie, gamme, volumes: members.length })),
    uneSeule: islands.filter(({ id, categorie, gamme, items: members }) => id && !categorie && !gamme && members.length === 1).length,
    liens: links.length,
    dense: isDense({ links, islands }),
  };
}

/** Les marées : années extrêmes, nombre d'années, volumes sans date ; arrivées par achat ou par saisie, grande saisie. */
export function surveyTides(items) {
  const tides = Object.fromEntries(Object.keys(TIDES).map((tide) => {
    const { years, undated } = tideYears(items, tide);
    return [tide, { premiere: years[0] ?? null, derniere: years.at(-1) ?? null, annees: years.length, sansDate: undated }];
  }));
  const sources = { achat: 0, catalogue: 0 };
  for (const item of items) {
    const source = arrivalSource(item);
    if (source) sources[source] += 1;
  }
  return { ...tides, arriveesParAchat: sources.achat, arriveesParSaisie: sources.catalogue, grandeSaisie: catalogueBurst(items) };
}

/**
 * Dériver sur un échantillon : DRIFT_SAMPLE volumes pris à intervalle régulier dans l'ordre de la collection (le même à
 * chaque relevé) ; pour chaque raison, combien de voisins la portent, et combien de volumes n'ont aucun voisin.
 */
export function surveyDrift(items, sample = DRIFT_SAMPLE) {
  const sorted = [...items].sort(compareItems);
  const step = Math.max(1, sorted.length / sample);
  const picked = Array.from({ length: Math.min(sample, sorted.length) }, (_, index) => sorted[Math.floor(index * step)]);
  const raisons = { auteur: 0, editeur: 0, style: 0, genre: 0, annee: 0 };
  let sansVoisin = 0;
  for (const item of picked) {
    const { voisins } = driftFrom(item, items);
    if (!voisins.length) sansVoisin += 1;
    for (const { sorte } of voisins) raisons[sorte] += 1;
  }
  return { echantillon: picked.length, raisons, sansVoisin };
}

/** Tout le relevé, sur les volumes de l'étagère (possédés, emprunts en cours), comme l'archipel. */
export function surveyCollection(items) {
  const shelf = items.filter(isOnShelf);
  return { carte: surveyMap(shelf), marees: surveyTides(shelf), deriver: surveyDrift(shelf) };
}

const span = ({ premiere, derniere, annees, sansDate }) => (annees ? `${premiere} à ${derniere} (${annees} années), ${sansDate} sans date` : `aucune date, ${sansDate} sans date`);

/**
 * Le texte à copier. device : mesure sur l'appareil ({ largeur, ouvertureMs, zoomMs, nomsAffiches, nomsTotal }) ou null.
 * withNames : avec les noms des plus grandes îles.
 */
export function surveyText({ carte, marees, deriver }, device = null, { withNames = true, version = '' } = {}) {
  const { raisons } = deriver;
  return [
    `Relevé de la carte${version ? `, version ${version}` : ''}`,
    `Carte : ${carte.volumes} volumes ; ${carte.genres} îles de genre ou de style (${carte.uneSeule} d'un seul volume), ${carte.categories} de catégorie, ${carte.gammes} de gamme (${carte.volumesEnGamme} volumes) ; ${carte.jdrSansGamme} jeux de rôle dans l'île de catégorie ; disques : ${carte.disquesParStyle} par un style partagé (${carte.ilesDeStyle} îles), ${carte.disquesParGenre} par leur genre faute de style partagé ; ${carte.rivage} livres sur le rivage ; ${carte.liens} liens${carte.dense ? ' (traits cachés hors de l\'île choisie)' : ''}.`,
    `Plus grandes îles : ${carte.plusGrandes.map(({ nom, categorie, gamme, volumes }, index) => `${withNames ? nom : `île ${index + 1}`}${gamme ? ' (gamme)' : categorie ? ' (catégorie)' : ''} ${volumes}`).join(', ') || 'aucune'}.`,
    device ? `Cet appareil (${device.largeur} px) : ouverture ${device.ouvertureMs} ms, un cran de zoom ${device.zoomMs} ms ; en plan général, ${device.nomsAffiches} noms affichés sur ${device.nomsTotal}.` : 'Cet appareil : non mesuré.',
    ...(device?.mer ? [`Mer (essai S111) : ${device.mer.cotes} côtes, ${device.mer.points} points de contour, carte de ${device.mer.largeur} × ${device.mer.hauteur} ; calcul de l'archipel ${device.mer.calculMs} ms, couche de mer posée en ${String(device.mer.poseMs).replace('.', ',')} ms, ${device.mer.affichageMs == null ? 'affichage non mesuré (page cachée)' : `affichage + ${device.mer.affichageMs} ms environ`} (médiane de trois).`] : []),
    `Marée années d'édition : ${span(marees.parutions)}.`,
    `Marée arrivées : ${span(marees.arrivees)} ; ${marees.arriveesParAchat} par la date d'achat, ${marees.arriveesParSaisie} par l'entrée au catalogue${marees.grandeSaisie ? ` ; grande saisie : ${marees.grandeSaisie.count} volumes en ${monthText(marees.grandeSaisie.month)}` : ''}.`,
    `Marée lectures : ${span(marees.lectures)}.`,
    `Dériver (${deriver.echantillon} volumes) : auteur ${raisons.auteur}, éditeur ${raisons.editeur}, style ${raisons.style}, genre ${raisons.genre}, année ${raisons.annee} ; sans voisin ${deriver.sansVoisin}.`,
  ].join('\n');
}
