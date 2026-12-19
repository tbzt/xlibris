# ROADMAP — sessions Claude Code

Une session = un objectif livrable et testable. Ne pas anticiper la session suivante.

## Préalables (hors Claude Code)

- [x] Projet Firebase : Authentication (Google) + Firestore, règles limitant `users/{uid}` à son propriétaire
- [ ] Jeton RPGGeek (enregistrement de l'application)
- [ ] Jeton personnel Discogs
- [ ] Clé Comic Vine
- [ ] Clé API Anthropic
- [x] Dépôt GitHub + Pages activé : `tbzt/xlibris`, https://tbzt.github.io/xlibris/

## Sessions

- [x] **S0 — Socle.** Arborescence (`index.html`, `css/`, `js/`, `js/sources/`, `js/ui/`, `docs/samples/`), déploiement Pages, écran Réglages (saisie des clés → `localStorage`), export/import JSON de sauvegarde, jeu de données fictif.
  - Fait le 2026-12-16 ; déployé sur Pages le 2026-12-19. Constats et points à trancher : `docs/analyse.md`.
- [x] **S1 — Données.** `js/store.js` : Auth Google, Firestore avec persistance hors ligne, CRUD des items selon `BRIEF.md` § 3, réglages UI.
  - Fait le 2026-12-19 : projet `xlibris-d609f`, SDK Firebase 13.5.1. Essais réels sur ton compte : voir `docs/analyse.md`.
- [x] **S2 — Étagère.** Thèmes (3), vue étagère, dos générés (§ 6), fiche détail, recherche et filtres. Reprise fidèle de la maquette.
  - Fait le 2026-12-16, avant S1 (bloquée par la création du projet Firebase). Polices hébergées dans le dépôt (`fonts/`) depuis le 2026-12-19.
- [x] **S3 — Autres vues.** Mur de couvertures (séries empilées), liste triable, rangements Type / Univers / Teinte, transitions.
  - Fait le 2026-12-19. Choix et essais : `docs/analyse.md`.
- [x] **S4 — Prototypage sources livres.** BnF, Open Library, Google Books ; tests CORS réels ; échantillons dans `docs/samples/`. **Décision** sur les points ouverts 1 et 2.
  - Fait le 2026-12-19 : adaptateurs BnF et Open Library, échantillons, CORS vérifié depuis GitHub Pages, écran « Essai des sources » (`#/sources`), mesure sur 15 ISBN. Google Books en attente d'une clé.
  - Décisions (2026-12-19) : 1. ambiguïté → choix automatique de la première notice, autres éditions proposées d'un geste ; 2. aucun relais pour les livres, question reportée à S6 (RPGGeek, Comic Vine).
- [ ] **S5 — Scan.** `BarcodeDetector` + polyfill conditionnel, modes Ajouter / Vérifier, flux d'ajout, gestion de l'ambiguïté selon la décision S4.
  - En cours (2026-12-19) : écran Scanner (`#/scanner`), modes Ajouter / Vérifier, fusion `js/merge.js` avec provenance, choix d'édition en un geste, polyfill `barcode-detector` 3.2.6 (zxing-wasm 3.1.9) chargé seulement sans détecteur natif, lecture d'une photo, saisie manuelle. Reste : essai de la caméra sur téléphone (bloquée dans le navigateur de test).
- [ ] **S6 — JdR et comics.** Adaptateurs RPGGeek et Comic Vine, `merge.js` avec provenance.
- [ ] **S7 — Musique.** Discogs (code-barres) + MusicBrainz / Cover Art Archive, cote Discogs.
- [ ] **S8 — PDF.** Import via pdf.js (métadonnées → ISBN → nom de fichier), champ lien cloud.
- [ ] **S9 — Claude.** Déduction de l'univers ; estimation avec comparables sourcés (JSON imposé) ; affichage du coût. **Décision** sur le point ouvert 3.
- [ ] **S10 — Lecture.** Statuts, états JdR, signets sur les dos, filtre pile à lire, dates et statistiques annuelles, wishlist.
- [ ] **S11 — Audit.** UX, performances (bibliothèque de 1 000+ items), accessibilité dans les 3 thèmes, README, version 1.0.
