# Brief : le Récit de la bibliothèque

**État : codé en entier le 28 décembre 2026 (1.117.0, S141 à S146).** Conçu avec l'utilisateur le même jour. Ce texte garde le raisonnement ; là où il diffère du code, le code et `ROADMAP.md` font foi : l'écran s'appelle « Colophon » (ex-Bilan), le Scanner « Ajouter », le choix à l'ajout « Déjà sur l'étagère » ou « Vient d'arriver » ; un seul SVG pour tout l'arbre, car les fils traversent les années ; pas de moment « 500e volume », que le trophée du catalogue porte déjà. Reste à faire : régler les seuils sur le relevé.

**Maquette retenue : `docs/maquettes/recit-approches.html`**, style Cabinet, ordinateur et téléphone (bibliothèque, noms et dates inventés). `?v=c` : la version choisie par l'utilisateur, après huit ans ; `?v=d` : la même au premier jour ; `?v=a` et `?v=b` : les deux approches comparées, gardées pour mémoire. Elle remplace `Recit.png` et `RecitTelephone.png`, maquettes de départ, qui ne sont pas dans le dépôt.

À lire avant de coder : `CLAUDE.md`, `BRIEF.md`, puis `js/hands.js`, `js/chronicle.js`, `js/trophies.js`, `js/tide.js`, `js/revision.js` et `js/ui/stats.js`.

## 1. L'idée

Le Bilan raconte aujourd'hui une année. Il doit raconter la vie de la bibliothèque, d'un seul tenant.

L'unité n'est pas l'événement mais le **fil** : quelque chose s'ouvre, dure, se referme. « Malpertuis, lu » est une ligne de journal ; « Malpertuis, lu après sept ans sur l'étagère » est une histoire.

L'image est un arbre qui pousse vers le haut. Aujourd'hui est en haut, les débuts sont en bas. Les fils quittent le tronc quand ils s'ouvrent et y reviennent quand ils se referment.

**À gauche du tronc, ce que la bibliothèque est ; à droite, ce qu'on vit avec elle.** À gauche, une bande par salle, large selon son nombre de volumes : l'évolution se voit en un clin d'œil. À droite, les fils. Au pied, un sol fait d'un dos par volume arrivé sans date. L'utilisateur a choisi le dessin des fils (B) et l'évolution du volume (A), le 28 décembre 2026.

De l'arbre de compétences, on garde le déploiement, pas les cases à débloquer : **seules les branches réellement prises apparaissent**.

### Le point de départ réel

L'application date du 19 décembre 2026 et presque toute la collection a été saisie ce mois-là. Les dates d'achat sont rares, les lectures datées sont de 2026. Sans date ajoutée à la main, aucun fil ne peut atteindre 3 mois avant fin mars 2027, ni un an avant décembre 2027.

La version C montre huit ans de vie : c'est l'horizon. **L'écran doit être juste et beau avec trois faits** : au premier jour (`?v=d`), le sol porte l'image, juste sous une pousse courte (environ 1 100 px de haut en tout, sur ordinateur).

## 2. Règles

1. **Rien n'est inventé.** Chaque phrase se déduit de dates présentes dans les fiches. L'année d'édition n'est jamais une date d'arrivée. Une date approximative se dit « vers 2008 », une borne se dit « depuis au moins ».
2. **Aucun reproche.** Un livre acheté et pas encore lu n'est pas affiché comme un fil ouvert : ce serait dessiner la pile à lire. Son fil apparaît entier le jour où il se referme. Même règle pour un souhait et pour une série incomplète.
3. **Quatre sortes de fils ouverts seulement :** lecture en cours, prêt non rendu, emprunt à rendre, commande attendue. Ni « en retard », ni compte à rebours.
4. **Peu de choses en grand.** Un fait ordinaire n'est pas raconté : il se lit dans la largeur des bandes et en ouvrant l'année. Un volume souhaité, commandé, endormi puis lu ne donne qu'**un** fait en grand : le plus long.
5. **Pas de nouvelle saisie obligatoire.**
6. **Des tiers sont nommés** (prêts, cadeaux). Le Récit reste personnel : ni vitrine, ni florilège, ni cercle.
7. **Dire ce qu'on ignore.** Avec des volumes sans date, le premier ou le centième arrivé est inconnaissable : on dit « première lecture notée », pas « première lecture ».

## 3. Les fils

| Fil | S'ouvre | Se referme | Raconté en grand à partir de |
|---|---|---|---|
| Sommeil | arrivée ou borne (§ 4) | première lecture terminée | 1 an |
| Lecture | `lecture.debut` | `lecture.fin`, y compris `passees` | 3 mois |
| Prêt | `prets[].depuis` | `prets[].rendu` | 3 mois |
| Souhait | `dates.ajout`, si antérieur à `manuel.dateAchat` | `manuel.dateAchat` | 6 mois |
| Commande | `commande.commandeLe` | `commande.recu` | 3 mois |
| Série | arrivée du premier tome | arrivée du tome qui la complète, si le total est dit | 3 tomes |
| Campagne | première partie (`jdr.parties`) d'un volume | la plus récente ; jamais dite « finie » | 3 parties |

S'y ajoutent des **moments**, sans durée : première lecture notée, première partie notée, trophée daté, étiquette ex-libris apposée, et les seuils de 500 ou 1 000 volumes franchis après la saisie.

**Ces seuils sont des hypothèses.** Ils se règlent sur la vraie collection (lot 1).

### Pièges relevés dans le code

- **Relecture.** Un livre lu autrefois, sans date, puis relu porte une lecture passée `fin: null`. Pas de sommeil s'il existe une lecture sans date, ou une lecture antérieure à l'arrivée.
- **Lectures datées du catalogage.** `doubtfulReadings` les repère déjà pour le Bilan : hors du Récit tant qu'elles ne sont pas vérifiées.
- **Souhait.** `markBought` efface `souhait`, `commande` et `emprunt`. Un souhait acheté ne se reconnaît qu'à l'écart entre `dates.ajout` et `dateAchat`. Deux imitations possibles : un emprunt acheté ensuite (reconnaissable à `emprunts[]`) et une date d'achat saisie après coup. À mesurer au lot 1.
- **Commande.** Un volume arrivé d'une commande reçoit `dateAchat = commandeLe` s'il n'en avait pas : pour l'arrivée, `commande.recu` passe avant.
- **Série.** La durée n'est dite que si l'arrivée du premier tome est connue. Sinon : « au complet », sans durée.
- **Campagne.** Les parties sont notées par volume : une campagne jouée sur deux livres donnerait deux fils. Son trait ne doit pas dire « fermé » (§ 6).
- **Trophées.** Seul le dernier palier est enregistré, avec sa date : le deuxième palier efface la date du premier. À corriger tôt, car ce qui est effacé est perdu. `cleanTrophies` retire les champs qu'il ne connaît pas : un appareil pas à jour effacerait ces dates.
- **`yearChronicle`** ne traite qu'une année. Ne pas l'appeler en boucle : partir d'une liste unique de faits datés, dont le récit mois par mois pourra se servir ensuite.

## 4. Le passé

**Date d'arrivée d'un volume**, dans cet ordre : `commande.recu`, `manuel.dateAchat`, `mains[].date` (offert, occasion, hérité ; à trancher s'il y en a plusieurs), `manuel.arrivee` (nouveau).

**`dates.ajout` n'est jamais une arrivée.** `catalogueBurst` (`js/tide.js`) ne suffit pas à l'écarter : la fonction ne retient qu'un seul mois, et n'en retient plus aucun dès que les autres dates sont majoritaires.

**C'est une borne**, pour un volume possédé dès sa saisie : « sur l'étagère depuis **au moins** décembre 2026 ».

- Un volume entré comme souhait puis passé en possédé sans date (action groupée, ou « Modifier ») n'était pas sur l'étagère à sa saisie. Rien ne le distingue aujourd'hui de façon sûre.
- Piste : noter sans rien demander le jour où un volume devient possédé. Pour les cas passés, dans le doute, ne rien dire.

Un volume sans arrivée connue rejoint **le sol**, au pied de l'arbre : un dos, compté, jamais daté. Le sol s'intitule « arrivés sans date », pas « avant le catalogue » : un livre neuf ajouté sans date d'achat s'y trouve aussi.

**Largeur des bandes**, à une date : les volumes du sol, plus les arrivées datées jusque-là, moins les départs.

- Un vieux livre saisi en janvier rejoint donc le sol : il n'imite pas une croissance.
- Un livre neuf ajouté au Scanner n'a pas de date d'achat, sauf si on la saisit : il rejoint aussi le sol, et **les bandes ne s'élargiraient presque jamais**. D'où le choix ci-dessous.

**Champ proposé : `manuel.arrivee`**, aussi précis que ce qu'on sait : `'AAAA'` ou `'AAAA-MM'` pour un souvenir (« vers 2008 »), `'AAAA-MM-JJ'` pour un livre qui vient d'arriver. Ne pas assouplir `dateAchat` : plusieurs calculs et le champ de saisie supposent un jour exact.

### Au Scanner : « Déjà chez moi » ou « Vient d'arriver »

Principe décidé avec l'utilisateur le 28 décembre 2026 ; les détails ci-dessous sont des propositions. Un choix à deux positions, **gardé d'un livre à l'autre** : on le règle une fois en rentrant de la librairie, rien ne se saisit livre par livre.

- **« Vient d'arriver »** écrit `manuel.arrivee` au jour de l'ajout. Pas `dateAchat` : un livre offert n'est pas un achat, et le Bilan le compterait parmi les achats sans prix.
- **« Déjà chez moi »** n'écrit rien : le volume rejoint le sol. C'est la position de départ, car mieux vaut une arrivée sans date qu'une fausse.
- **Seulement pour un volume possédé.** Souhait, emprunt et commande ont déjà leurs dates.
- **En rafale et hors ligne**, le jour retenu est celui du scan, pas celui où la file est traitée. L'entrée de la file garde déjà le jour (`ajoute`, `js/burst.js`) ; elle devra garder aussi le choix.
- **Le risque : l'oublier** sur « Vient d'arriver » en reprenant le catalogage. Proposition : la position se garde pour la journée, puis revient à « Déjà chez moi ». Le message d'ajout dit « Arrivé aujourd'hui », et « Annuler » défait l'ajout comme aujourd'hui.
- **Libellé à éprouver :** la carte d'emprunt a déjà un bouton « Je l'ai chez moi », proche de « Déjà chez moi ».
- **Correction :** la date d'arrivée se voit et se corrige dans « Modifier ».
- **Ailleurs :** les autres ajouts (tome manquant, gamme, import d'un tableur) n'ont pas ce choix ; ils restent sans date d'arrivée, sauf si une date d'achat est donnée.

### Raconter les débuts

**Geste : « Raconter les débuts »**, au pied de l'arbre. Choisir un volume, une année, une phrase facultative. Il devient une racine. L'offrant éventuel vient de `mains`, déjà saisissable. Trois racines suffisent à donner un passé ; ne jamais en réclamer davantage.

**La phrase est personnelle**, comme toutes les autres (§ 7). Dans `manuel`, tous les membres d'une bibliothèque partagée la liraient : l'année peut y rester, la phrase va dans l'espace personnel.

## 5. Les départs

**Indispensables à la version C :** sans eux, un livre supprimé disparaîtrait aussi du passé, et les bandes changeraient de forme après coup.

Un livre vendu ou donné se supprime, et son histoire avec lui : la suppression efface aussi ses lectures, donc abaisse les chiffres des années passées.

**Proposition :** au moment de supprimer, « Il est parti » à côté de « Supprimer une erreur ». Le départ garde un souvenir court : titre, auteur, catégorie, arrivée, départ, comment (donné, vendu, perdu), à qui, et **toutes** les lectures terminées.

**Ne pas ajouter de valeur à `possession`.** 57 fichiers la mentionnent, et certains filtrent par `!== 'wishlist'` : un livre parti y passerait pour possédé.

**Un document par départ** (`users/{uid}/departs/{id}`), pas une liste dans un document unique : deux appareils hors ligne s'y effaceraient un départ. La règle `users/{uid}/{document=**}` du dépôt le couvre ; vérifier celle qui est publiée. L'inclure dans la sauvegarde. « Annuler » rétablit la fiche et retire le souvenir. Limite à dire : en bibliothèque partagée, ce souvenir reste personnel.

## 6. L'écran

- **`#/bilan` a deux onglets, « Récit » et « Chiffres ».** « Chiffres » contient le Bilan actuel, entier : chiffres, dépenses, carte culturelle, famille. Rien n'est retiré.
- **Onglet d'ouverture :** « Chiffres » tant qu'il y a trop peu à raconter, « Récit » ensuite (seuil au § 10). `#/bilan?annee=…` ouvre toujours « Chiffres », pour que les liens existants tiennent.
- **Trois distances :** la vie entière ; une année, en touchant son nombre ; le mois, avec le récit mois par mois qui existe déjà (`#/recit`).
- **Tête de l'arbre :** « Aujourd'hui », puis les fils ouverts. Aucun fil ouvert : l'arbre commence au dernier fait. Un fil ouvert part de l'année où il a commencé ; la maquette téléphone, qui place ceux de 2026 au-dessus de « 2026 », est à reprendre.
- **Fait en grand :** une phrase, une durée, une ou plusieurs couvertures. Au plus une douzaine par année, les plus rares d'abord ; le reste se lit en ouvrant l'année.
- **Bandes des salles :** contre le tronc, vers la gauche, dans l'ordre des salles. Une salle naît à son premier volume. Le nombre de volumes est écrit sous chaque année : la largeur et la couleur ne sont jamais seules à le dire.
- **Le sol :** un dos par volume arrivé sans date, par salle, avec leur nombre. Les racines racontées y sont reliées. « Raconter les débuts » s'y trouve, sans relance ni compteur.
- **Hauteur :** elle suit les faits, pas le calendrier ; une année riche prend plus de place qu'une année calme.
- **Couleur d'un fil :** la salle du volume. Fermé : trait plein. Ouvert : pointillé. Campagne : une perle par partie. La couleur ne porte jamais seule le sens.
- **Trophées :** un nœud sur le tronc, à leur date. Ceux de la première cérémonie n'ont pas de date : réunis au pied, sans date fabriquée. L'écran Trophées reste.
- **« Dérouler depuis le début » :** l'arbre pousse des racines à aujourd'hui, en dix secondes au plus. À la demande seulement, et absent tant qu'il y a trop peu à dérouler ; un toucher montre tout ; rien si les animations sont réduites.
- **Téléphone :** trois fils de front au plus. Au-delà, le plus long garde son tracé ; les autres se disent en toutes lettres à leur fermeture.
- **Personnes sans compte :** leur récit ne contient que leurs lectures, parties et écoutes.

**Dans le code :** une vraie liste ordonnée en HTML, lisible sans le dessin ; les fils en SVG derrière, un par année, masqués aux lecteurs d'écran ; les bandes et le sol de même, leurs nombres étant dans la liste. Toutes les années restent dans la page : à cette taille de collection, les retirer gênerait la recherche et les lecteurs d'écran sans gain établi.

**Trois styles, une même structure.** Cabinet : aplats épais (version C). Rayonnage : signets de tissu le long du montant d'un meuble. Classique : arbre gravé et notes en marge. Les deux derniers restent à dessiner avant d'être codés.

## 7. La voix

Phrases courtes, au présent ou au passé composé. Un fait, une durée. Pas de superlatif, pas de félicitations.

- « Malpertuis, enfin lu. Il attendait sur l'étagère depuis sept ans. »
- « Malpertuis, enfin lu. Il était là depuis au moins décembre 2026. »
- « Les Cités obscures, au complet. Six tomes, réunis en quatre ans. »
- « Arzach part chez Julien. Il y est toujours. »

« Enfin » est réservé aux sommeils de plus d'un an.

### Vos phrases

**Décidé le 28 décembre 2026 : une phrase facultative sur n'importe quel fait**, pas seulement sur les débuts. L'application donne la date, l'utilisateur donne le sens : « Personne n'est revenu du glacier. »

Les points suivants sont des propositions :

- **Le geste :** toucher un fait, écrire, c'est tout. Aucune invite sur les faits sans phrase, aucun compteur.
- **À l'écran :** entre guillemets, sous le fait, jamais mêlée au texte de l'application, qui ne la réécrit ni ne la complète.
- **Une phrase fait exister son fait :** un fait ordinaire qui en porte une est raconté, même s'il n'atteint pas les seuils du § 3.
- **Ne pas faire réécrire.** L'application garde déjà des mots : souvenir d'une partie (`jdr.parties[].souvenir`), mot au retour d'un prêt (`prets[].mot`), avis sur une lecture (`avis.texte`), notes de lecture (`suivi.notes[]`). Le souvenir et le mot de retour se montrent tels quels ; un avis, souvent long, se propose à la reprise.
- **Personnelle,** même en bibliothèque partagée, comme le reste du Récit (règle 6).
- **Un document par phrase** (`users/{uid}/phrases/{id}`), pour la même raison que les départs : deux appareils hors ligne ne s'effacent rien. À inclure dans la sauvegarde.
- **Le lien avec le fait :** l'identifiant vient du volume, de la sorte de fait et d'un repère qui ne change pas quand on corrige une date. À étudier au lot 1 : prêts, parties et lectures n'ont pas d'identifiant à eux.
- **Ne jamais perdre une phrase.** Si son fait disparaît (date retirée, prêt annulé), elle reste, à relier ou à effacer par l'utilisateur. Un livre parti garde les siennes.

## 8. Lots

Tous codés le 28 décembre 2026. À l'origine : aucun lot ne commence sans l'accord de l'utilisateur ; les questions du § 10 ne retiennent que l'arbre (lot 4). Ensuite, une session, un commit et une version par lot. S129 à S140 sont dans un commit (1.116.0) ; relire le Scanner et le Bilan de cette version avant de commencer.

0. **Le choix du Scanner** (§ 4) : `manuel.arrivee`, « Déjà chez moi » ou « Vient d'arriver ». Avant tout le reste, car chaque livre ajouté d'ici là restera sans date. Utile seul : il ne dépend d'aucun écran du Récit.
1. **Les faits, sans écran.** `js/threads.js`, pur et testé : faits datés, fils, moments, choix de ce qui est grand. Date de chaque palier de trophée. Bouton « Relever mon récit », sur le modèle de « Relever mes trophées » : des nombres seulement, ni titre ni nom. **S'arrêter là** : l'utilisateur lit le relevé et règle les seuils.
2. **Raconter les débuts** (années de `manuel.arrivee`, racines et leur phrase). Pose le stockage des phrases (§ 7).
3. **Les départs**, avant l'arbre : chaque livre supprimé d'ici là perd son histoire.
4. **L'arbre en Cabinet**, ordinateur et téléphone, avec les onglets Récit et Chiffres, et la phrase sur n'importe quel fait, qui a besoin de l'arbre pour être touchée.
5. **Les trophées sur le tronc et le déroulé.**
6. **Rayonnage, puis Classique**, après maquettes.

Si le relevé montre un passé déjà fourni, l'arbre peut remonter en deuxième.

## 9. Vérifications attendues

- Aucun fait sans date source ; aucune année d'édition ni date de saisie prise pour une arrivée.
- Une bibliothèque saisie en un jour, ou sur plusieurs mois, ne produit pas un tronc né ces mois-là.
- Un livre ajouté sur « Déjà chez moi » n'élargit pas les bandes ; sur « Vient d'arriver », il les élargit au jour du scan, même traité plus tard.
- Un livre lu autrefois puis relu n'est jamais « enfin lu ».
- Zéro fait, un seul fait, trois faits, 3 000 volumes ; 375 px et ordinateur ; les ambiances du Cabinet.
- Le Bilan actuel est intact sous « Chiffres », et les anciens liens fonctionnent.
- Une phrase survit à la correction de la date de son fait, et à sa disparition.
- Annuler une lecture, un achat, un prêt ou un départ retire son fil.
- Deux départs notés hors ligne sur deux appareils restent tous les deux (`tests/synchro.test.mjs`).
- Temps d'affichage mesuré.

## 10. À trancher

**L'idée, avant tout code :**

1. **Le poids des couleurs.** Bandes pleines (version C), ou plus pâles pour laisser la vedette aux fils ? À juger avec de vraies couvertures ; n'empêche aucun des lots 0 à 3.
2. **Un titre donné à une année** (« L'année Schuiten »), écrit par l'utilisateur : même geste qu'une phrase, ou rien ? Peut attendre.

**Tranché le 28 décembre 2026 :** le sujet (les deux, de part et d'autre du tronc), le premier jour, le pied de l'arbre (le sol, un dos par volume), la date des arrivées à venir (le choix du Scanner, § 4) et la part de l'utilisateur (une phrase sur n'importe quel fait, § 7).

**Les réglages, plus tard :**

- Seuils, nombre de faits en grand et bascule de l'onglet d'ouverture, après le relevé.
- Départs : souvenir personnel (proposé), ou partagé avec la bibliothèque, ce qui demanderait de nouvelles règles Firestore.
