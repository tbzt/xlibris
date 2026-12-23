# Revue produit n° 2 — 2026-12-23 (version 1.55.0)

Fait suite à `docs/strategie-produit.md` (version 1.30.0). Aucun fichier de l'application n'a été modifié pour l'écrire.

**Méthode.** Lecture du code ; application réelle (vrai `store.js`, Firebase simulé) dans Chrome sans interface, à 390 px, avec 28 puis 1 028 volumes inventés. Aucun utilisateur réel n'a été observé.

- **[vu]** : constaté ou mesuré dans l'application.
- **[code]** : lu dans le code, non joué.
- **[hyp.]** : hypothèse, à confirmer par l'usage.

**Non couverts** : vraie collection, vrai téléphone, caméra, mode avion réel, Firefox.

---

## 1. Diagnostic

**Le catalogage a été bien servi ; retrouver et jouer sont en retard.** Depuis la stratégie du 22 décembre, toutes les étapes sauf l'OCR sont faites, au moins en partie : catalogage, gammes, historique, vitrines, carte, récit. Il manque aussi les recherches enregistrées. Deux faiblesses n'étaient pas dans cette liste.

1. **La recherche ne comprend pas les mots de l'utilisateur.** « jdr » et « bd » ne trouvent rien.
2. **Le jeu de rôle est le cœur du projet, mais l'application n'y connaît que l'achat et la lecture.** « Mené » et « Joué » sont de simples cases, sans date.

Une troisième remarque porte sur la méthode : `docs/verifications.md` compte 73 points non cochés pour 15 cochés. L'application avance plus vite que ce que l'on sait d'elle.

### Où en est la stratégie

| Étape | État |
|---|---|
| 0 à 6 : mesurer, ne plus perdre, sources, file, confiance, design, gammes | Faites |
| 7 : OCR de l'ISBN | Non commencée ; demande une trentaine de vrais ouvrages |
| 8 : explorer et se souvenir | À moitié : historique et récit faits ; **recherches enregistrées et noms cliquables absents** |
| 9 : vitrines | Faite, florilèges compris |
| 10 : carte culturelle | Faite |

---

## 2. Constats

| # | Constat | Conséquence |
|---|---|---|
| P1 | Chercher « jdr » ou « bd » : 0 résultat. « jeu de rôle » : 141 **[vu]** | L'application écrit « JdR » partout, mais ne le comprend pas |
| P2 | « scénario », « supplément » : 0 résultat, alors que les fiches portent ce type d'ouvrage. « 1984 » et « français » : 0 aussi **[vu]** | Impossible de demander « scénarios Shadowrun » |
| P3 | Un mot écrit dans une note ou un avis ne se retrouve pas **[vu]** | Ce que l'on écrit soi-même est ce que l'on retrouve le moins |
| P4 | « -roman » cherche « roman » au lieu de l'exclure **[vu]** | Mineur |
| P5 | Dans la fiche, auteur et éditeur sont du texte : aucun lien **[vu]**. Relevé dès la première stratégie (A11) | On ne passe pas d'un volume aux autres du même auteur |
| P6 | « Mené », « Joué », « À mener » n'ont ni date ni table **[code]**. Le récit et le Bilan ne disent rien des parties | Une année de jeu ne laisse aucune trace |
| P7 | « Que lire ensuite ? » ne puise que dans les lectures **[code]** ; rien pour une partie à mener ni un disque à réécouter | La moitié de la collection n'est jamais proposée |
| P8 | Le service worker ne garde aucune couverture **[code]**. Hors ligne, seules celles que le navigateur a retenues peuvent s'afficher | Mur en partie vide en boutique sans réseau : à vérifier sur le téléphone |
| P9 | Coller une adresse (Philibert, Ulule, Game On Tabletop) demande de la copier, d'ouvrir l'application, puis le Scanner **[code]** ; aucune cible de partage n'est déclarée | Le geste naturel d'Android, « Partager vers », manque |
| P10 | Entretien : 10 rubriques, environ 7 écrans de haut avec 1 028 volumes **[vu]** | On ne sait pas par quoi commencer quand on a cinq minutes |
| P11 | La date de la dernière sauvegarde n'est montrée que dans les Réglages, et propre à l'appareil **[code]** | On découvre l'oubli le jour où l'on en a besoin |
| P12 | L'écran « Toutes les gammes » ne s'atteint que par l'Entretien ou par une gamme **[code]** | La fonction la plus distinctive est la mieux cachée |
| P13 | Au mur du Classique, tout déplié, 1 028 volumes font 71 écrans de haut **[vu]** | Le repli existe ; reste à savoir s'il est utilisé |

**Ce qui tient bien.** Une recherche sur 1 028 volumes occupe le navigateur 50 à 85 ms sur cet ordinateur **[vu]**. L'application entière pèse environ 355 Ko compressée, hors polices et Firebase. La vérification en boutique, l'annulation, la provenance et la sauvegarde n'appellent pas de refonte.

---

## 3. Propositions

### À améliorer

| Rang | Proposition | Répond à | Effort | Critère de réussite |
|---|---|---|---|---|
| **1** | **Une recherche qui comprend** : abréviations, type d'ouvrage, notes, avis, année, langue, exclusion par « - » | P1 à P4 | Faible | Les neuf recherches de cette revue donnent le bon résultat |
| **1** | **Noms cliquables** dans la fiche : auteur, éditeur, série, univers, genre ; lien « Gammes » dans la Collection | P5, P12 | Faible | D'un volume à tous ceux du même auteur en un toucher |
| **1** | **Recherches enregistrées**, épinglées comme les étiquettes | Étape 8 | Faible | « Scénarios non joués » en un geste |
| 3 | **Partager vers Bibliothèque**, depuis le navigateur du téléphone | P9 | Faible | Une page Philibert arrive dans le Scanner en deux touchers |
| 3 | **Couvertures hors ligne**, en nombre limité | P8 | Moyen | Mur lisible en mode avion |
| 4 | **Entretien « cinq minutes »** : une tâche à la fois, la plus utile d'abord | P10 | Moyen | Une correction utile sans rien choisir |
| 4 | **Rappel de sauvegarde** discret, après un mois et des changements | P11 | Faible | Jamais plus d'un mois sans copie |

### À ajouter

**Rang 2 : « À la table », le carnet de parties.** C'est l'ajout que je recommande.

- Sur la fiche d'un JdR : « Partie du 12 mars », menée ou jouée, avec qui (facultatif), une ligne de souvenir.
- Les cases actuelles restent. « Mené » se coche seul à la première partie menée ; une case ancienne reste valable, sans date.
- « Que mener ensuite ? » : les scénarios « À mener », puis ceux jamais joués d'une gamme déjà jouée.
- Le récit de l'année raconte les parties, le Bilan les compte.
- Le même carnet peut servir plus tard aux jeux de société.
- **Données** : dans l'espace personnel, à côté des lectures. Les règles Firestore actuelles couvrent déjà cet espace. Les prénoms des joueurs y restent : ni vitrine, ni partage familial.
- **Limite à tenir** : un carnet, pas un gestionnaire de campagne. Notes de séance, personnages et cartes ont leurs outils, par exemple [Kanka](https://kanka.io/use-cases/players) ou [Chronicle](https://bafring.itch.io/chronicle).
- **Hypothèse à confirmer** : que l'utilisateur ait envie de noter ses parties. Réponse du 2026-12-23 : il n'est pas sûr de s'en servir, mais veut que ce soit prévu ; d'où une version légère.

### À ne pas faire maintenant

- **Un quatrième style ou d'autres graphiques.** Le Bilan, la carte et le récit suffisent.
- **L'OCR**, tant qu'une trentaine d'ouvrages réels ne l'a pas mis à l'épreuve.
- **Des notifications.** Une application fermée ne peut être réveillée que par un serveur, que le projet n'a pas.
- **Jeux de société par BoardGameGeek (S32)** : toujours en attente du jeton.
- **Découper `scan.js` (1 375 lignes), `collection.js` (1 202) et `record.js` (1 048) pour le principe.** À faire quand une session les touche.

---

## 4. Ordre proposé

| Session | Contenu |
|---|---|
| **S72 — Retrouver** (faite, 1.56.0) | Recherche qui comprend, noms cliquables, recherches enregistrées, accès aux gammes |
| **S73 — À la table** (faite, 1.57.0, version légère) | Carnet de parties, récit et Bilan ; « Que mener ensuite ? » laissé de côté |
| **S74 — En poche** (faite, 1.58.0) | « Partager vers », couvertures hors ligne, rappel de sauvegarde |
| **S75 — Où j'en suis** (faite, 1.59.0 ; ajoutée après l'étude de PLOT) | Page du livre en cours, passages notés ; facultatif |
| **S76 — Entretien en cinq minutes** (faite, 1.60.0) | Une tâche à la fois |

S72 passe d'abord : elle sert à chaque ouverture, ne touche pas aux données et rend S73 plus utile (« scénarios Shadowrun jamais menés »).

## 5. Ce que seul l'utilisateur peut dire

1. Les vérifications qui décideraient de la suite : le mur en mode avion (P8), la caméra du Cabinet, l'Entretien sur la vraie collection.
2. Ce qui est réellement utilisé. L'application ne mesure rien, et c'est voulu ; une liste de trois écrans jamais ouverts vaudrait mieux que d'autres hypothèses.

**Sources.** Cible de partage : [MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target), [Chrome](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target) (application installée obligatoire, une seule cible par application). L'étude des produits concurrents de la première stratégie n'a pas été refaite.
