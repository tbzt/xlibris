# Analyse du brief — 2026-12-16

## Accès aux sources depuis le navigateur

Appels réels du 2026-12-16 avec un en-tête `Origin` de type GitHub Pages, sans clé. À confirmer dans un navigateur en S4, avec enregistrement des échantillons.

| Source | Constat | Conséquence |
|---|---|---|
| BnF (SRU) | 200, CORS `*` | appel direct |
| Open Library | 200, CORS `*`, couvertures comprises | appel direct |
| MusicBrainz | 200, CORS `*` | appel direct |
| Cover Art Archive | 200, CORS `*` sur l'image | appel direct |
| Discogs | 401 sans jeton, CORS `*` | appel direct avec jeton, à confirmer |
| API Anthropic | CORS `*` avec l'en-tête `anthropic-dangerous-direct-browser-access` | appel direct |
| Google Books | CORS accepté, mais 429 : quota journalier anonyme épuisé | source peu fiable sans clé |
| Google Books, couvertures | 200, pas d'en-tête CORS | affichables, mais couleur dominante non calculable |
| Comic Vine | 401 sans clé, pas d'en-tête CORS | relais probable ; JSONP à vérifier avec une clé |
| RPGGeek | 403 (page anti-robot), pas d'en-tête CORS | relais probable ; à vérifier avec le jeton |

Le point ouvert 2 du brief se réduit donc à RPGGeek et Comic Vine.

## À trancher

1. **Clés et origine partagée (avant S1).** `localStorage` est commun à tous les sites de `tbzt.github.io`. Les autres projets Pages du compte (Ardoise, chimere, recohero, GNomon…) pourraient lire les clés de xlibris, et inversement. Remède : un domaine personnalisé ou un compte/une organisation dédiés.
2. **Accent vélin (S7).** `#8A6420` sur la carte `#EBE3D5` donne 4,20:1, sous le seuil AA de 4,5:1 ; la maquette l'emploie pour le prix. `#825E1D` donne 4,62:1. Sans effet en S2 : aucun texte en accent sur la carte. À régler avant l'affichage des prix (S7).
3. **Polices — réglé le 2026-12-19.** Cormorant Garamond et Inter (v21, licence SIL OFL 1.1) sont hébergées dans `fonts/`, sans appel à Google Fonts. Seuls les jeux latin et latin étendu sont inclus (252 Ko) ; le second ne se charge que si un texte l'exige.
4. **Google Books (S4).** Ajouter une cinquième clé, ou se passer de cette source.
5. **Relais (S4/S6).** Cloudflare Worker pour RPGGeek et Comic Vine, qui verrait passer leurs clés, ou saisie manuelle pour ces types.

## Lacunes du modèle de données

- Musique : pas de champ artiste ni label. Le jeu fictif utilise `auteurs` et `editeur`.
- Sauvegarde : ajout de `id` dans chaque item, l'identifiant Firestore n'étant pas dans le document.
- `estimation` n'a pas le marqueur `deduit` que `CLAUDE.md` exige.
- Saisie manuelle d'un titre absent de toutes les sources : aucun flux prévu.

## Choix faits en S0

- `js/store.js` conserve les items dans `localStorage` ; S1 le remplace par Firestore.
- Un import contenant un item invalide est refusé en entier.
- L'inventaire de l'accueil est provisoire ; l'étagère arrive en S2.

## Choix faits en S2

- Numéro de tome en crème et non en doré : le doré de la maquette tombe à 2,5:1 sur le cuir ocre.
- Pile à lire : filet vert-de-gris et plus épais, pour ne pas reposer sur la seule couleur.
- Couleur de repli, sans couverture : un des sept cuirs de la maquette, choisi d'après la série ou la gamme.
- Les volumes en wishlist sont masqués par défaut (filtre Possession) ; affichés, ils portent un contour en pointillé.
- Rangements Univers et Teinte laissés à S3, appui long à S10, prix à S7 et S9.

## Choix faits en S1

- SDK Firebase 13.5.1 depuis `www.gstatic.com`, version épinglée dans `js/store.js`.
- Connexion par fenêtre (`signInWithPopup`) et non par redirection : la redirection échoue quand le site (`tbzt.github.io`) et le domaine d'authentification (`firebaseapp.com`) diffèrent, à cause du cloisonnement du stockage par les navigateurs.
- Les écritures ne sont pas attendues : hors ligne, Firestore ne les confirme qu'au retour du réseau. L'interface se met à jour sur la copie locale ; une erreur serveur s'affiche dans l'en-tête.
- L'identifiant d'un item est celui du document Firestore ; il n'est pas répété dans le document, mais figure dans les sauvegardes.
- `updateItem` fusionne : les objets sont complétés, les tableaux remplacés, `dates.maj` est mis à jour.
- Les réglages UI sont copiés dans `localStorage` pour afficher le bon thème avant la connexion.
- La configuration Firebase est publique par nature ; `firestore.rules` garde une copie des règles publiées dans la console.

## Essais S1 (2026-12-19, sur le compte réel, localhost)

Réussis : connexion Google, jeu fictif chargé puis retiré, ajout, fusion, suppression, étagère mise à jour en direct, accès refusé à un autre compte et hors de `users/` (lecture et écriture), coupure réseau simulée (`disableNetwork`) avec écriture locale puis envoi au retour, thème relu depuis Firestore après effacement de la copie locale, déconnexion. Collection laissée vide.

Console : avertissements « Cross-Origin-Opener-Policy would block the window.closed call » pendant la connexion. Ils viennent de la surveillance de la fenêtre Google par Firebase et n'ont pas empêché la connexion.

Non vérifié : vrai mode avion, deux appareils en même temps, Firefox, connexion sur le site publié et sur Chrome Android.

## Choix faits en S3

- Le rangement (Type, Univers, Teinte) s'applique à l'étagère et au mur ; la liste se trie par colonne et masque ce choix. Vue et rangement sont des réglages synchronisés.
- Teinte : tri par tranches de 20° de teinte, du clair au foncé, gris en dernier. Les volumes d'une série partagent leur couleur et restent donc groupés.
- Mur : une pile par série ou gamme avec son compteur ; toucher la pile la déplie sur place (bouton « Replier »). Sans couverture, plaque de cuir titrée.
- Liste : colonnes Univers et Année masquées sous 40rem ; valeurs vides toujours en fin de tri.
- Transitions : API View Transitions (Chrome, Firefox récent), 0,4 s, désactivées si l'utilisateur réduit les animations. Au-delà de 300 volumes affichés, simple fondu.
- La fiche n'est redessinée que si le volume affiché change (ses détails restent ouverts pendant une recherche).

## Essais S3 (2026-12-19, compte réel, localhost)

Réussis : trois rangements à l'étagère et au mur, piles dépliées et repliées avec focus conservé, tri de la liste dans les deux sens, réglages enregistrés dans Firestore, thème nuit, mobile sans débordement horizontal. Rendu de 1 200 volumes : 45 à 140 ms selon la vue. Jeu fictif retiré, réglages remis à vélin, étagère, type.

Non vérifié : fluidité des animations (panneau d'aperçu en arrière-plan), Firefox, lecteur d'écran.

## S4 — sources livres (2026-12-19)

Adaptateurs : `js/sources/bnf.js`, `js/sources/openlibrary.js` ; outil `js/isbn.js` ; écran « Essai des sources » (`#/sources`) ; tests navigateur `tests/navigateur.html`.

- CORS vérifié depuis `https://tbzt.github.io` : BnF, Open Library et ses couvertures répondent directement. Google Books lisible mais quota anonyme épuisé (429) : pas d'adaptateur sans réponse réussie.
- BnF : ISBN indexé tel qu'imprimé, d'où une requête sur l'ISBN-13 et l'ISBN-10. Série = zone 461 numérotée ; 225 seule = collection d'éditeur. Recherche texte non classée : tri local par pertinence. 0,4 à 5,5 s par requête.
- Open Library : accents décomposés (normalisés en NFC) ; `search.json` décrit l'œuvre, pas l'édition.
- Mesure sur 15 ISBN : BnF 13/13 livres français, 0/2 anglophones, aucune couverture ; Open Library 7/15, anglophones compris, couverture à chaque fois ; ambiguïté 1/15 (Germinal, même ISBN pour trois éditions).

- Fiabilité : Open Library a dépassé une fois le délai de 12 s (essai Germinal dans l'écran d'essai), alors qu'elle répondait en 0,3 s juste avant. Le flux d'ajout (S5) ne doit pas attendre la source la plus lente pour afficher un premier résultat.

Décisions validées le 2026-12-19 :
1. Ambiguïté (point ouvert 1) : l'application retient la première notice et propose les autres éditions d'un geste (à réaliser en S5).
2. Relais (point ouvert 2) : aucun pour BnF et Open Library ; à rouvrir en S6 pour RPGGeek et Comic Vine.

Reste : Google Books (clé de l'utilisateur ou API activée sur le projet Google Cloud).

## S5 — scan (2026-12-19)

- Polyfill : paquet `barcode-detector` 3.2.6 (MIT, ponyfill), qui s'appuie sur `zxing-wasm` 3.1.9 ; le fichier `.wasm` (≈ 960 Ko) vient de jsDelivr, version épinglée par le paquet. Chargé uniquement si `BarcodeDetector` est absent ou ne lit pas l'EAN-13. Chromium Linux n'a pas de détecteur natif : polyfill vérifié, EAN-13 généré lu en 267 ms (téléchargement compris).
- Entrées : caméra arrière (lecture toutes les 150 ms, un même code n'est signalé qu'une fois tant qu'il reste visible), photo (`<input type="file">`, utile sur ordinateur sans webcam), saisie d'un ISBN ou d'un titre.
- Vérifier : verdict immédiat « Déjà possédé / En wishlist / Absent » à partir de la copie locale (fonctionne hors ligne) ; ISBN-10, ISBN-13, tirets et UPC reconnus comme un même code (`findByCode`). Aucune écriture.
- Ajouter : sources interrogées en parallèle, fiche affichée dès la première réponse ; un code déjà présent n'est pas ajouté ; plusieurs notices → première retenue, autres éditions en boutons radio (décision S4) ; aucune notice → saisie du seul titre. Type mémorisé dans les réglages (`ajoutType`).
- Fusion (`js/merge.js`) : chaque champ vient de la première source qui le fournit, dans l'ordre `SOURCE_PRIORITY` du type ; `sources[]` liste les champs réellement retenus de chaque source.
- Le type (livre, BD, JdR…) n'est pas déduit : les sources ne le disent pas de façon fiable ; il reste au choix de l'utilisateur, prérempli avec le dernier utilisé.
- Les disques (EAN hors 978/979) sont signalés comme non pris en charge jusqu'à S7.
- Open Library ne répondait plus du tout le 2026-12-19 vers 17 h (curl : 20 s sans réponse) ; l'ajout fonctionne avec la BnF seule.
- Caméra validée par l'utilisateur sur son téléphone (site publié). Non vérifié : lequel des deux lecteurs (natif ou polyfill) le téléphone a utilisé.

## S6 — fiches, prêts, couvertures (2026-12-19)

- Modèle : `prets: [{ a, depuis, rendu }]` (prêt en cours = sans `rendu`), `manuel.photoCouverture` (date de la photo). Validés par `validateItem`.
- Modification : formulaire dans la fiche (`js/ui/record-edit.js`, logique pure dans `js/item-edit.js`). L'item est réécrit en entier (`saveItem`) pour qu'un champ vidé disparaisse. Les champs de `meta` et `ids` réellement changés s'ajoutent à l'entrée `sources[]` « manuel » : une future mise à jour depuis les sources devra les respecter. Pendant la saisie, la fiche n'est pas redessinée par la synchronisation.
- Suppression : en deux temps (le bouton devient « Confirmer… »), supprime aussi la photo.
- Prêts : « Prêter » (à qui, depuis quand) n'apparaît que pour un volume possédé ; « Marquer comme rendu » ; prêts passés dans la fiche ; filtre « Prêt » ; mention dans le mode Vérifier et dans le nom accessible des dos.
- Photo de couverture : réduite à 480 px de côté, JPEG ≈ 20 à 60 Ko pour une vraie photo (plafond 200 Ko), dans `users/{uid}/photos/{id}` — Firestore, pas Storage. Lue à la demande et gardée en mémoire ; la copie hors ligne de Firestore la garde après une première lecture. La teinte du dos est calculée depuis la photo. Priorité d'affichage : photo, puis adresse d'image, puis plaque de cuir.
- Adresse d'image : champ libre, avec un lien « Chercher une image de couverture » (recherche d'images dans un nouvel onglet ; rien n'est appelé automatiquement). Une image hébergée ailleurs peut refuser la lecture de ses pixels (CORS) : la couverture s'affiche, mais la teinte du dos reste celle par défaut.
- GRoG : aucune API ; son `robots.txt` refuse explicitement les robots (Claude compris). Seul un lien « Voir sur le GRoG » (`/recherche?q=`) est proposé sur les fiches de JdR.
- Sauvegarde : l'export inclut les photos (`photos: { id: dataUrl }`, format inchangé, champ facultatif) ; l'import les vérifie (data URL d'image, item existant).
- Google Books (clé de l'utilisateur, `localStorage`, jamais journalisée ; échantillons sans clé dans `docs/samples/`) : 0,2 à 0,9 s par requête. Sur 12 ISBN : couverture utilisable pour les livres grand public (Astérix, Le Petit Prince, Couleurs de l'incendie, Player's Handbook), aucune pour les JdR français (Égrégore, The Heist, Arcane XV absents ; Thirsty Sword Lesbians et Jeu de rôle ! sans image). Une recherche `isbn:` renvoie parfois une autre édition sans l'ISBN demandé (L'Étranger, Germinal, Watchmen) : ces notices sont écartées. Les vignettes s'affichent mais refusent la lecture de leurs pixels (pas d'en-tête CORS) : pas de teinte de dos calculée depuis une couverture Google ; Open Library passe donc avant Google Books.
- Cohérence : Google Books attribue l'ISBN de Watchmen (9780930289232) à « Superman Kal ». `consistentPicks` (`js/merge.js`) écarte une source dont le titre ne partage aucun mot significatif avec celui de la source prioritaire ; l'écran Scanner l'indique (« écartée, titre sans rapport »).
- Formulaire : bouton « Chercher une couverture par l'ISBN » (Open Library, Google Books si clé) ; vignettes à choisir d'un clic, avec la source et le titre.
- Règles Firestore : la règle générique `users/{uid}/{document=**}` couvre déjà `users/{uid}/photos`.
- Non vérifié : photo prise avec un vrai appareil (essai avec une image générée).

## S7 — musique (2026-12-19)

- MusicBrainz (sans clé, CORS ouvert) + Cover Art Archive (CORS ouvert, pixels lisibles : la teinte du dos est calculée). Échantillons dans `docs/samples/musicbrainz-*.json`.
- Un même code est enregistré en UPC (12 chiffres) ou en EAN (13, zéro initial) selon les contributeurs : la recherche porte sur les deux formes, la fiche garde l'EAN-13 (`ids.ean`). `findByCode` traite déjà UPC et EAN comme un même code (mode Vérifier).
- Plusieurs pressages par code (5 pour le CD de Random Access Memories) : pressages officiels d'abord, puis France, Europe, monde ; les autres au choix en un geste (décision S4). Chaque pressage est décrit dans `meta.edition` (pays, date, format, référence).
- Le support (CD ou vinyle) vient du format déclaré par MusicBrainz (fait de la source, pas une déduction) ; modifiable avant l'ajout. Les fiches de musique n'ont pas de statut de lecture (BRIEF.md § 3).
- Limite d'usage : environ une requête par seconde, 503 si saturé. Les requêtes passent par une file (espacement 1,1 s) avec deux nouvelles tentatives (1,5 s puis 3 s). Le navigateur ne permet pas de fixer l'en-tête `User-Agent` que MusicBrainz demande aux applications ; les appels portent l'en-tête `Origin` du site. À surveiller.
- Mesure : 6,5 à 8,5 s entre le code saisi et la fiche (file d'attente, nouvelles tentatives, vérification des pochettes), contre 0,3 à 2 s pour les livres.
- La recherche texte du Scanner interroge aussi MusicBrainz : livres et disques sont mêlés dans les résultats.
- Discogs (jeton personnel, en-tête `Authorization: Discogs token=…`) : toute requête exige le jeton, CORS ouvert ; un jeton invalide renvoie un 401 **sans** en-tête CORS (« Failed to fetch ») : le message d'erreur le suggère. Recherche `database/search?barcode=` : réponse en ~0,5 s, inclut cassettes et pressages non officiels (écartés) ; codes-barres à comparer chiffres seuls (« 8 88837 16861 8 »). Le premier essai a été fait avec la Consumer Key puis le Consumer Secret d'une application : ni l'un ni l'autre ne conviennent.
- Ordre : Discogs prime pour les métadonnées, mais la couverture vient de Cover Art Archive (pixels lisibles, donc teinte du dos) ; les pochettes Discogs s'affichent sans en-tête CORS.
- Cote : `marketplace/stats/{id}?curr_abbr=EUR` → prix le plus bas **demandé** et nombre en vente ; relevée à la demande depuis la fiche, enregistrée dans `estimation` avec un comparable (lien vers les annonces, date, prix). Rien n'est affiché si rien n'est en vente ; l'interface précise qu'un prix demandé n'est pas un prix de vente. Confiance « moyenne » à partir de 10 annonces, sinon « faible » (règle arbitraire, à revoir). `marketplace/price_suggestions` (prix par état) répond 404 tant que le compte n'a pas de réglages vendeur : non utilisé.
- Limites constatées : certains pressages Discogs restent indiscernables dans la liste (mêmes pays, année, format, référence) ; le jeton n'est saisi que sur l'ordinateur (à saisir aussi sur le téléphone).

## Retours d'usage (2026-12-19, cinq livres scannés au téléphone)

- 9782266211871, …211888, …211895 (Pratchett, Pocket, rééditions 2011) : absents de la BnF (seule l'édition Pocket de 2000, ISBN 2-266-09971-X, y est cataloguée) et d'Open Library ; connus de Google Books, sans couverture. Sur le téléphone, la clé Google Books n'était pas saisie (clés propres à chaque appareil) : aucun résultat.
- 9782372553421 (JdR compatible Mörk Borg, Arkhane Asylum) et 9782490703258 (Antre-Monde) : inconnus des trois sources.
- Ajouts : quand aucune source ne connaît l'ISBN, « Chercher ce titre » interroge les sources par titre ; le résultat choisi fournit l'œuvre (titre, auteurs, éditeur, collection, série, tome, gamme) mais ni l'année, ni les pages, ni la langue, ni la couverture ; l'ISBN scanné est conservé ; la provenance porte `autreEdition: true`.
- Prix imprimé : champ facultatif à l'ajout (prérempli par la BnF quand elle donne un prix en euros) et dans « Modifier » ; noté `{ montant, devise: 'EUR', source: 'manuel' }`. Lecture automatique du prix sur la photo : pas d'OCR sans dépendance nouvelle ; `TextDetector` (Shape Detection API) n'est, à ma connaissance, pas disponible sans option expérimentale — non vérifié. Piste : lecture par Claude en S9 (clé Anthropic).
- Notices Google Books en double (mêmes année, pages) : plus présentées comme un choix d'édition.

## S8 — PDF (2026-12-19)

- pdf.js 6.5.438 (dernière version publiée, 2026-11-01), `build/pdf.min.mjs` depuis jsDelivr, importé seulement au premier PDF. Le worker vient d'une autre origine : pdf.js l'enveloppe lui-même dans un `blob:` (`getWorkerSrc`, vérifié dans le code de la version épinglée). Cette version utilise `URL.parse` : Chrome 126 ou plus récent ; Chrome Android à jour convient, **non vérifié sur le téléphone**.
- Le fichier est lu en mémoire (`File.arrayBuffer`) ; rien n'est envoyé ni conservé ; `isEvalSupported: false`.
- Indices, dans l'ordre : ISBN des métadonnées (titre, sujet, mots-clés) ; ISBN des 6 premières et 3 dernières pages (page de copyright, 4e de couverture) ; titre des métadonnées s'il est exploitable (« Untitled », « Microsoft Word - … », noms de fichiers .indd écartés) ; nom du fichier nettoyé (étiquettes entre crochets ou parenthèses, versions, « ebook », « FR »…). ISBN-13 : 978/979 avec clé vérifiée ; ISBN-10 seulement après la mention « ISBN ». Un PDF numérique porte souvent deux ISBN (papier et numérique) : tous sont proposés, le premier est cherché.
- Le premier indice est cherché automatiquement ; les autres restent cliquables. Pendant un import, la recherche par titre n'interroge que les sources de livres (les disques polluaient les résultats).
- Fiche créée : `supports: ['pdf']` (ou `['papier', 'pdf']`), `pdf: { lien, service }`. Si l'ISBN est déjà en fiche : bouton « Rattacher le PDF », sans doublon. Le service est déduit de l'adresse et recalculé quand le lien change dans « Modifier ».
- Essais : PDF fabriqués pour l'occasion (ISBN en page 2 avec titre « Microsoft Word » ; sans ISBN ni titre), pas de vrai PDF du commerce. PDF scannés (images seules) : aucun texte, donc seulement le nom du fichier ; PDF protégés par mot de passe : message explicite (non essayé).

## S9 — univers et estimation, sans service payant (2026-12-19)

- Décision : pas d'API Claude (facturée à part de l'abonnement claude.ai, crédits prépayés sur la Console ; jugée hors de question pour une application personnelle). Aucun code n'avait été écrit pour Claude.
- Univers : `{ valeur, deduit: false }`, saisi dans « Modifier » ; suggestions par `<datalist>` des univers déjà utilisés (sans doublon de casse ni d'accents) ; « Appliquer aussi aux autres volumes » : même série, sinon même gamme, comparées sans accents, casse ni apostrophes. Un ancien univers `deduit: true` (jeu de démonstration) reste affiché « (déduit) » jusqu'à correction.
- Estimation (livres, BD, comics, JdR) : `methode: 'manuel'`, `comparables [{ url, prix, date, source, etat, vendu }]`, fourchette min–max recalculée à chaque ajout ou retrait ; une annonce de même adresse remplace l'ancienne ; le schéma refuse une estimation sans annonce sourcée. Confiance « faible » sous 5 annonces, « moyenne » au-delà (règle arbitraire). L'interface distingue ventes constatées et prix demandés.
- Liens de recherche vérifiés le 2026-12-19 dans le navigateur : Leboncoin (`/recherche?text=`) et Vinted (`/catalog?search_text=`) affichent des résultats ; AbeBooks par ISBN répond 200 ; eBay « objets vendus » (`LH_Sold=1&LH_Complete=1`) redirige vers la connexion eBay ; Rakuten France a fermé sa marketplace le 2026-09-30 (écarté) ; Momox refuse les robots (non vérifié dans le navigateur, non retenu). Aucune lecture automatique de ces sites.

## S10 — lecture (2026-12-19)

- Statut en un geste (`js/reading.js`, `setReadingStatus`) : « En cours » pose le début (nouveau début si le livre était lu ou abandonné : relecture) ; « Lu » et « Abandonné » posent la fin ; « À lire » et l'effacement (appuyer de nouveau sur le statut actif) vident les dates. Une seule paire de dates par volume : une relecture remplace la précédente dans le bilan (limite connue, conforme au schéma du brief).
- Le schéma refuse une date mal formée et une fin antérieure au début. Musique : ni statut ni dates (masqués).
- États JdR cumulables, dans l'ordre des libellés ; filtre « États JdR ».
- Raccourcis de la collection : combinaison de filtres en un geste, compteurs sur toute la collection (pas sur la recherche en cours) ; appuyer de nouveau rend les filtres par défaut.
- Wishlist : « Je l'ai acheté » → possédé, date d'achat du jour, prix payé facultatif.
- Bilan (`#/bilan`) : par année (années trouvées dans les dates de lecture, d'achat et d'ajout) : terminés (par type, par mois, liste), pages lues (livres sans nombre de pages signalés), commencés, abandonnés, volumes ajoutés, achats datés et dépense (prix payés saisis) ; état actuel de la pile, des lectures en cours et de la wishlist. Graphique par mois en tableau HTML (accessible), barres en CSS.
- Signets et filets sur les dos : faits en S2 (`data-status`), vérifiés sur un volume passé à « Lu ».

## S11 — audit (2026-12-19)

### Contrastes (WCAG 2.1 AA, calculés depuis `css/themes.css`)

| Couple | Vélin | Acajou | Nuit |
| --- | --- | --- | --- |
| texte / fond | 13,1 | 12,7 | 13,0 |
| texte secondaire / fond | 5,1 | 6,8 | 6,1 |
| texte secondaire / carte | 4,7 | 6,2 | 5,7 |
| accent / carte | 4,85 (était 4,2) | 7,1 | 9,8 |
| bouton principal (fond / accent) | 5,3 | 7,8 | 10,6 |
| signet « en cours » / fond (3:1 requis) | 5,5 | 3,85 (était 2,5) | 4,3 (était 2,8) |

- Corrections : `--accent` du thème Vélin #8A6420 → #7E5B1C ; `--ribbon` propre aux thèmes sombres (#D9474D).
- Titres des dos : 4,9 à 10,4 sur les sept cuirs ; teintes calculées d'après les couvertures : pire cas 5,1:1 (balayage de toutes les couleurs de départ).
- `--rule` (1,3 à 1,5:1) ne sert qu'à des filets décoratifs ; les bordures des champs utilisent `--muted` (≥ 4,6:1).

### Performances (1 200 volumes fictifs, en mémoire, aucune écriture Firestore)

- Rendu : étagère 114 ms (4 825 nœuds), mur 38 ms (2 505), liste 137 ms (10 823) ; recherche plein texte 7 ms ; rangements 3 à 6 ms ; bilan 1 ms ; couleurs 1 ms. Couvertures du mur chargées en différé (`loading="lazy"`).
- Saisie dans la recherche : mises à jour regroupées par image (`requestAnimationFrame`).
- Animations des volumes coupées au-delà de 300 (S3).
- **Non mesuré** : chargement de 1 000+ documents depuis Firestore (aurait demandé d'écrire dans la base de l'utilisateur) ; mesures faites sur l'ordinateur, pas sur le téléphone.

### Accessibilité et ergonomie

- Audit scripté des écrans Collection, fiche, Modifier, Scanner, Bilan, Réglages, Essai des sources : aucun bouton sans nom, aucun champ sans libellé, aucune image sans `alt`, aucun identifiant en double, aucun `aria-controls` cassé ; un seul `h1` par écran, titres en ordre ; `lang="fr"`.
- Cibles tactiles : liens de recherche d'annonces portés à 44 px de haut ; les liens dans une phrase relèvent de l'exception « en ligne » (WCAG 2.5.8).
- Mobile (375 px) : pas de défilement horizontal ; fiche lisible.
- **Non vérifié** : lecteur d'écran réel (NVDA, TalkBack), navigation complète au clavier sur chaque écran (vérifiée en S2–S3 pour la collection).

## S13 — bibliothèques (2026-12-20)

Décisions (voir `docs/proposition-famille.md`) : D1 a, D2 a, D3 a, D4 a.

### Données

- `libraries/{libId}` : `nom`, `proprietaire`, `membres { uid: rôle }`, `membresIds [uid]` (pour la requête `array-contains`), `creeLe`. Volumes et photos en sous-collections.
- Bibliothèque principale : identifiant = identifiant du compte ; sa création est idempotente.
- Lectures personnelles : `users/{uid}/lectures/{libId}__{itemId}` = `{ lecture, etats, volume, bibliotheque, item, maj }`. Le store retire `lecture` et `jdr.etats` du volume à l'écriture (`splitItem`) et les replace à la lecture (`overlayItem`) : les écrans n'ont pas changé. `volume` (titre, tome, auteur, type, pages) permet au Bilan de compter les lectures de toutes les bibliothèques sans les ouvrir.
- Réglage `bibliotheque` : bibliothèque affichée (sinon la principale).
- Migration : au premier lancement, copie de `users/{uid}/items` et `photos` vers `libraries/{uid}/…`, statuts vers `lectures` ; marqueur `users/{uid}/settings/migration`. L'ancienne copie reste jusqu'à sa suppression par l'utilisateur (Réglages → Bibliothèques → Ancien emplacement).
- Sauvegarde : format inchangé (version 1) + champ `bibliotheque { nom }` ; les items portent les statuts de qui exporte.

### Règles (firestore.rules, version 2)

- `allowed()` : administrateur (uid inscrit dans les règles et dans `js/firebase-config.js`) ou courriel Google vérifié présent dans `config/acces.emails`. La liste est dans Firestore, pas dans le dépôt public.
- Bibliothèque : lecture par les membres (et lecture d'un document absent, pour savoir si la principale existe) ; création avec soi-même seul propriétaire ; mise à jour limitée au nom (S13) ; suppression par le propriétaire. Volumes et photos : lecture par les membres, écriture par propriétaire et éditeurs.

### Constats

- **Lots d'écritures** : un lot de 25 volumes dont chaque règle lit la bibliothèque (`get()`) passe ; la lecture d'un même document n'est comptée qu'une fois par requête. Lots gardés à 450 opérations (non vérifié au-delà de 25).
- **Course à la création** : la compensation de latence montre une bibliothèque créée avant que le serveur l'ait enregistrée ; écouter ses volumes à ce moment est refusé par les règles, et une écoute refusée s'arrête définitivement. Correctif : une bibliothèque `pending` ne s'ouvre qu'à l'instantané suivant, et une écoute refusée est relancée trois fois.
- **Migration** : déclenchée par l'absence du marqueur (et non de la bibliothèque), pour reprendre une migration interrompue.
- Vérifié en réel : 10 volumes identiques à l'ancienne copie (comparaison champ par champ), 5 statuts devenus personnels, bibliothèque d'essai créée, affichée, renommée, supprimée (volume et lecture compris), Bilan sur deux bibliothèques.
- **Non vérifié** : un compte non autorisé (pas de second compte Google disponible pendant la session) ; hors ligne lors de la première ouverture (la migration demande le réseau) ; suppression de l'ancienne copie (laissée à l'utilisateur).

## S14 — partage (2026-12-20)

### Données et règles (firestore.rules, version 3)

- `invitations/{libId}__{courriel}` : `email` (minuscules), `bibliotheque`, `nom`, `role` (lecteur | editeur), `proprietaire`, `de`, `cree`. Collection de premier niveau : les requêtes `email ==` (invité) et `proprietaire ==` (propriétaire) n'exigent ni index de groupe de collections ni `get()` dans les règles de liste.
- Bibliothèque, mise à jour : `membresIds` doit toujours correspondre aux clés de `membres`, le propriétaire ne change pas, rôles connus uniquement ; puis l'un des trois cas :
  - propriétaire : nom, membres, rôles, `profils` ; il reste propriétaire ;
  - invité : ne s'ajoute que lui-même, avec le rôle de l'invitation adressée à son courriel (lue par `get()`), dans le même lot que la suppression de l'invitation (les règles voient l'état d'avant le lot) ;
  - membre non propriétaire : ne retire que lui-même.
- `profils { uid: { nom, email } }` : noms affichés dans la liste des membres, écrits par chacun pour lui-même (et par le propriétaire).
- Lecteur : `saveReading` n'écrit que `users/{uid}/lectures` ; fiche sans Modifier, prêt, estimation, achat ; scanner sans ajout ; import et jeu fictif désactivés.
- Vérifier : bibliothèques autres que l'affichée lues une fois à l'ouverture du scanner, gardées 10 minutes (quota de lectures) ; verdict « possédé ici » > « possédé ailleurs » > « wishlist ici » > « wishlist ailleurs » > absent (`verdictAcross`).
- Administrateur : inviter un courriel l'ajoute aux comptes autorisés.

### Vérifié / non vérifié

- Vérifié en réel : invitation (courriel normalisé, ajout aux comptes autorisés, panneau de partage), annulation ; Vérifier depuis chacune de deux bibliothèques (trois verdicts) ; bibliothèque d'essai supprimée, liste des comptes autorisés remise à son état initial.
- **Non vérifié** (second compte nécessaire) : acceptation et refus d'une invitation, consultation en lecture seule, changement de rôle, retrait d'un membre, départ volontaire. Les essais d'écritures interdites (rôle « propriétaire » dans une invitation, départ du propriétaire, changement de propriétaire) n'ont pas été lancés sur la bibliothèque réelle.
- Limite : un lecteur ne voit pas l'estimation de valeur (les blocs d'estimation mêlent affichage et actions) ; les autres champs (prix payé, notes, prêts) restent visibles dans Détails, conformément à D1.

## À prévoir

- **Application hors ligne.** Firestore garde les données, mais sans service worker la page elle-même (HTML, JS, SDK) ne se charge pas sans réseau. Nécessaire pour la vérification en boutique (S5).
- **Verrouiller les règles sur ton compte.** Les règles actuelles laissent tout compte Google créer ses propres données dans le projet (consommation du quota gratuit). Remplacer la condition par `request.auth.uid == uid && uid == 'nmSexk9XjVaFTSERdA13oHBVw333'`.
- **Versions mélangées après publication.** GitHub Pages sert les fichiers avec `Cache-Control: max-age=600`. Pendant dix minutes après un envoi, un navigateur peut combiner anciens et nouveaux modules et échouer au chargement (constaté en local). Le service worker prévu pour le hors-ligne réglera aussi ce point.
- **Appareil partagé.** La déconnexion ne vide pas la copie locale de Firestore.

## S17 — sources JdR françaises (2026-12-20)

- BnF : sur 21 notices « [Recueil. …] » JdR de 2024, une seule a un ISBN (coffret Emysfer) ; les volumes d'un recueil ont leurs propres notices. Gain du correctif : les coffrets. Auteurs des recueils en 702 (rôle 070) : repris seulement si 700/701 sont vides.
- Wikidata : la recherche d'entités (`wbsearchentities`, ~0,3 s) puis une requête SPARQL limitée aux entités trouvées (0,1 à 1 s, jusqu'à 6 s à froid) ; une requête SPARQL seule sur les libellés prenait 3 à 7 s. Correspondance exacte du libellé ou d'un alias (casse et accents ignorés) : pas de lien approximatif. Univers : P1434, puis P8345, puis P144 ; renseigné pour environ 140 des 1 513 jeux reliés au GRoG (jeux sous licence surtout).
- Boutique Black Book : application React ; la page de recherche renvoie le catalogue sans filtre, le filtrage passe par une API GraphQL interne non documentée, écartée. Les pages produit, rendues côté serveur, portent un JSON-LD `Product` (nom, `gtin13`, marque, images, prix, propriétés « Année de sortie », « Langue ») et un fil d'Ariane qui se termine par la gamme.
- Philibert : JSON-LD `Product` (nom, `gtin`, images, prix), sans marque ; l'éditeur est la rubrique qui suit « Par éditeurs » dans le fil d'Ariane. Les adresses de pages produit se terminent par l'EAN. Recherche interdite par `robots.txt`.
- Relais : d'abord testé sous Node (même code), puis déployé par l'utilisateur sur son compte Cloudflare (tableau de bord, copier-coller) le 2026-12-20. Essais réels : pages Black Book et Philibert lues (0,3 s, 0,1 s en cache), en-tête CORS pour `https://tbzt.github.io` ; refus : recherche Philibert et forum du GRoG (400), site inconnu (400), autre origine ou origine absente (403) ; lecture depuis l'application servie en local (`fromUrl`). Aucune page du GRoG demandée par Claude. L'adresse du relais n'est pas consignée dans le dépôt (Réglages, `localStorage`).
- Éditeur probable : préfixe d'éditeur calculé avec les tranches officielles (Black Book 978-2-38678, Posidonia 978-2-490807) ; égalité entre deux éditeurs : aucune proposition.
- GRoG : non consulté par Claude (son `robots.txt` exclut les assistants d'IA). Conditions lues par l'utilisateur (usage non commercial admis) : pages des jeux et recherche admises par le relais ; lecteur écrit d'après trois fiches d'ouvrage enregistrées par l'utilisateur (supplément, coffret, kit de démo) : pas de JSON-LD, mais meta `og:` et `book:` (ISBN, date) et une colonne « Références » régulière ; titres à article rejeté (« France des Ombres (La) ») remis à l'endroit ; ISBN parfois mal découpé (« 978-2916323-12-1 »), relu chiffres seuls. Les pages de gamme (`/jeux/<jeu>`, liens Wikidata) ne sont pas des fiches d'ouvrage. **Non essayé par le relais** : aucune page du GRoG demandée par Claude.

## S170 — magazines (2026-12-31)

- **BnF, périodiques** : `bib.title all "…" and bib.recordtype any "per"` répond au navigateur sans relais. Le catalogue connaît les titres, pas les numéros. La zone 207 porte une sous-zone `$a` par numérotation (« N° 1 (1980)-n° 122 (1998) », « n.s., n° 1 (2000)-n° 39… ») : c'est elle qui sépare les quatre Casus Belli, sous une seule notice et un seul ISSN. L'éditeur est rapproché de sa période par les années de la zone 210. Zone 326 : périodicité, souvent absente. Les collections de livres (« Collection "Okapi" ») n'ont ni 207 ni 326 : elles passent après, sans être cachées.
- **Numéro** : gardé en texte. `MAX_TOME` (300) protège les séries de livres d'un tome mal lu ; les magazines ont leur propre lecture, jusqu'à 9999.
- **Poids** : un quart de volume, au lieu d'une exclusion. Seuls les ordres et les seuils sont pesés, jamais un nombre affiché.
- **Code de presse** : `codeOf` ne rend rien pour un magazine, puisque le code désigne le titre.
- **Réponse lente** : la BnF a mis de cinq à neuf secondes à l'essai ; la saisie n'attend jamais.

## S171 — le code-barres de presse (2026-12-31)

- **Format** : 378 (ou 379), titre sur cinq chiffres, prix sur quatre, clé ; puis une extension de cinq chiffres. Un seul exemple réel connu : *Science & Vie Découvertes* n° 337, `3781548805957` + `03370`. L'extension y porte le numéro sur quatre chiffres ; le sens du cinquième n'est pas établi, il n'est pas utilisé. Un code 977 porte l'ISSN sans sa clé, recalculée (vérifiée sur Casus Belli et Okapi).
- **Pourquoi proposer** : ailleurs, ces quatre chiffres peuvent être une date. La première confirmation est retenue par titre (`extension` dans la fiche) ; à plus de 200 des numéros connus, le numéro se demande.
- **Lecteur** : `https://cdn.jsdelivr.net/npm/zxing-wasm@3.1.9/dist/es/reader/index.js`, option `eanAddOnSymbol: 'Read'`. Il rend l'extension dans `extra` et la colle aussi à `text`. Son `.wasm` (≈ 960 Ko) vient de `fastly.jsdelivr.net`, comme pour le polyfill. Codes dessinés lus en moins de 0,5 s, premier chargement compris, sur l'ordinateur ; le téléphone n'est pas mesuré.
- **Chargement** : au premier code de presse, ou dès l'ouverture de la caméra si la bibliothèque a des magazines ; donc aussi sur Chrome Android, qui n'avait pas besoin du polyfill. Quatre secondes au plus pour charger, deux pour lire ; ensuite le numéro se demande.
- **Même code, autre numéro** : la caméra ignore un code qui reste à l'image. Pour un magazine, après 0,6 s d'absence, elle relit l'extension et signale un numéro différent.
- **Vrais magazines scannés** : aucun encore (relevé à remplir : titre, code, extension, numéro et prix imprimés).

## S172 — le texte lu en photo (2026-12-31)

- **Poids** : environ 4,7 Mo au premier usage (moteur 3,9 Mo, français 0,7 Mo, `4.0.0_best_int`), gardés dans un cache à part (`lecteur-texte-7.0.0`) que les mises à jour n'effacent pas. Vérifié sous Chrome : chargement à froid, puis lecture avec jsDelivr coupé. jsDelivr remplacé par une copie locale pour cet essai, le réseau de la machine étant instable.
- **Moteur** : chargé par `importScripts`, donc sans CORS ; `sw.js` le redemande avec CORS, sinon sa réponse ne se garde pas. `createWorker` ne finit jamais si la langue manque : seul `errorHandler` l'annonce, d'où l'attente bornée.
- **Passages** (1.142.0, devenus le secours en 1.143.0) : gris, puis les deux canaux où l'encre se détache le mieux, trois au plus ; arrêt dès 85 % de confiance. Bornes de contraste à un pour mille : à 2 %, trois lignes sur une page blanche étaient prises pour du bruit et rien n'était lu.
- **Pages dessinées** (ordinateur) : texte noir tourné d'un quart, jaune sur bleu entouré, page de titre, ligne de presse : tout lu juste, 94 et 95 % sur les deux premières ; 3 s chargement compris, 1 s ensuite. **Cela ne dit rien des vraies pages.**

- **L'encre seule** (1.143.0, `js/page-ink.js`), après l'essai de l'utilisateur sur Casus Belli n° 48. Le papier est estimé autour de chaque point (fermeture : le plus clair alentour, puis le plus sombre de ces clairs) ; l'encre est l'écart à ce papier, dans le canal où elle se voit le mieux, puis les lignes pâles sont remontées. Ombre portée, encarts et images s'effacent. Premier passage en « page à colonnes », second en mots épars si la confiance est sous 85, la photo telle quelle si elle reste sous 50.
- **Miettes** : une ligne ne reste que si elle porte un mot de trois lettres (ou un nombre de quatre chiffres) lu à 60 % au moins.
- **Écarté** : agrandir deux fois, accentuer la netteté (aucun gain) ; repérer et redresser les lignes soi-même (pire).

Casus Belli n° 48, photos de l'utilisateur en 1666 × 2212, ombre du téléphone sur la page, lues sur l'ordinateur. Un titre compte s'il se retrouve par un de ses mots :

| Page | Zone | 1.142.0 | 1.143.0 |
|---|---|---|---|
| Sommaire, gauche | page entière | 3 sur 27 | 25 sur 27 |
| Sommaire, gauche | sommaire entouré | 21 sur 27 | 25 sur 27 |
| Sommaire, droite (floue) | page entière | 0 sur 22 | 14 sur 22 |
| Sommaire, droite (floue) | sommaire entouré | 0 sur 22 | 12 sur 22 |

Les titres manquants de la page de droite sont sur des lignes bougées (« Nightstalker », « Tamnis ») ; à gauche, sur de l'orange pâle. 2 à 3 secondes pour une zone, 7 à 11 pour une page entière, trois lectures lancées à la fois. **Temps sur le téléphone : non mesuré.**

## S178 — la photo lue d'office (2026-12-31)

- **Grandes lettres** : l'encre seule écarte comme une image tout trait trop gros. La page réduite à 700 points, traits de 40 : la couverture de Casus Belli n° 48 donne « casus » (10 % de la hauteur) ; à 450, rien ; à 1000, « asus ». « BELLI », en blanc sur l'image, et « #48 » ne sortent dans aucun essai. Un seul mot suffit pour un titre déjà connu.
- **Pièges vus sur les vraies pages** : « EN DIRECT #7 » est une rubrique, « Dans Casus Belli n° 49 » annonce le suivant. Un numéro n'est proposé que près du titre ou seul sur sa ligne.
- **Temps** : 9 à 14 s par photo sur l'ordinateur. Téléphone non mesuré.
- **Pages de livre** : essayées dessinées seulement ; aucune vraie page de titre ou de copyright.

## S179 — les contreparties des campagnes (2026-12-31)

- **Ulule** : `rewards` dans la réponse déjà lue (`/v1/projects/<slug>`) : `title.fr`, `price`, `description_fr` en HTML, un objet par point de liste (`docs/samples/ulule-contreparties.json`).
- **Game On Tabletop** : la page déjà lue porte `ul.list-rewards` : nom, prix, une phrase (« A + B + C »), mois de livraison (`docs/samples/page-gameontabletop-contreparties.html`).
- Une seule campagne relevée par site : d'autres peuvent écrire leur contenu autrement, d'où la relecture avant création. Kickstarter et Gamefound : à coller.

## Veille des nouveaux tomes — ce qui a été vérifié (2026-12-31 ; S180 : BnF et Wikidata codés)

- **Catalogue de la BnF (SRU)** : CORS ouvert ; éditeur, collection (225 $a), numéro (461 $v, 200 $h), année, ISBN. Notices fraîches : relevé le 31, des parutions du mois y sont (notice la plus récente du 22). Débit limité : trois requêtes à la fois donnent des refus 429 ; une à la fois, espacée.
- **Par auteur plutôt que par série** : `bib.author all "…" and bib.publicationdate any "2025 2026"` rend aussi l'inédit sans numéro et le nouveau cycle, que la recherche par série manque. La hauteur (215 $d) sépare le poche (18 cm) du grand format (21 à 25 cm) sans connaître la collection.
- **Notices provisoires** : celles de l'année ont leurs auteurs en 702 sans rôle ($4), donc absents des fiches ordinaires ; la veille les accepte (`newsFields`). Traducteur et auteur ne s'y distinguent pas.
- **Wikidata (SPARQL)** : CORS ouvert. Date de fin d'une série (P582, souvent absente), identifiants Bédéthèque (P8619, 635 séries) et nooSFere (P5792, 1215). En retard sur les parutions, et homonymes nombreux : utile pour savoir qu'une série est finie, pas pour annoncer un tome.
- **nooSFere** : `/livres/parutions.asp`, l'année entière des littératures de l'imaginaire en une page (700 Ko), par éditeur. Pas de CORS. Son robots.txt refuse les robots de Claude, pas les autres : à ne pas relire depuis une session. Parutions à venir non vues.
- **Bédéthèque** : `/nouveautes`, calendrier par éditeur et par mois d'après un moteur de recherche ; jamais lu.
- **Écartés** : Scifi-Universe (rien pour 2027), Inventaire.io (éditions sans date sûre), Open Library (année seule), Metron et Comic Vine (clé, éditions américaines). Google Books : non essayé, quota sans clé épuisé.
- **« Nouveautés Éditeurs » (BnF)** : parutions déclarées par les éditeurs, recherche par collection ou série. Pas de CORS ; le flux RSS ne couvre que les annonces récentes, sans collection ni ISBN ; la recherche par simple adresse n'a pas donné de résultat exploitable aux essais du jour.
- **Vérification application fermée** : `periodicSync`, Chrome seulement, application installée, fréquence décidée par Chrome selon l'usage. Non essayé.

## Lancer et tester

    python3 -m http.server 8000 --bind 127.0.0.1
    node --test tests/*.test.mjs
