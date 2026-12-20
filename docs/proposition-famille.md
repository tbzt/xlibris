# Proposition : bibliothèques familiales, partage et nouvelles fonctions

Rédigée le 2026-12-20, après la version 1.0.0. Rien n'est encore engagé : ce document sert à décider.

**Changement de périmètre.** Le brief (§ hors périmètre) exclut le « multi-utilisateur partagé ». Ce qui suit le réintroduit pour un cercle familial ; le brief sera amendé si la proposition est retenue.

## 1. Ce qui existe déjà

- **Ta conjointe peut déjà avoir sa propre bibliothèque** : elle ouvre https://tbzt.github.io/xlibris/, se connecte avec son compte Google, et obtient un espace vide à elle (`users/{son uid}`). Les règles Firestore empêchent chacun de lire l'espace de l'autre. Ses clés (Google Books, Discogs) se saisissent sur son appareil.
- **Revers** : n'importe quel compte Google peut faire de même et consommer le quota gratuit du projet Firebase (50 000 lectures et 20 000 écritures par jour). Risque faible, mais une liste des comptes autorisés dans les règles le supprime (voir décision D4).
- L'application n'est pas encore **installable** sur l'écran d'accueil (pas de manifeste) : on l'ouvre dans le navigateur.

## 2. Modèle proposé : la bibliothèque devient l'unité de partage

Aujourd'hui, une bibliothèque = un compte. Pour les sous-profils et le partage, il faut séparer les deux : **un compte peut posséder plusieurs bibliothèques, et une bibliothèque peut avoir plusieurs membres.**

| Besoin | Réponse |
| --- | --- |
| Bibliothèque de ton enfant | une deuxième bibliothèque que tu possèdes (« Bibliothèque de [prénom] »), choisie dans un sélecteur en haut de l'écran |
| Ta conjointe consulte la tienne | tu l'invites comme **lectrice** de ta bibliothèque |
| Tu consultes la sienne | elle t'invite comme **lecteur** de la sienne |
| Vous gérez ensemble celle de votre enfant | tu l'invites comme **éditrice** de la bibliothèque de [prénom] |
| Plus tard, ton enfant a son compte | tu l'invites, puis tu lui cèdes la propriété |

### Données (Firestore)

```
libraries/{libId}                 nom, proprietaire, membres { uid: rôle }, membresIds [uid…]
libraries/{libId}/items/{id}      les volumes (format actuel)
libraries/{libId}/photos/{id}     les vignettes de couverture
libraries/{libId}/invitations/{email}   rôle proposé (lecteur | editeur)
users/{uid}/settings/ui           réglages personnels, dont la bibliothèque affichée
users/{uid}/lectures/{libId_id}   statut et dates de lecture personnels (voir D2)
```

### Règles (principe)

- Lire une bibliothèque, ses volumes et ses photos : être dans `membres`.
- Écrire des volumes : rôle `proprietaire` ou `editeur`.
- Gérer les membres, les invitations, renommer ou supprimer : `proprietaire` seulement.
- Accepter une invitation : l'invité ne peut qu'ajouter **son propre** identifiant à `membres`, avec **le rôle** prévu par l'invitation adressée à **son** courriel (vérifié par Google).
- Les règles seront écrites puis vérifiées dans le simulateur de règles de la console Firebase (ou l'émulateur Firebase, outil de développement seulement, à proposer si besoin) avant publication.

### Invitations

Tu saisis le courriel Google de ta conjointe et un rôle. À sa prochaine connexion, elle voit « X vous invite à consulter sa bibliothèque » : Accepter / Refuser. Aucune adresse n'est envoyée à un service extérieur ; il n'y a pas de courriel d'invitation (pas de serveur pour l'envoyer) : tu la préviens toi-même.

### Ce que voit un lecteur

La bibliothèque partagée s'affiche avec les mêmes vues (étagère, mur, liste) et la fiche, **sans** boutons de modification. Le scanner en mode Vérifier interroge **toutes** les bibliothèques accessibles : « Déjà chez toi », « Chez [prénom] », « Dans la wishlist de ta conjointe ».

### Migration

Tes volumes passent de `users/{uid}/items` à `libraries/{nouvel id}/items` en une fois, au premier lancement de la nouvelle version, après une sauvegarde JSON proposée automatiquement. L'ancienne copie reste en place jusqu'à ce que tu confirmes, puis est supprimée. Le format de sauvegarde évolue (une sauvegarde par bibliothèque) en restant capable de relire les fichiers actuels.

## 3. Décisions à prendre

**D1. Qu'est-ce qu'un lecteur voit d'une fiche ?** Firestore ne sait pas masquer des champs : qui lit un volume lit tout le document, y compris le **prix payé**, les **notes**, les **prêts** (noms des emprunteurs) et l'**estimation**.
- a) Tout est visible (simple ; adapté à un cercle familial). *Recommandé.*
- b) Ces champs passent dans un document privé à part, lisible par le propriétaire et les éditeurs seulement (plus de code, deux lectures par volume).

**D2. À qui appartient le statut de lecture ?** Dans une bibliothèque partagée, « Lu » doit dire *par qui*.
- a) Statut **personnel** : chacun a ses statuts et ses dates, même sur les livres de l'autre ; le Bilan compte tes lectures, quelle que soit la bibliothèque. *Recommandé* : c'est le seul choix qui reste juste quand ta conjointe lit un de tes livres.
- b) Statut **attaché au volume**, comme aujourd'hui (un seul « Lu » pour toute la famille).

**D3. Le profil de ton enfant.**
- a) Une bibliothèque à part (modèle ci-dessus). *Recommandé* : partageable, transmissible le jour où il a son compte.
- b) Un simple champ « à qui » sur chaque volume, dans ta bibliothèque (plus rapide, mais impossible à partager séparément).

**D4. Qui peut se connecter ?**
- a) Seulement une liste de courriels inscrite dans les règles Firestore (la tienne, celle de ta conjointe, plus tard celle de ton enfant). *Recommandé.*
- b) Tout compte Google (situation actuelle).

## 4. Autres fonctions proposées

Classées par rapport intérêt / effort. Aucune ne demande de service payant ni de nouvelle dépendance.

| # | Fonction | Intérêt | Effort |
| --- | --- | --- | --- |
| F1 | **Application installable** (manifeste, icônes, écran d'accueil du téléphone, démarrage hors ligne) | ta conjointe et ton enfant l'ont « comme une appli » | petit |
| F2 | **Tomes manquants** : pour chaque série numérotée, les trous (tu as les tomes 1, 2 et 4 → il manque le 3), ajout à la wishlist en un geste | les Annales du Disque-monde s'y prêtent | petit |
| F3 | **Wishlist cadeaux** : un lecteur peut réserver discrètement un volume de ta wishlist ; la réservation est stockée chez lui, tu ne la vois pas | Noël, anniversaires, sans doublon | petit (après le partage) |
| F4 | **Emplacement** (pièce, meuble, étagère) et filtre | savoir si un livre est au salon ou chez [prénom] | petit |
| F5 | **Note et avis** (étoiles, avis court, citations) ; « meilleures lectures » dans le Bilan | garder trace de ce qu'on a aimé | petit |
| F6 | **Étiquettes libres** et listes (« à faire lire à [prénom] », « vacances ») | regrouper au-delà du type et de l'univers | moyen |
| F7 | **Prêts en famille** : prêter à un membre (lien vers son compte) ; rappel des prêts de plus de 3 mois | savoir où sont les livres | petit |
| F8 | **Doublons** : même ISBN ou même titre en double, papier et PDF compris | ménage, revente | petit |
| F9 | **Import d'un tableur** (CSV : ISBN, titre, auteur…) puis complétion par les sources | démarrer vite la bibliothèque de ta conjointe | moyen |
| F10 | **Inventaire imprimable** (liste par bibliothèque, mise en page d'impression) | garder un état papier ; sans valeur probante (hors périmètre du brief) | petit |
| F11 | **Bilan familial** : lectures de chacun, par bibliothèque | voir ce que lit la famille | petit (après D2 a) |

## 5. Découpage proposé

| Session | Contenu |
| --- | --- |
| S13 — Bibliothèques | modèle `libraries`, migration avec sauvegarde, sélecteur, création de la bibliothèque de [prénom], statuts de lecture personnels (D2), règles, liste des comptes autorisés (D4) |
| S14 — Partage | invitations et rôles, vues en lecture seule, Vérifier sur toutes les bibliothèques, gestion des membres dans les Réglages |
| S15 — Installable et famille | F1, F3, F7, F11 |
| S16 — Confort | au choix parmi F2, F4, F5, F6, F8, F9, F10 |

S13 est le préalable : elle touche aux données réelles (migration), elle se fera avec une sauvegarde vérifiée avant toute écriture, et un essai complet sur un compte de test avant tes données.
