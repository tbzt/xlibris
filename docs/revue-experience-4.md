# Revue d'expérience n° 4 — 2026-12-23 (version 1.68.0)

Fait suite à `docs/revue-experience-3.md`, dont les sessions sont livrées (S83 à S85). Elle porte sur la cohérence entre les médias, l'historique, la découverte et les grandes collections. **Aucun fichier de l'application n'a été modifié pour l'écrire.**

**Suite donnée** : la session 1 (G1, G2, G3, G10) est faite, S86, version 1.69.0 ; mesures d'après dans `ROADMAP.md`. La session 2 (G4 à G7, F14) aussi : S87, version 1.70.0. La session 3 (G8, G9, G11) aussi : S88, version 1.71.0. Le texte ci-dessous décrit l'état d'avant.

## Méthode

- **Code** lu à la révision `7e5654f`. Tests existants : 439 réussis, 0 échec.
- **Fonctions réelles exécutées** dans Node, sur des volumes inventés, pour les règles de dates, la recherche et les suggestions.
- **Fiches** ouvertes une par une (livre, BD, comics, JdR possédé et en wishlist, CD possédé et emprunté, vinyle, film, jeu de société), à 390 × 844 et 1 280 × 900.
- **Grandes collections** : 1 000, 2 000 et 5 000 volumes inventés, avec des couvertures fictives servies localement.

Tout ce qui s'affiche a été joué dans Chrome sans interface, avec le vrai code et **Firebase remplacé par une base en mémoire**. Marques employées :

- **[mesuré]** : joué ou exécuté ici. **Ce n'est pas une validation sur le vrai service ni sur un vrai téléphone.**
- **[code]** : lu, non joué.
- **[hyp.]** : à confirmer par l'usage.

**Non couverts** : téléphone, mode avion, Firestore réel, deux comptes, vraie collection, vraies couvertures, Firefox.

### Ce que la revue n° 3 a réellement donné

F1 à F13 et F15 sont dans le code et ont leurs tests, avec trois restes :

- **F14**, les mots des jeux de société : non fait, en attente du relevé de la vraie ludothèque.
- `ROADMAP.md` n'est toujours pas dans l'ordre ; des repères en tête compensent.
- **Le terrain n'a pas suivi** : `docs/verifications.md` compte 87 points à faire pour 18 confirmés. S83, S84 et S85 n'ont été jouées que sur Firebase simulé.

---

## 1. Problèmes encore présents après S85

L'application est solide. Trois défauts comptent, et aucun ne demande une nouvelle fonction : **quelques dates sont écrites sans que personne ne les ait données**, **changer un statut redessine tout deux fois**, et **la fiche parle encore la langue du livre pour des objets qui n'en sont pas**.

| # | Problème | Marque | Gravité | Coût |
|---|---|---|---|---|
| G1 | Dates d'achat et de commande inventées par les actions groupées et par « Modifier » | [mesuré] | **donnée fausse** | faible |
| G2 | Entre minuit et 1 h (2 h en été), « aujourd'hui » est la veille | [mesuré] | **donnée fausse**, rare | faible |
| G3 | Un changement de statut redessine 2 fois la Collection et 3 fois la fiche | [mesuré] | lenteur | faible |
| G4 | Joueurs, durée et âge d'un jeu ; type et système d'un JdR : cachés dans la notice repliée | [mesuré] | détour | faible |
| G5 | « Modifier » montre de 31 à 37 champs, presque les mêmes pour tous les médias | [mesuré] | gêne | faible |
| G6 | Un disque emprunté ne peut pas être noté « écouté » | [mesuré] | incohérence | faible |
| G7 | « 4 joueurs » ou « placement » ne trouvent aucun jeu | [mesuré] | détour | faible |
| G8 | « Que lire ensuite ? » ignore jeux, films, disques et scénarios à mener | [mesuré] | manque | moyen |
| G9 | Une suite possédée mais sans statut « À lire » n'est jamais proposée | [mesuré] | manque | faible |
| G10 | Une année où l'on a seulement écouté des disques n'est pas offerte par le Bilan | [mesuré], [code] | oubli | faible |
| G11 | Prêts, emprunts et abandons absents du récit de l'année | [mesuré] | oubli | faible |

### G1 — Des dates que personne n'a données

L'application a déjà une bonne règle (S56) : marquer plusieurs volumes « Lu » d'un coup, c'est du catalogage, donc sans date. Elle n'est pas appliquée aux achats.

| Geste | Date écrite | Juste ? |
|---|---|---|
| Plusieurs volumes, statut « Lu » | aucune | oui |
| Un livre possédé marqué « Lu » sans étape avant | aucune | oui |
| Cocher « Mené » | aucune | oui |
| **Trois souhaits passés « Possédé » par la barre groupée** | **achat = aujourd'hui, pour les trois** | non |
| Le même changement dans « Modifier » | aucune | oui, mais différent du précédent |
| **Volumes passés « Attendu » en groupe ou dans « Modifier »** | **commandé = aujourd'hui** | non |
| **« C'est arrivé » sans date de commande connue** | **achat = jour d'arrivée** | non : `commande.recu` garde déjà l'arrivée |
| « Je l'ai acheté » sur une fiche | aujourd'hui, et une date d'achat déjà saisie est **remplacée** | à moitié |
| Emprunt remplacé par une autre possession | rendu = aujourd'hui | acceptable : l'emprunt finit bien ce jour-là |

Ces dates nourrissent le récit (« Acheté »), les dépenses par mois et « La collection d'année en année ». **Elles ne se distinguent plus ensuite d'une vraie date.** C'est pourquoi G1 passe en premier.

- **Où** : `markBought` (`js/reading.js:162`), `applyBulk` (`js/bulk.js:108`), `placeOrder` et `receiveOrder` (`js/orders.js:73`, `:100`), `applyEdit` (`js/item-edit.js:103`).
- Le reste est sain : lectures passées, parties, passages et emprunts passés gardent « sans date » quand ils n'en ont pas. « La collection d'année en année » se rabat sur la date d'ajout, et le dit.

### G2 — Minuit

`today()` lit la date en temps universel : à Paris, le 13 juin à 0 h 45 donne « 12 juin ». La formule est recopiée dans une quinzaine de modules. Une lecture finie juste après minuit est datée de la veille, celle du 1er janvier tombe dans l'année d'avant, et la date du jour est refusée pour une partie (`max: today()`).

### G3 — Le geste le plus lent est « Lu »

Sur un processeur ralenti quatre fois, avec 1 000 volumes, changer un statut bloque l'écran **2,1 s** en étagère et 1,4 s au mur. Causes, établies en comptant les appels :

1. `saveReadings` (`js/store.js:659`) recrée **tous** les volumes par `overlaid()` : premier redessin complet.
2. Firestore renvoie la même lecture. Les volumes sont recréés, second redessin complet. Les deux copies ne diffèrent que par `maj`, calculé deux fois à quelques millisecondes d'écart.
3. À chaque redessin, le texte cherché est recalculé pour chaque choix de filtre : 12 000 fois pour 2 000 volumes.

Mesures et essai de correction : « Grandes collections », à la fin de la partie 3.

---

## 2. Incohérences métier entre les médias

| Média | Ce qui va | Ce qui détonne |
|---|---|---|
| **Livre** | Statut, page, passages, relectures | Rien d'important |
| **BD, comics** | Bande de la série, tomes manquants | « Gamme » dans « Modifier » |
| **JdR** | PDF en tête, « À la table » replié, gamme | Le type (scénario, supplément, livre de base) n'est dit **ni en tête ni dans la bande**, seulement dans la notice, à 946 px pour une feuille de 548 px |
| **CD, vinyle** | Pas de statut, écoute, cote | « Modifier » dit « Éditeur » quand la fiche dit « Label » ; Pages, ISBN, Tome, Lien du PDF proposés ; écoute impossible pour un emprunt |
| **Film** | À voir, Vu, Revu | 33 champs, dont Pages, ISBN, Tome, Gamme et PDF ; aide du genre : « Roman, essai, poésie » ; « Lecture datée d'aujourd'hui » après un visionnage |
| **Jeu de société** | Joueurs, durée, âge, mécanismes connus | Ils sont dans la notice, repliée sur téléphone ; « En cours » et « Abandonné » ; « Commencé le…, terminé le… » pour une partie ; ni joueurs ni date libre |

### Des statuts qui n'ont pas le même sens

- **« Joué »** est un statut exclusif pour un jeu de société, et une case cumulable pour un JdR.
- **« En cours »** a un sens pour un livre ou une série, pas pour un jeu qu'on ressort.
- **« Parcouru »** (JdR) recoupe la lecture. Il reste utile pour un livre de règles qu'on ne lit pas de bout en bout : à garder.

### Dater le passé : une différence injustifiée

Une partie de JdR reçoit n'importe quelle date. Une lecture, un visionnage ou une partie de jeu de société ne se date en un geste que d'**aujourd'hui** (sinon par « Modifier »), et une écoute **que** d'aujourd'hui. Oublier un soir, c'est donc perdre l'écoute ou lui donner une date fausse.

### Une organisation par média, dans une seule application

La fiche garde ses blocs et son ordre. Seule change **une ligne de faits** sous le titre, lue dans des champs déjà enregistrés, et absente s'ils sont vides :

| Média | Ligne de faits | Bloc personnel |
|---|---|---|
| Livre, BD, comics | pages, support (inchangé) | lecture |
| JdR | **Scénario · d20** · pages, support | lecture, puis « À la table » |
| Jeu de société | **3 à 4 joueurs · 1 h à 1 h 30 · dès 10 ans** | parties |
| CD, vinyle | support, **genre** | écoute |
| Film | support, **genre** | visionnage |

« Modifier » suit la règle qui existe déjà pour les JdR et les jeux (S34, S35) : **un champ étranger au média est caché, sauf s'il est rempli**. Aucune donnée n'est donc perdue de vue.

---

## 3. Améliorations réellement utiles

### 3.1 Des dates justes (G1, G2)

- Plusieurs volumes d'un coup : achat et commande **sans date**, comme pour « Lu ». Un seul volume par son bouton : aujourd'hui, comme maintenant.
- Une date d'achat déjà saisie n'est jamais remplacée.
- « C'est arrivé » sans date de commande : `recu` seul, pas de date d'achat.
- Une seule fonction « aujourd'hui », à l'heure locale.
- **Fichiers** : `js/reading.js`, `js/bulk.js`, `js/orders.js`, `js/item-edit.js` ; un petit module commun (à inscrire dans `APP_FILES` de `sw.js`) et les modules qui recopient la formule.
- Les dates déjà écrites ne sont **pas** corrigées d'office : rien ne permet de les reconnaître à coup sûr.

### 3.2 Un geste, un redessin (G3)

- `overlaid()` rend le même objet quand ni le volume ni la lecture n'ont changé ; l'écho d'une lecture identique (à `maj` près) ne redessine rien.
- Texte cherché et comptes des filtres gardés tant que les volumes sont les mêmes.
- **Fichiers** : `js/store.js`, `js/search.js`, `js/ui/collection.js`. Ni l'affichage ni les données ne changent.
- **À surveiller** : le vrai Firestore peut rendre les champs dans un autre ordre ; la comparaison ne doit pas en dépendre.

### 3.3 La fiche dans la langue de l'objet (G4 à G7)

- Ligne de faits (`renderRecord`, `js/ui/record.js`), avec `playersText`, `durationText` et `ageText` qui existent (`js/games.js`).
- Champs de « Modifier » par média ; « Label » par `publisherLabel` (`js/catalog.js:163`), **déjà écrit mais utilisé nulle part** ; aide du genre et messages accordés au média.
- « Je l'écoute aujourd'hui » pour un disque emprunté encore chez soi (`js/ui/record.js:701`).
- Recherche : « 4 joueurs » trouve les jeux qui acceptent quatre joueurs ; les mécanismes entrent dans le texte cherché (`js/search.js`). Pas de nouveau filtre.

### 3.4 De « Que lire ensuite ? » à « Et maintenant ? » (G8, G9)

Même bouton, même panneau, trois propositions au plus. En tête, le choix de l'activité, **limité à celles qui ont quelque chose à proposer** ; une seule activité, pas de choix affiché.

| Activité | Candidats, dans l'ordre | Raison affichée |
|---|---|---|
| Lire | inchangé ; plus la suite possédée **même sans statut** | « Suite de … (tome 3 lu) » |
| Mener | JdR « À mener » ; puis scénarios ni menés ni joués d'une gamme déjà menée | « Vous l'avez marqué À mener » ; « Même gamme que …, mené » |
| Jouer | « À jouer » ; puis le plus anciennement joué, s'il est daté | « Dernière partie le 12 mars · 3 à 4 joueurs » |
| Écouter | préférés, le moins récemment écouté d'abord | « Préféré, dernière écoute le … » ; « Préféré, aucune écoute notée » |
| Regarder | « À voir » ; emprunt à rendre d'abord | « À rendre dans 3 jours » ; « À voir » |

- **Reprendre une série** n'est pas une activité de plus : c'est la première raison de « Lire ».
- Chaque ligne n'a **qu'une raison, tirée d'un champ de la fiche**. Ni score, ni profil, ni note prise en compte en silence. Le hasard s'annonce, comme aujourd'hui.
- Un fait absent se dit « aucune écoute notée », jamais « jamais écouté ».
- **Fichiers** : `js/next-read.js`, `showNextRead` (`js/ui/collection.js:1080`).

### 3.5 La chronologie transversale existe déjà (G10, G11)

Le **récit de l'année** réunit lectures, relectures, parties, passages, écoutes et achats, chacun lu dans son propre modèle (`js/chronicle.js`). C'est la bonne forme : facultative, datée, sans modèle commun. Il lui manque :

- des lignes « Prêté » et « Emprunté », d'après les prêts et emprunts datés ; le nom de l'emprunteur se retire avec les avis avant d'imprimer ;
- les années où il n'y a que des écoutes ou des passages (`js/ui/stats.js:235` n'ajoute que celles des parties).

Les volumes sans date restent absents, comme aujourd'hui. Les abandons aussi : le pied du récit le dit, et c'est un choix délibéré.

### Grandes collections : mesures

Millisecondes, médiane de trois passages. Téléphone : 390 px, processeur de bureau **ralenti quatre fois**. C'est un ordre de grandeur, pas un téléphone. Firestore simulé ajoute ou retire du temps à l'ouverture.

| Téléphone simulé | Étagère 1 000 | 2 000 | 5 000 | Mur 1 000 | 2 000 | 5 000 |
|---|---|---|---|---|---|---|
| Ouverture | 2 141 | 3 205 | 7 382 | 1 134 | 1 809 | 4 141 |
| Première lettre cherchée | 576 | 972 | 3 358 | 717 | 1 142 | 3 194 |
| Lettres suivantes | 298 | 593 | 1 287 | 274 | 504 | 1 117 |
| Raccourci « Pile à lire » | 220 | 449 | 923 | 189 | 329 | 687 |
| Ouvrir une fiche | 546 | 973 | 1 221 | 203 | 361 | 874 |
| **Changer un statut** | **2 094** | **3 236** | **10 351** | **1 370** | **2 600** | **7 227** |
| Défilement, 95 % des images sous | 27 | 33 | 133 | 17 | 18 | 51 |
| Hauteur, en écrans | 31 | 63 | 157 | 38 | 78 | 201 |

La **liste** suit l'étagère (statut : 2 540, 4 595 et 10 857) et défile sans accroc, même à 5 000. Sur **ordinateur** sans ralentissement, le pire cas à 5 000 volumes est de 1,9 s pour un statut ; à 1 000, tout reste sous 0,5 s.

**Contexte** : au téléphone, fermer une fiche et revenir du Scanner ramènent à la position exacte dans tous les cas. Sur ordinateur, le retour d'écran est exact ; fermer une fiche décale la page de 57 à 259 px parce que les étagères reprennent leur largeur, et dans le cas contrôlé (étagère de 2 000) le volume reste à l'écran.

**Essai de correction** : un prototype de 3.2, hors dépôt, sur le même banc.

| Téléphone simulé | Statut, avant → après | Lettres suivantes, avant → après |
|---|---|---|
| Étagère 1 000 | 2 094 → 1 139 | 298 → 190 |
| Étagère 2 000 | 3 236 → 1 849 | 593 → 289 |
| Étagère 5 000 | 10 351 → 5 881 | 1 287 → 737 |
| Mur 2 000 | 2 600 → 1 433 | 504 → 259 |

Il n'améliore ni l'ouverture, ni la première lettre, ni la fermeture d'une fiche (à 5 000, elle a même été mesurée plus lente : 630 → 1 730, sans explication trouvée). Un premier essai n'avait rien gagné sur le statut, faute d'avoir vu l'écart de `maj` : le nombre de redessins doit donc être **testé**, pas supposé.

**Conclusion** : jusqu'à 2 000 volumes, le défilement ne pose pas de problème mesuré, et le coût dominant vient de redessins inutiles. **Ni pagination ni virtualisation.** À 5 000, l'étagère resterait lente au téléphone même corrigée ; la question ne se posera que si la vraie collection s'en approche et que le vrai téléphone le confirme.

---

## 4. Ce qui demande votre validation

1. **Jeux de société : quels mots ?** Proposition : « À jouer » et « Joué » seulement ; « En cours » et « Abandonné » restent visibles sur les fiches qui les portent. Les valeurs enregistrées ne changent pas.
2. **Un carnet de parties pour les jeux de société ?** Celui des JdR (date libre, avec qui, souvenir) conviendrait sans « menée ». Vous n'étiez pas sûr de vous servir du premier : **ne le faire que si vous notez déjà des parties.** Sinon, « Rejoué aujourd'hui » suffit.
3. **Achats groupés sans date** : ils sortent des dépenses par mois tant que la date n'est pas saisie. Je le recommande, mais un vrai achat groupé demandera alors de saisir sa date.
4. **Nom du bouton** : « Et maintenant ? », ou garder « Que lire ensuite ? » et ne changer que le panneau.
5. **Prêts dans le récit** : le nom des emprunteurs, ou seulement les titres ?

### À vérifier sur le terrain

Rien de ceci n'est validé par cette revue.

| Moyen | À vérifier |
|---|---|
| **Téléphone Android réel** | Temps d'un changement de statut ; défilement de l'étagère ; geste Retour (S45, S83, S84) ; caméra ; ligne de faits sans retour à la ligne gênant |
| **Vrai mode avion** | Trois statuts changés, « 3 modifications à envoyer », puis « Tout est envoyé. » (S85) ; couvertures du mur (S74) |
| **Firestore réel** | Nombre de redessins après une écriture (l'écho y arrive autrement que sur le banc) ; règles v8 à l'usage ; ouverture avec le cache local |
| **Deux comptes** | Cercle (S82), « Je l'ai rendu » (S85), bandeau « en consultation » (S84), cadeau réservé invisible du propriétaire (S15) |
| **Vraie collection** | Nombre de volumes ; jeux « En cours » ; JdR dont le type est rempli ; disques « Préférés » ; achats portant tous la même date (G1) |
| **Vraies couvertures et vrais objets** | Mur avec des images de tailles et de sites différents ; scan de boîtes de jeux, de DVD et de disques (S27, S31, S35) |

---

## 5. Pistes écartées

| Piste | Raison |
|---|---|
| Virtualisation, pagination, « Afficher plus » | Aucun problème de défilement mesuré jusqu'à 2 000 volumes ; casserait la recherche du navigateur, l'impression et le retour à la même place |
| Un écran « Chronologie » | Le récit de l'année le fait déjà ; un second écran dirait la même chose |
| Un modèle unique d'événement | Une partie, une écoute et un prêt n'ont pas les mêmes champs ; le récit les réunit à la lecture, sans migration |
| Une fiche distincte par média | Plusieurs applications à entretenir pour une seule ligne qui change |
| Un filtre « Joueurs » ou « Durée » | Le panneau a déjà quinze filtres ; la recherche suffit |
| Recommandation par notes, auteurs ou ressemblance | Inexplicable en une ligne, et contraire à votre demande |
| Corriger d'office les dates d'achat douteuses | Ce serait inventer une seconde fois |
| Une date approximative (« vers 2015 ») | Change le modèle, les tris et le Bilan ; « sans date » est honnête |
| Supprimer « Parcouru » | Perdrait une information saisie ; seul état juste pour un livre de règles |
| Partie rattachée à plusieurs livres, campagnes | Glisse vers le gestionnaire de campagne, écarté en S73 |
| Durée et acteurs des films | Aucune source déjà branchée n'a été vérifiée pour ces champs |

---

## 6. Ordre de développement : trois sessions

Aucune ne change le format des données ni les règles Firestore.

### Session 1 — « Des dates justes, un geste rapide » (G1, G2, G3, G10)

D'abord, parce qu'une date fausse enregistrée ne se rattrape pas, et que G3 touche chaque changement de statut.

- Trois souhaits passés « Possédé » ensemble : aucune date d'achat ; un seul, par son bouton : aujourd'hui.
- 0 h 45 à Paris donne la date du jour (test avec un fuseau fixé).
- Un changement de statut : **1 redessin de la Collection au lieu de 2**, contrôlé par un test qui compte les notifications utiles du store.
- Même banc, 2 000 volumes, étagère : statut ≤ 2 000 ms (3 236 aujourd'hui), lettres suivantes ≤ 300 ms (593).

### Session 2 — « La fiche parle de l'objet » (G4 à G7, F14 si validé)

- Joueurs, durée et âge d'un jeu, type et système d'un JdR : visibles sans défiler dans la feuille à mi-hauteur (548 px).
- « Modifier » d'un film ou d'un disque : 25 champs au plus (33 et 31 aujourd'hui), et tout champ rempli reste visible.
- « 4 joueurs » et « placement » trouvent les bons jeux.
- Un disque emprunté se note « écouté ».
- Aucun mot de lecture sur un film, un disque ou un jeu.

### Session 3 — « Et maintenant ? » (G8, G9, G11)

- Chaque activité qui a un candidat en propose au moins un ; les autres n'apparaissent pas.
- Chaque proposition porte une raison vérifiable sur la fiche (un test par raison).
- La suite possédée d'une série entamée est proposée même sans statut.
- Prêts et emprunts datés figurent dans le récit ; rien n'y entre sans date.

**Avant la session 1**, le plus utile serait un quart d'heure avec le téléphone sur les points de S83 à S85 dans `docs/verifications.md` : ces trois versions n'ont pas encore été éprouvées en conditions réelles.
