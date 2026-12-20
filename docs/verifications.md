# Vérifications connectées (S18)

Points que Claude ne peut pas vérifier seul : ils demandent un compte Google connecté, parfois un second compte,
ou le téléphone. Cocher au fur et à mesure ; signaler tout écart (message affiché, capture) pour correction.

Préalable : règles **v4** (`firestore.rules`) publiées dans la console Firebase (Firestore Database → Règles).

## Compte principal

- [ ] **Bilan** : « Les plus lus » (auteurs, univers, éditeurs), dépenses par mois, « La collection d'année en année ».
- [ ] **Inventaire** : totaux, tableau par type, impression (aperçu noir sur blanc, en-têtes répétés).
- [ ] **Inventaire → Fiches à compléter** : « Chercher pour les 10 premières », décocher un champ, enregistrer ; la provenance de la fiche nomme la source.
- [ ] **Inventaire → Tomes manquants** : ajout en wishlist d'un tome manquant.
- [ ] **Inventaire → Doublons** : « Ce sont des exemplaires voulus » fait disparaître le groupe.
- [ ] **Fiche** : étoiles (appui sur la note active : effacée), avis enregistré, rechargé après actualisation.
- [ ] **Modifier** : emplacement (valeurs proposées), étiquettes ; filtres Étiquette, Emplacement, Ma note.
- [ ] **Réglages → Importer un tableur** : petit CSV, aperçu, ajout, volumes visibles dans la collection.
- [ ] **Fiche d'un JdR** : univers proposé par Wikidata, accepté d'un geste (S17).
- [ ] **Scanner, JdR** : titre inconnu → liens GRoG, Philibert, Black Book ; adresse collée, page lue.
- [ ] **Prêter** à un membre (liste proposée), rappel de prêt ancien (date « depuis » de plus de 3 mois).

- [ ] **Scanner → Rafale** (S19) : plusieurs codes à la suite, cochés puis ajoutés ; code déjà possédé écarté.
- [ ] **Inventaire → Cotes des disques** (S19) : actualisation, puis « Historique de la cote » sur une fiche.

## Avec un second compte (membre d'une bibliothèque partagée)

- [ ] Invitation acceptée, consultation en lecture seule, changement de rôle, départ (S14).
- [ ] **Je l'offre** sur un volume de wishlist : visible du second membre, **invisible** du propriétaire (S15).
- [ ] Prêt relié au second compte : « On vous a prêté » dans son Bilan.
- [ ] Partage des lectures (Réglages → Famille) : Bilan familial des deux côtés ; retrait du partage.

## Téléphone (Chrome Android)

- [ ] Installation (« Installer l'application »), ouverture hors ligne.
- [ ] Scanner à la caméra.
- [ ] Rafale en mode avion : codes gardés ; au retour du réseau, cherchés seuls ; file visible aussi sur l'ordinateur (S19).
