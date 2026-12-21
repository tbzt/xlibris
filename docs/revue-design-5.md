# Revue design n° 5 — 2026-12-21 (version 1.26.0)

> **Nature de ce document.** Revue de l'apparence et du ressenti, demandée par l'utilisateur après S42. Elle porte sur ce que les revues n° 3 et 4 ont peu regardé : les vues Liste et Étagère, le panneau « Affichage », les filtres, la sélection groupée, ainsi que la cohérence des chiffres et des marques de repli d'un écran à l'autre. Bilan, Entretien et Réglages, revus en n° 3 (D11 à D13) et repris en S40, ont seulement été parcourus de nouveau.
>
> **Méthode.** Comme les revues précédentes, elle est faite sans utilisateur réel. L'application est rendue avec le vrai code. Seul le store (Firebase) est remplacé par une copie en mémoire du jeu fictif (18 fiches : 14 possédées, 2 en wishlist, 2 empruntées). Rendu au format téléphone (375 × 812) et ordinateur (1 280 × 800), en Vélin, Acajou et Nuit.
>
> Chaque constat porte une marque :
> - **[vu]** : constaté dans le navigateur ou mesuré ;
> - **[hyp.]** : hypothèse de ressenti, à confirmer sur le téléphone.
>
> **Non couverts** : un vrai téléphone, une grande collection (des centaines de dos), de vraies couvertures.

---

## 1. Ce qui marche (à garder)

- **Liste sur ordinateur** : tableau aéré, pastille de couleur du volume, tri par n'importe quelle colonne (`aria-sort` tenu à jour) **[vu]**.
- **Filtres** : le résumé compte les filtres actifs (« Filtres (1) ») et le nombre de volumes trouvés se met à jour aussitôt **[vu]**.
- **Sélection groupée** : barre collée au-dessus des onglets, « 2 sélectionnés · Tout (4) », actions en pastilles (statut en un geste, ✓ sur le statut commun) **[vu]**.
- **Étagère en tablettes continues** : les plaques de catégorie entre les dos se lisent bien, et la vue prend un quart de hauteur de moins que les tablettes séparées **[vu]**.
- **Inventaire, Modifier, Scanner dans les thèmes sombres** : les cartes de l'Inventaire, les groupes de « Modifier » et les pastilles du Scanner reprennent bien les couleurs d'Acajou et de Nuit **[vu]**.

## 2. Constats et recommandations

Priorité : **P1** = se remarque à chaque usage ; **P2** = gêne réelle ou manque de finition visible ; **P3** = amélioration.

| # | Constat | Recommandation | Prio. |
|---|---|---|---|
| D29 | **Liste sur téléphone : la page déborde.** Le tableau fait 380 px dans une colonne de 327 px, sans conteneur qui défile : toute la page fait 404 px de large et glisse de côté, onglets du bas compris (« Réglag… » coupé). La colonne Statut est tronquée (« emprun… », « Abando… »), chaque ligne fait 78 px (titre sur trois lignes, pastille de couleur seule sur sa ligne) **[vu]**. | Sur téléphone, une ligne par volume sur deux niveaux : pastille + titre, puis « auteur · catégorie · année » en retrait ; statut en petite étiquette à droite. Tri par une liste « Trier par » au-dessus. Le tableau reste pour l'ordinateur. | **P1** |
| D30 | **Étagère sur téléphone : une tablette pleine largeur par catégorie**, 242 px de haut même pour un seul volume (« Comics », « Films »). 15 volumes font 2 753 px, plus de trois écrans ; 2 095 px en tablettes continues **[vu]**. | Sur téléphone : tablettes continues par défaut ; en tablettes séparées, deux catégories de peu de volumes côte à côte (comme sur ordinateur) ; dos un peu moins hauts (160 → 132 px). | **P2** |
| D31 | **« Affichage » : trois rangées de choix sans intitulé visible.** « Rayon, Univers, Genre, Teinte », puis « Étagère, Mur, Liste » et, sur la même ligne, « Séparées, Continues ». Les noms (Rangement, Vue, Tablettes) n'existent que pour les lecteurs d'écran. « Séparées / Continues » se lit comme deux vues de plus **[vu]**. | Intitulés en petites capitales, comme « LECTURE » dans la fiche : « RANGER PAR », « VUE », et « TABLETTES » sur sa propre ligne, seulement sous Étagère. | **P2** |
| D32 | **Trois totaux différents pour la même bibliothèque** : « 15 volumes » dans la Collection (filtre « Chez moi » par défaut, non signalé), « 14 volumes possédés » à l'Inventaire, « 18 volumes ajoutés » au Bilan (wishlist et emprunts compris) **[vu]**. On peut croire qu'il manque des volumes **[hyp.]**. | Dire ce qui est compté : « 15 chez moi » dans la Collection (et « sur 18 » quand un filtre est actif) ; au Bilan, « 18 fiches ajoutées, dont 2 en wishlist et 2 empruntées ». | **P2** |
| D33 | **Petites incohérences de texte dans la Liste** : statut « emprunté » en minuscule parmi « À lire », « Lu », « Abandonné » ; nom lu par le lecteur d'écran « Basse fréquence, de Artiste fictif » (élision manquante : « d'Artiste ») **[vu]**. | Majuscule initiale partout ; une petite fonction « de / d' » partagée. | **P3** |
| D34 | **Quatre manières de marquer un repli** : ▸ à gauche (Filtres, Identifiant technique, « Livres terminés en 2026 »), ▾ à gauche qui pivote (rayons, catégories), ▾ à droite (groupes de « Modifier »), ▸ à droite (groupes des Réglages) **[vu]**. | Une règle : marque à droite pour les groupes de section (Réglages, Modifier), à gauche pour les replis dans le contenu ; même glyphe (▾) et même rotation partout. | **P3** |
| D35 | **Liste sur ordinateur : en-têtes triables qui ressemblent à du texte.** Seule la colonne triée porte une flèche ; rien n'indique qu'on peut trier par les autres **[vu]**. | Flèche discrète (⇅) au survol et au focus des autres en-têtes ; sur téléphone, voir D29. | **P3** |

## 3. Priorisation proposée

| Effort ↓ / Impact → | Fort | Moyen |
|---|---|---|
| **Faible** | D31 intitulés d'« Affichage » | D33 texte de la Liste · D34 marques de repli · D35 tri visible |
| **Moyen** | D29 Liste sur téléphone | D30 Étagère sur téléphone · D32 totaux nommés |

**Session suggérée — S43 « Vues de la collection »** : D29 à D35. **Faite le 2026-12-21 (1.27.0).** Tout porte sur la Collection et ses chiffres ; D29 est le seul vrai défaut (débordement de la page).

## 4. À vérifier sur le téléphone

- D29 : la Liste glisse-t-elle de côté sur le téléphone réel, onglets compris ?
- D30 : en tablettes séparées, combien d'écrans faut-il pour traverser la vraie collection ?
- D32 : le « 15 volumes » de la Collection, comparé aux autres totaux, a-t-il déjà semblé faux ?
