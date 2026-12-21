# Revue design n° 4 — 2026-12-21 (version 1.24.0)

> **Nature de ce document.** Revue de l'apparence et du ressenti, demandée par l'utilisateur après S40. Elle porte sur les écrans que la revue n° 3 n'a pas couverts : la fiche en détail, « Modifier », les résultats du Scanner et l'Inventaire.
>
> **Méthode.** Comme les revues précédentes, elle est faite sans utilisateur réel. L'application est rendue avec le vrai code. Seul le store (Firebase) est remplacé par une copie en mémoire du jeu fictif (15 volumes). Le Scanner interroge les vraies sources : ISBN 9782070612758, *Le Petit Prince*, Folio junior. Rendu au format téléphone (375 × 812) et ordinateur (1 280 × 800), en Vélin et en Nuit.
>
> Chaque constat porte une marque :
> - **[vu]** : constaté dans le navigateur ou mesuré ;
> - **[hyp.]** : hypothèse de ressenti, à confirmer sur le téléphone.
>
> **Non couverts** : un vrai téléphone, une grande collection, une fiche très remplie (prêt en cours, estimation sourcée, avis long).

---

## 1. Ce qui marche (à garder)

- **Fiche** : en-tête clair (couverture, titre, auteur · éditeur · année · pages, support). Statuts de lecture et « À la table » en choix d'un geste. Détails et provenance repliés par défaut. La feuille s'arrête au-dessus des onglets du bas **[vu]**.
- **Scanner, Vérifier** : la réponse « Déjà possédé » se lit d'un coup d'œil (titre en grand, liseré, fraîcheur « Copie à jour ») **[vu]**.
- **Scanner, Ajouter** : la couverture et la notice arrivent en quelques secondes. La catégorie est proposée et le prix imprimé prérempli. Les sources consultées sont indiquées en bas (« BnF : 1 notice · Open Library : 1 notice ») **[vu]**.
- **Modifier** : les champs propres aux jeux de société (joueurs, durée, âge, mécanismes) sont bien cachés pour un jeu de rôle **[vu]**.
- **Inventaire sur ordinateur** : un tableau par catégorie, lisible, avec le bouton d'impression en tête **[vu]**.

## 2. Constats et recommandations

Priorité : **P1** = se remarque à chaque usage ; **P2** = gêne réelle ou manque de finition visible ; **P3** = amélioration.

| # | Constat | Recommandation | Prio. |
|---|---|---|---|
| D16 | **« Modifier » ouvre au milieu du formulaire.** Le titre reçoit le focus, mais il vient après « Classement » (catégorie, possession, lecture, dates, univers, genre, supports) et l'aide « Remplir depuis une fiche copiée ». Sur ordinateur, le panneau s'ouvre défilé de 823 px : l'en-tête « Modifier la fiche » et le haut sont hors de vue **[vu]**. | Ordre : Ouvrage (titre, auteurs, série…) d'abord, puis Classement, puis Mon exemplaire ; « Remplir depuis une fiche copiée » replié en bas d'Ouvrage. Ouvrir en haut du panneau. | **P1** |
| D17 | **« Modifier » : formulaire de 3 862 à 3 978 px**, et « Enregistrer » seulement tout en bas **[vu]**. Pour corriger une date, il faut tout parcourir, et on ne sait pas si l'enregistrement est loin **[hyp.]**. | Barre « Enregistrer · Annuler » collée en bas du panneau (au-dessus des onglets sur téléphone). Groupes repliables : Ouvrage ouvert, les autres fermés avec un résumé (« Papier · Possédé · Lu »). | **P1** |
| D18 | **Modifier : cadres imbriqués.** Chaque `fieldset` a sa bordure et sa marge dans la feuille, elle-même bordée. Sur téléphone, les champs perdent environ 40 px de largeur ; la case « Numérique » passe seule sur une ligne **[vu]**. | Groupes sans cadre : titre de groupe en petites capitales (comme « LECTURE » dans la fiche) et filet au-dessus. Supports en ligne qui passe à la ligne proprement. | **P2** |
| D19 | **Scanner, Ajouter : l'action principale est sous la ligne de flottaison.** Sur téléphone, « Ajouter à la bibliothèque » arrive vers 950 px. Les boutons Caméra, Photo, PDF, Coller et le champ restent en tête après le résultat **[vu]**. | Après un résultat, ramener la zone de saisie à une ligne (champ + « Nouveau scan »). Action principale juste sous la notice, en pleine largeur. Wishlist et « Emprunté… » sur une ligne secondaire. | **P1** |
| D20 | **Scanner : la réponse est écrite deux fois.** « ISBN 9782070612758 lu. » et « Déjà possédé — Titre « Lanternes » » apparaissent en texte au-dessus de la carte qui dit la même chose **[vu]**. | Garder l'annonce pour les lecteurs d'écran seulement (zone `aria-live` visuellement masquée) quand une carte de résultat s'affiche. | **P2** |
| D21 | **Vérifier : volumes trouvés non cliquables.** « Lanternes — Possédé », « Lanternes — En wishlist » sont du texte simple **[vu]**. | Chaque ligne ouvre la fiche du volume (lien vers la Collection, fiche ouverte). | **P2** |
| D22 | **Scanner, Ajouter : prix « 5,6 »** au lieu de « 5,60 » ; la catégorie est une liste étroite isolée **[vu]**. | Prix à deux décimales ; catégorie en pastilles de choix (Livre, BD, Comics, Manga, JdR, Livre-jeu), comme les statuts de lecture. | **P3** |
| D23 | **Inventaire sur téléphone : tableaux de 640 à 670 px de large** pour 327 px d'écran. Dix colonnes défilent de côté et le titre se coupe sur trois lignes **[vu]**. | Sur téléphone, une ligne par volume en carte : titre, puis « auteur · éditeur · année », puis seulement les champs remplis. Le tableau reste pour l'ordinateur et l'impression. | **P2** |
| D24 | **Inventaire : colonnes entièrement vides** (ISBN, Emplacement, État, Prix payé, Estimation dans le jeu fictif) et cartes à zéro (« 0,00 € », « — ») aussi visibles que le total **[vu]**. | Masquer une colonne vide dans toute la catégorie, à l'écran comme à l'impression. Chiffres à zéro en retrait, comme le Bilan depuis S40. | **P2** |
| D25 | **Pluriels entre parenthèses** : « 0 volume(s) sur 14 avec un prix saisi », « 0 volume(s) estimé(s) » (Inventaire) ; « volume(s) », « photo(s) » (Réglages → Bibliothèques) **[vu]**. | Accord réel (« aucun volume », « 1 volume », « 3 volumes ») ; une petite fonction partagée. | **P3** |
| D26 | **Fiche : informations répétées.** « Détails » redit « Lecture : Lu » et « États JdR : Mené, Joué », déjà affichés en choix juste au-dessus **[vu]**. | Ne pas répéter dans Détails ce que la fiche montre déjà en commandes (statut, états JdR, note). | **P3** |
| D27 | **Fiche : étoiles sans libellé** pour un volume lu (le libellé « Noter » n'apparaît qu'en invitation). Cinq étoiles espacées sur toute la largeur se lisent mal comme une note **[vu]**. | Libellé « Ma note » en petites capitales (comme « LECTURE ») ; étoiles groupées à gauche. | **P3** |
| D28 | **Fiche sur téléphone : feuille fixée à 480–530 px de haut**, le reste de l'écran montre la recherche et les raccourcis. Une fiche dépliée (détails, avis) fait plus de 1 000 px et se lit dans une fenêtre étroite **[vu]**. Sur ordinateur, sans objet. | Feuille qui s'agrandit jusqu'en haut quand on la tire vers le haut ou qu'on fait défiler son contenu (deux crans : moitié, plein écran). | **P2** |

## 3. Priorisation proposée

| Effort ↓ / Impact → | Fort | Moyen |
|---|---|---|
| **Faible** | D16 ordre de « Modifier » · D20 réponse en double | D22 prix et catégorie · D25 pluriels · D26 répétitions · D27 libellé de note |
| **Moyen** | D17 barre d'enregistrement et groupes · D19 Scanner après résultat · D28 feuille à deux crans | D18 cadres · D21 lignes cliquables · D23 et D24 Inventaire |

**Session suggérée — S41 « Saisie »** : D16, D17, D18, D19, D20, D21, D22. Tout ce qui sert à ajouter ou corriger un volume, l'usage le plus fréquent après la consultation. **Faite le 2026-12-21 (1.25.0).**

**Puis S42 « Fiche et Inventaire »** : D23 à D28. **Faite le 2026-12-21 (1.26.0).**

## 4. À vérifier sur le téléphone

- D19 : après un scan à la caméra, faut-il vraiment défiler pour ajouter ? Avec la caméra ouverte, l'écart est sans doute plus grand.
- D28 : la hauteur actuelle de la feuille gêne-t-elle à la lecture d'une fiche dépliée ?
- D17 : combien de temps faut-il pour corriger une date d'achat ?
