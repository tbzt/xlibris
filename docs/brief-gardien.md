# Brief : Tlön et son gardien

**État : conçu avec l'utilisateur le 29 décembre 2026, puis relu face au code le même jour (commit `a983a43`). Codé : ses règles et son relevé (`js/guardian.js`), puis sa page, son dessin, son baptême, sa synchronisation et sa sauvegarde (`js/ui/guardian.js`, `guardian-figure.js`, `guardian-watch.js`, `css/guardian.css`). Ses apparitions, puis le nom Tlön et l'icône (30 décembre 2026). Les perles et le Récit (S164). Ses gestes, un par caractère (S165). Un dessin par style (S166).**

Relevé de la vraie collection fait le 29 décembre 2026 : coiffe de la science-fiction, surtout reconnue à une seule gamme de jeu ; objet, le dé ; deux caractères à égalité, l'aventureux et le tête en l'air. Chaque point est marqué **[décidé]** (par l'utilisateur) ou **[proposé]** (à valider ou à régler).

Dessin retenu : `docs/maquettes/gardien-recherche.html`, le livre rond **[décidé le 29 décembre 2026]**. La première maquette (`maquette-gardien.html`) et les pistes écartées (`gardien-pistes.html`, `gardien-pistes-2.html`) restent pour mémoire.

À lire avant de coder : `CLAUDE.md`, `BRIEF.md`, `docs/brief-recit.md`, puis `js/trophies.js`, `js/ui/trophy-watch.js`, `js/exlibris-ideas.js`, `js/ui/bookplate.js`, `js/ui/plate.js` et `js/threads.js`.

## 1. L'idée

L'application prend le nom de **Tlön**, le monde imaginaire de Borges, né d'une encyclopédie écrite à plusieurs. Un petit gardien céleste y vit et veille sur les livres.

**Le gardien est le « ö »** : un corps rond, deux lunes au-dessus, qui sont ses yeux. La marque le rappelle sans le dessiner : un « ö » stylisé, livre rond et deux lunes. **[décidé]**

**C'est un livre rond**, échappé d'un atlas imaginaire : nerfs au dos, et une tranche de pages qui dessine un croissant, comme la phase d'une lune. **[décidé]** Ni bouche, ni joues : une étrangeté douce, pas une mascotte.

L'ex-libris dit **à qui** sont les livres ; le gardien veille sur **ce qu'ils contiennent**. Ce sont deux êtres distincts. **[décidé]**

## 2. Le nom

- « Tlön » est le nom **affiché**. `xlibris` reste dans l'adresse, le dépôt et toute la technique. **[décidé]** Cela remplace la décision du 23 décembre 2026 dans `ROADMAP.md`.
- Le vocabulaire du livre ancien (Ex-libris, Collation, Colophon, Souscription, Signet, Errata) ne change pas. **[décidé]**
- « Bibliothèque » reste le nom commun : un compte peut en avoir plusieurs. Seul le nom de l'application change.

**À changer** : `manifest.webmanifest` (`name`, `short_name`) ; `<title>` d'`index.html` ; `document.title` dans `js/app.js` ; la ligne de version dans `js/ui/settings.js` ; le message d'erreur de sauvegarde dans `js/backup.js` ; l'invitation dans `js/ui/record.js` (« t'attend dans Bibliothèque ») ; les deux textes de `js/pageclip.js` ; les icônes ; `README.md` et `CLAUDE.md`. Dans `js/ui/home-menu.js`, « Bibliothèque » sert de repli au nom de la bibliothèque affichée : à trancher au cas par cas. Vérifier `vitrine.html`.

**À ne pas toucher** : le projet Firebase `xlibris-d609f`, le Worker `xlibris-relay`, `CLIP_PREFIX`, les messages `{ xlibris: … }` du favori (les favoris déjà installés cesseraient de fonctionner), le préfixe de cache `bibliotheque-` et les clés `bibliotheque.*` du `localStorage`, `id` et `start_url` du manifeste, et le format des sauvegardes.

**À vérifier** : la mise à jour du nom et de l'icône d'une application déjà installée dépend du navigateur ; une réinstallation peut être nécessaire.

## 3. Son corps : ce que contient la bibliothèque

Il se révèle avec la collection, **garde ses premiers traits à vie et en ajoute de nouveaux**. **[décidé]**

| Volumes | Ce qui apparaît | D'après |
|---|---|---|
| premiers | ses deux lunes, puis lui, sans trait | |
| 12 | il est entier : on peut le baptiser | |
| 40 | l'orbite et son premier satellite | goût dominant, parmi les genres |
| 100 | l'objet du médaillon | rayon principal (une des six salles) |
| 750 | des ailes de papier, un second satellite, un ciel | deuxième goût, parmi les genres |
| ensuite | une perle sur sa queue de comète | chaque nouveau goût durable |

Ailes à 750 **[décidé le 29 décembre 2026, après le premier relevé]** : à 250 ou à 500, elles arriveraient avec la première rencontre ou presque ; elles restent ainsi à gagner. Les autres seuils sont **[proposés]**, à régler sur le relevé de la vraie collection. Les volumes se comptent comme pour le trophée Catalogue. Dans son médaillon, des étoiles teintées par rayon évoquent les volumes : un nombre plafonné, pas une par volume. Sur l'orbite, un grain par autre rayon garni.

**Il ne grandit pas : son univers se peuple.** Même taille, même corps à chaque étape. Dans le code et les données, la place du premier satellite s'appelle toujours `coiffe` (il portait d'abord un chapeau) ; ce texte aussi, plus bas.

- **Goûts** : `tastes` (`js/exlibris-ideas.js`) rend tout le classement, partagé avec l'ex-libris. Le gardien ne compte **rien de déduit** (genre, style, gamme, univers) ; un disque ne lui dit rien des genres (« Space Rock » n'est pas de la science-fiction), et quelques mots trop larges sont resserrés (`sur`, dans `THEMES`). L'ex-libris, lui, n'a pas changé. Sans goût reconnu, la coiffe attend.
- **Une perle** : goût absent jusque-là de ses traits, porté par assez de volumes pendant assez longtemps. **[Proposé]** : 12 volumes sûrs, le douzième arrivé depuis 90 jours, une perle par mois au plus (la collection a été cataloguée d'un coup : elles tomberaient sinon toutes ensemble). La toucher dit le goût et sa date : « Jazz, depuis 2029 ».
- **Fait (S164)** : les volumes possédés seulement ; une arrivée connue compte à sa date, sinon la borne « depuis au moins ». Trop petites pour le doigt, elles se disent en toutes lettres sur sa page, goût et jour. Elles viennent après le premier satellite, sans attendre les ailes ; si les ailes prennent plus tard le même goût, la perle reste.
- **Leur nombre** : treize au plus, un goût chacune. Au-delà de sept environ, elles se serrent sur leur fil, pendu au signet.

### Piège : il ne faut pas le recalculer

Essai du 29 décembre sur trois bibliothèques inventées, ajout volume par volume jusqu'à 800 : recalculé à chaque fois, il change de forme 9, 21 et 23 fois. Si chaque trait acquis est gardé, il ne change qu'aux étapes prévues. **Un trait acquis s'enregistre donc avec sa date**, comme un palier de trophée.

La vitesse n'est pas en cause : environ 4 ms de calcul pour 3 000 volumes, sur la machine d'essai et non sur un téléphone.

## 4. Son caractère : ce qui est lu

Son tempérament suit les genres des **lectures terminées**. **[décidé dans le principe]** Table **[proposée]** :

| Lectures | Gestes |
|---|---|
| Enquête | il inspecte, soulève un livre, suit une piste |
| Horreur | il se cache, seules ses lunes dépassent |
| Fantasy, aventure | il escalade les dos, plante un drapeau |
| Science-fiction | il flotte à l'envers |
| Humour, jeunesse | il fait tomber un livre et le remet |
| Essais, histoire | il redresse les volumes, mesure |
| Poésie | il s'endort sur un livre ouvert |

- Le genre dominant des dernières lectures l'emporte ; les anciens reviennent parfois.
- Moins de trois lectures reconnues : il est simplement curieux.
- `lecture.fin` manque souvent, et `doubtfulReadings` signale des dates issues du catalogage. `doubtfulReadings` ne regarde qu'une année et la lecture en place : l'appeler année par année. Sans date sûre, une lecture compte, mais pas comme récente.
- Un genre déduit ne compte pas (règle des trophées, `shown`).
- Trois tempéraments d'abord (S162), **tous depuis S165**, à la demande de l'utilisateur. Un ancien caractère revient une fois sur cinq, s'il a compté trois lectures.

## 5. Ses apparitions : un effet, pas une présence

**Absent par défaut. [décidé]** Il ne doit ni lasser ni prendre de place.

| Sorte | Quand | Fréquence |
|---|---|---|
| Moment rare | nouveau trait, série complète, livre lu après une longue attente | toujours, sauf si le geste est annulé |
| Geste ordinaire | ajout, lecture terminée, prêt qui part ou revient | une fois par jour au plus |
| Surprise | sans raison, à l'ouverture de la Collection | environ 1 chance sur 15, trois jours d'écart au moins |

La surprise gratuite est **[décidée]** ; les nombres sont **[proposés]**.

- **Une surprise ne rapporte rien** : ni trophée, ni objet, ni compteur, ni date dans le Récit. Un hasard qui récompense pousserait à rouvrir l'application pour retenter sa chance.
- **Deux ou trois secondes**, à peu près un demi-dos de haut, puis il s'en va. Une seule apparition à la fois, jamais deux fois de suite le même geste.
- **Rafale de scans** : seule la première étoile est attrapée.
- **Jamais** pendant une saisie, une recherche, le défilement, une fiche ouverte, la caméra, « Annuler » ou une annonce de trophée. `busy()` et `calm()` de `trophy-watch.js` font une partie de ce travail : les partager plutôt que les copier.
- **`pointer-events: none`** : tout toucher passe au travers. Un toucher à cet endroit le fait s'éclipser.
- **Rien sur un bouton** (règle S124), aucun décalage de mise en page.
- **Sa page** : sur « Chez vous » (`#/chez-vous`), à côté de l'ex-libris, il est toujours visible et réagit au toucher.
- **Réglage** : « Le gardien : passe de temps en temps / reste chez lui ».
- **Mouvement réduit** : aucune apparition ; il est immobile sur sa page.
- **Écartés, bien que proposés pendant la recherche** : s'endormir après une longue inactivité (un reproche muet), suivre du regard une recherche, refléter la bibliothèque en continu (il changerait sans cesse de forme).
- **Lecteurs d'écran** : décoratif, donc `aria-hidden`. Un nouveau trait se dit en toutes lettres sur sa page.

### Ce qui est fait (29 décembre 2026)

`js/visits.js` (les règles), `js/ui/guardian-visit.js` (le passage), `js/ui/free-spot.js` (où), `js/ui/calm.js` (quand, partagé avec les trophées).

- **Où** : il sort de derrière un livre, un titre ou le bas de l'écran, dans un vide sans texte, ni image, ni bouton. Entier si la place le permet, sinon ses deux yeux seuls ; aucun vide, il ne vient pas.
- **Ses gestes** (`js/ui/guardian-gestures.js`) : aventureux, il grimpe en trois fois et plante un drapeau ; tête en l'air, il flotte à l'envers ; enquêteur, il regarde à la loupe ; craintif, il se cache ; farceur, il fait tomber un livre et le remet ; ordonné, il redresse trois volumes ; dormeur, il somnole sur un livre ouvert ; curieux, il se penche. Un ajout : il attrape une étoile. Un prêt qui part : il se baisse. Ces deux-là passent avant son caractère, jamais deux fois de suite. Pour un moment rare, il salue, les yeux grands ouverts. Il alterne avec « guetter », ses seuls yeux qui dépassent.
- **L'attente** : une occasion patiente cinq minutes que l'écran soit calme, puis s'oublie. Une surprise, quarante-cinq secondes. Rouvrir la Collection ne retente pas sa chance avant une demi-heure.
- **Seulement nos gestes** : ce qui arrive d'un autre appareil, ou au démarrage, ne le fait pas venir. Il ne passe pas avant la première rencontre, et le réglage reste caché jusque-là.
- **Ses accessoires ne touchent pas la page** : le livre qu'il renverse est dessiné, jamais un vrai dos.

### Ses autres gestes

- **Doublon** : une de ses lunes se dédouble. C'est le hrön de Borges, l'objet perdu que deux personnes retrouvent. **Fait (S165)** sur la carte « Doublon ? » de la Collation, sauf s'il « reste chez lui ».
- **Prêt** : il s'écarte pour laisser partir le livre. **Fait (S165).**

### Ce qu'il ne fait jamais

Parler, notifier, réclamer, faire un reproche, être triste, avoir faim, dépérir. Il n'a pas de jauge, et rien ne s'éteint par inactivité.

## 6. Le baptême

**Le propriétaire le baptise. [décidé]** Le reste est **[proposé]** :

- Proposé une fois, quand il apparaît entier. « Plus tard » ne provoque aucune relance : on le baptise quand on veut, sur sa page.
- Sans nom, il est « le gardien ». Aucun nom suggéré par défaut.
- Un nom se change. Longueur limitée, comme celui de l'ex-libris.
- **Collection déjà grande** : à la mise à jour, c'est une première rencontre. Tous ses traits sont là, **sans date** (aucune date inventée, règle des trophées), et la scène se termine par le baptême. Une seule fois, pas de cascade d'annonces.
- **Dans le Récit** : son baptême, puis « <Nom> a pris des ailes. » Phrases courtes, sans superlatif. Sans nom : « Le gardien a pris des ailes. »

## 7. Données

`users/{uid}/settings/gardien` : `{ suivi, rencontre, nom, baptise, traits: { coiffe: { motif: date }, objet: { motif: date }, ailes: { motif: date } }, perles: { motif: date } }`, `date` valant `null` pour un trait déjà là à la première rencontre.

- `suivi` : jour où ses traits ont commencé à se noter ; `rencontre` : jour où on l'a baptisé ou remis à plus tard.
- **Un champ par motif**, et une écriture par différences (`guardianPatch`, sur le modèle de `saveUpkeep` ; `saveTrophies` réécrit tout le document). Avec un seul `{ motif, date }` par place, Firestore garderait la dernière écriture reçue, pas la plus ancienne date. Le choix se fait à la lecture (`shownTraits`) : « déjà là » d'abord, puis la date la plus ancienne. À couvrir dans `tests/synchro.test.mjs`.
- **Première rencontre** : hors ligne, un document absent ne prouve rien ; attendre le serveur, comme pour l'archipel.
- **Apparitions** (dernier jour, dernier geste) : dans le `localStorage`, propres à l'appareil. Elles ne méritent pas d'être synchronisées.
- **Sauvegarde** : l'inclure, et réunir à la restauration comme `mergeTrophies`.
- **Règles Firestore** : d'après `docs/brief-recit.md`, `users/{uid}/{document=**}` couvre cet espace ; vérifier la version publiée.
- **Annuler** : un ajout annulé retire le trait qu'il venait de donner, comme pour un trophée.
- **Bibliothèque partagée ou lecteur sans compte** : première version limitée à sa propre bibliothèque principale et à ses propres lectures. `kindsHere` ne suffit pas, elle accepte toute bibliothèque possédée : comparer à `mainLibraryId`, et vérifier que le lecteur est soi. Ailleurs, il n'apparaît pas.

## 8. Dessin

- SVG écrit à la main et animations CSS, sans image ni dépendance.
- **Crayonné [décidé]** : trait tremblé et gouache grenue, par filtres SVG. Ils coûtent cher à recalculer : chaque pièce qui bouge est un calque dessiné une fois, et l'on n'anime que les calques.
- **De petites vies séparées [décidé]** : chaque lune flotte à son rythme, un pied tapote, le ruban ondule, les satellites font le tour de l'anneau en une minute et passent derrière lui. Les durées ne tombent jamais ensemble.
- **Fluide [décidé, S166]** : un balancement va d'un bout à l'autre sans s'arrêter au milieu ; un geste suit une courbe continue, sauf un choc voulu ; rien ne coupe un mouvement en cours, on lui en ajoute un.
- **Médaillon creusé [décidé, S168]** : un creux rond cerclé d'or dans la couverture, dans les trois styles. Tout ce qui se dessine sur le corps en suit la courbure ; à plat, il semble flotter devant.
- **Expression** : une paupière, un regard, la hauteur des lunes. Rien d'autre.
- **Taquin et curieux [décidé, S167]** : éveillé, une lune grande ouverte et l'autre plissée d'en bas, les pupilles qui se promènent, un clin d'œil. Les paupières à mi-hauteur sont réservées au sommeil : en permanence, elles lui donnaient l'air assommé. Il somnole une dizaine de secondes sur 72, et le toucher le réveille.
- **Palette** : encre bleue, ivoire, ocre, un peu de rose.
- **Création originale** : ne pas le rapprocher d'un personnage existant.
- **Un seul personnage dans les trois styles**, dessiné par trois mains **[fait, S166]** : crayonné au Cabinet, jouet peint au Rayonnage, estampe au Classique. Silhouette, pièces, places et gestes sont communs (`MANNERS` de `js/ui/guardian-figure.js`) ; une pièce ajoutée se dessine pour les trois. Couleurs dans `css/themes.css`, ambiances claires et sombres.
- Ses lunes sont claires : vérifier qu'elles se détachent dans chaque ambiance claire.
- **Icône** : le « ö » seul, lisible à 48 px, avec une version `maskable`. *Fait : un « ö » stylisé, et non le personnage (choix de l'utilisateur, 30 décembre 2026) : un livre rond, le plat à gauche et les pages à droite, sous deux lunes inégales. Deux pages au lieu de quatre à 48 px. Sources : `docs/maquettes/icone-tlon.svg` et `icone-tlon-petite.svg`.*
- **Forme solennelle [proposée]** : le même être en constellation, dans l'esprit des atlas célestes gravés, en filigrane sur l'ex-libris et en tête du Récit.

## 9. Les influences

Une référence n'entre que **si elle change quelque chose dans l'application**. Sinon, elle reste dehors. **[décidé]** Libellés clairs partout.

- **À faire, petits chantiers** : le hrön (§ 5) ; Greg Stafford, un chapitre du Récit refermé chaque hiver, sans rappel ; Sei Shōnagon, une phrase facultative « pourquoi » sur un souhait (`js/wish.js` n'a qu'envie, prix et lien).
- **Déjà là, à créditer** : Jennell Jaquays et Aby Warburg pour « Dériver » ; Ursula K. Le Guin pour des trophées qui ignorent les prix ; Schuiten et Peeters pour le rangement par univers.
- **Écartés** : Marc-Antoine Mathieu, Christine de Pizan, Suzanne Briet, Georges Perec, Adrienne Monnier et Sylvia Beach, Pauline Oliveros. **Reportés** : Chris Ware (le contenu d'un coffret n'est pas décrit), Trina Robbins (aucune donnée ne distingue les autrices).
- Une page discrète, « Les encyclopédistes de Tlön », peut les créditer. **Vérifier chaque fait à la source avant de l'écrire** : ces références ont été données de mémoire.

## 10. Découpage

**Ordre changé le 29 décembre 2026, à la demande de l'utilisateur : le gardien d'abord (2, 3, 4), puis le nom (1), puis le reste.** D'ici là, l'interface dit « le gardien ».

1. **Le nom** : textes, manifeste, icône « ö », documentation. Livrable seul.
2. **Le relevé** : goûts, traits et tempérament calculés sur la vraie collection, affichés en texte, sans dessin. Régler les seuils.
3. **Chez lui** : dessin au Cabinet, page, première rencontre, baptême, données, sauvegarde, synchronisation.
4. **Il passe** : apparitions, garde-fous, réglage, trois tempéraments.
5. **Le reste** : Rayonnage et Classique, perles, moments du Récit, autres tempéraments.
6. **Les influences** : hrön, phrase d'un souhait, hiver du Récit.

Après la session 4, **vivre une ou deux semaines avec** avant de continuer : la fréquence ne se juge qu'à l'usage.

Tout nouveau fichier de `js/`, `css/` ou `icons/` entre dans `APP_FILES` (`sw.js`), sinon `tests/sw.test.mjs` échoue.

## 11. À trancher

- L'ex-libris gagne-t-il un second motif et des « états » datés, comme les versions d'une gravure ? Proposé, pas décidé.
- **Tranché (29 décembre 2026)** : l'objet tenu suit le rayon principal.
- **Proposé** : collection vidée ou sauvegarde ancienne restaurée, aucun trait ne se perd (`mergeGuardian`).
