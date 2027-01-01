# Tlön

Application web personnelle pour gérer une bibliothèque physique et numérique : livres, BD, mangas, comics, jeux de rôle (papier et PDF), CD et vinyles, films, jeux de société. Scan des codes-barres au téléphone, fiches remplies par des sources ouvertes, wishlist, prêts, suivi de lecture, bilan annuel, estimation sourcée, et quatre vues (étagère, mur de couvertures, liste, archipel).

Site : https://tbzt.github.io/xlibris/ — version 1.138.0.

## Fonctions

- **Ajouter** : scan à la caméra, photo d'un code-barres, saisie d'un ISBN ou d'un code de disque (EAN, UPC), recherche par titre, import d'un PDF (lu sur l'appareil, jamais envoyé). Les sources sont interrogées en parallèle et la fiche est proposée avant tout enregistrement ; éditions et pressages au choix ; ISBN inconnu : reprise d'une autre édition, ISBN scanné conservé ; prix imprimé facultatif.
- **File** : tout objet scanné, photographié ou noté y reste jusqu'à son ajout, même sans réseau et sur tous vos appareils ; les sûrs s'ajoutent ensemble, les autres disent ce qu'il reste à trancher ou à identifier.
- **Vérifier** en boutique : « déjà possédé / en wishlist / absent », depuis la copie locale, hors ligne compris.
- **Fiches** : modification (champs corrigés notés « manuel » dans la provenance), couverture (sources, photo, adresse), prêts et historique, univers (suggestions, application à toute une série), lien vers le PDF dans votre cloud.
- **Confiance** : chaque fiche dit ce que plusieurs sources confirment, ce sur quoi elles se contredisent et ce que vous avez corrigé ; un désaccord se tranche champ par champ, chaque valeur avec ses sources ; couverture ou notice changée d'un geste. Ce que l'application déduit est marqué « (déduit) ».
- **Genre, styles, forme** : un seul genre par volume, autant de styles qu'on veut ; pour un livre, la forme (roman, nouvelles, essai…) à part, qui décide de son rayon.
- **Lecture** : statut en un geste (à lire, en cours, lu, abandonné) avec dates, états des JdR, signets sur les dos, raccourcis, écran **Colophon** par année.
- **Valeur** : disques, cote Discogs (prix le plus bas demandé, lien et date ; historique des relevés, évolution, actualisation groupée dans l'Inventaire) ; autres types, annonces relevées à la main (adresse, prix, date) et fourchette. Aucune estimation sans annonce sourcée.
- **Index** : tous les noms de la collection (personnes avec leur rôle, éditeurs, collections d'éditeur, univers), chacun avec sa page : ce qu'il a fait, volume après volume, et avec qui. Depuis la fiche, la recherche ou le menu.
- **Plusieurs appareils** : seuls les champs changés partent ; deux appareils restés séparés ne s'effacent rien, et un même champ modifié des deux côtés se tranche sur la fiche ou à la Collation.
- **Vues** : étagère (dos générés), mur de couvertures (séries empilées), liste triable, **archipel** (une île par genre ou par gamme, reliées par ce que les volumes partagent) ; rangement par type, genre, univers ou teinte.
- **Styles** : Classique, Rayonnage et Cabinet, huit ambiances en tout, claires et sombres ; l'ambiance peut suivre l'appareil.
- **Redécouvrir** : « Et maintenant ? » propose des expéditions tirées de vos fiches ; Dériver passe d'un volume à un autre en disant pourquoi.
- **Séries et gammes** : l'album d'une série montre un emplacement par tome, présent ou manquant ; les listes de gammes de jeu de rôle se comparent à votre collection.
- **Trophées** : des paliers calculés d'après vos fiches, sans score ni date inventée.
- **Menu** (en haut à gauche) : changer de bibliothèque, et tout ce qui n'a pas d'onglet.
- **Collation** (vérifier que chaque fiche est complète), dans le menu ; la Collection y invite quand des réponses sont prêtes : trois piles (à valider, à chercher, à remplir à la main), une carte par volume. Ce qui manque se cherche en fond tant que l'application est ouverte ; rien n'entre dans une fiche sans votre accord, et un refus est retenu. « Tout reprendre » (pile « À chercher ») redemande toute la bibliothèque à ses catalogues, pour y ajouter ce que l'application a appris à lire depuis. « Relire les pages » fait de même pour les pages Philibert et Black Book que vos fiches gardent ; pour le GRoG, un clic sur le favori par page.
- **Où j'en suis** : page ou pourcentage d'un livre en cours, passages notés ; facultatif, sans rappel.
- **Bibliothèques** : plusieurs par compte (par exemple celle d'un enfant), choisies dans le menu ; statuts de lecture et états JdR personnels ; Colophon sur toutes les bibliothèques.
- **Partage** : invitation par courriel Google, comme lecteur (consultation, statuts de lecture personnels) ou éditeur ; en boutique, Vérifier consulte toutes les bibliothèques accessibles.
- **Rangement et avis** : emplacement, étiquettes, note (étoiles) et avis personnels, filtres correspondants.
- **Inventaire** : liste imprimable (ou PDF) des volumes possédés avec prix payés et estimations ; volumes à estimer et cotes des disques.
- **En poche** : « Partager » une page ou un titre vers l'application (Android, application installée) ; couvertures déjà vues gardées pour le mode avion ; rappel de sauvegarde mensuel.
- **Colophon, le Récit** : la vie de la bibliothèque en un arbre, d'aujourd'hui aux débuts : volumes par salle, lectures, prêts, campagnes, arrivées et départs, déduits des dates des fiches ; une phrase à vous sur n'importe quel fait.
- **Colophon, les Chiffres** : l'année en phrases et en étagère (un mois par étiquette), achats, auteurs, univers et éditeurs les plus lus, dépenses par mois, collection d'année en année ; **récit de l'année**, mois par mois (lectures, avis, parties de jeu de rôle, écoutes, achats), à imprimer ou à garder en PDF.
- **Import d'un tableur** : CSV (tableur, Goodreads, Babelio), colonnes associées, aperçu avant ajout, depuis les Réglages.
- **Emprunts entre membres** : demander un volume dans la bibliothèque d'un autre, accepter, remettre à plus tard ou refuser, confirmer le retour ; un ex-libris pour chacun.
- **Cercle d'amis** : montrer à des amis invités les rayons de son choix (copie limitée, sans prix ni notes), voir les leurs, demander un emprunt, savoir en boutique qui a déjà un livre.
- **Ex-libris** : page de garde de chaque bibliothèque ; motif, cadre, ornement, lettrage, papier et devise, ou proposés d'après ses thèmes et ses couvertures ; étiquettes A4 à imprimer et à coller dans ses livres ; il signe les florilèges, le récit de l'année, l'inventaire imprimé et, sur accord, les vitrines.
- **Famille** : wishlist cadeaux (« Je l'offre » : réservation vue des autres membres, jamais du destinataire), prêt relié au compte d'un membre, rappel des prêts de plus de trois mois, bilan familial pour les membres qui partagent leurs lectures (Réglages → Famille).
- **Installable** : « Installer l'application » dans Chrome (bureau et Android) ; démarrage hors ligne grâce au service worker `sw.js`.
- **Comptes autorisés** : seuls l'administrateur et les comptes Google qu'il accepte ont une bibliothèque. Un proche se connecte, demande l'accès, et l'administrateur répond (menu → Accès).
- **Sauvegarde** : export et import JSON de la bibliothèque affichée (photos, listes de gammes et départs, phrases et file d'attente comprises), avec aperçu et retour en arrière, depuis les Réglages.

## Sources de données

| Source | Pour | Clé |
| --- | --- | --- |
| BnF (SRU, service Couvertures) | livres, BD, JdR français, couvertures | aucune |
| Sudoc | livres, en relais de la BnF | aucune |
| Inventaire | livres, JdR récents, couvertures | aucune |
| Open Library | livres, couvertures | aucune |
| Google Books | livres, couvertures | clé de l'utilisateur |
| MusicBrainz, Cover Art Archive | CD, vinyles, pochettes | aucune |
| Discogs | CD, vinyles, cote | jeton personnel de l'utilisateur |
| Wikidata | jeux de société, univers, liens (GRoG, Bédéthèque), faits sur une personne, un univers, une gamme ou une série | aucune |
| Philibert, Black Book, GRoG, Ulule, Game On Tabletop, Bédéthèque, SensCritique, Letterboxd | page dont vous collez l'adresse, ou fiche copiée par un favori | relais de lecture facultatif (`worker/`), à déployer soi-même |

Les clés se saisissent dans **Réglages** et restent dans le `localStorage` de l'appareil : jamais dans Firestore, le dépôt ou les journaux. À saisir sur chaque appareil. Aucun service payant n'est utilisé (décision du 2026-12-19 : pas d'API Claude).

## Installer sa propre copie

1. Forker le dépôt et activer GitHub Pages (branche `main`, racine).
2. Créer un projet Firebase : Authentication (fournisseur Google, domaine `<compte>.github.io` autorisé) et Cloud Firestore.
3. Remplacer la configuration web dans `js/firebase-config.js` (elle identifie le projet ; ce sont les règles qui protègent les données), et y mettre votre identifiant de compte Firebase dans `ADMIN_UID` (visible dans Réglages après une première connexion).
4. Reporter ce même identifiant dans `firestore.rules` (fonction `isAdmin`), puis publier ces règles dans la console Firebase. Les autres comptes demandent l'accès en se connectant, ou s'ajoutent depuis le menu → Accès (liste stockée dans `config/acces`, jamais dans le dépôt).
5. Facultatif : clé Google Books (API Books activée dans le projet Google Cloud) et jeton personnel Discogs, saisis dans les Réglages.

## Développer

Vanilla JS, modules ES natifs : ni framework, ni bundler, ni étape de build. Dépendances chargées par CDN, version épinglée : SDK Firebase 13.5.1, pdf.js 6.5.438 (au premier PDF), polyfill `barcode-detector` 3.2.6 (seulement sans `BarcodeDetector` natif).

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

```bash
node --test tests/*.test.mjs
```

Les parcours dans un vrai navigateur, Firebase remplacé par un double (`tests/outils/firebase-double.mjs`), demandent Playwright, qui n'est pas une dépendance du dépôt :

```bash
PLAYWRIGHT=/chemin/vers/playwright/index.mjs CHROME=/usr/bin/google-chrome node tests/parcours.mjs
```

`tests/synchro.test.mjs` fait tourner le vrai `js/store.js` sur deux appareils dont on coupe le réseau. Le double suit la documentation de Firestore, il n'est pas son moteur.

Les tests du navigateur (analyse des notices BnF) s'ouvrent sur `http://127.0.0.1:8000/tests/navigateur.html`.

Le banc d'essai du catalogage (`http://127.0.0.1:8000/tests/banc.html` ; `?jeu=series` pour les séries, tomes et genres) passe des ISBN réels dans les sources : à lancer avant et après tout changement d'adaptateur.

Service worker : tout nouveau fichier de `js/`, `css/` ou `icons/` s'ajoute à `APP_FILES` dans `sw.js` (le test `tests/sw.test.mjs` le signale), et `VERSION` y suit `APP_VERSION` (`js/version.js`).

Arborescence : `js/` (données, fusion, schéma, lecture, estimation…), `js/sources/` (un adaptateur par source, interface commune), `js/ui/` (écrans), `css/` (couleurs uniquement dans `themes.css`), `docs/samples/` (réponses réelles des API), `docs/analyse.md` (constats et décisions de chaque session).

## Compatibilité

Chrome et Chromium (bureau, Ubuntu), Chrome Android. Firefox : tout, le scan passant par le polyfill. pdf.js 6 demande un navigateur récent (Chrome 126 ou plus).

## Documents

- `BRIEF.md` : cahier des charges.
- `ROADMAP.md` : sessions et état d'avancement.
- `CLAUDE.md` : contraintes techniques et garde-fous.
- `docs/reference-1.110.md` : audit, vision, modèle documentaire et feuille de route (2026-12-27).
- `docs/analyse.md` : journal des constats, mesures et décisions.
