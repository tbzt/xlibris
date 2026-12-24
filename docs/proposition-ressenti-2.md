# Proposition : le ressenti, suite — scan, album, trophées (2026-12-24)

> Écrite d'après la version 1.86.1 (S104). Aucun fichier de l'application modifié. Fait suite à `docs/proposition-ressenti.md`, dont elle change une règle (§ 1).
>
> **Deux bancs d'essai**, à ouvrir dans un navigateur : `docs/banc-album-trophees.html` (sessions 1 à 4) et `docs/banc-ressenti-suite.html` (sessions 5 à 8). Ils montrent l'intention, pas le code à reprendre : données inventées, style « Classique ».

Marques : **[validé]** par l'utilisateur ; **[proposé]** détail à confirmer ; **[à trancher]** à demander avant de coder.

## 1. Ce qui change

- **[validé]** L'utilisateur demande des succès et des trophées, pour donner envie de découvrir, de compléter ses séries et de lire davantage. **Cela lève**, dans la première proposition (§ 1, « Ne pas construire »), l'interdiction des badges, des objectifs (les expéditions) et de l'annonce de ce qui manque (les silhouettes de l'album). Les jauges sont admises dans la vitrine des trophées ; pas sur les fiches ni dans l'album. À noter dans les deux documents.
- **Toujours exclu** : séries de jours, rappels, date limite, classement entre personnes, perte d'un trophée, motif ou cadre d'ex-libris à débloquer, sons (S89).
- **[proposé]** Garde-fou : aucun trophée ne dépend d'un achat, d'un prix ou d'une commande. Acheté, offert, d'occasion ou emprunté : même avancée. Plus de trophées de lecture et de découverte que de possession.

**Direction artistique, à lire avant tout.** S104 vient d'un refus net : une interface qui « tranche avec le reste de la DA ». La vraie collection a été relevée en style Cabinet. Chaque écran se conçoit donc **d'abord en Cabinet** (Piazzolla, aplats de salle, filets noirs, ni dorure ni ombre), puis se décline en Classique et en Rayonnage. Velours, laiton et papier du banc ne sont pas à transposer tels quels. Pas de phrase d'ambiance fabriquée : des titres, des noms, des nombres.

## 2. Sessions

Une par une, plan accepté avant de coder. L'ordre est **[proposé]**.

### 1. Dévoiler

Au scan, l'objet se retourne et montre sa couverture, puis **un** fait vrai.

- `js/ui/scan.js`, `js/ui/shelve-scene.js` (S89), `js/finds.js`. Le dévoilement précède la bande d'étagère ou la remplace **[à trancher]** : les deux à la suite seraient trop longs.
- Moins d'une seconde et demie, coupé par un nouveau scan, sans bloquer la caméra. En rafale : pas de dévoilement pièce par pièce, une seule scène à la fin.
- Sans couverture : le dos et le titre. Rien pour la wishlist ni pour les commandes.
- La couverture vient souvent du réseau : si elle n'est pas prête, montrer le dos, ne jamais attendre.

### 2. L'album

Une page par série ou par gamme : un emplacement par tome, une silhouette numérotée pour les absents. Le volume scanné s'y colle.

- `js/series.js` (`missingTomes`, `seriesHoldings`), `js/ranges.js` (`compareRange`, `markComplete`) et l'écran `#/gamme`, à étendre plutôt qu'à doubler.
- **Limite connue** : `missingTomes` ne voit que les trous **avant** le plus grand tome connu. Le nombre de tomes parus est inconnu pour la plupart des séries. Une série est donc « complète » seulement si l'utilisateur la déclare finie, ou si une source donne le total. Ne jamais l'affirmer autrement.
- Toucher une silhouette propose la wishlist et, si un ami du cercle l'a, l'emprunt (S98). Pas de lien marchand.

### 3. Les trophées

**[validé, 2026-12-24] Un trophée reconnaît ce qui est accompli ; et une jauge montre l'avancée vers le niveau suivant.** L'attrait principal revient aux expéditions (session 4). Il en découle :

- **Jauges [validé, demandées par l'utilisateur]** : sous chaque médaille obtenue, une jauge et son texte (« 12 sur 20 pour l'or »), lisible sans couleur. Rien au dernier niveau.
- **Surprise d'abord, jauge ensuite [validé]** : un trophée jamais obtenu n'apparaît nulle part, ni médaille grisée, ni jauge, ni nombre de trophées restants. Sa première obtention le révèle ; sa jauge vers le niveau suivant apparaît à ce moment-là.
- Chaque médaille dit ce qu'elle reconnaît (« 5 séries complètes ») et depuis quand, si une date réelle existe (tampon daté, achat saisi). Sinon, pas de date.
- Un trophée arrive par surprise, après le geste ; rien ne l'annonce avant.

- `js/trophies.js` (nouveau), fonctions pures : `progress(items, lectures)` → valeur par trophée. Rien n'est compté à part : tout se recalcule d'après les fiches.
- Seule l'obtention s'enregistre : `users/{uid}/settings/trophees`, `{ obtenus: { id: { niveau, date } } }`, couvert par les règles actuelles. Une fois gagné, un niveau reste, sauf « Annuler » juste après le geste.
- Trois niveaux, une médaille gravée avec un motif de `js/exlibris.js`. Une annonce à la fois, dans une zone `role="status"`, jamais par-dessus la caméra ou le bandeau « Annuler ».

| Famille | Trophée | Ce qui compte | Seuils [proposé] |
|---|---|---|---|
| Collectionner | Catalogue | volumes possédés ou empruntés | 100, 500, 1 500 |
| | Intégrale | séries complètes | 1, 5, 15 |
| | Cinq rayons | sortes d'objets | 2, 3, 5 |
| | Le siècle | décennies d'édition | 4, 8, 10 |
| Découvrir | Explorateur | genres présents | 5, 12, 20 |
| | Rencontres | auteurs différents | 25, 100, 300 |
| | Premiers pas | genres où une lecture est terminée | 4, 8, 15 |
| Lire | Lecteur | lectures terminées (`timesRead`) | 10, 50, 150 |
| | D'une traite | séries lues en entier | 1, 3, 8 |
| | Belle endormie | lus plus d'un an après leur arrivée | 1, 5, 20 |
| Partager | Passeur | prêts rendus | 1, 5, 15 |

- **Mesurer d'abord** : un relevé sur l'appareil, comme S101, qui donne chaque valeur sans titre ni auteur. Les seuils se fixent après, sur des paliers qui ont un sens pour cette collection : un trophée que tout le monde aurait le premier jour ne reconnaît rien.
- **Première ouverture** : les trophées déjà acquis se découvrent en une seule cérémonie, sans alertes en série. C'est le moment le plus important du dispositif : le soigner en premier.
- **Champ déduit ou absent** : il ne fait pas avancer. « Belle endormie » exige une date d'arrivée réelle : l'entrée au catalogue ne suffit pas, puisque la collection a été saisie d'un coup (S99).
- **[à trancher]** Bibliothèque partagée : trophées sur ses seules lectures, ou aussi sur les volumes communs ?

### 4. Les expéditions

Trois propositions tirées du catalogue : un genre jamais lu, un tome à trouver, un livre qui attend, une série à finir. Sans date limite ; « Une autre » en change. À bâtir sur « Et maintenant ? » (`js/next-read.js`, S88), sans créer un second écran de conseils. Une expédition accomplie fait avancer les trophées, sans prime.

### 5. En main, et le ruban

- Le dos sort dès l'appui, puis le volume se retourne. Un défilement le fait rentrer sans rien ouvrir. Actif sur l'étagère ; au Mur, simple soulèvement.
- Le ruban : un curseur natif le long de la tranche pour la page lue (`js/ui/record.js`, `noteProgress` de `js/progress.js`), avec les passages notés en repères. Le champ « Page » reste. Sans nombre de pages connu : pas de ruban.

### 6. Trancher

L'Entretien en cartes à glisser, pour les genres proposés seulement (`js/upkeep.js`, cinq à la suite). Deux boutons équivalents, annulable. Jamais pour une suppression.

### 7. La carte marine

Côtes, lignes de profondeur et rose des vents sous les cases de l'archipel ; une île gagne du terrain quand un volume y entre. `js/drift.js` inchangé.

- **À concilier avec S104** : en Cabinet, les îles ont la couleur de leur salle. Commencer par une maquette en Cabinet, à faire accepter avant tout code. La gravure ancienne convient plutôt au Classique.
- Mesurer le coût sur la vraie collection et sur téléphone (relevé de S101) ; redessiner à l'arrêt du zoom.

### 8. Pensez à un volume

L'application devine par questions tirées des fiches. Fonctions pures. Un champ absent ou déduit n'écarte aucun volume. En cas d'erreur, elle montre la fiche et le champ en cause. Entrée discrète, jamais proposée d'office.

## 3. À trancher avant de coder

| Quand | Question |
|---|---|
| Avant 1 | Dévoiler remplace-t-il la bande d'étagère de S89, ou la précède-t-il ? |
| Avant 2 | L'album : nouvelle vue de la Collection, ou page de la série et de la gamme ? |
| Avant 3 | Seuils, après le relevé. Trophées en bibliothèque partagée. |
| Avant 7 | Maquette de la carte en Cabinet acceptée ? |

## 4. Non vérifié

Les bancs ont été joués dans Chrome, en 1 200 et 375 px, avec des données inventées. Ni téléphone réel, ni vraie collection, ni lecteur d'écran, ni style Cabinet.
