# Proposition : jusqu'où partager — cercle, emprunts, profils

Rédigée le 2026-12-23 (version 1.61.0). Rien n'est engagé : ce document sert à décider. Fait suite à `docs/proposition-famille.md`.

- **[code]** : lu dans le dépôt. **[doc]** : page officielle lue ou retrouvée le 2026-12-23. **[calcul]** : estimation. **[hyp.]** : à confirmer.

## 1. En bref

On peut aller jusqu'à un **cercle d'amis sur invitation** (voir une partie des rayons des autres, demander un emprunt, avoir un profil) sans serveur, sans service payant et sans changer d'architecture. Au-delà, un réseau ouvert à des inconnus demanderait de la modération, un serveur et des obligations juridiques d'un autre ordre : déconseillé.

Deux conditions avant d'inviter quelqu'un hors de la famille :
1. **Ne plus partager la bibliothèque elle-même, mais une copie choisie.** Aujourd'hui, un « lecteur » reçoit tout : prix payés, notes, noms des emprunteurs, estimations.
2. **Fermer la liste des courriels autorisés** : tout compte autorisé peut aujourd'hui la lire en entier.

## 2. Ce qui existe déjà [code]

| Brique | Portée |
|---|---|
| Bibliothèques partagées, rôles lecteur et éditeur, invitations par courriel | Famille |
| Prêt relié au compte d'un membre, « On vous a prêté » | Famille |
| « Je l'offre » : cadeau réservé, caché au destinataire | Famille |
| Lectures terminées partagées, Bilan familial | Famille, sur accord |
| Vérifier sur toutes les bibliothèques accessibles | Famille |
| Vitrine de la wishlist, florilèges par lien | Public, sans compte |

**Ce qui manque au milieu** : entre « tout voir » (membre) et « voir une copie figée » (vitrine), il n'y a rien pour des amis. Et personne ne peut *demander* : un prêt ne se crée que du côté de celui qui prête.

## 3. Les paliers

| Palier | Qui | Ce qu'on y gagne | Effort | Avis |
|---|---|---|---|---|
| **1. Demander** (fait, 1.62.0) | Membres actuels (famille) | Demande d'emprunt, accord, suivi ; profil avec ex-libris | 1 à 2 sessions, règles v6 | **À faire** |
| **2. Cercle** | Amis invités | Rayons choisis, wishlist, « qui a ce livre ? » dans tout le cercle | 2 à 3 sessions, règles v7 | **À faire si des amis sont prêts à venir** |
| **3. Club** | Le cercle | Recommander un volume, fil des nouveautés, table de jeu de rôle à plusieurs | 2 sessions ou plus | Plus tard, d'après l'usage |
| **4. Réseau ouvert** | Inconnus | Découverte | Autre projet | **Déconseillé** |

### Palier 1 : demander un emprunt

1. Dans la bibliothèque d'un autre, la fiche d'un volume possédé propose « Demander à l'emprunter », avec un mot et une date facultatifs.
2. Le propriétaire voit « Camille aimerait emprunter *Lanternes* » : **Prêter**, **Plus tard**, **Non**.
3. « Prêter » crée le prêt relié, comme aujourd'hui. Le livre apparaît chez l'emprunteur dans « On vous a prêté », avec sa date.
4. Le propriétaire marque le retour ; l'emprunteur peut annoncer « Je te le rends ».

Déjà prêté : la fiche dit « Prêté en ce moment », **sans dire à qui**, et la demande attend son tour.

### Palier 2 : le cercle

- Chacun choisit **ce qu'il montre** : des rayons entiers, sauf certains volumes. Rien n'est montré par défaut.
- Un ami voit titre, auteur, éditeur, tome, couverture, disponibilité. **Jamais** : prix payé, valeur, notes, emplacement, avis, lectures, noms des emprunteurs.
- En boutique, Vérifier peut répondre « Camille l'a » : utile avant d'acheter un supplément de JdR.
- « Je l'offre » s'étend aux amis.

### Profil : un ex-libris plutôt qu'une photo

Un **ex-libris** est la marque du propriétaire collée dans un livre : c'est l'avatar naturel d'une bibliothèque.

- Un motif dessiné (hibou, clé, dragon, phare, dé…), une couleur, des initiales ; un nom choisi, distinct de celui du compte Google.
- Il signerait vos demandes, vos florilèges, vos vitrines et l'inventaire imprimé.
- Sans photo : rien à modérer, rien à téléverser, adapté à un enfant. La photo du compte Google est à éviter, elle vient d'une adresse extérieure et l'utilisateur ne l'a pas choisie pour cela.
- Pas de niveaux ni de récompenses.

## 4. Comment, sans serveur

**Une copie choisie, pas la bibliothèque.** Firestore ne sait pas masquer un champ : qui lit un document le lit en entier. Le cercle lirait donc un catalogue à part, construit champ par champ comme les vitrines (`js/showcase.js`).

```
profils/{uid}                     nom, exlibris ; lu par le cercle
catalogues/{uid}__{n}             lecteurs [uid], volumes (copie limitée) ; écrit par son propriétaire
demandes/{id}                     de, a, volume (titre, tome), mot, etat, dates ; lue par ces deux comptes seulement
invitations/…                     existe ; un type « ami » s'y ajoute
```

**Quota gratuit** : 50 000 lectures et 20 000 écritures par jour, au-delà le service s'arrête jusqu'au lendemain sur l'offre gratuite [doc].

| | Bibliothèque lue volume par volume | Catalogue regroupé |
|---|---|---|
| 1 000 volumes, première ouverture | 1 000 lectures | 1 lecture |
| 10 amis ouvrent chacun 9 bibliothèques de 1 000 volumes | 90 000 : quota dépassé | 90 |

[calcul] sur environ 240 octets par volume, mesurés sur le jeu fictif, soit 240 Ko pour 1 000 volumes ; un document accepte 1 Mio, donc 3 000 volumes par prudence.

**Notifications : pas sans serveur.** Une notification téléphone demande un environnement de confiance qui garde les clés d'envoi [doc]. À la place :
- une pastille et une ligne dans l'application à l'ouverture ;
- « Prévenir par message » ouvre le menu de partage du téléphone, avec un texte prêt.

Le Worker Cloudflare du relais pourrait techniquement envoyer des notifications. Il est aujourd'hui limité à la lecture, sans clé ni donnée personnelle : ce serait une vraie extension à décider, pas un détail. À n'envisager que si les demandes restent sans réponse.

**Règles à publier par l'utilisateur** à chaque palier. Elles ne peuvent pas être essayées ici, faute d'émulateur (Java absent) : c'est le principal risque technique. À lever avant le palier 2, qui ouvre des données à des personnes extérieures.

## 5. À corriger de toute façon [code]

| Constat | Conséquence | Correction |
|---|---|---|
| `config/acces` est lisible par tout compte autorisé | Chaque invité peut lire les courriels de tous les autres | Lecture par l'administrateur seul ; seul son écran s'en sert |
| Un nouveau compte doit être ajouté à la liste par l'administrateur | Un ami ne peut inviter personne sans vous | Voulu en famille ; au palier 2, vous restez le seul à ouvrir la porte. À garder |
| Le profil d'un membre contient son courriel | Les membres d'une bibliothèque le voient | Acceptable en famille ; au palier 2, un profil sans courriel |

## 6. Droit et vie privée

- **Famille et amis** : la CNIL écarte le RGPD pour un fichier tenu à des fins exclusivement personnelles, dans un cadre strictement familial ou amical ([réponse CNIL](https://cnil.fr/fr/cnil-direct/question/1817)). Un cercle restreint, sur invitation et sans but commercial, me paraît y entrer. C'est mon interprétation : la CNIL ne donne ni nombre maximal ni exemple d'application.
- **Où cela bascule** : inscriptions ouvertes, amis d'amis, recherche de personnes, profil public. L'utilisateur deviendrait responsable de traitement : information, droits des personnes, sécurité, durées de conservation.
- **Enfants** : si le RGPD s'applique, un mineur consent seul à partir de 15 ans ; avant, il faut son accord et celui d'un titulaire de l'autorité parentale ([loi du 6 janvier 1978, art. 45](https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000886460)). Dans tous les cas : pas de catalogue d'enfant montré aux amis, pas de message, profil à ex-libris.
- **Non étudié** : les obligations des hébergeurs de contenus, qui ne se poseraient qu'au palier 4.

**Principes à tenir, quel que soit le palier**
1. Rien n'est montré par défaut.
2. On voit d'avance ce que l'autre verra (« Voir comme Camille »).
3. Quitter ou retirer quelqu'un efface aussitôt son accès ; ce qu'il a déjà vu ne se reprend pas, et l'écran le dit.
4. Pas de « vu à », pas de relance automatique, pas de compteur d'amis.

## 7. Ce qui se fait ailleurs

Des applications ne font que cela : parcourir les étagères d'amis approuvés, demander, accepter ou refuser, avec liste d'attente ([ShelfLog](https://mwm.ai/apps/shelflog-book-lending/6771819627), [Librella](https://apps.apple.com/us/app/librella/id6475585434), non essayées). Le parcours demande, accord, retour est donc éprouvé. Ce que l'application a de propre : les gammes de jeu de rôle, les disques et les jeux dans le même catalogue, et la vérification en boutique.

## 8. Recommandation

1. **S78, palier 1** : demandes d'emprunt entre membres et ex-libris, avec la fermeture de la liste des courriels. Utile dès maintenant, même à deux.
2. **Essai réel** pendant quelques semaines : une demande a-t-elle été faite ? Le second compte n'a encore jamais été vérifié (`docs/verifications.md`).
3. **Palier 2** seulement si trois personnes extérieures sont prêtes à venir, et après avoir pu essayer les règles dans un émulateur.

Un réseau vide n'apporte rien : le nombre de personnes prêtes à venir compte plus que les fonctions.
