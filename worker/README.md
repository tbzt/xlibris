# Relais de lecture (Cloudflare Worker)

Exception à « aucun autre backend » décidée le 2026-12-20 (S17), limites dans `CLAUDE.md`.

Le navigateur ne peut pas lire une page de Black Book Éditions ou de Philibert depuis l'application (pas d'en-tête CORS).
Ce relais la lit à sa place et la renvoie telle quelle. Il n'accepte que :

- la méthode GET ;
- l'origine `https://tbzt.github.io` (et `http://localhost:<port>` pour le développement) ;
- les pages des sites listés dans `SITES` (`relay.js`) : séries, albums et index de la Bédéthèque, œuvres de SensCritique et de Letterboxd (S175), pages produit de Black Book et de Philibert, pages de gamme de Philibert et leur suite (`?p=2`, S55), sans ses pages de recherche, de tri ni de filtre, interdites par son `robots.txt`, pages des jeux et recherche du GRoG (usage non commercial, admis par ses conditions) ;
- pour les commandes (S58) : la page d'une campagne de Game On Tabletop, et la fiche d'un projet dans l'API publique d'Ulule (ni recherche, ni liste, ni page du site).

Il ne transmet ni cookie ni en-tête du navigateur, s'annonce comme `xlibris-relay/1.0`, et garde chaque page un jour en cache.

## Déploiement (compte Cloudflare gratuit, sans carte bancaire)

Les intitulés du tableau de bord Cloudflare peuvent varier ; le principe reste le même.

1. Se connecter sur <https://dash.cloudflare.com>, ouvrir **Workers & Pages**, puis **Créer** une application Worker à partir du modèle « Hello World ».
2. Lui donner un nom, par exemple `xlibris-relay`, puis **Déployer**.
3. **Modifier le code** : remplacer tout le contenu par celui de `worker/relay.js`, puis **Déployer**.
4. Copier l'adresse du Worker (`https://xlibris-relay.<votre-sous-domaine>.workers.dev/`).
5. Dans l'application, **Réglages › Relais de lecture**, coller l'adresse et enregistrer (sur chaque appareil).

Essai : dans le Scanner (mode Ajouter), coller l'adresse d'une page produit Black Book Éditions, puis **Chercher**.

Offre gratuite : 100 000 requêtes par jour, largement au-delà d'un usage personnel.

## Déploiement en ligne de commande (wrangler)

Depuis le dossier `worker/`, avec Node installé (wrangler 4.176.0, épinglé) :

    npx wrangler@4.176.0 login     # ouvre le navigateur : autoriser wrangler sur le compte Cloudflare
    npx wrangler@4.176.0 deploy    # publie relay.js, affiche l'adresse https://xlibris-relay.<sous-domaine>.workers.dev

Le même `deploy` republie le relais après une modification de `relay.js` (nouveau site, par exemple).
Au premier déploiement, Cloudflare demande de choisir le sous-domaine `workers.dev` du compte.

## Ajouter un site

Proposer et justifier l'ajout (règle de `CLAUDE.md`), lire le `robots.txt` et les conditions d'utilisation du site,
enregistrer une page réelle dans `docs/samples/`, puis ajouter le site dans `SITES` (`relay.js`) **et** dans
`js/sources/productpage.js`. Redéployer le Worker.
