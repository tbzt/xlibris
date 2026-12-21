# Revue design n° 3 — 2026-12-21 (version 1.22.0)

> **Nature de ce document.** Revue de l'apparence et du ressenti (« design et feel »), demandée par l'utilisateur après S38. Comme les revues n° 1 et 2, elle est faite sans utilisateur réel : toute l'application est rendue avec le vrai code, seul le store (Firebase) est remplacé par une copie en mémoire du jeu fictif (15 volumes). Rendu au format téléphone (375 × 812) et ordinateur (1 280 × 800), dans les trois thèmes (Vélin, Acajou, Nuit). Contrastes calculés d'après `css/themes.css` (formule WCAG 2.x).
> Chaque constat porte une marque :
> - **[vu]** : constaté dans le navigateur ou mesuré ;
> - **[hyp.]** : hypothèse de ressenti, à confirmer sur le téléphone.
>
> Non couverts : un vrai téléphone (gestes, inertie du défilement), une grande collection, de vraies couvertures.

---

## 1. Ce qui marche (à garder)

- Identité : Cormorant Garamond pour les titres, Inter pour le texte, dos en cuir et filets dorés ; les trois thèmes ont du caractère, Acajou en particulier.
- Texte lisible partout : texte secondaire à 4,65:1 au moins, accent à 4,85:1 au moins, dans les trois thèmes **[vu]**.
- Repli des rayons et catégories (S38) : fluide, confirmé sur le téléphone.
- Barre de recherche collante, fiche en panneau latéral collant sur ordinateur, vibrations déjà présentes (scan réussi, appui maintenu).

## 2. Constats et recommandations

Priorité : **P1** = se remarque à chaque visite ; **P2** = gêne réelle ou manque de finition visible ; **P3** = amélioration.

| # | Constat | Recommandation | Prio. |
|---|---|---|---|
| D1 | **Téléphone : la première couverture arrive à 519 px**, soit 64 % du premier écran, après le titre, la recherche, « Affichage », les raccourcis, « Filtres », le rappel d'emprunt et « Tout replier » **[vu]**. | Titre « Bibliothèque » plus petit sur téléphone (ou qui se replie au défilement) ; rappel d'emprunt sur une ligne ; « Tout replier / déplier » rangés dans le menu Affichage ou à droite de la première ligne de rayon ; raccourcis et « Filtres » sur une seule ligne. Objectif : une rangée de couvertures visible sans défiler. | **P1** |
| D2 | **Barre du bas : deux onglets semblent actifs.** « Scanner » est toujours en gras et en couleur d'accent, l'onglet courant n'a qu'un filet fin et la couleur du texte **[vu]**. | Scanner en bouton central distinct (pastille ronde, icône d'appareil photo), onglet courant marqué franchement (texte, graisse, filet plus épais, éventuellement icônes au-dessus des mots). | **P1** |
| D3 | **Aucun retour au toucher** : pas une règle `:active` dans les feuilles de style ; les effets de survol (`.tile:hover`, `.spine:hover`, `button:hover`) ne sont pas réservés aux souris **[vu]**, donc ils restent collés après un toucher sur Android **[hyp.]**. | Survols dans `@media (hover: hover)` ; un état appuyé discret partout (léger enfoncement des boutons, couverture et dos qui s'abaissent d'un pixel), 80 à 120 ms. | **P2** |
| D4 | **Thèmes sombres : la planche disparaît.** Planche / fond : 3,8:1 en Vélin mais 1,7:1 en Acajou et Nuit ; les dos flottent, la planche sous une catégorie repliée se voit à peine ; en Nuit, le serre-livres sombre se confond avec le fond **[vu]**. | `--shelf` plus clair dans Acajou et Nuit (3:1 au moins, critère des éléments graphiques), avec un liseré clair sur le chant de la planche ; serre-livres éclairé en Nuit. | **P2** |
| D5 | **Le rayon se perd au défilement** : les en-têtes « Livres », « Musique »… défilent avec le contenu ; pour replier un rayon, il faut remonter jusqu'à lui **[vu]**. | En-tête de rayon collant sous la barre de recherche (le suivant pousse le précédent), avec son bouton de repli. | **P2** |
| D6 | **Ouvrir une fiche sur ordinateur recompose le mur** : la zone de la collection rétrécit d'un coup, les couvertures changent de taille et de rangée **[vu]**. Sur téléphone, la fiche apparaît sans lien visuel avec le volume touché. | Animer l'ouverture : la couverture ou le dos touché se transforme en couverture de la fiche (transition d'élément partagé, déjà utilisée pour les piles) ; sur ordinateur, largeur de colonne animée plutôt que sautée. | **P2** |
| D7 | **Rappel d'emprunt : interligne doublé** (66 px pour deux lignes) parce que le titre-lien est un bouton de 44 px de haut placé dans la phrase **[vu]**. | Zone de toucher agrandie sans hauteur de ligne (pseudo-élément ou marge négative), ou titre sur sa propre ligne. | **P2** |
| D8 | **Mur : titre en double** quand le volume n'a pas de couverture : sur la couverture générée et dans la légende **[vu]**. | Légende réduite à l'auteur (ou au tome) quand la couverture est générée ; titre en légende seulement sous une vraie couverture. | **P3** |
| D9 | **Téléphone : pas d'accès direct aux rayons** ; avec une grande collection, aller à la Ludothèque demande un long défilement **[hyp.]**. | Petite barre « Livres · Musique · Films · Ludothèque » (ancres) sous la recherche, ou index dans le menu Affichage. | **P3** |
| D10 | **Scanner sur téléphone** : boutons répartis sur trois rangées inégales (Caméra + Photo, PDF seul, Coller seul) ; invite coupée (« 978… ou « cartographe ») ; moitié basse de l'écran vide **[vu]**. | Caméra en grand bouton pleine largeur ; Photo, PDF et Coller en ligne secondaire de même taille ; invite courte (« ISBN ou titre »). | **P3** |
| D11 | **Bilan** : titres de niveaux mélangés (sections en Cormorant, « Auteurs » et « Éditeurs » en Inter gras) ; mois collés sur téléphone (« janv.févr.mars ») ; cartes à zéro (« 0 achat daté », « 0,00 € dépensés ») aussi visibles que les autres **[vu]**. | Une seule hiérarchie de titres ; initiales des mois (J F M A…) sur téléphone ; cartes à zéro réduites à une note. | **P3** |
| D12 | **Entretien quand tout va bien** : 1 508 px de haut sur téléphone pour dire « rien n'attend » (trois titres, trois phrases vides, trois « Comment ? ») **[vu]**. | Rubrique vide en une ligne cochée (« ✓ Tomes manquants : aucun ») ; les rubriques pleines gardent leur titre. | **P3** |
| D13 | **Réglages : 2 666 px sur téléphone** ; dans la liste des bibliothèques, « affichée » et le bouton sont mal alignés **[vu]**. | Sections repliables (Compte, Apparence ouvertes ; le reste fermé) ; ligne de bibliothèque en deux colonnes. | **P3** |
| D14 | **Coupures typographiques** : « 352 » et « p. » séparés en fin de ligne dans la fiche, « — t. 1 » rejeté seul sous un titre **[vu]**. | Espaces insécables entre nombre et unité, avant « t. » et après « — ». | **P3** |
| D15 | **Fiche sur téléphone** : feuille sans poignée ; on la ferme par la croix seulement **[hyp.]** pour l'attente d'un geste. | Poignée en haut, glisser vers le bas pour fermer, ombre portée sur l'étagère. | **P3** |

## 3. Priorisation proposée

| Effort ↓ / Impact → | Fort | Moyen |
|---|---|---|
| **Faible** | D2 barre du bas · D3 retour au toucher · D4 planches sombres · D7 rappel d'emprunt · D14 insécables | D8 titre en double · D11 Bilan · D12 Entretien |
| **Moyen** | D1 premier écran · D5 rayons collants · D6 ouverture de fiche animée | D9 accès aux rayons · D10 Scanner · D13 Réglages · D15 feuille |

**Session suggérée — S39 « Ressenti »** : D1, D2, D3, D4, D5, D6, D7, D14. Tout ce qui se sent à chaque visite : premier écran, toucher, navigation, thèmes sombres, ouverture d'une fiche. **Faite le 2026-12-21 (1.23.0).**
**Puis S40 « Écrans secondaires »** : D8 à D13, D15. **Faite le 2026-12-21 (1.24.0).**

## 4. À vérifier sur le téléphone

- D3 : après avoir touché une couverture puis être revenu, reste-t-elle soulevée ?
- D1 : combien de couvertures sont visibles à l'ouverture, avant et après S39 ?
- D6 et D15 : l'ouverture et la fermeture de la fiche paraissent-elles liées au volume touché ?
