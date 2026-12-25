# Vérifications connectées (S18)

Points que Claude ne peut pas vérifier seul : ils demandent un compte Google connecté, parfois un second compte,
ou le téléphone. Cocher au fur et à mesure ; signaler tout écart (message affiché, capture) pour correction.

Règles en vigueur : **version 8** (`firestore.rules`), publiée par l'utilisateur le 2026-12-23 ; elle comprend toutes les précédentes. À republier seulement si une session change `firestore.rules`, ce que son compte rendu dit alors.

Points regroupés par écran (2026-12-23) ; dans chaque groupe, ceux à faire d'abord, puis ceux déjà confirmés. Une session ajoute ses points dans le groupe de l'écran qu'elle touche le plus.

## Règles Firestore et synchronisation

- [ ] **Règles version 8** (S82, comprend la version 7) : publiées par l'utilisateur le 2026-12-23 ; reste à vérifier : bibliothèques, lectures, ex-libris et demandes marchent toujours avec les deux comptes.
- [ ] **Savoir où en sont ses données** (S85, 1.68.0) : en mode avion, changer trois statuts → « Hors ligne : 3 modifications à envoyer » ; réseau revenu → « Tout est envoyé. » puis rien. Sauvegarder sur l'ordinateur → Réglages du téléphone : la même date. Avec le second compte : un volume prêté par vous, « Compris » touché → il reste dans « À rendre » chez lui, avec « Je l'ai rendu ».
- [x] (2026-12-23, confirmé par l'utilisateur : « Règles publiées, ça marche ») **Règles version 6** (S78) : publier `firestore.rules` dans la console ; ouvrir ensuite l'application avec les deux comptes : bibliothèques, lectures, vitrine et cadeaux marchent toujours.

## Collection : vues, recherche, raccourcis, sélection

- [ ] **Les trophées** (S107, 1.89.0) : à la première ouverture après la mise à jour, une seule ligne « Vous avez n trophées » ; Page de garde → Trophées : les médailles se découvrent une fois ; aucune date inventée ; jauges justes. Ensuite, terminer une lecture qui franchit un seuil : l'annonce vient après le bandeau « Annuler », pas pendant ; « Annuler » retire le palier.
- [ ] **Les expéditions** (S108, 1.90.0) : Collection → « Et maintenant ? » : trois cartes en tête, tirées de vos fiches (genre jamais lu, tome qui manque, livre de la pile, série à finir), aucune date inventée ; « Une autre » en change une seule ; elles restent les mêmes à la visite suivante et sur le téléphone. Terminer le livre proposé : la carte dit « Expédition accomplie ».
- [ ] **En main, et le ruban** (S109, 1.91.0) : sur le téléphone, poser le doigt sur un dos : il sort tout de suite ; faire défiler : il rentre sans rien ouvrir ; relâcher : la fiche s'ouvre, la couverture se retourne, la place reste vide sur l'étagère jusqu'à la fermeture. Dans un livre en cours aux pages connues, glisser le ruban « Page lue » : la page s'enregistre au relâchement, « Annuler » la reprend.
- [ ] **Un Entretien qui se souvient** (S113, 1.94.0), une fois la version sur tous vos appareils : Entretien → « Plus tard » sur un volume, fermer l'application, la rouvrir : il ne revient pas, ni sur l'autre appareil. « Compléter les fiches » → Chercher, quitter l'écran sans rien valider, y revenir : les réponses sont là. Décocher un champ, enregistrer : il n'est plus proposé. « Mis de côté » → « Reprendre » : le volume revient.
- [ ] **Trancher** (S110, 1.92.0) : Entretien → « Un genre à trancher » : glisser la carte à droite garde le genre (noté déduit), à gauche l'écarte ; « Annuler » reprend. Un genre écarté ne revient pas à la visite suivante ni sur un autre appareil. Faire défiler la page sur la carte ne la tranche pas.
- [ ] **L'album** (S106, 1.88.0) : une fiche de BD en série → « Voir l'album » : un emplacement par tome, silhouettes pour les absents ? Toucher une silhouette : wishlist, et « Chez … » si un ami l'a. « Série finie en … tomes » : « complète » n'apparaît qu'une fois tout possédé ? Scanner un tome → « Voir l'album » : il se pose à sa place.
- [ ] **Dévoiler** (S105, 1.87.0) : scanner un livre et l'ajouter — le dos apparaît-il, puis la couverture, sur la bande de sa salle, en moins d'une seconde et demie ? Un scan juste après coupe-t-il la scène ? Ajouter à la wishlist : rien ne doit se jouer.
- [ ] **L'archipel en cabinet** (S104, 1.86.0) : Collection → Affichage → Archipel, dans votre style : l'écran parle-t-il la même langue que le Mur ? Toucher une île : le panneau suffit-il ?
- [ ] **Des styles qui rassemblent** (S103, 1.85.0) : « Relever ma carte » à nouveau, et coller le relevé ; Archipel → toucher une île de disques : la phrase dit-elle combien sont rangés par genre ?
- [ ] **Les gammes dans l'archipel** (S102, 1.84.0) : « Relever ma carte » à nouveau, et coller le relevé ; Archipel → une île de gamme → « Voir la gamme » ouvre-t-il le bon écran ?
- [ ] **Le relevé de la carte** (S101, 1.83.0), sur l'ordinateur puis sur le téléphone : Réglages → Avancé → Essai des sources → « Relever ma carte » → « Copier le relevé », et coller les deux relevés dans la conversation.
- [ ] **Le rivage et la carte entière** (S100, 1.82.0), avec votre collection : Archipel → les BD, comics, JdR sans genre ont-ils leur île de catégorie, en italique ? Le rivage ne garde-t-il que des livres ? Toute la carte : des noms lisibles sans recouvrement ; une île choisie montre-t-elle ses traits ? Les traits cachés vous manquent-ils ? Au téléphone : temps d'ouverture de la carte.
- [ ] **Dire juste** (S99, 1.81.0), sur le téléphone : une fiche → Dériver → « Voir dans l'archipel » : le volume est-il visible au-dessus de la feuille de la fiche ? Marée « arrivées » : le mois de votre grande saisie est-il le bon ? Dériver sur trois romans Folio ou Gallimard : plus de « Même éditeur » ?
- [ ] **Les marées** (S96, 1.78.0), sur le téléphone : Archipel → « Marée : parutions » → le curseur au doigt, puis « Faire défiler » : les îles montent-elles lisiblement, la phrase est-elle juste ? « Marée : lectures » : les années de lecture ont-elles un sens ? « Marée : arrivées » : utile, ou tout arrive l'année du catalogue ?
- [ ] **Se promener dans l'archipel** (S94, 1.76.0), sur le téléphone : Vue « Archipel » → toute la carte, noms lisibles ? Un doigt fait-il défiler la carte sans emporter la page, deux doigts zooment-ils sans zoomer la page, le geste Retour près du bord reste-t-il possible ? « Aller à… » une île ; toucher son nom → la phrase dit-elle juste ? Ouvrir un volume, puis un voisin depuis « Dériver », puis un autre : la trace suit-elle, « Revenir au départ » ramène-t-il au premier ? Sur l'ordinateur : tirer la carte à la souris, Ctrl + molette.
- [ ] **Archipel et Dériver** (S93, 1.75.0), sur le téléphone puis l'ordinateur : Affichage → Vue « Archipel » → les îles ont-elles un sens, et combien de volumes restent sur le rivage « Sans genre » ? Deux doigts qui s'écartent, puis − et + : la taille des cases change-t-elle sans gêner le défilement ni le geste Retour ? Toucher une case → la fiche ; « Dériver » → les trois raisons sont-elles vraies, le hasard dit-il qu'il en est un ? Toucher un voisin, puis encore un : la dérive se poursuit-elle ? Rayonnage et Nuit à l'œil ; une recherche réduit l'archipel.
- [ ] **Et maintenant ?** (S88, 1.71.0), sur le téléphone : ouvrir le bouton et passer d'une activité à l'autre → les propositions ont-elles un sens, et la raison est-elle vraie sur la fiche ? Une activité attendue manque : le dire. Récit de l'année : les prêts et emprunts y sont, et leurs noms disparaissent sans les avis.
- [ ] **Des dates justes, un geste rapide** (S86, 1.69.0), sur le téléphone : toucher « Lu » sur une fiche → la réponse est-elle plus vive ? Sélectionner deux souhaits → Possession → « Possédé » → « sans date d'achat » ; puis « Annuler ». Une lecture ou une partie notée après minuit porte la date du jour.
- [ ] **Une porte par usage** (S84, 1.67.0), sur le téléphone : la ligne des raccourcis commence par ce qui est en retard ; toucher la vignette d'ex-libris → les six lignes du sommaire sans défiler ; taper « en cours » puis « Voir » ; le nom d'un emprunteur ; ouvrir la bibliothèque d'un membre en lecteur → bandeau « en consultation ».
- [ ] **Ex-libris** (S80) : toucher la vignette en tête de la Collection → « Composer » : les propositions ressemblent-elles à votre bibliothèque ? Enregistrer, retrouver sur l'autre appareil ; imprimer une feuille d'étiquettes et mesurer (45 × 60 mm) ; composer celui d'une seconde bibliothèque.
- [ ] **Retrouver** (S72) : chercher « jdr », « scénario » et le nom d'une gamme, un mot d'une de vos notes ; toucher l'auteur d'une fiche, puis geste Retour → la même fiche ; « Garder cette recherche », la retrouver sur l'autre appareil.
- [ ] **Téléphone et Bilan** (S49), sur le téléphone : icônes « Affichage » et « Filtres » → feuille du bas ; geste Retour → la feuille se ferme, on reste sur la Collection ; filtres avec vos vrais volumes ; raccourci « À rendre » quand un emprunt approche ; Bilan : phrases exactes, dos rangés par mois, toucher un dos ouvre sa fiche.
- [ ] **Étagère et mur** (S48) : sur téléphone, étiquette d'une catégorie touchée → repliée puis dépliée ; tome manquant touché → wishlist, puis Annuler ; mur en petite, moyenne et grande tailles, avec vos vraies couvertures.
- [ ] **Collection vide** (S20) : bibliothèque neuve → « Scanner un premier livre ».
- [ ] **Rayons** (S27) : la collection réelle s'ouvre rangée par rayon ; les disques apparaissent en Musique › Albums avec leur support ; modifier un disque l'enregistre en « album ».
- [ ] **Appui maintenu** (S28) : sur téléphone, maintenir un dos → coché et menu rapide (légère vibration), sans menu du navigateur ; « Lu » → statut posé, sélection refermée ; ou toucher un autre dos → les deux sélectionnés ; faire défiler l'étagère ne sélectionne rien ; maintenir un autre dos coche la plage.
- [ ] **Actions groupées** (S28) : Sélectionner, filtrer, « Tout », ajouter une étiquette puis Annuler ; supprimer quelques volumes d'essai avec photo, Annuler : volumes et photos reviennent.
- [ ] **Étiquettes épinglées** (S26) : épingler une étiquette dans Filtres, la retrouver en raccourci sur un autre appareil.
- [ ] **PDF en un geste** (S26) : lien de la Liste et pastille du Mur ouvrent le bon fichier sur le téléphone.
- [ ] **Appui maintenu** (S23, revu en S28), sur le téléphone : appui maintenu sur un dos → volume coché et menu rapide (statut, PDF, fiche), sans sélection de texte ni menu du navigateur ; « Lu » choisi → sélection refermée ; autre volume touché → ajouté à la sélection ; statut changé puis « Annuler ».
- [ ] **Revue n° 2** (S33) : un emprunt « chez moi » apparaît sur l'étagère en pointillés ; raccourci « Médiathèque » ; disques regroupés derrière la plaque de leur artiste ; Réglages sans « Ancien emplacement » (sauf ancienne copie) ; livre emprunté marqué « médiathèque » dans la liste du Bilan.
- [ ] **Fondations du design** (S46), sur le téléphone : tailles de texte, contrôles segmentés (statut, Affichage), pastilles des états JdR, icônes ; passer d'Étagère à Mur : plus de dos étirés.
- [ ] **Étagères repliables** (S37) : replier deux étagères sur l'ordinateur, puis ouvrir la Collection sur le téléphone → mêmes étagères repliées ; « Tout replier » ; une recherche montre tout.
- [ ] **Que lire ensuite ?** (S23 ; devenu « Et maintenant ? » → Lire, S88) : trois propositions de la vraie pile, dont la suite d'une série entamée ; un titre ouvre la fiche.
- [ ] **Modifier → Genre** (S22) : genres déjà utilisés proposés ; rangement « Genre » et filtres « Genre », « Éditeur ou label » sur la vraie collection.
- [x] (2026-12-23, confirmé par l'utilisateur sur son téléphone) **Couvertures de Philibert** (1.60.1) : au mur et dans la fiche, plus de bandes blanches d'aucun côté, et aucune couverture trop rognée.
- [x] **Vues de la collection** (S43, confirmée sur le téléphone le 2026-12-21) : Liste sans glissement de côté, tri par « Trier par » ; Étagère en tablettes continues par défaut ; « Affichage » avec ses intitulés ; « 15 chez moi » à côté de la recherche.
- [x] **Toucher d'une couverture au mur** (1.23.1, confirmé sur le téléphone le 2026-12-21) : la couverture s'enfonce dès le contact ; un défilement commencé sur elle ne la laisse pas enfoncée ; elle quitte le mur pour la fiche (place en pointillés) et y revient ; le mouvement paraît vif, sans rebond.
- [x] **Repli au mur et par rayon** (S38, confirmé sur le téléphone le 2026-12-21 : « c'est fluide ») : au mur sur le téléphone, replier « Livres » d'un geste → mouvement fluide, les autres rayons remontent ; déplier → les catégories retrouvent leur état ; même chose en tablettes continues.

## Fiche et « Modifier »

- [ ] **Hors de vos étagères** (S95, 1.77.0), sur le téléphone : la fiche d'un roman → « D'autres livres d'… » → les propositions sont-elles bien de cet auteur, sans doublon ni livre déjà possédé ? « Ajouter en wishlist » → « Annuler » → de nouveau ; la fiche ajoutée (wishlist) a-t-elle titre, auteur, couverture et le lien Open Library ? Un auteur étranger lu en français ; hors ligne, le bouton le dit.
- [ ] **De main en main** (S91, 1.74.0), sur le téléphone puis l'ordinateur : un livre possédé → « Apposer l'ex-libris » → la vignette et la date ; « Annuler », puis de nouveau, puis « Retirer ». « Modifier » → « Mon exemplaire » → ajouter « Offert par … » avec une date → la ligne apparaît à sa place. Un livre prêté puis rendu → « Ajouter un mot » → le mot sous le prêt. Un livre de médiathèque → le timbre sec se devine-t-il sans gêner ? Une bibliothèque sans ex-libris composé → ni vignette ni bouton. Grand écran : les deux blocs côte à côte. Vitrine et cercle : aucune mention n'y apparaît.
- [ ] **Fiche de dates** (S90, 1.73.0), sur le téléphone : ouvrir un livre relu, un JdR mené, un disque souvent écouté → la fiche de dates est-elle lisible, assez courte, à sa place sous Lecture ou Écoute ? Les tampons sont-ils les mêmes sur l'ordinateur ? Toucher « Relu aujourd'hui », puis « Annuler » → un tampon apparaît puis disparaît. Un livre dont un passage est noté : le passage est-il bien le dernier ? Acajou et Bibliothèque clair : l'encre se lit-elle ?
- [ ] **La fiche parle de l'objet** (S87, 1.70.0), sur le téléphone : un jeu de société → joueurs, durée et âge sous le titre, « À jouer » et « Joué » seulement ; un jeu de rôle → son type et son système ; « Modifier » un film → pas de Pages ni d'ISBN, « Montrer tous les champs » les rend ; dans la Collection, chercher « 4 joueurs ». Un disque de la médiathèque → « Je l'écoute aujourd'hui ».
- [ ] **Fiche** : étoiles (S20 : l'étoile active ne fait plus rien, « Retirer la note » efface), avis enregistré, rechargé après actualisation.
- [ ] **Modifier** : emplacement (valeurs proposées), étiquettes ; filtres Étiquette, Emplacement, Ma note.
- [ ] **Fiche d'un JdR** : univers proposé par Wikidata, accepté d'un geste (S17).
- [ ] **Prêter** à un membre (liste proposée), rappel de prêt ancien (date « depuis » de plus de 3 mois).
- [ ] **Annuler** (S20) : après un ajout au Scanner, un ajout groupé depuis la file (objets revenus), « Supprimer ce volume » (photo de couverture revenue), un doublon supprimé, « Je l'ai acheté », un changement de statut ; Ctrl+Z sur l'ordinateur.
- [ ] **Fiche** (S20) : « Lu » sur un volume en cours → invitation à noter, avis ouvert ; l'invitation reste après la synchronisation.
- [ ] **Autre édition et pages** (S34) : Vérifier le code d'une autre édition d'un livre lu à la médiathèque → « Déjà lu » ; « Modifier » → « Remplir depuis une page » avec une page Philibert de JdR (auteurs, éditeur, gamme, ISBN remplis) ; tablettes continues sur téléphone.
- [ ] **Fiche en notice** (S47), sur le téléphone : glisser la bande « Dans la série » fait défiler les volumes sans changer de fiche ; toucher un volume ouvre sa fiche ; « ? » ajoute le tome manquant en wishlist, Annuler le retire ; tirer la feuille vers le haut et vers le bas marche toujours.
- [ ] **Confiance** (S53) : ouvrir une fiche ancienne → « Sources » → « Comparer aux sources » : désaccords, autres couvertures et champs vides proposés, aucune valeur changée ; choisir une couverture, puis « Annuler » (une photo personnelle revient). Entretien → « Désaccords entre sources » → « Comparer 10 fiches ». Le lien « désaccord entre sources » sous le titre est-il assez discret ?
- [ ] **Fiche d'un tome de série** (S23) : « Il vous manque… », ajout en wishlist, « Annuler ».
- [ ] **Où j'en suis** (S75), facultatif : livre en cours → « Noter ma page » ; la retrouver sur l'autre appareil ; marquer « Lu » → la page disparaît, le passage reste.
- [ ] **À la table** (S73), facultatif : fiche d'un jeu de rôle → « Noter une partie » ; la retrouver dans le Bilan et le récit de l'année, et sur l'autre appareil.
- [ ] **Historique** (S60), après avoir ouvert l'application en ligne sur chaque appareil : un livre lu → « Relu aujourd'hui » → « Lu 2 fois » ; un disque écouté deux jours différents → « 2 jours d'écoute » ; retrouvés sur l'autre appareil.
- [ ] **Écoute d'un disque** (S26) : Préféré et écoute du jour gardés après rechargement ; invisibles des autres membres.
- [x] **Saisie** (S41, confirmée sur le téléphone le 2026-12-21) : « Modifier » s'ouvre sur le titre, « Enregistrer » toujours visible en bas ; scanner un livre à la caméra → l'image devient un bandeau, le code est toujours lu, « Ajouter à la bibliothèque » visible sans défiler ; Vérifier un titre possédé → toucher la ligne ouvre la fiche.
- [x] **Fiche et Inventaire** (S42, confirmée sur le téléphone le 2026-12-21) : ouvrir une fiche → mi-hauteur ; la tirer vers le haut ou faire défiler → plein écran ; vers le bas → mi-hauteur, puis fermée ; Inventaire en cartes, sans colonnes vides ; imprimer l'Inventaire (tableau sans colonnes vides).

## Scanner et Vérifier

- [ ] **Ranger** (S89, 1.72.0), sur le téléphone : 1) scanner puis ajouter un tome qui comble un trou d'une série → une bande d'étagère passe au-dessus d'« Annuler », moins d'une seconde, une vibration brève ; la phrase dit « Rangé entre … et … » puis « Les tomes … se suivent désormais. » ; 2) scanner aussitôt le code suivant → la bande disparaît, la caméra n'a pas attendu ; 3) ajouter, puis « Annuler » → la bande disparaît, rien d'autre ; 4) ajouter en wishlist → aucune bande ; 5) traiter la file avec plusieurs volumes sûrs → une seule bande ; 6) Android, Accessibilité → supprimer les animations → bande immobile, même phrase ; 7) une phrase fausse, flatteuse ou trop fréquente : la noter avec le titre du volume.
- [ ] **La fiche et le Scanner** (S83, 1.66.0), sur le téléphone : scanner un livre sans l'ajouter, puis Vérifier depuis l'ordinateur → « Scanné, pas encore ajouté » ; ajouter trois livres de la file → « Les ranger » → leur donner un emplacement ; fiche d'un JdR « papier et PDF » → « Relier le PDF » ; geste Retour depuis la sélection.
- [ ] **Couverture par le favori** (1.65.1) : refaire le favori, copier une fiche du GRoG sur ordinateur et sur téléphone, la coller au Scanner puis dans « Modifier » d'une fiche sans couverture.
- [ ] **Attendus** (S57) : Scanner → coller l'adresse d'une vraie campagne (et une page Kickstarter ou Gamefound par le favori « Copier la fiche »), compléter, « Ajouter, puis un autre objet » ; raccourci « Attendus » ; « C'est arrivé » puis « Annuler » ; se retrouve sur l'autre appareil, mis à jour.
- [ ] **Scanner, JdR** : titre inconnu → liens GRoG, Philibert, Black Book ; adresse collée, page lue.
- [ ] **Vérifier par titre** (S20) : « titre d'une série + numéro » possédé, en wishlist, absent ; ligne de la série (tomes possédés, manquants) ; « Chercher … pour l'ajouter ».
- [ ] **Vérifier, absent** (S20) : « Ajouter à la wishlist… » → fiche proposée, ajout, le mode reste Vérifier.
- [ ] **Vérifier, fraîcheur** (S20) : « Copie à jour. » en ligne ; en mode avion, « Hors ligne ; copie du … à … ».
- [ ] **Genre à l'ajout** (S22) : scanner un roman récent → « Genre : Roman » dans la fiche ; un CD (jeton Discogs) → genre, styles, label.
- [ ] **Ajout d'un film ou d'un jeu** (S27) : scanner un DVD ou une boîte de jeu → code inconnu → catégorie choisie → bien rangé.
- [ ] **Scanner, « Pourquoi ? »** (S25) : code inconnu, autre édition, éditeur probable : explications repliées.
- [ ] **Emprunts** (S29) : Scanner → « Emprunté… » → « Je l'ai chez moi » ; fiche « à rendre dans 21 jours », raccourci « Empruntés » ; « Rendu » puis « Annuler » ; « Lu sur place » compté dans le Bilan.
- [ ] **File du Scanner** (S52), sur le téléphone : caméra ouverte, scanner une dizaine de livres d'affilée sans rien toucher → chacun vibre, la carte montre le dernier, les autres sont triés plus bas ; « Ajouter les … à la bibliothèque », puis « Annuler » → ils reviennent dans la file. Un objet « à confirmer » → « Trancher » → ajouté, le suivant s'ouvre. Photographier un objet sans code-barres → gardé avec sa photo, titre cherché. En mode avion : codes gardés, puis cherchés seuls au retour du réseau ; file visible sur l'ordinateur.
- [ ] **Catalogage** (S50), sur le téléphone : scanner un ancien supplément de JdR → « Jeu de rôle » et sa gamme proposés ; scanner une boîte ou un magazine sans ISBN → catégorie demandée, puis ajout ; ouvrir un objet « à identifier », puis « Plus tard » → il est toujours dans la file. Réglages → Avancé → Essai des sources : noter les trois champs que vous saisissez le plus.
- [ ] **Favori « Copier la fiche »** (S36) : le glisser depuis Réglages → Avancé dans la barre de favoris ; sur la fiche GRoG du Trône de Fer, le cliquer → message « Fiche copiée » ; coller dans « Modifier » de la fiche → champs remplis ; sur téléphone, favori créé avec le code copié.
- [ ] **Jeux de société** (S35) : coller l'adresse Philibert d'un jeu au Scanner (vrai relais) → joueurs, durée, âge, mécanismes ; chercher un jeu par son titre sur téléphone ; « Voir sur BoardGameGeek » ouvre la bonne fiche.
- [ ] **Films** (S31) : scanner un DVD ou un Blu-ray → catégorie Film ou Série, titre, réalisateur ; chercher un film par son titre.
- [ ] **Catégorie d'un disque** (S29) : scanner un single ou une bande originale → catégorie proposée « Single, EP » ou « Bande originale ».
- [x] (2026-12-22, relais déployé, confirmé par l'utilisateur sur son téléphone) **Campagnes lues** (S58) : redéployer le relais (`npx wrangler@4.176.0 deploy` depuis `worker/`), puis coller l'adresse d'un projet Ulule et d'un projet Game On Tabletop dans le Scanner → titre, image, éditeur, mois (Ulule) remplis.

## Bilan et récit de l'année

- [ ] **Bilan** : « Les plus lus » (auteurs, univers, éditeurs), dépenses par mois, « La collection d'année en année ».
- [ ] **Récit de l'année** (S71) : Bilan → « Lire 2026, mois par mois » : les mois disent-ils vrai ? Toucher un titre ; décocher les avis ; « Imprimer ou enregistrer en PDF » depuis le téléphone (couvertures présentes ?).
- [ ] **Carte culturelle** (S67) : Bilan → « Toute la bibliothèque » : la carte dit-elle quelque chose de vrai ? Toucher un nom, puis « Chercher … dans la Collection » ; application toujours utilisable en mode avion.
- [ ] **Lu avant** (S56) : Bilan → « Lus avant d'être catalogués ? », décocher les vraies lectures de l'année, retirer la date des autres, vérifier la phrase puis « Annuler » ; un livre possédé marqué « Lu » → « Sans date » ; un livre « En cours » marqué « Lu » → daté du jour.
- [x] (2026-12-22, confirmé par l'utilisateur sur son téléphone) **À chacun ses lectures** (S61), tous les appareils à jour : Réglages → Bibliothèques → bibliothèque de votre fils → « Les lectures notées ici sont » → son prénom → attribuer les lectures déjà notées ; Bilan « Moi » puis son prénom ; le marquer « Lu » sur un autre livre.

## Entretien et Inventaire

- [ ] **Inventaire** : totaux, tableau par type, impression (aperçu noir sur blanc, en-têtes répétés).
- [ ] **Entretien → Fiches à compléter** : « Chercher pour les 10 premières », décocher un champ, enregistrer ; la provenance de la fiche nomme la source.
- [ ] **Entretien → Tomes manquants** : ajout en wishlist d'un tome manquant.
- [ ] **Entretien en cinq minutes** (S76), sur la vraie collection : les premières tâches proposées sont-elles les plus utiles ? « Ouvrir la fiche », corriger, geste Retour → la suivante.
- [ ] **Entretien → Doublons** : « Ce sont des exemplaires voulus » fait disparaître le groupe.
- [ ] **Entretien → Cotes des disques** (S19) : actualisation, puis « Historique de la cote » sur une fiche.
- [ ] **Entretien → Genres à trouver** (S22) : « Chercher », décocher un genre, enregistrer ; le genre apparaît dans la fiche et la provenance nomme la source.
- [ ] **Entretien** (S25) : résumé et liens ; Inventaire imprimable inchangé.
- [ ] **Genre, série, tome** (S54) : Entretien → « D'après vos autres volumes » : les propositions sont-elles justes ? (décocher les fausses, appliquer, annuler) ; « Séries et tomes à trouver » et « Genres à trouver » par lots ; puis Réglages → Avancé → Essai des sources : comparer « Ce que vous saisissez à la main » à celui du 22 décembre.
- [ ] **Couvertures et nouvelles sources** (S51) : Entretien → Fiches à compléter → « Chercher pour les 10 premières » : des couvertures d'Inventaire ou de la BnF sont proposées pour des fiches qui n'en avaient pas ; après enregistrement, la couverture s'affiche sur le téléphone et le dos prend sa teinte. Scanner un JdR récent resté inconnu jusqu'ici.
- [x] (2026-12-22, confirmé par l'utilisateur sur son téléphone) **Diagnostic** (S63) : Entretien → « À regarder » sur la vraie collection : combien de lignes, et lesquelles sont de fausses alertes ? « C'est normal » puis Annuler ; « Fiches à compléter » → enregistrer → Annuler.

## Gammes, florilèges, vitrine

- [ ] **Gammes corrigées** (S62), sur une vraie gamme : ajouter un ouvrage épuisé, corriger une année, relire la BnF → vos valeurs restent ; Chronologie ; « Elle est complète ».
- [ ] **Gamme** (S55) : republier le relais (`worker/README.md`) ; fiche d'un JdR → « Voir la gamme » → « Chercher à la BnF », puis « Lire cette page » (Philibert) ; ajouter un manquant en wishlist, annuler ; la liste se retrouve sur l'autre appareil.
- [ ] **Signatures** (S81) : florilège → « Montrer par un lien » → cocher « Signer de mon ex-libris » → « Mettre à jour la vitrine » → ouvrir en navigation privée ; décocher, mettre à jour : la signature disparaît.
- [x] (2026-12-22, confirmé par l'utilisateur sur son téléphone) **Florilèges** (S66) : maintenir l'appui sur un volume, en cocher d'autres → « Florilège » → nouveau ; Composer (ordre, mots, présentation) ; « Montrer par un lien » → ouvrir en navigation privée ; retrouver le florilège sur l'autre appareil.
- [x] (2026-12-22, règles publiées, confirmé par l'utilisateur sur son téléphone et en ligne) **Vitrine** (S64) : publier `firestore.rules` version 5 dans la console ; Wishlist → « Partager … par un lien » → Publier ; ouvrir l'adresse en navigation privée ; vérifier qu'un volume possédé n'y est pas.

## Réglages et apparence

- [ ] **Cabinet : Bilan, gammes, Scanner** (S69) : activer la caméra et scanner un livre (image nette et entière dans le viseur ?), ajouter le volume trouvé ; ouvrir une gamme fournie ; regarder le Bilan de l'année.
- [ ] **Mode avion avec les styles** (S68) : ouvrir l'application hors ligne en Bibliothèque puis en Cabinet, les polices doivent rester.
- [ ] **Sauvegarde** (S59), **sur une bibliothèque d'essai** : Réglages → Bibliothèques → en créer une, l'afficher, y ajouter deux volumes dont un avec photo ; Sauvegarde → « Exporter » ; supprimer un volume, puis « Restaurer un fichier… » → aperçu → « Fusionner » : volume et photo revenus ; « Remplacer », puis « Revenir à l'état d'avant ». Exporter ensuite la vraie bibliothèque : aucun volume ni photo signalé ?
- [ ] **Réglages → Importer un tableur** : petit CSV, aperçu, ajout, volumes visibles dans la collection.
- [x] (2026-12-23, confirmé par l'utilisateur sur son téléphone, sauf le mode avion) **Styles** (S68) : Réglages → Apparence → Bibliothèque, puis Cabinet, puis retour au Classique (identique à avant ?) ; sur téléphone, le même choix dans « Affichage ». Regarder les volumes sans couverture, un rayon de plusieurs centaines de volumes, une couverture proche de la couleur de sa salle ; ouvrir en mode avion dans chaque style.
- [x] (2026-12-23, confirmé par l'utilisateur sur son téléphone) **Revue des pages** (S70) : version 1.54.1, noms de genre longs, gammes sans liste.

## Partage : membres d'une bibliothèque et cercle (second compte)

- [ ] **Le cercle et vos envies** (S98, 1.80.0), avec un ami qui a un volume de votre wishlist ou un tome qui manque à une de vos séries : son écran → « Ce que vous cherchez, chez … » le montre-t-il ? Le tome manquant a-t-il la bonne raison ? Toucher une île → ses rayons réduits à ce genre, puis « Montrer tous ses volumes ».
- [ ] **Nos îles communes** (S97, 1.79.0), avec un ami du cercle qui montre des rayons : son écran → « Nos îles communes » : les îles et les deux disques ont-ils un sens ? « Chez …, dans vos îles » : aucun volume que vous avez déjà, des raisons justes ? « Demander à l'emprunter » depuis cette section → la demande arrive chez l'ami.
- [ ] **Cercle** (S82), avec un second compte **non membre** de votre bibliothèque : inviter, accepter ; il ne voit rien ; cocher un rayon → il le voit ; il demande un volume ; décocher → il ne le voit plus ; le retirer du cercle.
- [ ] **Règles version 5, second compte** (S64) : la wishlist partagée et les cadeaux réservés marchent toujours ; « Fermer la vitrine » → l'adresse ne s'ouvre plus.
- [ ] **Wishlist** (S25) : envie, prix visé, lien « vu chez » enregistrés et visibles d'un autre membre ; « Je l'ai acheté » les retire ; liste Wishlist triée par Envie.
- [ ] **Bibliothèque partagée** (S24) : étiquettes « personnel » et « commun » dans une fiche ; absentes dans une bibliothèque à soi seul.
- [ ] Invitation acceptée, consultation en lecture seule, changement de rôle, départ (S14).
- [ ] **Je l'offre** sur un volume de wishlist : visible du second membre, **invisible** du propriétaire (S15).
- [ ] Prêt relié au second compte : « On vous a prêté » dans son Bilan.
- [ ] Partage des lectures (Réglages → Famille) : Bilan familial des deux côtés ; retrait du partage.
- [x] (2026-12-23, confirmé par l'utilisateur : « Règles publiées, ça marche ») **Emprunts entre membres** (S78), après les règles, avec le second compte (rôle lecteur) : « Demander à l'emprunter » → bandeau chez le propriétaire → « Prêter » → « vous prête » chez l'autre → « Je l'ai rendu » → « C'est bien rendu ». Ex-libris changé par le second compte, vu par le premier (Réglages → Bibliothèques → Partage).

## Téléphone : installation, gestes, hors ligne

- [ ] **La carte marine** (S111), sur l'ordinateur puis le téléphone : Archipel → même carte sur les deux ; ranger un volume, rouvrir l'archipel → son île a grandi, les autres n'ont pas bougé, la phrase « Depuis votre dernière visite » le dit ; vagues et rivages sans saccade ; Réglages → « Relever ma carte », ligne « Mer » sous 50 ms.
- [ ] **Appareils accordés** (S77), une fois 1.61.0 sur tous : à la version suivante, laisser l'application ouverte, y revenir plus tard → « Une nouvelle version est prête. Recharger ».
- [ ] **En poche** (S74), sur le téléphone : dans Chrome, page d'un livre → Partager → Bibliothèque (si elle n'y est pas : fermer et rouvrir l'application, attendre un jour, ou la réinstaller) ; faire défiler le mur, passer en mode avion, rouvrir : couvertures présentes, sauf disques Discogs et images Google Books.
- [ ] **Raccourcis d'application** (S24), téléphone : appui long sur l'icône installée → « Vérifier », « Ajouter » ; le Scanner s'ouvre dans le bon mode, caméra ouverte.
- [ ] **Gestes** (S45), sur le téléphone : appui maintenu sur un volume, puis geste Retour → le menu se ferme, la sélection reste ; Retour encore → la sélection se termine, on reste sur la Collection ; ouvrir Filtres puis Retour → Filtres se ferme ; ouvrir la caméra du Scanner puis Retour → la caméra s'arrête ; dans une fiche, glisser à gauche puis à droite → volume suivant puis précédent, sans que la feuille bouge ; faire remonter le contenu d'une fiche jusqu'en haut et tirer encore → la page ne se recharge pas ; « Modifier », changer un champ, toucher Bilan → confirmation ; descendre dans la Collection et toucher son onglet → retour en haut.
- [ ] **Recherche et retour** (S44), sur le téléphone : Vérifier « série + numéro » d'un tome que vous n'avez pas → « Absent » et la liste des tomes possédés ; un titre mal écrit → « Vouliez-vous dire … ? » ; ouvrir une fiche puis geste Retour → la fiche se ferme, la Collection reste ; chercher, passer au Scanner, revenir → même recherche, même endroit.
- [ ] Installation (« Installer l'application »), ouverture hors ligne.
- [ ] Scanner à la caméra.
- [ ] Onglets en bas (S20) : fiche ouverte au-dessus des onglets, bandeau « Annuler » au-dessus des deux ; encoche ou barre de gestes (marge du bas).
- [x] (2026-12-22, confirmé par l'utilisateur sur son téléphone) **Ouverture et bibliothèque affichée** (S65), sur l'application installée : fermer complètement, rouvrir → le logo s'anime sans saut ni changement de taille gênant, puis s'efface ; changer de bibliothèque depuis les raccourcis de la Collection.
- [x] **Ressenti** (S39, confirmé sur le téléphone le 2026-12-21 : barre du bas, Acajou et Nuit) : barre du bas (onglet courant clair, Scanner en pastille) ; en Nuit et Acajou, les planches se voient.
- [x] **Écrans secondaires** (S40, confirmé sur le téléphone le 2026-12-21) : sur le téléphone, tirer la fiche par sa poignée vers le bas → elle se ferme ; un petit tirage la laisse revenir ; la barre « Livres · Musique… » amène au rayon ; Scanner (Photo · PDF · Coller sur une ligne) ; Réglages repliés.
