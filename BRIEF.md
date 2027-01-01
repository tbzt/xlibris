# BRIEF — Tlön (cabinet de bibliophile ; « Bibliothèque » jusqu'au 2026-12-30)

## 1. Objet et usages

Outil personnel et familial (plusieurs bibliothèques par compte, membres, cercle d'amis), synchronisé entre téléphone et ordinateur. Quatre usages :

1. **Recenser** la bibliothèque et la visualiser comme des étagères bien rangées.
2. **Éviter les doublons** : vérifier en boutique, sur téléphone, éventuellement hors ligne, si un titre est déjà possédé ou en wishlist.
3. **Suivre la lecture** : pile à lire, en cours, lu ; états complémentaires pour les JdR.
4. **Estimer** la valeur de la collection, à titre indicatif (revente, ordre de grandeur pour l'assurance). Aucune valeur probante n'est recherchée.

Principe directeur : **zéro saisie obligatoire**. Les métadonnées viennent des sources en ligne ; seuls le statut de lecture et les champs facultatifs (état, prix payé, photo, justificatif, notes) relèvent de l'utilisateur.

## 2. Entrées

| Entrée | Mécanisme | Repli |
|---|---|---|
| Scan code-barres (ISBN 978/979, EAN/UPC) | `BarcodeDetector` (Chrome Android) | polyfill zxing-wasm (desktop Linux, Firefox) ; saisie du numéro |
| PDF | pdf.js : 1) métadonnées internes, 2) regex ISBN sur les premières pages, 3) nom du fichier → recherche par titre | choix manuel parmi les candidats |
| Recherche texte | titre / auteur / gamme sur les sources | — |

Depuis S52, tout objet passé dans **Ajouter** entre dans une file unique (`users/{uid}/rafale`, à la place du mode Rafale de S19) et n'en sort qu'ajouté ou retiré. Elle est triée (`js/triage.js`) : *sûr* (code exact, titre confirmé par un catalogue de référence ou par deux sources, une seule édition possible), *à confirmer* (raison en clair), *à identifier* (aucune notice, ou objet sans code gardé avec sa photo ou son titre), *en attente* (réseau).

Un seul parcours depuis la S188 : le code ou le titre est d'abord cherché dans la copie locale (« possédé / en wishlist », sans écriture) ; absent, il est proposé à l'ajout et gardé dans la file.

Le PDF n'est jamais téléversé : après identification, l'utilisateur colle le lien de partage de son cloud (Drive, Nextcloud, Dropbox…).

## 3. Modèle de données (Firestore)

```
users/{uid}/items/{itemId}
users/{uid}/settings/ui          # thème, vue, rangement par défaut
```

Les clés API ne sont **pas** dans Firestore (cf. CLAUDE.md).

```js
{
  type: 'livre' | 'bd' | 'comics' | 'manga' | 'magazine' // S170 pour le magazine ; S27 : la catégorie (js/catalog.js), rangée par rayon :
      | 'album' | 'single' | 'compilation' | 'bo'     //   Livres, Musique, Films, Ludothèque. Un livre s'affiche
      | 'film' | 'serie' | 'docu' | 'spectacle'       //   selon la forme de son genre (Roman, Essai…).
      | 'jdr' | 'jeu' | 'livrejeu' | 'jeuvideo',      //   Anciens 'cd', 'vinyle' : convertis en 'album' à la lecture.
  possession: 'possede' | 'wishlist' | 'emprunte' | 'attendu',   // S29 : emprunté à une médiathèque ; S57 : commandé, pas arrivé
  supports: ['papier', 'pdf'],            // papier, pdf, numerique, audio, cd, vinyle, cassette, dvd, bluray, boite (S27)
  ids: { isbn, ean, issn, bnfArk, olid, googleId, rpggeekId, comicvineId, discogsReleaseId, discogsMaster, mbid, mbGroupe, wikidata, bggId, pageUrl },
  meta: {
    titre, sousTitre, auteurs: [], editeur, collection,
    contributions: [{ nom, role, autorite }],   // autorite (S132), facultatif : { isni, bnf, idref }, numéros de personne lus dans la notice, jamais déduits. S131, facultatif : qui a fait quoi, traducteur et préfacier compris (js/roles.js, codes de fonction UNIMARC) ; auteurs reste la liste courte et l'emporte
    serie, tome, gamme, edition, annee, pages, langue,
    parution,                                   // S170, magazines, facultatif : « 2019-06 », ou « 2025-01/2025-02 » pour un numéro double
    hauteur,                                    // S132 : en centimètres (BnF et Sudoc, zone 215 $d)
    couvertureUrl,
    prixInitial: { montant, devise, source },  // ex. zone prix BnF ; prix du jour chez Philibert (S34)
    titreOriginal,                              // S50, traductions : « Double exposure » (BnF, zone 454)
    systeme, typeOuvrage,                       // S34, JdR : « Basic Role Playing » (Philibert) ; « Livre de base », « Supplément » (GRoG)
    joueursMin, joueursMax, dureeMin, dureeMax, ageMin, // S35, jeux : nombres ; durée en minutes ; une borne peut manquer
    mecanismes: [],                             // S35, jeux : « Cartes », « Combinaison » (Philibert)
    genre,                                      // S22 : « Roman », « Poésie », « Electronic »… (BnF 686/105, Discogs), corrigeable
    forme,                                      // S122, livres seulement, facultatif : « Roman », « Nouvelles », « Essai »… (BnF 686/105, Sudoc 608, Inventaire P7937) ; décide de la catégorie affichée ; absente, elle se lit dans le genre
    styles: [],                                 // S22, musique : styles Discogs, complétés par MusicBrainz (S120) ; S118 : tout ce qui se lit, en plus du genre unique ; S119 : ceux qui sont déduits sont listés dans sources[].styles
  },
  univers: { valeur, deduit: true },           // déduit par Claude, corrigeable
  souhait: { envie: 1 | 2 | 3, prixVise, lien }, // S25, wishlist : très envie, envie, un jour ; retiré à l'achat
  ecoute: { prefere: true, derniere: 'AAAA-MM-JJ' }, // S26, disques : personnel, gardé avec la lecture
  dos: { couleur, largeur, hauteur },          // calculés (cf. § 6)
  lecture: { statut: 'pile' | 'en_cours' | 'lu' | 'abandonne' | null, debut, fin },
  jdr: { etats: [] },                          // 'a_mener' | 'mene' | 'joue' | 'parcouru' (multiples)
  estimation: {
    min, max, devise, date, methode: 'discogs' | 'claude',
    confiance: 'faible' | 'moyenne' | 'forte',
    comparables: [{ url, prix, date, source, etat }]
  },
  manuel: { etat, prixPaye, dateAchat, photoUrl, justificatifUrl, notes },   // tous facultatifs
  resume,                                                      // texte d'une source (S187), à part des notes ; cherché en fond s'il manque (S189)
  pdf: { lien, service },
  sources: [{ nom, date, champs: [], accord: [] }], // accord (S53) : champs donnés par une autre source et confirmés par celle-ci
  preuves: { champ: [{ source, valeur }] },    // S53, facultatif : désaccords entre sources (valeur retenue d'abord), autres couvertures
  recherches: { tout, panne, precis, champs, genre, serie }, // S113, facultatif : date de la recherche (tout), d'une panne, ou des autres éditions pour le genre (precis, S123) ; les trois derniers : avant S113
  trouve: { date, champs, sources },           // S113, facultatif : réponse des sources à valider dans l'Entretien ; trouvée en fond tant que l'application est ouverte (S123, js/background-search.js)
  controle: 'AAAA-MM-JJ',                      // S53, facultatif : fiche comparée aux sources
  oeuvre: 'clé',                               // S169, facultatif : clé commune aux éditions que vous avez reliées (js/work.js) ; jamais calculée du titre et de l'auteur
  conflits: { champ: [{ valeurs, le, par }] },  // S129, facultatif : le même champ modifié sur deux appareils ; la valeur affichée d'abord
  revisions: [{ id, parents, le, par, champs }], // S129 : huit au plus, gardées à part par js/store.js (js/revision.js) ; ni dans les fiches, ni dans la sauvegarde
  dates: { ajout, maj }
}
```

Écritures (S129) : un enregistrement n'envoie que les champs changés par rapport à la fiche dont il est parti (`js/revision.js`) ; jamais de `setDoc` entier sur un volume existant. Les lectures personnelles suivent la même règle ; entre deux gestes simultanés, le plus récent l'emporte, les listes se réunissent, deux avis sont mis bout à bout. Recherche de fond : réservée à un appareil à la fois, `users/{uid}/settings/recherche` { bibliothèque: { par, jusqua, tour } } (S130, `js/lease.js`).

Magazines (S170, `js/issues.js`, `js/periodicals.js`) : une fiche par numéro, `meta.serie` = le magazine, `meta.tome` = le numéro en texte (« 58 », « 4001-4002 », « HS 3 »), `meta.titre` = l'accroche si elle est saisie, sinon « Casus Belli n° 58 ». Deux numérotations font deux noms de série (« Casus Belli », « Casus Belli (2011) »). L'EAN d'un magazine vaut pour tous ses numéros : il ne sert ni à reconnaître un doublon, ni à interroger les catalogues.
`users/{uid}/periodiques/{nom normalisé}` = `{ nom, issn, editeur, periodicite, bnfArk, premier, dernier, codes?, extension?, date }` : fiche de titre, enregistrée au premier numéro quand la BnF l'a donnée, ou au premier code scanné. `codes` (S171) : ce qui désigne le titre dans un code-barres, quel que soit le prix (« 37815488 », ou l'ISSN pour un code 977) ; `extension` : « numero » si l'extension a donné le numéro confirmé, « autre » sinon.
Code de presse (S171, `js/press-code.js`) : `users/{uid}/rafale/{EAN}-{extension}` (ou un identifiant si l'extension n'est pas lue), `{ code, ean, extension, kind: 'periodique', … }`. Le numéro et le prix tenus du code ont pour provenance `code-barres`.

Textes gardés (S172, `js/texts.js`) : `textes` = `{ [id]: { texte, date, origine: 'ocr' | 'colle' | 'saisi', url? } }` sur la fiche, facultatif ; 6 000 caractères par texte, cinq textes par fiche. Une table et non une liste : corriger un texte n'écrit que lui, et deux textes ajoutés sur deux appareils hors ligne restent tous les deux. Lus par la recherche seule ; jamais publiés (`js/showcase.js`, `js/circle.js`, `tests/s172.test.mjs`).
Photos à relire (S172, `js/page-photos.js`) : IndexedDB `bibliotheque-photos` de l'appareil, ni Firestore ni sauvegarde ; effacées quand le texte est gardé ou la photo abandonnée.
Lecture d'office (S178) : la photo garde aussi `lignes` (texte et taille), `brut` (pas encore corrigé), `joint` (sommaire gardé avec le magazine en cours d'ajout) et `objet` (photo d'un objet sans code-barres, retrouvée par la file). `js/page-clues.js` propose, rien n'entre dans une fiche sans un geste ; numéro et parution repris portent la source `photo`.

Confort (S16) : `etiquettes: []` et `manuel.emplacement` (communs) ; `avis: { note: 1-5 | null, texte }` (personnel, gardé dans `users/{uid}/lectures`) ; `manuel.doublonVu` (exemplaire voulu, n'est plus signalé comme doublon).
Cotes (S19) : `coteHistorique: [{ date, prix, devise, enVente }]` (relevés Discogs, un par jour). File du Scanner : `users/{uid}/rafale/{code}` = `{ code, kind: 'isbn' | 'objet' | 'sans-code', bibliotheque, ajoute, statut, essais, verifie?, type?, choix?, defaut?, fiche?, candidats?, refusee?, titre?, photo? }` (S52 : `code` vaut `objet-…` sans code-barres ; `candidats` garde les notices reçues).
Récit (S141 à S143), souvenirs personnels, même en bibliothèque partagée :
- `manuel.arrivee` (commun) : jour, mois ou année d'arrivée dits à la main ; `dates.possede` : jour où un volume attendu est devenu possédé.
- `users/{uid}/phrases/{id}` { bibliotheque, lecteur?, fait: { cle, rang, sur, repere, titre, date }, texte, le, maj } : la phrase vise un fait déduit ; elle le retrouve si sa date est corrigée (`js/threads.js`, attachPhrases).
- `users/{uid}/departs/{id}` { bibliotheque, volume, le, comment: 'donne' | 'vendu' | 'perdu', a?, fiche, lectures }.

Florilèges (S66) : `users/{uid}/florileges/{id}` { bibliotheque, titre, presentation, volumes: [id], mots: { id: texte }, couverture, cree, maj } ; leur vitrine a la clé `florilege-{id}` dans `users/{uid}/vitrines`.

Vitrine (S64) : `vitrines/{id}` { format, titre, publieLe, volumes } public ; `vitrines/{id}/prive/proprietaire` { uid } ; `users/{uid}/vitrines/{bibliothèque}` { id, titre, prix, liens, exclus, publieLe, empreinte }. Couvertures de tous les sites, par leur adresse, sans copie (S121) ; jamais les photos personnelles.

Diagnostic (S63) : `soupcon` { titre, date } et `verifie` { anomalie: jour }, communs, facultatifs.

Personnes sans compte (S61) : `users/{uid}/settings/lecteurs` { personnes: [{ id, nom }], parBibliotheque } ; leurs lectures portent `lecteur` et la clé `{bibliothèque}__{volume}__{personne}`.

Cercle (S82) : `liens/{uid}__{courriel}` et `catalogues/{uid}__{bibliothèque}` (formes dans `js/circle.js`) ; choix dans `users/{uid}/settings/cercle` { partages: { bibliothèque: { salles, envies } } } ; `horsCercle: true` sur un volume retiré.

Demandes d'emprunt (S78) : `libraries/{id}/demandes/{volume}__{uid}` { de, nom, item, titre, mot, pour, etat: 'demande' | 'plus_tard' | 'non' | 'prete' | 'rend', cree, maj, vu }, lue par celui qui demande et ceux qui gèrent la bibliothèque. Ex-libris : `users/{uid}/settings/profil` { nom, motif, couleur, cadre, ornement, lettrage, papier, devise } (S80), recopié dans `profils` des bibliothèques partagées ; celui d'une bibliothèque autre que la principale est dans `profils.bibliotheque` ; jamais de photo.

Où j'en suis (S75) : `suivi` { page | pourcent, le, notes: [{ date, page | pourcent, texte }] }, facultatif et personnel (`users/{uid}/lectures`), jamais partagé.

Carnet de parties (S73) : `jdr.parties` [{ date, role: 'mene' | 'joue', avec, souvenir }], facultatif et personnel (`parties` dans `users/{uid}/lectures`), jamais partagé.

Historique (S60) : `lecture.passees` [{ statut, debut, fin }] et `ecoute.passees` [jours], personnels ; `emprunts` [{ lieu, depuis, rendu }], commun.

Veille (S180) : `users/{uid}/settings/veille`, `{ [bibliothèque]: { suivis: { [clé]: { le, fait?, fin? } }, annonces: { [id]: { genre, sujet, titre, auteurs, …, reponse? } }, muets } }`, écrit par fusion ; dans la sauvegarde, jamais dans la vitrine ni le cercle.

Carnet d'écritures (S182) : `users/{uid}/settings/entretien`, `ecritures: { [clé]: { sorte: 'personne' | 'editeur', de, vers, collection?, le } }`, clé `sorte|nom normalisé` ; `vers` vide : règle fournie par l'application, arrêtée. « Deux personnes » s'écrit dans `laisses`, sous `nom:…>…`.

Provenance `relecture` (S181) : `{ nom: 'relecture', date, champs, deduit: true, styles? }`, valeurs déduites lors d'un examen de la bibliothèque demandé par l'utilisateur ; affichées « déduit », corrigeables, et admises comme preuve pour les autres volumes de la gamme (`isReviewed`, `js/evidence.js`).

Commandes (S57) : `commande: { lien, campagne, montant, commandeLe, livraison (AAAA-MM), recu }` pour un volume attendu, gardée une fois arrivé (`recu`) ; les objets d'une campagne partagent son nom, son montant vaut pour l'ensemble.

Emprunts (S29) : `emprunt: { lieu, depuis, retour, rendu }` si `possession === 'emprunte'` (lieu : « Médiathèque » par défaut ; `rendu` vide = encore chez soi) ; retiré à l'achat. `type` d'un disque : catégorie MusicBrainz (`single`, `compilation`, `bo`) déduite du groupe de parutions.
Prêts : `prets: [{ a, depuis, rendu, uid? }]` ; `uid` relie le prêt au compte d'un membre de la famille (S15).
Famille (S15) : `libraries/{id}/reservations/{volume}` = `{ par, nom, date }` (cadeau réservé, caché au propriétaire) ;
`libraries/{id}/lectures/{uid}__{volume}` = copie d'une lecture personnelle, si le membre partage ses lectures.

Statuts de lecture : non applicables à la musique (masqués). États JdR cumulables avec le statut de lecture.

## 4. Sources de métadonnées

Interface commune de chaque adaptateur (`js/sources/<nom>.js`) :

```js
export const name = 'openlibrary';
export const handles = ['livre', 'bd'];        // types couverts
export async function lookupByCode(code, keys) // → Candidate[]
export async function search(query, keys)      // → Candidate[]
// Candidate = { source, confidence, fields: {…sous-ensemble de meta/ids} }
```

`js/merge.js` fusionne les candidats en conservant la provenance de chaque champ ; priorité configurable par type.

| Type | Sources (ordre indicatif) | Clé |
|---|---|---|
| Livres FR, BD FR, JdR FR | BnF (SRU, et ses couvertures), Sudoc, Open Library, Google Books, Inventaire (S51) ; résumés : aussi Wikipédia, par Inventaire (S190) | aucune (sauf Google Books) |
| CD / vinyles | Discogs (recherche par `barcode`), MusicBrainz + Cover Art Archive | jeton Discogs |
| Films, séries (DVD, Blu-ray) | BnF (S31 : EAN en zone 073, titre avec le type de document « h ») | aucune |
| Jeux de société | BoardGameGeek XML API2 (S32, en attente) | jeton (application enregistrée) |

RPGGeek et Comic Vine, prévus au départ, sont abandonnés (S12).

Ajouts de S17 (2026-12-20), hors interface commune :
- **Fiche copiée** (`js/pageclip.js`, S36) : favori « Copier la fiche » (bookmarklet, Menu → Avancé) qui copie l'adresse et le HTML de la page affichée dans le presse-papiers ; collé dans le Scanner ou dans « Modifier », il est lu comme une page du relais (GRoG, Philibert, Black Book), sinon par le JSON-LD d'un livre ou d'un produit, sinon par les balises Open Graph. Pour les sites qui ne répondent pas au relais et les ouvrages épuisés ; rien n'est envoyé, la page n'est pas redemandée au site.
- **Wikidata, jeux de société** (`js/sources/wikidatagames.js`, S35, sans clé) : recherche par titre (jeux seulement : natures jeu de société, de cartes, de table, de stratégie) et par code-barres (`haswbstatement:P3962`) ; concepteurs, année, genre, joueurs, durée, âge, identifiant BoardGameGeek (lien « Voir sur BoardGameGeek ») ; ni éditeur (Wikidata les liste tous pays confondus) ni couverture (l'image P18 montre le jeu en cours, pas la boîte). Interrogé pour la catégorie Jeu de société ou une recherche libre.
- **Wikidata** (`js/sources/wikidata.js`, sans clé) : à partir de la gamme ou de la série, liens directs vers le GRoG, RPGGeek et la Bédéthèque, univers proposé (accepté d'un geste, marqué `deduit: true`). Depuis S152 : une requête SPARQL qui cherche et lit à la fois, mangas et livres compris (livre : titre exact et même auteur).
- **Faits de Wikidata** (`js/sources/wikidatafacts.js`, S152) : sous le titre d'une personne (par son numéro ISNI, BnF ou IdRef, jamais par son nom), d'un univers (par ses œuvres, sinon par son nom exact parmi les univers de fiction), d'une gamme ou d'une série ; lus à l'ouverture, gardés 90 jours sur l'appareil, jamais écrits dans une fiche.
- **Tomes parus** (S176) : la liste lue à la Bédéthèque remplit l'album de la série (`publishedOf`, `knownTotal` dans `js/series.js`) ; votre total passe avant.
- **Bédéthèque, SensCritique, Letterboxd** (S175) : par le relais. Une série de BD entière d'un clic (`js/sources/bedetheque-series.js`), ou toutes à la suite depuis la Collation ; la page d'une œuvre dont l'adresse est collée (`js/sources/works-pages.js`).
- **Couvertures** (S174) : un volume ajouté avant la dernière réponse des sources se complète à son arrivée (`completeLate`, `js/completion.js`) ; sans couverture, il est redemandé aux seules sources d'images (`js/sources/covers.js`), et l'image se valide à la Collation.
- **Au bon rayon** (`js/filing.js`, S173) : catégorie, série et noms repris d'après la notice et les autres volumes ; suivis à l'ajout quand c'est sûr et que rien n'a été choisi à la main, sinon proposés à la Collation. Série et tome se cherchent aussi dans les autres éditions (BnF, titre et auteur ; `findSeries`, `js/sources/editions.js`). « Collationner », dans la fiche, ouvre la carte d'un seul volume.
- **Reprise intégrale** (`js/reprise.js`, S152) : « Tout reprendre », dans la Collation, redemande chaque fiche à ses catalogues et son univers à Wikidata ; jamais par le relais, donc ni GRoG ni Philibert.
- **Pages gardées** (`js/pages.js`, S153) : `ids.pageUrl` relu. Philibert et Black Book par le relais, à la demande ; GRoG page par page, envoyée par le favori à l'onglet de l'application. Contributeurs ajoutés, champs vides à valider, `recherches.page` : jour de la lecture.
- **Pages produit** (`js/sources/productpage.js`) : adresse collée dans le Scanner, lue par le relais de l'utilisateur (`worker/`, exception de `CLAUDE.md`) ; données schema.org de Black Book Éditions et de Philibert (plus sa « Fiche technique » : création, éditeur, langue, ISBN ; gamme et catégorie Jeu de rôle d'après le fil d'Ariane, S34), fiches d'ouvrage du GRoG (`js/sources/grog.js`, usage non commercial). Dans « Modifier », la page remplit les champs vides et propose les autres valeurs ; la provenance garde le site (S34). Pour un JdR : genre, système de jeu, pages et prix (Philibert), type d'ouvrage et année (GRoG) ; la description (et le matériel du GRoG) devient la note de la fiche, ajoutée après une note existante.
- **Éditeur probable** (`js/publisher.js`) : quand aucune source ne connaît un ISBN francophone, l'éditeur le plus fréquent de la collection au même préfixe (tranches officielles de l'Agence ISBN), signalé comme déduit.

## 5. Estimation et déductions

> **Décision du 2026-12-19 : pas d'API Claude.** Univers saisi à la main (suggestions, application à la série) ; estimation des livres, BD, comics et JdR par annonces relevées à la main, chacune sourcée (adresse, prix, date). Musique : Discogs, inchangé. Le reste de cette section est conservé pour mémoire.

- **Musique** : Discogs (prix plancher, nombre en vente ; suggestions par état avec jeton).
- **Autres types** : API Claude avec l'outil de recherche web. Sortie JSON imposée : liste de comparables `{url, prix, date, source, etat}` + fourchette. Comparables sans URL rejetés. Prix demandés ≠ prix de vente : l'interface l'indique.
- **Univers** : une requête courte sans recherche web, à l'import, à partir de titre/série/éditeur/gamme. Marqué déduit.
- Coût affiché par estimation ; réactualisation à la demande (pas de tâche automatique).
- Usage ponctuel et personnel : pas d'extraction systématique de plateformes d'annonces.

## 6. Design — « cabinet de bibliophile »

Référence : maquette téléphone sur le canevas « Bibliothèque — cabinet de bibliophile ».

**Typographie** : Cormorant Garamond (titres, dos, chiffres de cote, en petites capitales ou italique) ; Inter (interface).

**Vocabulaire** (S138 à S140) : Ex-libris, Ex-dono, Souscription, Signet (la page où l'on en est), Collation (l'écran `#/entretien`, « l'Entretien » dans ce document ; sans onglet depuis S140, dans le menu, la Collection y invite ; le verbe reste « collationner »), Errata. Un mot, un sens : ne pas dire « signet » d'une étiquette.

**Classement dans une catégorie** (`js/order.js`, S138), le même dans toutes les vues : livres par auteur puis série ou titre, BD, comics et mangas par série, jeux de rôle par gamme puis édition, disques par artiste puis année, le reste par titre ; l'article en tête ne compte pas.

**Styles** (`data-style`, S68) : Classique (cette section), Rayonnage (`css/rayonnage.css`, appelé « Bibliothèque » avant S124 : meuble peint, « Sur la table », Literata et Source Sans 3) et Cabinet (`css/cabinet.css` : une salle de couleur par famille d'objets, Piazzolla et Instrument Sans). Chaque style a ses ambiances (`js/style.js`). Depuis S137, le Classique a sa feuille (`css/classique.css` : une page sur une table) et une vue à lui, le Catalogue (`js/ui/catalogue-view.js`) ; au Rayonnage, l'Entretien est un chariot. Dans ces deux styles, la fiche prend tout l'écran à partir de 64rem (l'étagère, « sa place » et la table ; ou une double page), et chacun retient sa propre vue (`viewSetting`, `js/style.js`). Dans les deux nouveaux : angles droits ou presque, ni dorure ni ombre portée, couvertures jamais rognées et à la taille relative de leur format ; au Cabinet, le jaune ne sert qu'à signaler et la couleur désigne toujours une famille d'objets.

**Thèmes du Classique** (`data-theme`), transition animée ~0,4 s :

| Jeton | vélin | acajou | nuit |
|---|---|---|---|
| fond | `#F3EDE2` | `#2A1D18` | `#14161B` |
| encre | `#2B241E` | `#EEE2CC` | `#DEDAD2` |
| atténué | `#6E6256` | `#B5A58E` | `#9A968E` |
| filet | `#D9CFBF` | `#4A372D` | `#2C2F36` |
| tablette | `#8C7458` | `#8C6A50` | `#666C7A` |
| carte | `#EBE3D5` | `#33241D` | `#1B1E24` |
| accent | `#8A6420` | `#D2AE66` | `#B9C7DE` |

**Dos générés** (aucune source ne fournit de photo de dos) :
- couleur : teinte « cuir » dérivée de la couleur dominante de la couverture, désaturée et assombrie ; identique pour toute une série ;
- largeur ∝ nombre de pages (min. 18 px) ; hauteur selon le format ; disques plus bas ;
- filet doré en tête, titre vertical en petites capitales, numéro de tome en pied ;
- statut lisible sans texte : signet qui dépasse = en cours ; filet d'une autre couleur = pile à lire.

**Vues** : étagère (par défaut), mur de couvertures (séries empilées avec compteur), liste dense triable, archipel (S100 : une île par genre ou gamme).
**Titres** (S124) : un écran, un titre à la grande échelle, où qu'il soit dans la page ; exceptions voulues : la fiche, l'album et le récit.
**Annonces** (S124) : rien ne se pose sur un bouton. L'annonce d'un trophée prend sa place sous l'en-tête, à un changement d'écran ou après quelques secondes sans geste.
**Vocabulaire** (S124) : *ouvrage*, l'œuvre ; *volume*, l'exemplaire ; *notice*, ce que dit une source ; *fiche*, la page d'un volume ; *rayon*, Livres, BD, Musique… ; *collection de l'éditeur*, à ne pas confondre avec l'écran Collection.
**Menu** (S116 ; « Chez vous » en S115) : en haut à gauche, l'ex-libris du compte et le nom de la bibliothèque affichée ; un volet pour changer de bibliothèque et atteindre tout ce qui n'a pas d'onglet (trophées, récit, gammes, séries, florilèges, inventaire, étiquettes, cercle, famille, vitrine, réglages, compte). Un nouvel écran sans onglet y prend sa ligne.

**Ressenti** (S39) : sur téléphone, onglets en bas avec icônes, Scanner en pastille centrale ; survols réservés à la souris, toucher marqué (bouton enfoncé, couverture resserrée, dos qui sort) ; en-tête de rayon collé en haut ; au mur, la couverture touchée devient celle de la fiche, qui monte du bas (téléphone) ou glisse de la droite (ordinateur) ; tablettes à 3:1 au moins du fond dans les trois thèmes. S40 : barre d'accès aux rayons ; fiche en feuille qu'on tire vers le bas pour la fermer (téléphone) ; légende du mur sans titre en double ; Scanner, Bilan, Entretien et Réglages resserrés sur téléphone. S41 : « Modifier » en groupes repliables (Ouvrage d'abord) avec « Enregistrer » collé en bas ; résultat du Scanner resserré, catégorie en pastilles ; volumes trouvés en Vérifier qui ouvrent leur fiche. S42 : fiche en feuille à deux crans (mi-hauteur, plein écran) ; « Ma note » nommée, Détails sans répétition ; Inventaire en cartes sur téléphone, sans colonnes vides ; pluriels accordés. S43 : Liste en lignes à deux niveaux sur téléphone (tri par « Trier par ») ; tablettes continues par défaut sur téléphone ; intitulés d'« Affichage » ; totaux qui disent ce qu'ils comptent ; une seule marque de repli. S44 : le bouton Retour ferme la fiche ; la Collection se retrouve telle qu'on l'avait laissée ; une recherche dit ce que « Chez moi » écarte et propose une orthographe proche, sans jamais l'appliquer d'office. S45 : Retour ferme d'abord ce qui est ouvert (menu, sélection, panneaux, caméra, fiche), un élément par geste ; glisser la fiche à gauche ou à droite passe au volume voisin (boutons ‹ › et flèches aussi) ; une saisie en cours n'est pas quittée sans confirmation ; l'onglet de l'écran affiché ramène en haut. S50 (Scanner) : un code hors ISBN ne préjuge pas de l'objet, sa catégorie vient d'une source ou se choisit ; un code gardé n'est retiré de la rafale que par l'ajout ; les résultats d'une recherche montrent couverture, gamme et édition, classés à la même échelle quelle que soit la source. S51 : de plusieurs notices pour un même code, celle que les autres sources confirment est retenue ; le choix de l'utilisateur l'emporte toujours. S53 : ce que les sources confirment ou contredisent est gardé (`js/evidence.js`) et dit en mots dans la fiche (« Sources »), jamais en pourcentage ; un désaccord se tranche champ par champ, ou d'un coup en suivant une source (S117, `js/choices.js`), et devient une saisie, sans bloquer l'ajout ; les autres couvertures trouvées sont proposées ; une notice se remplace sans toucher aux données personnelles (`js/recheck.js`). S54 : le genre le plus précis l'emporte (« Roman » cède à « Policier ») ; à l'ajout, un volume prend le genre de sa série ou de sa gamme, marqué déduit ; un tome resté dans le titre rejoint Série et Tome.
**Rangements** : Type · Genre · Univers · Teinte.
**Interactions** : toucher un dos le fait sortir du rang (≈ 14 px, ressort doux) et ouvre la fiche ; appui maintenu = menu rapide (S23 : statut, PDF, fiche) et début d'une sélection multiple (S28 : le volume est coché, toucher d'autres volumes les ajoute) ; clic droit ou touche Menu : menu rapide seul ; recherche unique + filtres repliés. Serre-livres au nom de la série entre deux suites de volumes (S23). Étagères repliables (S37 ; mur et rayons, S38) : au mur comme sur l'étagère, l'en-tête d'un rayon (Livres, Musique…) le replie entier, le titre d'une catégorie (la plaque en tablettes continues) la replie seule ; mouvement de hauteur animé, sans redessin ; « Tout replier » (les rayons), « Tout déplier » (tout) ; état gardé dans les réglages du compte (`etageresRepliees`, par rangement) ; une recherche ou un filtre déplie tout. En sélection (S28 : appui maintenu, Ctrl+clic, ou bouton « Sélectionner »), toucher coche le volume, l'appui maintenu coche une plage, Maj+clic aussi ; plus rien de coché referme le mode ; une barre en bas applique une action à la sélection (genre, étiquettes, emplacement, catégorie, statut, possession, suppression), annulable.

## 7. Points ouverts (à trancher en session de prototypage)

1. Ambiguïté (plusieurs pressages / notices) : décision automatique avec indice de confiance, ou choix en un geste.
2. CORS : tranché. La BnF accepte les appels depuis le navigateur ; le relais Cloudflare Worker sert aux pages qui les refusent (exception de `CLAUDE.md`).
3. Coût unitaire d'une estimation Claude et politique de réactualisation. — Sans objet depuis le 2026-12-19 (pas d'API Claude).

## 8. Hors périmètre

Valeur probante pour l'assurance ; API eBay des ventes conclues ; stockage des PDF ; usage commercial.

*2026-12-20 : le « multi-utilisateur partagé » sort du hors-périmètre, limité au cercle familial (comptes autorisés) : plusieurs bibliothèques par compte, partage en lecture ou en édition, statuts de lecture personnels. Voir `docs/proposition-famille.md` et ROADMAP, version 2.*
