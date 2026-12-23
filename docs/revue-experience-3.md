# Revue d'expérience n° 3 — 2026-12-23 (version 1.65.0)

Fait suite à `docs/revue-ux-6.md` (1.28.0) et `docs/revue-produit-2.md` (1.55.0). Elle porte sur l'effort demandé au quotidien, pas sur de nouvelles fonctions. **Aucun fichier de l'application n'a été modifié pour l'écrire** ; ni les données ni les règles Firestore n'ont été touchées.

## Méthode

- **Code** lu à la révision `3d81a5e` : `js/ui/collection.js`, `record.js`, `scan.js`, `queue-panel.js`, `requests-banner.js`, `backup-panel.js`, `inventory.js`, `js/search.js`, `js/catalog.js`, `js/app.js`, `js/store.js`, ainsi que `BRIEF.md`, `ROADMAP.md` (S72 à S82), `docs/verifications.md` et les revues précédentes.
- **Tests existants** : `node --test tests/*.test.mjs` → 425 réussis, 0 échec.
- **Banc d'essai** (hors dépôt, dans un dossier temporaire) : une copie de la révision `3d81a5e`, avec le vrai `store.js` et **Firebase remplacé par une base en mémoire** (carte d'import). 338 volumes : les 18 du jeu fictif plus 320 générés (livres, BD, JdR avec gammes et types d'ouvrage, disques, films ; 19 wishlist, 19 attendus, 24 prêtés, 13 empruntés). Deux bibliothèques : « Maison » (propriétaire) et « Bibliothèque de Zoé » (lecteur). Les **sources réelles** ont répondu pour quatre ISBN (BnF, Sudoc, Open Library, Inventaire). Navigateur du volet de l'application, en 375 × 812 (tactile) et en 1 280 × 800.
- **Non couverts** : vrai compte, Firestore réel, vraies règles, deux comptes, téléphone réel, caméra, mode avion réel, Firefox.

Chaque constat porte l'une de ces marques :

- **[reproduit]** : joué et mesuré sur le banc. Firebase y est simulé : **cela ne vaut pas validation sur le vrai service.**
- **[code]** : visible dans le code, non joué.
- **[hyp.]** : hypothèse, à confirmer sur la vraie collection.
- **[terrain]** : demande le téléphone, deux comptes ou le vrai Firebase.

---

## 1. Diagnostic général

**L'application est riche et correcte. Ce qui coûte, c'est de savoir où aller.** Depuis S72, la recherche comprend, la fiche relie, l'Entretien propose une tâche à la fois, le Retour se comporte bien et l'annulation est partout. Les gestes un par un sont bons. Ce qui pèse, ce sont les **passages entre ces gestes**.

Trois causes reviennent dans presque tous les parcours.

1. **La Collection est devenue la porte de tout, sans hiérarchie.** Sur la ligne des raccourcis se côtoient un lien d'identité (ex-libris), le choix de la bibliothèque, sept vues filtrées, les recherches gardées, une action (« Que lire ensuite ? ») et trois écrans (Gammes, Florilèges, Cercle). Sur téléphone, cette ligne fait 3,4 largeurs d'écran **[reproduit]**. Les écrans ajoutés depuis S55 (Inventaire, Récit, Vitrine, Cercle, Florilèges) ont chacun une seule entrée, souvent cachée.
2. **La fiche range ses blocs par nature, pas selon l'état de l'objet.** Le bloc « Mon exemplaire » est toujours dans le même ordre : wishlist, cadeau, emprunt, commande, lecture, écoute, avis, puis les actions. Selon ce que l'objet attend (arriver, être rendu, être ouvert en PDF), l'action utile est donc dans la feuille ou sous le pli.
3. **L'état des données se lit mal.** La synchronisation ne s'affiche qu'en transit, jamais sous la forme « tout est envoyé ». La date de sauvegarde a deux versions. Une bibliothèque en lecture seule ressemble à la sienne. Un objet scanné mais pas encore ajouté est « absent » pour Vérifier.

Ces trois causes se corrigent sans refonte ni nouvelle fonction. Il s'agit de **déplacer** des contrôles qui existent déjà, et de **dire** des états que l'application connaît déjà.

**Ce qui tient et ne doit pas bouger** : la vérification en boutique (réponse en moins d'une seconde, toutes bibliothèques), l'annulation, la provenance et les désaccords, la file triée du Scanner (*sûr / à confirmer / à identifier*), l'Entretien en cinq minutes, les noms cliquables de la fiche, le passage d'un volume au voisin et les gestes Retour.

---

## 2. Les 15 frictions principales

Échelles : **fréquence** (quotidienne, hebdomadaire, occasionnelle) ; **gravité** (*erreur* : conduit à une décision fausse ; *détour* : gestes ou temps perdus ; *gêne* : compréhension) ; **coût** de correction (faible : moins d'une demi-journée ; moyen ; élevé).

| # | Friction | Zone | Marque | Fréq. | Gravité | Coût |
|---|---|---|---|---|---|---|
| F1 | Ligne des raccourcis surchargée et hétérogène | Collection | [reproduit] | quotidienne | détour | moyen |
| F2 | Les mots d'état (« en cours », « wishlist », « prêté ») ne trouvent rien, et l'écran propose de les ajouter | Recherche | [reproduit] | hebdo. | détour / gêne | faible |
| F3 | Aucune aide sur ce que la recherche comprend | Recherche | [code] | hebdo. | gêne | faible |
| F4 | L'action principale de la fiche est sous le pli selon l'état de l'objet | Fiche | [reproduit] | quotidienne | détour | moyen |
| F5 | Fiche d'un JdR : huit bascules et un carnet avant l'avis | Fiche | [reproduit] | hebdo. | gêne | faible |
| F6 | Après un ajout au Scanner, aucun chemin vers la ou les fiches créées | Scanner | [reproduit] | à chaque ajout | détour | faible |
| F7 | Vérifier dit « absent » pour un objet resté dans la file | Scanner | [reproduit] | occasionnelle | **erreur** | faible |
| F8 | Catégorie supposée à corriger ligne par ligne dans la file | Scanner | [code] + [reproduit] | à chaque rafale | détour | faible |
| F9 | Synchronisation : jamais « à jour », et les envois en attente sont tus hors ligne | Synchro | [code] | quotidienne | gêne / **erreur** | faible |
| F10 | Une bibliothèque en consultation ressemble à la sienne | Partage | [reproduit] | hebdo. (famille) | gêne | faible |
| F11 | Deux dates de sauvegarde contradictoires | Sauvegarde | [code] + [reproduit] | mensuelle | gêne | faible |
| F12 | Un livre emprunté à un ami n'apparaît nulle part chez l'emprunteur | Partage | [code], [terrain] | occasionnelle | **erreur** (oubli de rendre) | moyen |
| F13 | Écrans riches à une seule entrée cachée (Inventaire, Récit, Vitrine…) | Navigation | [code] | mensuelle | détour | faible (avec F1) |
| F14 | Statuts d'un jeu de société calqués sur la lecture ; « Joué » a deux sens | Cohérence | [code], [hyp.] | occasionnelle | gêne | faible |
| F15 | Documentation et procédures en décalage avec l'état réel | Docs | [code] | à chaque session | gêne | faible |

### F1 — Ligne des raccourcis surchargée et hétérogène

- **Où** : `js/ui/collection.js:253-261` (groupe « Raccourcis ») ; liens Gammes, Florilèges et Cercle à `:241-244` et `:841-853` ; constante `SHORTCUTS` à `:98-110`.
- **Mesuré** à 375 px : 11 éléments visibles, `scrollWidth` 1 104 px pour 327 px affichés, soit 3,4 largeurs d'écran. Seuls « Ex-libris », le sélecteur et « À rendre » se voient sans faire défiler. À 1 280 × 800, **24 contrôles et 324 px (40 % de la hauteur)** précèdent le premier volume.
- **Mélange** : identité (ex-libris), contexte (bibliothèque), vues filtrées (À rendre, Pile à lire, En cours, Wishlist, Attendus, Prêtés, Médiathèque, recherches gardées, étiquettes), une action (« Que lire ensuite ? ») et de la navigation (Gammes, Florilèges, Cercle).
- **Conséquence** : « Wishlist » et « Gammes » demandent un défilement horizontal à l'aveugle. Les alertes (« Attendus, 19 en retard », « Prêtés, 24 depuis plus de trois mois ») passent après « Pile à lire ».

### F2 — Les mots d'état ne trouvent rien

- **Où** : `searchableText` et `wideMatcher` (`js/search.js:18-26`, `:160-185`) ; état vide à `js/ui/collection.js:1008` ; « Garder cette recherche » à `:1161`.
- **Mesuré** sur 338 volumes : « en cours », « à lire », « pile à lire », « wishlist », « prêté », « attendu » → **0**. Le nom d'un emprunteur (« Julien », dans `prets[].a`) et une campagne (« Kickstarter », dans `commande.campagne`) → 0. Pourtant les raccourcis En cours (41), Wishlist (19) et Prêtés (24) existent. Pour « en cours », l'écran affiche « Aucun volume pour « en cours » », puis **« Chercher pour l'ajouter »** (le Scanner chercherait un ouvrage de ce titre) et **« Garder cette recherche »** pour une recherche vide.
- À l'inverse, « jdr scénario », « shadowrun supplément », « 2019 », « anglais », « -roman », « brp » et « à offrir » donnent les bons résultats : S72 tient.

### F3 — Aucune aide sur ce que la recherche comprend

- **Où** : `placeholder: 'Titre, auteur, gamme'` (`js/ui/collection.js:218`). Rien d'autre ne mentionne les abréviations, l'année, la langue, l'exclusion « -mot » ou la recherche dans les notes.
- **Conséquence [hyp.]** : ces capacités ne servent qu'à qui a lu le ROADMAP. Les recherches gardées (S72) supposent d'avoir déjà formulé une bonne recherche.

### F4 — L'action principale de la fiche est sous le pli

- **Où** : `renderRecord`, `js/ui/record.js:1204-1225` ; `orderBlock`, `:822-883`.
- **Mesuré** (feuille à mi-hauteur sur téléphone, 527 px visibles) :

| Objet | Action attendue | Position | Visible sans défiler ? |
|---|---|---|---|
| JdR possédé | Modifier, Prêter | 626 px | non |
| JdR « papier et PDF » **sans lien** | ajouter le lien | via Modifier, puis champ « Lien du PDF » du formulaire (`record-edit.js:397`) | non : environ 6 gestes |
| Commandé (campagne de 19 volumes, cas extrême du banc) | C'est arrivé | **1 224 px** | non (2,3 hauteurs) |
| Emprunté à la médiathèque | Rendu, Prolonger | 346 px | oui |
| Wishlist | Je l'ai acheté | 423 px | oui |

- La ligne d'objet dit « papier et PDF » sans proposer d'ouvrir ou de relier le PDF.

### F5 — Fiche d'un JdR : huit bascules avant l'avis

- **Où** : `readingBlock`, `js/ui/record.js:576-629` ; `RPG_STATE_LABELS`, `js/schema.js:15`.
- **Mesuré** : Lecture (À lire, En cours, Lu, Abandonné), puis « À la table » (À mener, Mené, Joué, Parcouru), puis « Noter une partie », soit 333 px entre « Mon exemplaire » et « Noter ». « Parcouru » recoupe la lecture ; « Mené » et « Joué » recoupent le carnet (qui les coche, S73). Sur une fiche en **wishlist**, la lecture et la table sont proposées aussi (588 et 672 px).
- **[hyp.]** Pour un supplément, on se sert d'une ou deux de ces cases, rarement de huit.

### F6 — Aucun chemin vers ce qui vient d'être ajouté

- **Où** : `closeCard(... 'Scannez le suivant.')`, `js/ui/scan.js:429` ; `addSure`, `js/ui/queue-panel.js:169-177`. Le lien vers la fiche existe dans Vérifier (`scan.js:158`, `queueRecordOpen`), pas après un ajout.
- **Reproduit** : ISBN 9782070612758 ajouté → « Ajouté à la bibliothèque « Maison » : Le petit prince. Scannez le suivant. » et un bandeau « Annuler », sans lien.
- **Conséquence** : pour marquer « Lu », ranger ou coller le lien d'un PDF, il faut aller dans Collection, chercher le titre et ouvrir la fiche. Après « Ajouter les 12 », les volumes sont mêlés aux autres, alors que la barre de sélection (statut, étiquettes, genre, emplacement, florilège : `js/ui/bulk-bar.js:25-32`) ferait le travail en une fois.

### F7 — Vérifier ignore la file

- **Où** : `verdictFor` et `verdictForTitle`, `js/ui/scan.js:81-117` ; seuls les volumes enregistrés sont consultés.
- **Reproduit** : 9782253004226 (Germinal), dans la file « À confirmer » → Vérifier répond « **Absent de vos bibliothèques** », « Ajouter… », « Je l'emprunte… ». Même chose par le titre.
- **Conséquence** : on scanne une pile chez soi sans tout valider, puis Vérifier en boutique annonce « absent » : **risque d'achat en double**, justement ce que l'application doit éviter (BRIEF § 1, usage 2).

### F8 — Catégorie à corriger ligne par ligne

- **Où** : `typeField`, `js/ui/queue-panel.js:121-128` ; valeur par défaut `ajoutType`, modifiée sans le dire quand on choisit une catégorie sur une carte (`js/ui/scan.js:468`).
- **Reproduit** : chaque ligne ISBN de la file porte un menu « Livre ? ». **[code]** Après avoir choisi « Livre » pour un seul volume, une rafale de 15 BD donne 15 lignes « Livre ? », à corriger une à une. Le point d'interrogation dit bien qu'il s'agit d'une supposition ; c'est la répétition qui coûte.

### F9 — L'état de synchronisation

- **Où** : `showSync`, `js/app.js:82-90`.
- **[code]** Quatre textes seulement : l'erreur, « Hors ligne : copie locale », « Envoi des modifications… », « Synchronisation… » ; sinon rien. Hors ligne, le premier test l'emporte : **les modifications en attente ne sont pas signalées**. `syncedAt` (`store.js:176`) et le champ `pending` de chaque volume (`store.js:568`) existent, mais aucun écran ne s'en sert.
- **Conséquence** : à la question « mes notes du téléphone sont-elles parties avant que je l'éteigne ? », l'écran ne sait pas répondre. Un silence peut vouloir dire « à jour » ou « pas encore chargé ».

### F10 — Bibliothèque en consultation

- **Reproduit** : après le choix de « Bibliothèque de Zoé (lecteur) », la Collection montre « Bibliothèque de Zoé … » (nom coupé, « lecteur » disparu), « Pile à lire 0 », « En cours 0 », « Wishlist 0 » et les étagères, sans dire « lecture seule ». La phrase existe, mais seulement dans la fiche (`js/ui/record.js:1203`) et dans la file du Scanner (`queue-panel.js:208`), **après** une tentative d'ajout.
- Les droits (lecteur, éditeur) ne sont expliqués que dans Réglages → Bibliothèques → Partager.

### F11 — Deux dates de sauvegarde

- **Où** : Réglages, `js/ui/backup-panel.js:68-70` (date de `localStorage`, « faite sur cet appareil ») ; rappel de la Collection, `settings.sauvegardes` (`store.js:149`, S74), commun à tous les appareils.
- **Conséquence** : sauvegardé depuis l'ordinateur, le téléphone ne rappelle plus rien, mais ses Réglages disent « n'a jamais été sauvegardée depuis cet appareil ». **Reproduit** sur le banc : les deux phrases coexistent, et le texte de Réglages ne dit pas qu'une autre sauvegarde existe.

### F12 — Emprunter à un ami, côté emprunteur

- **Où** : `answered`, `js/ui/requests-banner.js:59-63` ; « Compris » retire la ligne. « À rendre » ne compte que les emprunts à la médiathèque (`matchers.emprunt` dans `js/search.js`, `dueBorrows` dans `js/borrow.js`). Le retour se déclare depuis la fiche, dans la bibliothèque de l'ami (`requestBlock`, `record.js:335`).
- **[code]** Une fois « Compris » touché, rien dans sa propre Collection ne rappelle ce qu'on a chez soi. Pour le rendre, il faut retrouver la bibliothèque ou le cercle de l'ami, puis la fiche. **[terrain]** À vérifier avec deux comptes.

### F13 — Écrans riches à une seule entrée

- **Où** (recherche des `href`) : **Inventaire** (valeur, assurance : usage n° 4 du BRIEF) n'a qu'un lien, en bas de l'Entretien (`js/ui/inventory.js:677`) ; **Récit** : seulement depuis le Bilan ; **Vitrine** : Réglages → Famille ; **Florilèges** et **Cercle** sont cachés tant qu'on n'en a pas (`collection.js:841-853`), donc introuvables avant le premier usage, sauf par Réglages ; l'**ex-libris** se compose à deux endroits (Réglages et page de garde).
- La page de garde `#/ex-libris` montre déjà « le contenu de la bibliothèque » (S80) : c'est un sommaire qui ne dit pas son nom.

### F14 — Vocabulaire des activités

- **Où** : `STATUS_WORDS`, `js/catalog.js:141-146` ; `RPG_STATE_LABELS`, `js/schema.js:15`.
- **[code]** Un jeu de société a « À jouer, En cours, Joué, Abandonné ». « En cours » et « Abandonné » ont peu de sens pour un jeu qu'on ressort ; « Rejouer aujourd'hui » (S60) est plus juste. « Joué » désigne un statut pour un jeu de société et une case cumulable pour un JdR. Le filtre « Statut » de la Collection emploie les mots de la lecture pour tous les rayons.
- **À ne pas faire** : un modèle unique. La musique (préféré, dernière écoute), le JdR (table, carnet) et la lecture (page, passages) ont raison d'être différents. Seuls les mots qui mentent sont en cause. **[hyp.]** À confirmer sur la vraie ludothèque.

### F15 — Documentation et procédures

- `ROADMAP.md:376` : S82 dit encore « **Règles Firestore version 8 à publier** », alors que `docs/verifications.md:18` et le dernier commit les disent publiées.
- `js/store.js:1322` : le message d'erreur de la vitrine cite la « version 5 » des règles, au lieu de « les règles à jour ».
- `docs/verifications.md` : **83 points non cochés pour 18 cochés**. Le préambule mêle v8, v6, v5 et v4.
- `ROADMAP.md` n'est plus dans l'ordre : S34, S39 à S41, S54, S53, S52, S51, S50, puis S82 à S56, puis S49, S48, S55, S47… CLAUDE.md demande d'y lire « la session courante », ce qui demande une recherche.
- Nom : l'interface et le manifeste disent « Bibliothèque », le dépôt et l'adresse disent `xlibris`, et l'utilisateur dit « Xlibris ».
- `node --test tests/` échoue (1 échec, le dossier) ; seule la forme du README, `node --test tests/*.test.mjs`, passe.

### Moins prioritaires, notés pour mémoire

- Le mode du Scanner (Ajouter ou Vérifier) est un réglage mémorisé (`scan.js:242-247`) : on retrouve le dernier mode employé. Sans gravité, car un code scanné en Ajouter reste dans la file sans être ajouté ; le raccourci d'application « Vérifier » (`manifest.webmanifest`) existe.
- « Que lire ensuite ? » ne puise toujours que dans les lectures (P7 de la revue produit n° 2, laissé de côté exprès en S73).

---

## 3. Parcours actuels et parcours proposés

Comptage en gestes sur téléphone (toucher, frappe d'un champ, défilement significatif).

### Retrouver « ce que je dois rendre ou recevoir » (F1, F12)

- **Aujourd'hui** : Collection → faire défiler la ligne des raccourcis → « À rendre » (médiathèque) ; puis revenir → défiler → « Attendus » ; puis « Prêtés ». Les emprunts à un ami n'y figurent pas. **4 à 6 gestes, et une liste incomplète.**
- **Proposé** : les vues filtrées sont rangées par urgence. Les alertes (à rendre, livraisons en retard, prêts anciens) viennent en tête et ne s'affichent qu'avec un compte non nul. « À rendre » inclut les prêts acceptés par un ami, en lignes qui mènent à la fiche chez lui. **1 geste.**

### Aller vers Gammes, Florilèges, Cercle, Inventaire, Récit (F1, F13)

- **Aujourd'hui** : Gammes, Florilèges et Cercle sont au bout de la ligne des raccourcis, et seulement s'ils ont un contenu ; Inventaire passe par Entretien, défilement jusqu'en bas, puis lien ; Récit par Bilan, puis lien ; Vitrine par Réglages, Famille, puis lien.
- **Proposé** : la vignette d'ex-libris, déjà en tête, mène à la **page de garde**, qui devient le sommaire de la bibliothèque (Gammes, Florilèges, Cercle, Inventaire et valeur, Récit, Vitrine, chacun avec son compte ou « pas encore »). Ces liens quittent la ligne des raccourcis. **Aucun nouveau bouton ni niveau de navigation** : la page existe déjà. 2 gestes vers n'importe lequel de ces écrans.

### Chercher par état (F2, F3)

- **Aujourd'hui** : taper « en cours » → « Aucun volume » → bouton « Chercher pour l'ajouter » (trompeur). Il faut savoir que l'état est un raccourci.
- **Proposé** : quand un mot de la recherche correspond à une vue filtrée (« en cours », « à lire », « wishlist », « prêtés », « attendus », « à rendre ») ou à un filtre (« lu », « vu », « mené »), le résultat propose : « Volumes en cours : 41. Afficher ». La syntaxe ne change pas. « Chercher pour l'ajouter » et « Garder cette recherche » disparaissent quand le résultat est vide à cause d'un mot d'état. Le nom d'un emprunteur et celui d'une campagne entrent dans le texte cherché (données communes, déjà lisibles par qui voit la fiche ; **pas dans la copie du cercle**).
- **Aide** : champ vide et touché, une ligne d'exemples **tirés de la collection** (« scénario *Shadowrun* », « 1987 », « -roman »), qui remplissent le champ. Pas de page d'aide, pas de nouveau réglage.

### Agir sur une fiche selon son état (F4, F5)

- **Aujourd'hui** : ouvrir la fiche → défiler → chercher l'action (C'est arrivé, Ouvrir le PDF, Modifier, Prêter).
- **Proposé** : sous le titre, dans l'en-tête qui est toujours visible, **une seule ligne d'action déduite de l'état**, faite des boutons qui existent déjà, déplacés et non dupliqués :

| État | Action principale | Seconde |
|---|---|---|
| Attendu | C'est arrivé | Modifier la commande |
| Emprunté (médiathèque ou ami) | Rendu | Prolonger |
| Wishlist | Je l'ai acheté | Commandé |
| Possédé avec lien PDF | Ouvrir le PDF | Modifier |
| Possédé, support PDF sans lien | Relier le PDF (ouvre le champ seul) | Modifier |
| Prêté | Rendu (le prêt) | — |
| Autre possédé | Modifier | Prêter |

- La liste « Dans la même commande, arrivé aussi ? » passe **après** le bouton.
- **JdR** : « À la table » se replie en une ligne de résumé (« Mené · 3 parties, la dernière le 12 mars » ou « Ni mené ni joué ») ; un toucher la déplie. Rien ne change dans les données. En wishlist, la lecture et la table se replient de même.

### Scanner une pile, puis ranger (F6, F7, F8)

- **Aujourd'hui** : scanner 12 volumes → corriger « Livre ? » ligne par ligne → « Ajouter les 12 » → Collection → les retrouver un par un pour l'emplacement ou l'étiquette. Vérifier ignore les objets encore dans la file.
- **Proposé** :
  1. En tête de la file, **un seul choix** : « Catégorie supposée : Livre ? — changer pour toutes », appliqué seulement aux lignes dont la catégorie n'est pas donnée par une source. La supposition reste marquée « ? ».
  2. Après un ajout unitaire, le titre dans la ligne d'état devient un lien vers la fiche, comme dans Vérifier.
  3. Après un ajout groupé : « 12 ajoutés · **Les ranger** », qui ouvre la Collection en sélection avec ces 12 volumes cochés. La barre groupée existante fait le reste (emplacement, étiquette, statut, florilège).
  4. Vérifier consulte aussi la file : « **Scanné le 22 décembre, pas encore ajouté** » (pour un objet *sûr* ou *à confirmer*), sans rien écrire.

### Savoir si ses données sont à jour (F9, F11)

- **Aujourd'hui** : un texte qui passe, ou rien ; hors ligne, seulement « Hors ligne : copie locale ».
- **Proposé** : la même ligne `#sync` dit l'un de trois états, sans rien d'autre :
  - « À jour » (discret, avec l'heure au survol ou au toucher) ;
  - « 3 modifications à envoyer (hors ligne) », qui compte les volumes `pending` et les lectures ;
  - l'erreur, comme aujourd'hui.
- Réglages → Sauvegarde affiche la date commune (« Dernière sauvegarde le 12 décembre ») et, si elle diffère, celle de cet appareil.

### Consulter la bibliothèque d'un autre (F10)

- **Aujourd'hui** : rien ne la distingue de la sienne avant d'ouvrir une fiche.
- **Proposé** : la phrase de la fiche, une fois en tête de la Collection : « Bibliothèque de Zoé — en consultation : vous y notez vos lectures et pouvez demander un emprunt. » Les raccourcis vides restent cachés, comme dans sa propre bibliothèque. Dans le Scanner en Ajouter, la phrase de la file vient avant le premier scan.

---

## 4. Améliorations classées par priorité et difficulté

| Priorité | Amélioration | Frictions | Difficulté | Transversale ? |
|---|---|---|---|---|
| **1** | Vérifier consulte la file | F7 | faible | non, mais évite une **erreur** |
| **1** | Une ligne d'action d'après l'état, en tête de fiche | F4 | moyenne | oui : livres, disques, JdR, commandes, emprunts |
| **1** | Ligne des raccourcis = vues filtrées, alertes d'abord ; écrans dans la page de garde | F1, F13 | moyenne | oui : toutes les navigations secondaires |
| **1** | État de synchronisation à trois valeurs, avec les envois en attente | F9 | faible | oui : tous les écrans |
| 2 | Mots d'état reconnus, état vide qui guide, exemples tirés de la collection | F2, F3 | faible | oui : Collection et Vérifier par titre |
| 2 | Après ajout : lien vers la fiche ; « Les ranger » vers la sélection | F6 | faible | oui : Scanner et actions groupées |
| 2 | Catégorie supposée choisie une fois pour la file | F8 | faible | non |
| 2 | Bandeau « en consultation » dans la Collection | F10 | faible | non |
| 2 | Date de sauvegarde commune dans les Réglages | F11 | faible | non |
| 3 | « À rendre » compte les emprunts à un ami | F12 | moyenne | oui : prêts, emprunts, demandes |
| 3 | « À la table » replié en résumé ; lecture repliée en wishlist | F5 | faible | non |
| 3 | Mots des statuts d'un jeu de société | F14 | faible | non ; à décider après usage réel |
| 3 | Remise en ordre des documents | F15 | faible | oui : toutes les sessions futures |

Écarté exprès : nouveau langage de recherche (opérateurs `statut:`…), page d'aide, réglage pour masquer des blocs de fiche, navigation à un niveau de plus, refonte du Scanner.

---

## 5. À vérifier sur le vrai compte ou le téléphone

| Point | Pourquoi le banc ne suffit pas | Moyen |
|---|---|---|
| F9, envois en attente | Firestore simulé : `hasPendingWrites` et `fromCache` réels inconnus | Téléphone en mode avion, changer trois statuts, regarder la ligne de synchronisation, puis repasser en ligne |
| F7, Vérifier et la file | La file est commune aux appareils (`users/{uid}/rafale`) : il faut le vrai Firestore | Scanner sur le téléphone sans ajouter, puis Vérifier depuis l'ordinateur |
| F12, emprunt à un ami | Demande la règle v8 réelle et deux comptes | Second compte : demander, accepter, puis chercher le volume chez l'emprunteur |
| F10, consultation | Le rôle lecteur réel passe par les règles | Second compte lecteur d'une de vos bibliothèques |
| F1, ligne des raccourcis | Avec la vraie collection, quels raccourcis apparaissent ? (cachés à zéro) | Capture de la Collection sur le téléphone |
| F4, campagnes | Le banc avait 19 volumes dans une campagne ; une vraie en compte combien ? | Ouvrir un volume attendu réel |
| F5 et F14, JdR et jeux | Quelles cases servent vraiment ? | Relevé de la vraie collection : combien de « Parcouru », de jeux « En cours » |
| F11, sauvegarde | Deux appareils réels | Sauvegarder depuis l'ordinateur, ouvrir les Réglages sur le téléphone |
| F15, règles v8 | Publiées selon `verifications.md` ; le fonctionnement à deux comptes n'est pas coché | Ligne 18 de `docs/verifications.md` |
| Geste « Retour » après les déplacements de F1, F4 et F6 | Le Retour d'Android réel n'est pas joué sur le banc | Téléphone |

---

## 6. Trois sessions proposées

Chaque session garde les données et les règles Firestore telles qu'elles sont. Aucune ne change le format d'un volume.

### Session A — « Une porte par usage » (Collection, recherche, navigation)

> **Faite le 2026-12-23 (S84, version 1.67.0).** Recherches 5 sur 5, Inventaire et Cercle en 2 gestes ; ligne des raccourcis 1,49 écran sans alerte (2,45 quand trois alertes sont allumées) ; hauteur avant le premier rayon sur grand écran 295 → 249 px (240 visés). Détail dans `ROADMAP.md`.

**Objectif** : sur la Collection, ne garder que ce qui sert tous les jours, et donner une place unique à tout le reste. Contenu : F1, F13, F2, F3, F10.

1. La ligne des raccourcis ne contient que des **vues filtrées**, alertes d'abord, celles à zéro cachées, puis les recherches gardées et les étiquettes épinglées. « Que lire ensuite ? » reste à la fin, comme action.
2. La **page de garde** (vignette d'ex-libris, déjà présente) devient le sommaire : Gammes, Florilèges, Cercle, Inventaire, Récit, Vitrine, chacun avec son compte ou « pas encore ».
3. Mots d'état reconnus par l'état vide de la recherche ; « Chercher pour l'ajouter » et « Garder » masqués dans ce cas ; emprunteur et campagne cherchables (hors copie du cercle).
4. Exemples tirés de la collection sous le champ vide et touché.
5. Bandeau « en consultation » en tête de la Collection d'un autre.

**Mesures** (même banc, 338 volumes, avant et après) :

- largeur de la ligne des raccourcis à 375 px : 3,4 écrans aujourd'hui, **1,5 au plus** visé ;
- hauteur avant le premier volume à 1 280 × 800 : 324 px aujourd'hui, **≤ 240 px** visés ;
- gestes de la Collection à l'Inventaire : 3 avec un défilement aujourd'hui, **2** visés ; vers le Cercle avant tout ami : 3 aujourd'hui (Réglages, ouvrir Famille, lien), **2** visés, depuis la Collection ;
- recherches « en cours », « wishlist », « prêtés », « julien », « kickstarter » : 0 résultat sans issue aujourd'hui, **5 sur 5 menant au bon ensemble en 1 geste** visés ;
- un test par point (`tests/s83.test.mjs`).

### Session B — « La fiche et le Scanner disent quoi faire »

> **Faite le 2026-12-23 (S83, version 1.66.0).** Résultats mesurés dans `ROADMAP.md` : objectifs atteints, sauf « Modifier » d'un JdR possédé, passé de 626 à 548 px, encore sous le pli.

**Objectif** : l'action utile toujours dans la partie visible de la fiche, et pas de rupture entre le scan et la Collection. Contenu : F4, F5, F6, F7, F8.

1. Une ligne d'action d'après l'état (tableau du § 3), avec les boutons existants déplacés ; « Relier le PDF » ouvre le seul champ du lien.
2. « À la table » replié en résumé ; lecture et table repliées en wishlist.
3. Lien vers la fiche après un ajout ; « Les ranger » ouvre la sélection des volumes ajoutés.
4. Vérifier signale « scanné, pas encore ajouté ».
5. Catégorie supposée changée une fois pour toute la file, sans toucher aux catégories données par une source.

**Mesures** :

- position de l'action principale pour les sept états du tableau : **≤ 527 px** (feuille à mi-hauteur, 375 px) dans les sept cas, contre deux mesurés aujourd'hui (emprunt, wishlist) ; une commande l'est aussi quand la campagne est courte ;
- relier un PDF à un JdR « papier et PDF » : environ 6 gestes aujourd'hui, **3** visés ;
- ranger 12 volumes ajoutés dans un même emplacement : aujourd'hui, retrouver chacun parmi les autres (recherche ou défilement) avant de le sélectionner, soit environ 15 à 25 gestes ; **≤ 5** visés ;
- rafale de 15 BD supposées « Livre » : 15 corrections aujourd'hui, **1** visée ;
- Vérifier sur un code de la file : « absent » aujourd'hui, **« scanné, pas encore ajouté »** visé (erreur évitée), avec un test.

### Session C — « Savoir où en sont ses données »

> **Faite le 2026-12-23 (S85, version 1.68.0)**, sauf F14 (en attente du relevé de la ludothèque) ; `verifications.md` regroupé par écran le même jour. Nom : « Bibliothèque » gardé pour le moment (décision de l'utilisateur, 2026-12-23). Détail dans `ROADMAP.md`.

**Objectif** : que l'utilisateur sache, sans aller dans les Réglages, si tout est envoyé, sauvegardé et rendu. Contenu : F9, F11, F12, F15, et F14 si le relevé de la vraie ludothèque le confirme.

1. Ligne de synchronisation à trois états, avec le compte des envois en attente.
2. Date de sauvegarde commune dans les Réglages.
3. « À rendre » compte les volumes prêtés par un ami (d'après les demandes au statut `prete`, déjà lues) et mène à leur fiche.
4. Documents : ROADMAP (v8 publiée ; sessions récentes en tête, ou une table des sessions), `verifications.md` regroupé par écran avec un préambule réduit aux règles v8, message de `store.js:1322` corrigé, décision sur le nom (Bibliothèque ou Xlibris) consignée.
5. Si confirmé : les statuts d'un jeu de société deviennent « À jouer, Joué » et « Rejouer aujourd'hui », sans changer les valeurs enregistrées.

**Mesures** :

- **mode avion réel** [terrain], trois statuts changés : aujourd'hui « Hors ligne : copie locale » ; visé « 3 modifications à envoyer » puis « À jour » au retour du réseau ;
- sauvegarde faite sur l'ordinateur : le téléphone l'affiche (aujourd'hui « jamais depuis cet appareil ») ;
- **deux comptes** [terrain] : un emprunt accepté apparaît dans « À rendre » chez l'emprunteur (aujourd'hui nulle part après « Compris ») ;
- documents : zéro contradiction sur la version des règles entre ROADMAP, `verifications.md` et le code ;
- tests : la synchronisation est une fonction pure de `getSync()` et des volumes, donc testable sans Firebase.

**Ordre conseillé** : B d'abord, car F7 évite une erreur et F4 sert à chaque fiche ; puis A, qui touche la Collection à chaque ouverture ; puis C. A et B ne touchent pas les mêmes fichiers (`collection.js` d'un côté, `record.js`, `scan.js` et `queue-panel.js` de l'autre), sauf le lien « Les ranger » de B, qui passe par une fonction exportée de `collection.js` comme `queueRecordOpen`.

---

## 7. Ce que seul l'utilisateur peut dire

1. Quels raccourcis, rayons et écrans il ouvre vraiment. Une capture de la Collection sur son téléphone suffit pour F1.
2. S'il lui arrive de scanner sans valider la file (F7), et combien de temps les objets y restent.
3. S'il prête et emprunte déjà entre amis (F12) ou si ce n'est qu'en projet.
4. Le nom à retenir : « Bibliothèque » (interface) ou « Xlibris ».
