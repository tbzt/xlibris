# Brief : les magazines, et le texte lu en photo

**État : conçu avec l'utilisateur dans le chat le 31 décembre 2026, vérifié face au code (commit `8d7e8d8`, version 1.139.0). ** **S170 faite le 31 décembre 2026 (1.140.0) ; S171 écrite le même jour (1.141.0), à éprouver sur cinq vrais magazines ; S172 écrite le même jour (1.142.0), à éprouver sur de vraies pages. `textes` y est une table par identifiant et non la liste du § 5 (`BRIEF.md` § 3).** Poids des magazines : décision de l'utilisateur dans `ROADMAP.md`, S170. À déposer dans `docs/brief-magazines.md`.

Chaque point est marqué **[décidé]** (par l'utilisateur), **[proposé]** (à valider avec lui), **[mesuré]** (essai fait le 31 décembre 2026) ou **[non vérifié]**.

À lire avant de coder : `CLAUDE.md`, `BRIEF.md` § 3 et 4, puis `js/isbn.js`, `js/scanner.js`, `js/burst.js`, `js/catalog.js`, `js/series.js`, `js/duplicates.js`, `js/sources/bnf.js`, `js/sources/unimarc.js` et `js/ui/scan.js`.

Trois sessions, une par objectif : **S170** le magazine et son titre, **S171** le code-barres de presse, **S172** le texte lu. Chacune est utile seule. Ne pas anticiper la suivante.

## 1. Le besoin

- Une centaine de magazines : Casus Belli, White Dwarf (VF), Canard PC, New Noise, Spirou, Le Journal de Mickey, J'aime lire (et J'aime lire Max), Science & Vie Découvertes, Curionautes, Biscoto, Okapi. **[décidé]**
- But : **s'y retrouver, les ranger, et retrouver dans quel numéro se trouve un contenu** (un scénario, un groupe, un récit). **[décidé]**
- Entrée par **scan ou saisie du titre et du numéro**. Pas d'import de tableur. **[décidé]**
- Contenu : ce qui existe en ligne d'abord, **la photo avec OCR en dernier recours**. **[décidé]**
- Des photos prises, **seule celle de la couverture est conservée** après traitement. **[décidé]**
- La lecture en photo sert aussi aux **livres introuvables**, le plus souvent des ISBN que les sources ne connaissent pas. **[décidé]**
- Rien d'obligatoire au-delà du titre et du numéro. **[proposé]**, dans l'esprit des choix déjà faits pour l'application.

## 2. Ce que donnent les sources

| Source | Titre | Numéros | Sommaires |
|---|---|---|---|
| BnF (SRU, déjà utilisée) | **oui** | non | non |
| Inventaire | rare | presque aucun | non |
| Lexicanum (White Dwarf VF) | | oui | oui, partie 40K |
| Bédéthèque (Spirou surtout) | | oui | souvent vides |

Lexicanum et Inducks ont refusé une lecture automatique pendant l'essai. **Aucun adaptateur ni relais pour ces sites** : le texte utile se copie et se colle (§ 5). **[proposé]**

### La BnF, notices de périodiques [mesuré]

Requête qui fonctionne :

```
bib.title all "okapi" and bib.recordtype any "per"
```

`bib.doctype any "b"` ne rend rien. Les champs relevés :

| Zone | Contenu | Exemple |
|---|---|---|
| 200 $a, $i | titre, sous-série | « Okapi », « Hors-série le guide du collège » |
| 011 $a | ISSN | 0751-6002 |
| 210 | éditeur(s) | Bayard presse |
| 207 | numérotation | « N° 1 (octobre 1971) » |
| 326 | périodicité, **parfois absente** | Bimensuel |

- White Dwarf VF : ISSN 1168-9188, du n° 1 (déc. 1992) au n° 237 (janv. 2014).
- Curionautes des sciences : ISSN 2609-7176 ; hors-séries dans une notice à part (2777-998X).
- **Casus Belli : une seule notice (0243-1327) pour quatre numérotations** : n° 1 à 122 (1980-1998) ; 1 à 39 (2000-2006) ; 1 à 5 (2010-2011) ; 1 à 50 (2011-2025). La zone 326 est absente. Les hors-séries ont leur notice (1250-3924).
- La réponse mêle des collections de livres aux magazines (« Collection "Okapi" ») : elles n'ont ni 207 ni 326. Les classer après, sans les cacher.

Ces valeurs ont été lues à travers un résumé de la page, pas dans le XML brut. **Première tâche de S170 : enregistrer les vraies réponses** dans `docs/samples/bnf-periodique-okapi.xml` et `bnf-periodique-casus.xml`, puis écrire l'analyse d'après elles.

## 3. S170 : le magazine et son titre

**Objectif : ajouter « Casus Belli n° 58 » à la main en quelques secondes, et le retrouver.**

### Données

Nouvelle catégorie `magazine`, rayon `livres`, activité `lecture`, support `papier`. **[proposé]**

```js
{
  type: 'magazine',
  ids: { ean, issn },
  meta: {
    titre,       // « Casus Belli n° 58 », ou l'accroche si elle est saisie : « Les voisins diaboliques »
    serie,       // le titre du magazine : « Casus Belli »
    tome,        // le numéro, en texte : « 58 », « 4001-4002 » ; hors-série : « HS 3 »
    parution,    // facultatif : « 2019-06 », ou « 2025-01/2025-02 »
    annee, editeur, prixInitial,
  },
}
```

- **Deux numérotations, deux séries** : l'identité d'une série est `type` + `serie` (`seriesId`). Pour Casus Belli, l'époque entre dans le nom : « Casus Belli », « Casus Belli (2000) », « Casus Belli (2011) ». Les proposer d'après la zone 207, à confirmer. Aucune mécanique nouvelle.
- **Fiche de titre** `users/{uid}/periodiques/{id}` : `{ nom, issn, editeur, periodicite, bnfArk, codes: [], premier, dernier, date }`. Espace personnel, comme `gammes` : la règle `users/{uid}/{document=**}` la couvre déjà, **pas de nouvelle version des règles**. L'ajouter à la sauvegarde et à la restauration, comme `gammes`.

### Écran

1. Dans le Scanner, choix « Magazine ». Il remplace « Livre, magazine » dans `ADD_CHOICES.code` ; « Livre » y reste.
2. Champ « Quel magazine ? » : les titres déjà connus d'abord, puis la BnF. Saisie libre toujours possible.
3. Champ « Numéro », puis photo de couverture facultative (`photoToDataUrl`, inchangée).
4. **« Ajouter et continuer »** : le titre reste choisi, le numéro suivant est proposé, sélectionné pour être remplacé d'une frappe.
5. « casus 58 » tapé d'un trait donne le titre et le numéro.

### Pièges relevés dans le code

- **`tomeNumber` s'arrête à 300** et n'accepte que trois chiffres. Ne pas relever `MAX_TOME` : il protège les séries de livres. Écrire une fonction à part pour les magazines (`issueNumber`, jusqu'à 9999), et l'utiliser dans `js/search.js`, `js/verify.js` (motif `\d{1,3}`), le tri et la proposition du suivant.
- **Pas de tomes manquants pour un magazine** : l'écarter de `missingTomes`, `reservedPlaces`, `seriesAlbum`, `js/trophies.js` et `js/expeditions.js`. Un Spirou n° 4000 créerait sinon 3 999 cases vides.
- **Tables par type** à compléter : `js/spine.js` (largeur, couleur, proportions, hauteur), `js/merge.js` (sources), `js/insights.js`, `js/spreadsheet.js`, `js/nature.js`, `js/store/core.js` (`ajoutType`), `js/completion.js` (ne pas réclamer un auteur). Chercher `livrejeu` pour toutes les trouver.
- La « fiche » et la « nature » : `planches` convient sans doute mieux que `texte` (la place dans la série d'abord). À juger à l'écran.
- Un magazine compte-t-il dans le Bilan, le gardien, les genres et les trophées de lecture ? **À demander** ; par défaut **[proposé]** : dans les totaux, mais pas dans les goûts ni les trophées.

### Fait quand

- Dix numéros d'un même titre s'ajoutent à la suite sans retaper le titre.
- Spirou 4000 s'ajoute, se trie et se cherche, sans place réservée ni « il manque ».
- Casus Belli 13 (1983) et Casus Belli 13 (2013) coexistent sans être dits doublons.
- Hors ligne, la saisie libre fonctionne.

## 4. S171 : le code-barres de presse

**Objectif : un scan donne le titre, le numéro et le prix.**

### Format

La presse française n'utilise pas 977 mais **378** (parfois 379) :

```
378 15488 0595 7  +  03370
    titre prix  clé   numéro de parution
```

**[mesuré]** sur *Science & Vie Découvertes* n° 337, à 5,95 €. L'extension semble contenir le numéro sur quatre chiffres (0337), puis un chiffre dont le sens n'est pas établi.

**Un seul exemple lu.** D'après un fabricant de codes (technicod.com), les quatre chiffres peuvent aussi porter une date (AAMM, AASS, MMJJ). Donc :

- proposer le numéro, ne jamais l'enregistrer sans confirmation la première fois pour un titre ;
- s'il est très loin des numéros déjà possédés, le demander ;
- mémoriser dans la fiche de titre la lecture confirmée.

La presse étrangère garde **977** : l'ISSN sans sa clé, à recalculer, sans prix, avec une extension de 2 ou 5 chiffres.

### Le défaut actuel

`isPeriodical` ne connaît que `977`. Deux numéros français du même titre et au même prix ont donc le même EAN : l'application répond « Ce code est déjà dans la bibliothèque : rien n'a été ajouté ». L'étendre à `378` et `379` corrige d'un coup ses usages (`duplicates`, `work`, `diagnosis`, `sources/index`, `ui/scan`, `ui/queue-panel`).

### À écrire

- **`js/press-code.js`** (pur) : `parsePress(ean, extension)` → `{ titre: '15488', prix: 5.95, numero: 337, issn }`.
- **Retrouver le titre** par le code titre, pas par l'EAN entier : un changement de prix change l'EAN. Au premier scan d'un titre inconnu, demander le magazine une fois et ajouter le code à `codes`.
- **La file du Scanner est rangée par code** (`users/{uid}/rafale/{code}`) : deux numéros du même titre s'écraseraient. Pour un périodique, ajouter le numéro à la clé, ou un identifiant s'il n'est pas lu. Revoir `canonical`, `newEntry` et `queuedMatches`.
- **Prix** : à l'euro seulement. Avant 2002 le code peut porter des francs **[non vérifié]** : sans date de parution postérieure à 2001, proposer le prix sans le remplir.

### Lire l'extension

`BarcodeDetector` n'a pas de format pour elle, et la classe du polyfill n'expose pas l'option. En revanche `zxing-wasm` 3.1.9, que le polyfill 3.2.6 charge déjà, la lit **[mesuré, en JavaScript]** :

```js
readBarcodes(image, { formats: ['EAN13'], eanAddOnSymbol: 'Read' })
// text: '378154880595703370', extra: '{"EanAddOn":"03370"}'
```

- Garder la lecture actuelle pour tout le reste. Quand un code 378, 379 ou 977 est lu, relire l'image avec `zxing-wasm/reader`, pendant deux secondes au plus ; sinon demander le numéro.
- Ce n'est pas une nouvelle bibliothèque, mais un import direct d'une dépendance déjà chargée. Épingler `zxing-wasm@3.1.9` ; l'adresse exacte du module sur jsDelivr est à vérifier. Son préfixe est déjà dans `PINNED` (`sw.js`).
- **Attention à la concaténation** : `text` contient code et extension (18 chiffres), `parseCode` le refuserait. Séparer avant.

### Piège du terrain

Des magazines viennent de médiathèques : leur étiquette est aussi un code-barres. Garder les formats actuels, et préférer un code 378, 379 ou 977 quand plusieurs sont visibles (la lecture prend aujourd'hui le premier).

### Fait quand

- *S&V Découvertes* 337 : titre, numéro et prix sans rien taper, au second numéro du titre.
- Deux numéros au même prix s'ajoutent, en ligne comme hors ligne, sans s'écraser dans la file.
- Au moins cinq magazines réels d'éditeurs différents ont été scannés sur le téléphone ; les résultats sont dans `docs/analyse.md`.

## 5. S172 : le texte lu

**Objectif : chercher « Sepultura » et trouver New Noise n° 73.**

### Un seul geste : « Ajouter du texte »

Pas une étape « Sommaire ». La bonne page varie : le dos pour *J'aime lire Max*, la couverture pour *New Noise*, une double page pour *S&V Découvertes*. Deux entrées :

1. **Coller** : sommaire copié d'un site, ou texte lu par Google Lens. À faire en premier : aucun moteur, et cela répond au « en ligne d'abord ».
2. **Photographier** : OCR sur l'appareil.

Présent sur la fiche de tout volume, et dans l'ajout d'un objet sans code ou inconnu des sources.

### Données

```js
textes: [{ id, texte, date, origine: 'ocr' | 'colle' | 'saisi', url }]   // url : page copiée, facultatif
```

- **Texte brut**, corrigeable, pas de découpage en articles. **[décidé dans le principe]** : l'OCR est assez bon pour chercher, pas pour produire un sommaire propre.
- Plafond **[proposé]** : 6 000 caractères par texte, cinq textes par volume. Tous les volumes sont chargés en mémoire.
- **Ne jamais le publier** : `js/showcase.js` et `js/circle.js` recopient des champs choisis ; vérifier que `textes` n'y entre pas, et l'écrire dans un test.
- Recherche : l'ajouter à part de `buildText`, **après** les autres correspondances, avec l'extrait trouvé (« …SEPULTURA… 076 »). Un mot perdu dans un sommaire ne doit pas passer devant un titre.
- Le gardien, les goûts, les univers et les suggestions n'en tirent rien.

### Parcours photo

1. Prendre une ou plusieurs photos, **en pleine résolution** (`photoToDataUrl` réduit à 480 px : ne pas l'utiliser ici).
2. **Entourer la zone de texte** et tourner si besoin.
3. OCR, puis texte à côté de la photo, corrigeable.
4. « Garder ce texte » : le texte entre dans la fiche, **la photo est effacée**.

- Photos en attente dans **IndexedDB**, sur l'appareil seulement : jamais dans Firestore, ni dans la sauvegarde. Aucune base de ce genre n'existe encore dans l'application.
- **Effacées à la validation ou à l'abandon, jamais juste après l'OCR.** Afficher le nombre de photos en attente, et prévenir qu'elles disparaissent avec les données du navigateur (`navigator.storage.persist()` à essayer).
- La relecture peut attendre : dix numéros photographiés, relus plus tard.

### Le moteur

**Dépendance nouvelle : `tesseract.js` 7.0.0** (Apache 2.0), chargée au premier usage seulement. Elle est déjà envisagée dans `docs/strategie-produit.md` ; **demander l'accord explicite de l'utilisateur avant de l'ajouter** à `CLAUDE.md`.

- Poids relevé : moteur 3,8 Mo, français 0,7 Mo (`@tesseract.js-data/fra`, `4.0.0_best_int`, à ne pas confondre avec `4.0.0`, 6 Mo), script et worker environ 0,2 Mo.
- Épingler toutes les adresses (script, worker, moteur, langue) et les ajouter à `PINNED`.
- Rien n'est envoyé : à écrire dans l'interface.

### Mesures [31 décembre 2026, sept photos, 1666 × 2212, lumière du soir]

| Photo | Page entière | Zone recadrée et contrastée |
|---|---|---|
| New Noise 73, ours | partiel, ISSN **faux** d'un chiffre | presque parfait, ISSN juste |
| New Noise 73, sommaire | presque rien | moyen : un reflet efface des noms |
| New Noise 73, liste en couverture | 13 noms exacts sur 21, 5 presque | |
| S&V Découvertes 337, sommaire | bon sur un fond uni | bon sur le vert et l'orange, mauvais sur le rouge et le bleu à reflets |
| J'aime lire Max 246, dos | la plupart des titres, en deux passages | titres manquants retrouvés |
| J'aime lire Max 246, date et n° | « N246 / Juin / 2019 » | « N 246 / Juin / 2019 » |
| Titres stylisés des couvertures | presque rien | |

Moins de deux secondes par passage sur un serveur ; **le téléphone n'a pas été mesuré**.

Ce qui en découle :

- **Le recadrage est le réglage le plus utile**, avant tout traitement d'image.
- Le meilleur canal change avec le fond (bleu inversé pour l'ours, vert pour l'orange, rouge inversé pour le bleu-vert). Essayer gris, puis un canal inversé, et garder la meilleure confiance ; **pas plus de trois passages**.
- `psm 6` pour un bloc, `psm 3` pour une page à colonnes, `psm 11` pour du texte épars.
- Un conseil à l'écran, une fois : page à plat, lumière de côté, sans reflet.
- La ligne imprimée près du code (« M 03868 - 246 - F: 6,50 € ») est un **secours** quand le code-barres ne se lit pas : titre et numéro y ont été lus justes, deux fois sur deux ; le prix, non.

### Pour les livres introuvables

Depuis « ISBN inconnu », une photo de la page de titre ou de copyright. Le texte lu sert à **proposer**, jamais à remplir seul :

- un ISBN ou un ISSN n'est retenu que si sa **clé de contrôle** est juste (l'ISSN mal lu de l'essai est bien rejeté par elle) ;
- un ISBN lu relance d'abord les sources, puis le titre choisi à la main dans le texte ;
- toucher une ligne du texte pour la verser dans « Titre », « Auteur », « Éditeur » ou « Année ». Pas de devinette automatique dans cette session ;
- provenance dans `sources[]` : `photo`, avec la date et les champs.

### Avant de coder : l'essai qui manque

Aucun Casus Belli, White Dwarf ni livre n'a été essayé, alors que ce sont les principaux visés. Demander à l'utilisateur **deux Casus (un ancien, un récent), un White Dwarf et deux pages de copyright**, puis les passer dans une page d'essai locale.

Seuil **[proposé]** : sur chaque sommaire recadré, au moins deux titres sur trois retrouvables par un de leurs mots. En dessous, livrer « Coller » seul et le dire.

**Ne pas mettre ces photos dans le dépôt** : il est public, et elles montrent des couvertures protégées et des tampons de médiathèque. N'y garder que les mesures.

### Fait quand

- « Sepultura », « poney » et « Tralaland » trouvent leur numéro, avec l'extrait.
- Après validation, plus aucune photo dans IndexedDB ; seule la couverture reste dans `photos/{id}`.
- Fermer l'application avant la relecture ne perd ni photo ni texte.
- L'OCR refonctionne hors ligne après un premier usage.
- Le temps par page est mesuré sur le téléphone de l'utilisateur.

## 6. Hors périmètre

- Lecture automatique de Lexicanum, Bédéthèque, Inducks, Zinio. Étendre le favori « Copier la fiche » à l'un d'eux resterait possible plus tard, après lecture de ses conditions d'utilisation.
- Import de tableur, sommaire découpé en articles, dates de parution calculées depuis la périodicité.
- Toute API d'IA (décision du 2026-12-19).

## 7. Rappels du dépôt

- Nouveaux fichiers dans `APP_FILES` (`sw.js`) ; `VERSION` suit `APP_VERSION`.
- Tests : `node --test tests/*.test.mjs` (882 réussis avant ce travail). Un fichier par session ; toute écriture synchronisée passe par `tests/synchro.test.mjs`.
- `validateItem` accepte le nouveau type et refuse un `textes` mal formé ; les anciennes fiches « Livre, magazine » restent des livres, sans conversion automatique.
- Mettre à jour `BRIEF.md` § 3, `ROADMAP.md`, `docs/analyse.md` et `docs/verifications.md`.

## 8. À demander à l'utilisateur

1. Sur l'étagère, les magazines vont-ils entre eux, ou près de leur univers (Casus avec les jeux de rôle, Spirou avec les BD) ? Par défaut : entre eux, au rayon Livres.
2. Comptent-ils dans les lectures, le gardien et les trophées ?
3. Accord pour ajouter `tesseract.js` (S172).
