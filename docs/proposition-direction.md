# Proposition : un verbe par style (version 1.124.0, 2026-12-29)

> **Nature.** Direction **validée par l'utilisateur le 2026-12-29**. Étapes 1 à 3 faites en 1.125.0 (S155) ; les étapes 4 à 8 restent à faire. Les trois prototypes sont dans `docs/atelier/index.html` (à ouvrir dans un navigateur, sans serveur). Leurs volumes sont réels, leurs formats approchés ; statuts, prêts et couvertures sont inventés.

Marques : **[vu]** constaté sur capture ou dans le code ; **[mesuré]** relevé dans Chrome ; **[hypothèse]** à confirmer par l'usage.

## 1. Diagnostic

**En une phrase : les trois styles ont chacun leur décor, mais un seul et même geste.** On y ouvre, passe, prête et annule de la même façon.

### À préserver [vu]

- **Cabinet** : les salles en couleur franche, les titres géants, le jaune réservé au signal.
- **Rayonnage** : le meuble, la table, « sa place » qui reste marquée, la couverture qui tourne à l'ouverture.
- **Classique** : le Catalogue, la double page, le prêt en rouge dans la marge.
- **Partout** : les étiquettes, tout ce qui s'annule, le vocabulaire de bibliophile.

### Ce qui limite

| Constat | Où | Preuve |
|---|---|---|
| **Au-dessus de 300 volumes, l'ouverture et la fermeture perdent leur transition.** Restent un fondu, ou la couverture qui tourne au Rayonnage. La vraie collection dépasse ce seuil : ces mouvements n'y sont pas joués. | `MAX_ANIMATED`, `js/ui/collection.js:140` | [mesuré] à 52 et 416 volumes |
| « Volume suivant » est le même glissé de 220 ms dans les trois styles. | `stepRecord()` | [mesuré] |
| Changer un statut n'anime rien sur l'objet ; changer d'écran non plus. | fiche, menus | [mesuré] |
| Le Classique n'a aucune transition d'ouverture ni de fermeture, à toute taille. | fiche | [mesuré] |
| Au Cabinet, la fiche est un volet latéral : l'exposition s'arrête et un formulaire commence. | fiche | [vu] |
| Au Rayonnage, les dos ont une hauteur par format et une seule police. La hauteur réelle (`meta.hauteur`) sert au mur, pas aux dos. | `js/spine.js` | [vu] |
| Près de 50 corps de texte différents. | CSS | [vu] |
| Inclinaisons de −2° et 1,4°, pli en dégradé, losange : des signes de matière qui ne disent rien du volume. | Rayonnage, Classique | [vu] |
| Quitter une saisie ou supprimer ouvre une fenêtre grise du navigateur. | `confirm()` | [vu] |

**[hypothèse]** Le reproche passé, « je vois pas grand chose de changer », s'explique au moins en partie par la première ligne : des sessions entières de mouvement ne se voient qu'en dessous de 300 volumes.

## 2. Références

Lues par des résumés de recherche et des extraits, non étudiées dans l'original.

| Référence | À regarder | À transposer |
|---|---|---|
| Irma Boom, *SHV Think Book* ([MoMA](https://www.moma.org/collection/works/110948), [Typotheque](https://www.typotheque.com/articles/irma_boom_book_designer)) | La tranche imprimée : une image dans un sens, un poème dans l'autre. | L'épaisseur porte de l'information : tranches de « Lire », dos à l'échelle de « Prendre ». |
| Massin, *La Cantatrice chauve* ([Eye](https://www.eyemagazine.com/feature/article/language-unleashed)) | Le texte tient le rôle d'un acteur. | Le titre se déplace lui-même de la ligne à la page, mot par mot. |
| El Lissitzky, *Cabinet des abstraits*, Hanovre ([Socks](https://socks-studio.com/2015/08/29/el-lissitzkys-cabinet-of-abstraction/)) | Cloisons et vitrines que le visiteur déplace. | Le visiteur recompose l'accrochage ; il ne parcourt pas une grille. |
| Warburg, *Atlas Mnémosyne* ([Cornell](https://warburg.library.cornell.edu/about)) | Des images réarrangées sur un fond nu ; le sens naît du voisinage. | La fiche montre ses voisins, chacun avec sa raison. |
| Bederson, *Fisheye Menus* ([article](https://www.cs.kent.edu/~jmaletic/cs63903/papers/Bederson00.pdf), [étude de 2007](https://www.kasperhornbaek.dk/papers/TOCHI2007_FisheyeMenus.pdf)) | Une longue liste tient à l'écran sous une loupe. Appréciée pour flâner, moins bonne pour trouver un nom précis. | La loupe pour flâner ; la recherche reste indispensable. |
| Catalogue de vente ALDE ([PDF](https://www.bibliorare.com/wp-content/uploads/catalogue/pdf/ALDE-20-12-2022.pdf)) | Notice normée, numéro de lot, provenance. | L'ordre fixe des lignes du Classique. |

## 3. Trois prototypes

Chacun existe dans les trois styles, sur les trois mêmes moments : la collection, une manipulation, la fiche.

### Prendre : l'objet se déplace

Les volumes sont à leur hauteur et à leur épaisseur, avec un dos dessiné selon la maison d'édition. On longe la tablette, le dos avance, son étiquette parle. On le tire vers soi : il tourne, montre son plat et se pose. On le retourne pour lire l'ex-libris. Le signet dépasse à la page où l'on en est. Un livre prêté laisse un **fantôme** au nom de l'emprunteur.

![Prendre, dans les trois styles](atelier/images/prendre.jpg)

### Lire : le texte se déplace

Toute la bibliothèque tient sur une page, sans défiler. Une loupe suit la main. Ouvrir une ligne, c'est l'agrandir jusqu'à ce qu'elle devienne la page ; les autres volumes se serrent en tranche au-dessus et au-dessous. Taper « moeb » y mène.

![Lire, dans les trois styles](atelier/images/lire.jpg)

### Disposer : l'espace se déplace

Les couvertures sont accrochées à l'échelle. Ouvrir un volume ne quitte pas le mur : il vient au centre et ses voisins le rejoignent, avec leur raison (« William Gibson », « Parus vers 1988 »). On prend plusieurs volumes en main, puis on les pose quelque part : pile à lire, prêt, florilège.

![Disposer, dans les trois styles](atelier/images/disposer.jpg)

## 4. Comparaison critique

| | Prendre | Lire | Disposer |
|---|---|---|---|
| **Ce qu'on ressent** | Tenir un livre | Feuilleter un catalogue | Accrocher une exposition |
| **Point fort** | Le plus physique ; le prêt et la lecture se voient sur le rayon | Tout voir d'un coup ; la plus rapide au clavier | La seule où les volumes se parlent ; la sélection multiple devient un geste |
| **Défaut principal** | On perd les couvertures dans la collection | On perd les livres : il ne reste que des mots | On perd la vue d'ensemble : un ou deux volumes à la fois sur téléphone |
| **À 390 volumes** | Non essayé ; le rayon défile | 16,7 ms par image en médiane, 33,3 ms au 95ᵉ centile ; hors loupe, les lignes ne sont plus que des traits | Non essayé ; le mur serait très long |
| **Sur téléphone** | Dos fins illisibles sans l'étiquette de tablette | La meilleure des trois, le pouce mène la loupe | Belle et lente ; l'appui long doit rester facultatif |
| **Dépend de** | Hauteur, pages, éditeur renseignés | Titre et auteur seulement | Couvertures de qualité, séries et univers renseignés |
| **Coût** | Élevé | Moyen | Le plus élevé |

### Les greffes qui ne prennent pas

- **Prendre au Cabinet** : un Rayonnage peint en couleurs vives. L'exposition perd ses affiches.
- **Prendre au Classique** : la planche au trait, cotée, est la surprise de l'atelier. Mais elle illustre un livre, elle n'en fait pas un catalogue. À garder pour une page de série.
- **Lire au Cabinet** : très fort en affiche, mais il double les titres de salle et cache les couvertures.
- **Lire au Rayonnage** : la plus faible des neuf. Un tableau à lignes alternées.
- **Disposer au Rayonnage** : bonne table de tri, mauvaise bibliothèque ; les couvertures se recouvrent.
- **Disposer au Classique** : propre et sage. Une planche de livre d'art, sans nécessité.

## 5. Recommandation

**Ne pas choisir une proposition pour les trois styles : donner un verbe à chacun.**

- **Rayonnage : Prendre.**
- **Classique : Lire.**
- **Cabinet : Disposer.**

![La direction recommandée](atelier/images/recommandation.jpg)

Raison : changer de style changerait la manière d'approcher la bibliothèque, et non plus seulement son apparence. C'est aussi ce que la comparaison montre : chaque proposition est à son meilleur dans un style et faible dans un autre.

**Le prix à payer.** Trois interactions à entretenir au lieu d'une, et trois façons d'ouvrir à apprendre. Deux garde-fous :

1. Clic, Entrée, Échap, flèches et « Annuler » font la même chose partout. Seul le mouvement diffère.
2. Un socle commun porte les trois : **une seule valeur, de 0 à 1, par geste**. Le doigt, le clic et le clavier mènent la même valeur ; on peut l'inverser en plein mouvement.

**Ce que je ne reprendrais pas des prototypes** : la raison « Parus vers 1988 », trop faible pour rapprocher deux volumes ; les étiquettes de statut posées sur le bas des couvertures, qui cachent parfois un titre.

### Typographie

- **Cabinet** : un seul gras, deux tailles extrêmes, presque rien entre les deux.
- **Rayonnage** : les lettres vivantes sont sur les objets ; l'interface se tait.
- **Classique** : un seul corps ; la hiérarchie vient des petites capitales, de l'italique et du rouge.

Passer de près de 50 corps à une échelle courte par style. Aucune police nouvelle.

### États et micro-interactions

| | Cabinet | Rayonnage | Classique |
|---|---|---|---|
| Vide | Un clou et son cartel | La tablette nue et son étiquette | L'intitulé, « néant » |
| Statut | Le cartel jaune se colle | Le ruban ou le bandeau se pose | La mention rouge s'inscrit en marge |
| Prêt | L'emplacement clair sur le mur | Le fantôme au nom de l'emprunteur | « Chez … » en rouge |
| Annuler | L'œuvre revient au mur | Le volume rentre à sa place | La mention est biffée, puis disparaît |
| Supprimer | Question posée dans le cartel | Question posée sur la fiche | Question posée dans la notice |

### Signature

- **Ex-libris** : au verso du volume dans le prototype. Écarté à la mise en œuvre : la fiche le montre déjà, en face de la fiche de dates.
- **Signet** : le ruban sort à hauteur de la lecture ; sa position dit la page.
- **Florilège** : un endroit où l'on pose des volumes, plus une liste que l'on remplit.
- **Pages de personnes et d'univers** : même verbe que le style. Une tablette à son nom, une entrée d'index avec ses renvois, ou une salle monographique.
- **Colophon** : inchangé ; il gagne seulement l'échelle typographique.

## 6. Feuille de route

Une session par ligne. Chacune se livre et se juge seule ; on peut s'arrêter après n'importe laquelle.

| | Objectif | Jugé réussi quand |
|---|---|---|
| **1. Socle** | Une valeur par geste (`js/ui/gesture.js`). Remplacer le seuil de 300 : n'animer que le volume touché et les visibles. | L'ouverture est animée avec 416 volumes, et s'inverse en cours de route. |
| **2. Rayonnage, les dos** | Hauteur réelle quand elle est connue, valeur du format sinon ; dessin du dos selon la maison d'édition. *Fait : le dessin est tiré du nom de la maison, sans imiter sa charte.* | On reconnaît un volume à son dos, sans lire. |
| **3. Rayonnage, prendre** | Longer, tirer, reposer ; fantôme du prêt, ruban. *Fait, sans retourner le volume : la fiche montre déjà l'ex-libris.* | Prêter et rendre se voient sur le rayon. |
| **4. Classique, lire** | La ligne devient la page ; loupe dans le Catalogue ; tranches. | On passe du Catalogue à la notice sans coupure. |
| **5. Cabinet, disposer** | La fiche quitte le volet latéral et reste au mur ; voisins par série, auteur, univers. *Fait ; un volet demeure sur l'Archipel et sur tablette.* | La salle reste visible quand un volume est ouvert. |
| **6. En main** | La sélection multiple devient une main ; lieux où poser. *Fait (S159).* | Un florilège de cinq volumes se fait sans menu. |
| **7. États** | Vides, annulation, suppression sans `confirm()`. *Fait (S160).* | Plus aucune fenêtre grise. |
| **8. Typographie** | Une échelle par style ; retrait des inclinaisons, du pli et du losange. *Fait (S161).* | Aucun corps hors échelle. |

Commencer par 1, 2 et 3 : la vraie collection verra le changement dès la première, et le Rayonnage est le style où il se sent le plus. **À juger sur le téléphone avant de passer aux deux autres.**

Risques : le geste de tirer et le défilement vertical se disputent le doigt (dans le prototype, un premier geste vertical fait défiler, et l'on ne tire qu'après avoir longé) ; plusieurs centaines de dos en relief peuvent peser sur un téléphone modeste, d'où un relief réservé au volume tenu.

## 7. Vérifications

**Fait dans Chrome** : neuf combinaisons en 1440 × 900 et 390 × 844 simulé ; 33 essais de gestes (souris, doigt simulé, clavier, inversion en plein mouvement, mouvement réduit), tous réussis ; aucun débordement de 320 à 1600 px dans la vue côte à côte ; contrastes calculés sur les huit ambiances, hors lettres des dos et des couvertures. Les tests du dépôt passent (797).

**Limites connues** : dans « Lire », les lignes hors loupe sont trop petites pour être lues, c'est le principe. Au Cabinet couleur, le calcul de contraste n'a pas su lire le fond de la fiche de « Prendre » ; jugé à l'œil.

**Non vérifié** : un vrai téléphone, Firefox, un lecteur d'écran, de vraies couvertures, la vraie collection, la vibration, « Prendre » et « Disposer » à plusieurs centaines de volumes.
