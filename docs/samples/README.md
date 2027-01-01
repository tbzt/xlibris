# Échantillons de réponses réelles

Relevés le 2026-12-19 (Google Books avec clé : le même jour, après sa création), avant l'écriture des adaptateurs (règle de `CLAUDE.md`).
La BnF répond en XML (UNIMARC) : ses échantillons gardent ce format.

| Fichier | Requête |
|---|---|
| `bnf-isbn.xml` | SRU, `bib.isbn adj "9782253004226" or bib.isbn adj "2253004227"` : 3 notices (Germinal, trois éditions de poche sous le même ISBN-10) |
| `bnf-titre.xml` | SRU, `bib.title all "égrégore" and bib.doctype any "a"` |
| `bnf-recueil.xml` | (2026-12-20) SRU, `bib.isbn adj "9782490807987" or bib.isbn adj "2490807987"` : notice « [Recueil. Emysfer] » (coffret de JdR) avec ISBN, auteurs en 702 |
| `wikidata-search.json` | (2026-12-20) `w/api.php?action=wbsearchentities&search=Le Trône de fer&language=fr&limit=10` : libellés et alias, champ `match` |
| `wikidata-sparql.rq` / `wikidata-sparql.json` | requête SPARQL limitée aux 10 entités ci-dessus : 2 jeux de rôle (GRoG P14656, RPGGeek P7226, univers P1434, inspiré de P144) |
| `wikidata-search-bd.json` / `wikidata-sparql-bd.json` | même chaîne pour « Blacksad » : série BD Gest' P8619 |
| `wikidata-gamme.json` / `wikidata-roman.json` | (2026-12-28, S152) requête unique de `searchQuery` (service `mwapi`) pour « L'Appel de Cthulhu » et « Le Seigneur des anneaux » |
| `wikidata-personne.json` / `wikidata-univers.json` | (2026-12-28, S152) `personQuery` par numéro BnF (Ursula K. Le Guin) ; `universeQuery` pour « Mythe de Cthulhu » |
| `wikidata-univers-nom.json` | (2026-12-28, S152) `universeNameQuery` pour « Mythe de Cthulhu », sans œuvre identifiée |
| `page-blackbook.html` | (2026-12-20) blocs JSON-LD d'une page produit de la boutique Black Book Éditions (*Blockbusters*), descriptions retirées |
| `page-philibert.html` | blocs JSON-LD d'une page produit Philibert (jeu de société, faute de page JdR relevée), descriptions retirées |
| `page-philibert-gamme.html`, `page-philibert-gamme-p1.html` | (2026-12-22, S55) pages de gamme `/fr/943-appel-de-cthulhu` (29 articles, une page) et `/fr/9653-chroniques-oubliees` (48 articles par page, suite en `?p=2`) : liste `view_item_list` et liens des articles ; descriptions et images retirées |
| `bnf-gamme.xml` | (2026-12-22, S55) SRU, `bib.title all "shadowrun" and bib.subject all "jeux de rôle" and bib.doctype any "a"` : 6 premières notices sur 18 |
| `page-gameontabletop.html`, `page-ulule.html` | (2026-12-22, S57) balises de titre et Open Graph d'une page de campagne (`/cf6159/imperium-horizons.html`, `fr.ulule.com/thorgal-le-jeu-de-role/`), le reste retiré |
| `ulule-projet.json` | (2026-12-22, pour S58) `https://api.ulule.com/v1/projects/thorgal-le-jeu-de-role`, sans compte ni clé : champs utiles seulement ; pas d'en-tête CORS |
| `isbn-ranges-fr.xml` | extrait de `isbn-international.org/export_rangemessage.xml` : tranches des groupes 978-2 et 979-10 |
| `grog-france-des-ombres.html`, `grog-te-deum.html`, `grog-premier-cahier-gris.html` | (2026-12-20) fiches d'ouvrage du GRoG, pages enregistrées par l'utilisateur (Claude ne consulte pas le GRoG) : meta Open Graph et `book:`, matériel, blocs Références et Contributeurs ; descriptions retirées |
| `bnf-jdr.xml` | (2026-12-22, S50) SRU, quatre ISBN : *Tir Tairngire* (gamme en 461 sans numéro, sujet 606 « Jeux de rôle (jeux) », titre original en 454), *Le démon dans la bouteille* (461 « Shadowrun deuxième édition. »), *The Heist* (461 « [Recueil. Jeux de rôles] », notice récente), *Communities of play* (livre sur le jeu de rôle : sujet avec subdivision) |
| `sudoc-isbn2ppn.json` | (2026-12-22, S51) `https://www.sudoc.fr/services/isbn2ppn/9782253033134&format=text/json` : quatre notices pour un ISBN (une seule : objet au lieu d'une liste ; aucune : HTTP 404) |
| `sudoc-052042928.xml`, `sudoc-226127214.xml` | (2026-12-22, S51) `https://www.sudoc.fr/{ppn}.xml`, zones locales 9xx retirées : *Pyramides* (trois ISBN de tirages différents dans la même notice), *One piece* 86 (ensemble en 200 $a, numéro en $h, titre propre en $i) |
| `inventaire-resumes.json`, `inventaire-resumes-oeuvre.json` | (2027-01-01, S190) `https://inventaire.io/api/data/summaries?uri=…&langs=fr` : une édition du *Petit Prince* (texte de la BnF), puis l'œuvre *La Nuit des temps* (aucun texte, l'article de Wikipédia) ; un `isbn:` y est refusé (400) |
| `wikipedia-intro.json` | (2027-01-01, S190) `https://fr.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&titles=…&origin=*` : premières lignes de *La Nuit des temps* |
| `inventaire-isbn.json` | (2026-12-22, S51) `https://inventaire.io/api/entities/by-uris?uris=isbn:…&relatives=…&attributes=labels|claims&lang=fr` : *One Piece* 86 (titre de la série sur l'édition, titre du tome sur l'œuvre), *Les Chroniques de l'Étrange* (ni date ni auteur), un ISBN inconnu (`notFound`) |
| `inventaire-forme.json` | (2026-12-26, S122) même service, `relatives=wdt:P629` : forme de l'œuvre (`wdt:P7937`) de *Contes de la bécasse* (recueil de nouvelles) et de *1984* (roman) |
| `genre-editions.json` | (2026-12-26, S123) plusieurs ISBN en une requête : Inventaire (`uris=isbn:…|isbn:…`, genre de l'œuvre `wdt:P136`) et Sudoc (`isbn2ppn/…,…`, où `sudoc` devient une liste) ; *1984* et *Contes de la bécasse* |
| (pas d'échantillon) | (2026-12-22, S51) Couvertures BnF, `https://openapi.bnf.fr/couverture/image/image/recupererImage?idArk=…&couverture=1` : image JPEG, CORS `*` ; HEAD refusé (405) ; 500 sans couverture ; **une image sans rapport pour `ISBN=0000000000000`**, d'où la demande par ark |
| `bnf-anciens-codes.txt` | (2026-12-22, S54) Sens des anciens codes littéraires de la zone 686 (820 à 823, 83), établi par relevé de notices connues |
| `bnf-film-ean.xml`, `bnf-film-bluray.xml` | (2026-12-20, S31) `query=bib.ean all "3384442252317"` (DVD) et `"3384442252324"` (Blu-ray) : notices d'image animée, en-tête « cgm », EAN en 073, support en 215 (« DVD vidéo », « BD vidéo »), réalisateurs en 702 rôle 300 |
| `bnf-serie-titre.xml` | `query=bib.title all "kaamelott livre" and bib.doctype any "h"` (5 premières sur 9) : coffrets de série, partie en 200 $h, note 300 « Série en version originale… » |
| `openlibrary-books.json` | `api/books?bibkeys=ISBN:9782012101333,ISBN:9782070360024&jscmd=data&format=json` |
| `openlibrary-search.json` | `search.json?q=égrégore&fields=…&limit=5` |
| `googlebooks-429.json` | `volumes?q=isbn:9782012101333` sans clé : quota anonyme épuisé |
| `googlebooks-isbn.json` | `volumes?q=isbn:9782012101333&key=…` (clé de l'utilisateur, retirée) : notice qui porte bien l'ISBN demandé |
| `googlebooks-autre-edition.json` | `volumes?q=isbn:9782070360024&key=…` : notice renvoyée **sans** l'ISBN demandé (autre édition, identifiant de bibliothèque) |
| `googlebooks-vide.json` | `volumes?q=isbn:9782374414836&key=…` : aucun résultat (JdR Égrégore) |
| `musicbrainz-barcode-cd.json` | `ws/2/release?query=barcode:0888837168625 OR barcode:888837168625&fmt=json` : 5 pressages CD (FR, BR, AU, US, CA), codes en 13 ou 12 chiffres |
| `musicbrainz-barcode-vinyle.json` | même requête pour 0888837168618 : 2 pressages vinyle |
| `musicbrainz-types.json` | groupes de parutions : `primary-type` (Single, EP, Album) et `secondary-types` (Compilation, Soundtrack), un exemple réel par catégorie (S29) |
| `musicbrainz-release-group.json` | `ws/2/release-group/aa997ea0-…?inc=genres&fmt=json` (2026-12-25) : genres votés de l'album, avec leurs voix ; le pressage lui-même n'en porte pas (S120) |
| `musicbrainz-release.json` | `ws/2/release/f6758afb-…?inc=artist-credits+labels+release-groups&fmt=json` (champ `cover-art-archive`) |
| `discogs-search-cd.json` | `database/search?barcode=0888837168625&type=release&per_page=10` (jeton personnel en en-tête `Authorization`, retiré) : 27 pressages ; extrait des 3 premiers, champ `user_data` retiré |
| `discogs-search-vinyle.json` | même requête pour 0888837168618 ; extrait de 2 résultats (second résultat : liste `label` raccourcie, images retirées) |
| `discogs-marketplace-stats.json` | `marketplace/stats/{id}?curr_abbr=EUR` pour deux pressages (en vente / bloqué) et `marketplace/price_suggestions/{id}` (404 : réglages vendeur requis) — regroupés dans un fichier |

Discogs : toute requête exige un jeton (même `/releases/{id}`). Avec un jeton invalide, la réponse 401 n'a pas d'en-tête CORS : le navigateur n'affiche que « Failed to fetch ».

MusicBrainz répond 503 (« server is currently busy ») au-delà d'environ une requête par seconde : plusieurs essais du 2026-12-19 l'ont rencontré. Cover Art Archive : `coverartarchive.org/release/{mbid}/front-250` redirige (307) vers archive.org, en-têtes CORS présents ; 404 si pas de pochette.

Point SRU : `catalogue.bnf.fr/api/SRU?version=1.2&operation=searchRetrieve&recordSchema=unimarcXchange`.

## Recherche Philibert (format seul, S18)

Relevé le 2026-12-20 sans charger de page de résultats (`/fr/recherche` et `search_query` sont interdits aux robots
par `robots.txt`) : page d'accueil `https://www.philibertnet.com/fr/` → champ `<input name="s" id="search-input"
data-url="/fr/recherche">`, sans formulaire ; script `/build/assets/main-MQSRo2gh.js` →
`document.querySelector("#search-input")?.dataset?.url + "?search_query=" + encodeURIComponent(e)`.
Adresse retenue pour un lien ouvert par l'utilisateur : `https://www.philibertnet.com/fr/recherche?search_query=…`.

## Fnac, Decitre, Cultura (2026-12-20)

Requêtes simples (`curl`, agent de navigateur) sur la page d'accueil et `robots.txt` : réponse 403 partout, page
anti-robots Akamai (fnac.com, « Maintenance ») ou Cloudflare (decitre.fr, cultura.com, « Just a moment... »).
Aucun échantillon : pas d'adaptateur, pas de lecture par le relais. Liens ouverts par l'utilisateur seulement,
par recherche web limitée au site (`site:decitre.fr` …).

## Genre des livres, BnF (S22, 2026-12-20)

`bnf-cadre-classement.txt` : liste officielle du cadre de classement de la Bibliographie nationale française
(zone UNIMARC 686, PDF de la BnF, adresse dans le fichier) et valeurs réellement lues dans le catalogue
(686 et 105 de Les Fleurs du mal, Cyrano de Bergerac, notices anciennes). Base de `js/genre.js`.

## Périodiques, BnF (S170, 2026-12-31)

`bnf-periodique-casus.xml` et `bnf-periodique-okapi.xml` : réponses réelles du SRU à `bib.title all "…" and bib.recordtype any "per"`.
Numérotations en 207 $a (une sous-zone par époque), ISSN en 011 $a, périodicité en 326 $a, éditeurs datés en 210. Base de `js/periodicals.js`.

S175 (relevé du 2026-12-31) : `bedetheque-serie.html`, `bedetheque-album.html`, `bedetheque-index.html` (pages réduites), `pages-oeuvres.json` (blocs JSON-LD de SensCritique et de Letterboxd, réduits).
