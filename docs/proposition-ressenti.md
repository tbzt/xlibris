# Proposition : le ressenti (version 1.70.0, 2026-12-23)

> **Nature.** Direction retenue par l'utilisateur le 2026-12-23, à partir d'un banc d'essai jouable : `docs/prototypes/banc-ressenti.html` (à ouvrir dans un navigateur). Aucun fichier de l'application n'a été modifié pour l'écrire.
>
> **Le banc montre l'intention, pas le code à reprendre.** Ses données sont inventées, ses sons synthétisés, son étagère simplifiée. En cas d'écart, `CLAUDE.md`, puis ce document, l'emportent sur lui.

Marques : **[validé]** choix de l'utilisateur ; **[proposé]** détail à confirmer en session ; **[à trancher]** à demander avant de coder.

## 1. Principe [validé]

Ne pas ajouter un jeu par-dessus la bibliothèque : rendre sensible ce que chaque geste accomplit déjà. **Rien à gagner, rien à perdre, rien à compter.**

Quatre épreuves, à passer pour chaque effet :

1. **Le livre emprunté** : l'effet vaut-il autant pour un livre de médiathèque que pour un achat ? Sinon, il récompense la dépense.
2. **Le mois d'absence** : au retour, rien n'est perdu, terni ni reproché.
3. **Le centième scan** : moins d'une seconde, interruptible, jamais sur le chemin du geste suivant.
4. **La phrase vraie** : toute phrase vient d'un champ que l'on peut montrer. Sinon, silence.

### Ne pas construire

Points, niveaux, badges, séries de jours, objectifs, pourcentages, jauges « 3 sur 5 », confettis, motifs ou cadres à débloquer, album d'ex-libris à compléter, case de carte qui pâlit avec le temps, rappel ou rendez-vous.

> **Règle levée en partie le 2026-12-24** (`docs/proposition-ressenti-2.md` § 1), à la demande de l'utilisateur, qui veut des succès et des trophées pour donner envie de découvrir, de compléter ses séries et de lire davantage. Sont désormais admis : les **badges** (les trophées, trois niveaux), les **objectifs** (les expéditions, sans date limite) et l'**annonce de ce qui manque** (les silhouettes de l'album). Les **jauges** sont admises dans la vitrine des trophées seulement, ni sur les fiches ni dans l'album. **Restent exclus** : séries de jours, rappels, date limite, classement entre personnes, perte d'un trophée, motif ou cadre d'ex-libris à débloquer, sons (S89). Les quatre épreuves ci-dessus valent toujours : un trophée ne dépend d'aucun achat, d'aucun prix ni d'aucune commande.

## 2. Règles communes

- `js/feel.js` (nouveau) : sons synthétisés par Web Audio, sans fichier ni dépendance, et vibrations. `navigator.vibrate` est déjà appelé dans `js/ui/scan.js` et `js/ui/collection.js` : garder ces motifs, ne pas les doubler.
- Sons **coupés par défaut**, un réglage dans Réglages → Apparence. Le contexte audio n'est créé qu'après un geste.
- `prefers-reduced-motion` : état final immédiat, même texte.
- Animations par `transform` et `opacity`. **Un geste, un seul redessin de la Collection** (S86).
- Le texte porte toute l'information, dans une zone `role="status"` : une seule annonce par geste.
- Tout geste reste annulable (`offerUndo`, `offerUndoAdd`) ; annuler ne joue aucun son.
- Trois styles (Classique, Bibliothèque, Cabinet). Le Cabinet n'a ni dorure ni ombre portée (`BRIEF.md` § 6) : adapter l'effet, ne pas l'y transposer.
- Couleurs dans `css/themes.css` seulement ; nouveaux fichiers dans `APP_FILES` de `sw.js` ; `APP_VERSION` mis à jour.

## 3. Sessions

Une par une, dans cet ordre [validé]. Numéros à prendre à la suite du ROADMAP au moment de coder.

### A. Ranger

**But** : après un ajout, voir le volume trouver sa place, puis lire un fait vrai s'il y en a un.

- **Où** : `js/ui/scan.js` (fin de l'ajout, là où `closeCard` écrit « Ajouté à la bibliothèque »), `js/ui/queue-panel.js` (`addSure`). [proposé] aussi « C'est arrivé » sur la fiche.
- **Scène** : une bande d'étagère de quelques dos autour du volume, dessinés comme ceux de `js/ui/shelf-view.js`. Voisins d'après `compareItems` (`js/spine.js`), dans la même catégorie. Ils s'écartent, le volume descend, choc sourd. Texte : « Rangé entre … et … ».
- **Pour quoi** : possédé et emprunté. **Pas de scène pour la wishlist ni pour les attendus** : rien n'est arrivé.
- **Lot** : une seule scène, une trouvaille au plus.
- **Ne bloque rien** : la caméra reste prête, et l'objet suivant de la file s'ouvre comme aujourd'hui. Un nouveau scan coupe la scène.
- **Trouvailles** : `js/finds.js` (nouveau), fonctions pures, `findFor(item, others)` → `{ texte, champs }` ou `null`. Dans l'ordre : série qui se rejoint (au moins trois tomes qui se suivent, trou comblé) ; plus ancien du rayon ; auteur déjà présent hors de la série ; même année qu'un autre volume. Champ manquant ou déduit : la règle ne s'applique pas.
- **Jamais** « il ne manque plus que… » : on salue ce qui arrive, on n'annonce pas ce qui manque.

**Critères** : un test par règle, plus un cas sans trouvaille ; ajout de 20 volumes = une scène ; annuler rend l'étagère d'avant ; scan suivant possible pendant la scène ; aucune donnée nouvelle enregistrée.

### B. Tamponner

**But** : la fiche du volume montre une fiche de dates, comme celle que tamponnait le bibliothécaire.

- **Sources** : `lecture` et `lecture.passees`, `jdr.parties`, `ecoute`. Rien de nouveau à enregistrer.
- **Date inconnue** : tampon « Lu » sans jour. Aucune date devinée (S56, S86).
- **Mots selon le média** : `statusLabelsFor` (`js/catalog.js`) — Lu, Vu, Joué.
- **Dessin stable** : inclinaison et encrage calculés à partir de l'identifiant et de la date, donc identiques sur tous les appareils.
- **Aucun total** sur la fiche de dates.
- Personnel : jamais montré aux autres membres, sauf lectures déjà partagées.
- [à trancher] Le « mot glissé dans le livre » : réutiliser l'avis (`avis.texte`) ou les passages (`suivi.notes`, aujourd'hui saisis pour un livre en cours) ? Ne pas créer un troisième champ.

**Critères** : relecture = second tampon ; retirer une lecture retire son tampon ; lisible sans couleur ; lecteur d'écran : une liste de dates.

### C. Apposer

**But** : l'ex-libris entre dans les livres. En face de la fiche de dates, la page de garde montre la vignette et les mains par lesquelles le volume est passé.

- **Dessin** : `bookplate()` et `exlibris()` de `js/ui/plate.js`, sans nouveau moteur. Sans ex-libris composé : pas de vignette (règle de S81).
- **Déjà disponible** : `prets` (vignette de l'emprunteur s'il a un compte, sinon son nom), `emprunt` et `emprunts`, `dates.ajout`, `manuel.dateAchat`.
- **Emprunté** : pas de vignette collée, un timbre sec presque invisible. Le livre n'est pas à soi.
- **À ajouter, facultatif** : `mains: [{ lien: 'offert' | 'occasion' | 'herite', nom, date }]`, commun, contrôlé dans `js/schema.js`. Ne pas l'appeler « provenance » : le mot désigne déjà les sources (`sources[]`). Un mot au retour d'un prêt : `prets[].mot`.
- **Vie privée** : ces mentions nomment des tiers. Elles n'entrent ni dans les vitrines (`js/showcase.js`) ni dans la copie du cercle (`js/circle.js`), listes blanches à ne pas élargir, avec un test. Inventaire imprimé : omises sauf demande.
- **[à trancher] La question décisive** : la vignette se colle-t-elle d'elle-même à chaque ajout (« ce livre est à moi »), ou seulement quand on l'appose (« ce livre compte ») ? Recommandation : **apposée à la main**. Le geste garde son sens, et rien n'est réclamé. Il faut alors enregistrer la date d'apposition.

**Ensuite, dans une session à part : les états de la planche.** À la fin du récit de l'année, proposer de retoucher l'ex-libris si `suggestExlibris` (`js/exlibris-ideas.js`) donne un thème dominant différent ; sinon, silence. Chaque volume montre l'état en vigueur à son arrivée, déduit de `dates.ajout`.
Attention : `cleanProfile` (`js/profile.js`) ne garde que les champs qu'il connaît. Ranger les états dans un document à part de `users/{uid}/settings/`, que les règles actuelles couvrent. Bibliothèque principale seulement au début.

### D. Écouter

- **Première étape, bloquante** : un échantillon réel de `https://api.discogs.com/releases/{id}`, avec le jeton de l'utilisateur, dans `docs/samples/discogs-release.json` (jeton retiré). La présence des vidéos YouTube et de la liste des titres vient de descriptions tierces : **non vérifiée** (réponse 401 sans jeton). Mesurer combien de disques de la vraie collection en ont. S'il y en a peu, s'arrêter et le dire.
- **Lecteur** : `youtube-nocookie.com`, chargé **seulement au clic**, avec une phrase qui dit que YouTube est contacté. C'est un tiers nouveau : l'inscrire dans `CLAUDE.md` après accord.
- **« Poser le diamant »** : lance l'extrait et propose de noter l'écoute du jour (`markListened`), annulable. Sans extrait, le geste reste : le disque est dans la pièce.
- **Point de droit à examiner avant** : les [conditions de l'API Discogs](https://support.discogs.com/hc/en-us/articles/360009334593) (version du 27 mai 2025, lue par un outil de résumé, à relire en entier) limitent à six heures l'écart entre un contenu affiché et celui du site, demandent une mention et un lien à côté des données, et classent les prix en données restreintes. L'historique des cotes (`coteHistorique`, S19, 60 relevés) est à confronter à ces règles.

### E. Dériver

**But** : l'archipel de ses propres disques, inspiré de zig-zag.fm.

- Îles d'après `meta.styles`, puis `meta.genre`. Placement sans hasard : voir `layoutGraph` (`js/culture.js`).
- Même case pour tous les disques : ni taille ni couleur ne disent la valeur ou la popularité.
- **Un voisin** : même artiste, même label, même année, même style, **avec sa raison écrite**. **Au hasard** : annoncé comme tel.
- Un disque écouté s'allume et ne s'éteint jamais.
- Liste équivalente pour le clavier et les lecteurs d'écran, comme la carte culturelle (S67).
- Compter d'abord les disques qui portent un style. Sous une trentaine (seuil estimé), proposer plutôt un bac à feuilleter.

### Essais, sans engagement

Dos qui se dore dans la carte de l'Entretien (S76) ; fer doré, motif de l'ex-libris au pied du dos des volumes choisis ; signature sonore de cinq notes tirée de l'ex-libris. À ne commencer que sur demande.

## 4. À trancher avant de coder

| Quand | Question |
|---|---|
| Avant A | Passer avant ou après « Et maintenant ? » (session 3 de `docs/revue-experience-4.md`), encore à faire ? Les deux sont indépendantes. |
| Avant B | Où ranger le mot glissé : avis ou passages ? |
| Avant C | Vignette collée d'office ou apposée à la main ? |
| Avant D | YouTube accepté comme tiers ? Conditions Discogs relues ? |

## 5. Non vérifié

Téléphone réel, vraie collection, sons à l'oreille, lecteur d'écran. Le banc n'a été contrôlé qu'en 1 200 et 375 px, dans Chrome sans interface.
