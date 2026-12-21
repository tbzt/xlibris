# ROADMAP — sessions Claude Code

Une session = un objectif livrable et testable. Ne pas anticiper la session suivante.

## Préalables (hors Claude Code)

- [x] Projet Firebase : Authentication (Google) + Firestore, règles limitant `users/{uid}` à son propriétaire
- [x] Clé Google Books (API Books activée dans le projet Google Cloud de Firebase), saisie le 2026-12-19
- ~~Jeton RPGGeek~~ — sans objet (S12 abandonnée)
- [x] Jeton personnel Discogs (saisi le 2026-12-19, sur l'ordinateur)
- ~~Clé Comic Vine~~ — sans objet (S12 abandonnée)
- ~~Clé API Anthropic~~ — abandonnée le 2026-12-19 : pas d'API Claude dans l'application (décision de l'utilisateur)
- [x] Dépôt GitHub + Pages activé : `tbzt/xlibris`, https://tbzt.github.io/xlibris/

## Sessions

- [x] **S0 — Socle.** Arborescence (`index.html`, `css/`, `js/`, `js/sources/`, `js/ui/`, `docs/samples/`), déploiement Pages, écran Réglages (saisie des clés → `localStorage`), export/import JSON de sauvegarde, jeu de données fictif.
  - Fait le 2026-12-16 ; déployé sur Pages le 2026-12-19. Constats et points à trancher : `docs/analyse.md`.
- [x] **S1 — Données.** `js/store.js` : Auth Google, Firestore avec persistance hors ligne, CRUD des items selon `BRIEF.md` § 3, réglages UI.
  - Fait le 2026-12-19 : projet `xlibris-d609f`, SDK Firebase 13.5.1. Essais réels sur ton compte : voir `docs/analyse.md`.
- [x] **S2 — Étagère.** Thèmes (3), vue étagère, dos générés (§ 6), fiche détail, recherche et filtres. Reprise fidèle de la maquette.
  - Fait le 2026-12-16, avant S1 (bloquée par la création du projet Firebase). Polices hébergées dans le dépôt (`fonts/`) depuis le 2026-12-19.
- [x] **S3 — Autres vues.** Mur de couvertures (séries empilées), liste triable, rangements Type / Univers / Teinte, transitions.
  - Fait le 2026-12-19. Choix et essais : `docs/analyse.md`.
- [x] **S4 — Prototypage sources livres.** BnF, Open Library, Google Books ; tests CORS réels ; échantillons dans `docs/samples/`. **Décision** sur les points ouverts 1 et 2.
  - Fait le 2026-12-19 : adaptateurs BnF et Open Library, échantillons, CORS vérifié depuis GitHub Pages, écran « Essai des sources » (`#/sources`), mesure sur 15 ISBN. Google Books en attente d'une clé.
  - Décisions (2026-12-19) : 1. ambiguïté → choix automatique de la première notice, autres éditions proposées d'un geste ; 2. aucun relais pour les livres, question reportée à S6 (RPGGeek, Comic Vine).
- [x] **S5 — Scan.** `BarcodeDetector` + polyfill conditionnel, modes Ajouter / Vérifier, flux d'ajout, gestion de l'ambiguïté selon la décision S4.
  - Fait le 2026-12-19 : écran Scanner (`#/scanner`), modes Ajouter / Vérifier, fusion `js/merge.js` avec provenance, choix d'édition en un geste, polyfill `barcode-detector` 3.2.6 (zxing-wasm 3.1.9) chargé seulement sans détecteur natif, lecture d'une photo, saisie manuelle. Caméra validée sur le téléphone de l'utilisateur.
- [x] **S6 — Fiches, prêts, couvertures.** Modification et suppression d'une fiche (champs corrigés marqués « manuel » dans `sources[]`) ; prêts (à qui, depuis quand, rendu, historique ; filtre « Prêtés » ; mention dans Vérifier) ; couvertures : 1. Google Books (clé de l'utilisateur), sinon 2. photo prise au téléphone (vignette dans Firestore, collection à part) ou 3. adresse d'image collée ; lien de recherche vers le GRoG (pas d'API, robots refusés).
  - Réorganisé le 2026-12-19 : les comics et JdR sont surtout français, couverts par la BnF ; RPGGeek et Comic Vine passent en S12, facultative.
  - Fait le 2026-12-19 : modification et suppression, prêts, photo de couverture (`users/{uid}/photos/{id}`) et adresse d'image, lien GRoG, photos incluses dans la sauvegarde ; adaptateur Google Books (clé de l'utilisateur) et bouton « Chercher une couverture par l'ISBN » ; contrôle de cohérence des titres entre sources.
- [x] **S7 — Musique.** Discogs (code-barres) + MusicBrainz / Cover Art Archive, cote Discogs. Couvertures : Cover Art Archive puis Discogs, sinon photo ou adresse (comme S6).
  - Terminée (2026-12-19) : MusicBrainz + Cover Art Archive (sans clé), Discogs (jeton personnel), scan des CD et vinyles (EAN et UPC), pressages au choix, support déduit du format, cote indicative Discogs à la demande (prix plancher demandé + lien + date). Les suggestions de prix par état exigent un compte vendeur Discogs : non utilisées.
- [x] **S8 — PDF.** Import via pdf.js (métadonnées → ISBN → nom de fichier), champ lien cloud.
  - Fait le 2026-12-19 : bouton « Importer un PDF » du Scanner, lecture locale par pdf.js 6.5.438 (jsDelivr, chargé à la demande), ISBN cherchés dans les métadonnées puis les 6 premières et 3 dernières pages, titre des métadonnées puis nom du fichier ; lien de partage et service déduit (Drive, Dropbox, OneDrive, Nextcloud…), case « exemplaire papier », rattachement à une fiche existante.
- [x] **S9 — Univers et estimation, sans service payant.** (Prévue avec l'API Claude ; redéfinie le 2026-12-19 : l'utilisateur refuse un service facturé pour une application personnelle.)
  - Fait le 2026-12-19 : univers saisi dans « Modifier », univers déjà utilisés proposés, « Appliquer aussi aux autres volumes de la série » (série ou gamme) ; estimation manuelle des livres, BD, comics et JdR : liens de recherche (Leboncoin, Vinted, AbeBooks, eBay vendus), annonces notées avec adresse, prix, date, état, vente ou prix demandé ; fourchette affichée seulement avec au moins une annonce sourcée. Clé Anthropic retirée des Réglages. Point ouvert 3 sans objet.
- [x] **S10 — Lecture.** Statuts, états JdR, signets sur les dos, filtre pile à lire, dates et statistiques annuelles, wishlist.
  - Fait le 2026-12-19 : statut en un geste sur la fiche (dates de début et de fin tenues à jour, modifiables dans « Modifier »), états JdR cumulables, raccourcis Pile à lire / En cours / Wishlist / Prêtés avec compteurs, filtre États JdR, « Je l'ai acheté » (date et prix payé), écran Bilan (`#/bilan`) par année. Signets et filets sur les dos : déjà en place depuis S2.
- [x] **S11 — Audit.** UX, performances (bibliothèque de 1 000+ items), accessibilité dans les 3 thèmes, README, version 1.0.
  - Fait le 2026-12-19 : contrastes calculés dans les trois thèmes (accent Vélin et signet des thèmes sombres corrigés), vues mesurées avec 1 200 volumes fictifs en mémoire, mises à jour de la recherche regroupées par image, audit des sept écrans (noms, libellés, titres, identifiants), cibles tactiles des liens de recherche, affichage mobile ; `README.md` ; version 1.0.0 (Réglages).
- ~~**S12 — JdR et comics anglophones (facultative).** Adaptateurs RPGGeek et Comic Vine, relais si CORS refusé.~~ Abandonnée le 2026-12-20 : pas de besoin (contenus français, couverts par la BnF).
  - Constats conservés : BoardGameGeek (qui sert RPGGeek) exige une application enregistrée (réponse en une semaine ou plus) et un jeton `Authorization: Bearer …` ; son serveur accepte ce jeton depuis `tbzt.github.io` (pré-vérification CORS), mais recommande de ne pas appeler l'API depuis le navigateur. Comic Vine : clé gratuite, aucun en-tête CORS ; seul JSONP (script tiers exécuté dans la page, déconseillé) ou un relais permettrait de l'utiliser.

## Version 2 — bibliothèques familiales (décidée le 2026-12-20)

Analyse et décisions : `docs/proposition-famille.md`. Décisions retenues : D1 a (un lecteur voit toute la fiche), D2 a (statut de lecture personnel), D3 a (bibliothèque à part pour un enfant), D4 a (seuls les comptes autorisés se connectent).

- [x] **S13 — Bibliothèques.** Modèle `libraries/{id}` (membres et rôles), migration des volumes avec copie conservée, sélecteur, création et gestion des bibliothèques, statuts de lecture et états JdR personnels, Bilan sur toutes les bibliothèques, règles Firestore, comptes autorisés.
  - Fait le 2026-12-20 : règles v2 publiées par l'utilisateur ; migration des 10 volumes vérifiée champ par champ, ancienne copie conservée (suppression depuis les Réglages) ; bibliothèque d'essai créée, renommée, supprimée.
- [x] **S14 — Partage.** Invitations par courriel et rôles (lecteur, éditeur), vues en lecture seule, Vérifier sur toutes les bibliothèques, gestion des membres.
  - Fait le 2026-12-20 : règles v3 publiées ; invitation et annulation vérifiées en réel, Vérifier sur deux bibliothèques vérifié. **Reste à vérifier avec un second compte** : acceptation, consultation en lecture seule, changement de rôle, départ.
- [x] **S15 — Installable et famille.** Application installable (manifeste, démarrage hors ligne), wishlist cadeaux (réservation discrète), prêts entre membres et rappel des prêts anciens, Bilan familial.
  - Fait le 2026-12-20 :
    - installable : `manifest.webmanifest`, icônes (`icons/`), couleur de barre suivant le thème, service worker `sw.js` (fichiers de l'application en réseau d'abord avec revalidation, copie locale hors ligne ; Firebase et bibliothèques épinglées en copie locale d'abord ; sources, Firestore, connexion et relais jamais gardés) ; `tests/sw.test.mjs` vérifie que la liste suit le dépôt et que la version du cache suit `APP_VERSION` (1.1.0) ;
    - wishlist cadeaux : « Je l'offre » sur la fiche d'un volume en wishlist d'une bibliothèque dont on n'est pas propriétaire (`libraries/{id}/reservations/{volume}`), visible des autres membres (« Déjà réservé par … »), jamais du propriétaire (règles) ;
    - prêts : un prêt peut être relié au compte d'un membre (`prets[].uid`, liste des membres proposée) ; durée affichée ; rappel des prêts de plus de trois mois en tête de la collection ; « On vous a prêté » dans le Bilan ;
    - Bilan familial (si une bibliothèque a d'autres membres) : lectures terminées de l'année par membre, pour ceux qui partagent leurs lectures (Réglages → Famille, désactivé par défaut ; copies dans `libraries/{id}/lectures/{uid}__{volume}`) ;
    - règles v4 dans `firestore.rules` ; fonctions pures dans `js/family.js` (`tests/family.test.mjs`) ; 94 tests.
  - Vérifié : démarrage hors ligne (serveur arrêté, page, styles et modules servis par le service worker), chargement des modules modifiés, tests.
  - **Reste** : publier les règles v4 dans la console Firebase ; vérifier connecté et avec un second compte (réservation cachée au propriétaire, prêt relié, Bilan familial, partage puis retrait) ; installation sur Chrome Android. Limite connue : les copies de lectures partagées d'un membre retiré d'une bibliothèque y restent tant qu'il ne retire pas le partage.
- [x] **S16 — Confort.** Au choix : tomes manquants, emplacement, note et avis, étiquettes, doublons, import d'un tableur, inventaire imprimable.
  - Fait le 2026-12-20 (les sept, choisies par l'utilisateur) :
    - emplacement (`manuel.emplacement`) et étiquettes (`etiquettes[]`), communs aux membres : saisie dans « Modifier » (valeurs déjà utilisées proposées), filtres Emplacement (dont « (aucun) ») et Étiquette, recherche ;
    - note (1 à 5 étoiles) et avis, personnels comme le statut de lecture (`avis` dans `users/{uid}/lectures`, non partagé avec la famille), sur la fiche même en consultation, musique comprise ; filtre « Ma note » ;
    - écran **Inventaire** (`#/inventaire`) : inventaire imprimable des volumes possédés par type (prix payés, estimations sourcées, totaux ; impression en noir sur blanc), tomes manquants des séries numérotées avec ajout en wishlist, doublons (même ISBN/EAN, ou même titre, tome et édition) avec suppression confirmée ou « exemplaires voulus » (`manuel.doublonVu`) ;
    - import d'un tableur CSV (Réglages) : lu sur l'appareil, séparateur et colonnes devinés (exports Goodreads et Babelio compris), association modifiable, aperçu, lignes écartées expliquées, ISBN déjà présents écartés, provenance « tableur » ;
    - correctif S15 : le formulaire « Prêter » levait une erreur (attribut `list` posé comme propriété en lecture seule) ; `el()` le pose désormais en attribut ;
    - version 1.2.0 ; `tests/confort.test.mjs` ; 100 tests.
  - Vérifié dans le navigateur (hors connexion) : chargement des modules, import d'un vrai fichier CSV (colonnes devinées, aperçu, ligne écartée), rendu de l'Inventaire vide.
  - **Reste à vérifier connecté** : fiche (étoiles, avis), « Modifier » (emplacement, étiquettes), filtres, Inventaire sur la vraie collection et impression, ajout d'un import ; aucune règle Firestore à changer.

- [x] **S18 — Recherche JdR, complétion, statistiques, vérifications.** Contenu choisi par l'utilisateur le 2026-12-20.
  - Fait le 2026-12-20 :
    - Scanner : jeu de rôle introuvable par titre, ou ISBN inconnu → liens « Chercher la page » (GRoG et Philibert par leur propre recherche, ouverte par l'utilisateur et jamais lue par l'application ; Black Book par une recherche web limitée au site). Format Philibert vérifié le 2026-12-20 dans le script du site : `/fr/recherche?search_query=` ; page d'accueil et script lus une fois, aucune page de résultats chargée (interdites aux robots) et champ d'adresse lu par le relais, ISBN scanné conservé ;
    - Inventaire → **Fiches à compléter** : volumes avec code mais sans auteur, éditeur, année ou couverture ; sources relancées par lots de 10 (une seconde entre deux volumes) ; seuls les champs vides sont proposés, case par case, avec leur source ; titre de la source comparé à celui de la fiche (aucune proposition s'ils n'ont aucun mot commun) ; rien n'est enregistré sans validation (`js/completion.js`) ;
    - Bilan : auteurs, univers et éditeurs les plus lus, dépenses par mois, collection d'année en année (`js/insights.js`) ; les lectures gardent désormais éditeur et univers, les plus anciennes sont complétées par le volume de la bibliothèque affichée ;
    - version 1.3.0 ; `tests/completion.test.mjs` ; 104 tests.
  - Vérifié dans le navigateur : chargement des modules, rendu de l'Inventaire et du Bilan (hors connexion), complétion réelle d'un volume réduit au titre et à l'ISBN (Dune, 9782221252055 : 9 champs proposés, BnF et Open Library).
  - **Vérifications connectées** : liste à cocher dans `docs/verifications.md` (S14 à S18), à parcourir avec l'utilisateur.

- [x] **S19 — Rafale, Scanner hors ligne, suivi des cotes.** Contenu choisi par l'utilisateur le 2026-12-20.
  - Fait le 2026-12-20 :
    - Scanner → mode **Rafale** : codes scannés à la suite (caméra active, saisie, photo), gardés dans `users/{uid}/rafale/{code}` (Firestore : survit hors ligne, suit le compte d'un appareil à l'autre ; règles inchangées), cherchés dans les sources une seconde d'intervalle, cochés puis ajoutés en une fois (bibliothèque ou wishlist) ; codes déjà possédés ou déjà en file écartés ; inconnus : « Saisir » ou « Relancer » (`js/burst.js`, `js/ui/burst-panel.js`) ;
    - Scanner hors ligne : en mode Ajouter sans réseau, le code est gardé dans la rafale ; la file est cherchée à l'ouverture du Scanner et au retour du réseau ; « Garder ce code pour plus tard » sur un ISBN inconnu des sources ;
    - suivi des cotes Discogs : chaque relevé s'ajoute à `coteHistorique` (un par jour, 60 au plus ; la cote déjà enregistrée devient le premier point), évolution et historique sur la fiche ; Inventaire → **Cotes des disques** : total, plus fortes variations, actualisation par lots de 20 des cotes de plus de 30 jours (`js/market.js`) ;
    - version 1.4.0 ; `tests/burst.test.mjs` ; 107 tests.
  - Vérifié dans le navigateur (hors connexion) : chargement des modules, Scanner en mode Rafale, panneau vide ; interrogation réelle d'une entrée (ISBN 9782205046731 : BnF et Open Library, fiche valide).
  - **Reste à vérifier connecté** (ajouté à `docs/verifications.md`) : rafale à la caméra sur le téléphone, mode avion puis retour du réseau, ajout groupé, cotes actualisées et historique.

- [x] **S20 — Confort mobile et droit à l'erreur.** Issue de la revue UX simulée (`docs/revue-ux.md`, version 1.3.0), retenue par l'utilisateur le 2026-12-20. Références entre parenthèses : numéros de la revue.
  - Navigation mobile : barre d'onglets en bas sous 40 rem (Collection · Scanner central · Bilan · Plus), la barre actuelle déborde à 375 px (D1) ; pastilles de thème déplacées dans les Réglages (D2).
  - Droit à l'erreur : bandeau « Annuler » de quelques secondes après ajout (Scanner, rafale comprise), suppression, changement de statut et « Je l'ai acheté » ; `confirm()` gardé pour l'irréversible massif (U1).
  - Vérifier : recherche par titre dans la copie locale, avec les autres tomes de la série possédés ; « Ajouter à la wishlist » sur un verdict absent, après un geste explicite ; date de la copie locale dans le verdict (Q1, Q2, U8).
  - Fiche : intitulés visibles « Lecture » et « À la table » (états JdR), ordre statut → actions (Modifier, Prêter, PDF) → note → reste replié ; note et avis proposés au passage à « Lu » ou « Abandonné », étoiles repliées avant ; toucher l'étoile active ne l'efface plus (D6, D7, U2, U3).
  - Collection vide orientée vers le Scanner, puis l'import d'un tableur ; jeu fictif en lien discret (D8). Invite de recherche annonçant ISBN, étiquettes, emplacement (Q10).
  - Hors S20, à reprendre plus tard : serre-livres (D4), « Que lire ensuite ? » (U4), raccourcis d'application (Q3), appui long sur un dos promis par le BRIEF § 6 et non implémenté (Q4), Réglages à deux niveaux (U6).
  - Fait le 2026-12-20 :
    - navigation : sous 40 rem, onglets fixés en bas (Collection · Bilan · **Scanner** au centre · Inventaire · Réglages) — les cinq tiennent à 375 px, d'où pas de menu « Plus » ; la fiche s'ouvre au-dessus ; thème choisi dans Réglages → Apparence (pastille et nom), retiré de l'en-tête ; correctif : le champ fichier de l'import d'un tableur (S16) élargissait la page des Réglages sur téléphone ;
    - annulation (`js/ui/undo.js`) : bandeau de 8 s (suspendu au survol ou au focus), Ctrl+Z hors champ de saisie ; ajout au Scanner, ajout en rafale (codes remis dans la file), tomes manquants ajoutés en wishlist, suppression d'un volume (fiche, lecture personnelle et photo remises : `restoreItem`) dans « Modifier » et dans Doublons, désormais en un geste, « Je l'ai acheté », statut et états JdR ;
    - Vérifier : par titre dans la copie locale (`js/verify.js` : mots + numéro de tome, « t3 », « tome 3 » ; un nombre du titre n'est pas pris pour un tome), état des séries reconnues (`seriesHoldings` : possédés, wishlist, manquants), 8 volumes affichés au plus ; verdict absent → « Ajouter à la wishlist… » ou « Chercher … pour l'ajouter » (fiche proposée, rien d'écrit avant le choix, le mode reste Vérifier) ; fraîcheur : « Copie à jour. » ou date et heure de la dernière réception du serveur (`syncedAt`, gardée par bibliothèque dans `localStorage`) ;
    - fiche : intitulés visibles « Lecture » et « À la table », états JdR en cases ; ordre statut → Modifier et liens → prêt → note → estimations → détails ; note repliée sous « Noter » tant que le volume n'est ni lu ni abandonné (sauf note ou avis déjà donnés, ou musique) ; au passage à « Lu » ou « Abandonné », invitation et avis ouvert, gardés quand la synchronisation redessine la fiche ; l'étoile active ne retire plus la note (« Retirer la note ») ;
    - collection vide : « Scanner un premier livre », puis import d'un tableur ou d'une sauvegarde, jeu fictif en second ; invite de recherche « Titre, auteur, ISBN, étiquette… » ;
    - version 1.5.0 ; `tests/s20.test.mjs` ; 110 tests.
  - Vérifié dans le navigateur (hors connexion, 375 px et ordinateur) : chargement des modules modifiés, page à 375 px de large sans défilement horizontal (Collection et Réglages), onglets et Scanner au centre, thème dans les Réglages, fiche d'un JdR (intitulés, cases, ordre, « Noter » replié), invitation après « Lu » conservée au redessin, bandeau « Annuler » (annulation exécutée, « Annulé. »).
  - **Non vérifié** : tout ce qui écrit (connexion nécessaire) — voir `docs/verifications.md` ; le service worker ne s'enregistre pas dans le navigateur intégré (erreur déjà présente avant S20, fichier servi et syntaxe valide) : démarrage hors ligne de la 1.5.0 à vérifier sur le téléphone. Limite connue : une photo de couverture jamais affichée sur l'appareil et supprimée hors ligne n'est pas remise par l'annulation.

- [x] **S21 — Grand écran.** Demandé par l'utilisateur le 2026-12-20 : écran de PC mal exploité, en-tête trop haut, fiche en désordre avec une couverture minuscule.
  - Fait le 2026-12-20 :
    - en-tête : « Cabinet » retiré ; le nom devient un lien vers la Collection ; à partir de 64 rem, une seule ligne collée en haut (nom, navigation, bibliothèque, synchronisation) ;
    - page élargie à 104 rem (au lieu de 64) ; outils de la Collection sur deux lignes (recherche ; raccourcis à gauche, rangement et vue à droite, qui passent l'un sous l'autre si la place manque) ;
    - fiche : à partir de 64 rem, colonne à droite collée sous l'en-tête (la collection reste visible et cliquable à gauche), plus large en modification ; couverture de 9,5 rem en 2:3 (64 px sur téléphone, au lieu de 52), titre plus grand, fermeture en coin, « Prêter » à côté de « Modifier », blocs séparés par un filet, « Détails » ouverts d'emblée ; sur téléphone, feuille du bas inchangée ;
    - correctif : la zone d'invitations, vide, gardait 52 px en tête de chaque écran (`display: grid` l'emportait sur `hidden`) ;
    - version 1.6.0 ; 110 tests.
  - Vérifié dans le navigateur avec le jeu fictif (store simulé en mémoire, sans connexion ni écriture) : 1440 et 1920 px, 375 px ; Vélin, Acajou, Nuit ; étagère et mur ; fiche, modification, fermeture ; pas de défilement horizontal.
  - **Non vérifié** : avec la vraie collection connectée (couvertures réelles, longues listes) ; tablette en portrait (en dessous de 64 rem, mise en page téléphone élargie).
  - Complément (1.6.1, 2026-12-20) : sur grand écran, les groupes de l'étagère et du mur se partagent les rangées, dans leur ordre ; chaque groupe réclame la largeur de ses dos ou de ses couvertures (`--fill`, calculée par la vue), plafonnée aux deux tiers pour qu'un petit groupe trouve place à côté d'un long, qui passe alors sur plusieurs tablettes. Vérifié avec 132 volumes fictifs (rangements Type et Univers, étagère et mur, fiche ouverte ou non, 1440 px ; téléphone inchangé).

- [x] **S22 — Genres.** Demandé par l'utilisateur le 2026-12-20 : distinguer roman, essai, poésie… sans saisie fastidieuse ; pour la musique, récupérer le genre et le style Discogs pour trier.
  - Fait le 2026-12-20 :
    - champ `meta.genre` (texte libre) pour tous les types, `meta.styles` (liste) pour la musique ; proposés à l'ajout, avec provenance dans `sources[]`, corrigeables dans « Modifier » (genres déjà utilisés et liste courte en suggestion : Roman, Nouvelles, Poésie, Théâtre, Essai, Documentaire, Biographie, Jeunesse…) ;
    - livres, BnF : d'abord la zone 686 (cadre de classement de la Bibliographie nationale française, liste officielle : 801 Poésie, 802 Théâtre, 803 Romans, 804 Essais, 809 Jeunesse, 920 Biographies, autres classes → Documentaire ; BD et jeux exclus), sinon la position 11 de la zone 105 (théâtre, essai, nouvelles, poésie…) ou la position 12 (biographie). Constaté sur le catalogue : la BnF code « a » (fiction) des recueils de poèmes (Les Fleurs du mal) ; ce code seul ne donne donc rien. Sources consignées dans `docs/samples/bnf-cadre-classement.txt` ;
    - musique, Discogs : premier genre (Rock, Electronic…) et styles (Disco, Synth-pop…), tels que Discogs les écrit ;
    - Collection : filtres « Genre » (avec « sans genre ») et « Éditeur ou label », rangement « Genre » (à côté de Type, Univers, Teinte) ; la recherche porte aussi sur le genre et les styles ; la fiche affiche Genre, Styles et Label ;
    - Inventaire → « Genres à trouver » : livres et disques avec un code mais sans genre, relancés par lots de 10 ; seul le genre (et les styles) est proposé, case par case, rien n'est enregistré sans validation ;
    - version 1.7.0 ; `tests/genre.test.mjs` ; 116 tests.
  - Vérifié : sur le catalogue de la BnF (Les Fleurs du mal → Poésie, études sur Germinal → Critique littéraire, L'Égrégore → Roman) ; échantillon Discogs (Random Access Memories → Electronic ; Disco, Funk, Synth-pop…) ; dans le navigateur avec le jeu fictif : filtres, rangement Genre, fiche d'un vinyle, formulaire Modifier, section « Genres à trouver » (recherche lancée sur la BnF).
  - **Non vérifié / limites** : les notices BnF anciennes (avant les années 2000 environ) portent un ancien cadre (83, 821, 823…) sans liste officielle trouvée, ou rien : pas de genre proposé, à choisir à la main ; le genre « Album » (jeunesse) n'est pas déduit (code d'audience de la zone 100 non vérifié) ; BD, comics et JdR n'ont pas de source de genre (saisie libre) ; Discogs sans jeton : pas de genre musical ; enregistrement réel connecté (voir `docs/verifications.md`).

- [x] **S23 — Repères et invitations.** Choisi par l'utilisateur le 2026-12-20 parmi les recommandations de la revue UX (D4, U4, Q9, Q4).
  - Fait le 2026-12-20 :
    - serre-livres (D4) : dans l'étagère, une plaque au nom de la série ou de la gamme devant chacune de ses suites de deux volumes ou plus, quand le groupe en mêle plusieurs (rien pour un groupe d'une seule série) ;
    - « Que lire ensuite ? » (U4) : bouton à côté des raccourcis, trois volumes de la pile à lire avec leur raison (suite d'une série entamée, le plus ancien de la pile, au hasard) ; « Autre tirage », « Fermer » ; un titre ouvre la fiche ;
    - tomes manquants dans la fiche (Q9) : état de la série (possédés, en wishlist, « Il vous manque le tome 4 ») et ajout en wishlist d'un geste, annulable ;
    - appui long sur un dos ou une couverture (Q4, promis par le BRIEF § 6) : menu rapide — statut de lecture (annulable), « Ouvrir le PDF », « Ouvrir la fiche » ; même menu au clic droit et à la touche Menu (Maj+F10) ; flèches, Échap, focus rendu au dos ;
    - version 1.8.0 ; `tests/s23.test.mjs` ; 118 tests.
  - Vérifié dans le navigateur avec le jeu fictif (store simulé, sans connexion) : serre-livres (Néon Fracture), panneau « Que lire ensuite ? », bloc série et ajout du tome manquant avec « Annuler », menu rapide (statut changé, Échap, focus) à 1024 et 375 px, sans défilement horizontal.
  - **Non vérifié** : l'appui long au doigt sur Chrome Android (simulé par l'événement « contextmenu », que Chrome émet à l'appui long) ; avec la vraie collection connectée.

- [x] **S24 — Téléphone et famille.** Choisi par l'utilisateur le 2026-12-20 parmi les recommandations de la revue UX (Q3, U6, U5, D3).
  - Fait le 2026-12-20 :
    - raccourcis d'application (Q3) : appui long sur l'icône → « Vérifier » ou « Ajouter » (`#/verifier`, `#/ajouter`) ; le Scanner s'ouvre dans ce mode et la caméra démarre d'elle-même (sans caméra, le champ de saisie prend le focus) ; l'adresse redevient `#/scanner` ;
    - Réglages à deux niveaux (U6) : Compte, Apparence, Bibliothèques, Famille, Sauvegarde, Tableur, Jeu fictif ; puis « Avancé », replié : clés des sources, relais de lecture, Essai des sources ; les renvois de l'application disent « Réglages → Avancé » ;
    - « personnel » et « commun » (U5) : dans une bibliothèque qui a d'autres membres, petites étiquettes sur « Lecture » et « Ma note » (à vous) et sur « Détails » (commun) ; « Modifier » rappelle que la fiche est commune ;
    - en-tête de la Collection sur téléphone (D3) : vue et rangement repliés derrière « Affichage : Étagère, type ▾ » ; raccourcis sur une ligne qui défile ; « Filtres (n) » compte les filtres posés (tous écrans) ;
    - version 1.9.0 ; `tests/s24.test.mjs` ; 120 tests.
  - Vérifié dans le navigateur (hors connexion ; jeu fictif, store simulé) : `#/verifier` ramené à `#/scanner` ; Réglages (Avancé replié, clés et relais dedans) ; à 375 px, Affichage, raccourcis défilants, Filtres (1), pas de défilement horizontal ; fiche d'une bibliothèque partagée (trois étiquettes, note de « Modifier ») ; ordinateur inchangé.
  - **Non vérifié** : les raccourcis depuis l'icône installée sur Android (le manifeste n'est relu qu'à la mise à jour de l'application installée, parfois au bout d'un jour) ; caméra démarrée sans geste (autorisation déjà accordée attendue) ; étiquettes avec de vrais membres. Non fait : la recherche collante et les « Pourquoi ? » du Scanner (revue UX, D3 et U6).

- [x] **S25 — Wishlist et Entretien.** Choisi par l'utilisateur le 2026-12-20 (revue UX : wishlist enrichie, Inventaire scindé ; restes de S24 : recherche collante, « Pourquoi ? » du Scanner).
  - Fait le 2026-12-20 :
    - wishlist enrichie : section commune `souhait: { envie, prixVise, lien }` (envie : Très envie, Envie, Un jour) ; dans la fiche, l'envie en un geste (annulable), prix visé et lien « vu chez » repliés ; dans les Détails (visibles des membres, utiles aux cadeaux) ; validée par le schéma (lien http(s) seulement) ; retirée à l'achat ;
    - vue Liste : quand tout ce qui est affiché est en wishlist (raccourci Wishlist), la colonne « Envie » remplace « Lecture » et trie par envie puis prix visé ;
    - « Entretien » remplace « Inventaire » dans la navigation : résumé en tête (séries incomplètes, doublons, fiches et genres à compléter, avec liens), puis tomes manquants, doublons, fiches à compléter, genres, cotes des disques ; l'Inventaire (`#/inventaire`) ne garde que la liste imprimable, avec un lien de l'un à l'autre ;
    - recherche collante sur téléphone : le champ, rattaché au formulaire par l'attribut `form`, reste en haut de l'écran sans emporter la barre d'outils ;
    - Scanner : explications techniques (sources, autre édition, préfixe ISBN, relais) repliées sous « Pourquoi ? » ;
    - version 1.10.0 ; `tests/s25.test.mjs` ; 123 tests.
  - Vérifié dans le navigateur (hors connexion ; jeu fictif, store simulé) : navigation « Entretien », écrans Entretien (résumé, lien vers une section sous l'en-tête collant) et Inventaire ; fiche d'un volume en wishlist (envie, prix visé, lien, erreur lisible, Détails), colonne Envie ; à 375 px, recherche collée en haut pendant le défilement, saisie et « Réinitialiser » ; ordinateur inchangé.
  - **Non vérifié** : les blocs « Pourquoi ? » du Scanner à l'écran (code inconnu et autre édition : parcours qui demandent la connexion) ; enregistrement réel du souhait.

- [x] **S26 — Derniers points de la revue UX.** Choisi par l'utilisateur le 2026-12-20 (Q8, B5, U7, statuts musique).
  - Fait le 2026-12-20 :
    - étiquettes épinglées : dans Filtres, une étiquette choisie s'épingle (« Épingler « Pour samedi » en raccourci ») et devient un raccourci compté à côté de « Pile à lire » ; six au plus ; réglage `raccourcis` de l'utilisateur ; un raccourci dont l'étiquette n'est plus utilisée disparaît ;
    - PDF en un geste : lien « PDF » à côté du titre dans la Liste et en pastille sur la couverture dans le Mur (nouvel onglet, intitulé « Ouvrir le PDF de… ») ;
    - estimation manuelle proposée seulement pour un volume de valeur (possédé, prix payé ou d'origine ≥ 30 €, mention de rareté : collector, limité, numéroté, épuisé, dédicacé, signé, édition originale, étiquette « valeur » ; BD, comics, JdR d'avant 1990) ou déjà estimé ; section « Volumes de valeur à estimer » dans l'Entretien, avec la raison ;
    - disques : bloc « Écoute » personnel dans la fiche (Préféré, « Je l'écoute aujourd'hui », dernière écoute ; « à ressortir ? » après 30 jours), annulable ; filtre « Écoute » (préférés, écoutés depuis 30 jours) ; gardé avec la lecture personnelle (`ecoute`, `users/{uid}/lectures`), jamais dans la partie commune ;
    - version 1.11.0 ; `tests/s26.test.mjs` ; 126 tests.
  - Vérifié dans le navigateur (hors connexion ; jeu fictif, store simulé) : épingler, raccourci compté et actif, retirer ; lien PDF dans la Liste (44 px) et pastille dans le Mur ; Écoute d'un vinyle (Préféré, écoute du jour) ; formulaire d'estimation présent pour un volume payé 45 €, absent pour un autre ; section de l'Entretien et résumé.
  - **Non vérifié** : écriture réelle de l'écoute dans Firestore (la règle des lectures ne filtre pas les champs : rien à changer, à confirmer connecté). La copie partagée des lectures (Bilan familial) ne reprend pas l'écoute (`sharedReading` ne garde que la lecture).
  - Rangement « Teinte » : gardé (décision de l'utilisateur, 2026-12-20).

- [x] **S27 — Rayons, catégories, supports.** Demandé par l'utilisateur le 2026-12-20 : segmenter comme une médiathèque (livres, musique, films, ludothèque), JdR en ludothèque.
  - Fait le 2026-12-20 :
    - `js/catalog.js` : quatre rayons (Livres, Musique, Films, Ludothèque) ; seize catégories (Livre, Bande dessinée, Comics, Manga ; Album, Single-EP, Compilation, Bande originale ; Film, Série, Documentaire, Spectacle ; Jeu de rôle, Jeu de société, Livre-jeu, Jeu vidéo) ; supports par rayon (papier, PDF, numérique, livre audio, CD, vinyle, cassette, DVD, Blu-ray, boîte) ; le champ `type` garde la catégorie ;
    - un livre s'affiche selon la forme de son genre (Roman, Nouvelles, Poésie, Théâtre, Essai, Documentaire, Jeunesse, Beau livre ; sinon « Autres livres ») : rien à ressaisir, corrigeable par le genre ;
    - conversion : `cd`, `vinyle` → `album` avec ce support, à la lecture (store, sauvegarde, tableur, ajout) ; réécrit à la prochaine modification du volume ; les anciennes valeurs restent valides ;
    - rangement « Rayon » (ex-Type) : un groupe par catégorie, le rayon en surtitre ; filtres Rayon et Catégorie (catégories présentes) ; « Statut » ; recherche par catégorie et support (« manga », « vinyle », « blu-ray ») ; colonne Catégorie ; Inventaire par « Rayon › Catégorie » ;
    - statuts selon l'activité : lecture (à lire, lu), visionnage (à voir, vu), partie (à jouer, joué) ; rien pour la musique (bloc Écoute) ; le Bilan et « Que lire ensuite ? » ne comptent que les lectures ;
    - fiche : « Catégorie : Films › Film », support, Réalisation (films) ou Artiste(s) (musique) ; Modifier : catégories par rayon, supports du rayon et mots du statut mis à jour au changement de catégorie ;
    - Scanner et rafale : catégorie au lieu de type ; un code EAN peut être un album (CD, vinyle), un film (DVD, Blu-ray), une série, un jeu de société ou un jeu vidéo ; un ISBN, un livre, une BD, des comics, un manga, un JdR, un livre-jeu ; tableur : « manga », « dvd », « film », « jeu de société »… reconnus ;
    - dos : tailles par catégorie, et par support pour la musique (vinyle plus haut) et les films (DVD, Blu-ray) ; boîte de jeu plus large ;
    - jeu fictif : un film et un jeu de société ; version 1.12.0 ; `tests/s27.test.mjs` ; 131 tests.
  - Vérifié dans le navigateur (hors connexion ; jeu fictif, store simulé) : groupes « Livres › Romans, Essais, Bandes dessinées, Comics », « Musique › Albums », « Films », « Ludothèque › Jeux de rôle, Jeux de société » ; filtres ; fiche d'un film (Visionnage, À voir, Vu ; Détails) ; Modifier (Film → Jeu de société : supports Boîte, statuts À jouer, Joué ; Film → Série) ; un ancien CD affiché comme album.
  - **Non vérifié** : lecture de la collection réelle (conversion de ses disques), écriture dans Firestore (règles sans contrôle du type : rien à changer, à confirmer) ; appareil resté sur une version antérieure qui recevrait un volume « album » (le service worker met l'application à jour au chargement suivant).
  - **Reste** : aucune source ne connaît encore les films ni les jeux de société (saisie à la main, ou titre) ; à proposer comme dépendances, après un échantillon réel (`docs/samples/`) : BoardGameGeek (même API que RPGGeek) pour les jeux, BnF ou TMDB (clé personnelle) pour les films. Catégorie d'un disque (single, compilation, bande originale) : faite en S29, d'après MusicBrainz.

- [x] **S28 — Actions groupées.** Demandé par l'utilisateur le 2026-12-20 : gérer en masse les genres, les étiquettes, la suppression, etc.
  - Fait le 2026-12-20 :
    - Collection : bouton « Sélectionner » (ligne de recherche) ; en mode sélection, un dos, une couverture ou un titre de la liste se coche au lieu d'ouvrir la fiche (`aria-pressed`) ; « Tout (N) » coche les volumes affichés par la recherche et les filtres ; « Aucun », « Terminer », Échap ;
    - barre collée en bas (`js/ui/bulk-bar.js`), revue à la demande de l'utilisateur (« pas très pratique ni élégant » : menu déroulant, champ, « Appliquer », cinq boutons encadrés) : une ligne fine — ✕ (terminer), « N sélectionnés » (« dont N masqués par les filtres »), « Tout (N) » tant que des volumes affichés ne sont pas cochés, puis les actions en texte (Statut, Étiquettes, Genre, Catégorie, Emplacement, Possession | Supprimer), qui défilent sur téléphone ; l'action touchée ouvre au-dessus un panneau de choix en pastilles, où un geste suffit ; la valeur déjà commune à toute la sélection est cochée ;
    - panneaux : statut (mots de l'activité si la sélection est homogène : À voir, Vu ; sinon génériques ; « Sans statut » ; disques laissés et signalés) ; étiquettes (celles de la sélection, cochées si tous l'ont, en pointillé avec « 2/3 » si une partie l'a, puis les autres connues : toucher ajoute à tous, cochée retire de tous ; champ « Nouvelle étiquette » ; le panneau reste ouvert pour enchaîner) ; genre (douze propositions, « Retirer le genre », « Autre genre… ») ; catégorie (par rayon) ; emplacement (connus, « Retirer », nouveau) ; possession ; supprimer (question, « Supprimer N volumes » ou « Garder ») ; Échap referme le panneau, puis la sélection ;
    - bandeau « Annuler » placé au-dessus de la barre d'après sa hauteur réelle (`--bulk-height`, ResizeObserver) ;
    - actions appliquées : genre (vide : retiré), étiquettes sans doublon (casse, accents), emplacement, catégorie (supports gardés s'ils existent dans le nouveau rayon, sinon celui par défaut), statut, possession (passer en « Possédé » note l'achat du jour et retire le souhait), suppression ;
    - chaque action est annulable (bandeau « Annuler », Ctrl+Z) ; un volume déjà dans l'état voulu n'est pas réécrit (« N autres déjà à jour ») ; provenance « manuel » comme dans Modifier (`applyEdit`) ;
    - bibliothèque en consultation : seule l'action Statut (personnelle) est proposée ;
    - entrée sans bouton (demandé par l'utilisateur) : appui maintenu (450 ms, au doigt comme à la souris ; annulé si le doigt glisse : défilement) sur un dos, une couverture ou un titre → sélection, ce volume coché ; en sélection, appui maintenu ou Maj+clic = plage depuis le dernier volume touché (ordre de l'écran) ; Ctrl+clic (Cmd+clic) entre en sélection ; décocher le dernier volume, « Aucun » ou une suppression referment le mode ; le bouton « Sélectionner » reste pour le clavier ;
    - appui maintenu hors sélection : le volume est coché **et** son menu rapide (S23 : statut, PDF, fiche) s'ouvre, avec « Touchez d'autres volumes pour les sélectionner avec. » ; une entrée choisie n'agit que sur ce volume et referme la sélection ; toucher un autre volume ferme le menu et l'ajoute ; fermer le menu sans choisir garde la sélection ; le menu natif du navigateur est retenu ; clic droit et touche Menu : menu rapide seul, comme avant ;
    - `js/bulk.js` (fonctions pures) ; `deleteItems` dans `js/store.js` (fiches, photos, lectures, par lots de 450) ; version 1.13.0 ; `tests/s28.test.mjs` ; 141 tests.
  - Vérifié dans le navigateur (hors connexion ; jeu fictif, store simulé) : étagère et liste en mode sélection ; genre « Roman » sur deux livres (rangés sous Romans), annulation ; tout sélectionner, étiquettes ajoutées puis retirées, statut « Lu » (disques ignorés), catégorie → Film puis annulation, suppression confirmée puis annulée ; consultation : Statut seul ; téléphone (375 px) : barre au-dessus des onglets ; appui court → fiche, appui maintenu → sélection, plage par appui maintenu et Maj+clic, Ctrl+clic, appui qui glisse ignoré, menu natif retenu au doigt, clic droit → menu rapide ; au format téléphone : appui maintenu → coché + menu, « Lu » choisi → statut posé et sélection refermée, autre volume touché → menu fermé, 2 sélectionnés (événements simulés) ; barre revue, ordinateur et téléphone : étiquette en pointillé « 2/3 » puis cochée après un toucher, panneaux Catégorie (par rayon), Statut (« Lu » coché ensuite), Genre (« Uchronie » saisi : 3 volumes), Possession, Emplacement, Supprimer (Garder, puis 3 supprimés et restaurés), Échap.
  - **Non vérifié** : écritures réelles dans Firestore (lots, annulation d'une grande suppression avec photos) ; appui maintenu sur un vrai téléphone Android (délai du menu natif, vibration, défilement) : seulement simulé.

- [x] **S29 — Emprunts à la médiathèque, catégorie des disques.** Demandé par l'utilisateur le 2026-12-20 : « dire que je l'ai lu à la médiathèque, ou que je l'ai chez moi de la médiathèque » ; reste de S27 (catégorie d'un disque).
  - Fait le 2026-12-20 :
    - possession « Emprunté » et `emprunt: { lieu, depuis, retour, rendu }` (`js/borrow.js`, fonctions pures) ; trois semaines par défaut ; médiathèques déjà utilisées proposées, la plus récente d'abord ;
    - Scanner, Ajouter : troisième bouton « Emprunté… » (lieu, date de retour) → « Je l'ai chez moi » ou « Lu sur place, déjà rendu » (statut Lu, terminé aujourd'hui) ; Vérifier : « Emprunté, chez vous », « Déjà lu, emprunté (lieu) » ;
    - fiche : « Emprunté à … le …, à rendre dans N jours (date) » ; « Rendu » (annulable), « Prolonger » (trois semaines), « Je l'ai acheté » ; rendu : « Emprunté de nouveau » ; Modifier : bloc Emprunt (lieu, dates) visible quand la possession est « Emprunté » ;
    - Collection : raccourci « Empruntés » (chez soi, visible s'il y en a), filtre « Emprunts » (Chez moi, Rendus), recherche par médiathèque, rappel « Emprunt à rendre : … (à rendre demain / en retard de N jours) » à trois jours, dos et couvertures en pointillé, nom accessible « emprunté », colonne Statut de la liste ; menu rapide « Rendu à la médiathèque » ; actions groupées : possession « Emprunté » et « Rendus aujourd'hui (N) » ;
    - « Que lire ensuite ? » : l'emprunt pas encore lu passe en tête, avec sa date de retour ; Bilan : « dont N empruntés à la médiathèque » ; tableur : « médiathèque », « emprunté » dans la colonne Possession → emprunt rendu ;
    - disques : catégorie d'après le groupe de parutions MusicBrainz (Single, EP → Single ; Compilation ; Soundtrack → Bande originale ; échantillon réel `docs/samples/musicbrainz-types.json`), reprise par le Scanner, la rafale et l'ajout ; priorité des sources corrigée pour les catégories composées (`single:cd`) ;
    - version 1.14.0 ; `tests/s29.test.mjs` ; 149 tests.
  - Vérifié dans le navigateur (hors connexion ; jeu fictif avec deux emprunts, store simulé, sources coupées) : rappel, raccourci, fiche, « Rendu » puis « Annuler », « Que lire ensuite ? », Modifier (date de retour changée) ; Scanner : bloc « Emprunté… », « Lu sur place » enregistré (lieu, rendu, Lu).
  - **Non vérifié** : écritures réelles dans Firestore ; téléphone ; Discogs : la documentation officielle (formats, descriptions « Single », « Compilation ») a répondu 403, la catégorie n'est donc lue que dans MusicBrainz, sans deviner les libellés Discogs.

- [x] **S30 — Rangement des disques.** Demandé par l'utilisateur le 2026-12-20 : par artiste, puis par date.
  - Fait le 2026-12-20 : dans chaque rayon et rangement, les disques suivent l'artiste (premier nom, A → Z, sans article en tête : The, Les, Le, La, L'), puis l'année, puis le titre ; sans artiste : à la fin ; livres inchangés (série, tome) ; prénom et nom gardés tels que la source les donne (aucune règle sûre pour distinguer un groupe d'une personne) ; version 1.15.0 ; `tests/s30.test.mjs` ; 152 tests.
  - Vérifié : ordre du jeu fictif (même artiste : 1998 avant 2004). **Non vérifié** : la vraie discothèque (compilations à « Various », rangées à V).

- [x] **S31 — Films par la BnF.** Choisi par l'utilisateur le 2026-12-20 (BnF plutôt que TMDB : code-barres reconnu, ni clé ni nouvelle dépendance).
  - Constats (appels réels, échantillons `docs/samples/bnf-film-*.xml`, `bnf-serie-titre.xml`) : la BnF décrit les DVD et Blu-ray du dépôt légal, avec l'EAN (zone 073, index `bib.ean`), le support (215), les réalisateurs (702, rôle 300) ; « Série en version originale » en note 300 pour une série ; certaines notices n'ont pas de réalisateur (Blu-ray d'*Intouchables*).
  - Fait le 2026-12-20 :
    - `js/sources/bnf.js` : notices d'image animée (en-tête « g ») → catégorie et support (`film:dvd`, `serie:bluray`), titre, partie (« Livre V ») en sous-titre, mention d'édition (« édition collector »), série, réalisateurs, éditeur sans « [éd., distrib.] », année, EAN ; recherche par EAN (UPC aussi essayé précédé de 0), vidéos seulement ;
    - Scanner, rafale, Entretien : un code EAN interroge aussi la BnF (`codes` déclarés par la source, `js/sources/index.js`) ; catégorie proposée « Film — DVD », « Série — DVD »… ; « éditions portent ce code » au lieu de « pressages » ;
    - recherche par titre : livres et vidéos interrogés à part (cinq vidéos au plus dans une recherche mêlée), vidéos seules si la catégorie est un film, aucune requête BnF pour un disque ; catégorie affichée dans chaque résultat ; 20 résultats au lieu de 12 ;
    - priorité des sources pour les films et séries : BnF, puis Discogs, MusicBrainz ;
    - version 1.16.0 ; `tests/s31.test.mjs` ; 155 tests.
  - Vérifié dans le navigateur (appels réels à la BnF ; store simulé) : lecture des trois échantillons et d'une notice de livre (inchangée) ; code 3475001013668 → « Kaamelott — Livre V », Série — DVD, Alexandre Astier, ajouté avec l'EAN ; recherche « intouchables » → DVD et Blu-ray parmi les livres, choix du DVD → fiche « Film — DVD ».
  - **Non vérifié** : un film absent du dépôt légal (import, film étranger) : aucune source, saisie à la main ; documentaires et spectacles : rangés en « Film » (la BnF n'a pas été étudiée pour les distinguer) ; pas de jaquette (la BnF n'en fournit pas : photo ou adresse, comme pour les livres).

- [x] **S33 — Retours de la revue UX n° 2.** Choisi par l'utilisateur le 2026-12-20 (`docs/revue-ux-2.md` : R1, R3, R4, R5, R6, R10, R11, R12, R14 ; correctif du Bilan livré avec la revue, 1.16.1).
  - Fait le 2026-12-20 :
    - R1 : Collection par défaut sur « Chez moi » (possédés et emprunts pas encore rendus, en pointillés) ; raccourci « Médiathèque » (tous les emprunts, rendus et lus sur place compris) à la place de « Empruntés » ; « Pile à lire » compte les emprunts chez soi ; Bilan : « médiathèque » après la date dans la liste des titres terminés ;
    - R3 : Scanner « ISBN ou code-barres (disque, film) » en Ajouter et en Rafale, « ISBN, code-barres ou titre » en Vérifier ;
    - R4 : clés RPGGeek et Comic Vine retirées des Réglages (aucune source ne les utilisait) ;
    - R5 : identifiant du compte replié (« Identifiant technique ») ; rubrique « Ancien emplacement » affichée seulement si la migration a laissé une ancienne copie (`hasLegacyCopy`, d'après `settings/migration`) ;
    - R6 : disques sur l'étagère — plaque au nom de l'artiste pour ses disques à la suite (même seul dans le groupe), titre seul sur leurs dos ; un disque isolé porte « Artiste — Titre », artiste en plus petit ; nom accessible « Titre, de Artiste » ;
    - R10 : « Prêtés » caché à zéro ; bord droit des raccourcis estompé sur téléphone ;
    - R11 : invite de recherche « Titre, auteur… » (tient dans les 141 px du champ sur téléphone) ;
    - R12 : surtitre de rayon sur toutes les tablettes (« FILMS › Films ») ;
    - R14 : pas de « Prêter » pour un volume seulement en PDF ou numérique ;
    - pointillé des emprunts affiné (1 px) : le titre d'un dos fin reste lisible ;
    - version 1.17.0 ; `tests/s33.test.mjs` ; 161 tests.
  - Vérifié dans le navigateur (application entière sur un store simulé, jeu fictif ; ordinateur et 375 px) : emprunt chez soi sur l'étagère des BD, raccourcis (Médiathèque (2), Prêtés caché), plaque « Artiste fictif » et titres des albums, en-tête Films, fiche d'un PDF sans « Prêter », Réglages (deux clés, identifiant replié, pas d'ancien emplacement), libellés du Scanner, invite et estompé sur téléphone.
  - **Non vérifié** : un compte réel avec ancienne copie (rubrique affichée) ; titre des livres empruntés dans la liste du Bilan avec de vraies lectures (le store simulé ne fournit pas la fiche résumée de la lecture).
  - Reste de la revue n° 2 : R7 (dos de 24 px au doigt), R8 (tablettes continues), R9 (Entretien replié), R13 (dos gardé en vue), R15, R16.

- [x] **S34 — Mémoire des lectures, pages produit complètes, fin de la revue UX n° 2.** Demandé par l'utilisateur le 2026-12-20 (« un livre lu de la médiathèque doit être gardé en mémoire pour éviter que je l'achète » ; « une fiche Philibert ou GRoG doit remplir tout ce qu'elle peut » ; R7, R8, R9, R13, R15, R16).
  - Fait le 2026-12-20 :
    - mémoire des lectures : un emprunt rendu reste une fiche (déjà le cas depuis S29) ; il est désormais reconnu **dans une autre édition** — même titre (sans sous-titre ni ponctuation), même tome, un nom d'auteur commun, même rayon (`sameWork`, `js/verify.js`) :
      - Vérifier par code : un code absent est cherché auprès des sources (BnF, Open Library…) pour connaître son titre ; « Cette édition est absente » + « Déjà lu : emprunté à « … », terminé le … » ;
      - Ajouter : la proposition porte la même alerte avant tout enregistrement ;
      - recherche par titre : repère « déjà lu (Médiathèque) », « déjà possédé », « en wishlist » sur chaque résultat ;
      - Modifier un emprunt rendu : une note conseille de garder la fiche plutôt que la supprimer ;
    - pages produit : Philibert lit sa « Fiche technique » (Création → auteurs, Editeur, Langue(s), ISBN), la gamme et la catégorie Jeu de rôle d'après le fil d'Ariane (« Gamme - Titre » → gamme, titre, sous-titre) ; échantillon réel `docs/samples/page-philibert-jdr.html` (extrait) ; dans « Modifier », « Remplir depuis une page » remplit les champs vides, liste les valeurs qui diffèrent (catégorie comprise) avec « Reprendre les valeurs de la page », et la provenance attribue ces champs au site (`withPageProvenance`) avec l'adresse de la page ;
    - JdR depuis le GRoG et Philibert (demandé par l'utilisateur) : lignes régulières relevées sur cinq pages JdR de Philibert (Création, Illustrations, Editeur, Genre, Langue(s), Nombre de pages, Système de Jeu, Couverture, ISBN, EAN) et sur les fiches du GRoG (Type d'ouvrage, Date de publication, Matériel, Description…) :
      - nouveaux champs `meta.systeme` (système de jeu) et `meta.typeOuvrage` (Livre de base, Supplément de contexte…), affichés dans la fiche et dans « Modifier » (montrés pour un JdR ou s'ils sont remplis) ;
      - Philibert : genre, système, pages, prix du jour (`prixInitial`, source « philibert » ; pour un livre neuf, le prix public, loi du 10 août 1981), description longue en note ; gamme reconnue malgré l'article (« L'Appel de Cthulhu » sous « Appel de Cthulhu ») ;
      - GRoG : type d'ouvrage ; description et matériel en note (année et pages : déjà lues) ;
      - Scanner : la description devient la note de la nouvelle fiche (provenance « notes ») ; Modifier : la description s'ajoute après une note existante, jamais à sa place ; une note de plus de 400 caractères se replie dans la fiche (« Lire la suite ») ;
      - échantillons : `page-philibert-jdr.html` refait avec la description, `page-philibert-jdr-systeme.html` (Malleus Monstrorum, avec Système de Jeu) ;
    - R7 : dos d'au moins 24 px sur écran tactile (`pointer: coarse`) ;
    - R8 : réglage « Tablettes : Séparées / Continues » (étagère) — les groupes se suivent sur une seule étagère, chacun ouvert par une plaque « Rayon › Catégorie » ; 2 431 px → 1 158 px de défilement sur téléphone avec le jeu fictif ;
    - R9 : Entretien — une rubrique sans travail tient en une ligne, son explication sous « Comment ? » (645 caractères au lieu d'environ 1 800) ;
    - R13 : sur grand écran, le dos touché est ramené en vue à l'ouverture de la fiche ;
    - R15 : « Rendu » accentué seulement une fois le livre lu (ou pour un disque) ou à trois jours du retour ;
    - R16 : Vérifier propose « Je l'emprunte… » pour un titre absent (formulaire d'emprunt ouvert d'emblée) et « Je l'emprunte de nouveau » pour un livre déjà lu et rendu (même fiche) ;
    - version 1.18.0 ; `tests/s34.test.mjs` ; 167 tests.
  - Vérifié dans le navigateur (application entière sur un store simulé) : Vérifier sur 9782253033134 (BnF et Open Library réels) avec « Le Nom de la rose » lu dans une autre édition → alerte, en Vérifier et en Ajouter ; repère « déjà lu » dans la recherche par titre ; « Je l'emprunte de nouveau » (nouvelle date de retour) ; « Je l'emprunte… » ouvre le formulaire ; lecture de la page Philibert dans « Modifier » par un relais simulé qui renvoie l'échantillon (champs remplis, titre et catégorie proposés, provenance « philibert ») ; tablettes continues sur ordinateur et à 375 px ; dos de 24 px au toucher ; Entretien ; dos gardé en vue (chemin sans animation : le défilement doux ne s'anime pas dans le panneau de test).
  - **Non vérifié** : lecture par le vrai relais (Worker) de la page Philibert ; pages GRoG dans « Modifier » (même code, échantillons testés en S17) ; **description du GRoG** : le texte est retiré des échantillons enregistrés par l'utilisateur et le `robots.txt` du GRoG interdit les agents d'IA (Claude-User compris), donc aucune page complète n'a été lue pendant la session — balisage vu (`<h3>Description</h3>` puis un `div`), contenu jamais testé ; défilement doux du dos touché dans un vrai navigateur.
  - Limites signalées : un code qu'aucune source ne connaît (ex. 9782490703227, inconnu de la BnF et d'Open Library le 2026-12-20) ne donne pas de titre, donc pas d'alerte « autre édition » ; une adaptation qui garde titre et auteur (« Le Nom de la rose » en BD, Manara et Eco) peut être marquée « déjà lu ». Philibert ne donne aucune date de sortie (pas d'année) ; le système de jeu n'est pas sur les fiches d'ouvrage du GRoG (seulement sur la page de la gamme, non lue).

- [x] **S35 — Jeux de société sans BoardGameGeek** (2026-12-21, version 1.19.0). Choisie par l'utilisateur en attendant le jeton BGG (S32).
  - Fait :
    - modèle : `meta.joueursMin/joueursMax`, `dureeMin/dureeMax` (minutes), `ageMin`, `mecanismes` ; `ids.wikidata`, `ids.bggId` ; module `js/games.js` (lecture de « 2 à 4 », « 2-5 », « 1h à 2h », « moins de 30mn », « dès 10 » ; écriture « 2 à 5 joueurs », « 30 min à 1 h 30 », « dès 8 ans ») ;
    - fiche : lignes Joueurs, Durée, Âge, Mécanismes ; lien « Voir sur BoardGameGeek » (format d'adresse lu sur Wikidata, P1630 de P2339) ; « Modifier » : champs Joueurs, Durée, Âge minimum, Mécanismes (montrés pour un jeu ou s'ils sont remplis) ;
    - page Philibert d'un jeu (fil d'Ariane « Jeux de société ») : catégorie Jeu de société, joueurs, durée, âge (bandeau `product-top-features`), thème (dans Genre), mécanismes, auteurs, éditeur, EAN, prix, description ; au Scanner et dans « Modifier → Remplir depuis une page » ; échantillon `page-philibert-jeu.html` (Château Combo – Sacrés Bestiaux !) ;
    - Wikidata (`js/sources/wikidatagames.js`) : recherche par titre et par code-barres, trois appels au plus ; priorité pour un jeu : Philibert, page, Wikidata ; échantillons `wikidata-jeux-recherche.json`, `-entites.json`, `-libelles.json` ;
    - Scanner : joueurs, durée et âge dans les résultats et la proposition ;
    - fiche : la suite d'une note repliée reprend où le début s'arrête (le début était répété) ;
    - `tests/s35.test.mjs` ; 171 tests.
  - Vérifié dans le navigateur (store simulé, Wikidata réel) : « Les Aventuriers du Rail » par titre (19 résultats, jeux avec auteur, joueurs, durée, âge) ; ajout → fiche Jeu de société, boîte, provenance « wikidata » ; code 0688623905027 → « Les Colons de Catane », catégorie Jeu de société proposée ; code 0824968717813 → reconnu comme déjà possédé ; page Philibert d'un jeu par un relais simulé dans « Modifier » (champs remplis, enregistrés avec la provenance « philibert ») ; fiche affichée.
  - **Non vérifié** : lecture par le vrai relais d'une page Philibert de jeu ; recherche réelle sur téléphone.
  - Limites signalées : Wikidata connaît 4 554 jeux de société, dont 494 avec un code-barres (Château Combo : aucun), 1 744 avec un nombre de joueurs, 701 avec une durée (relevé du 2026-12-20) ; un jeu récent passe donc par la page Philibert. Philibert donne des tranches de durée (« moins de 30mn ») et aucune année. Wikidata limite le débit (HTTP 429 vu après une dizaine d'appels rapprochés depuis Node) : message « quota de requêtes dépassé » affiché. Pas de couverture par Wikidata. Jeux vidéo : rien encore (champs joueurs/durée visibles pour la catégorie, sans source).

- [ ] **S32 — Jeux de société par BoardGameGeek.** Choisi par l'utilisateur le 2026-12-20 (dépendance acceptée).
  - Constats du 2026-12-20 : l'API XML2 répond 401 « Unauthorized » sans jeton (appel réel) ; la documentation officielle (« Using the XML API », version du 2025-07-02, et « BGG XML API2 ») impose une application enregistrée sur `boardgamegeek.com/applications` (licence non commerciale gratuite, réponse « une semaine ou plus »), puis un jeton envoyé en `Authorization: Bearer …` ; appels depuis le navigateur admis mais déconseillés (requêtes à réduire au minimum, environ 5 s entre deux) ; logo « Powered by BGG » exigé pour une application publique ; recherche par nom seulement (`search?query=…&type=boardgame`, `thing?id=…`) : aucune recherche par code-barres décrite, le Scanner ne reconnaîtra donc pas une boîte à son code ; la documentation ne montre pas le format des réponses.
  - Préalable utilisateur : demander l'application (non commerciale, usage personnel), puis créer un jeton et le saisir dans Réglages → Avancé (`localStorage`, jamais dans Firestore ni le dépôt).
  - Ensuite : un appel réel avec ce jeton, consigné dans `docs/samples/bgg-*.xml` avant l'adaptateur ; recherche par titre pour les jeux (Scanner, Modifier → couverture) ; mention « Powered by BGG ».

## Sources JdR françaises (décidée le 2026-12-20)

Constats du 2026-12-20 (appels réels, origine `tbzt.github.io`) :
- BnF : environ 25 notices « jeux de rôle » par an (17 en 2025) ; 21 des 25 notices JdR de 2024 sont des « [Recueil. …] », dont 1 seule avec ISBN (coffret Emysfer), écartée par `js/sources/bnf.js` (chiffre de 7 avancé d'abord : erreur de comptage, corrigée en S17). Un ISBN Black Book récent (9782386781421) est absent de la BnF, du Sudoc et d'Open Library.
- Sans CORS ni API : GRoG, Black Book Éditions, Philibert (recherche interdite par `robots.txt`, fiches produit admises), leslibraires.fr, Place des libraires, Decitre, Bédéthèque. Le `robots.txt` du GRoG et de Black Book exclut les robots d'IA mais admet les autres (`User-agent: *`).
- CORS ouvert, sans clé : Wikidata (identifiants GRoG P14656 sur 1 513 jeux, BD Gest' série P8619, RPGGeek P7226 ; quasiment pas d'ISBN de JdR), Sudoc (`isbn2ppn` en JSON, notice en MARCXML ; apport faible, notices reprises de la BnF).
- Écartés : relais publics (confidentialité, fiabilité), extension Chrome (absente de Chrome Android), robot planifié (file d'attente, compte robot, dépôt privé : trop lourd).

- [ ] **S17 — Sources JdR françaises.**
  - Préalables utilisateur : compte Cloudflare gratuit ; lecture des conditions d'utilisation du GRoG et essai d'une recherche par ISBN (Claude ne consulte pas le GRoG, qui exclut les assistants d'IA).
  - Exception à consigner dans `CLAUDE.md` au début de la session : un relais Cloudflare Worker en lecture seule, limité à une liste fixe de sites (`legrog.org`, `shop.black-book-editions.fr`, `philibertnet.com`) et à l'origine `tbzt.github.io`, cache, une requête par recherche, agent identifiable, aucune clé transmise.
  - BnF : garder les notices « [Recueil. …] » qui portent l'ISBN demandé (titre nettoyé, volumes du coffret d'après 464).
  - Wikidata : à partir de la gamme, lien direct vers la page du jeu sur le GRoG (au lieu de la recherche), univers proposé (`deduit: true`), identifiants BD Gest' et RPGGeek.
  - Adaptateurs `grog.js` et `blackbook.js` via le relais, interface commune (BRIEF.md § 4), échantillons réels dans `docs/samples/` avant l'écriture ; analyse des pages dans le navigateur.
  - Éditeur déduit du préfixe ISBN d'après la collection (`deduit: true`) quand aucune source ne répond, avec lien vers la boutique de l'éditeur.
  - Fait en partie le 2026-12-20 :
    - exception consignée dans `CLAUDE.md` ; relais `worker/relay.js` (GET, origine, liste de sites, pages produit seulement, cache d'un jour) et mode d'emploi `worker/README.md` ; adresse du relais dans les Réglages ;
    - BnF : recueils avec ISBN gardés (titre et gamme, mention d'édition, auteurs en 702) ;
    - Wikidata : liens directs GRoG, RPGGeek, Bédéthèque sur la fiche (JdR, BD, comics), univers proposé en un geste (`deduit: true`, provenance), mention d'édition retirée des noms essayés ;
    - au lieu d'adaptateurs par site : lecteur générique de page produit (données schema.org), adresse collée dans le Scanner — la boutique Black Book n'a pas de recherche lisible côté serveur (API interne non documentée, non utilisée) ; Black Book et Philibert ; vérifié avec le relais exécuté localement sur une vraie page Black Book ;
    - éditeur probable d'après les tranches officielles de l'Agence ISBN (978-2, 979-10) et la collection, signalé comme déduit dans le Scanner et la provenance ; pas de lien boutique (pas de recherche admise chez Black Book ni chez Philibert).
  - Relais déployé par l'utilisateur et vérifié le 2026-12-20 (lectures et refus) ; GRoG admis (conditions lues par l'utilisateur : usage non commercial).
  - GRoG : lecture des fiches d'ouvrage (titre avec article remis en tête, gamme, sous-gamme, éditeur, année, auteurs sans illustrateurs, pages d'un ouvrage unique, ISBN, couverture), d'après trois pages enregistrées par l'utilisateur ; priorité après la BnF pour les JdR.
  - Couvertures (2026-12-20) : dans « Modifier », « Chercher une couverture » relit aussi la page enregistrée de la fiche (`ids.pageUrl`) ; champ « Couverture d'une page » (GRoG, Black Book, Philibert) pour une fiche existante. Le GRoG ne cherche pas par ISBN (constaté par l'utilisateur) : pas de source automatique au scan. Couleur du dos : calculable avec Philibert (CORS ouvert), pas avec Black Book (image sans CORS, 1 Mo) ; GRoG non vérifié.
  - Vérifié par l'utilisateur le 2026-12-20, sur un ISBN inconnu de toutes les sources (Donjons & Chatons, *Le Marais*, Studio Deadcrows, 9782487985179) : fiche GRoG lue par le relais ; page JdR Philibert lue, ISBN compris (meilleur résultat). L'écran « ISBN inconnu » du Scanner propose désormais la recherche web de l'ISBN et la lecture de la page, l'ISBN scanné étant conservé.
  - **Reste** : essai de la fiche connectée (proposition d'univers) ; Scanner à la caméra sur le téléphone, si ce n'est déjà fait.
  - Librairies (demande de l'utilisateur, 2026-12-20) : liens « En librairie : Fnac · Decitre · Cultura » sur l'écran « ISBN inconnu », par recherche web limitée au site. Lecture par le relais écartée : le 2026-12-20, fnac.com (Akamai), decitre.fr et cultura.com (Cloudflare, « Just a moment… ») renvoient une page anti-robots à toute requête automatique, `robots.txt` compris ; le relais ne passerait pas, et contourner ces protections n'est pas envisagé. Format de leurs pages de recherche non vérifiable pour la même raison.
