# Revue UX n° 6 — 2026-12-21 (version 1.28.0, corrigée en 1.29.0)

> **Nature de ce document.** Panel **simulé** : aucun chercheur, designer, psychologue ni utilisateur réel n'a été réuni. Chaque rôle est une grille de questions appliquée à l'application en marche ; les réactions prêtées aux personnes sont des hypothèses.
>
> **Méthode.** Les revues précédentes remplaçaient tout le store et utilisaient 18 volumes. Ici, le vrai `js/store.js` tourne ; seul le SDK Firebase est remplacé par une base en mémoire. Chromium sans écran, 375 × 812 (tactile) et 1 280 × 800 ; jeu fictif, puis 300 et 900 volumes générés, avec ISBN. Parcours joués par script : recherche, Vérifier, bouton Retour, clavier seul, texte à 200 %, toutes les sources en panne.
>
> **[vu]** : constaté ou mesuré ; **[code]** : lu dans le code, non joué ; **[hyp.]** : hypothèse, à confirmer avec de vraies personnes.
>
> **Non couverts** : vrai téléphone, caméra, lecteur d'écran réel, Firestore réel, bibliothèque partagée, vraies couvertures.

## 1. Le panel et ses questions

| Rôle | Question | Constats |
|---|---|---|
| Chercheur en UX | La tâche principale (« est-ce que je l'ai ? ») réussit-elle à coup sûr ? | C1, C2, C6, C8 |
| Designer d'interaction | Les gestes du système (Retour, Échap) font-ils ce qu'on attend ? | C3, C4, C10 |
| Psychologue UX | Que croit-on quand l'outil répond « absent » ou « rien » ? | C1, C2, C6, C8 |
| Sciences comportementales | Quel effort l'outil fait-il refaire ? Le bon moment est-il saisi ? | C4, C5, C11, C12 |
| Utilisateur en boutique | Une main, une faute de frappe, peu de temps | C1, C3, C6 |
| Utilisateur au clavier ou en texte agrandi | Puis-je tout faire sans repartir de zéro ? | C7, C9 |

## 2. Constats corrigés (S44, 1.29.0)

| # | Constat | Correction | Prio. |
|---|---|---|---|
| C1 | **Vérifier répondait « Déjà possédé » pour un tome absent.** Avec les tomes 1 et 2 seulement, « cartographe 9 » donnait les deux comme trouvés : le « 9 » était cherché aussi dans l'ISBN **[vu]**. Le jeu fictif, sans ISBN, le cachait. | Un numéro ne compte que comme tome, ou comme nombre entier du titre, de la série ou de la gamme (de l'édition pour un volume sans tome). | **P1** |
| C2 | **Recherche de la Collection muette sur ce qu'elle écarte.** Elle porte sur « Chez moi » : un titre en wishlist donnait « Aucun volume », sans explication ni suite **[vu]**. | « Aussi : 1 en wishlist. Tout montrer ». Sans résultat : retirer les filtres, effacer, ou chercher dans les sources pour l'ajouter. | **P1** |
| C3 | **Le bouton Retour quittait la Collection quand une fiche était ouverte** **[vu]**. Pendant « Modifier », la saisie était perdue ; Échap la perdait aussi. | La fiche est une étape de l'historique : Retour la ferme. Dans « Modifier », Retour et Échap reviennent à la fiche, avec confirmation si un champ a changé. | **P1** |
| C4 | **Un passage au Scanner effaçait recherche, filtres, tri et défilement** **[vu]**. | Collection retrouvée telle quelle, jusqu'au rechargement ou au changement de bibliothèque. | **P1** |
| C5 | **« Lu » depuis « Pile à lire » détachait la fiche de son volume** : affichée, mais Échap n'agissait plus **[vu]**. C'est le moment où l'on invite à noter. | La fiche reste liée à son volume même s'il quitte le filtre. | P2 |
| C6 | **« coeur » ne trouvait pas « Cœur », « cartographe 2 » ne trouvait rien dans la Collection, une faute de frappe non plus** **[vu]**. Dans Vérifier, « cartografe » répondait « Absent ». | Ligatures et traits d'union ignorés ; tome cherché ; « Vouliez-vous dire Cartographe ? » (une faute dès 4 lettres, deux dès 8), toujours proposé, jamais appliqué d'office. Vérifier dit alors « Introuvable sous cette orthographe ». | **P1** |
| C7 | **Au clavier, chaque geste dans la fiche perdait le focus** (retour au début de la page) ; 23 tabulations avant la première couverture **[vu]**. | Focus rendu au même bouton, sinon au titre de la fiche ; « Aller au contenu » en premier arrêt : 5 gestes. | P2 |
| C8 | **Toutes les sources en panne : « Aucun résultat (… appel refusé (CORS)…) »** **[vu]**. Une panne passait pour une absence. | « Recherche impossible : aucune source n'a répondu. » | P2 |
| C9 | **Texte à 200 % : Collection, Bilan et Réglages débordaient** (415, 457 et 465 px pour 375) **[vu]**. | Plus aucun débordement sur les six écrans. Les mots des onglets du bas plafonnent à 3,4 % de la largeur : ils grandissent peu. | P2 |
| — | Retrouver ce qu'on vient d'ajouter n'était possible dans aucune vue **[vu]**. | Liste : colonne et tri « Ajout », le plus récent d'abord. | P3 |

Relecture avant fusion (session locale, 2026-12-21) : C8 valait aussi pour un ISBN cherché, C9 pour la ligne du compte dans Réglages, C7 pour le bouton « Préféré » des disques ; repris dans la même version.

## 3. Constats laissés ouverts

| # | Constat | Piste |
|---|---|---|
| C10 | Changer d'onglet pendant « Modifier » perd la saisie sans prévenir ; Retour pendant une sélection quitte l'écran au lieu de la terminer **[code]**. | Même garde que C3. — **corrigé en S45 (1.30.0)** : confirmation au changement d'onglet et au rechargement ; Retour termine la sélection. |
| C11 | 835 volumes en Liste sur téléphone : 58 900 px de haut ; Inventaire de 900 : 87 600 px **[vu]**. La recherche suffit pour un titre connu, pas pour flâner **[hyp.]**. | Index alphabétique, ou en-têtes de lettre collés. |
| C12 | « Pile à lire (301) », « 900 fiches à compléter » : un compteur élevé peut décourager plutôt qu'inviter **[hyp.]**. | Le masquer au-delà d'un seuil, ou montrer ce qui a été fait. À décider après usage. |
| C13 | Bilan d'une année sans lecture : quatre cartes à zéro et un graphique vide **[vu]**. | Une phrase et un lien vers « Que lire ensuite ? ». |

## 4. À essayer avec de vraies personnes

Trois à cinq personnes, quinze minutes, sans aide, en pensant à voix haute :

1. « En boutique, vérifiez si vous avez le tome 4 de telle série. » Réponse juste ? Combien de secondes ? (C1, C6)
2. « Ouvrez une fiche, puis revenez à la liste. » Quel geste vient en premier ? (C3)
3. « Retrouvez un titre que vous aviez mis de côté pour l'acheter. » Le lien « Tout montrer » est-il vu ? (C2)
4. « Vous venez de finir ce livre : notez-le. » (C5)

Critère d'échec : une réponse fausse crue vraie à la tâche 1, une seule fois.
