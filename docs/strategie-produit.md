# Stratégie produit — 2026-12-22 (audit de la version 1.30.0)

**Le catalogage doit passer avant le design.** Une bonne part de ses défauts ne vient pas d'un manque de sources : l'application reçoit l'information et la perd. Ce chantier passe donc avant S46 « Fondations du design » (décision de l'utilisateur, 2026-12-22 : étapes 0 et 1 lancées en S50).

Écrite d'après la lecture du code, des appels réels aux sources et une étude des produits de référence.

**Repères**
- **[code]** : lu ou exécuté dans le dépôt.
- **[mesuré]** : appel réel d'une source, le 22/12/2026.
- **[doc]** : page officielle ou résultat de recherche.
- **[hyp.]** : hypothèse à vérifier.
- Aucun test utilisateur n'a été fait.

---

## Livrable 1 : audit global

### État réel des fonctions

| État | Fonctions |
|---|---|
| **Opérationnelles, à ne pas refaire** | Vérifier hors ligne, étagère, mur et liste, prêts, emprunts, wishlist, doublons, tomes manquants, actions groupées, annulation, import CSV, sauvegarde JSON, partage familial, cotes Discogs |
| **Partielles** | Provenance, Rafale, JdR, gammes, recherche par titre, historique de lecture, filtres |
| **Expérimentale** | Relais de lecture : il faut le déployer soi-même et coller l'adresse des pages |
| **Prévues** | BoardGameGeek (S32, en attente du jeton), design (S46) |
| **Incohérentes** | Codes EAN hors ISBN ; README resté en « version 1.4.0 » |

### Problèmes, par priorité

| # | Fonctionnement et preuve | Conséquence | Correction | Prio. |
|---|---|---|---|---|
| A1 | `bnf.js` ne lit la série (zone 461) que si elle a un numéro, et ignore le sujet (606). *Tir Tairngire* (Shadowrun, 1996) devient un « livre », collection « Shadowrun. », sans gamme **[mesuré]** | JdR mal typé et sans gamme, alors que la BnF donne l'information | Lire 461, 606 et 454 (la 225 seule n'est presque jamais une gamme : relevé en S50) | **P1** |
| A2 | Tout code non-ISBN est classé `disque` (`burst.js`, `scan.js`). « Jeu de rôle » manque dans les choix, et la lecture d'une page n'est pas proposée **[code]** | Une boîte de JdR ou un magazine (977…) est traité comme un CD | Type neutre « objet », choisi ensuite | **P1** |
| A3 | Rafale : « Saisir » efface le code de la file **avant** la saisie (`burst-panel.js`) **[code]** | Si vous abandonnez, le code est perdu | Ne l'effacer qu'après l'ajout | **P1** |
| A4 | Rafale retient la première notice sans signaler l'ambiguïté, avec un seul type pour tout le lot **[code]** | Mauvaise édition enregistrée sans avertissement | État « à confirmer », type par objet | **P1** |
| A5 | `mergeCandidates` jette la valeur perdante. Test avec 1996 et 2004 : aucune trace du désaccord **[code]** | Conflit invisible | Conserver les désaccords | **P1** |
| A6 | La pertinence BnF ignore la gamme : « shadowrun » note 5 résultats sur 10 à zéro **[mesuré]** | Les suppléments tombent en bas de liste ou en sortent | Compter la gamme et l'éditeur | **P1** |
| A7 | Résultats de recherche sans couverture ni explication **[code]** | On choisit à l'aveugle | Vignette et différences | P2 |
| A8 | Une photo sans code-barres se termine par un message d'erreur **[code]** | Impasse pour l'ancien | Proposer titre, OCR ou file | P2 |
| A9 | La caméra détecte EAN-8 et UPC-E, que `parseCode` refuse **[code]** | « Code non reconnu » sur un code valide | Les accepter ou ne plus les détecter | P3 |
| A10 | Relire un livre remplace les dates ; un disque ne garde que la dernière écoute **[code]** | La mémoire s'efface | Journal d'événements | P2 |
| A11 | Auteur, gamme et éditeur sont du texte non cliquable **[code]** | Pas d'exploration | Les rendre cliquables | P2 |
| A12 | Filtres d'écoute et de JdR mêlés quel que soit le rayon **[code]** | Bruit | Filtres selon le rayon | P2 |

### Les dix tâches

| Tâche | Constat |
|---|---|
| 1. Ajouter un livre | Fluide si l'ISBN est connu |
| 2. Scanner un vinyle | Bon ; pressages parfois indiscernables |
| 3. Supplément ancien de JdR | **Échec partiel** : A1, A2, A8 |
| 4. Retrouver un objet | Bon |
| 5. Tomes manquants | Bon si numérotés ; **impossible pour une gamme de JdR** |
| 6. Comparer deux éditions | Absent |
| 7. Collection thématique | Étiquettes seulement ; pas de recherche enregistrée |
| 8. Retrouver un PDF | Bon |
| 9. Objets d'un univers | Rangement par univers, mais saisie surtout manuelle |
| 10. Historique d'acquisition | Partiel : Bilan annuel et tri par ajout |

---

## Livrable 2 : vision produit

**Positionnement.** « Le catalogue raisonné de ma culture » : je sais ce que j'ai, dans quelle édition, et d'où vient chaque information.

**Utilisateurs.** D'abord le collectionneur de JdR et de BD francophones, puis sa famille. Pas le grand public.

**Principes**
1. Une fiche incertaine le dit.
2. Un objet entre en un geste et se précise plus tard.
3. Chaque média garde sa structure.
4. On consulte plus souvent qu'on n'administre.

**Différenciation.** Les **gammes de JdR francophones**, avec leur provenance. Je n'ai trouvé aucun outil de collection qui le fasse bien, mais ma recherche n'est pas exhaustive.

**Arbitrages (utilisateur, 2026-12-22)**
- **Graphe culturel visuel : retenu**, dans le Bilan plutôt que comme écran de navigation (voir « Carte culturelle » ci-dessous).
- **Pages publiques : retenues**, en commençant par la wishlist (voir « Vitrines publiques » ci-dessous).
- **Champs personnalisés libres : écartés** pour l'instant ; étiquettes et notes couvrent l'essentiel.

### Carte culturelle (Bilan)

- **Contenu** : auteurs, gammes, univers et éditeurs reliés par les volumes de l'année ou de la collection.
- **Préalable** : des liens fiables. Les gammes et les auteurs cliquables viennent d'abord ; sinon la carte montre les trous du catalogue plutôt que la culture de son propriétaire.
- **Technique** : SVG dessiné par l'application, sans dépendance ; un nombre de nœuds plafonné ; une liste équivalente pour le clavier et les lecteurs d'écran.

### Vitrines publiques : comment, sans serveur

L'application n'est pas purement locale : ses données sont dans Firestore, et le site est statique. Cela suffit.

1. **Une copie, jamais la bibliothèque.** « Publier ma wishlist » écrit un document à part, `vitrines/{identifiant}`, avec les seuls champs admis : titre, auteur, éditeur, tome, couverture (adresse), envie. Les volumes d'origine restent illisibles de l'extérieur.
2. **Une adresse à partager.** `https://tbzt.github.io/xlibris/#/vitrine/{identifiant}`, lisible sans compte. L'identifiant est long et aléatoire.
3. **Une règle Firestore de plus** : lecture d'un document dont on connaît l'identifiant, aucune liste possible, écriture par le seul propriétaire.
4. **Liste blanche de champs**, contrôlée par un test : ni prix payé, ni prêt, ni emplacement, ni note, ni courriel. Le prix visé et le lien « vu chez » sont proposés à part, décochés.
5. **Révocation** : supprimer le document ferme l'adresse aussitôt. Une copie déjà enregistrée par un visiteur ne peut pas être reprise ; l'écran de publication le dit.
6. **Mise à jour** : la vitrine est republiée à la demande au début, avec sa date affichée.

Limites à trancher le moment venu :
- « Je l'offre » par un visiteur sans compte demanderait une écriture publique, donc un risque d'abus. À garder pour les membres de la famille, comme aujourd'hui.
- Les lectures d'inconnus comptent dans le quota gratuit de Firebase : **à mesurer** ; un seul document par vitrine limite la dépense.
- Un document Firestore est limité à 1 Mio : large pour une wishlist, à découper pour une collection entière.
- Les photos personnelles de couverture ne sont pas publiées.

---

## Livrable 3 : étude comparative

Plusieurs sites refusent la lecture automatique. Les lignes **[général]** reposent sur mes connaissances, non revérifiées aujourd'hui.

| Produit | Ce qui fonctionne | Pour Xlibris | À ne pas reproduire, ou différence |
|---|---|---|---|
| **CLZ** (Books, Music, Movies, Comics) | Scan de l'ISBN par code **ou par OCR du numéro**, lots hors ligne envoyés en file **[doc]** | OCR de l'ISBN, file unique | Base centrale propriétaire ; vous dépendez de sources ouvertes |
| **Discogs** | Œuvre (*master*) distincte du pressage (*release*) **[général]** | Comparer les pressages | Densité de tableau |
| **LibraryThing** | Œuvres regroupant des éditions ; séries traitées comme de vraies entités depuis 2020 **[doc]** | La gamme comme entité | Regroupement par la communauté |
| **Plex** | Corriger une correspondance, verrouiller un champ **[doc]** | « Mauvaise correspondance » | Des utilisateurs signalent des verrous écrasés |
| **Letterboxd, StoryGraph** | Journal daté, revisionnages, graphiques de lecture **[doc]** | Journal d'événements | Dimension sociale |
| **Apple Books** | La couverture d'abord **[général]** | Fiche éditoriale | C'est aussi une boutique |
| **Are.na** | Un bloc réutilisé dans plusieurs collections **[doc]** | Sélections multi-médias | Froideur visuelle |
| **Raindrop, Notion** | Filtres combinés et exclusions **[doc]** ; vues multiples **[général]** | Recherches enregistrées | Tout transformer en base de données |
| **MusicBrainz** | *Release* et *release group* : une parution appartient à un seul groupe **[doc]** | Modèle pour les éditions | Vocabulaire d'expert |
| **Koha** | Règles protégeant des champs selon la source **[doc]** | Règle de fusion explicite | Complexité MARC |
| **Open Library, WorldCat** | Œuvre et éditions ; catalogue collectif **[général]** | Rapprocher les éditions | WorldCat est réservé aux bibliothèques abonnées |
| **Linear** | Boîte de tri : accepter, refuser, doublon, plus tard **[doc]** | **Modèle direct de la file** | Outil d'équipe |
| **Raycast, Things** | Commandes au clavier, saisie rapide **[général]** | Palette sur ordinateur, plus tard | Usage expert |

RPGGeek et le GRoG sont traités ci-dessous.

---

## Livrable 4 : le catalogage

### 4.1 Ce que j'ai mesuré

**15 ISBN déjà présents dans vos documents et échantillons**

| BnF | Open Library | Sudoc | Inventaire.io |
|---|---|---|---|
| 4 | 5 | 6 | **9** |

- Cinq ISBN restent inconnus des quatre sources.
- Les notices de JdR d'Inventaire sont maigres : souvent un titre et une image, sans date.
- Google Books n'a pas été testé, faute de clé.

**200 notices imprimées de JdR à la BnF**
- 68 % nomment un ensemble parent en zone 461, souvent la gamme. **54 % sont perdues** parce qu'elles n'ont pas de numéro.
- 65 % sont des traductions et 40 % donnent le titre original. Rien de cela n'est lu.
- 90 % ont un ISBN.

**40 de ces ISBN, cherchés ailleurs**

| Source | Notice | Couverture |
|---|---|---|
| Open Library | 5 | 3 |
| Sudoc | 22 | non |
| Inventaire.io | 21 | **15** |

L'échantillon vient de la BnF et penche vers les années 1990 : il ne dit rien des livres sans notice BnF.

### 4.2 Sources existantes

| Source | Force | Limite |
|---|---|---|
| **BnF** | Meilleure notice française, Licence Ouverte | Couvertures non exploitées ; format modifié depuis juin 2026 (projet Noemi) |
| **Open Library** | Couvertures, lecture directe | Faible en JdR français ; une requête par seconde |
| **Google Books** | Livres récents | Clé requise ; erreurs d'attribution déjà constatées |
| **MusicBrainz, Cover Art Archive** | Données principales libres (CC0) | Une requête par seconde |
| **Discogs** | Précision des pressages | Jeton ; données en partie restreintes |
| **Wikidata** | Relie GRoG et RPGGeek ; 678 jeux y ont un identifiant GRoG **[mesuré]** | Décrit les jeux, pas les ouvrages |
| **GRoG, Philibert, Black Book** | Fiches JdR les plus riches | Une page à la fois, adresse à coller |

### 4.3 Nouvelles sources

| Source | Accès vérifié | Avis |
|---|---|---|
| **Sudoc** | Sans clé, lecture directe, Licence Ouverte | **Intégrer** |
| **Inventaire.io** | Sans clé, images lisibles ; vise le CC0 | **Intégrer**, en source secondaire |
| **Couvertures BnF** | API annoncée comme réutilisable ; page de conditions illisible aujourd'hui | **Vérifier, puis intégrer** |
| **RPGGeek** | Refus sans jeton ; usage non commercial | **Intégrer si le jeton de S32 arrive** ; couverture française inconnue |
| **TMDB** | Clé gratuite, lecture directe, mention obligatoire | Plus tard : décrit le film, pas le DVD |
| **Comic Vine** | Clé, 200 requêtes par heure, non commercial | Différer : le relais verrait la clé |
| **Grand Comics Database** | Répond en 10 s, sans autorisation navigateur | Différer |
| **AniList, Kitsu** | Lecture directe possible | Différer : à évaluer pour vos mangas |
| **WorldCat** | Réservé aux bibliothèques abonnées | **Écarter** |
| **ISBNdb** | Payant, dès 14,99 $ par mois | **Écarter** : vous refusez les services payants |
| **DriveThruRPG** | Aucune API publique confirmée | Garder l'import PDF |
| **Scénariothèque, Systèmes JDR** | Aucune API trouvée | Liens seulement |

**Pièges du Sudoc.** Son catalogue rattache la réédition 2011 de *Pyramides* à la notice de 2000 : on ne doit pas en reprendre l'année sans contrôle.

### 4.4 Stratégie par média

| Média | Principale | Secondaires | Repli |
|---|---|---|---|
| Livre, BD, manga | BnF | Sudoc, Open Library, Google Books, Inventaire | Titre, puis création guidée |
| Comics | Open Library, BnF | Google Books | Fiche copiée |
| **JdR** | **BnF relue** pour l'ancien, page GRoG pour la gamme | Sudoc, Inventaire (image), RPGGeek | Éditeur ou boutique, puis OCR |
| Musique | Discogs | MusicBrainz | Référence catalogue |
| Film | BnF (support physique) | Wikidata, TMDB (œuvre) | Titre |
| Jeu | Wikidata, Philibert | BoardGameGeek | Titre |

**Règles de rapprochement**
- Code identique et titre compatible : même édition.
- Titre et auteur identiques, code différent : **même œuvre, autre édition**.
- Le contrôle actuel accepte deux titres dès qu'ils partagent un seul mot. Il faut y ajouter l'auteur ou l'éditeur.

### 4.5 Identification

Par ordre d'effort croissant :
1. **Code-barres** avec type neutre.
2. **ISBN imprimé lu par OCR** : sa clé de contrôle permet d'écarter presque toutes les erreurs.
3. **Page de titre et page de copyright** par OCR.
4. **Couverture** : en dernier, à cause des lettrages stylisés **[hyp.]**.

`tesseract.js` 7.0.0 est sous licence Apache 2.0, fonctionne sur l'appareil, et son modèle français compressé pèse 0,7 Mo **[mesuré]**, hors moteur. C'est une dépendance nouvelle : je propose un **essai sur 30 ouvrages réels avant toute décision**.

J'écarte la reconnaissance d'images et de logos : je n'ai pas trouvé de service ouvert fiable. L'IA générative reste inutile ici, et votre décision de vous en passer tient.

### 4.6 Jeux de rôle

Une seule entité nouvelle est nécessaire : **la gamme**.

```
Univers › Jeu › Gamme (édition, langue) › Ouvrage › Exemplaire
```

- **Type d'ouvrage** : liste fermée (livre de base, supplément, scénario, écran, boîte, accessoire, magazine, fanzine, aide de jeu). Le champ existe déjà en texte libre.
- **Traduction** : lien vers le titre original, fourni par la BnF.
- **Compatibilité** : seulement si une source la documente.
- **Manquants** : une gamme n'est pas une suite numérotée. Il faut une liste de référence sourcée ; sans elle, afficher « 7 possédés, étendue inconnue », jamais un faux manque.

**Le GRoG est écarté** (décision de l'utilisateur, 2026-12-22). Son robots.txt exclut les agents d'IA ; aucune liste n'y sera lue. Les listes de gammes viennent d'ailleurs :

| Source | Ce qu'elle donne **[mesuré le 2026-12-22]** | Limite | Rôle |
|---|---|---|---|
| **Page de gamme Philibert** | Une seule page pour *L'Appel de Cthulhu* : 29 articles (26 ouvrages et 3 jeux de dés), avec titre, code-barres, éditeur et prix. L'adresse de la gamme est dans le fil d'Ariane d'une page produit déjà lue. Le robots.txt n'interdit que les recherches, les tris et les filtres | Seulement ce qui est encore vendu ; accessoires à écarter ; 48 articles par page, suite en `?p=2`. Conditions lues le 2026-12-22 : rien sur la lecture automatisée, mais textes et images réservés : seuls les faits sont lus (titre, code, éditeur, prix, lien) | Ce qui est **en vente** |
| **BnF**, titre de la gamme puis ensemble parent (zone 461) | Bon sur l'ancien : *L'Appel de Cthulhu* 25, *Vampire* 27, *L'Œil noir* 20, *Shadowrun* 19, *Earthdawn* 8, *Ars Magica* 8 | Presque rien sur les gammes récentes (*Chroniques oubliées*, *Cthulhu Hack*, *Knight*) | Ce qui est **épuisé** |
| **Wikipédia** (interface publique, CC BY-SA) | Listes numérotées et datées pour certaines gammes (*Nephilim*) | Inégal, sans ISBN ; celle de *Chroniques oubliées* cite le GRoG comme source, donc à laisser de côté | Complément, avec attribution |
| **RPGGeek** | Listes complètes, surtout en version originale | Jeton à obtenir (S32) | Plus tard |
| **Black Book Éditions** | Non lu : le robots.txt refuse désormais les agents d'IA (`ClaudeBot`, `GPTBot`) | Le relais de l'utilisateur, lui, n'est pas un agent d'IA : une page produit collée reste possible, pas la liste | Écarté pour les listes |

Règles : une page lue par geste de l'utilisateur, jamais de parcours automatique du site ; chaque volume garde sa source et sa date ; la liste s'affiche « lue le…, peut être incomplète » ; ce qui est absent des sources n'est jamais présenté comme inexistant ; une liste relue ne supprime rien.

**Extension du relais à approuver** (`CLAUDE.md` : elle se justifie comme une dépendance) : même site, un seul nouveau chemin, les pages de gamme `/fr/<numéro>-<nom>` et leur suite `?p=<page>`, sans autre paramètre. Écrite en S55. À redéployer par l'utilisateur.

### 4.7 Parcours d'ajout

Aujourd'hui, Ajouter et Rafale sont deux modes séparés. Je les fusionnerais :

1. On scanne, on photographie ou on tape. Chaque objet entre dans une **file unique**.
2. L'application classe les objets :
   - **Sûr** : code confirmé et sources concordantes ; ajout groupé en un geste.
   - **À confirmer** : plusieurs éditions ou désaccord ; vignettes et **seules différences** affichées.
   - **À identifier** : rien trouvé ; élargir, chercher par titre, photographier, créer, ou garder.
3. Chaque proposition dit pourquoi : « même ISBN, confirmé par BnF et Sudoc ».
4. « Ce n'est pas le bon » écarte la notice et poursuit la recherche.

**Doublons.** Trois cas à distinguer dès la file : même édition, même œuvre dans une autre édition, exemplaire supplémentaire voulu.

### 4.8 Provenance et confiance

**L'existant est meilleur que supposé.** `sources[]` indique déjà quels champs viennent de quelle source. La complétion ne remplit que les champs vides, après validation : **aucune synchronisation n'écrase vos corrections aujourd'hui.**

**Il manque** les valeurs concurrentes et l'identifiant de notice par champ. De plus, après une correction, l'ancienne source reste créditée du champ à côté de « manuel ».

**Proposition.** N'enregistrer de détail que là où il y a désaccord :

```js
preuves: { annee: [{ source: 'bnf', valeur: 1996, notice: 'ark:…', date }, { source: 'sudoc', valeur: 1997, … }] }
```

Affichage en mots, jamais en pourcentage : *confirmé*, *une seule source*, *déduit*, *corrigé par vous*, *inconnu*.

---

## Livrable 5 : stratégie UX/UI

La direction « catalogue raisonné » de `docs/revue-design-6.md` reste valable. J'ajoute :

- **Navigation** : « Scanner » devient « Ajouter », avec le nombre d'objets à confirmer. Vérifier reste accessible en un geste.
- **Accueil** : pas de nouvel écran. En tête de Collection, une ligne utile au plus : à confirmer, à rendre, lecture en cours.
- **Collections** : une recherche enregistrée devient une collection dynamique ; une étiquette reste une collection statique.
- **Fiche** : œuvre, édition et exemplaire séparés ; auteur, gamme et éditeur cliquables ; bloc « Gamme » pour le JdR.
- **Recherche** : filtres selon le rayon, résultats regroupés par type.
- **Mobile** : file utilisable à une main, bouton de confirmation en bas.
- **Design system** : inchangé, plus trois composants : comparaison d'éditions, état de confiance, carte de file.
- **Accessibilité** : un état de confiance ne repose jamais sur la seule couleur.

---

## Livrable 6 : roadmap fonctionnelle

| Proposition | Besoin et bénéfice | Réutilise | Complexité | Dépendance ou risque | Prio. |
|---|---|---|---|---|---|
| Lire tout ce que donne la BnF | Gamme et type remplis seuls | `bnf.js` | Faible | Confondre gamme et collection d'éditeur | **1** |
| Type neutre et file sûre | Boîtes, magazines, aucun code perdu | `burst.js` | Faible | Anciennes entrées de file | **1** |
| Classement et vignettes | Choisir juste, plus vite | Recherche actuelle | Faible | — | **1** |
| Sudoc et Inventaire | Plus de notices et d'images | Interface des sources | Moyenne | Notices maigres, éditions mêlées | **2** |
| File unique à confirmer | Cataloguer une pile | Rafale | Moyenne | Refonte du Scanner | **2** |
| Conflits et confiance | Fiches honnêtes | `sources[]` | Moyenne | Migration légère | **2** |
| Gammes de JdR | Fonction distinctive | Séries, Wikidata | Élevée | Liste de référence | **3** |
| OCR | Objets sans code | Photo | Moyenne | Qualité à prouver | **3** |
| Liens et recherches enregistrées | Explorer | Filtres, étiquettes | Faible | — | **3** |
| Journal culturel | Relectures, écoutes | Bilan | Moyenne | Règles de confidentialité | 4 |
| Vitrine publique de la wishlist | Partager ses envies par un lien | Wishlist, Mur | Moyenne | Règle Firestore, liste blanche de champs | 4 |
| Carte culturelle du Bilan | Voir les liens de sa culture | Bilan, univers | Moyenne | Gammes et auteurs reliés d'abord | 4 |
| Vitrine d'une sélection | Montrer une partie de sa collection | Vitrine de la wishlist | Moyenne | Après la première vitrine | 5 |

---

## Livrable 7 : recommandations techniques

**Indispensables**
- Sortir l'identification de `ui/scan.js` (1 007 lignes) vers un module testable, partagé avec la Rafale, qui refait aujourd'hui le même travail.
- Rendre comparables les scores des sources : la BnF plafonne à 0,6 et Open Library à 0,5, donc le tri favorise une source plutôt qu'un bon résultat.
- Créer un **banc d'essai de 100 ISBN réels**, dont 40 JdR, rejoué avant chaque changement.
- Surveiller la BnF, dont les données changent depuis juin 2026.

**Utiles**
- `preuves` dans la fiche, facultatif et compatible avec l'existant.
- Collection `libraries/{id}/gammes`. Elle exige de **publier de nouvelles règles Firestore**, qui n'autorisent pas ce chemin aujourd'hui.
- Clé d'œuvre calculée, pour relier les éditions.
- Cache local des réponses, dans le respect des conditions de chaque source.
- README à jour.

**Facultatives**
- Palette de commandes sur ordinateur.
- Index de recherche, seulement si une grande collection ralentit.

**À éviter**
- Un framework ou un autre backend.
- Trois collections séparées pour œuvre, édition et exemplaire : beaucoup de complexité pour une bibliothèque familiale. Des sections dans la fiche suffisent.
- Élargir le relais à des sites qui refusent les robots.

---

## Livrable 8 : plan de développement

**Priorités d'usage (2026-12-22)** : d'après « Ce que vous saisissez à la main » sur la vraie collection, le manque pèse bien plus que l'erreur. Ce qui se complète : couverture, genre, série, tome, gamme. Ce qui se corrige : titre et couverture ; l'année, jamais. Les fiches mesurées datent d'avant S50 et S51 : à remesurer. Le genre, la série et le tome passent donc avant le design (étape 5).

**Point de départ mesuré (S50, `tests/banc.html`)** : après l'étape 1, 90 ouvrages trouvés sur 100, mais 6 sur 16 parmi ceux du projet ; 30 couvertures sur 90 ; 30 JdR reconnus sur 33 (0 avant) ; 25 gammes justes sur 27 (0 avant).

**Après l'étape 2 (S51)** : 94 ouvrages trouvés sur 100, dont 10 sur 16 parmi ceux du projet ; 66 couvertures sur 94. Le Sudoc, recommandé plus haut, n'apporte aucun ouvrage nouveau sur ce banc : le gain vient d'Inventaire. Les six ouvrages encore introuvables, tous tirés du projet et en grande partie des JdR récents, suggèrent que la suite passe par les pages de gamme, RPGGeek ou l'OCR, pas par un catalogue de plus.

| Étape | Contenu | Critère de réussite |
|---|---|---|
| **0. Mesurer** | Banc d'essai ; champs que vous corrigez le plus, déjà lisibles dans la provenance « manuel » | Une base chiffrée |
| **1. Ne plus perdre** (étapes 0 et 1 : faites en S50, 1.31.0) | A1, A2, A3, A6, A7, A9 | *Tir Tairngire* arrive typé JdR, gamme Shadowrun, sans saisie |
| **2. Mieux couvrir** (faite en S51, 1.32.0) | Sudoc, Inventaire, couvertures BnF | Gain mesuré sur le banc, sans hausse des erreurs |
| **3. File unique** (faite en S52, 1.33.0) | Sûr, à confirmer, à identifier (A4, A8) | 20 objets scannés à la suite, aucun perdu |
| **4. Confiance** (faite en S53, 1.34.0) | Conflits, états, mauvaise correspondance (A5) | Aucun désaccord silencieux |
| **4 bis. Genre, série, tome** (ajoutée d'après l'usage ; faite en S54, 1.35.0) | Genres précis, tomes tirés du titre, déductions, recherche par lots | Moins de saisie à la main, à remesurer |
| **5. Design** | S46 à S49, d'après la maquette du 2026-12-22 (`docs/revue-design-6.md` § 9) | Contrastes et tests |
| **6. Gammes** (S55) | Liste lue chez Philibert (en vente) et à la BnF (épuisé), page de gamme, types d'ouvrage | Une gamme réelle complète et sourcée |
| **7. OCR** | Essai, puis décision | ISBN lu sur au moins 24 des 30 ouvrages |
| **8. Explorer et se souvenir** | Liens, recherches enregistrées, journal (A10 à A12) | Tâches 7, 9 et 10 réussies |
| **9. Partager** | Vitrine publique de la wishlist | Lisible sans compte ; aucun champ hors liste blanche ; fermée d'un geste |
| **10. Carte culturelle** | Graphe des liens dans le Bilan | Utilisable au clavier, lisible à 375 px |

**Une démarche vous revient dès maintenant**, car son délai ne dépend pas du code : relancer la demande de jeton BoardGameGeek, qui servirait aussi à RPGGeek.

**Ce que je n'ai pas pu vérifier**
- Votre collection réelle et la caméra.
- L'OCR sur de vrais ouvrages.
- Les conditions du GRoG et celles des couvertures BnF.
- Les pages officielles de Discogs, Plex, ISBNdb et BoardGameGeek, qui ont refusé la lecture directe.

**Sources**
- Catalogues : [BnF, réutilisation](https://www.bnf.fr/fr/conditions-de-reutilisations-des-donnees-de-la-bnf), [BnF, récupération des données et Noemi](https://www.bnf.fr/fr/centre-d-aide/recuperation-de-donnees), [Abes, données Sudoc](https://abes.fr/reseau-sudoc/reutiliser-les-donnees-sudoc/), [Inventaire](https://data.inventaire.io), [Open Library](https://openlibrary.org/developers/api), [WorldCat](https://www.oclc.org/developer/api/oclc-apis/worldcat-search-api.en.html), [ISBNdb](https://isbndb.com/isbn-database)
- Musique, films, comics : [MusicBrainz, licence](https://musicbrainz.org/doc/About/Data_License), [MusicBrainz, limites](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting), [release group](https://musicbrainz.org/doc/Release_Group), [Discogs](https://support.discogs.com/hc/en-us/articles/360009334593), [TMDB](https://developer.themoviedb.org/docs/faq), [Comic Vine](https://comicvine.gamespot.com/api/)
- JdR : [conditions BoardGameGeek et RPGGeek](https://rpggeek.com/wiki/page/XML_API_Terms_of_Use), [JdR et open data, 2013](https://erdorin.org/jeu-de-role-et-open-data/), [sites de référence FFJDR](https://ffjdr.org/site-roliste-jdr-de-reference/), [Systèmes JDR](https://www.geek-powa.fr/jeu-de-role-sur-table/systemes-jdr-lencyclopedie-francaise-des-systemes-de-jeu-de-role-est-en-ligne/), [identifiant GRoG dans Wikidata](https://www.wikidata.org/wiki/Property:P14656)
- Produits : [CLZ, scan d'ISBN](https://clz.com/books/isbn-scanner), [CLZ Barry](https://apps.apple.com/us/app/clz-barry-barcode-scanner/id452517663?uo=4), [LibraryThing, séries](https://blog.librarything.com/2020/06/series-gets-a-revamp/), [Plex, verrous](https://forums.plex.tv/t/locked-fields-getting-overwritten-bug/444058), [Letterboxd, import](https://letterboxd.com/about/importing-data/), [StoryGraph](https://www.thestorygraph.com/), [Are.na](https://www.are.na/about), [Raindrop](https://help.raindrop.io/filters), [Linear, tri](https://linear.app/docs/triage), [Koha, règles de fusion](https://help.bywatersolutions.com/portal/en/kb/articles/record-overlay-rules)
