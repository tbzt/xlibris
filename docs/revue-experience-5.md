# Revue d'expérience n° 5 — 2026-12-23 (version 1.79.0)

Archipel, exploration et découverte. Fait suite à `docs/revue-experience-4.md`, dont les trois sessions sont livrées (S86 à S88). Porte sur ce qui a été construit depuis : S93 Dériver et l'Archipel, S94 la promenade, S95 Hors de vos étagères, S96 les marées, S97 Nos îles communes. **Aucun fichier de l'application n'a été modifié pour l'écrire.**

**Suite donnée** : la session 1 (A, F, P10) est faite, S98, version 1.80.0 ; la session 3 (C, D, G) aussi, S99, version 1.81.0 ; la session 2 (B, E) aussi, S100, version 1.82.0, sans attendre T1 et T3. Le texte ci-dessous décrit l'état d'avant.

## Méthode

- **Code** lu à la révision `5877f77` : `js/drift.js`, `js/ui/archipelago-view.js`, `js/tide.js`, `js/next-read.js`, `js/beyond.js`, `js/common-isles.js`, `js/ui/circle.js`, `js/circle.js`, `js/genre.js`, les adaptateurs pour l'origine de `meta.genre` et `meta.annee`. Tests : 513 réussis, 0 échec.
- **Fonctions réelles exécutées dans Node** sur six collections inventées de 1 000 volumes (détail au § 1.6).
- **Rendu réel de l'Archipel** (vrai module, vraie feuille de style) dans le Chrome du volet de l'application, sur une page d'essai temporaire, retirée : 1 000, 2 000 et 5 000 volumes, sans couvertures, **sans Firebase et sans le reste de l'application**, sur un ordinateur de bureau à environ 950 px de large.

Marques employées, comme dans la revue n° 4 :

- **[mesuré]** : exécuté ici, sur des données inventées. **Ce n'est ni une validation sur le site, ni sur un téléphone, ni sur votre collection.**
- **[code]** : lu, non joué.
- **[hyp.]** : à confirmer par l'usage.

**Rien de ce qui suit n'a été vérifié sur le site publié, sur un téléphone, avec un vrai compte ou avec votre collection.** `docs/verifications.md` compte 98 points à faire pour 18 confirmés ; les cinq points de S93 à S97 sont tous à faire. C'est le premier constat de la revue : la découverte a été construite cinq sessions d'affilée sans qu'aucune ne soit jouée sur le terrain.

---

## 1. Diagnostic général

La découverte est **bien faite dans le détail et fragile à la base**.

Bien faite : chaque proposition a sa raison, tirée d'un champ réel (auteur, éditeur, style, genre, année, tampon daté), et l'interface la dit. Aucun score, aucun profil, aucune date devinée : j'ai cherché, je n'en ai trouvé nulle part [code]. Les volumes sans date sont comptés et dits « hors de la marée », jamais placés. C'est rare et c'est à préserver.

Fragile : l'Archipel, le Cercle et une part de Dériver reposent sur **le genre**, et le genre est le champ que vous ne saisissez jamais (relevé du 2026-12-22 : zéro genre corrigé ou complété à la main). Or les sources le donnent mal pour une bonne partie de ce que vous possédez :

- **Les BD et les jeux ne reçoivent aucun genre de la BnF, volontairement** (`js/genre.js` : « son type le dit déjà ») [code]. Ils partent tous sur le rivage « Sans genre ».
- **Les genres de la BnF sont larges** : le cadre de classement range la plupart des romans sous « Romans » [code]. Une bibliothèque de romans devient une seule grande île.
- **Les disques sont rangés par style**, les livres par genre [code]. L'Archipel montre « Shoegaze » à côté de « Policier » ; le Cercle, qui n'a pas les styles, montre « Rock » [mesuré].

L'hypothèse la plus probable pour votre collection réelle [hyp.] est donc : une grande île « Romans », un grand rivage « Sans genre » qui contient les BD, les comics et le jeu de rôle, et de petites îles musicales très fines. Ce dessin ne serait pas faux, mais il dirait surtout comment la BnF classe, pas comment vous lisez. **C'est à vérifier avant toute autre amélioration de l'Archipel** (scénario T1).

Les fonctions de découverte restent des **outils voisins plutôt qu'un parcours** : ils parlent la même langue (une raison par proposition) mais se passent mal la main (§ 3).

---

## 2. Points forts à préserver absolument

1. **Une raison par proposition, vérifiable sur la fiche.** « Et maintenant ? », Dériver, Hors de vos étagères, le Cercle : partout, une phrase dit pourquoi. Le « hasard » est annoncé comme tel (« Au hasard, sans autre raison », « tiré au hasard »).
2. **Aucune date déduite.** Les marées n'utilisent que `meta.annee`, `manuel.dateAchat`, `dates.ajout` et les tampons ; ce qui n'a pas de date disparaît et le nombre est dit [code].
3. **Le périmètre du Cercle.** Nos îles communes calcule sur la copie que l'ami partage déjà ; un test vérifie que cette copie ne porte ni styles ni lectures. La wishlist de l'ami n'est jamais proposée [code].
4. **Dériver ne propose pas la série du volume** (elle a déjà sa bande) et varie les raisons (une par sorte autant que possible) [code, mesuré].
5. **Hors de vos étagères ne fait rien sans geste** : une requête au toucher, cinq œuvres, jamais un titre déjà présent, homonymes signalés. Bon tel quel.
6. **L'Archipel tient 2 000 volumes sans aménagement** (§ 5) : pas de virtualisation à prévoir.
7. **La carte en liste** : chaque île existe aussi en texte, ce qui rend l'Archipel utilisable au lecteur d'écran [code].

---

## 3. Problèmes constatés, par gravité

### Graves (la fonction dit autre chose que ce qu'elle prétend, ou ne sert plus)

**P1 — Le rivage « Sans genre » avale les BD et les jeux.** [code, hyp. sur l'ampleur]
Une bande dessinée ne reçoit jamais de genre de la BnF ; vous n'en saisissez pas. Avec 70 % de volumes sans genre, le rivage est l'île la plus grande (727 volumes sur 1 000) et écrase le reste [mesuré]. Le geste « Compléter les genres » existe, mais demander de saisir à la main ce que la catégorie dit déjà va contre l'usage relevé. **La catégorie (Bande dessinée, Comics, Manga, Jeu de rôle, Jeu de société) est une donnée réelle de la fiche** : elle pourrait nommer ces îles, en disant que c'est une catégorie et non un genre.

**P2 — La marée « Parutions » montre l'année de l'édition, pas celle de l'œuvre.** [code]
`meta.annee` vient de la notice de l'édition possédée (BnF zone 100, Google Books `publishedDate`, Discogs : année du pressage), sauf pour Open Library, qui donne la première parution de l'œuvre. Un *1984* en Folio de 2019 « paraît » en 2019 ; un vinyle de 1971 réédité en 2016 « paraît » en 2016. La date est vraie, mais le mot « Parutions » laisse croire à l'histoire des œuvres. La marée raconte en fait **l'âge de vos exemplaires**. Il faut le dire (« Éditions » ou « Année de vos éditions »), sans rien changer aux données.

**P3 — La marée « Arrivées » est plate pour une collection cataloguée d'un coup.** [code]
Sans date d'achat saisie, c'est la date d'entrée au catalogue qui sert ; une note le dit (« D'après l'achat saisi, sinon l'entrée au catalogue »). Mais l'image, elle, montre toute la bibliothèque arrivant en 2026, ce qui est faux pour le lecteur qui ne lit pas la note. Il faudrait que la phrase de l'année le dise quand c'est le cas (par exemple : « 812 de ces volumes sont entrés au catalogue en décembre 2026 ; c'est la date de saisie »), calculé sur les vraies dates, rien de deviné.

### Moyens (lisibilité, cohérence)

**P4 — La vue d'ensemble devient illisible au-delà d'une centaine d'îles.** [mesuré]
Avec 120 genres pour 1 000 volumes, environ 545 paires de noms d'îles se recouvrent au téléphone ; avec 400 genres, plus de 5 000 (estimation géométrique, confirmée à l'œil à l'ordinateur : un tapis de noms). En vue d'ensemble, une case fait 4 à 6 px au téléphone. Avec 25 genres déséquilibrés, 13 paires seulement : le cas courant tient. Ce problème touche surtout les disques, dont les styles Discogs sont nombreux [hyp.].

**P5 — Les liens entre îles ne distinguent plus rien quand les auteurs traversent les genres.** [mesuré]
Douze îles et quarante auteurs répartis partout : 66 liens, c'est-à-dire **toutes les paires possibles**. Avec 120 genres : 1 170 liens, près de 10 par île. Le trait dit « ces îles partagent un auteur » ; quand toutes le partagent, il ne dit plus rien et brouille la carte. La phrase de l'île (trois liens les plus forts) reste juste et utile.

**P6 — Dériver propose surtout « Même éditeur » et « Même année ».** [mesuré, code]
Sur 200 volumes inventés, presque chaque proposition a pour raison l'auteur, l'éditeur ou l'année. Le genre et le style sont écartés quand ils regroupent plus de 30 volumes (seuil `BROAD`), à juste titre ; **l'éditeur et l'année n'ont pas ce seuil**. « Même éditeur : Gallimard » ou « Même année : 2019 » (année de l'édition, cf. P2) sont vrais mais n'apprennent rien dans une grande collection [hyp.]. « Même éditeur » reste parlant pour un petit éditeur, un label ou une gamme de JdR.

**P7 — Le Cercle compare des genres, l'Archipel des styles.** [mesuré]
Pour les disques, les deux écrans ne parlent pas des mêmes îles. C'est la conséquence voulue du périmètre de partage (la copie n'a pas les styles) : ce n'est pas à corriger en partageant plus, mais à dire (« par genre, la seule chose que le cercle partage »).

**P8 — Le Cercle ne regarde pas votre wishlist ni vos séries incomplètes.** [code]
`fromTheirShelves` ne compare qu'à vos volumes possédés. Un volume de votre wishlist sur les rayons de l'ami est proposé comme « De X, dont vous avez 2 volumes », ou pas du tout, alors que c'est **la meilleure raison possible**. De même, le tome 4 d'une série dont vous avez les tomes 1 à 3 a pour raison l'auteur, pas « Suite de votre série ». La correspondance wishlist ↔ cercle existe déjà (`friendsWith`), mais seulement au Scanner.

### Mineurs

- **P9** — Les îles jumelles ne sont pas des boutons : impossible de toucher « Policier » pour voir les policiers de l'ami. La recherche de ses rayons cherche déjà dans le genre ; il manque le geste [code].
- **P10** — « à vous seul » (phrase de tête du Cercle) est au masculin ; « à vous seulement » est neutre [code].
- **P11** — Dans une île, les volumes sont rangés par série ou titre, puis posés en spirale depuis le centre : les séries se suivent, mais les livres d'un même auteur sont dispersés dans l'île [mesuré]. Ce n'est pas faux, l'île n'a simplement pas de structure interne à lire.
- **P12** — Le volume ouvert ailleurs que dans l'Archipel (liste, mur, « Et maintenant ? ») n'a pas de chemin vers la carte : pas de « Voir dans l'archipel » sur la fiche [code].

---

## 4. Pistes d'amélioration, par valeur pour vous

| # | Piste | Valeur | Problèmes | Donnée réelle utilisée |
|---|---|---|---|---|
| A | **« Dans votre wishlist » et « suite de votre série » en tête du Cercle** | Haute : c'est la raison qui débouche sur un emprunt | P8 | Votre wishlist, vos séries possédées, sa copie |
| B | **Le rivage rangé par catégorie** (« Bande dessinée — catégorie, sans genre ») | Haute si T1 confirme P1 | P1 | La catégorie de la fiche |
| C | **Les marées disent ce qu'elles montrent** : « année de vos éditions », phrase « entrés au catalogue en… » quand c'est le cas | Moyenne, mais évite une image fausse | P2, P3 | Les mêmes dates, mieux nommées |
| D | **Dériver : seuil pour l'éditeur, l'année plus en dernier recours** | Moyenne | P6 | Inchangée |
| E | **Vue d'ensemble : un nom par île tant qu'il y a la place, les autres au zoom ; traits seulement autour de l'île choisie quand presque tout est relié** | Moyenne, seulement si votre collection dépasse ~100 îles | P4, P5 | Inchangée |
| F | **Toucher une île jumelle filtre ses rayons** | Moyenne | P9 | Genre de sa copie |
| G | « Voir dans l'archipel » sur la fiche | Faible à moyenne | P12 | — |

**Ne pas faire** : un score de compatibilité entre personnes ; un genre « déduit » d'après le titre ou l'éditeur pour remplir le rivage ; une année de première parution devinée ; la virtualisation ou la pagination de la carte (§ 5) ; des îles par auteur (elles existent déjà dans la recherche par nom).

---

## 5. Expérience réelle et performances

### Ce qui est établi, et comment

| Sujet | Tests du code | Mesuré sur données inventées | Vérifié sur le site | Exige le terrain |
|---|---|---|---|---|
| Îles, liens, rivage | Oui (S93, S94) | Six distributions (§ 5.2) | Non | Votre collection (T1) |
| Promenade, zoom, pincement | Partiel | Souris et boutons à l'ordinateur | Non | Téléphone (T2) |
| Marées | Oui (S96) | Non | Non | Votre collection, vos tampons (T3) |
| Dériver | Oui | 200 volumes × six distributions | Non | Votre collection (T4) |
| Hors de vos étagères | Oui, sur échantillons réels | — | Non | Téléphone, réseau (T5) |
| Nos îles communes | Oui (S97) | Page d'essai, 390 px, deux thèmes | Non | Second compte (T6) |

### Six distributions de 1 000 volumes (fonctions pures, Node) [mesuré]

| Collection | Îles | Plus grandes | Liens | Case en vue d'ensemble, téléphone | Noms qui se recouvrent (tél.) |
|---|---|---|---|---|---|
| Homogène (un genre) | 1 | 1 000 | 0 | 5,9 px | 0 |
| Diversifiée (120 genres) | 120 | 15, 14, 14 | 1 170 | 4,4 px | ~545 |
| Déséquilibrée (25 genres, loi de Zipf) | 25 | 267, 119, 104 | 237 | 5,3 px | 13 |
| 70 % sans genre | 11 | rivage 727 | 44 | 5,6 px | 2 |
| Nombreux petits groupes (450 genres) | 397, dont 92 d'un volume | 8 | 1 002 | 3,6 px | ~5 500 |
| Auteurs transverses (12 genres, 40 auteurs) | 12 | ~95 | 66 (toutes les paires) | 5,4 px | 6 |

Lecture : **la carte a du sens entre ~10 et ~60 îles de tailles différentes** — on voit d'un coup d'œil où pèse la collection, et la phrase d'une île explique ses voisines. Une seule île (homogène) ne montre rien qu'une liste ne montre mieux ; des centaines d'îles minuscules (petits groupes) ne sont plus qu'une texture.

### Rendu dans Chrome (ordinateur de bureau, volet de l'application visible) [mesuré]

| Volumes | Genres | Premier rendu | Nœuds DOM | Ouvrir un volume (balade, voisins éclairés) | Un cran de zoom |
|---|---|---|---|---|---|
| 1 000 | 25 | 200 ms | 5 561 | 11 ms | 54 ms |
| 2 000 | 25 | 330 ms | 10 562 | 18 ms | 93 ms |
| 5 000 | 25 | 940 ms | 25 562 | 43 ms | 337 ms |
| 5 000 | 30, 70 % sans genre | 2 350 ms | 25 541 | 41 ms | 648 ms |
| 1 000 | 450 | 860 ms | 10 552 | 11 ms | 66 ms |
| 2 000 | 450 | 1 070 ms | 17 897 | 18 ms | 89 ms |

Sans couvertures (plaques de couleur), sans Firebase, sans le reste de l'application ; le cran de zoom inclut ce que le navigateur fait juste après le clic.

Conclusions :
- **Jusqu'à 2 000 volumes, rien à faire.** Un tiers de seconde à l'ouverture sur ordinateur.
- **À 5 000, une seconde à l'ouverture et un zoom lent (0,3 s)** ; avec un énorme rivage, 2,4 s. Un téléphone milieu de gamme est souvent plusieurs fois plus lent [hyp.] : **c'est la seule mesure qui pourrait justifier un travail, et elle doit être faite sur votre téléphone** (T2) avant toute décision. La virtualisation n'est pas justifiée par ces chiffres.
- **Le nombre d'îles coûte plus que le nombre de volumes** (450 genres : 860 ms pour 1 000 volumes). Il dépend de vos styles de disques.

---

## 6. La découverte : outils voisins ou parcours ?

| Question | Réponse | Raison typique |
|---|---|---|
| « Et maintenant ? » | Que faire maintenant, par activité | « Suite de X (tome 3 lu) », « Emprunté à…, à rendre » |
| Dériver | Qu'y a-t-il près de ce volume, chez moi | « Même auteur : … », « Même style : … » |
| Archipel | Où pèse ma collection, qu'est-ce qui touche quoi | Phrase de l'île : auteurs ou styles partagés |
| Hors de vos étagères | Qu'a écrit cet auteur que je n'ai pas | Œuvre d'Open Library, homonymes signalés |
| Nos îles communes | Qu'a mon ami, près de ce que j'aime | « De X, dont vous avez 2 volumes » |

Les cinq questions sont distinctes, et c'est bien : **aucune n'est redondante, aucune n'est à fusionner**. Ce qui manque, ce sont les passages :

- **Fiche → carte** : absent (P12). La carte → fiche → Dériver → voisin éclairé sur la carte, en revanche, fonctionne : c'est le meilleur parcours de l'application [code].
- **Auteur, série, gamme → la collection** : existe déjà (noms cliquables de la fiche) [code].
- **Hors de vos étagères → Cercle** : une œuvre qu'Open Library connaît et qu'un ami possède n'est pas signalée. Le Scanner sait le faire (`friendsWith`) ; la fiche, pas [code].
- **Wishlist → Cercle** : P8.

Une seule piste de ce type a une vraie valeur : **la wishlist confrontée aux rayons du cercle** (A). Les autres passages sont commodes, pas décisifs.

---

## 7. Garder, revoir, abandonner

**Garder tel quel** : Hors de vos étagères ; la marée Lectures (elle n'utilise que des tampons datés par vous, c'est la plus honnête des trois) ; « Faire défiler » ; la phrase de l'île ; le chemin de promenade et « Revenir au départ » ; « Au hasard » dans Dériver ; la carte en liste ; Et maintenant ?.

**Revoir le texte, pas le fond** : marées Parutions et Arrivées (C).

**Revoir le fond** : le rivage (B, après T1) ; le Cercle (A).

**À abandonner si le terrain le confirme** :
- **La marée Arrivées**, si vous n'avez presque pas de dates d'achat et une collection saisie en quelques semaines : elle n'aurait rien à montrer. À décider après T3, pas avant.
- **Les traits entre îles**, s'ils couvrent la carte (T1) : la phrase de l'île dit la même chose, mieux.

---

## 8. Scénarios de tests terrain

À faire sur le site publié, avec votre collection, téléphone en main sauf mention contraire.

- **T1 — Votre archipel** (ordinateur puis téléphone). Collection → Affichage → Archipel. Combien d'îles ? Quelle est la plus grande ? Combien de volumes sur le rivage, et de quelles catégories (BD, JdR) ? Les traits aident-ils ou couvrent-ils la carte ? Une capture suffit pour décider de B et E.
- **T2 — Le temps et le doigt** (téléphone). Ouvrir l'Archipel depuis la Collection : temps ressenti jusqu'à la carte. Pincer, déplacer, Aller à…, toucher un volume, Revenir au départ. Une saccade ? Un geste qui fait défiler la page au lieu de la carte ?
- **T3 — Les trois marées.** Parutions : les années ressemblent-elles à celles des œuvres ou de vos éditions ? Arrivées : tout arrive-t-il la même année ? Lectures : vos tampons datés sont-ils assez nombreux pour qu'il se passe quelque chose ?
- **T4 — Dériver sur dix fiches choisies** (romans, BD, disque, JdR). Pour chacune, les trois voisins : combien de « Même éditeur » et « Même année » ? Lequel vous donne envie d'ouvrir l'autre volume ?
- **T5 — Hors de vos étagères** sur trois auteurs francophones et un auteur traduit : œuvres pertinentes ? homonymes ?
- **T6 — Nos îles communes**, avec un ami réel qui montre ses rayons (second compte). Les îles ont-elles un sens côte à côte ? Une suggestion vous donne-t-elle envie d'emprunter ? Une demande d'emprunt part-elle et arrive-t-elle ?

T1 et T3 se font en dix minutes et décident de la moitié des pistes.

---

## 9. Trois sessions proposées

Indépendantes, livrables séparément. **Je recommande de faire T1 et T3 avant la session 2** ; la session 1 peut se faire tout de suite.

### Session 1 — « Le cercle et vos envies » (A, F, P10)

Dans Nos îles communes, avant le reste : les volumes de votre wishlist qu'a l'ami (« Dans votre wishlist »), puis les tomes qui manquent à vos séries (« Tome 4 de X ; vous avez les tomes 1 à 3 »), puis l'auteur et le genre comme aujourd'hui. Toucher une île jumelle filtre ses rayons par ce genre. « à vous seulement ». Rien de nouveau n'est partagé : votre wishlist reste chez vous, la comparaison se fait sur votre appareil. Vérification : second compte (T6).

### Session 2 — « Le rivage et la carte entière » (B, E ; après T1)

Les volumes sans genre se rangent par catégorie (« Bande dessinée », « Jeu de rôle »), avec une marque qui dit « catégorie, pas genre » ; « Sans genre » ne garde que ce que rien ne range. En vue d'ensemble, un nom par île tant qu'il ne recouvre pas un autre, les plus grandes d'abord ; quand une île touche presque toutes les autres, ses traits n'apparaissent que si on la choisit. Mesure avant et après sur la collection réelle (temps d'ouverture au téléphone, T2). Seulement si T1 montre un rivage lourd ou une carte couverte de traits.

### Session 3 — « Dire juste » (C, D, G)

Marées : « Parutions » devient l'année de vos éditions, dite comme telle ; la phrase des Arrivées dit combien de volumes doivent leur date à la saisie au catalogue. Dériver : l'éditeur passe sous le même seuil que le genre et le style, l'année devient un dernier recours. Sur la fiche, « Voir dans l'archipel ». Aucune donnée nouvelle, aucune date déduite.
