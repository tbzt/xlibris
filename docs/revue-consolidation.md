# Revue de consolidation — 2026-12-25 (version 1.99.0)

Aucun fichier de l'application n'a été modifié pendant cette revue. La session 1 de la feuille de route a été faite ensuite (S119, version 1.100.0). Chaque constat porte sa preuve :

- **[code]** : lu dans la source ;
- **[exécuté]** : vraies fonctions de l'application, lancées sur des volumes inventés ;
- **[simulé]** : vrais écrans dans le Chrome intégré, avec un faux magasin à la place de Firebase et 80 volumes inventés, à 375 px et 1 280 px ;
- **[direct]** : vraie source interrogée aujourd'hui ;
- **[terrain]** : confirmé par vous, sur votre appareil.

**Un essai simulé n'est pas une validation.** Sauf mention [terrain] ou [direct], rien ici ne prouve le comportement avec votre compte, votre téléphone ou votre collection.

---

## 1. Diagnostic général

**Bibliothèque est cohérente dans ce qu'elle fait, moins dans ce qu'elle appelle les choses, et presque pas vérifiée dans sa forme actuelle.**

- **Le socle est solide.** Scanner, fiche, provenance, Entretien et sauvegarde suivent la même règle : une proposition, sa raison, votre accord, « Annuler ».
- **Le terrain ne suit plus.** `docs/verifications.md` compte 18 vérifications confirmées et 117 ouvertes. La plus récente confirmée date de S78 : les sessions S80 à S118 n'en ont aucune, hors vos remarques en conversation (archipel, menu, Entretien, relevés de carte).
- **S118 a ouvert un problème de fond.** Le genre sert à trop de choses, et ses valeurs déduites se renforcent entre elles sans que la fiche le dise.

**Les nouveautés S89 à S118 forment-elles un ensemble ?** En deux groupes :

- **Oui pour les gestes et le suivi** (Ranger, Tamponner, Apposer, Dévoiler, En main, Entretien, Trancher). Ils prolongent un geste existant, au même endroit.
- **À moitié pour la découverte** (Archipel, marées, Dériver, expéditions, trophées, îles communes, carte culturelle). Chaque outil est honnête, mais ils ont été ajoutés l'un après l'autre et ne comptent pas toujours la même chose. Exemple [simulé] : « Et maintenant ? » annonce « 7 volumes en Horreur », l'Archipel montre une île « Horreur » de 2 volumes. Les deux sont exacts ; rien ne l'explique.

**Suffisamment aboutis, à ne plus toucher sans retour de terrain :** Scanner et Vérifier, l'étagère et le Mur, la fiche, l'Entretien en trois piles, l'arbitrage des sources (S117), le menu (S116), le récit de l'année, l'album de série, Hors de vos étagères.

---

## 2. Dix points forts à préserver

1. **Zéro saisie obligatoire** : le scan propose une fiche complète avant d'enregistrer.
2. **La provenance par champ**, avec le désaccord montré plutôt que caché (S53, S117).
3. **Une raison par proposition.** Dériver, « Et maintenant ? », l'Entretien et le Cercle disent pourquoi. Le hasard est annoncé comme tel.
4. **Aucune date inventée** : tampon sans jour, trophée sans date, marée qui dit ce qu'elle ignore.
5. **« Annuler » presque partout**, y compris sur les actions groupées. *Rectifié : l'enregistrement de « Modifier » n'en a pas, ni l'ajout de styles aux autres volumes qu'on y coche.*
6. **Un Entretien qui se souvient** : « Plus tard » et « Laisser tel quel » ont le même sens et les mêmes mots dans l'Entretien, les Séries et l'Inventaire [code].
7. **Le Cabinet.** Salles de couleur, titres géants, filets noirs, jaune réservé au signal : une vraie identité, qui ne ressemble pas à un gabarit.
8. **La vie privée par construction** : le Cercle et les vitrines copient des champs nommés, jamais la fiche entière.
9. **Une base accessible** : aucun contraste sous le seuil AA sur 14 écrans dans les 8 ambiances, aucun bouton sans nom, aucun champ sans étiquette dans « Modifier », aucun débordement à 375 px, sauf la Liste [simulé]. *Corrigé le même jour : une première mesure, faussée, disait « aucun ». La Liste dépassait de 20 à 36 px quand le seul statut visible était « Lu » ou qu'il n'y en avait aucun ; réparé en S119.*
10. **598 tests qui passent en 6 secondes**, sans outil de construction.

---

## 3. Dix problèmes, par gravité

### Graves

**P1. L'application actuelle n'a presque pas été vérifiée en vrai.** Une quarantaine de sessions sans vérification confirmée, dont des écritures dans Firestore : styles étendus à une gamme, mémoire de l'Entretien, trophées, arbitrages groupés.

**P2. Une valeur déduite devient la preuve de la suivante** [exécuté]. Un seul volume saisi « Horreur » dans une série. Les tomes 2 et 3, ajoutés au Scanner, reçoivent « Horreur » sans question. Pour le tome 4, l'Entretien annonce : « comme vos 3 autres volumes de la série ». Vous n'en avez renseigné qu'un.
  - Si vous corrigez le premier en « Policier », les tomes 2 et 3 restent « Horreur » et rien ne vous est proposé.
  - Les styles (S118) suivent la même règle, à l'échelle d'une gamme entière.
  - Chaque scan peut étendre l'erreur : c'est le défaut à corriger en premier.

**P3. La fiche ne dit pas qu'un genre ou un style est déduit** [code]. Seul l'univers porte « (déduit) ». Pour le genre, il faut ouvrir « Détail des sources ». La règle du projet n'est tenue que dans les données. De plus, une valeur déduite compte dans les filtres et les îles, mais pas dans Dériver, les trophées ni les expéditions.

### Importants

**P4. Un même mot vit dans deux champs, et ses orthographes s'additionnent** [exécuté]. Le filtre Genre « Science-fiction » ignore un roman dont c'est le style. « Science-fiction », « Science Fiction » et « SF » donnent trois genres et trois îles. L'Entretien harmonise séries et gammes, pas genres ni styles.

**P5. Le genre d'un livre décide aussi de sa catégorie** [exécuté]. « Policier » et « Horreur » rangent le livre dans Romans ; « Western », « Romance » ou « Historique » l'envoient dans « Autres livres ». Préciser un genre peut donc déplacer un roman hors de son étagère.

**P6. Les documents d'entrée décrivent une autre application.** Le README annonce la version 1.68.0 et ignore l'Archipel, les trophées, l'album, les styles visuels et le menu. Détail en annexe B.

### Moyens

**P7. L'annonce d'un trophée couvre les boutons** [simulé]. Sur téléphone, elle reste 6 secondes au-dessus de la barre du bas : elle masque les réponses de l'Entretien et le bas de la fiche. Plusieurs paliers se suivent, donc l'attente s'allonge.

**P8. Deux échelles de titres en Cabinet** [simulé, code]. À 375 px, Bilan, Entretien, Inventaire et Réglages ont un titre de 56 px ; Séries, Cercle, Étiquettes et Votre ex-libris, 26 px. Cause : la règle ne vise que les titres placés directement dans l'écran (`css/cabinet.css:27`). Ce n'est pas un choix, c'est un oubli.

**P9. « Rayon » et « Bibliothèque » ont trop de sens.** Voir § 4.

**P10. L'Archipel commence trop bas sur téléphone** [simulé]. Recherche, raccourcis, rappel, titre, rivage, liste, zoom et marées occupent plus de la moitié du premier écran avant la carte.

---

## 4. Design et vocabulaire

### Vocabulaire

| Mot | Sens rencontrés | Proposition |
|---|---|---|
| **Rayon** | Livres, BD, Musique… ; « Vos rayons » dans le menu (gammes, séries, inventaire) ; ce qu'on montre au Cercle | Le garder pour Livres, BD, Musique. Dans le menu : « Dans cette bibliothèque » |
| **Bibliothèque** | l'application, la vôtre, un style visuel | Renommer le style « Rayonnage », son nom dans le code |
| **Cinq rayons** (trophée) | compte des « sortes d'objets » ; premier palier à 4, deuxième à 8 | Un nom sans nombre |
| **Collection** | l'écran, et la collection d'un éditeur | « Collection de l'éditeur » dans la fiche |
| **Bibliothèques** | deux entrées du menu : changer, et régler | « Membres et partage » pour la seconde |
| **Ouvrage, volume, notice, fiche** | ouvrage = l'œuvre, volume = l'exemplaire, notice = ce que dit une source, fiche = votre page | Bon tel quel |

### Règles visuelles suffisantes

Quatre règles, sans refonte :

1. **Un écran, un titre à la grande échelle**, où qu'il soit dans la page. Exceptions voulues : la fiche et le récit.
2. **Rien ne se pose sur un bouton.** Une annonce attend ou se place ailleurs.
3. **Une aide en tête d'écran : une phrase.** Au-delà, elle se replie. Concerne Séries, Vitrine et Étiquettes.
4. **Les tailles viennent de l'échelle `--t-…`.** Le Cabinet emploie 25 valeurs différentes. À corriger quand on touche un composant, pas en chantier.

### Écran par écran

- **Trop chargé** : l'Archipel sur téléphone (P10).
- **Trop uniforme** : le Bilan sans lecture terminée, suite de titres et de phrases grises ; Séries, dont la première chose visible est une liste à puces de tomes manquants.
- **Trop décoratif** : aucun. La mer de l'Archipel est la plus proche de la limite, mais elle répond à votre demande.
- **Sans personnalité** : le Cercle et les Étiquettes, surtout à cause de leur petit titre.
- **Titre coupé** : au Mur, sur téléphone, le volume mis en avant coupe un mot long à une lettre près. Mineur.
- **Classique et Rayonnage** : lisibles et cohérents. Le Classique a une seule échelle de titres ; Rayonnage a le même écart que le Cabinet, en plus discret (24 et 30 px).
- **États vides** : bons. Ils disent quoi faire. Celui des Séries n'indique pas où aller, alors que celui des Gammes renvoie à l'Entretien.
- **États d'erreur** : lus dans le code seulement, pas provoqués.

---

## 5. Modèle documentaire

| Notion | Rôle réel | Risque |
|---|---|---|
| **Catégorie** | BD, manga, jeu de rôle… ; pour un livre, tirée du genre | Change quand le genre change (P5) |
| **Genre** | un seul ; donne l'île et la catégorie du livre | Mélange forme (Roman, Essai, Jeunesse) et thème (Policier, Horreur) |
| **Styles** | plusieurs ; pour ce qui se lit et pour la musique | Pour un disque, ils font l'île ; pour un livre, seulement des liens |
| **Univers** | monde partagé entre séries et gammes | Peut répéter la gamme en jeu de rôle |
| **Gamme / Série** | jeu de rôle / suite numérotée | Clair |
| **Collection** | collection de l'éditeur | Même mot que l'écran |
| **Édition / Année** | celles de l'exemplaire | Clair depuis S99 (« années d'édition ») |

### Effets de S118

- **La distinction est juste** pour le jeu de rôle : la gamme reste l'île, les styles relient.
- **Elle est fragile pour les livres.** « Roman » + style « Policier » et genre « Policier » décrivent le même livre. Selon la source retenue, il change d'île et de filtre.
- **Désaccord muet.** Le genre et les styles ne font pas partie des champs comparés [code] : si deux sources divergent, l'une donne le genre, l'autre devient un style, sans désaccord affiché. Acceptable, à condition de le savoir.
- **Provenance trop large.** Ajouter un style à la main marque toute la liste comme venant de vous, y compris les styles déduits [exécuté].
- **Suppression non retenue.** Effacer dans « Modifier » des styles déduits les fait reproposer par l'Entretien [exécuté] ; « Laisser tel quel » les arrête [code].
- **Nomenclature.** « Enquête » et « Enquêtes », « Super-héros » et « Superhéros » coexistent. « Humour » est proposé à la fois comme genre et comme style pour les BD, comics et mangas [exécuté].
- **Cercle** : seul le genre est copié. Les îles communes ignorent donc les styles. C'est un choix de confidentialité, à garder.

**Règle proposée** : une déduction ne s'appuie que sur des valeurs non déduites ; elle se dit sur la fiche ; un mot cherché ou filtré trouve le genre et le style.

---

## 6. Fiabilité et vérifications de terrain

### État précis

| Domaine | État réel |
|---|---|
| **Tests automatisés** | 598 sur 598, aujourd'hui. Fonctions pures surtout ; aucun test ne rejoue un parcours complet à l'écran. |
| **Navigateur, données simulées** | 14 écrans mesurés à 375 px dans les trois styles, contrastes dans 8 ambiances ; quelques écrans à 1 280 px. |
| **Vraies sources** | Aujourd'hui, 4 livres publics (roman, BD, manga, jeu de rôle) : BnF, Inventaire, Open Library et Sudoc joignables, fusion correcte. Un code de disque essayé n'a rien donné : la musique n'est pas validée. Non essayés : Google Books, Discogs, le relais, les pages produit. |
| **Firebase réel** | Jamais essayé par moi. Règles version 8 publiées selon la ROADMAP ; seule la version 6 a votre « ça marche » écrit dans les vérifications. Les tests des règles passent par un interpréteur maison, pas par le moteur de Google. |
| **Téléphone** | Vos confirmations s'arrêtent à S78. Depuis : des captures et des relevés. |
| **Plusieurs comptes** | Emprunts entre membres confirmés (S78). Cercle, îles communes, wishlist croisée : jamais. |
| **Accessibilité** | Contrastes, noms et étiquettes mesurés. Lecteur d'écran et parcours complet au clavier : jamais. Quelques liens et boutons de repli font 18 à 22 px de haut, sous les 24 px conseillés. |

### Huit parcours indispensables, dans cet ordre

1. **Restaurer une sauvegarde** dans une bibliothèque d'essai, photo comprise. C'est votre seul filet.
2. **Deux appareils** : modifier une fiche hors ligne sur l'un, une autre sur le second, reconnecter. Rien ne se perd ?
3. **Scanner dix objets réels** : deux jeux de rôle, deux disques, une BD, un manga. Genre et styles justes ?
4. **Entretien** : traiter dix volumes, enregistrer, « Annuler », revenir sur l'autre appareil. Rien ne revient ?
5. **Trancher un désaccord** et vérifier que la fiche garde votre choix après une nouvelle recherche.
6. **Donner des styles à plusieurs volumes** par la sélection, puis « Annuler ».
7. **Cercle avec un vrai ami** : ce qu'il voit, ce qu'il ne voit pas, une demande d'emprunt.
8. **Vérifier en mode avion**, en boutique.

Le détail de chaque parcours est dans `docs/parcours-terrain.md`. Les 117 cases ouvertes n'ont pas à être toutes faites : ces huit parcours couvrent ce qui peut perdre ou fausser des données.

---

## 7. Améliorations réellement recommandées

1. **Déduire seulement d'après des valeurs non déduites**, et compter juste dans la phrase (P2).
2. **Écrire « (déduit) »** à côté du genre et des styles, comme pour l'univers (P3).
3. **Harmoniser les orthographes** des genres et des styles dans l'Entretien, comme les séries et les gammes (P4).
4. **Faire correspondre le filtre Genre au genre et aux styles** (P4).
5. **Garder un roman dans Romans** quand son genre se précise (P5).
6. **Déplacer ou retarder l'annonce des trophées** (P7).
7. **Une seule échelle de titres** (P8) et les cinq mots du § 4.
8. **Remettre README, BRIEF et CLAUDE à jour** (P6).

Rien d'autre ne mérite une session avant un retour de terrain.

---

## 8. Fonctionnalités : garder, simplifier, abandonner

| Sessions | Valeur réelle | Doublon ou surcharge | Avis |
|---|---|---|---|
| **S100–S104 Archipel** | Bonne pour se promener ; les gammes et les styles partagés l'ont rendu lisible | Beaucoup de commandes ; recoupe la carte culturelle | ~~Simplifier~~ les commandes sur téléphone : **fait** (S127) |
| **S96 Marées** | Années d'édition : bonne. Lectures : grandira avec le temps | Arrivées : presque tout a été catalogué le même mois, donc rien à montrer | ~~Abandonner Arrivées~~ **Gardées pour la suite** (décision de l'utilisateur) |
| **Carte culturelle (Bilan)** | Faible depuis l'Archipel et Dériver | Troisième façon de montrer les mêmes liens | ~~Abandonner~~ **Gardée et améliorée** (S125, décision de l'utilisateur) : elle seule relie auteurs, univers et éditeurs |
| **S105 Dévoiler, S109 En main** | Plaisir du geste, court, interruptible | Aucun | **Garder** |
| **S106 Album** | Forte pour BD et mangas | Tomes manquants aussi en liste dans Séries | **Garder** ; dans Séries, montrer les séries avant les manques |
| **S107 Trophées** | Modérée ; honnêtes, sans score | L'annonce interrompt (P7) | **Garder**, plus discrets |
| **S108 Expéditions** | Bonne : elles font sortir un livre de l'étagère | Placées au-dessus de l'ancien tirage de « Et maintenant ? » : deux systèmes de propositions dans un panneau | **Fusionner** en une seule liste, si l'usage le confirme |
| **S110 Trancher, S113–S114 Entretien** | Très forte : c'est le travail réel de la collection | Aucun depuis S114 | **Garder tel quel** |
| **S111 Mer** | Agréable, demandée | Décor seulement | **Garder**, ne rien ajouter |
| **S115–S116 Menu** | Forte : tout ce qui n'a pas d'onglet est trouvable | Deux entrées « Bibliothèques » | **Garder** ; renommer |
| **S117 Arbitrage** | Forte pour les fiches contestées | Aucun : même tableau aux trois endroits | **Garder tel quel** |
| **S118 Genre et styles** | Forte pour le jeu de rôle, incertaine pour les livres | Chevauche le genre | **Consolider** (session 1) |
| **Relevé des trophées** (Essai des sources) | A servi à fixer les seuils | Plus d'usage | ~~Retirer~~ **Gardé** (décision de l'utilisateur) |
| **Jeu fictif** (Réglages) | Utile une fois | Au même niveau que Sauvegarde | ~~Ranger~~ dans Avancé : **fait** (S127) |

---

## 9. Feuille de route : trois sessions, pas plus

**Session 1 — « Un genre sûr ».** Recommandations 1 à 5. En premier, parce que chaque ajout peut propager une déduction. *Fini quand* : une déduction ne compte plus une autre déduction, la fiche la signale, un genre a une seule orthographe et un seul filtre.

**Session 2 — « Le terrain ».** Les huit parcours du § 6, faits par vous, avec une courte liste à cocher. Je ne corrige que ce qui casse. *Fini quand* : chaque parcours est confirmé ou a son correctif.

**Session 3 — « Une seule langue ».** Titres, vocabulaire, annonce des trophées, retraits du § 8 que vous aurez acceptés, documents à jour. *Fini quand* : le README décrit l'application en ligne.

Ensuite : s'arrêter et s'en servir. S32 (BoardGameGeek) reste en attente d'une réponse extérieure.

---

## Annexe A. État actuel, en une page

**Ce que fait Bibliothèque.** Elle recense livres, BD, jeux de rôle, disques, films et jeux ; évite les doublons en boutique ; suit lectures, parties, écoutes et prêts ; estime d'après des annonces sourcées ; aide à redécouvrir ce qu'on possède ; se partage en famille et entre amis.

**Ce qui est livré.** Version 1.99.0, en ligne (vérifié aujourd'hui). Quatre onglets et un menu ; quatre vues (étagère, mur, liste, archipel) ; trois styles et huit ambiances ; plusieurs bibliothèques, membres, Cercle, vitrines ; sauvegarde et restauration ; installation et mode hors ligne.

**Ce qui reste à vérifier.** Les huit parcours du § 6.

**Limites connues.**
- Une BD ou un jeu de rôle n'a souvent pas de genre dans les catalogues.
- Un disque ne garde qu'un genre Discogs.
- Les tomes parus après le dernier possédé sont inconnus.
- Le relais et les clés se règlent sur chaque appareil.
- Les règles Firestore se publient à la main.

**Décisions structurantes.** Sans framework ni étape de construction ; Firebase seul, plus un relais en lecture ; aucune API payante ni modèle ; clés sur l'appareil seulement ; provenance obligatoire ; aucune date inventée, aucun score, aucun classement entre personnes ; un seul genre, plusieurs styles.

## Annexe B. Documents obsolètes

**README.md**
- Version 1.68.0 au lieu de 1.99.0.
- « Trois thèmes (Vélin, Acajou, Nuit) » : il y a trois styles et huit ambiances.
- Trois vues ; l'archipel manque. Le rangement par genre manque.
- Entretien : « une chose à faire à la fois ; toutes les rubriques restent dessous » : trois piles depuis S114.
- Inventaire : fiches à compléter, tomes manquants et doublons sont passés dans l'Entretien et les Séries.
- Absents : Dériver, marées, trophées, expéditions, album, styles, arbitrage, menu.
- Sources absentes du tableau : Wikidata, pages produit et campagnes par le relais, fiche GRoG copiée.

**BRIEF.md**
- § 1 « mono-utilisateur » : contredit par sa propre note finale et par l'application.
- § 4 et 7 : RPGGeek et Comic Vine, abandonnés ; § 5 : estimation par Claude, abandonnée le 2026-12-19.
- § 6 : trois vues, rangements « Type · Univers · Teinte », Scanner « en pastille centrale », et le Classique pris comme référence alors que c'est le Cabinet.

**CLAUDE.md**
- Jetons RPGGeek et Comic Vine : sans objet.
- « Trois rangements visuels » et « contrastes AA dans les trois thèmes » : huit ambiances.

**ROADMAP.md** : exact. **docs/verifications.md** : exact, mais trop long pour servir de guide ; les huit parcours le remplacent au quotidien, sans le trier.
