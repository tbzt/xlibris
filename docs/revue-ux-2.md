# Revue UX simulée n° 2 — 2026-12-20 (version 1.16.0)

> **Nature de ce document.** Comme la première revue (`docs/revue-ux.md`, version 1.3.0), ces tests sont **simulés** : aucun utilisateur réel n'a été observé. Les personnes et leurs réactions sont des hypothèses.
> Différence avec la première revue : **toute l'application a été rendue**, avec le vrai code (Collection, fiches, Scanner dans ses trois modes, Bilan, Entretien, Réglages). Seul le store (Firebase) est remplacé par une copie en mémoire du jeu fictif (`data/demo.json` : 18 volumes, dont deux emprunts). Le rendu a été fait sur ordinateur (1024 px) et au format téléphone (375 × 812), dans les thèmes Vélin et Nuit. Les sources ont été appelées pour de vrai quand un parcours en avait besoin (BnF).
> Chaque constat porte une marque :
> - **[vu]** : constaté dans le navigateur ou mesuré ;
> - **[hyp.]** : hypothèse de comportement, à confirmer par un vrai essai.
>
> Non couverts : la caméra, un vrai téléphone (gestes, vibrations), Firestore, une bibliothèque partagée avec d'autres comptes.

---

## 1. Le panel

Panel de la première revue, avec deux profils de plus pour les ajouts de S29 et S31.

| Rôle | Question qu'il pose |
|---|---|
| **Designer produit** | « Qu'est-ce qui compte le plus sur cet écran, et est-ce que ça se voit ? » |
| **Psychologue UX** | « Qu'est-ce que l'outil fait ressentir, et qu'est-ce qu'il pousse à faire ? » |
| **B1 — le propriétaire, MJ** | « Est-ce que je l'ai déjà ? » |
| **B2 — membre de la famille, lectrice de romans** | « Comment j'ajoute le livre que je viens de finir ? » |
| **B3 — l'ado BD** | « Il me manque quels tomes ? » |
| **B4 — mélomane vinyles** | « Où est rangé mon Bowie ? » |
| **B6 — abonnée de la médiathèque** (nouveau) | « Qu'est-ce que je dois rendre, et qu'est-ce que j'ai lu cette année ? » |
| **B7 — cinéphile DVD** (nouveau) | « Je scanne mes boîtiers, ça les reconnaît ? » |

---

## 2. Ce qui marche (à garder tel quel)

- **Vérifier par titre, avec la série résumée.** « cartographe 3 » répond « En wishlist », suivi de « Cartographe : tomes 1, 2 possédés ; 3 en wishlist. ». B1 et B3 ont leur réponse en une ligne. **[vu]**
- **Verdicts d'emprunt.** « Emprunté, chez vous (Médiathèque fictive) », puis la date de retour ; « Déjà lu, emprunté » pour un livre rendu. **[vu]**
- **Rappel des retours** en tête de Collection (« à rendre dans 2 jours »), avec un lien vers la fiche ; la fiche propose Rendu, Prolonger et Je l'ai acheté. **[vu]**
- **Films par code-barres.** Un coffret Kaamelott scanné donne « Série — DVD », avec la partie et le réalisateur ; la recherche « intouchables » montre le DVD et le Blu-ray parmi les livres. **[vu]**
- **Mots de l'activité.** Une fiche de film affiche « Visionnage : À voir, Vu », un jeu « Partie : À jouer, Joué », un JdR « Lecture » et « À la table ». **[vu]**
- **Barre d'onglets du téléphone** avec le Scanner au centre ; aucun débordement horizontal à 375 px. **[vu]**
- **Accessibilité de base.** Sur les cinq écrans et une fiche, aucun bouton sans nom, aucun champ sans étiquette, aucun identifiant en double. Contraste du texte secondaire : 5,1 en Vélin, 6,1 en Nuit (AA : 4,5). **[vu]**

---

## 3. Sessions de test simulées

### B6 — abonnée de la médiathèque

1. Au Scanner, elle scanne le livre emprunté, touche « Emprunté… », puis « Je l'ai chez moi ». Le message confirme. **[vu]**
2. Elle va dans Collection pour le voir sur l'étagère : **il n'y est pas**. La vue par défaut ne montre que les volumes possédés (filtre Possession = « Possédé »). Le livre n'apparaît que par le raccourci « Empruntés (1) » ou le lien du rappel. **[vu]** Les pointillés des dos empruntés (S29) ne se voient donc presque jamais.
3. Elle lit un livre sur place et le note « Lu sur place, déjà rendu ». Il disparaît partout, sauf derrière Filtres → Emprunts → Rendus. **[vu]**
4. Dans le Bilan, « 1 terminé » s'affiche, mais pas « dont 1 emprunté à la médiathèque ». **[vu]** C'était un vrai défaut : le Bilan lit les lectures personnelles, qui ne portaient pas la possession. **Corrigé pendant la revue** (`js/insights.js`, test ajouté) ; le Bilan affiche maintenant « 1 livre ; dont 1 emprunté à la médiathèque ».

> *« Je l'ai ajouté, mais où est-il passé ? »* (citation simulée)

### B7 — cinéphile DVD

1. Scanner → Ajouter. L'invite dit « ISBN ou code **de disque**, titre et auteur ». En Rafale : « ISBN ou code de disque ». **[vu]** Rien n'indique qu'un DVD est reconnu ; il hésite à essayer.
2. Une fois le code scanné, la proposition est juste : catégorie, support, réalisateur. **[vu]**
3. Sur l'étagère, l'en-tête « Films » n'a pas le surtitre de rayon de ses voisines (« LIVRES », « MUSIQUE »). Il est décalé de quelques pixels. **[vu]**

### B4 — mélomane vinyles

1. Les disques sont rangés par artiste depuis S30, mais **le dos ne montre que le titre de l'album**, souvent coupé (« Basse fréquen… »). **[vu]** Le classement par artiste ne se voit donc pas ; il faut ouvrir chaque fiche.
2. Sur ordinateur, ouvrir une fiche fait passer l'étagère sur une seule colonne. Le dos qu'on vient de toucher sort de l'écran. **[vu]**

### B2 — membre de la famille

1. Réglages : en tête, « Identifiant du compte : u1 ». **[vu]** Puis « Ancien emplacement — Vérifier l'ancienne copie », une rubrique de migration qui s'affiche pour tout le monde, même pour un compte qui n'a jamais eu d'ancienne copie. **[vu]**
2. Sous « Avancé », il y a quatre clés : Google Books, Discogs, **RPGGeek et Comic Vine**. Or aucune source n'utilise ces deux dernières (S12 a été abandonnée). Une clé saisie là ne change rien, et rien ne le dit. **[vu]**
3. Entretien : tout va bien, mais l'écran aligne six rubriques, chacune avec son explication (environ 1 800 caractères à lire pour apprendre qu'il n'y a rien à faire). **[vu]**

### B1 — sur téléphone, en boutique

1. Recherche de la Collection : l'invite est coupée (« Titre, auteur, ISB »), mangée par « 14 volumes » et « Sélectionner ». **[vu]**
2. Raccourcis défilants : « Prêtés (0) » s'affiche même à zéro, alors que « Empruntés » se cache dans ce cas. « Empruntés » et « Que lire ensuite ? » sont hors de l'écran sans indice qu'on peut faire défiler. **[vu]**
3. Défilement : 14 volumes demandent 2 415 px. Chaque catégorie a sa tablette pleine largeur, même avec un seul volume (D5 de la première revue, toujours ouvert). **[vu]**
4. Dos fins : une BD, un disque ou un DVD font 18 px de large. C'est sous le minimum de 24 px des cibles tactiles (WCAG 2.2, critère 2.5.8, niveau AA), et les dos sont collés les uns aux autres. **[vu]** Le Mur et la Liste n'ont pas ce problème.

---

## 4. Constats et recommandations

Priorité : **P1** = bloquant ou fréquent ; **P2** = gêne réelle ; **P3** = amélioration.

| # | Constat | Recommandation | Prio. |
|---|---|---|---|
| R1 | **Emprunts invisibles par défaut** : un emprunt encore chez soi n'est pas sur l'étagère, un livre « lu sur place » n'apparaît nulle part (B6). **[vu]** | Par défaut, montrer les volumes possédés **et** les emprunts chez soi (en pointillés). Les emprunts rendus restent cachés, mais le Bilan propose « Lus à la médiathèque » (liste des titres) et la Collection un raccourci « Rendus » quand il y en a. | **P1** |
| R2 | Bilan : « dont N empruntés » jamais affiché en usage réel. **[vu]** | **Corrigé pendant la revue.** | — |
| R3 | **Invites « code de disque »** alors que les DVD et Blu-ray passent depuis S31 (B7). **[vu]** | « ISBN ou code-barres (livre, disque, film), titre » ; même mot dans la Rafale et dans Vérifier. | P2 |
| R4 | **Clés RPGGeek et Comic Vine** proposées sans source qui les utilise. **[vu]** | Les retirer ; ajouter le jeton BoardGameGeek quand S32 sera faite. | P2 |
| R5 | **Réglages encombrés pour un membre** : identifiant technique et rubrique de migration affichés à tous (B2). **[vu]** | Identifiant du compte sous Avancé ; « Ancien emplacement » seulement si une ancienne copie existe. | P2 |
| R6 | **Artiste absent des dos de disques**, titres coupés (B4). **[vu]** | Sur le dos d'un disque : artiste en petit au pied (comme le tome d'une BD), titre au-dessus ; serre-livres au nom de l'artiste quand il a plusieurs disques à la suite (comme les séries). | P2 |
| R7 | **Dos de 18 px**, sous les 24 px des cibles tactiles (WCAG 2.2, 2.5.8). **[vu]** | Largeur minimale de 24 px sur écran tactile (`@media (pointer: coarse)`), ou proposer le Mur par défaut sur téléphone. | P2 |
| R8 | **Une tablette par catégorie**, même pour un seul volume : 2 415 px pour 14 volumes sur téléphone. **[vu]** | Option « tablettes continues » (D5) : les catégories se suivent, séparées par un serre-livres. | P2 |
| R9 | **Entretien bavard quand tout va bien** (environ 1 800 caractères). **[vu]** | Une rubrique vide tient en une ligne ; son explication passe sous « Pourquoi ? », comme dans le Scanner. | P3 |
| R10 | **Raccourcis du téléphone** : « Prêtés (0) » toujours affiché ; aucun indice de défilement. **[vu]** | Cacher « Prêtés » à zéro, comme « Empruntés » ; léger dégradé au bord droit tant qu'il reste des raccourcis à droite. | P3 |
| R11 | **Invite de recherche coupée** sur téléphone (« Titre, auteur, ISB »). **[vu]** | Texte plus court (« Titre, auteur, code… ») ou compteur de volumes sous le champ. | P3 |
| R12 | **Étagère Films sans surtitre de rayon**, décalée. **[vu]** | Même en-tête que les autres rayons (« FILMS » au-dessus de « Films », ou catégorie seule partout). | P3 |
| R13 | **La fiche ouverte fait sauter l'étagère** sur ordinateur (une colonne, dos touché hors champ). **[vu]** | Garder le dos touché en vue après l'ouverture (`scrollIntoView` sur le dos sélectionné). | P3 |
| R14 | **« Prêter » sur un volume seulement en PDF.** **[vu]** | Ne pas proposer le prêt quand le seul support est numérique. | P3 |
| R15 | **Fiche d'un emprunt pas encore lu** : le bouton accentué est « Rendu », alors que la prochaine action probable est de le lire. **[hyp.]** | Accentuer « Rendu » seulement une fois le livre lu ou à trois jours du retour ; sinon un bouton simple. | P3 |
| R16 | **Vérifier, après « Déjà lu, emprunté »** ou « Absent » : seule la wishlist est proposée, pas « Emprunté… ». **[vu]** | Ajouter « Je l'emprunte » au verdict, même formulaire qu'au Scanner. | P3 |

---

## 5. Priorisation proposée

| Effort ↓ / Impact → | Fort | Moyen |
|---|---|---|
| **Faible** | R1 emprunts visibles · R3 invites · R4 clés mortes | R5 Réglages · R10 raccourcis · R11 invite · R12 en-tête Films · R14 prêt d'un PDF |
| **Moyen** | R6 artiste sur les dos · R7 dos de 24 px | R8 tablettes continues · R9 Entretien · R13 dos gardé en vue · R15 · R16 |

**Session suggérée — S33 « Retours de la revue n° 2 »** : R1, R3, R4, R5, R6, R10, R11, R12, R14. Ce sont surtout des corrections de libellés et d'affichage, plus l'artiste sur les dos. **Faite le 2026-12-20 (1.17.0)** ; R7, R8, R9, R13, R15, R16 faits en S34 (1.18.0).

---

## 6. À vérifier avec de vrais utilisateurs

- B6 : emprunter un livre au Scanner, puis le retrouver dans la Collection sans aide (R1). Noter le temps et les hésitations.
- B7 : scanner trois boîtiers (un DVD, un Blu-ray, un coffret de série) ; vérifier la catégorie proposée et les noms des réalisateurs.
- B4 : retrouver un disque d'un artiste donné sur l'étagère, avant et après R6.
- Sur un vrai téléphone : toucher un dos fin de BD sans ouvrir le voisin (R7).
