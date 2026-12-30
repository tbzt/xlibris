# Xlibris : audit, vision et feuille de route

*27 décembre 2026. Audit de la version 1.109.0, premières évolutions livrées en 1.110.0.*

**Xlibris n'a pas besoin d'une refonte graphique ni d'un changement de technologie. Trois manques le séparent d'un produit remarquable : une fiabilité prouvée entre appareils, un modèle documentaire qui sache qui a fait quoi, et un tissu commun qui relie ses écrans.** Le premier est corrigé, le deuxième est engagé, le troisième a sa première pièce : l'Index.

Chaque affirmation porte sa preuve :

- **[code]** : lu dans la source.
- **[essai]** : exécuté ici, avec le vrai code et un remplaçant de Firebase.
- **[projet]** : constaté par une revue antérieure du dépôt, non refait.
- **[hypothèse]** : à vérifier sur votre collection.

Rien n'a été essayé avec votre compte, votre téléphone ou votre collection réelle. L'émulateur de Google était inaccessible depuis l'environnement de travail.

## 1. État réel du produit

L'application est riche, soignée et peu éprouvée.

| Mesure | Valeur |
| --- | --- |
| Écrans avec leur adresse | 18 avant, 19 avec l'Index |
| Styles et ambiances | 3 et 8 |
| Tests avant l'audit | 644, tous réussis |
| Vérifications de terrain confirmées | 18, contre 124 ouvertes (`docs/verifications.md`) |
| Documentation du dépôt | environ 100 000 mots |

**Ce qui fonctionne et doit rester :**

- **La provenance par champ.** `js/evidence.js` distingue déjà confirmé, une seule source, déduit, en désaccord et corrigé par vous [code]. Peu d'outils personnels vont aussi loin.
- **Une raison par proposition.** Dériver, les expéditions et l'Entretien disent pourquoi. Le hasard est annoncé comme tel.
- **Aucune donnée inventée.** Ni date devinée, ni estimation sans annonce sourcée.
- **Le style Cabinet.** Salles de couleur, titres géants, filets noirs, jaune réservé au signal : c'est une identité, pas un thème.
- **L'absence de framework.** Près de 170 modules natifs se chargent sans étape de construction. Aucun constat de l'audit ne justifie d'en changer.

**Ce que la documentation annonçait à tort :**

| Annonce | Réalité dans le code 1.109.0 |
| --- | --- |
| Lecture et écriture hors ligne sans souci | Chaque enregistrement récrivait la fiche entière : un appareil en retard effaçait le travail d'un autre [essai] |
| « Annuler » presque partout | Prêter et marquer comme rendu ne s'annulaient pas [code] |
| README en version 1.105.0 | L'application était en 1.109.0 |
| Recherche de fond unique | Unique par navigateur ; deux appareils faisaient le même travail [code] |

## 2. Diagnostic stratégique

**Le risque n'est pas le manque de fonctions, c'est leur voisinage.** Sept outils servent à redécouvrir sa collection : Archipel, marées, Dériver, expéditions, « Et maintenant ? », carte culturelle, trophées. Chacun est honnête, mais aucun ne mène au suivant.

Trois causes l'expliquent.

1. **Les noms n'étaient pas des lieux.** Toucher « William Gibson » lançait une recherche de texte. On retrouvait des volumes, jamais ce qu'il y avait fait ni avec qui.
2. **Le genre porte trop de choses.** Il décide de la catégorie, de l'île et du filtre, alors que les catalogues le donnent mal pour les BD et les jeux de rôle [projet].
3. **Les sessions s'enchaînent plus vite que l'usage.** Une quarantaine de sessions n'ont aucune vérification confirmée. La vitesse de développement est devenue la première source de fragilité.

## 3. Diagnostic UX et ergonomique

Les parcours principaux sont bons. Les ruptures se trouvent aux jointures.

| Parcours | Constat | Suite |
| --- | --- | --- |
| Ajouter, scanner | Solide : file unique, rien ne se perd, l'incertain est nommé | Ne pas y toucher sans retour de terrain |
| Retrouver un objet | Bon ; un traducteur ou un illustrateur restait introuvable | **Corrigé** |
| Corriger une notice | Complet ; un formulaire ouvert écrasait les changements d'un autre appareil | **Corrigé** |
| Consulter une série | L'écran s'ouvrait sur une liste administrative de tomes manquants | **Corrigé** |
| Revenir d'une fiche ouverte depuis un autre écran | Retour laissait d'abord sur la Collection, sans raison visible | **Corrigé** : un seul geste ramène d'où l'on vient |
| Prêter | Ni le prêt ni le retour ne s'annulaient | **Corrigé** |
| Enregistrer une partie | Bon, mais replié deux fois (« À la table », puis « Noter une partie ») | Lot 6 |
| Constituer un florilège | Exige de connaître la sélection multiple ; l'écran vide n'est qu'un formulaire | Amorcé : un nom devient un florilège |
| Bibliothèque familiale, restauration | Lus dans le code, non joués à plusieurs comptes | Terrain |

**À plusieurs milliers de volumes**, l'écran Séries mettait 4,3 secondes à s'ouvrir sur 3 000 volumes d'essai. Après correction, il s'est affiché en 0,2 à 0,7 seconde selon les passages [essai, ordinateur].

## 4. Diagnostic de direction artistique

**Le Cabinet est la référence ; les deux autres styles vivent encore en partie de ses restes.**

- **Cabinet : fort.** Il échappe déjà au « design d'IA » : ni ombre, ni dégradé, ni carte flottante. Sa faiblesse est l'inégalité entre écrans. Collection, Bilan, Gammes et Récit sont composés. Cercle, Florilèges vides et Entretien restent des formulaires sous un grand titre.
- **Rayonnage : une bonne idée à moitié tenue.** Le meuble peint et « Sur la table » existent. Hors de la Collection, le style redevient une page neutre.
- **Classique : le plus générique.** Mêmes structures, lettres plus fines. Il lui manque un principe de composition, pas une palette.

**Écrans interchangeables avant l'audit :** l'index des Séries et celui des Gammes partageaient le même gabarit, un titre et une liste de noms, sans montrer un seul ouvrage.

### Références retenues

| Référence | À retenir | Pour Xlibris | À ne pas reproduire |
| --- | --- | --- | --- |
| [« Interfaces généreuses », M. Whitelaw](https://digitalhumanities.org/dhq/vol/9/1/000205/000205.html) | Montrer avant de demander ; donner l'ampleur et les liens d'un fonds | Un écran s'ouvre sur des ouvrages, jamais sur un champ vide | La visualisation qui ne mène à rien |
| [Bibliothèque Warburg](https://warburg.libguides.com/cssmenutest) | La « loi du bon voisin » : un livre éclaire ceux qui l'entourent | La raison d'un voisinage est toujours dite | Un classement que seul son auteur comprend |
| [Cooper Hewitt](https://labs.cooperhewitt.org/2012/online-collection-alpha/) | Une adresse durable pour chaque chose, personnes comprises | Un nom est un lieu : c'est l'Index | Le hasard comme seule porte d'entrée |
| [Rijksmuseum](https://www.museumnext.com/article/inside-the-infinite-rijksmuseum-how-one-museum-is-rethinking-digital-collections/) | Les données liées pour tous ; l'exploration par IA tenue à part | Les liens viennent des notices, pas d'un algorithme | La recherche opaque ; le plein écran sans fin |
| L'index de fin d'ouvrage | Des noms, des rôles, des renvois ; rien d'autre | Composition de l'écran Index | Le nuage de mots |

Ces sites ont été étudiés par leurs textes et des articles, non par une analyse visuelle de leurs pages. Une séance de relevé graphique reste utile avant le lot 5.

## 5. Diagnostic documentaire

**Le catalogue recevait des rôles et les jetait.** Les notices de la BnF et du Sudoc disent qui a traduit, illustré ou préfacé. `js/sources/unimarc.js` ne gardait que l'auteur, l'illustrateur et le scénariste, réunis dans une seule liste sans rôle [code]. Traducteur, préfacier et auteur adapté disparaissaient.

Pour un collectionneur francophone de jeux de rôle et d'imaginaire, c'est une perte réelle : les traducteurs y relient des dizaines d'ouvrages.

**Notions qui se chevauchent :**

| Notion | Question à laquelle elle répond | Règle |
| --- | --- | --- |
| Catégorie | Quelle sorte d'objet ? | Une seule ; décide de la salle |
| Forme | Quel type de texte ? (roman, essai, nouvelles) | Livres seulement |
| Genre | Quelle tradition ? (policier, fantasy) | Un seul, facultatif, jamais structurant |
| Styles | Quels motifs ? | Plusieurs ; ils relient |
| Univers | Quel monde fictif ? | Traverse les supports |
| Série | Quelle suite numérotée ? | Un numéro, donc des manques possibles |
| Gamme | Quelle ligne de jeu ? | Sans numéro : jamais de « manque » sans liste sourcée |
| Collection d'éditeur | Quel habillage éditorial ? | Appartient à l'édition, pas à l'œuvre |
| Édition, pressage | Quelle version matérielle ? | Même champ, deux mots selon la catégorie |
| Support | Sur quoi ? | Cumulable |

## 6. Diagnostic technique

### Le défaut le plus grave : des pertes silencieuses

Le scénario tient en quatre étapes. Il a été reproduit avec le vrai `js/store.js` de la version 1.109.0 [essai].

1. Le téléphone est hors ligne. Un emplacement y est noté sur une fiche.
2. L'ordinateur enregistre le prêt du même livre à Julien.
3. Le téléphone retrouve le réseau.
4. **Le prêt a disparu. Aucun message ne le dit.**

Une partie de jeu de rôle et un avis se perdaient de la même façon. Sur les 16 essais de synchronisation écrits pour ce lot, **13 échouent sur l'ancienne version**. Trois de ces échecs portent sur des fonctions nouvelles ou sur l'économie d'écritures ; les autres montrent une perte, un écrasement ou un état incohérent.

### Autres constats

- **La recherche de fond** se protégeait entre onglets (`navigator.locks`), pas entre appareils [code].
- **Quatre fichiers concentrent les responsabilités.** `store.js` compte 1 761 lignes, `collection.js` 1 607, `scan.js` 1 464, `record.js` 1 428. Le lot livré a alourdi `store.js` de 192 lignes : la logique est dans des modules purs, le branchement reste à sortir.
- **Les tests nombreux couvraient des fonctions pures**, pas des situations. Aucun ne chargeait le magasin ni n'ouvrait l'application.
- **Les règles Firestore** sont testées par un interprète maison, faute d'émulateur. La version 9 a été publiée par l’utilisateur le 2026-12-28.

## 7. Vision cible

**Xlibris est le catalogue raisonné d'une vie culturelle.** Un catalogue raisonné n'est pas une base : il établit ce que l'on a, dans quelle version, d'où vient chaque information, et ce qui relie les œuvres.

Quatre promesses, dans cet ordre :

1. **Sûr.** Ce qui est noté reste noté, sur tous les appareils.
2. **Exact.** Chaque information dit son origine et son degré de certitude.
3. **Relié.** Tout nom, toute série, tout univers mène quelque part.
4. **Habité.** Les lectures, les parties et les prêts font partie de l'objet.

Ce que Xlibris refuse d'être : un réseau social, un moteur de recommandation, un tableau de bord.

## 8. Navigation et organisation

**Les quatre dimensions ne deviennent pas quatre menus.** Elles se répartissent entre quatre verbes, déjà présents, et un tissu transversal.

| Dimension | Où elle vit | Ce qui change |
| --- | --- | --- |
| Collection | Onglet Collection, puis l'Index, les séries et les gammes | Chaque nom d'une fiche y mène |
| Catalogage | Scanner et Entretien | L'Entretien accueille les versions en conflit |
| Cabinet personnel | La fiche, le Bilan, le Récit | Le Bilan devient la porte de l'année |
| Partage | Le menu, « Vos proches » | Cercle, famille et vitrine réunis (lot 7) |

**Le tissu :** fiche → nom → autre fiche → série → univers. Aucun de ces pas ne demande de revenir à un menu.

La barre à quatre entrées est conservée. L'Index prend une ligne du menu et répond dans la recherche : taper « bonnefoy » propose sa page.

## 9. Principes de design et d'interaction

**Six règles communes :**

1. **Un écran s'ouvre sur des objets**, jamais sur un formulaire ni sur une tâche.
2. **Une composition par nature de contenu.** Un index est en colonnes, une chronologie est une frise, une série est un rang de tomes.
3. **La largeur a un sens.** Une série longue fait une longue étagère, une catégorie nombreuse un large aplat.
4. **Le vide informe.** Un tome absent garde sa place, numérotée.
5. **Le mouvement explique un changement d'état**, en moins d'une demi-seconde, et s'efface si le système le demande.
6. **Tout geste s'annule, et n'annule que lui-même.**

**Trois directions artistiques, pas trois palettes :**

| | Cabinet | Rayonnage | Classique |
| --- | --- | --- | --- |
| Idée | L'exposition | Le meuble | Le livre |
| Composition | Bandes d'un bord à l'autre, échelle d'affiche | Niches, tablettes, tiroirs | Page centrée, marges, colonnes de texte |
| Lettres | Piazzolla très grasse, Instrument Sans | Literata, Source Sans 3 | Cormorant Garamond, Inter |
| Couleur | Une salle par famille, jaune pour signaler | Bois peint, étiquettes claires | Papier, encre, un seul accent |
| Images | Accrochées en pied, à l'échelle | Posées sur la tablette | Vignettes dans le texte |
| Espacement | Contrasté : serré dans le titre, large autour | Régulier, au pas du meuble | Ample, au rythme de la ligne |
| Index | Lettres géantes, filets noirs | Fichier à tiroirs étiquetés | Index de fin de volume |
| Fait (S133 à S137) | Collection, fiche, Entretien | Meuble bord à bord, fiche sur la table, chariot | Page, Catalogue, page de titre, épreuves |
| À construire | Cercle, Florilèges | Bilan en vitrine | Index de fin de volume |

![Index, style Cabinet](images/index-cabinet.jpg)

![Index, styles Rayonnage et Classique](images/index-rayonnage-classique.jpg)

## 10. Modèle documentaire cible

**Un socle commun, des extensions par catégorie, et des noms de premier rang.** Le modèle s'inspire des quatre niveaux de l'[IFLA LRM](https://data.bnf.fr/semanticweb) (œuvre, expression, manifestation, item) sans en imposer la structure : trois documents par livre seraient trop lourds pour une bibliothèque familiale.

| Niveau | Champs | État |
| --- | --- | --- |
| Œuvre | titre, titre original, genre, styles, univers, série | En place |
| **Contribution** | nom et rôle | **Livré** |
| Édition | éditeur, collection, année, pages, identifiants, couverture | En place |
| Exemplaire | possession, supports, état, emplacement, prêts | En place |
| Vécu | lectures, parties, écoutes, avis, passages | En place, personnel |

**Extensions :** jeu de rôle (gamme, système, type d'ouvrage, parties) ; disque (label, pressage, écoutes) ; bande dessinée (série, scénario et dessin distincts) ; film (réalisation, support) ; jeu (joueurs, durée, mécanismes).

**Règles des contributions**, écrites dans `js/roles.js` :

- Seize rôles. Quinze viennent des [codes de fonction UNIMARC](https://multimedia-ext.bnf.fr/unimarcb_trad/BAnnCparcodes-6-2011.pdf) publiés par la BnF ; « artiste », pour les disques, est propre à Xlibris.
- La liste des auteurs reste la liste courte et l'emporte toujours : une correction à la main n'est jamais défaite.
- Une fiche ancienne reste valable. Sans contribution, l'auteur garde le rôle habituel de sa catégorie.
- Deux écritures proches sont **proposées** à la réunion, jamais fusionnées d'office.

**Conséquences :**

- **Recherche** : un traducteur se trouve dans la Collection, pas dans Vérifier. En boutique, un nom de traducteur ne doit pas faire croire qu'un livre est possédé.
- **Imports et exports** : la sauvegarde JSON porte les contributions ; le CSV n'en a pas encore.
- **Migration** : aucune fiche n'est récrite. « Comparer aux sources » ajoute les rôles, une seule fois par fiche.

**Étape suivante :** une clé d'œuvre calculée, pour relier deux éditions du même texte, puis les identifiants d'autorité de la BnF pour les homonymes.

## 11. Architecture technique cible

**Conserver** : modules natifs, Firestore, GitHub Pages, aucune étape de construction.

### Écrire sans rien perdre (livré)

| Situation | Résultat |
| --- | --- |
| Champs différents modifiés sur deux appareils | Les deux restent |
| Même liste (prêts, étiquettes, provenance, parties) | Les ajouts des deux côtés sont gardés, les retraits aussi |
| Même champ, deux valeurs | La plus récente s'affiche ; l'autre attend sur la fiche et dans l'Entretien |
| Volume supprimé ailleurs, modifié ici | Il revient entier |
| « Annuler » après un geste d'un autre appareil | Seul le geste d'ici est défait |

Chaque geste laisse une révision qui dit ce qu'il avait vu. L'ordre ne dépend donc pas de l'heure des appareils. Deux appareils qui réunissent les mêmes branches écrivent la même chose : l'opération est idempotente. Huit révisions sont gardées par fiche, hors des sauvegardes.

![Deux versions d'une fiche](images/deux-versions.jpg)

### Chercher une seule fois (livré)

Une réservation de deux minutes, renouvelée toutes les 45 secondes, désigne l'appareil qui interroge les catalogues. Elle expire seule et résiste à une horloge déréglée.

### À faire

- **Sortir de `store.js`** le cercle, les demandes et les vitrines, chacun avec sa propre écoute.
- **Sortir de `collection.js`** la barre de recherche et les gestes tactiles.
- **Éprouver les règles** sur l'émulateur de Google, depuis un poste qui peut le télécharger. Java n'est nécessaire que là.
- **Versionner le format** : la sauvegarde porte une version, la fiche non.

### Limites connues

- Une modification hors ligne se perd si le volume a été supprimé ailleurs **et** que l'application est redémarrée avant le retour du réseau.
- Un appareil resté en 1.109 récrit encore les fiches entières. **Tous doivent être mis à jour.**
- Les photos de couverture gardent la règle du dernier arrivé.

## 12. Scénarios comparés

| | A. Évolution progressive | B. Refonte par le tissu | C. Rupture |
| --- | --- | --- | --- |
| Contenu | Corriger, uniformiser, documenter | Fiabilité, rôles, Index, puis recomposition écran par écran | Œuvre, édition et exemplaire séparés ; nouveau magasin local |
| Avantage | Risque faible | Chaque lot sert seul et renforce les autres | Modèle exact ; indépendance de Firebase |
| Coût | Faible | Moyen, étalé | Élevé, avec migration totale |
| Risque | La juxtaposition demeure | Discipline nécessaire pour retirer autant qu'ajouter | Perte de données, longue période sans usage |
| Retour en arrière | Immédiat | Par lot | Difficile |

**Recommandation : le scénario B.** Le scénario A laisse intacte la cause du morcellement. Le scénario C paie très cher une exactitude que des contributions et une clé d'œuvre apportent en grande partie. Il redeviendrait raisonnable si Firestore devenait une contrainte.

## 13. Feuille de route

| Lot | Contenu | Nature | Dépend de | Réussi quand |
| --- | --- | --- | --- | --- |
| **1. Écritures fusionnées** | Révisions, conflits visibles | Fiabilité | — | **Livré** |
| **2. Recherche réservée** | Un appareil à la fois | Fiabilité | — | **Livré** |
| **3. Rôles et Index** | Contributions, pages de noms, Séries | Structure | — | **Livré** |
| **4. Terrain** | Huit parcours de `docs/parcours-terrain.md`, dont deux appareils réels | Fiabilité | 1 | Chaque parcours est confirmé ou corrigé |
| **5. Trois vraies directions** | Cercle, Florilèges, Entretien au Cabinet ; grille du Classique ; fiche du Rayonnage | Structure | 4 | On reconnaît le style sans voir les couleurs |
| **6. Fiche par nature** | Ordre et blocs propres à chaque catégorie ; partie notée en un geste | Structure | 3 | **Livré** (S162) |
| **7. Redécouvrir, une seule porte** | Réunir expéditions et « Et maintenant ? » ; carte culturelle ouverte sur l'Index | Structure | 3 | Première moitié **livrée** (S162) ; reste la carte culturelle |
| **8. Clé d'œuvre** | Relier les éditions d'un même texte | Structure | 3 | **Livré** (S162) ; dans le doute, la question reste posée |
| **9. Découpage du magasin** | Cercle, demandes et vitrines sortis de `store.js` | Fiabilité | 4 | **Livré** (S162) |
| **10. Finitions** | Rôles dans le CSV, impression de l'Index | Finition | 3 | CSV **livré** (S162) ; reste l'impression |

Les lots 5, 6 et 8 peuvent se faire dans n'importe quel ordre. **Le lot 4 passe avant tous les autres.**

### Fonctions à garder, revoir ou réunir

| Fonction | Avis | Raison |
| --- | --- | --- |
| Scanner, Vérifier, Entretien | Garder | Cœur de l'usage |
| Archipel, Dériver | Garder | Singuliers ; la raison est toujours dite |
| Expéditions et « Et maintenant ? » | Réunir | Deux systèmes de propositions dans un même panneau |
| Carte culturelle | Revoir | L'Index répond mieux à « qui avec qui » ; elle garde la vue d'ensemble |
| Marées, arrivées | Revoir après usage | Peu à montrer tant que tout a été catalogué le même mois [projet] |
| Trophées | Garder discrets | Demandés, sans score |
| Ex-libris, étiquettes, récit | Garder | Rares et précieux : la singularité de l'application |
| Relevé des trophées | Retirer un jour | Outil de réglage, plus d'usage courant |

Trois de ces avis contredisent des décisions prises en décembre (carte, marées, relevé). Ils restent à votre arbitrage : **rien n'a été retiré**.

## 14. Premières évolutions et résultats des tests

### Livré en 1.110.0

- **Fusion des modifications** entre appareils, pour les fiches, les lectures, les réglages et les florilèges.
- **Choix entre deux versions**, sur la fiche et dans l'Entretien.
- **Recherche de fond réservée** à un appareil.
- **Contributions avec rôle**, lues à la BnF et au Sudoc, modifiables à la main.
- **L'Index** et la page de chaque nom, dans les trois styles.
- **Séries recomposées** : chacune montre ses tomes, les absents gardent leur place.
- **Prêt et retour annulables**, retour direct à l'écran d'origine.

![Page d'un nom, style Cabinet](images/nom-cabinet.jpg)

![Index, page de nom et Séries sur téléphone](images/telephone.jpg)

### Résultats

| Contrôle | Résultat |
| --- | --- |
| Tests du dépôt | 673 réussis sur 673, dont 29 nouveaux |
| Synchronisation, 2 et 3 appareils | 16 sur 16 ; l'ancienne version en réussissait 3 |
| Parcours dans Chrome | 12 sur 12 |
| 18 adresses ouvertes à 375 px, dans 3 styles | Aucune erreur, aucun débordement |
| Collection de 3 000 volumes | Index 0,1 à 0,2 s ; page de nom 0,1 s ; recherche 0,2 s |
| Rôles dans les notices d'exemple de la BnF | 14 notices sur 14 |
| Écritures par le vrai SDK Firebase 13.5.1, hors ligne | Acceptées et appliquées |

### Non vérifié

- Le serveur Firestore réel, les règles publiées, deux vrais appareils.
- La reprise d'écritures en attente après un redémarrage.
- Un vrai téléphone, un lecteur d'écran, le scan.
- Les réponses en direct de la BnF et du Sudoc depuis cette version.
- La justesse des rapprochements de noms sur votre collection.

### Mise en service

1. Faire une sauvegarde depuis les Réglages.
2. Appliquer la version 1.110.0. Aucune règle Firestore ne change et aucune fiche n'est récrite.
3. Ouvrir l'application sur **tous** les appareils pour les mettre à jour.
4. Jouer le parcours 2 de `docs/parcours-terrain.md` : une fiche modifiée hors ligne sur un appareil, puis sur l'autre.
5. Depuis l'Entretien, lancer « Comparer aux sources » pour peupler l'Index.

**Retour en arrière :** annuler la fusion Git suffit. Les champs ajoutés sont facultatifs et l'ancienne version les ignore.

> Relu et fusionné le 2026-12-28 en 1.112.0 (S136 dans `ROADMAP.md`) : les nombres de tests ci-dessus sont ceux de la 1.110.0, jamais publiée seule.

## Addendum du 28 décembre 2026 (version 1.111.0)

Une relecture extérieure a porté sur ce document. Ce qui en est retenu, et ce qui ne l'est pas.

| Remarque | Suite |
| --- | --- |
| Distinguer les homonymes par un numéro d'autorité | **Fait** (S132) avec les numéros que les notices donnaient déjà : ISNI, BnF, IdRef. VIAF et Wikidata attendent un cas que ces trois-là ne règlent pas. |
| La clé d'œuvre ne doit pas être calculée du titre et de l'auteur | Retenu. Elle partira d'un lien dit par une notice ou confirmé à la main ; le calcul ne fait que proposer. |
| Relations entre œuvres (suite, adaptation) | Après la clé d'œuvre, et seulement celles qu'une notice énonce ou que l'utilisateur écrit. « Inspiration » est écartée : aucune source ne la donne. |
| Direction artistique trop prudente | Retenu. Neuf écrans dessinés, trois par style, avant tout code. |
| Composer ses espaces | Le Florilège le fait déjà, mais reste caché : l'accrocher en tête de la Collection plutôt que créer un nouvel outil. |
| Mémoire culturelle | Notes, prêts, parties et dates existent, dispersés. Les réunir sur la fiche, avant d'ajouter un champ. |
| Ralentir les nouveautés jusqu'au terrain | Retenu : aucun lot visible avant les parcours 2a à 2c. |

Constat nouveau : la zone 215 des notices donne la hauteur du livre (18 champs sur 27 dans les échantillons). Elle est désormais gardée, et permettra de dessiner les volumes à leur vraie taille.
