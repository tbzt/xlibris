# CLAUDE.md — Tlön (cabinet de bibliophile)

« Tlön » est le nom affiché de l'application ; `xlibris` (adresse, dépôt, Firebase, favori) et les clés `bibliotheque.*` ne changent pas. « Bibliothèque » reste le nom commun : un compte peut en avoir plusieurs.

Application web personnelle de gestion d'une bibliothèque physique et numérique : jeux de rôle (papier et PDF), BD, comics, livres, CD et vinyles. Wishlist, statuts de lecture, estimation indicative de la valeur, quatre vues (cinq au Classique, avec le Catalogue), trois styles visuels.

Lire `BRIEF.md` avant toute session, puis la session courante dans `ROADMAP.md`.

## Contraintes techniques (non négociables)

- **Vanilla JS**, modules ES natifs (`<script type="module">`). Aucun framework, aucun bundler, aucune étape de build.
- **Hébergement** : GitHub Pages, site statique servi depuis la racine du dépôt.
- **Données** : Firebase (Authentication + Cloud Firestore avec persistance hors ligne). Aucun autre backend. Pas de Firebase Storage.
- **Exception : relais de lecture (décidée le 2026-12-20, S17).** Un Cloudflare Worker (`worker/relay.js`, déployé par l'utilisateur sur son compte gratuit) relaie des pages publiques que le navigateur ne peut pas lire faute de CORS. Limites : lecture seule (GET), liste fixe de sites dans le code du Worker, origine `https://tbzt.github.io` uniquement, réponses mises en cache, une requête par recherche de l'utilisateur, agent identifiable, aucune clé ni donnée personnelle transmise, aucune extraction systématique (on ne lit que les pages des volumes cherchés et, depuis S55, les pages de gamme de Philibert et, depuis S58, la campagne Game On Tabletop ou Ulule (API publique) dont l'adresse est collée, une par geste de l'utilisateur). **Élargi le 2026-12-28 (S153), à la demande de l'utilisateur** : les pages Philibert et Black Book dont une fiche garde déjà l'adresse se relisent à la suite, quand il le lance dans la Collation, une à la fois et espacées de quatre secondes ; jamais le GRoG, dont chaque page demande un clic. **Élargi le 2026-12-31 (S175), à la demande de l'utilisateur, usage privé** : Bédéthèque (index d'une lettre, page d'une série ou d'un album ; ses séries se demandent à la suite, quand il le lance dans la Collation, une page toutes les dix secondes, arrêt au premier refus du site), SensCritique et Letterboxd (la page d'une œuvre, adresse collée ; S176 : celles que les fiches gardent se relisent à la suite, quand il le lance, une toutes les dix secondes). Le relais s'annonce toujours ; il ne contourne aucun contrôle anti-robot. Son adresse est saisie dans les Réglages (`localStorage`). Toute extension de cette liste se propose et se justifie comme une dépendance.
- **Dépendances externes autorisées**, chargées par CDN avec version épinglée :
  - SDK Firebase (modulaire) ;
  - pdf.js (Mozilla) ;
  - un polyfill de lecture de code-barres (zxing-wasm ou équivalent), chargé **uniquement** si `BarcodeDetector` est absent ;
  - `tesseract.js` 7.0.0 (Apache-2.0) et son français, pour lire une page en photo (accord de l'utilisateur le 2026-12-31, S172) : sur l'appareil, aucune photo n'est envoyée ; chargé au premier usage seulement (environ 5 Mo), puis gardé hors ligne.
  Toute autre dépendance doit être proposée et justifiée avant ajout.
- **Clés et jetons** (Google Books, Discogs ; pas d'API Claude depuis le 2026-12-19) : saisis dans l'écran Réglages, stockés dans `localStorage` de l'appareil, **jamais** écrits dans Firestore, dans le dépôt ou dans les journaux. Chaque utilisateur fournit ses propres clés.
- **PDF** : jamais stockés par l'application. La fiche conserve un lien vers le service cloud de l'utilisateur.
- Compatible Chrome/Chromium desktop (Ubuntu) et Chrome Android. Firefox : tout sauf le scan natif (polyfill).

## Conventions de code

- Identifiants (variables, fonctions, fichiers) en anglais ; textes d'interface en français. Personnes féminisées (S185) : « auteurice », « joueureuses », ou une tournure sans genre ; un rôle dit l'activité (« traduction ») ; « éditeur » (la maison) et les clés de données ne changent pas.
- Un module = une responsabilité. Les adaptateurs de sources respectent l'interface commune décrite dans `BRIEF.md` § 4.
- Pas d'état global implicite : l'état applicatif passe par `js/store.js`, seule porte d'entrée ; son contenu est réparti dans `js/store/` (S169), que rien d'autre n'importe.
- **Écrire dans Firestore** : `saveItem`, `putItems`, `saveReading` mesurent ce qui change (S129) ; partir d'une fiche du magasin (`{ ...item, … }`), jamais d'une copie JSON, qui a perdu son origine. Tout changement de synchronisation passe par `tests/synchro.test.mjs`, qui rejoue deux appareils hors ligne.
- CSS : variables de thème sur `:root[data-theme="…"]`, aucune couleur codée en dur hors des fichiers de thème.
- Accessibilité : vrais `<button>`, `<a>`, `<input>` + `<label>` ; `aria-label` sur les boutons-icônes ; contrastes AA dans toutes les ambiances.

## Garde-fous anti-fabrication

- Ne jamais supposer le format d'une réponse d'API : l'appeler (ou lire sa documentation officielle) et consigner un exemple réel dans `docs/samples/<source>.json` avant d'écrire l'adaptateur.
- Toute donnée importée porte sa provenance (`sources[]` : nom, date, champs fournis).
- Toute valeur déduite par un modèle (univers, estimation) est marquée `deduit: true` et reste corrigeable.
- Une estimation sans comparable sourcé (URL + date + prix) n'est pas affichée.
- En cas d'incertitude sur une API, un comportement de navigateur ou une règle CORS : le signaler dans le compte rendu de session plutôt que de contourner silencieusement.

## Tests

- Pendant le travail : seulement les tests du sujet. La suite complète (`node --test tests/*.test.mjs`) une seule fois, juste avant un commit qui touche au code : `main` est mis en ligne tel quel et rien d'autre ne le contrôle.
- Documentation seule : aucun test.
- Ils voient peu l'écran : un changement d'interface s'essaie aussi dans l'application.
- Compte rendu : n'en parler que si un test échoue ou si quelque chose n'a pas pu être vérifié.

## Fin de session

Chaque session se termine par : la liste des fichiers modifiés, les tests manuels effectués, les points non vérifiés, la mise à jour de la case correspondante dans `ROADMAP.md`.
