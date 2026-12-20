# Revue UX simulée — 2026-12-20 (version 1.3.0)

> **Nature de ce document.** Les tests qui suivent sont **simulés** : aucun utilisateur réel n'a été observé. Les personnes, citations et réactions sont des hypothèses construites à partir du code, du brief et d'un rendu de l'application dans le navigateur (jeu fictif `data/demo.json`, vues étagère, mur et fiche, en largeur desktop et téléphone 375 px).
> Chaque constat porte une marque :
> - **[vu]** : constaté dans le navigateur ou lu dans le code ;
> - **[hyp.]** : hypothèse de comportement, à confirmer par un vrai essai.
>
> Revue faite sur la version 1.3.0 ; la 1.4.0 (S19 : rafale, Scanner hors ligne, cotes) est sortie le même jour et couvre Q5 et Q6.
>
> Non rendus, faute de session connectée : écran Collection complet (recherche, filtres), Scanner, Bilan, Inventaire et Réglages. Ces écrans sont jugés d'après le code.

---

## 1. Le panel

| Rôle | Regard | Question qu'il pose |
|---|---|---|
| **Designer produit** | hiérarchie, parcours, densité, cohérence du système visuel | « Qu'est-ce qui compte le plus sur cet écran, et est-ce que ça se voit ? » |
| **Psychologue UX** | charge cognitive, motivation, habitudes, culpabilité, confiance | « Qu'est-ce que l'outil fait ressentir, et qu'est-ce qu'il pousse à faire ? » |
| **B1 — le propriétaire** | MJ, collection JdR et BD, téléphone en boutique et en convention, ordinateur le soir | « Est-ce que je l'ai déjà ? » |
| **B2 — membre de la famille, lecteur de romans** | peu technophile, téléphone seulement, invité comme éditeur | « Comment j'ajoute le livre que je viens de finir ? » |
| **B3 — l'ado BD** | bibliothèque à part (D3), veut montrer sa collection, impatient | « Il me manque quels tomes ? » |
| **B4 — mélomane vinyles** | 300 disques, scanne en série un dimanche | « Ça vaut combien, mes pressages ? » |
| **B5 — MJ « tout PDF »** | ordinateur, Drive, prépare ses parties | « Je retrouve vite le bon PDF pour la séance de samedi ? » |

---

## 2. Ce qui marche (à garder tel quel)

- **Proposition avant enregistrement** dans le Scanner : rien n'est écrit sans validation. Le psychologue y voit un vrai sentiment de contrôle, qui rend les sources automatiques acceptables. **[vu]**
- **« Scannez le suivant. »** après un ajout : le scan en série devient fluide (B4). **[vu]**
- **Verdict Vérifier** en copie locale, avec une vibration différente pour « absent » et « trouvé » : on n'a pas besoin de regarder l'écran (B1 en boutique). **[vu]**
- **Raccourcis avec compteurs** (Pile à lire (12), En cours (3)…) : l'état de la collection se lit d'un coup d'œil. **[vu]**
- **Provenance et « déduit »** : la confiance tient, car on sait d'où vient chaque champ. **[vu]**
- **Mur de couvertures** avec piles et compteur : c'est la vue la plus lisible sur téléphone. **[vu]**
- **Esthétique « cabinet »** cohérente : Cormorant pour les dos et les titres, filets, signet qui dépasse. Le designer note une identité rare pour un outil personnel. **[vu]**
- **Accessibilité** soignée : cibles de 2,75 rem, `aria-pressed`, focus rendu à la fermeture de la fiche, mouvements réduits respectés. **[vu]**

---

## 3. Sessions de test simulées

### B1 — « Je suis chez Philibert, est-ce que je l'ai ? »

1. Ouvre l'application installée, arrive sur **Collection**, puis touche **Scanner**. Ce dernier est le 2ᵉ lien d'une barre de navigation qui **déborde** sur téléphone (voir P1). **[vu]**
2. Le mode retenu est le dernier utilisé : s'il était sur Ajouter, il faut basculer. **[vu]** Le Scanner s'ouvre avec la caméra éteinte, il faut toucher « Activer la caméra » (une étape de plus à chaque visite, à vérifier selon la permission). **[vu]**
3. Verdict « absent ». B1 voudrait **le mettre en wishlist d'un geste**, mais Vérifier n'écrit rien : il faut changer de mode et rescanner. **[vu]**
4. Supplément de JdR sans code-barres visible (sous film) : Vérifier n'accepte qu'un **ISBN ou EAN**, pas de titre. **[vu]**

> *« Le verdict est parfait. Mais après "absent", la suite logique c'est "je le note" ou "j'ai quoi d'autre de la gamme ?" »* (citation simulée)

### B2 — membre de la famille, premier contact

1. Accepte l'invitation, arrive sur Collection.
2. En tête : l'œil cherche un bouton « Ajouter » et trouve **trois pastilles de couleur** (thèmes) sans libellé visible. **[vu]** **[hyp.]** Elle touche une pastille par curiosité : tout le décor change.
3. Ouvre une fiche : deux rangées de boutons identiques, **À lire / En cours / Lu / Abandonné** puis **À mener / Mené / Joué / Parcouru** (JdR), sans titre visible ; les deux groupes ont seulement un `aria-label`. **[vu]** Elle ne sait pas lesquels sont « les siens ».
4. Note un livre de 4 étoiles, puis veut changer sa note et touche la 4ᵉ étoile : **la note s'efface** (toucher la note active la retire). **[hyp.]** C'est surprenant sans retour visible.
5. Les Réglages mêlent clés d'API, relais, import CSV, sauvegarde, famille et essai des sources. Elle n'y retourne pas.

> *« Je ne sais pas ce qui est à moi et ce qui est à toi. »* (citation simulée)

### B3 — l'ado BD

1. Bibliothèque à part : bonne décision (D3).
2. Rangement par Type, vue étagère : trois dos « CARTOGRAPHE » identiques, numéros de tome minuscules en pied. **[vu]**
3. Cherche « il me manque quoi » : la réponse est dans **Inventaire → Tomes manquants**, un écran au nom administratif, qu'il n'ouvre pas. **[hyp.]**
4. Veut montrer sa collection à un ami : pas de vue « vitrine », ni de lien de partage en lecture.

### B4 — 300 vinyles un dimanche

1. Le scan en série fonctionne ; chaque pressage ambigu demande un choix (décision S4 : un geste).
2. Après 40 disques, un mauvais pressage a été ajouté. **Aucune annulation** : il faut ouvrir la fiche, Modifier, Supprimer. **[vu]**
3. La cote Discogs se relève **fiche par fiche** ; il voudrait « relever la cote de tout ce qui n'en a pas » (par lots, comme la complétion S18). **[vu]**
4. Les statuts de lecture sont masqués pour la musique, et rien ne les remplace (« écouté », « préféré »). **[vu]**

### B5 — MJ « tout PDF »

1. Ouvrir un PDF demande : chercher le volume, ouvrir sa fiche, puis toucher « Ouvrir le PDF ». **[vu]** En vue liste, pas d'accès direct.
2. Prépare la séance : voudrait un ensemble « pour samedi » (étiquette temporaire). Les étiquettes existent (S16) mais ne servent pas de raccourci. **[vu]**
3. La recherche trouve déjà un ISBN ou un EAN, ainsi que l'éditeur, l'univers, les étiquettes et l'emplacement (`js/search.js`). Mais l'invite « Titre, auteur, gamme » ne le dit pas, donc personne ne l'essaie. **[vu]**

---

## 4. Constats et recommandations

Priorité : **P1** = bloquant ou fréquent ; **P2** = gêne réelle ; **P3** = amélioration.

### 4.1 Design général

| # | Constat | Recommandation | Prio. |
|---|---|---|---|
| D1 | **La navigation déborde sur téléphone** : à 375 px, la barre mesure 399 px et le document 423 px. La page défile horizontalement ou se dézoome, et « Réglages » est coupé. **[vu]** | Barre d'onglets en bas sur mobile (`@media (max-width: 40rem)`) : Collection · **Scanner** (central, accentué) · Bilan · Plus (Inventaire, Réglages). | **P1** |
| D2 | Les **pastilles de thème** occupent l'en-tête de chaque écran pour un réglage qu'on change rarement. **[vu]** | Les déplacer dans Réglages (ou dans « Plus »), ce qui libère l'en-tête pour le sélecteur de bibliothèque et l'état de synchronisation. | P2 |
| D3 | **En-tête de Collection dense** : recherche, 3 rangements, 3 vues, 4 raccourcis et « Filtres » (9 listes) passent avant le premier dos. **[vu]** | Sur mobile : recherche collante + raccourcis en ligne défilante ; Vue et Rangement dans un seul bouton « Affichage ▾ » ; nombre de filtres actifs sur « Filtres (2) ». | P2 |
| D4 | **Dos indiscernables dans une gamme** : en rangement Type, les volumes de plusieurs gammes affichent leur sous-titre (« Livre de base » ×2). Sans repère, on ne sait pas lequel est *Néon Fracture*. **[vu]** | **Serre-livres** : une petite plaque au nom de la série ou de la gamme entre deux groupes, dans l'esprit cabinet. | P2 |
| D5 | **Étagères vides** : chaque type a sa tablette pleine largeur, même avec un seul volume (Comics, CD) ; beaucoup de défilement sur téléphone. **[vu]** | Option « tablettes continues » : les types se suivent sur la même tablette, séparés par un serre-livres (D4). | P3 |
| D6 | **Fiche longue en feuille basse** : environ 510 px sur 812, soit plus de la moitié de l'écran ; « Modifier » arrive après lecture, note, avis, prêt et estimation. **[vu]** | Hiérarchie : 1) statut, 2) actions (Modifier · Prêter · PDF), 3) note, 4) le reste replié. Poignée pour agrandir ou réduire la feuille. | P2 |
| D7 | **Deux rangées de boutons au même style** (lecture / états JdR) sans titre visible. **[vu]** | Petits intitulés visibles « Lecture » et « À la table » ; style différent pour les états cumulables (cases ou pastilles). | P2 |
| D8 | **Collection vide** : le message renvoie vers les Réglages (sauvegarde, jeu fictif). **[vu]** | État vide orienté action : grand bouton « Scanner un premier livre », puis « Importer un tableur » ; jeu fictif en lien discret. | P2 |

### 4.2 Psychologie de l'usage

| # | Constat | Recommandation | Prio. |
|---|---|---|---|
| U1 | **Pas de droit à l'erreur** : ajout, suppression et rendu de prêt sont définitifs ; ailleurs, `confirm()` système. Chaque confirmation finit par être validée sans lecture, et l'absence d'annulation rend le scan en série anxiogène (B4). **[vu]** | Bandeau **« Annuler »** de 8 s après ajout, suppression, changement de statut ou « Je l'ai acheté ». `confirm()` gardé seulement pour l'irréversible massif (bibliothèque entière). | **P1** |
| U2 | **Moment de complétion manqué** : passer un volume à « Lu » ne propose rien, alors que les étoiles sont affichées en permanence, même sur un livre jamais ouvert. **[vu]** | À « Lu » ou « Abandonné », faire apparaître la note et « Un mot ? » à cet instant (effet pic-fin) ; les étoiles restent repliées tant que le livre n'est pas lu. | P2 |
| U3 | **Retrait de note surprenant** : toucher l'étoile active efface la note. **[vu]** | Effacer seulement par un « × » explicite ; toucher l'étoile active ne change rien. | P3 |
| U4 | **Pile à lire et culpabilité** : un compteur qui grossit (« Pile à lire (47) ») peut décourager. **[hyp.]** | Garder le compteur, mais ajouter **« Que lire ensuite ? »** : 3 volumes tirés de la pile (plus anciens, séries entamées, au hasard). C'est une invitation plutôt qu'une dette. | P2 |
| U5 | **Ce qui est à moi et ce qui est partagé** (B2) : note, avis et statut sont personnels, fiche, prêt et étiquettes communs, mais rien ne l'indique visuellement. **[vu]** | Une marque discrète (« personnel ») sur les blocs personnels, ou les grouper sous « Moi ». | P2 |
| U6 | **Jargon technique visible** : relais de lecture, page produit, provenance, déduit, préfixe ISBN. Il convient à B1, pas à B2 ni B3. **[vu]** | Réglages en deux niveaux : « Essentiel » (compte, famille, thème, sauvegarde) et « Avancé » (clés, relais, essai des sources) ; dans le Scanner, les explications techniques sous un « Pourquoi ? ». | P2 |
| U7 | **Estimation manuelle coûteuse** : relever chaque annonce (adresse, prix, date, état) demande beaucoup d'effort pour un gain flou ; le formulaire est replié dans chaque fiche. **[hyp.]** | Ne la proposer que pour les volumes où elle a du sens (prix payé > 30 €, épuisé, collector), et lister dans l'Inventaire « Volumes de valeur à estimer ». | P3 |
| U8 | **Confiance hors ligne** : « Hors ligne : copie locale » est discret ; en boutique, B1 se demande si « absent » est fiable. **[hyp.]** | Dans le verdict de Vérifier, ajouter « copie à jour du 20/12, 14 h 02 ». | P2 |

### 4.3 Qualité de vie (QoL)

| # | Proposition | Pour qui | Prio. |
|---|---|---|---|
| Q1 | **Vérifier → « Ajouter à la wishlist »** sur un verdict absent, après confirmation (l'écriture reste un geste explicite). | B1 | **P1** |
| Q2 | **Vérifier par titre** (hors ligne, dans la copie locale) en plus de l'ISBN, avec « vous avez aussi : tomes 1, 2, 4 de la série ». | B1, B3 | **P1** |
| Q3 | **Raccourcis d'application** (`shortcuts` du manifeste) : « Vérifier » et « Ajouter » depuis l'icône (appui long sur Android), qui ouvrent le Scanner dans le bon mode, caméra prête. | B1 | P2 |
| Q4 | **Appui long sur un dos : changement de statut.** Promis par le BRIEF § 6, **non implémenté** (aucun gestionnaire `pointerdown` ni `contextmenu`). **[vu]** Soit l'implémenter (menu de statut + Ouvrir le PDF), soit le retirer du brief. | tous | P2 |
| Q5 | ~~Compteur de séance de scan et récapitulatif en fin de série.~~ **Couvert par S19** (mode Rafale : codes cochés puis ajoutés en une fois). | B4 | — |
| Q6 | ~~Cote Discogs par lots dans l'Inventaire.~~ **Couvert par S19** (Inventaire → Cotes des disques, lots de 20). | B4 | — |
| Q7 | **PDF accessible depuis la liste** (icône dans la colonne titre) et depuis le mur. | B5 | P3 |
| Q8 | **Étiquettes épinglées en raccourcis** (« Pour samedi » à côté de « Pile à lire »). | B5 | P3 |
| Q9 | **Tomes manquants dans la fiche** d'un volume de série (« il vous manque le tome 3 ») et dans Vérifier, et pas seulement dans l'Inventaire. | B3 | P2 |
| Q10 | **Annoncer** ce que la recherche couvre déjà : invite « Titre, auteur, ISBN, étiquette… ». | B5 | P3 |

### 4.4 Fonctionnalités : ajouter, modifier, supprimer

**Ajouter**
- **Que lire ensuite ?** (U4) : un tirage dans la pile, avec un critère au choix.
- **Wishlist enrichie** : priorité (★), prix visé, « vu chez… » (adresse) ; tri par priorité. Les réservations familiales gagnent du sens si la wishlist est hiérarchisée.
- **Vitrine en lecture seule** (B3) : lien public facultatif vers le mur de couvertures, sans prix ni prêts. *À arbitrer : contredit « usage personnel » et touche aux règles Firestore ; à proposer seulement si le besoin se confirme.*
- **Statuts musique** : « Écouté récemment » ou « Préféré », pour que la fiche d'un disque ne soit pas vide de gestes personnels.

**Modifier**
- **Inventaire** → renommer en **« Entretien »** ou **« Rangement »** et le scinder : l'inventaire imprimable (assurance) d'un côté, l'entretien (tomes manquants, fiches à compléter, doublons) de l'autre. Le mot « Inventaire » cache les outils les plus utiles au quotidien.
- **Fiche** : réordonner (D6) ; estimation et provenance repliées par défaut.
- **Réglages** : deux niveaux (U6).

**Supprimer ou cacher**
- **Pastilles de thème dans l'en-tête** → Réglages (D2).
- **« Essai des sources » (`#/sources`)** : outil de développement ; à garder, mais seulement dans Réglages → Avancé.
- **Formulaire d'estimation manuelle dans chaque fiche** → seulement pour les volumes de valeur (U7).
- **Rangement « Teinte »** : à garder s'il plaît, sinon c'est la moins utile des trois (pas d'usage de recherche). *Question pour l'utilisateur.*

---

## 5. Priorisation proposée

| Effort ↓ / Impact → | Fort | Moyen |
|---|---|---|
| **Faible** | D1 nav mobile · Q1 wishlist depuis Vérifier · D8 état vide · U8 fraîcheur de la copie | D2 thèmes déplacés · D7 intitulés · U3 étoiles · Q3 raccourcis d'app |
| **Moyen** | U1 Annuler · Q2 Vérifier par titre · U2 note à la complétion · Q9 tomes manquants en fiche | D4 serre-livres · D6 fiche réordonnée · U6 Réglages à deux niveaux · Q4 appui long |
| **Plus lourd** | — | U4 « Que lire ensuite ? » · Inventaire scindé |

### Session retenue — S20 « Confort mobile et droit à l'erreur » (voir `ROADMAP.md`)

1. Barre d'onglets mobile, thèmes déplacés (D1, D2).
2. Bandeau « Annuler » (U1), y compris après un ajout en rafale (S19).
3. Vérifier : par titre, « Ajouter à la wishlist », fraîcheur de la copie (Q1, Q2, U8).
4. Fiche : intitulés, ordre, note à la complétion (D6, D7, U2).
5. État vide orienté Scanner (D8).

Viendraient ensuite : serre-livres (D4), « Que lire ensuite ? » (U4), raccourcis d'application (Q3), appui long (Q4). **D4, U4, Q4 et Q9 : faits en S23** (1.8.0). **Q3, U6, U5 et D3 : faits en S24** (1.9.0), sauf la recherche collante et les « Pourquoi ? » du Scanner, **faits en S25** (1.10.0) avec la wishlist enrichie et l'Entretien séparé de l'Inventaire.

---

## 6. À vérifier avec de vrais utilisateurs

Les hypothèses marquées **[hyp.]** ne valent que pour orienter. Protocole léger :
- B2 (famille) : 3 tâches sans aide (ajouter un livre lu, le noter, prêter un livre à quelqu'un). Noter les hésitations à voix haute.
- B1 en boutique : 5 vérifications chronométrées, dont une hors ligne et une sans code-barres.
- Une semaine d'usage, puis une question : « Qu'est-ce qui vous a agacé au moins deux fois ? »

**S26** (1.11.0) : Q8 (étiquettes épinglées), B5 (PDF depuis la Liste et le Mur), U7 (estimation réservée aux volumes de valeur, liste dans l'Entretien) et statuts musique (Préféré, écoute) faits. Reste la question du rangement « Teinte ».
