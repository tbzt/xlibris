# Revue design n° 6 — 2026-12-22 (version 1.30.0) : audit et direction artistique

> **Nature de ce document.** Audit visuel complet demandé par l'utilisateur, avec une direction artistique, un système de design, une priorisation et trois prototypes décrits. Aucun fichier de l'application n'a été modifié pour l'écrire.
>
> **Méthode.** Lecture de `BRIEF.md`, `ROADMAP.md`, `docs/analyse.md`, `docs/revue-ux.md`, des revues de design n° 3 à 5, des quatre fichiers CSS et des modules de rendu (`shelf-view`, `wall-view`, `record`, `collection`, `fold-view`, `spine`). Rendu de l'application avec le vrai code et une copie en mémoire du jeu fictif, en 375 × 812 et 1 440 × 900, en Vélin et Acajou.
>
> Chaque constat porte une marque :
> - **[vu]** : constaté dans le navigateur ou mesuré ;
> - **[hyp.]** : hypothèse, à confirmer.
>
> **Limites** : le jeu fictif n'a presque aucune vraie couverture (le jugement sur le mur avec de vraies images est en partie une hypothèse) ; pas de grande collection ; pas de vrai téléphone.

---

## 0. Diagnostic

L'identité « cabinet » est réussie dans les volumes : cuirs, filet doré, petites capitales de Cormorant, signet. Tout ce qui les entoure parle la langue d'un logiciel de gestion : intitulés en capitales espacées Inter (« LECTURE », « MA NOTE »), boutons à bord gris, neuf listes déroulantes dans les filtres, cartes de statistiques au Bilan, fiche qui finit en registre « libellé : valeur ».

La transformation proposée garde les objets et donne à leur entourage la langue d'un **catalogue raisonné** : notice bibliographique, cartel de musée, porte-étiquette de rayonnage.

---

## 1. Audit visuel

### 1.1 Défauts communs

| # | Constat | Où |
|---|---|---|
| D36 | **Faux gras.** `css/fonts.css` ne livre Inter qu'en 400–500 ; 14 déclarations demandent 600 et les `h3` héritent de 700 : le navigateur fabrique un gras épais. Mesuré : plaque de catégorie en Inter 700 à 13 px, onglet courant en Inter 600 **[vu]**. | `nav a[aria-current]`, `.shelf-divider h3`, `.kicker`, `.bulk-count`, `.quick-menu > [aria-checked]` |
| D37 | **Trois voix typographiques sur l'étagère** : dos en Cormorant, serre-livres en Inter 400, plaques en Inter 700 **[vu]**. | `.spine-title`, `.bookend span`, `.shelf-divider h3` |
| D38 | **Cinq styles de titre de section** : `.record-label`, `.kicker`, `.group-title`, `.view-label` (capitales Inter, .6875 à .75 rem) et `.shelf-head h2` (petites capitales Cormorant). Les capitales Inter donnent le ton « formulaire ». | `css/shelf.css`, `css/scan.css` |
| D39 | **16 tailles de police** (.625 à 3 rem ; .75, .8125 et .875 pour le même rôle) et **7 rayons d'angle** (0, 1 px, 2, 3, 4, 999 px, 50 %) **[vu]**. | `css/*.css` |
| D40 | **Quatre vocabulaires de boutons dans la fiche** : rectangle bordé (« Modifier », « Prêter »), onglet souligné (statuts), lien d'accent (« Écrire un avis »), étoile en glyphe. Aucune hiérarchie ne désigne l'action principale **[vu]**. | `button`, `.choices`, `button.link`, `.stars` |
| D41 | **Mouvements disparates** : 0,22 / 0,26 / 0,28 / 0,32 / 0,35 / 0,4 s sur quatre courbes. Passer d'Étagère à Mur **étire** les dos en couvertures : la transition relie chaque volume par son nom, un dos de 24 × 160 se déforme en tuile 2:3 **[vu]**. | `transitionName()` (`js/ui/view-helpers.js`), `::view-transition-group(*)` |

### 1.2 Collection sur téléphone

| # | Constat |
|---|---|
| D42 | **47 % du premier écran est de l'outillage** : le premier dos commence à 384 px sur 812, après la marque, la recherche, « Affichage » et « Filtres », les raccourcis, le rappel de prêt et l'en-tête de rayon, chacun sur sa ligne **[vu]**. |
| D43 | **Les plaques de catégorie ressemblent à des livres** (30 × 180 px, crème), les serre-livres aussi (22 × 120) : sur la première tablette, 3 objets sur 10 ne sont pas des volumes **[vu]**. |
| D44 | **Air et planche** : `--row: 218px` fixe pour des romans de 160 px (58 px de vide par rangée) ; planche en aplat de 5 px, sans chant ni ombre dessous **[vu]**. |
| D45 | **Repères trop petits** : signet « en cours » de 5 × 10 px, « pile à lire » en trait de 4 px qui passe pour un décor, tome à .75 rem en pied **[vu]**. |

### 1.3 Collection sur ordinateur

| # | Constat |
|---|---|
| D46 | **Tablettes séparées en widgets** : 4 dos sur 300 px (« Autres livres »), 1 dos sur 280 px (« Comics »), « Albums » presque seul sur sa rangée ; la planche vide domine **[vu]**. |
| D47 | **Barre d'outils plate** : rangement, vue et tablettes au même style, séparés seulement par l'espacement **[vu]**. |
| D48 | **Fiche ouverte** : colonne de `clamp(26rem, 32vw, 36rem)` qui comprime l'étagère, et Détails sur une seule colonne (`.record dl { grid-template-columns: 1fr }`) **[vu]**. |

### 1.4 Fiche

| # | Constat |
|---|---|
| D49 | **Sur téléphone, la feuille (65 vh) cache le volume touché** : le dos sorti du rang est dessous **[vu]**. |
| D50 | **Titre composite** : « Cartographe — tome 1 — sous-titre » dans un seul `h2` (`title` de `renderRecord`) **[vu]**. |
| D51 | **Série en phrase** : « CARTOGRAPHE : tomes 1, 2 possédés, 3 en wishlist. », un `.record-label` en capitales collé à une phrase ; l'information la plus visuelle de la fiche est rendue en texte **[vu]**. |
| D52 | **Deux plaques pour un volume sans couverture** : initiale seule dans la fiche (`cover()` de `record.js`), titre et filet au mur **[vu]**. |
| D53 | **« Détails » en registre** : jusqu'à 30 lignes à plat (`details()`) qui mêlent l'œuvre, l'édition et l'exemplaire **[vu]**. |

### 1.5 Mur

| # | Constat |
|---|---|
| D54 | **Même largeur et même rapport 2:3 pour tout** (`minmax(96px, 1fr)`) : album de BD, poche et JdR A4 identiques ; seule la musique est carrée **[vu]**. |
| D55 | **Couvertures sans sol** : l'étagère a des planches, le mur ni sol ni cimaise **[vu]**. Sous une vraie couverture, la légende répète le titre imprimé dessus **[hyp.]**. |

### 1.6 Bilan

| # | Constat |
|---|---|
| D56 | **Tableau de bord générique** : cartes `.stat` à grand chiffre Inter, douze barres dont onze à zéro, classements en listes numérotées **[vu]**. |

### 1.7 Ordinateur et téléphone

Le téléphone est le plus travaillé (S39 à S45) mais surchargé en haut d'écran ; l'ordinateur a la place et ne s'en sert pas (tablettes en boîtes, fiche étroite, Détails sur une colonne).

---

## 2. Références : ce qui se transpose

| Référence | À prendre | Où dans Xlibris | À laisser |
|---|---|---|---|
| Apple Books | La couverture comme objet ; titre en grand ; une action principale | Fiche ; mur sans légende sous une vraie couverture | Verre flouté, brillant |
| LibraryThing | Distinguer œuvre, édition et exemplaire | Détails en trois notices | Densité de forum |
| CLZ | Taille de grille réglable ; compteurs par regroupement | Mur en 3 tailles | Barres d'outils chargées |
| Discogs | Ligne d'édition compacte et exacte | Cartouche d'édition sous le titre | Tableaux partout |
| Are.na | Explorer par voisinage ; métadonnées discrètes | Bande « Voisins » dans la fiche | Froideur, absence d'objet |
| StoryGraph | Statistiques en phrases et formes simples | Bilan raconté, « l'année en étagère » | Camemberts |

---

## 3. Direction artistique : « catalogue raisonné »

1. **L'objet d'abord, le cartel ensuite.** Volumes rendus comme objets (proportions, léger relief, ombre portée) ; texte autour en forme de cartel ou de notice : surtitre en petites capitales, titre en Cormorant, ligne descriptive en Inter discret.
2. **Deux voix, pas trois.** Cormorant pour ce qui nomme (titres, rayons, catégories, plaques, serre-livres, chiffres du Bilan, cotes) ; Inter pour ce qui agit (boutons, champs, aides). Les capitales espacées Inter cessent d'être des titres : petites capitales Cormorant 600, graisse déjà livrée.
3. **Le meuble.** L'étagère est un meuble continu fait de travées ; les intitulés sont des porte-étiquettes sur le chant de la planche ; le mur est un présentoir où les couvertures, à leur format, reposent sur une cimaise.

---

## 4. Propositions par écran

### 4.1 Étagère

- **Planche à chant** : 10 px (dessus plus clair, chant, ombre dessous) ; teintes `--plank-top`, `--plank-edge` dans `css/themes.css`, pour chaque thème. Les dos sont *posés*, la limite entre deux rangées se lit sans effort.
- **Hauteur de rangée calculée** : `--row` = dos le plus haut du groupe + 28 px (calculé avec `fillOf()`). Environ 40 px gagnés par rangée de romans sur téléphone.
- **Porte-étiquettes** : `.shelf-divider` devient une étiquette horizontale sur le chant, sous le premier dos de sa catégorie (Cormorant 600, petites capitales, filet `--gild`) ; elle ne prend plus de place dans la rangée. Repliée : « (4) », dos amincis comme aujourd'hui.
- **Serre-livres en silhouette** : équerre basse (12 × 90 px, `--shelf`), nom de la série sur le chant. `BOOKEND_WIDTH` (`shelf-view.js`) et `max-width: 80px` des tablettes continues à ajuster ensemble.
- **Dos** : relief léger (`--spine-light` → `--spine-shade`, teintes neutres des thèmes) ; tome dans un cartouche en pied, Cormorant 600 .8125 ; signet « en cours » à 6 × 14 px ; « pile à lire » en languette de papier qui dépasse en haut à gauche.
- **Wishlist en place réservée** : dos à 35 % d'opacité, contour pointillé ; ne se confond plus avec « emprunté ».
- **Ordinateur** : une travée par rayon, tablettes continues par défaut sur toute la largeur ; « Séparées » reste un choix d'Affichage.

### 4.2 Mur

- **Format réel, hauteur commune** : `flex-wrap` à hauteur de rangée fixe (`--tile-h`), largeur selon un rapport par format, dans une table `RATIOS` à côté de `HEIGHTS` (`spine.js`) :

  | Format | Rapport l / h |
  |---|---|
  | Poche | 0,62 |
  | Roman | 0,66 |
  | Album de BD | 0,75 |
  | Comics | 0,65 |
  | Manga | 0,68 |
  | JdR | 0,71 |
  | Boîte de jeu, disque | 1 |
  | DVD | 0,7 |

  `aspect-ratio` connu d'avance : rien ne bouge au chargement des images.
- **Cimaise** : filet de 2 px en `--shelf` sous chaque rangée, ombre sous chaque couverture.
- **Trois tailles** (petite, moyenne, grande) dans « Affichage » ; réglage d'interface (`settings/ui`), pas le modèle des fiches. Petite taille : 4 colonnes sur téléphone.
- **Légendes** : aucune sous une vraie couverture, sauf « t. 3 » ; sous une plaque, l'auteur. Nom accessible inchangé (`describeItem`).
- **Plaque générée** partagée par le mur et la fiche : chant plus sombre de 5 px à gauche, tome en grand chiffre Cormorant.

### 4.3 Fiche : notice en quatre strates

1. **Cartouche** : couverture ; surtitre « CARTOGRAPHE · TOME 1 » ; titre Cormorant (1,5 rem téléphone, 2,25 rem ordinateur), sous-titre en italique, « par Auteur fictif » ; ligne d'édition à la Discogs : `ÉDITIONS FICTIVES · 2019 · 56 P. · PAPIER`.
2. **Mon exemplaire** : statut en contrôle segmenté ; étoiles SVG ; **une** action principale selon la situation (« Ouvrir le PDF », sinon « Je l'ai acheté » en wishlist, sinon rien) ; « Modifier » et « Prêter » en boutons secondaires.
3. **Dans la collection** : bande de couvertures miniatures des tomes, chaque manquant en emplacement pointillé « t. 3 ? » ; puis voisins de même gamme, univers ou étiquette, qui ouvrent leur fiche.
4. **Notice repliée** : `details()` en trois listes — **L'œuvre** (auteurs, série, gamme, univers, genre, système), **Cette édition** (éditeur, collection, édition, année, pages, langue, ISBN/EAN, prix d'origine), **Mon exemplaire** (support, état, emplacement, prix payé, date d'achat, étiquettes, notes) ; puis Estimation, Prêts passés, Provenance. Deux colonnes sur ordinateur.

Téléphone : premier cran à environ 45 vh (strates 1 et 2), l'étagère reste visible au-dessus avec le dos sorti ; second cran inchangé. Ordinateur : colonne de `clamp(30rem, 36vw, 42rem)`, couverture de 11 rem.

### 4.4 Téléphone et grand écran

- **En-tête resserré** (objectif : premier dos à 220 px au plus) : sur la Collection, la marque passe dans l'invite (« Chercher dans la Bibliothèque… ») ; « Affichage » et « Filtres » en boutons-icônes au bout de la ligne de recherche ; le rappel « À rendre » devient un raccourci marqué d'un point. Décalages collants codés en dur (`--rayon-top: 2.8125rem`, `scroll-margin-top`) à suivre.
- **Filtres en feuille** : puces au lieu de 9 listes ; couche `filtersLayer` existante (Retour la ferme).
- **Ordinateur** : pas de retour de la barre d'accès aux rayons (retirée en 1.27.2) ; la place va au meuble continu et à une fiche plus large.

### 4.5 Bilan

Chiffres en Cormorant (`lining-nums tabular-nums`) ; une phrase en tête (« 2026 : 1 livre terminé, 240 pages ») ; pas de barres à zéro ; « l'année en étagère » : les dos terminés rangés par mois, avec le composant existant.

---

## 5. Système de design

**Composants à harmoniser** : intitulé de section ; bouton (3 sortes) ; contrôle segmenté ; puce ; feuille et panneau ; menu ; champ et liste ; repli (`summary`) ; dos, plaque, couverture, serre-livres, porte-étiquette ; chiffre-clé ; bandeaux (`loan-reminder`, `next-read`, `invitation`, `undo-bar`) ; `scope-tag`.

| Domaine | Convention |
|---|---|
| Échelle de texte (7 crans) | `--t-xs` .6875 (compteurs) · `--t-s` .8125 (notes, métadonnées) · `--t-m` 1 (interface) · `--t-l` 1.25 (h3, titre de fiche sur téléphone) · `--t-xl` 1.625 (h1) · `--t-2xl` 2.25 (titre de fiche sur ordinateur) · `--t-3xl` 3 (chiffres du Bilan) |
| Rôles | Titre : Cormorant 500. Intitulé : Cormorant 600 petites capitales, .06 em, `--muted` (remplace `.record-label`, `.kicker`, `.group-title`, `.view-label`). Texte : Inter 400. Accent d'interface : Inter 500. Jamais 600 ni 700 en Inter (pas de fichier de police supplémentaire). |
| Espacements (pas de 4 px) | `--s-1` .25 · `--s-2` .5 · `--s-3` .75 · `--s-4` 1 · `--s-5` 1.5 · `--s-6` 2 · `--s-7` 3 rem. Entre deux strates de la fiche : `--s-5` et un filet. |
| Proportions | Hauteurs des dos et rapports des couvertures dans une seule table (`spine.js`), partagée par étagère, mur et fiche. Cibles de 44 px. |
| Boutons | Principal : fond accent, un seul par vue. Secondaire : filet `--rule`, `--muted` au survol. Discret : texte en accent, souligné au survol seulement. Souligné en permanence : lien dans une phrase. |
| Choix | Exclusif (statut, vue, rangement) : contrôle segmenté, soulignement de 2 px en accent. Cumulable (états JdR, étiquettes, actions groupées) : puce (999 px) avec ✓. Plus de ☐ ☑ en texte. |
| Rayons d'angle | 2 px (objets, boutons, champs), 8 px (surfaces flottantes), 999 px (puces). Rien d'autre. |
| Élévation | 0 page (`--bg`) ; 1 encart (`--card` et filet, sans ombre) ; 2 flottant (`--card`, ombre `0 8px 24px -12px var(--shadow)`). |
| États | Survol à la souris seulement ; pression : objet `scale(.97)`, bouton `translateY(1px)` ; choisi : accent sur 2 px ; focus : contour de 2 px en accent ; inactif : opacité .5 ; chargement : silhouettes de dos en `--rule`. |
| Mouvement | Durées : 120 ms (pression), 220 ms (replis, panneaux), 320 ms (feuille, vues). Courbes : `--ease` `cubic-bezier(.2,.8,.2,1)`, `--spring` `(.2,1.4,.4,1)` pour le dos seulement. Noms de transition par volume limités à une même vue (fin de l'étirement Étagère → Mur). Mouvements réduits respectés. |
| Icônes | Jeu SVG au trait de 1,6 (étoile, cœur, coche, chevron, fermer) à la place de ☆ ♡ ☑ ▾ ×, dont le rendu dépend de la police. |

---

## 6. Priorisation

| Amélioration | Impact | Effort | Risque | Pourquoi ce risque |
|---|---|---|---|---|
| Fondations (jetons, rôles de texte, faux gras, boutons, rayons) | Fort, partout | Moyen | Faible | CSS seulement ; prépare la suite |
| Fiche en notice | Fort | Moyen | Moyen | `keepFocus`, glisser de S45, feuille à deux crans |
| Étagère en meuble | Fort | Moyen | Moyen | `fillOf`, `BOOKEND_WIDTH`, repli des tablettes continues liés |
| En-tête du téléphone, filtres en feuille | Fort | Faible à moyen | Moyen | Décalages collants codés en dur, `back-stack` |
| Mur au format réel, cimaise, 3 tailles | Fort | Moyen à fort | Moyen | `TILE_SPAN` et `--fill`, piles, performances |
| Transitions harmonisées | Moyen | Faible | Faible | — |
| Bilan raconté | Moyen | Moyen | Faible | — |

**Sessions suggérées** : S46 « Fondations », S47 « La notice », S48 « Le meuble » (étagère et mur), S49 « Téléphone et Bilan ». Aucune ne change le modèle Firestore des fiches ; seule la taille du mur ajoute une clé de réglage d'interface.

---

## 7. Prototypes décrits

### A. Collection sur téléphone

```
┌ Chercher dans la Bibliothèque…   ⚙  ⚲(2) ┐  ← une ligne collante (44 px)
  Pile à lire 3 · En cours 2 · ●À rendre · …    ← raccourcis
▾ LIVRES ─────────────────── 8 volumes          ← Cormorant petites capitales, filet accent
 ║▌▌▌▌ ▌▌ ▌▌▌▌                                  ← dos seuls, plus de plaques-livres
 ▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔ ⟦Autres livres⟧ ⟦BD⟧         ← planche à chant + porte-étiquettes
```

Résultat attendu : premier dos vers 200 px, uniquement des livres dans la rangée. Changements : `collection.js` (boutons Affichage et Filtres dans la ligne de recherche) ; `foldPlate` (étiquette au lieu d'un `li` de la taille d'un dos) ; `shelf.css` (`.shelf ul`, `--row` posé par la vue, `.shelf-divider`, `.bookend`) ; `themes.css` (`--plank-*`, `--spine-light/shade`).

### B. Fiche

```
┌──────┐  CARTOGRAPHE · TOME 1
│ cuir │  Cartographe                       ×
│  1   │  par Auteur fictif               ‹ ›
└──────┘  ÉDITIONS FICTIVES · 2019 · 56 P. · PAPIER
──────────────────────────────────────────────
 Mon exemplaire   À lire │ En cours │ [Lu] │ Abandonné
                  ★★★★☆               [Ouvrir le PDF]
──────────────────────────────────────────────
 Dans la série    [t.1] [t.2] [ t.3 ? ]  · Voisins →
──────────────────────────────────────────────
 ▸ Notice   L'œuvre · Cette édition · Mon exemplaire
```

Résultat attendu : la carte d'une bibliothèque, pas une page de réglages ; le geste personnel en haut, le manque de la série vu plutôt que lu. Changements : `record.js` (`renderRecord` réordonné, `title` découpé, `seriesBlock` en bande, `details()` en trois listes, `cover()` reprenant la plaque du mur) ; `shelf.css` (`.record` à 45 vh au premier cran, `.record dl` en deux colonnes sur ordinateur). Tests de la fiche et `keepFocus` à rejouer.

### C. Mur

```
 ▾ BANDES DESSINÉES ──────────────── 3 volumes
  ┌───┐ ┌───┐ ┌──┐
  │   │ │   │ │  │      ← largeur selon le format, hauteur commune
  │   │ │   │ │  │
  ┴───┴─┴───┴─┴──┴──    ← cimaise
   t.1   t.2
```

Résultat attendu : le mur garde la matière du cabinet (formats réels, présentoir) et devient la vue de consultation la plus agréable dès qu'il y a de vraies couvertures. Changements : `wall-view.js` (`tile()` pose `--ratio`, nouveau calcul de `--fill` à la place de `TILE_SPAN`) ; `spine.js` (table `RATIOS`) ; `shelf.css` (`.wall ul` en flex à hauteur fixe, `.tile { aspect-ratio: var(--ratio) }`, cimaise) ; `collection.js` (réglage `murTaille`) ; `view-helpers.js` (noms de transition limités à une vue).

---

## 8. À vérifier

- Le mur avec de vraies couvertures, et sur une collection de plusieurs centaines de volumes (largeurs calculées par format).
- Un vrai téléphone.
- Les contrastes des nouvelles teintes de planche et de dos dans les trois thèmes, à calculer avant tout ajout.

---

## 9. Maquette et mise à jour après S54 (2026-12-22)

Maquette privée de l'utilisateur : 6 écrans proposés, les 5 écrans actuels correspondants, et les thèmes acajou et nuit. Volumes, auteurs et couvertures inventés. https://claude.ai/artifact/TViBeX5aJiJokwrVvPw7SZ

Ce que la maquette ajoute ou change par rapport aux §§ 3 à 7 :

- **Page de gamme** (nouvel écran) : les volumes sur leur tablette, les manquants en place réservée, puis « Il vous manque » avec prix et cœur de wishlist. Dépend de l'étape 6 (S55) pour les listes ; d'ici là, elle vaut pour les séries numérotées.
- **Bloc Sources** de la fiche (S53) : une ligne d'accord, puis le désaccord en une phrase et deux gestes.
- **Scanner** (S52) : caméra en haut, file dessous en trois groupes, un seul bouton principal, « Tout ranger ».
- **Mur** : les piles se voient à l'épaisseur ; le nombre est dit une fois, dans la légende.
- **À lire** : languette couleur papier dans les trois thèmes (en teinte de fond, elle disparaissait en acajou et nuit).
- **Manquant** : numéro du tome gardé sur le dos en pointillé.

Contrastes calculés : texte discret 4,65:1 au moins, texte d'accent 4,85:1 au moins, titres des dos 4,9:1 au moins. Planche sur fond : 3,79 (vélin), 3,33 (acajou), 3,44 (nuit).

À régler en code : les porte-étiquettes de 23 px auront une zone de toucher de 44 px ; deux étiquettes proches ne doivent pas se recouvrir (catégorie d'un seul volume) ; premier dos à environ 160 px du haut contre 384 aujourd'hui. Dessins statiques : gestes et transitions restent à juger dans l'application.
