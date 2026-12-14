# Application app.himmelsweg.fr

Application du pèlerinage, installable sur téléphone et utilisable **hors ligne**.
Une seule app pour tout le monde : chacun voit ce que ses rôles lui permettent.

## L'essayer tout de suite (mode démo)

Sans réglage, l'app démarre en **mode démo** avec 24 pèlerins fictifs : on choisit une personne
(présidente, repas, logistique, chef de chapitre, adjoint sécurité, pèlerine) pour voir ce qu'elle voit.
Rien n'est envoyé nulle part : tout reste dans le navigateur.

```bash
cd app
npm install
npm run dev        # aperçu sur http://localhost:5173
```

## Ce que contient cette première version (le socle)

- Connexion : lien personnel (pèlerins et équipes), lien de connexion envoyé par un admin (admins).
- Onglets **Avant / Pendant / Après** : rubriques modifiables par les admins (liste d'affaires, horaires,
  transport, préparation spirituelle, numéros d'urgence, chants et prières, remerciements…).
  Bouton « Appeler les secours (112) » dans Pendant.
- **Pèlerins** (admins) : liste, recherche, filtres hommes/femmes, rôles, mineurs, volontaires chef ;
  fiche avec chapitre, rôles (plusieurs possibles), validation des chefs, lien personnel à afficher ou remplacer,
  ajout manuel.
- **Mon équipe** : le chef de chapitre et l'adjoint sécurité voient leur chapitre, la logistique voit tout le monde.
- **Moi** : boutique, don, mes informations, installation sur le téléphone, lien vers l'éditeur du site (admins).

À venir : repas, logistique, chapitres, messages et notifications, carte hors ligne, alerte accident, photos,
questionnaire, effacement automatique, liaison HelloAsso et Gmail.

## Qui voit les données sensibles

Santé, contact d'urgence, régime et référent des mineurs sont rangés à part (`membres/{id}/prive/fiche`).
La base ne les envoie qu'aux **admins**, à la **logistique**, à l'**adjoint sécurité du même chapitre** et
à la personne elle-même. Le chef de chapitre voit son chapitre sans la santé ; l'équipe repas ne voit aucune fiche.

Ces règles sont dans [`firebase/firestore.rules`](firebase/firestore.rules) et vérifiées par des tests :

```bash
npm run test:regles   # lance une base d'essai locale (Java requis) et 10 tests de droits
```

## Organisation du code

| Fichier | Rôle |
|---|---|
| `src/donnees/modele.js` | Rôles, périodes, liens, calcul de l'âge, droits affichés |
| `src/donnees/demo.js`, `exemples.js` | Mode démo et données fictives |
| `src/donnees/firebase.js` | Vraie base Firebase (hors ligne inclus) |
| `src/ecrans/` | Écrans : connexion, contenus, pèlerins, moi |
| `firebase/firestore.rules` | Règles de sécurité de la base |
| `tests/regles.test.js` | Tests des règles |

## Mise en ligne

Projet Firebase : **himmelsweg-cbd26** (compte pelerinagehimmelsweg@gmail.com). Sa configuration publique est
dans `.env.production` : `npm run build` produit l'app reliée à la vraie base, `npm run dev` reste en démo
(ajouter `?demo` à l'adresse force la démo).

Publication automatique par GitHub (`.github/workflows/app.yml`) à chaque modification de `app/` sur main :
construction, tests des règles, puis publication de l'app et des règles. Il faut une fois :

1. Firebase → Paramètres du projet → Comptes de service → « Générer une nouvelle clé privée » (fichier JSON).
2. GitHub → Settings → Secrets and variables → Actions → New repository secret,
   nom `FIREBASE_SERVICE_ACCOUNT`, valeur = tout le contenu du fichier. Puis supprimer le fichier.
3. Firestore → collection `admins` : créer **le premier** admin à la main (identifiant = adresse Gmail en minuscules).
   Les suivants s'ajoutent dans l'app : **Messages → Inviter des personnes**, ou **Réglages → Présidente, aumônier et admins**
   (la présidente et l'aumônier y sont désignés ; une fois désignés, eux seuls peuvent changer ce réglage).
4. Authentication → Paramètres → Domaines autorisés : ajouter `app.himmelsweg.fr`.

L'app répond alors sur https://himmelsweg-cbd26.web.app, puis sur app.himmelsweg.fr une fois le domaine relié
(Firebase Hosting → Ajouter un domaine personnalisé, puis les lignes DNS indiquées chez IONOS).
Le script Google (à venir) récupérera les inscrits HelloAsso, enverra les liens et ouvrira les sessions.

## Espace pèlerin et espace admin

Un admin se connecte avec **son lien admin**, le seul accès à l'espace admin : un lien par admin, permanent, valable
sur tous ses appareils tant que son adresse est dans `admins`. Il part par e-mail depuis secretariat@himmelsweg.fr, avec
l'invitation d'admin, ou depuis Réglages → Présidente, aumônier et admins (« Renvoyer son lien », « M’envoyer mon lien ») ;
c'est toujours le même lien (`liensAdmin/{cle}`, actions `lienAdmin` et `connexionLienAdmin` du script). Un admin retiré
perd l'accès et son lien est détruit. Il n'y a plus de connexion Google (supprimée en décembre 2026) ; l'écran de connexion
ne parle pas des admins. S'il est aussi inscrit (fiche de pèlerin à la même adresse e-mail), le lien admin ouvre la
session de sa fiche avec ses droits d'admin attachés (jeton portant `adminEmail`, revérifié dans `admins` à chaque lecture). Un bouton **Pèlerin / Admin** en haut de l'app fait passer d'un espace à l'autre ;
l'app rouvre le dernier espace utilisé. L'espace admin a ses onglets : Tableau, Pèlerins, Messages, Site, Réglages.
