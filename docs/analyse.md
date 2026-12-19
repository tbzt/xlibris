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

## À prévoir

- **Application hors ligne.** Firestore garde les données, mais sans service worker la page elle-même (HTML, JS, SDK) ne se charge pas sans réseau. Nécessaire pour la vérification en boutique (S5).
- **Verrouiller les règles sur ton compte.** Les règles actuelles laissent tout compte Google créer ses propres données dans le projet (consommation du quota gratuit). Remplacer la condition par `request.auth.uid == uid && uid == 'nmSexk9XjVaFTSERdA13oHBVw333'`.
- **Appareil partagé.** La déconnexion ne vide pas la copie locale de Firestore.

## Lancer et tester

    python3 -m http.server 8000 --bind 127.0.0.1
    node --test tests/*.test.mjs
