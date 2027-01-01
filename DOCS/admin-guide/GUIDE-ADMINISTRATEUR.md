---
title: "Guide de l'administrateur"
subtitle: "Le panneau d'administration de Lumen3D, onglet par onglet"
eyebrow: "IRIBHM · ULB — Lumen3D"
version: "Plateforme Web 1.101.3"
date: "Décembre 2026"
abstract: "Tout ce qu'on peut faire depuis le panneau d'administration du site : gérer et importer les jeux de données, les mettre au format courant, personnaliser le site public, installer des fonctions, mettre la plateforme à jour. Écrit pour quelqu'un qui n'a jamais vu ce panneau et qui ne sait pas coder."
lang: fr
toc-class: compact
toc-title: "Sommaire"
cover-image: img/shell-overview.png
---

# Comment lire ce guide {.unnumbered}

::: lead
Ce document explique **tout ce qu'on peut faire depuis le panneau d'administration** du site.
Il est écrit pour quelqu'un qui **n'a jamais vu ce panneau** et qui **ne sait pas coder** : aucune commande, aucun fichier à éditer, tout se fait à la souris, dans un navigateur.
:::

::: remember
**Deux règles à retenir avant de commencer**

1. **Rien n'est perdu tant que vous n'avez pas cliqué sur [Enregistrer]{.ui}** (ou [Sauvegarder]{.ui}, ou [Publier]{.ui}). Vous pouvez cliquer partout pour explorer. Seules exceptions, signalées chaque fois : l'œil de visibilité d'un dataset, l'ajout d'une image à la galerie et les mises à jour de données agissent tout de suite.
2. **Le panneau ne modifie jamais les pixels de vos images.** Les valeurs du niveau natif sont conservées voxel pour voxel. Il règle des noms, des textes, des couleurs, la visibilité ; il peut aussi **ajouter ou reconstruire des fichiers dérivés** (import, mise à jour des données, galerie), toujours sur demande.
:::

## Le panneau en quatre groupes

Le menu de gauche range les 17 onglets en **quatre groupes**, selon ce que vous êtes en train de faire. Ce guide suit le même ordre.

| Groupe | Onglets | Chapitres |
|---|---|---|
| **Prise en main** | Connexion, tour du panneau | 1 – 2 |
| **Données** | Datasets · Import · Mises à jour des données · Intégrité des données · Types de données · Statistiques · Stockage | 3 – 7 |
| **Site public** | Identité · Apparence · Pages · Import / export de pages · Mentions légales | 8 – 11 |
| **Extensions** | Plugins (la liste, puis sa vue *Marketplace*) | 12 – 13 |
| **Système** | Mises à jour (et page *Notes de version*) · Pipeline · Sécurité · Documentation | 14 – 17 |
| **Annexes** | Première installation · En cas de problème · Glossaire | A – C |

## Comment lire ce guide

:::: cards
::: card
#### 🚀 Je viens d'arriver
Chapitres **1 et 2**, puis l'**annexe B** (« En cas de problème »). Dix minutes suffisent.
:::
::: card
#### 📦 J'ai de nouvelles données
Chapitre **4** (Import), puis **3** (Datasets) pour les nommer et les rendre publiques.
:::
::: card
#### 🛠 Je maintiens le site
Chapitres **5**, **12 à 14** : mises à jour des données, plugins, version de la plateforme.
:::
::::

Les mots entre crochets bleus, comme [Enregistrer]{.ui}, sont **les textes exacts affichés à l'écran**. Les cercles rouges numérotés des captures renvoient au tableau placé juste dessous. Toutes les captures montrent un jeu de démonstration.

# 1. Se connecter au panneau

::: chapter-intro
- Le panneau n'a **aucun lien** depuis le site public : on tape son adresse.
- Un identifiant, un mot de passe, et c'est parti pour **8 heures** de session.
- Après trop d'essais ratés, le panneau fait **attendre 15 minutes**.
:::

## 1.1. L'adresse

Le panneau d'administration n'est **pas** accessible depuis un lien du site public : il n'y a volontairement aucun bouton « Admin » sur les pages visibles, et le panneau demande aux moteurs de recherche de ne pas l'indexer.

Pour y accéder, il faut **taper l'adresse à la main** dans la barre du navigateur :

```
https://<adresse-du-site>/admpan.html
```

Remplacez `<adresse-du-site>` par l'adresse habituelle du site. Par exemple, si le site public est `https://microscopy.example.be`, le panneau est à `https://microscopy.example.be/admpan.html`.

::: tip
Mettez cette adresse en favori dans votre navigateur : vous n'aurez plus à la retenir.
:::

## 1.2. Les identifiants

::: note
**Identifiants d'accès**

- **Identifiant :** [ ]{.field-line}
- **Mot de passe :** [ ]{.field-line}

*(À compléter. Ne diffusez ces informations qu'aux personnes qui doivent réellement administrer le site.)*
:::

Dans la version PDF de ce guide, vous pouvez imprimer cette page et écrire à la main, ou garder le fichier à l'abri.

## 1.3. L'écran de connexion

![Écran de connexion du panneau (jeu de démonstration).](img/login.png){.shot width=62%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Votre **identifiant** (`admin` par défaut). |
| 2 | Votre **mot de passe**. |
| 3 | [Se connecter]{.ui} ouvre le panneau. La touche <kbd>Entrée</kbd> fait la même chose. |
:::

C'est un vrai formulaire : le gestionnaire de mots de passe de votre navigateur (Chrome, Firefox…) peut mémoriser et remplir **l'identifiant et le mot de passe**.

Si la connexion échoue, un message s'affiche au-dessus des champs. Il dit **pourquoi** :

| Message | Ce que ça veut dire |
|---|---|
| « Identifiants incorrects. » | L'identifiant ou le mot de passe est faux. |
| « Trop de tentatives. Réessayez dans N min. » ou « Trop de tentatives. Réessayez plus tard. » | Trop d'échecs récents : attendez (§1.4). |
| « Serveur injoignable. Vérifiez la connexion et réessayez. » | Le serveur n'a pas répondu : réseau coupé, ou serveur arrêté. |
| « Le serveur n’a pas pu traiter la connexion (HTTP 500). Réessayez, ou consultez les journaux du serveur. » | Une panne du serveur, pas un mauvais mot de passe. Le numéro HTTP (500 ici, il varie) aide l'hébergeur. |
| « Connexion indisponible : le serveur ne peut pas enregistrer les tentatives. Vérifiez les droits du dossier api/. » | Le serveur ne peut pas écrire son compteur d'essais : un problème de permissions (chapitre 16). |

Un mot de passe juste ne sert donc à rien tant que le message n'est pas « Identifiants incorrects. » : réglez d'abord le problème de réseau ou de serveur.

## 1.4. Essais répétés et durée de session

::: warning
**Le panneau se protège des essais répétés.** Chaque échec est compté **avant** la vérification du mot de passe, par adresse : après **10 échecs en 15 minutes**, l'accès est bloqué pendant **15 minutes** (« Trop de tentatives. Réessayez dans N min. », le message suivant la langue du panneau ; même message pour le changement de mot de passe, l'approbation d'un plugin et l'installation depuis la marketplace). Un plafond global de 200 essais par 15 minutes protège aussi le site contre une attaque venue de plusieurs adresses.
:::

- Un mauvais identifiant coûte **le même temps** qu'un mauvais mot de passe : on ne peut pas deviner quels comptes existent.
- La session dure **8 heures**, puis il faut se reconnecter. Changer le mot de passe dans l'onglet Sécurité garde votre session et ferme toutes les autres.
- Si le mot de passe est changé hors du panneau (fichier du mot de passe remplacé par un autre ou effacé sur le serveur, ou `python dev_server.py --set-password` sur un serveur Python), **toutes** les sessions s'arrêtent, la vôtre comprise.
- Le jeton de session n'est **pas** lisible par les pages du site ; il disparaît à la déconnexion.

::: tech
Derrière un serveur « proxy inverse », le serveur doit connaître l'adresse du proxy (option `--trusted-proxy`, variable `LUMEN_TRUSTED_PROXIES` ou fichier `api/trusted-proxies.json`). Sinon, tous les visiteurs ressemblent au proxy et se partagent le même compteur d'essais. C'est un réglage d'hébergement, à demander à la personne qui gère le serveur.
:::

::: warning
**Le mot de passe n'est écrit nulle part sur le serveur.** Il est transformé en une empreinte irréversible (voir chapitre 16). Personne, pas même l'hébergeur, ne peut le retrouver. **Si vous le perdez**, la seule solution est décrite en [annexe B](#annexe-b--en-cas-de-problème).
:::

# 2. Le tour du propriétaire

::: chapter-intro
- Un menu de gauche en **4 groupes**, une barre du haut, une zone de travail.
- Une pastille orange vous prévient quand **vous avez des modifications non sauvegardées**.
- <kbd>Ctrl</kbd> + <kbd>S</kbd> enregistre l'onglet ouvert.
:::

Une fois connecté, l'écran se divise en trois zones qui ne changent jamais : le **menu**, la **barre du haut**, et la **zone de travail** où s'affiche l'onglet choisi.

## 2.1. Le menu de gauche

![Vue générale du panneau : le menu en quatre groupes, la barre du haut.](img/shell-overview.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Groupe **Données** : Datasets, Import, Mises à jour des données, Intégrité des données, Types de données, Statistiques, Stockage. |
| 2 | Groupe **Site public** : Identité, Apparence, Pages, Import / export de pages, Mentions légales. |
| 3 | Groupe **Extensions** : Plugins. |
| 4 | Groupe **Système** : Mises à jour, Pipeline, Sécurité, Documentation. |
| 5 | **Fil d'Ariane** : « groupe › onglet » ouvert. |
| 6 | **Thème** clair / sombre du panneau (votre affichage seulement). |
| 7 | **Langue** du panneau : français, anglais, espagnol, néerlandais. |
| 8 | **Déconnexion.** |
| 9 | [Réduire]{.ui} : replie le menu en icônes pour gagner de la place (le choix est mémorisé). |
| 10 | [← Explorer]{.ui} : ouvre le site public dans un nouvel onglet, pratique pour vérifier l'effet d'une modification. |
:::

Le bouton [Réduire]{.ui} replie le menu en icônes seules. Un **petit point coloré** apparaît à côté de [Mises à jour]{.ui} quand une nouvelle version de la plateforme existe. Un autre apparaît à côté d'[Import]{.ui} quand un transfert est en cours.

Sur un téléphone, le menu devient un tiroir (bouton [Menu]{.ui}). Le panneau reste pensé pour un **écran large** : l'éditeur de datasets en particulier.

::: note
**Fenêtre étroite (860 px de large ou moins).** L'onglet Datasets masque son aperçu. Sans aperçu, [🧭 Définir l'orientation]{.ui} et la vue par défaut sont désactivés, avec ce rappel : « Élargissez la fenêtre pour afficher l'aperçu : le repère et la vue par défaut se définissent en regardant le volume. ». Le sens de l'échantillon et les noms d'axes restent modifiables. Élargir la fenêtre fait revenir l'aperçu.
:::

## 2.2. La barre du haut

![La barre du haut avec la pastille « Modifications non sauvegardées ».](img/shell-topbar.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Le **fil d'Ariane** : groupe puis onglet. |
| 2 | La pastille orange **« Modifications non sauvegardées »**. |
| 3 | Le **thème** du panneau. |
| 4 | La **langue** du panneau. |
| 5 | Votre **nom d'utilisateur**. |
| 6 | La **déconnexion**. |
:::

## 2.3. Les modifications non sauvegardées

Dès que vous changez quelque chose sans l'enregistrer, la pastille orange apparaît. C'est un **rappel**, pas une erreur : tant qu'elle est là, vos changements ne sont visibles que par vous.

- Elle est calculée **onglet par onglet** (Datasets, Types de données, Identité, Apparence, Mentions légales, Pages). Elle ne s'allume plus parce que vous avez seulement **ouvert** un dataset.
- Si vous changez d'onglet avec des modifications en attente : « Modifications non sauvegardées. Continuer sans sauvegarder ? ». Répondre oui **abandonne vraiment** les modifications. Répondre non vous **laisse sur l'onglet**, modifications intactes.
- <kbd>Ctrl</kbd> + <kbd>S</kbd> (<kbd>Cmd</kbd> + <kbd>S</kbd> sur Mac) **enregistre l'onglet visible** : Datasets, Types de données, Identité, Apparence, Mentions légales.

::: note
**Session expirée pendant que vous travaillez ?** Le panneau remet l'écran de connexion avec le message « Session expirée : vos modifications non enregistrées sont conservées. Reconnectez-vous pour continuer. ». Les onglets restent en place derrière : après reconnexion, vous retrouvez votre travail.
:::

::: note
**Panneau ouvert dans deux onglets du navigateur ?** Si vous vous reconnectez dans l'un, l'autre garde un jeton périmé. Un enregistrement refusé pour cette raison est **réessayé une fois tout seul** avec un jeton neuf. Si cela ne suffit pas : « Votre session a changé dans un autre onglet. Rechargez cette page puis réessayez. ». Rechargez, puis refaites la modification.
:::

Quand un **import est en cours**, la déconnexion et les liens qui quittent le panneau demandent une confirmation (chapitre 4). Les onglets se chargent à leur première ouverture : une première visite peut prendre une fraction de seconde.

- Un onglet qui ne peut pas se charger affiche, en haut, « Impossible de charger cet onglet. Rechargez la page. » et un bouton [Réessayer]{.ui}, qui recharge l'onglet depuis le début.
- Les **messages** (en bas de l'écran) restent de 3 à 8 secondes selon leur longueur, et ne disparaissent pas tant que la souris est dessus. Un **message d'erreur reste affiché** jusqu'à ce que vous le fermiez (croix ✕). Cinq messages au plus sont visibles à la fois.

## 2.4. Les onglets en un coup d'œil

| Onglet | À quoi ça sert | Fréquence |
|---|---|---|
| **Datasets** | Nommer, décrire, orienter, afficher ou masquer chaque jeu de données | Courant |
| **Import** | Envoyer le dossier produit par le pipeline, depuis le navigateur | Courant |
| **Mises à jour des données** | Mettre les jeux de données publiés au format de données courant | Occasionnel |
| **Intégrité des données** | Vérifier que chaque jeu de données est complet et au format courant | Occasionnel |
| **Types de données** | Le nom public des trois catégories (3D, 2D, Live) | Rare |
| **Statistiques** | Voir la fréquentation du site | Occasionnel |
| **Stockage** | Voir la place occupée sur le disque, par type et par jeu de données | Occasionnel |
| **Identité** | Nom du site, vocabulaire, pied de page, menu | Rare |
| **Apparence** | Couleurs, police et arrondis du site public | Rare |
| **Pages** | Modifier le contenu des pages (accueil, à propos…) | Courant |
| **Import / export de pages** | Déplacer des pages entre sites, garder plusieurs versions par page | Occasionnel |
| **Mentions légales** | Texte légal | Rare |
| **Plugins** | Installer, activer, approuver, mettre à jour, désinstaller les fonctions du visualiseur | Rare |
| **Mises à jour** | Mettre la **plateforme**, les plugins et le pack Pipeline à jour | Occasionnel |
| **Pipeline** | Télécharger l'outil qui prépare les nouvelles données | Rare |
| **Sécurité** | Mot de passe et permissions | Rare |
| **Documentation** | Lire et télécharger les guides publiés | Occasionnel |

::: warning
**Deux onglets commencent par « Mises à jour », et ils ne font pas la même chose.** [Mises à jour des données]{.ui} (groupe Données) met à niveau le **format des jeux de données** publiés. [Mises à jour]{.ui} (groupe Système) met à jour **le logiciel** : plateforme, plugins, pack de traitement.
:::

# 3. Datasets — les jeux de données

::: chapter-intro
- C'est l'onglet que vous ouvrirez le plus souvent : il **décrit** les jeux de données et décide **lesquels sont publics**.
- Trois colonnes : la **liste**, l'**aperçu** (le vrai visualiseur), les **réglages**.
- Un dataset arrive par l'onglet **Import** (ou par FTP) ; ici, on le rend présentable.
:::

![L'onglet Datasets avec un dataset ouvert (jeu de démonstration).](img/tab-datasets.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Le nombre total de jeux de données. |
| 2 | La **recherche** : nom, stade, spécimen. |
| 3 | Les **filtres** par type (voir §3.2). |
| 4 | Le dataset sélectionné dans la liste. |
| 5 | L'**aperçu** : le vrai visualiseur, avec la barre latérale des canaux. |
| 6 | Les **réglages** du dataset (colonne de droite). |
:::

::: analogy
**Une bibliothèque et ses fiches.** Les volumes sont les livres, posés sur les rayons par le pipeline. Cet onglet n'écrit pas les livres : il remplit **la fiche** de chacun (titre lisible, description, orientation, image de couverture) et décide s'il est **en rayon public** ou en réserve.
:::

## 3.1. Comment un jeu de données arrive-t-il ici ?

Vous ne **créez** pas un jeu de données depuis le panneau. Il y a deux voies :

::: steps
1. Les images brutes du microscope sont traitées par le **pipeline** (chapitre 15).
2. Le dossier produit est envoyé au serveur : soit par l'onglet **Import** (glisser-déposer dans le navigateur, chapitre 4), soit copié dans `DATA_WEB` par FTP.
3. Il **apparaît immédiatement** dans cette liste : il n'y a rien à régénérer, aucun bouton à cliquer.
:::

::: warning
Un dataset **publié par l'Import** arrive **masqué** de l'explorateur public. Il faut venir ici, l'ouvrir et activer [Visibilité]{.ui} (ou cliquer l'œil de sa ligne). Un dataset copié par FTP, lui, est visible d'emblée.
:::

## 3.2. La colonne de gauche : trouver un jeu de données

:::::: cols-wide-right
::::: col
![La liste, avec un dataset masqué (le premier).](img/datasets-list.png){.shot width=100%}
:::::
::::: col
::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Le **nombre** de jeux de données. |
| 2 | La **recherche** : un morceau de nom, la liste se filtre en direct ; la croix efface. |
| 3 | Les **filtres** : [Tous]{.ui}, **un filtre par type de données** ([3D]{.ui}, [2D]{.ui}, [Live]{.ui}), [Masqués]{.ui} et [Import]{.ui}. |
| 4 | Le **stade** de l'embryon. |
| 5 | Le badge **masqué** : ce dataset n'est pas public. |
| 6 | L'**œil** : montre ou masque le dataset **immédiatement**, sans passer par [Sauvegarder]{.ui}. |
| 7 | Le **point coloré** : [Configuré]{.ui} (vert) ou [Non configuré]{.ui} (ambre). |
:::
:::::
::::::

- Les noms des filtres de type sont **ceux que vous avez choisis** dans l'onglet Types de données (chapitre 6). Il y a **trois** types : le suivi de cellules est une couche d'un dataset *Live*, pas un type à part.
- Le filtre [Import]{.ui} montre les datasets dont le transfert n'est pas publié (§3.10).
- Le **point coloré n'est pas un contrôle d'intégrité** : vert veut dire que le dataset a déjà été enregistré au moins une fois depuis ce panneau (ou possède une vignette) ; ambre qu'il ne l'a jamais été. Pour un vrai contrôle, voir [Intégrité des données]{.ui} (§7.3).

::: note
L'œil change la visibilité **tout de suite** (toast « Dataset masqué de l'explorer. » ou « Dataset visible dans l'explorer. »). C'est la seule modification d'un dataset qui ne passe pas par [Sauvegarder]{.ui}.
:::

::: warning
**Badge « ⚠ Métadonnées illisibles ».** Le fichier de description (`metadata.json`) de ce dataset est endommagé, ou encore en cours de copie. Le dataset reste dans la liste, sous son nom de dossier, mais un clic ne l'ouvre pas : un message dit « Le fichier de description du jeu de données est endommagé ou en cours de transfert. Rien n'a été modifié ; réessayez dans un instant. ». Si le badge reste, le fichier doit être réparé ou recopié sur le serveur (par exemple en réimportant le dossier).
:::

Une liste vide affiche « Aucun dataset trouvé. ». Si la liste ne peut pas se charger : « Impossible de charger les datasets. Vérifiez que PHP est actif. » et un bouton [Réessayer]{.ui}.

## 3.3. La colonne du milieu : l'aperçu

:::::: cols-wide-right
::::: col
![L'aperçu : le vrai visualiseur dans le panneau.](img/datasets-preview.png){.shot width=100%}
:::::
::::: col
::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Le **visualiseur 3D** (ou 2D pour une photographie), tel que le voit un visiteur. |
| 2 | Le nom du dataset et ses **dimensions** (`X×Y×Z · n canaux`, ou `X×Y px`). |
| 3 | [📸 Redéfinir la preview]{.ui} : fige la vue actuelle comme **vignette** du dataset dans l'explorateur. |
:::
:::::
::::::

Vous pouvez faire tourner le volume, changer les couleurs, régler le contraste : exactement comme un visiteur. Le chargement d'un gros volume prend quelques secondes (les données arrivent par petits blocs).

::: note
Seuls les plugins qui acceptent d'être **embarqués** (contexte « panel ») se chargent dans l'aperçu : Presentation Mode, Download Center, Screenshot et quelques autres n'y apparaissent pas. **Ce n'est pas un bug** (voir chapitre 12).
:::

::: tip
**Redéfinir la preview** : orientez le volume comme vous voulez qu'il apparaisse dans l'explorateur, puis cliquez. Le bouton passe par « Capture… » puis « Enregistrement… » ; un toast confirme « Preview mise à jour ✓ ». Le bouton marche aussi pour une **photographie 2D** : cadrez-la, puis cliquez.
:::

Si l'aperçu n'a pas fini de se charger, ou ne répond pas dans les **8 secondes**, le bouton se libère avec « La prévisualisation n'a pas répondu. Attendez qu'elle ait fini de se charger, puis réessayez. ». Si la capture échoue : « La prévisualisation n'a pas pu être capturée. Réessayez ; si l'échec persiste, rechargez la prévisualisation. ».

### Ce que l'aperçu enregistre, et ce qu'il oublie

Certains réglages faits dans l'aperçu sont **récupérés par le panneau** et enregistrés quand vous cliquez [Sauvegarder]{.ui} :

- les **réglages de canaux** : nom, couleur, min / max / gamma, affiché ou masqué ;
- la **luminosité** (Exposure) ;
- l'**orientation** si vous êtes en train de la définir (§3.8).

Tout le reste — position de la caméra, mode de rendu, qualité, fond, plan de coupe — sert à regarder et **n'est pas conservé**.

### La qualité de rendu

La section **Qualité de Rendu** de la barre latérale de l'aperçu est celle du visiteur. Ce qu'elle propose dépend du **format** du jeu de données (chapitre 5) :

| Format | Ce que vous voyez |
|---|---|
| 1 à 4 | Une liste **256x256 / 512x512 / 1024x1024 / Native**. |
| 5 | Deux listes, **Résolution** et **Qualité**, et le bouton [Comment choisir ?]{.ui}, qui explique le choix. |
| 6 | La liste des **résolutions** et la case [Chargement rapide]{.ui}, cochée par défaut. |

![La section Qualité de Rendu d'un jeu de données au format 6.](../documentation/img/ch09/quality-format6.png){.shot width=70%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Une **résolution** de la liste (Natif, 1024, 512, 256), avec sa taille en voxels et en mémoire graphique. |
| 2 | La **résolution affichée** (ici 512). |
| 3 | La case [Chargement rapide]{.ui}, cochée. |
:::

- **[Chargement rapide]{.ui}** (format 6) : coché, le volume se charge en WebP **qualité 30**, plus léger ; décoché, il se charge **sans perte**, avec des téléchargements plus gros. Ce choix se mémorise dans **ce seul navigateur**. Les **exports** restent toujours sans perte, quel que soit le réglage.
- **Mémoire graphique** : il n'y a plus de réglage à faire. La plateforme prend seule **60 % de la mémoire vidéo dédiée** de la carte, sans dépasser **16 Gio**. Sur une carte de moins de 5 Gio, elle garde 2 Gio libres pour le reste du système, sans descendre sous 1 Gio. Si le navigateur ne déclare pas la carte, une valeur forfaitaire est utilisée (selon le type de carte et la mémoire déclarée). Une valeur réglée à la main est **effacée** au premier chargement du visualiseur.
- **Pendant une rotation**, la qualité **ne baisse plus** : le même rendu est gardé, au repos comme en mouvement. En mode **Fluorescence (type Imaris)**, le rendu s'affiche **tout de suite** après un changement de réglage.

::: note
Il n'y a plus de réglage de « détail par zone » : la qualité affichée est celle que vous choisissez, et le volume entier reste chargé.
:::

## 3.4. La colonne de droite : les réglages

:::::: cols-wide-right
::::: col
![Le haut de la colonne de droite : visibilité et identification.](img/datasets-config-top.png){.shot width=100%}
:::::
::::: col
::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | [Sauvegarder]{.ui} (<kbd>Ctrl</kbd> + <kbd>S</kbd>) : enregistre le formulaire. |
| 2 | [↺ Reset]{.ui} : annule vos changements non enregistrés. |
| 3 | **Visibilité** : l'interrupteur applique **tout de suite**. |
| 4 | **Nom d'affichage** : le nom que verront les visiteurs. |
| 5 | **Stade** (et **Embryon**, à côté) : les étiquettes de filtrage. |
| 6 | **Description** : texte libre de la fiche publique. |
| 7 | **Dossier source** (et **Dimensions**) : en gris, non modifiables. |
:::
:::::
::::::

En-tête de la colonne : le nom du dataset et, dessous, « type · identifiant » (par exemple « 3D · 3d/Demo-Embryon »).

**Visibilité** — une pastille [Visible]{.ui} (« Visible dans l'explorer public. ») ou [Masqué]{.ui} (« Absent de l'explorer public. »). Un dataset masqué reste sur le serveur et reste atteignable par son adresse exacte, mais n'apparaît plus dans les listes. Utile pendant une vérification, ou pour un article pas encore publié.

**Identification**

- **Nom d'affichage** — remplace le nom technique du dossier. Si vous le **videz**, l'ancien nom est conservé.
- **Stade** et **Embryon** (le libellé reprend le mot de votre Terminologie) — pré-remplis depuis le nom du dossier ; corrigez si la détection s'est trompée. Le stade numérique est recalculé à l'enregistrement.
- **Description** — ce qui aide un collègue : marquages, conditions, particularités.
- **Dossier source** et **Dimensions** — lus dans les fichiers. Pour un volume : « X × Y × Z px · n canal(ux) » ; pour une photographie : « X × Y px · 0,xxx µm/px » ou « non calibré ».

::: tech
[Sauvegarder]{.ui} **fusionne** le formulaire dans `metadata.json` (écriture atomique, sous verrou). Le **type** et l'**identifiant** d'un dataset ne sont jamais modifiés depuis le panneau. Résultat : toast « Dataset sauvegardé ✓ » ou « Erreur lors de la sauvegarde. ».

Deux refus protègent vos données :

- vous venez de cliquer un autre dataset et il n'est pas encore chargé : « Le dataset est encore en cours de chargement, réessayez dans un instant. » ;
- le dataset a été supprimé entre-temps (depuis un autre onglet, par exemple) : « Ce jeu de données n'existe plus. La liste a été actualisée. ». Son dossier n'est **pas** recréé.
:::

Un dataset mal formé est **refusé** plutôt que monté de travers : toast « Dataset malformé, montage refusé (raison) », avec une raison parmi : réponse vide, identifiant manquant, type invalide, dimensions manquantes ou invalides, canaux manquants, bloc image manquant ou invalide.

## 3.5. La galerie d'images

Une galerie permet d'attacher à un dataset des **captures annotées, schémas, figures**. Elles apparaissent dans le visualiseur, en bas à droite, sous forme de vignettes qui s'agrandissent au clic.

:::::: cols-wide-right
::::: col
![La section « Galerie d'images » avec trois images de démonstration.](img/datasets-gallery.png){.shot width=55%}
:::::
::::: col
::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | La **zone de dépôt** : glissez des images, ou cliquez pour parcourir. |
| 2 | La **légende** (optionnelle, 400 caractères). |
| 3 | ↑ ↓ : **déplacer** l'image dans l'ordre d'affichage. |
| 4 | 🗑 : **supprimer** l'image (confirmation, puis « Image supprimée ✓ »). |
| 5 | Formats : PNG, JPEG, WebP, GIF — 8 Mo max. |
:::
:::::
::::::

- **40 images au maximum** par dataset (« Maximum 40 images par dataset. »).
- Les **octets sont envoyés tout de suite** à l'ajout. L'**ordre** et les **légendes** sont enregistrés par [Sauvegarder]{.ui}.
- Pendant l'envoi de plusieurs images, **ouvrir un autre dataset arrête les envois restants** : « Un autre dataset a été ouvert : {count} image(s) non envoyée(s). ». Revenez au dataset et ajoutez-les de nouveau.
- Le format est reconnu d'après le **contenu réel** du fichier, jamais d'après son nom. Le plafond de 8 Mo suit la limite du serveur si elle est plus basse.
- Les miniatures (320 px) sont fabriquées par le serveur pour que la liste reste légère.
- Un dataset **réimporté en remplacement garde sa galerie** (chapitre 4).
- Sur un import non publié, la zone est désactivée : « Publiez l'import pour pouvoir lui attacher des images. ».

Erreurs possibles : « « X » : format non supporté (PNG, JPEG, WebP, GIF). », « « X » dépasse 8 MB. », « Envoi de « X » impossible : … », « Suppression impossible. ».

## 3.6. Calibration physique, affichage et plage temporelle visible

:::::: cols-wide-right
::::: col
![Le milieu de la colonne : calibration, exposition, début de l'orientation.](img/datasets-config-bottom.png){.shot width=100%}
:::::
::::: col
::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | **Voxel X / Y / Z** : la taille réelle d'un voxel, en µm. |
| 2 | **Visibilité (Exposure)** : la luminosité à l'ouverture. |
| 3 | **Sens de l'échantillon** (§3.8). |
| 4 | [🧭 Définir l'orientation]{.ui} (§3.8). |
:::
:::::
::::::

**Calibration physique — le champ le plus important.** Les trois valeurs `Voxel X / Y / Z` (pas de 0,001) donnent la taille réelle d'un point de l'image, en micromètres. **Toutes les mesures des visiteurs en dépendent** : outil de distance, barre d'échelle, dimensions affichées.

::: warning
Ces valeurs sont lues dans le fichier du microscope et sont normalement justes. **Ne les modifiez que si vous avez une raison précise de les croire fausses** : une valeur erronée fausse toutes les mesures publiées, sans aucun avertissement. Un champ **vide** garde l'ancienne valeur. Une valeur nulle, négative ou qui n'est pas un nombre est **refusée** : rien n'est enregistré et un message dit « La taille du voxel doit être un nombre positif. ».
:::

`Voxel Z` est souvent bien plus grand que X et Y (par exemple `0,52 / 0,52 / 3,40`) : c'est normal, l'écart entre deux coupes dépasse la résolution dans le plan.

**Paramètres d'affichage** — le curseur **Visibilité (Exposure)** (de 0,20× à 5,00×) règle la luminosité à l'ouverture ; il suit celui de l'aperçu. Si un dataset paraît trop sombre, montez-le : les visiteurs pourront toujours l'ajuster.

Ces deux sections sont **masquées pour une photographie 2D** (§3.9).

### Plage temporelle visible (séries Live)

Sur un dataset **Live** (une série temporelle), une section [Plage temporelle visible]{.ui} apparaît entre [Paramètres d’affichage]{.ui} et [Orientation 3D]{.ui}. Elle choisit **le premier et le dernier point de temps qu'un visiteur peut atteindre** : la timeline du visualiseur ne court plus qu'entre les deux. Utile pour cacher le début d'une acquisition encore floue, ou une fin sans intérêt.

![La section « Plage temporelle visible » d'une série Live, avec une plage réduite aux images 1 → 2.](img/datasets-time-range.png){.shot width=60%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | La **piste** : toute l'acquisition ; la bande éclairée est la plage visible. |
| 2 | La **poignée de début** de la plage (la poignée de fin est à sa droite). |
| 3 | Le champ [Première image visible]{.ui} ; à côté, [Dernière image visible]{.ui}. |
| 4 | La **ligne de résumé** , par exemple « Images 1 → 2 · 2 sur 4 points de temps visibles ». |
| 5 | [Afficher toute la série]{.ui} : efface la plage (visible seulement quand une plage est réglée). |
| 6 | L'**aperçu**, qui montre l'image de la poignée déplacée. |
:::

::: steps
1. Ouvrez la série Live dans la liste.
2. Faites glisser une poignée. Ou cliquez sur la piste nue : la poignée la plus proche saute à cet endroit. Au clavier, sur une poignée : flèches ±1 image, <kbd>Pg. préc.</kbd> / <kbd>Pg. suiv.</kbd> ±10, <kbd>Début</kbd> = première image, <kbd>Fin</kbd> = dernière. Vous pouvez aussi taper les numéros dans les deux champs.
3. Regardez l'aperçu : il **saute à l'image** de la poignée que vous déplacez.
4. Cliquez [Sauvegarder]{.ui}.
:::

- Les poignées ne se croisent pas : une plage d'**une seule image** est permise, une plage à l'envers ne l'est pas.
- Une plage qui couvre toute la série n'est pas enregistrée : la ligne de résumé dit alors, par exemple, « Toute la série est visible (4 points de temps) ».

::: warning
**Les numéros d'image commencent à 0** : une série de 4 images va de 0 à 3. Ce sont les numéros qu'affiche le compteur du visualiseur.
:::

**Ce que la plage change, et ce qu'elle ne change jamais.**

- Elle change **seulement la timeline du visualiseur** : le visiteur ne peut ni lire, ni faire défiler, ni ouvrir par un lien une image hors de la plage (un lien partagé tombe sur l'image visible la plus proche).
- Elle ne coupe **rien** : les briques, les téléchargements (`.ims`, archive `_web.zip`) et les exports gardent toute la série.
- L'aperçu du panneau, lui, montre toujours toute la série.

- La plage **survit au retraitement** par le pipeline et à un **nouvel import** du même dataset : elle fait partie des champs que vous avez renseignés.
- Le fichier TIFF et les images MIP du dossier de téléchargement d'une série montrent la **première image visible** (l'image 0 sans plage). Un TIFF déjà construit sur une image désormais cachée est refait la prochaine fois que les fichiers de téléchargement sont construits (chapitre 15).

## 3.7. Configurer les canaux

Un volume contient plusieurs **canaux**, un par marquage fluorescent. C'est ici que vous décidez à quoi ils ressemblent **par défaut**. Les réglages se font dans la **barre latérale de l'aperçu** et sont enregistrés par [Sauvegarder]{.ui}.

![Les réglages de canaux dans la barre latérale de l'aperçu.](img/datasets-channels.png){.shot width=70%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | La **case à cocher** : canal affiché ou masqué à l'ouverture. |
| 2 | Le **nom** du canal : cliquez et tapez pour le renommer. |
| 3 | La **couleur** d'affichage. |
| 4 | Le **résumé** des réglages (min–max, gamma, opacité). |
| 5 | Le **panneau détaillé** : histogramme et curseurs, via le chevron. |
:::

- **Le nom.** Les canaux arrivent nommés « Canal 1 », « Canal 2 »… Remplacez-les par le marquage réel : `DAPI`, `GFP`, `Pecam1`.
- **La couleur.** Certaines sont attribuées d'après le nom : `DAPI` devient bleu, `GFP` vert, `Pecam1` magenta. Sinon, couleurs de repli : vert, magenta, bleu, rouge.
- **Affiché ou masqué.** Décochez un canal peu informatif (vide, autofluorescence) : il reste disponible, mais le visiteur ne le voit pas d'abord.
- **Min / max / gamma.** L'histogramme montre la répartition des intensités ; les poignées règlent seuil bas, seuil haut et gamma. [Auto]{.ui}, [Doux]{.ui}, [Contraste]{.ui} proposent des réglages tout faits, [Réinit.]{.ui} revient au départ.
- **Isoler le canal** est un interrupteur : un second appui rétablit l'affichage d'avant.

::: warning
**Ces réglages sont cosmétiques, pas destructifs.** Ils changent l'*affichage*, jamais les données. N'oubliez pas [Sauvegarder]{.ui} : sans lui, les réglages de canaux sont perdus en changeant de dataset.
:::

## 3.8. L'orientation du spécimen

La section **Orientation 3D** a quatre réglages, de haut en bas : le **sens de l'échantillon**, le **repère de référence**, les **axes affichés** et la **vue par défaut**.

![La section Orientation 3D avec le gizmo d'axes dans l'aperçu.](img/datasets-orientation.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | **Sens de l'échantillon** : deux boutons radio. |
| 2 | [🧭 Définir l'orientation]{.ui} : place le gizmo d'axes dans l'aperçu. |
| 3 | **Axes affichés** : cocher, masquer, renommer. |
| 4 | **Vue par défaut** : la pose d'ouverture du dataset. |
| 5 | [📌 Utiliser la vue actuelle]{.ui} : capture la pose de l'aperçu. |
:::

### Sens de l'échantillon

Deux choix : « À l'endroit — le fichier montre l'échantillon vu de dessus » (par défaut) ou « À l'envers — le fichier le montre vu de dessous (retourné à l'affichage) ».

::: tip
Un stack confocal exporté d'Imaris est **en général à l'envers**. Choisissez le sens qui ressemble à l'échantillon **vu du dessus du microscope**.
:::

Dès que vous cochez un choix, l'aperçu **se couche à plat** (animation d'environ une seconde), la face choisie comme *dessus* tournée vers vous : c'est ce que montrera le Z-stack browser.

![L'aperçu après avoir choisi « À l'envers ».](img/datasets-sample-side.png){.shot width=88%}

Le sens est pris en compte par la vue initiale, le bouton de réinitialisation de la vue, la vue « 3d » et le Z-stack browser. Il **ne modifie ni le repère ni la vue par défaut**.

### Repère de référence et axes

Le bouton [🧭 Définir l'orientation]{.ui} (qui devient [❌ Annuler l'orientation]{.ui}) sert à indiquer où se trouvent l'avant, le haut et la droite du spécimen. Il repart de l'alignement déjà enregistré. Trois axes colorés apparaissent sur le volume, dans l'aperçu (voir la figure ci-dessus).

| Axe | Couleur | Affiché |
|---|---|---|
| **Rouge 1 / Rouge 2** | rouge | R1 / R2 |
| **Vert 1 / Vert 2** | vert | G1 / G2 |
| **Bleu 1 / Bleu 2** | bleu | B1 / B2 |

Les axes **n'imposent aucune nomenclature** : dans la liste **Axes affichés**, décochez un axe pour le masquer, ou renommez-le (12 caractères, par exemple « antérieur », « dorsal »). Les changements se voient en direct dans l'aperçu.

**Comment faire :**

::: steps
1. Cliquez [🧭 Définir l'orientation]{.ui} (statut : « Ajustez le spécimen sur les axes (Puis Sauvegardez)… »).
2. Faites tourner le volume jusqu'à ce que le spécimen soit aligné sur les axes.
3. Cliquez [💾 Sauvegarder]{.ui}. Le statut devient « Orientation définie ✓ ».
:::

[❌ Annuler l'orientation]{.ui} sort sans rien changer. Sans orientation : « (Aucune orientation définie) ».

::: note
À l'étape 3, le panneau demande d'abord l'orientation à l'aperçu. Si l'aperçu ne répond pas à temps (volume pas encore affiché), **rien n'est enregistré**, les axes restent en place et un message dit « L'aperçu n'a pas renvoyé l'orientation. Attendez que le volume soit affiché, puis enregistrez à nouveau. ».
:::

### Vue par défaut

La liste **Vue par défaut** choisit comment le dataset **s'ouvre** : « Aucune — orientation brute du volume », ou l'un des six préréglages « face à la caméra, haut en haut » qui reprennent **vos noms d'axes** (par exemple « Rouge 1 face à la caméra, Vert 1 en haut »), ou « Personnalisée (vue capturée) ».

Le bouton [📌 Utiliser la vue actuelle]{.ui} capture la pose faite dans l'aperçu (toast « Vue par défaut définie — sauvegardez pour l'appliquer. »). Avec une vue par défaut, le dataset s'ouvre **directement dans cette pose, sans afficher les axes**.

Choisir une vue par défaut **pendant** que vous définissez l'orientation est refusé : « Terminez d’abord la définition de l’orientation (Sauvegarder), puis choisissez la vue par défaut. ». Une fois l'orientation enregistrée, l'aperçu en tient compte tout de suite : la vue capturée ensuite repose sur le nouveau repère.

::: note
Les réglages d'orientation dépendent du plugin **Orientation Axes** (chapitre 12) : s'il manque, le panneau l'indique (« Le plugin « Orientation Axes » ne répond pas — installez-le pour définir la vue par défaut. »). La vue est enregistrée comme une pose *anatomique* : affiner le repère plus tard ne la périme pas.
:::

::: warning
Un dataset dont le sens a été basculé sous la version 1.55.7 de la plateforme a un repère faussé : **définissez de nouveau son orientation**.
:::

## 3.9. Les photographies 2D

Un dataset de type **2D** est **une photographie calibrée** de stéréomicroscope. L'aperçu ouvre la page 2D ; la colonne de droite s'adapte.

![Une photographie 2D ouverte : pas de calibration voxel, dimensions en px et µm/px.](img/datasets-2d.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | L'**aperçu 2D** : photographie, barre d'échelle, panneau « Spécimen ». |
| 2 | **Dimensions** : « X × Y px · 0,xxx µm/px » (ou « non calibré »). |
:::

- **Calibration physique** et **Paramètres d'affichage** sont **absents**.
- La section s'appelle **Orientation** : rotation et miroir (plugin Orientation 2D), pas d'axes ni de vue par défaut.
- Pas de canaux : aucun n'est fabriqué à l'enregistrement.

## 3.10. Les datasets en cours d'import

Un dataset en cours d'envoi apparaît **dans cette liste** (filtre [Import]{.ui}), avec une pastille d'état à la place de l'œil. L'ouvrir affiche un **bandeau d'état** en haut de la colonne de droite.

:::::: cols-wide-right
::::: col
![Un dataset « Envoi — éditable ».](img/datasets-staging-banner.png){.shot width=100%}
:::::
::::: col
::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Le **bandeau d'état** (icône, état, phrase d'aide). |
| 2 | **Visibilité** : grisée, un import n'est pas encore public. |
| 3 | Les champs d'identification : **modifiables** dès que l'état est « éditable ». |
| 4 | [Sauvegarder]{.ui}. |
:::
:::::
::::::

| État | Ce que vous pouvez faire dans l'onglet Datasets |
|---|---|
| **Envoi — non éditable** | Rien : formulaire verrouillé, aperçu remplacé par un message. |
| **Envoi — éditable** | Tout éditer **sauf** Visibilité et Galerie. |
| **Envoyé — à publier** | Idem. Publier se fait dans l'onglet Import. |
| **Interrompu** | Rien : formulaire verrouillé. |

Le bandeau et le formulaire se **mettent à jour tout seuls** quand l'état change. Le bouton [Éditer]{.ui} de l'onglet Import ouvre directement le bon dataset, ici.

Tant qu'un import n'est pas **éditable**, son **aperçu reste vide** : la colonne centrale affiche le message d'accueil de l'onglet. L'aperçu s'ouvre tout seul dès que le dataset devient éditable.

Si vous **publiez** l'import ouvert ici (depuis l'onglet Import ou le dock), l'éditeur le rouvre aussitôt comme dataset publié. Si vous le **supprimez**, l'éditeur se ferme. Dans les deux cas, des modifications non sauvegardées ne suivent pas : le dock demande d'abord « Modifications non sauvegardées. Continuer sans sauvegarder ? ». Enregistrez avant de publier.

## 3.11. Quand aucun jeu de données n'est sélectionné

![Datasets, rien de sélectionné.](img/tab-datasets-empty.png){.shot width=80%}

C'est l'écran d'accueil de l'onglet : « Aucun dataset sélectionné — Cliquez sur un dataset dans la liste pour le prévisualiser ici. ». Il n'existe **pas** de bouton de « régénération du catalogue » : la liste est recalculée à chaque affichage. Pour supprimer un dataset, voir le § 3.12.

## 3.12. Supprimer un jeu de données

Supprimer un dataset publié **ne l'efface pas tout de suite**. L'icône de corbeille de sa ligne, libellée « Supprimer (corbeille, 60 jours) », déplace son dossier dans la **corbeille**. Le dataset quitte alors les listes. Le bouton [Corbeille]{.ui} de l'onglet, avec le compteur d'entrées, ouvre la corbeille.

::: note
**La corbeille conserve chaque suppression pendant 60 jours**, puis l'efface définitivement. Chaque entrée affiche sa date de suppression et les jours restants. Pour chaque entrée, vous pouvez :

- [Restaurer]{.ui} : la remet en place. Si un dataset portant le même nom existe, le panneau demande un autre nom.
- [Supprimer définitivement]{.ui} : l'efface immédiatement, après confirmation (« Cette action est irréversible. »).
- [Vider la corbeille]{.ui} : efface toutes les entrées, après confirmation.
:::

Si une restauration échoue, le dataset reste dans la corbeille et un message en donne la raison :

| Message | Que faire |
|---|---|
| « Restauration impossible : espace disque insuffisant » | Libérez de la place sur le serveur, puis recommencez. |
| « Restauration impossible : le dossier est utilisé par un autre processus (conversion en cours ?) » | Attendez la fin de la conversion (chapitre 5), puis recommencez. |
| « Restauration impossible : cette entrée de la corbeille est endommagée » | L'entrée ne peut pas être remise en place : voyez avec l'hébergeur. |

::: tech
Quand la corbeille et les données sont sur **deux disques différents**, une suppression ou une restauration **copie** d'abord le dossier dans un dossier caché, puis le met en place d'un coup quand la copie est complète. À aucun moment les deux copies ne sont incomplètes en même temps. Une copie interrompue n'est nettoyée qu'après 24 heures sans écriture.
:::

::: tip
Un dataset **encore en cours d'import** n'a pas d'icône de corbeille : abandonnez-le depuis l'onglet [Import]{.ui} (chapitre 4).
:::

# 4. Import — envoyer des données depuis le navigateur

::: chapter-intro
- Vous **glissez le dossier** produit par le pipeline : plus besoin de FTP.
- Le transfert est **repris** là où il s'est arrêté, et **vérifié** octet par octet.
- Rien n'est public avant votre clic sur [Publier]{.ui} (puis sur l'œil, dans Datasets).
:::

::: analogy
**Un colis suivi, livré dans une consigne.** Vos fichiers voyagent dans une zone privée du serveur, inaccessible par URL. À l'arrivée, le serveur **pèse et contrôle** le colis. Vous seul décidez ensuite de le **mettre en rayon** (Publier), puis de l'**ouvrir au public** (l'œil).
:::

## 4.1. L'onglet vide

![L'onglet Import, avant tout dépôt.](img/import-empty.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | [Actualiser]{.ui} : relit les imports en attente côté serveur. |
| 2 | La **zone de dépôt** : glissez-y un dossier (ou cliquez n'importe où dedans). |
| 3 | [Choisir un dossier]{.ui} : le sélecteur de dossier du navigateur. |
| 4 | Le **bandeau de sécurité** : zone privée, validation avant publication, fichiers attendus seulement. |
:::

Vous pouvez déposer **le `DATA_WEB` entier**, un dossier `3d` / `2d` / `live`, ou **un seul dataset** : le type est lu dans le `metadata.json` de chaque dataset, à n'importe quelle profondeur. Il faut déposer **le dossier du dataset, pas son contenu** : le nom du dossier devient l'identifiant.

::: tip
Un dossier lâché **à côté** de la zone est ignoré : le navigateur ne quitte pas la page et le transfert en cours n'est pas perdu.
:::

## 4.2. Un transfert en cours

![Deux états d'un même transfert : progression globale et carte du dataset.](img/import-running.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | La **progression globale** : [Progression]{.ui}, [Transféré]{.ui}, [Vitesse]{.ui}, [Temps restant]{.ui}, et la barre. |
| 2 | [Pause]{.ui} (devient [Reprendre]{.ui}) ; à côté, [Arrêter]{.ui}. |
| 3 | La **carte d'un dataset** : nom, type, octets, nombre de fichiers. |
| 4 | La **pastille d'état** (voir §4.3). |
| 5 | [Éditer]{.ui} : ouvre le dataset dans l'onglet Datasets, avant la fin du transfert. |
| 6 | Le menu **« n fichier(s) ignoré(s) »** : ce qui a été refusé dans ce dataset. |
:::

- [Arrêter]{.ui} demande confirmation : « Les fichiers déjà envoyés sont conservés et le transfert reprendra si vous reglissez le dossier. ».
- [Arrêter]{.ui} marche aussi pendant que le panneau **lit et prépare** le dossier : le transfert ne démarre pas ensuite. Une [Pause]{.ui} demandée à ce moment est gardée, et [Reprendre]{.ui} est proposé.
- [Réessayer]{.ui} apparaît s'il reste des fichiers en échec. Il ne renvoie pas un dataset que vous avez supprimé entre-temps.
- Si le réseau tombe : « Connexion perdue : le transfert reprendra tout seul dès que le réseau revient. ».
- Un fichier que vous avez **modifié** (même devenu plus petit) puis reglissé est envoyé de nouveau et se termine normalement. Un fichier refusé pour son contenu repart de zéro : corrigez-le, reglissez le dossier, il sera renvoyé.
- La mention « déjà publié » apparaît si un dataset publié porte le même nom.

## 4.3. Les cinq états d'un import

| État | Ce que ça veut dire | Que faire |
|---|---|---|
| **Envoi — non éditable** | Les fichiers indispensables à l'ouverture ne sont pas tous arrivés (métadonnées, manifeste, vignette, niveau le plus grossier). | Attendre. |
| **Envoi — éditable** | « Ouvrable en basse résolution : vous pouvez déjà le renommer, régler les canaux et définir la preview pendant que le reste arrive. » | [Éditer]{.ui}, [Sauvegarder]{.ui}. |
| **Envoyé — à publier** | « Transfert complet et intégrité vérifiée. Publiez-le pour le déplacer vers les datasets publiés. » | [Éditer]{.ui}, [Vérifier]{.ui}, [Publier]{.ui}, [Supprimer]{.ui}. |
| **Interrompu** | « Reglissez le même dossier pour reprendre là où le transfert s'est arrêté. » | Reglisser le **même dossier**. |
| **Publié** | Déplacé vers les datasets publiés, **masqué** du public jusqu'à ce que vous l'activiez. | Aller dans Datasets. |

::: warning
Un import **interrompu** n'est pas gardé indéfiniment : la carte affiche « purge dans {d} », et au bout de **7 jours** sans reprise le serveur libère la place. Un import « Envoyé — à publier » n'est, lui, **jamais** purgé automatiquement.
:::

::: why
**Pourquoi « éditable » si tôt ?** Les fichiers partent par **paliers** : d'abord `metadata.json`, le manifeste et la vignette, puis le niveau le plus grossier de chaque canal, les niveaux intermédiaires, le natif, enfin `planes/`, `mips/` et `download/`. Après les deux premiers paliers, un dataset est ouvrable et éditable, **des minutes** après le début d'un transfert qui peut durer des heures. Le `metadata.json` que vous éditez est alors **verrouillé** : la suite du transfert ne l'écrase pas. Une vignette que vous avez capturée ([📸 Redéfinir la preview]{.ui}) est verrouillée de la même façon : reglisser le dossier ne la remplace pas par celle du pipeline.
:::

## 4.4. Quand le transfert est terminé

![Un dataset « Envoyé — à publier ».](img/import-staged.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | La carte du dataset : 100 %, tous les fichiers. |
| 2 | L'état **Envoyé — à publier**. |
| 3 | [Éditer]{.ui} : renommer, régler canaux et orientation. |
| 4 | [Vérifier]{.ui} : lance la validation d'intégrité. |
| 5 | [Publier]{.ui} : déplace le dataset vers les datasets publiés. |
| 6 | [Supprimer]{.ui} : efface les fichiers déjà envoyés. |
:::

**[Vérifier]{.ui}** relit tout ce qui est arrivé et contrôle que chaque index de briques pointe vers des paquets bien présents. Toast « Dataset valide ✓ », ou « Validation échouée : » suivi de codes (par exemple `missing_pack:…` : un paquet manque ; `truncated_pack:…` : un paquet est tronqué ; `incomplete_files` ; `stray_files` ; `index_hash_mismatch`).

**[Publier]{.ui}** : toast « Dataset publié ✓ (masqué de l'explorer — activez-le dans l'onglet Datasets) ».

Un **second** clic sur [Publier]{.ui} (double-clic, ou deux onglets du panneau) est refusé par le serveur : le dataset fraîchement publié n'est jamais remplacé par un dossier à moitié vide. Un refus s'affiche « Publication refusée : » suivi d'un code donné par le serveur. Si la raison est qu'un dataset publié porte déjà ce nom, le panneau pose la question du remplacement ci-dessous. Depuis le dock, le même cas affiche « Un dataset publié porte déjà ce nom. Utilisez « Remplacer » depuis l’onglet Import. » : passez par l'onglet Import pour remplacer.

::: warning
**Publier ne rend pas le dataset public.** Il arrive **masqué**. Allez dans Datasets, ouvrez-le, activez [Visibilité]{.ui}.
:::

**Remplacer un dataset déjà publié** : si le nom existe déjà, le panneau demande « Un dataset publié porte déjà ce nom. Le remplacer ? Sa galerie d'images et les champs que vous avez renseignés (nom, orientation, légendes…) sont conservés quand le nouvel import ne les fournit pas. ». Après remplacement, un toast liste ce qui a été conservé (la galerie, etc.). Attention : un `metadata.json` produit par le pipeline contient toujours un nom ; c'est alors **ce nouveau nom** qui s'affiche.

- L'orientation, la galerie et la plage temporelle visible (§3.6) sont reprises de l'ancienne version.
- Une modification enregistrée dans Datasets pendant le remplacement n'est pas perdue.

**[Supprimer]{.ui}** : « Supprimer définitivement les fichiers déjà envoyés pour ce dataset ? », puis « Import supprimé. ». Disponible dans tous les états sauf **Publié**.

## 4.5. Les fichiers ignorés

![Les fichiers refusés, avec la raison.](img/import-rejected.png){.shot width=88%}

Seuls les fichiers que produit le pipeline sont acceptés. **Tout le reste est refusé avant le moindre octet écrit** : les `.php` et `.js`, les fichiers cachés, les chemins remontants (`../`), les fichiers hors d'un dossier de dataset.

| Raison affichée | Ce que ça veut dire |
|---|---|
| type de fichier non attendu par la plateforme | Le pipeline n'écrit pas ce genre de fichier. |
| hors d'un dossier de dataset (pas de metadata.json) | Le fichier n'est pas dans un dataset. |
| chemin refusé, taille invalide | Nom ou taille inacceptable. |
| élément(s) illisible(s) lors de la lecture du dossier | Permissions locales à vérifier. |

Ce sont des **avertissements**, pas des blocages : le reste de l'import continue.

Les éléments **illisibles** (permissions locales) sont nommés dans la **console du navigateur** (touche <kbd>F12</kbd>, onglet Console) : `[import] unreadable file:` pour un fichier, `[import] unreadable folder:` pour un dossier, suivi du chemin.

## 4.6. Le dock flottant

Dès qu'un import est à signaler, un petit **dock** s'ancre en bas à droite, **dans tous les onglets** : vous pouvez travailler ailleurs pendant que ça envoie. Il a trois tailles, mémorisées dans le navigateur.

:::: cols
::: col
![La bulle.](img/import-dock-bubble.png){.shot width=70%}

| n | ce que c'est |
|-|----------------------|
| 1 | Anneau de progression et pourcentage. Un clic l'agrandit. |
:::
::: col
![La barre (taille par défaut).](img/import-dock-bar.png){.shot width=88%}

| n | ce que c'est |
|-|----------------------|
| 1 | Chevron : réduire en bulle. |
| 2–4 | Titre d'état, barre, vitesse et temps restant. |
| 5 | [Détails]{.ui} : ouvre le panneau. |
:::
::::

![Le panneau : une ligne par dataset, avec ses boutons.](img/import-dock-panel.png){.shot width=70%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Titre « Import de datasets ». |
| 2 | La progression globale. |
| 3 | Une **ligne par dataset** : nom, état, barre, octets, fichiers. |
| 4 | [Éditer]{.ui}, [Publier]{.ui}, [Supprimer]{.ui}. |
| 5 | Ouvrir l'onglet Import, réduire. |
:::

Titres d'état du dock : « Transfert en cours », « Transfert en pause », « Transfert terminé », « Terminé avec {n} fichier(s) en échec », « Connexion perdue, reprise automatique », « Imports en attente »…

## 4.7. Quitter pendant un transfert

![Le message affiché quand vous essayez de quitter.](img/import-exit-guard.png){.shot width=70%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | [Rester sur la page]{.ui} : le transfert continue. |
| 2 | [Mettre en pause et quitter]{.ui} : le transfert est mis en pause, les fichiers envoyés sont gardés. |
:::

Ce message apparaît quand vous cliquez la **déconnexion** ou un lien qui quitte le panneau. Fermer ou recharger l'onglet déclenche la boîte de dialogue habituelle du navigateur ; le transfert est mis en pause avant. Pour reprendre : **reglissez le même dossier**.

## 4.8. Sous le capot

::: tech
- Le transfert tourne dans un **Web Worker** : l'interface reste fluide. Blocs bruts de **8 Mio**, **4 blocs en parallèle**.
- Si le serveur refuse un bloc trop gros (hôte PHP aux limites strictes, ou serveur « proxy » placé devant, comme nginx et sa limite de 1 Mio par défaut), la taille de bloc est réduite pour **cet onglet du navigateur**, même après un rechargement de la page, sans descendre sous **256 Kio** : « Taille de bloc réduite à {n} — relancez le dossier pour reprendre. ». Les octets déjà stockés sont gardés ; [Réessayer]{.ui} reprend.
- Chaque bloc porte une **empreinte SHA-256** vérifiée **avant** écriture. Un **journal serveur** retient les blocs reçus : reglisser le même dossier reprend **au bloc près** ; un fichier déjà complet n'est pas renvoyé.
- Le journal est le même sous les deux serveurs (Python ou PHP) : un import commencé sous l'un peut reprendre sous l'autre.
- Formats acceptés : les **formats 2 à 6** (`planes/`, `mips/`, briques v3 et `index.bin`, matrice du format 5 avec ses index par compression et ses copies de coupe `xy/`, `xz/`, `yz/`, `cuts/`, envoyées en dernier). Le **format 6** (`iribhm-bricks-v6`) ne garde que les colonnes `ll` (sans perte) et `q30` (WebP qualité 30) : une colonne d'une autre compression est **refusée à la validation**, avant toute publication.
:::

## 4.9. Si quelque chose se passe mal

| Message | Que faire |
|---|---|
| Aucun fichier détecté dans ce dépôt. | Le dossier est vide ou illisible : refaites le dépôt. |
| Aucun dataset trouvé : le dossier doit contenir un metadata.json. | Déposez le dossier produit par le pipeline. |
| Déposez le DOSSIER du dataset, pas son contenu… | Reglissez le dossier parent. |
| Type de dataset introuvable… | `metadata.json` doit déclarer `"type"` : `3d`, `2d` ou `live`. |
| Les imports exigent une connexion sécurisée (HTTPS, ou localhost)… | Ouvrez le panneau en `https://` : les empreintes SHA-256 l'exigent. |
| Espace disque insuffisant sur le serveur (… requis, … libres) | Libérez de la place. Le contrôle est fait **avant** d'envoyer. |
| « X » dépasse la taille qu'accepte le serveur pour un fichier. | Limite du serveur, à voir avec l'hébergeur. |
| Session expirée — reconnectez-vous puis reglissez le dossier. | Votre session a pris fin (8 heures, ou mot de passe changé) : reconnectez-vous, puis reglissez le dossier. |
| Publication refusée : <raison> | Le serveur a refusé la publication (par exemple un second clic sur [Publier]{.ui}). Actualisez la liste ; voyez §4.4. |
| Échec sur {chemin} / {n} fichier(s) n'ont pas pu être envoyés. | [Réessayer]{.ui}, ou reglissez le dossier. |
| Le serveur ne répond pas… / Le moteur de transfert n'a pas pu démarrer. | Vérifiez la connexion, rechargez la page, reglissez. Pendant un import, le panneau essaie d'abord de renouveler la session pendant environ 30 secondes (5 essais) : une coupure brève n'arrête pas le transfert. |
| Tout est déjà envoyé — rien à transférer. | Information : le dataset est déjà complet. |
| Validation échouée : `foreign_column:…` | Le dossier contient un fichier d'une colonne qui n'appartient pas à son format (par exemple une compression du format 5 dans un arbre de format 6). Le message reste en anglais dans cette version. Retraitez le dataset au bon format, puis reglissez-le. |

# 5. Mises à jour des données — le format des jeux de données

::: chapter-intro
- Un jeu de données publié a un **format** (1 à 6). Le format courant est le **6**.
- Cet onglet les met à niveau **sur place**, comme une mise à jour de logiciel.
- Vous choisissez **qui travaille** : ce navigateur ou le serveur. Rien n'est obligatoire.
- Un dataset peut aussi être converti **en arrière-plan**, page fermée (§5.11).
:::

::: analogy
**Le déménagement d'une bibliothèque vers de nouveaux rayonnages.** Les livres (vos pixels) ne changent pas ; on ajoute des **index** et des **tablettes mieux rangées** pour qu'ils sortent plus vite. Si le déménagement s'interrompt, on reprend à la caisse où l'on s'était arrêté.
:::

## 5.1. Pourquoi et pour qui

Chaque dataset volumique (`3d`, `live`) porte un **format de données** (`formatVersion`, absent = format 1). Un dataset sorti du pipeline **0.23.0** ou plus récent arrive au **format 6**, qui est le format par défaut de ce pipeline. Un dataset plus ancien suit les étapes qui lui manquent : un dataset resté au format 4 doit passer par **4 → 5**, puis **5 → 6**. Les **photographies 2D** ne sont jamais concernées.

::: note
**Les mises à jour de données ne sont pas nécessaires pour que le site fonctionne.** Le visualiseur lit toujours les formats 1 à 6 ; le Studio retombe sur les briques si `planes/` manque. Elles **accélèrent** certaines opérations du Studio et **améliorent** la qualité d'affichage.
:::

## 5.2. Les cinq étapes

Elles s'enchaînent dans l'ordre : un dataset en format 1 reçoit les cinq.

| Étape | Titre à l'écran | Ce qu'elle crée | Ce que ça apporte |
|---|---|---|---|
| **1 → 2** | Copie par plans du niveau natif (coupes XY rapides dans le Studio) | `planes/` : un fichier par plan z, tuiles PNG 512² sans perte (≈ 1,3× le niveau natif en place disque). Les briques ne sont pas touchées. | Une coupe XY native lit **un plan** au lieu d'une couche de 64 plans : des dizaines de fois moins d'octets, résultat identique au pixel. |
| **2 → 3** | Projections maximales de chaque couche de briques (figures z-stack de toute la pile rapides) | `mips/` : une projection maximale par couche de 64 plans. | Une figure z-stack sur toute la pile lit ~3 paquets au lieu d'environ 150. |
| **3 → 4** | Pyramide de briques v3 : réduite aussi en Z, bordure d'un voxel, index binaire | **Reconstruit** `bricks/` : briques 66³ avec bordure, niveaux réduits aussi en Z, `index.bin`. | Filtrage sans couture, atlas plus légers pour 1 à 2 canaux. |
| **4 → 5** | Matrice résolution × compression : niveaux à 256·2ᵏ avec toutes les tranches, cinq compressions, coupes rapides | **Reconstruit** `bricks/` : niveaux de 4096, 2048… 256 voxels de côté qui gardent toutes les tranches ; chacun en cinq compressions (sans perte, ±2, ±4, légère, très légère) ; copies pour les coupes XY, XZ / YZ et obliques. | Le visiteur choisit sa case dans un **tableau de qualité** ; téléchargements plus légers ; coupes natives rapides dans toutes les directions ; mesures et exports toujours sans perte. |
| **5 → 6** | Une seule qualité d'affichage : WebP **Q30** à chaque niveau ; le sans-perte reste pour les exports | Ajoute la colonne `q30` et son index `q30.bin` ; une fois la nouvelle version validée, retire les colonnes `b2`, `b4`, `q80` et `q50`. Le niveau sans perte (`ll`) n'est pas touché. | Deux colonnes au lieu de cinq : le jeu de données est plus léger. Affichage rapide, exports toujours sans perte. |

::: warning
**Les étapes 3 → 4 et 4 → 5 reconstruisent l'arbre `bricks/`, et 5 → 6 en retire des colonnes.** Le **niveau natif est conservé voxel pour voxel** ; les niveaux plus grossiers sont recalculés. L'ancien arbre est supprimé **après** le changement de version, sauf si la case [Conserver la version précédente]{.ui} est cochée (il est alors gardé à côté, en `bricks.previous/`, pour comparer avec l'outil *Chunk debug* ; il prend une seconde fois la place des briques, supprimez-le une fois la comparaison faite). Pour des données précieuses, gardez une copie de sauvegarde, comme pour toute opération sur des fichiers.
:::

::: note
**Le format 5 prend beaucoup plus de place sur le disque** : il range le même volume plusieurs fois. Sur le jeu de démonstration, 9 Mo de briques deviennent environ 80 Mo. Le format 6, qui garde moins de colonnes, pèse moins que le 5. Le panneau refuse de démarrer si le résultat ne tient pas (§ 5.9).
:::

## 5.3. Vue d'ensemble de l'onglet

### L'analyse à l'ouverture

À l'ouverture de l'onglet, et à chaque clic sur [Actualiser]{.ui}, le panneau lit les jeux de données **un petit groupe après l'autre**, en montrant où il en est.

![L'analyse en cours : la barre avance, les listes se remplissent en dessous.](img/tab-dataupdates-scan.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | La carte **Analyse des jeux de données** et son compteur : lus / trouvés, pourcentage. |
| 2 | [Arrêter]{.ui} : termine l'analyse tout de suite. |
| 3 | La **barre de progression**. |
| 4 | « Lecture de … » : le jeu de données en cours de lecture (« + n autres » quand ils sont lus en groupe). |
| 5 | Le compte provisoire : « n à mettre à jour », « n à jour », « n à vérifier ». |
| 6 | La liste **Datasets à mettre à jour**, qui se remplit au fur et à mesure. |
:::

- Une ligne déjà lue est **utilisable tout de suite** : inutile d'attendre la fin pour cliquer [Mettre à jour]{.ui}.
- [Tout mettre à jour]{.ui}, [Actualiser]{.ui} et le **test de vitesse** attendent la fin de l'analyse (« Disponible une fois l'analyse terminée. »).
- À la fin, la carte se réduit à une ligne : « 34 jeux de données lus en 6 s », avec le compte final.
- Si vous revenez dans l'onglet pendant qu'une conversion tourne, l'analyse n'est pas relancée.

::: warning
**Une analyse arrêtée n'a pas tout lu.** Après [Arrêter]{.ui}, une session expirée ou un hébergeur qui ne répond plus, la carte dit « Analyse interrompue après 12 jeux de données sur 34. Actualisez pour lire le reste. ». [Tout mettre à jour]{.ui} reste alors grisé. Un jeu de données illisible est nommé : « Un jeu de données n'a pas pu être lu (…). Actualisez pour réessayer. ».
:::

### Les trois listes

| Liste | Ce qu'elle contient |
|---|---|
| **Datasets à mettre à jour** | Ceux qui ont au moins une étape à faire, ou une réparation. |
| **À vérifier (n)** | Ceux qui ont un **problème** et rien à convertir, avec la raison en clair. |
| **À jour (n)** | Ceux qui sont au dernier format (volet repliable, ouvert pendant l'analyse). |

Les raisons possibles dans **À vérifier** :

| Message | Que faire |
|---|---|
| le jeu de données n'a pas de manifeste de briques | Réimportez-le (chapitre 4). |
| le manifeste de briques du jeu de données n'est pas valide · les fichiers de briques du jeu de données sont incohérents | Lancez **Intégrité des données** (§7.3) pour le détail ; réimportez, ou restaurez une sauvegarde. |
| le dossier de ce jeu de données mène hors du dossier de données | Le dossier est un lien : placez le vrai dossier à sa place. |
| ce jeu de données n'a pas pu être lu | [Actualiser]{.ui} ; si cela persiste, voyez le journal du serveur. |

### Pendant une conversion

![L'onglet pendant une conversion : l'un des datasets sur ce navigateur, l'autre sur le serveur.](img/dupd-running.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | [Pause]{.ui} (ou [Reprendre]{.ui}) ; à côté [Actualiser]{.ui} et [Tout mettre à jour]{.ui}. |
| 2 | La **bande des deux files** : une pastille par exécutant, avec son état. |
| 3 | La **carte d'un dataset** : nom, type, « format 4 → 6 », unités et taille estimées, **étapes** numérotées. |
| 4 | Le **sélecteur d'exécutant** : [Ce navigateur]{.ui} ou [Le serveur]{.ui}. |
| 5 | La zone de **progression** : « étape i sur n », barre, pourcentage, unités faites, **temps restant**, unités par minute. La barre part de **0 %** et ne compte que les unités qui ont des données ; les autres sont indiquées à part : « N sans données, déjà terminées ». |
| 6 | La croix : **annuler** : « Abandonner la progression de cette mise à jour ? Le jeu de données reste tel quel. » |
:::

De haut en bas : l'en-tête et ses boutons, la ligne de l'analyse, la carte **Datasets à mettre à jour** (avec le cadre de l'arrière-plan, §5.11, et les listes), la carte **Test de vitesse**, puis deux volets : **Formats de données** et **Historique**.

[Tout mettre à jour]{.ui} traite tous les datasets prêts, un par exécutant à la fois. Il laisse de côté ceux qui sont **Dans un autre onglet** (§5.7) et ceux confiés à l'**arrière-plan** (§5.11).

::: note
La taille estimée d'un dataset reste affichée sur sa ligne pendant la conversion ; elle n'est recalculée qu'à la lecture suivante de l'état.
:::

Tout à jour : « Tous les datasets sont au dernier format. ». Aucun volume publié : « Aucun jeu de données volumique publié. ».

## 5.4. Ce navigateur ou le serveur ?

Deux « exécutants » peuvent faire le travail :

| Exécutant | Qui calcule | Ce qu'il faut |
|---|---|---|
| **Ce navigateur** | Votre navigateur télécharge les briques, les recompose (Web Workers) et renvoie le résultat **unité par unité**. | Un navigateur qui sait compresser, relire les PNG à l'identique et encoder du WebP sans perte. |
| **Le serveur** | Le serveur convertit lui-même, par petites requêtes bornées dans le temps. Adapté aux hébergements mutualisés. | Lire et écrire le WebP (GD de PHP, ou Pillow de Python) : sans perte dès l'étape 3 → 4, avec perte pour 4 → 5 et 5 → 6. Aussi zlib, NumPy côté Python, au moins 128 Mio par requête et 10 s d'exécution. |

- Le choix se fait **par dataset**, **avant** de démarrer ; il est **verrouillé pendant l'exécution**, modifiable entre deux exécutions.
- **Ce navigateur** lance jusqu'à **quatre** travailleurs, **deux** si la mémoire déclarée par le navigateur est inférieure à 8 Go, et jamais plus de la **moitié des cœurs** du processeur.
- Un exécutant incapable est **grisé**, avec une info-bulle qui dit pourquoi (par exemple « le serveur ne sait pas décoder les images WebP sans perte »).
- Chaque exécutant a **sa propre file** : un dataset sur le navigateur et un autre sur le serveur se convertissent **en même temps**.
- Une étape que l'exécutant choisi ne sait pas faire est confiée à l'autre. Si aucun ne peut : « aucun exécuteur » en rouge.
- La pastille **★** marque l'exécutant **le plus rapide au test de vitesse**.
- **Tout sur :** [Ce navigateur]{.ui} / [Le serveur]{.ui}, en tête de carte, règle tous les datasets d'un coup.
- Les deux écrivent dans **le même journal** côté serveur : on peut changer d'exécutant et reprendre.

::: tip
Sur un hébergement mutualisé où l'option [Le serveur]{.ui} est grisée, **[Ce navigateur]{.ui} fonctionne toujours** : c'est lui qui travaille, le serveur ne fait que stocker.
:::

::: note
**Étapes 4 → 5 et 5 → 6 sur un hébergement PHP.** Depuis la version **1.101.0**, un serveur PHP fait **toutes** les étapes lui-même. [Ce navigateur]{.ui} reste pourtant proposé d'office pour ces deux étapes, même si le test de vitesse donne le serveur gagnant : le test convertit un bloc simple et ne voit pas cet écart.
:::

| Sur PHP, étapes 4 → 5 et 5 → 6 | Ce navigateur | Le serveur |
|---|---|---|
| **Vitesse** | La plus rapide : plusieurs travailleurs à la fois | Une unité à la fois ; environ **3 à 4 fois plus lent** qu'un serveur Python |
| **Page fermée** | La conversion se met en pause | Elle peut continuer en **arrière-plan** (§5.11) |
| **Quand le choisir** | Vous êtes devant l'écran | Gros volume à convertir la nuit, ordinateur modeste |

::: tech
Une unité de l'étape 4 → 5 peut demander environ une minute de PHP, plus qu'un hébergement mutualisé n'en laisse à une requête. Le serveur la fait donc **par morceaux** enregistrés un par un : une requête coupée ne perd que le morceau en cours. Les deux exécutants peuvent se relayer sur le même dataset. Sur le jeu de démonstration E8 (un ancien format 1), l'étape 4 → 5 a pris **339 unités et 4 minutes** dans le navigateur.
:::

## 5.5. Le test de vitesse

Un seul bouton : [Lancer le test (5 s)]{.ui} (puis [Relancer]{.ui}). Pendant 5 secondes (deux barres en course, une par exécutant), le navigateur **et** le serveur convertissent **en même temps** le même bloc synthétique (une brique 64³ livrée avec la plateforme). **Aucun dataset n'est lu ni modifié.**

![Le résultat : le plus rapide devient le choix par défaut.](img/dupd-speedtest-result.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | [Relancer]{.ui} le test. |
| 2 | Le score de **Ce navigateur**. |
| 3 | Le badge **Le plus rapide**. |
| 4 | Le **verdict** : « Le serveur est 1,2× plus rapide : il est proposé par défaut pour chaque dataset. » |
:::

Si les deux sont aussi rapides : « Les deux exécuteurs sont aussi rapides : choisissez librement. ». Un côté inutilisable affiche **sa raison** au lieu d'un score. Le résultat est conservé dans ce navigateur (« Testé le … »). Le test est indisponible pendant une mise à jour et pendant l'analyse des jeux de données.

## 5.6. Lancer une mise à jour, pas à pas

::: steps
1. (Facultatif) Lancez le **test de vitesse**.
2. Pour chaque dataset, choisissez l'**exécutant** (la ★ est proposée d'office).
3. Cliquez [Mettre à jour]{.ui}, ou [Tout mettre à jour (n)]{.ui}.
4. **Gardez l'onglet ouvert** jusqu'à la fin : « le fermer ou le quitter met les mises à jour en pause ». Pour pouvoir le fermer, passez par l'arrière-plan (§5.11).
5. Un toast « {nom} mis à jour au format {v} » confirme chaque dataset terminé.
:::

Le bouton principal s'appelle [Réparer]{.ui} si le dataset se dit à jour mais que sa structure est manquante ou invalide (pastille « réparation »), [Reprendre]{.ui} si un travail est en pause, [Réessayer]{.ui} après un échec.

## 5.7. Pendant la conversion

![L’onglet Mises à jour des données au repos : l'analyse terminée, et pour chaque dataset son format, son nombre d’unités et sa taille.](img/tab-dataupdates.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Bouton [Tout mettre à jour (n)]{.ui}. |
| 2 | La ligne de l'**analyse terminée** et son compte. |
| 3 | Case [Conserver la version précédente]{.ui}. |
| 4 | Ligne d'un dataset : format 5 → 6, nombre d'unités, taille. |
| 5 | Choix de l'exécutant : [Ce navigateur]{.ui} / [Le serveur]{.ui}. |
| 6 | [En arrière-plan]{.ui} (§5.11) et [Mettre à jour]{.ui}. |
:::

États affichés : **En attente de son tour** (« prochain sur le serveur »), **En cours**, **Mise en pause…**, **En pause** (avec la cause : onglet quitté, page fermée, session expirée, serveur injoignable), **Assemblage** (« Assemblage des plans x/y », « assemblage et publication… »), **Échec** (avec la cause).

- **[Pause]{.ui}** met toutes les files en pause ; **[Reprendre]{.ui}** repart là où elles s'étaient arrêtées.
- **Quitter l'onglet** : « Une mise à jour est en cours. Quitter cet onglet la met en pause (vous pourrez la reprendre). Quitter ? ». **Rien n'est perdu** : le journal serveur permet de reprendre après un rechargement, une coupure ou un changement d'exécutant.

::: warning
**Ne lancez pas la même mise à jour dans plusieurs onglets**, et ne relancez pas en boucle. En version 1.59.1, un afflux de requêtes avait conduit un hébergeur à **bannir l'adresse** d'un opérateur. Depuis la 1.59.2, **toutes** les requêtes de l'onglet passent par un **régulateur** (6 en vol au plus ; depuis la 1.59.3, 4 à 6 par seconde, car chaque unité lit toutes ses données d'entrée en une seule requête ; il ralentit et marque une pause quand l'hôte répond lentement ou renvoie 429 / 503). Vous pouvez voir : « L'hébergeur répond lentement : les requêtes sont ralenties pour qu'il ne bloque pas cette adresse. » ou « Connexion perdue — en attente du réseau, rien n'est perdu. ». **Laissez faire.**
:::

### Dans un autre onglet, et le quota partagé

- **Une seule fois par dataset.** Si un autre onglet de ce navigateur convertit déjà un dataset, sa ligne affiche **« Dans un autre onglet »** avec la phrase : « Un autre onglet de ce navigateur met ce dataset à jour ; suivez-le là-bas. » Cette ligne n'a **aucun bouton** : elle n'est pas comptée dans [Tout mettre à jour]{.ui}, mais elle reste dans le compteur « à mettre à jour ».
- **Le quota partagé.** Quand plusieurs onglets convertissent en même temps, la bande des files affiche : « n onglets de ce navigateur mettent des datasets à jour : ils se partagent un seul quota de requêtes. ».

### Reprise automatique après un échec

Une panne **passagère** (coupure, hébergeur qui répond lentement) ne vous oblige pas à tout relancer : le panneau reprend **seul** après un délai qui s'allonge.

| Tentative | Délai avant la reprise |
|---|---|
| 1re | 10 secondes |
| 2e | 30 secondes |
| 3e | 1 minute |
| 4e | 2 minutes |
| 5e | 5 minutes |

- Pendant l'attente, le toast indique : « {nom} : {erreur} — reprise automatique dans {s} s (essai {n}) ».
- Après **cinq reprises automatiques** qui n'ont donné **aucune unité nouvelle**, la sixième panne est **définitive** : cliquez [Réessayer]{.ui}.
- Sont **définitives tout de suite** : une unité que le serveur ne peut pas convertir dans son délai, l'absence d'exécuteur capable, une préparation impossible, une annulation, une **session expirée**.
- Une **coupure du réseau** n'est pas une panne définitive : la mise à jour se met en pause « hors ligne » et reprend dès que le réseau revient.

::: tech
Un serveur qui dépasse le délai d'une unité bascule le dataset **une fois** vers ce navigateur avant de déclarer l'échec. Le réseau est sondé avec des attentes de 2 s à 30 s avant la pause « hors ligne ».
:::

## 5.8. Les volets du bas

![Les volets « Formats de données » et « Historique » dépliés.](img/dupd-folds.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | **Formats de données** : le format le plus récent et la liste des cinq mises à jour (« 1 → 2 »… « 5 → 6 »). |
| 2 | **Historique** : les dernières opérations (1 000 au plus), mémorisées dans ce navigateur. |
| 3 | [Effacer]{.ui} : vide l'historique. |
:::

Une ligne d'historique indique « format {v} · {n} unités · {durée} · {exécutant} », ou la **raison de l'échec**. Les conversions faites en arrière-plan n'y figurent pas : elles sont listées dans leur propre cadre (§5.11). Les volets gardent leur état ouvert ou fermé pendant que l'onglet se met à jour.

## 5.9. Garde-fous et erreurs

- **Disque** : le panneau refuse de démarrer si le résultat ne tient pas (« espace disque insuffisant sur le serveur (requis / libre) »).
- **Données d'origine** : jamais modifiées avant la bascule finale ; l'étape finale est **reprenable** et se fait sous le même verrou que l'éditeur de dataset.
- **Dataset retraité entre-temps** : « le jeu de données a été retraité depuis le début de la mise à jour » → [Réessayer]{.ui} repart de zéro. Un dataset supprimé n'est **jamais recréé**.
- **Serveur trop lent pour une unité** (hébergement mutualisé) : l'étape bascule seule **dans le navigateur** après deux requêtes mortes. Ne comptent que les requêtes que l'hébergeur a coupées (limite de temps ou de mémoire) ; une erreur ordinaire, que le serveur a traitée, ne compte pas.
- **Taille des envois (hébergement PHP)** : une requête ne dépasse jamais la plus petite de **32 Mio** et de `post_max_size` − 64 Kio (au moins 1 Mio). Un résultat plus gros est envoyé **par morceaux** et reconstitué par le serveur ; une unité assemblée peut peser jusqu'à **256 Mio**. Cela vaut aussi pour les étapes 1 → 2 et 3 → 4 faites dans le navigateur : un dataset au format 1 ou 3 se convertit même avec un petit `post_max_size`.
- **Verrou** : chaque mise à jour travaille sous un fichier verrou dans `uploads/migrations/`. Si le serveur ne peut pas le prendre (droits d'écriture, ou un **dossier** posé à la place du fichier), l'étape est refusée au lieu de tourner sans verrou.
- **Interrompue après la bascule finale** : une fois le nouveau format en place, [Réessayer]{.ui} termine le travail, et la croix (annuler) est refusée (« Impossible d’abandonner la tâche. ») pour ne jamais effacer l'arbre converti. Cliquez [Réessayer]{.ui}.
- **Hébergeur qui désactive des fonctions PHP** (`link`, `chmod`, `set_time_limit`…) : la conversion va au bout depuis la **1.101.3**. Quand `link` manque, les fichiers sans perte sont **copiés** au lieu d'être liés : prévoyez un peu plus de place pendant l'étape 4 → 5.
- **Bascule interrompue** : si le serveur a été coupé pendant l'échange final des dossiers, le dataset **reste listé** avec [Reprendre]{.ui} ; un clic termine l'échange.
- **Format protégé** : enregistrer un dataset dans l'onglet Datasets ne change plus jamais son format. Un dataset revenu par erreur à son ancien numéro (avant la 1.100.1) est de nouveau listé ici ; sa mise à jour ne prend que **quelques secondes**, sans rien reconvertir.

| Message | Que faire |
|---|---|
| Session expirée — reconnectez-vous puis reprenez. | Reconnectez-vous, [Reprendre]{.ui}. |
| Échec de la mise à jour de {nom} : … | Lisez la cause ; [Réessayer]{.ui}, ou changez d'exécutant. |
| Aucun exécuteur ne peut réaliser toutes les étapes de : … | Essayez [Ce navigateur]{.ui}, ou retraitez avec le pipeline. |
| Mise à jour de {nom} arrêtée : le serveur ne peut pas convertir une unité dans son délai. | Relancez-la dans ce navigateur. |
| … Le serveur ne peut pas verrouiller le fichier de journal de cette mise à jour. Vérifiez les permissions du dossier uploads/migrations. | Retirez un éventuel dossier `uploads/migrations/<…>.lock`, ou lancez **Sécurité › Réparer les permissions** (§16.3), puis [Réessayer]{.ui}. |
| … une unité convertie dépasse ce que la mémoire du serveur permet ; augmentez memory_limit dans les réglages PHP | Demandez à l'hébergeur d'augmenter `memory_limit`, ou convertissez dans ce navigateur. |
| … une unité convertie dépasse ce que le serveur accepte en une requête ({limit}) ; augmentez post_max_size dans les réglages PHP | Demandez à l'hébergeur d'augmenter `post_max_size`. |
| Impossible d’abandonner la tâche. | Le plus souvent, la mise à jour a passé sa bascule finale : cliquez [Réessayer]{.ui} pour la terminer. Sinon, vérifiez la connexion et recommencez. |
| Impossible de lire l'état des mises à jour. | [Actualiser]{.ui}. |
| {nom} : {erreur} — reprise automatique dans {s} s (essai {n}) | Rien à faire : attendez. Après cinq reprises sans nouvelle unité, cliquez [Réessayer]{.ui}. |

## 5.10. Convertir sur un ordinateur, puis importer

Pour un très gros dataset, ou un hébergement trop lent, la conversion peut se faire **sur un ordinateur** équipé de Python (le poste de traitement, par exemple) :

::: steps
1. Copiez le dossier du dataset (par exemple `DATA_WEB/3d/<dossier>`) sur l'ordinateur, dans une copie de la plateforme.
2. Lancez `python tools/convert_dataset.py DATA_WEB/3d/<dossier>`. `--list` montre seulement les étapes en attente ; `--keep-previous` garde l'ancien arbre.
3. Une conversion interrompue **reprend** au même endroit si vous relancez la commande.
4. Glissez le dossier converti dans l'onglet **Import** (chapitre 4) : il accepte un dataset au format 5 ou 6 et le vérifie en entier avant de le laisser publier.
:::

## 5.11. Convertir en arrière-plan, page fermée

::: tldr
- [En arrière-plan]{.ui}, sur la ligne d'un dataset, confie toute sa conversion **au serveur**.
- Sur un **serveur Python**, il n'y a rien à régler. Sur un **hébergement PHP**, il faut une **tâche planifiée**.
- L'onglet vous dit si la page **peut être fermée**, ou pas encore.
:::

::: analogy
**Un veilleur de nuit.** D'habitude, c'est votre page ouverte qui dit au serveur « continue ». En arrière-plan, un veilleur passe toutes les quelques minutes, avance le travail, note l'heure de son passage, puis repart. Sans veilleur, le travail attend.
:::

![Le cadre de l'arrière-plan sur un hébergement PHP, avec un dataset en cours.](img/tab-dataupdates-background.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | L'**état** : « La conversion en arrière-plan est active » ou « Pas encore de conversion en arrière-plan ». |
| 2 | Le **dernier passage** : « Une tâche planifiée est passée il y a … ». |
| 3 | Le volet **Convertir sans garder cette page ouverte** : la mise en place. |
| 4 | La **ligne de commande** pour le cron de l'hébergeur, avec [Copier]{.ui}. |
| 5 | [Créer l'adresse]{.ui} : l'adresse secrète pour un service de cron en ligne. |
| 6 | Un dataset « Conversion en arrière-plan », sa progression et [Retirer de l'arrière-plan]{.ui}. |
:::

### Mettre en place la tâche (hébergement PHP)

Une seule des deux méthodes suffit :

| Méthode | Fréquence | Ce qu'il faut faire |
|---|---|---|
| **Le cron de l'hébergeur** (dans son panneau de contrôle) | Toutes les **10 minutes** | Copiez la commande affichée, du type `php "/…/api/migrations-cron.php"`. |
| **Un service de cron en ligne** (cron-job.org, par exemple) | Toutes les **5 minutes** | Cliquez [Créer l'adresse]{.ui}, copiez-la, donnez-la au service. |

::: tip
**Préférez le cron de l'hébergeur s'il existe** : chaque passage travaille jusqu'à **9 minutes**. Un appel de l'adresse secrète ne travaille que **25 secondes** au plus.
:::

::: warning
**L'adresse n'est affichée qu'une fois** : copiez-la aussitôt. Qui la possède peut seulement faire avancer les conversions en attente, rien d'autre. [Créer une nouvelle adresse]{.ui} remplace l'ancienne ; [Oublier l'adresse]{.ui} la supprime.
:::

### Savoir si la page peut être fermée

PHP ne sait pas dire si un hébergeur propose des tâches planifiées. Chaque passage laisse donc une **trace horodatée**, et le cadre la lit :

| Ce que dit le cadre | Pouvez-vous fermer la page ? |
|---|---|
| « Ce serveur convertit lui-même les datasets envoyés en arrière-plan, que cette page soit ouverte ou non. » (serveur Python) | **Oui.** |
| « Une tâche planifiée est passée il y a … : les datasets envoyés en arrière-plan continuent quand cette page est fermée. » (un passage dans les **20 dernières minutes**) | **Oui.** |
| « Aucune tâche planifiée n'est encore passée sur cet hébergement. … » | **Pas encore.** Mettez la tâche en place. |
| « La dernière tâche planifiée est passée il y a … » | **Non** : la tâche s'est arrêtée. Vérifiez-la chez l'hébergeur ou le service de cron. |

Tant qu'aucune tâche ne passe, un dataset envoyé en arrière-plan **attend** : « n dataset(s) attendent le prochain passage de la tâche planifiée. ».

### Envoyer un dataset, le reprendre

::: steps
1. Cochez d'abord [Conserver la version précédente]{.ui} si vous la voulez : le choix est pris à l'envoi.
2. Cliquez [En arrière-plan]{.ui} sur la ligne du dataset : « {nom} sera converti en arrière-plan. ».
3. Son état passe de « En attente de l'arrière-plan » à « Conversion en arrière-plan ». L'onglet, s'il est ouvert, se rafraîchit toutes les 30 secondes.
4. À la fin, le cadre indique « converti en arrière-plan (format 6) ». La mention disparaît après **7 jours**, ou avec la croix.
:::

- Les datasets passent **l'un après l'autre**, toutes leurs étapes à la suite.
- Le bouton n'apparaît que si le serveur sait faire **toutes** les étapes du dataset, et s'il n'est pas déjà en cours dans la page.
- [Retirer de l'arrière-plan]{.ui} vous rend la main. **Rien n'est perdu** : [Reprendre]{.ui} continue au même endroit, dans la page.

### Quand un passage s'arrête

- Une erreur n'arrête **que le dataset concerné** ; les autres continuent.
- Si l'hébergeur coupe le travail (mémoire, temps), le dataset est **retenté une fois** au passage suivant. À la deuxième coupure de suite, il est **mis de côté** avec sa raison.
- [Réessayer en arrière-plan]{.ui} le remet dans la file et garde les unités déjà faites.

| Raison affichée | Que faire |
|---|---|
| le serveur a manqué de mémoire (sur PHP : son memory_limit) | Demandez à l'hébergeur d'augmenter `memory_limit`, ou convertissez dans [Ce navigateur]{.ui}. |
| le serveur a arrêté la requête à sa limite de temps (sur PHP : max_execution_time) | Réessayez ; sinon augmentez cette limite, ou utilisez [Ce navigateur]{.ui}. |
| l'hébergeur a mis fin au processus du serveur sans un mot… | Une limite de l'hébergement : utilisez [Ce navigateur]{.ui}. |
| une erreur inattendue sur le serveur | Ouvrez **Détails techniques** (ci-dessous). |

::: tip
**Détails techniques**, un volet replié sous le message, montre ce que le serveur a répondu. [Copier]{.ui} place ce texte dans le presse-papiers : envoyez-le à la personne qui maintient la plateforme. Ni SFTP ni journal PHP ne sont nécessaires.
:::

# 6. Types de données — le nom public de chaque catégorie

::: chapter-intro
- La plateforme range chaque dataset dans l'une de **trois catégories** : 3D, 2D, Live.
- Vous décidez du **mot** que le public voit pour chacune.
- Vous ne changez **que des noms affichés** : jamais un dossier, une adresse ou un fichier.
:::

![L'onglet Types de données.](img/tab-dataset-types.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | [Noms par défaut]{.ui} : vide les champs (il faut ensuite [Enregistrer]{.ui}). |
| 2 | [Enregistrer]{.ui} (<kbd>Ctrl</kbd> + <kbd>S</kbd>), actif seulement s'il y a une modification. |
| 3 | L'**identifiant technique** du type (`3d`, `2d`, `live`) : non modifiable. |
| 4 | Le nombre de **jeux de données** publiés de ce type. |
| 5 | **Nom court (multilingue)** : une ligne par langue (EN, FR, ES, NL). |
| 6 | **Titre long (page d'accueil)** : volet repliable. |
:::

| Catégorie | Ce qu'elle contient | Nom par défaut (français) |
|---|---|---|
| **3D** (`3d`) | Un volume figé : pile d'images 3D multicanal | 3D · « Imagerie 3D » |
| **2D** (`2d`) | Une photographie calibrée de stéréomicroscope | 2D · « Imagerie 2D » |
| **Live** (`live`) | Une série temporelle 4D, avec éventuellement le suivi de ses cellules | Live · « Imagerie en direct » |

- **Nom court** — pastilles, filtres, listes. **Titre long** — grandes cartes de la page d'accueil.
- **Laissez un champ vide pour garder le nom par défaut** : la plateforme retombe alors sur sa propre traduction, dans la langue du visiteur.
- [Noms par défaut]{.ui} demande « Rétablir les noms traduits par défaut pour tous les types ? ». Il **vide** les champs, il n'écrit pas de texte figé.
- Résultat : toast « Noms des types enregistrés. » (ou « Échec de l'enregistrement. »).

::: note
**Ce que cet onglet ne change pas.** Ni les dossiers du serveur (`DATA_WEB/3d/`, `DATA_WEB/2d/`, `DATA_WEB/live/`), ni les adresses des pages, ni les liens déjà enregistrés par vos visiteurs, ni rien dans les datasets. Il **ne crée pas** de catégorie : les trois types sont ceux que le logiciel sait afficher. Le suivi cellulaire n'est **pas** un type : c'est une couche d'un dataset Live.
:::

Les variables de page `{type3d}`, `{type2d}` et `{typeLive}` (chapitre 10) reprennent ces noms. L'onglet n'écrit que le bloc `datasetTypes` de la configuration : il n'écrase pas ce que vous avez fait dans Identité. Il vous prévient si vous le quittez avec des modifications.

# 7. Statistiques, stockage et intégrité

::: chapter-intro
- Trois onglets du groupe **Données** pour **savoir ce qui se passe** : qui consulte, combien de place, et si chaque jeu de données est complet.
- Ces trois pages **ne modifient rien** : elles lisent et affichent.
- Le stockage et l'intégrité se rafraîchissent à la demande ; les chiffres de fréquentation sont cumulés.
:::

## 7.1. Qui consulte quoi

![L'onglet Statistiques.](img/tab-stats.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | [Actualiser]{.ui} : recharge les chiffres. |
| 2 | Trois **compteurs** cumulés depuis l'installation. |
| 3 | La petite courbe des **30 derniers jours**. |
| 4 | Le détail **par jeu de données** ; cliquez un en-tête (Dataset, Vues, Téléch.) pour trier. |
:::

- **Visites** — une par onglet du navigateur, sur la première page publique où arrive le visiteur, quelle qu'elle soit (accueil, explorateur, visualiseur, page 2D…) ; ni le panneau d'administration ni une page intégrée dans une autre (panneau de Comparer, aperçu de l'administration, éditeur de pages) ne comptent. Un visiteur arrivé directement sur un dataset compte donc une visite et une vue.
- **Vues dataset** — fois où un jeu de données (volume ou photographie 2D) a été ouvert, une fois par onglet : l'indicateur le plus parlant.
- **Téléchargements** — téléchargements complets d'un fichier du dossier `download/` d'un dataset (le Download Center), comptés de la même façon sur un hébergement Python ou PHP ; une reprise partielle n'est pas recomptée. Sous chaque chiffre, une ligne de l'onglet en rappelle la définition.

Le tableau « Par dataset » donne vues, téléchargements et dernière consultation. Sans donnée : « Aucune donnée d'utilisation pour le moment. ». Renommer un type ne change pas ces chiffres. Un dataset masqué qui a reçu des vues y figure sous son nom affiché, sur un hébergement PHP comme sur Python.

- **Premier chargement impossible** : l'onglet affiche « Impossible de charger les statistiques. » et un bouton [Réessayer]{.ui}.
- **Actualisation impossible** alors que des chiffres sont affichés : ils restent à l'écran, et un message d'erreur répète la même phrase.

::: note
**Aucune donnée personnelle n'est collectée.** Ce sont de simples compteurs : ni cookie de suivi, ni adresse IP enregistrée, ni service externe. Rien ne sort du serveur. Le serveur limite en outre le débit des balises de statistiques.
:::

## 7.2. Stockage — où part la place

Cet onglet répond à une question : **où part la place du disque ?** Il ne modifie aucun fichier. Ses textes suivent la langue du panneau, comme les autres onglets.

::: chapter-intro
- Une barre découpe la place du volume en **cinq** parts, et des cartes détaillent chacune.
- Les calculs sont faits par le serveur et **gardés 10 minutes** ; [Recalculer]{.ui} relance le calcul.
- La place libre est celle du **disque** : un quota plus strict de l'hébergeur n'apparaît pas.
:::

![L’onglet Stockage : la barre du volume, les cartes et le tableau par dataset.](img/tab-storage.png){.shot width=75%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Bouton [Recalculer]{.ui} |
| 2 | Barre de répartition du volume |
| 3 | Carte **Capacité totale** |
| 4 | Carte **Données publiées** (3D, 2D, autres, live) |
| 5 | Tableau **Par dataset** (en-tête et premières lignes) |
:::

### Les cinq parts de la barre

| Part | Ce qu'elle compte |
|---|---|
| **Données publiées** | Les dossiers `DATA_WEB/3d`, `2d` et `live` : tous les jeux de données publiés |
| **Imports & corbeille** | Le dossier `uploads/` : imports en cours, corbeille, migrations, journaux |
| **Plateforme & code** | Le reste de l'installation : le code du site, les plugins, les pages |
| **Autres sur le volume** | Ce qui occupe le même disque sans appartenir à la plateforme |
| **Disponible** | La place libre du volume, lue à chaque affichage |

Les cartes reprennent ces parts : **Volume de la plateforme** (capacité totale, occupé, disponible), **Données publiées**, **Imports & corbeille** (imports en cours, corbeille sur 60 jours, migrations, journaux), **Plateforme & code**, puis **Par dataset**.

### Le tableau « Par dataset »

| Colonne | Contenu |
|---|---|
| **Dataset** et **Type** | Le nom du jeu de données et son type |
| **Taille** et **Fichiers** | Le poids total et le nombre de fichiers |
| **Part** | Une barre, relative au **plus gros** jeu de données (pas au total du disque) |
| **Détail par dossier** | Les **quatre plus gros dossiers** du jeu de données, avec leur taille |

::: tip
Pour trouver ce qui pèse, regardez d'abord **Détail par dossier** : c'est là qu'on voit si ce sont les briques, les plans ou la corbeille.
:::

### Recalculer

Le calcul est gardé **10 minutes**. La carte indique l'âge du résultat (« il y a N min »). [Recalculer]{.ui} relance un calcul complet, qui peut prendre du temps sur un gros dossier (« Mesure du stockage… »).

Si la mesure échoue, l'onglet affiche « Impossible de mesurer le stockage. » et un bouton [Réessayer]{.ui}.

::: note
**L'espace libre est celui du disque, pas un quota.** Le volume est celui qui héberge l'installation. S'il est partagé avec d'autres services, ils sont regroupés dans « Autres sur le volume ». Les fichiers liés en dur ne sont comptés qu'une fois.
:::

## 7.3. Intégrité des données — le contrôle, sans rien changer

Cet onglet vérifie que **chaque jeu de données**, publié ou en cours d'import, contient ce qu'il doit contenir, et qu'il est au **format courant (6)**.

::: chapter-intro
- Un diagnostic **par dataset**, avec des constats écrits en clair et une correction proposée.
- Rien ne se lance tout seul : vous démarrez le contrôle avec [Lancer le diagnostic]{.ui} (puis [Relancer]{.ui}).
- Trois compteurs : **Sains**, **Avertissements**, **Erreurs**.
- [Revérifier]{.ui} relance le contrôle d'un seul dataset.
- La carte dit **quand** le contrôle a eu lieu : « Vérifié à 14:32 ».
:::

![L’onglet Intégrité des données : le résumé et le tableau des datasets.](img/tab-integrity.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Bouton [Relancer]{.ui} |
| 2 | Case « Seulement les datasets avec des constats » |
| 3 | Pastille d'état « 1 constat(s) » (avertissement) |
| 4 | Bouton [Revérifier]{.ui} (un seul dataset) |
| 5 | L'heure du contrôle : « Vérifié à … » |
:::

### Ce qui est vérifié

| Contrôle | Si ça ne va pas |
|---|---|
| `metadata.json` présent et valide | Erreur |
| Galerie et fichiers de suivi | Erreur |
| Manifeste, index et paquets des briques | Selon le constat (détaillé dans la ligne) |
| Vignette (`thumbnail.webp`) | Avertissement |
| Fichiers inattendus dans le dossier | Avertissement |
| Image de galerie absente de `metadata.json` | Avertissement |
| Restes d'un ancien échange interrompu (`*.pre-swap`) | Avertissement |
| Mise à jour des données arrêtée avant la fin : dossiers de travail restés sur place | **Erreur** si le dossier en service manque (le dataset ne s'ouvre pas), sinon avertissement |
| Mise à jour des données en train de travailler sur le dataset | Information |
| Dataset que les mises à jour des données ne peuvent pas lire | Erreur |
| Ancien arbre de briques conservé | Information |
| Format plus ancien que le 6 | Avertissement : à mettre à jour |

Un dataset qui ne contient qu'une **information** est affiché OK.

::: note
Les niveaux s'affichent en **icône**, sans mot. Le détail, la correction et les mots sont dans la ligne ouverte par [Détails]{.ui}.
:::

Pour un jeu de données en format plus ancien, le contrôle signale qu'il faut le mettre à jour : c'est [Mises à jour des données]{.ui} (§5) qui s'en charge.

### Les constats liés aux mises à jour des données

| Constat affiché | Que faire |
|---|---|
| « Une mise à jour des données s'est arrêtée avant la fin. » (avec le nom des dossiers) | Ouvrez **Mises à jour des données**. Si le dataset y figure, reprenez sa mise à jour. S'il est à jour et s'ouvre bien, ces dossiers sont des restes : ils peuvent être supprimés. |
| « Une mise à jour des données travaille sur ce dataset. » | Rien : attendez la fin. |
| « Les mises à jour des données ne peuvent pas lire ce dataset : bricks/manifest.json est absent. » | Reprenez une mise à jour interrompue s'il y en a une ; sinon réimportez le dataset. |
| « Le dossier du dataset est un lien vers un emplacement hors de son dossier de type… » | Placez le dossier lui-même dans son dossier de type, au lieu d'un lien. |

::: note
**Quand vous revenez dans cet onglet**, les lignes qu'une mise à jour a pu changer (format ancien, mise à jour en cours ou interrompue) sont **relues toutes seules** : leur format affiché est le bon. Les autres lignes gardent le résultat du dernier contrôle ; [Relancer]{.ui} relit tout.
:::

### Lire le résultat

- **Sains**, **Avertissements**, **Erreurs** : le nombre de datasets dans chaque cas. **Dernier format** indique le format courant, 6.
- Chaque ligne a une pastille : **OK**, ou **N constat(s)** (les avertissements et erreurs seulement).
- La case [Seulement les datasets avec des constats]{.ui} masque le reste.
- Le bouton [Revérifier]{.ui} n'apparaît que sur les lignes en avertissement ou en erreur.

### Lecture seule ?

::: warning
**Sur un serveur Python, le diagnostic ne modifie aucun fichier.** Sur un hébergement **PHP**, il commence par une réparation : si le `type` ou l'`id` d'un `metadata.json` ne correspond plus au nom du dossier, il est remis en accord. Seuls ces deux champs sont réécrits. L'introduction de l'onglet dit « Lecture seule : rien n'est modifié » : cela est exact sur le serveur Python, pas sur PHP.
:::

### Si le contrôle échoue

- Une erreur réseau ou serveur s'affiche comme un constat : le message donne le **code HTTP** et le début de la réponse du serveur (« HTTP 500: … »), tel que le serveur l'a écrit. Une réponse vide donne « HTTP 504 : réponse vide du serveur (délai dépassé à la passerelle ou dans PHP, ou PHP à court de mémoire). » (le numéro varie) ; un serveur injoignable, « Erreur réseau : le serveur est injoignable. ».
- Une erreur pendant le contrôle d'un dataset (constat `check_failed`) ne donne que le **nom de l'erreur** (par exemple `OSError`) ; le détail reste dans le journal du serveur.
- Une erreur fatale de PHP s'affiche « PHP stopped: » suivi de la limite atteinte : `memory_limit=…` (mémoire), `max_execution_time=…s` (durée), ou `fatal_error` (autre cause). Demandez à l'hébergeur d'augmenter cette limite ; le texte complet de l'erreur est dans le journal PHP du serveur, pas à l'écran.
- Une **session expirée** (HTTP 401) affiche « Votre session a expiré : reconnectez-vous, puis utilisez « Revérifier ». ».
- Si la **liste des datasets** ne peut pas être chargée, une alerte rouge le dit sous les boutons : consultez le journal du serveur, puis relancez le diagnostic.

# 8. Identité — le nom et le vocabulaire du site

::: chapter-intro
- Renommer **entièrement** le site, sans toucher au code.
- Le **mot** qui désigne vos objets d'étude (embryon, échantillon, organe…) est repris **partout**.
- Chaque texte existe **par langue** : EN, FR, ES, NL.
:::

C'est ce qui permet à la même plateforme de servir un laboratoire d'embryologie ou un institut de neurosciences. Titre réel de la page : « Identité & personnalisation ».

![L'onglet Identité : noms, terminologie, accroche et SEO.](img/tab-branding.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | [Réinitialiser]{.ui} : revient aux valeurs par défaut (« Le contenu métier sera retiré. »). |
| 2 | [Enregistrer]{.ui} : actif dès qu'un champ change. |
| 3 | Carte **Identité** : les noms de votre site. |
| 4 | Carte **Terminologie** : le mot qui désigne vos objets d'étude. |
| 5 | Carte **Accroche & SEO**. |
| 6 | Un champ **multilingue** : une ligne par langue. |
:::

## 8.1. Les champs multilingues

Les champs **(MULTILINGUE)** affichent **une ligne par langue disponible** : `EN`, `FR`, `ES`, `NL`.

::: tip
**Remplissez toujours `EN` au minimum.** C'est la version de secours : si un visiteur lit le site en néerlandais et que `NL` est vide, il voit le texte anglais, jamais un blanc.
:::

## 8.2. Carte « Identité »

| Champ | À quoi ça sert | Exemple |
|---|---|---|
| **Nom de l'instance** | Le nom complet, utilisé dans les titres de page | `IRIBHM Microscopy Platform` |
| **Nom court** | Utilisé là où la place manque | `Lumen3D` |
| **Nom du produit** | Le nom du logiciel dans les textes | `Lumen3D` |
| **Monogramme (2–3 car.)** | Les lettres de la pastille du logo | `IR` |
| **Emoji logo** | L'emoji affiché à côté du nom | 🔬 |
| **Organisation** | Votre laboratoire ou institution | `IRIBHM — ULB` |
| **Lien de l'organisation** | L'adresse de son site : le nom de l'organisation y renvoie dans le pied de page public | `https://…` |

## 8.3. Carte « Terminologie » — la plus utile

Vous définissez **le mot qui désigne ce que vous imagez** (« Le nom de l'objet imagé (échantillon, organe, embryon…). »), au **singulier** et au **pluriel**, dans chaque langue.

Ce mot est ensuite repris **automatiquement** dans toute l'interface publique : titres, filtres, statistiques, descriptions. Écrivez `embryon / embryons` et le site parlera d'embryons ; écrivez `échantillon / échantillons`, et il parlera d'échantillons. Partout, sans autre modification. Dans l'éditeur de Datasets, le champ s'appelle « Embryon » ou « Échantillon »… selon votre choix.

## 8.4. Cartes « Accroche & SEO », « Pied de page » et « Navigation »

![Pied de page et navigation.](img/tab-branding-nav.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Carte **Pied de page** : la mention de copyright (par langue). |
| 2 | Un **lien** du pied de page : [Libellé]{.ui} + adresse (`http://`, `https://`, `mailto:` ou une adresse relative de ce site), affiché avant « Mentions légales » ; la croix le retire. |
| 3 | [Ajouter un lien]{.ui}. |
| 4 | Carte **Navigation**. |
| 5 | Les cases qui décident des entrées du menu public. |
:::

- **Accroche** — le sous-titre affiché sous le nom du site.
- **Description (SEO)** — le résumé qu'affichent Google et les réseaux sociaux : deux phrases claires suffisent.
- **Mots-clés (SEO)** — quelques termes séparés par des virgules.
- **Navigation** — les cases « Afficher « Explorer » », « Afficher « Comparer » », « Afficher « À propos » », « Afficher « Mentions légales » ». Décocher retire l'entrée du menu **sans supprimer la page**.

::: warning
**« Mentions légales » est cochée sur une installation neuve.** Si elle a été décochée, la page reste invisible : cochez de nouveau la case, une fois vos mentions rédigées (chapitre 11).
:::

::: note
Les **pages personnalisées** créées dans l'onglet Pages sont ajoutées **toutes seules** au menu à leur première publication (chapitre 10) : il n'y a plus rien à cocher ici pour elles.
:::

::: note
**Un lien du pied de page qui n'apparaît pas.** Une adresse qui commence par un autre préfixe (`javascript:`, `data:`…) ou par `//` n'est jamais affichée sur le site public, même si un caractère invisible la masque. Corrigez l'adresse.
:::

::: tech
**L'icône de l'onglet du navigateur** (favicon) n'a pas de champ dans cet onglet. Pour remplacer l'icône fournie, écrivez `brand.favicon` dans `config/instance.json` : un chemin dans l'installation ou une adresse `http(s)://`.
:::

Réinitialiser demande « Réinitialiser l'identité aux valeurs par défaut ? ». Toasts : « Identité enregistrée. » / « Identité réinitialisée. ». L'enregistrement ne réécrit **que les clés de cet onglet** : une modification faite entre-temps dans Types de données ou Pages n'est pas écrasée. <kbd>Ctrl</kbd> + <kbd>S</kbd> enregistre ; un avertissement s'affiche si vous quittez avec des modifications.

# 9. Apparence — les couleurs du site

::: chapter-intro
- Couleurs, police et arrondis du **site public**, avec **aperçu en direct**.
- Rien n'est appliqué avant [Enregistrer]{.ui}.
- Les boutons restent **lisibles** : le contraste est calculé pour vous.
:::

![L'onglet Apparence.](img/tab-appearance.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | **Couleurs de marque**. |
| 2 | **Typographie** : la police. |
| 3 | **Formes** : l'arrondi des coins. |
| 4 | **Aperçu en direct** : pas encore publié. |
| 5 | [Enregistrer]{.ui} : applique le thème au site public. |
| 6 | [Réinitialiser]{.ui} : « Réinitialiser le thème aux valeurs par défaut ? ». |
:::

## 9.1. Les couleurs

| Couleur | Où elle apparaît |
|---|---|
| **Couleur primaire** | La dominante : boutons principaux, liens, éléments actifs |
| **Couleur d'accent** | La secondaire, pour les mises en valeur |
| **Succès** | Les confirmations (vert par défaut) |
| **Erreur** | Les messages d'erreur (rouge par défaut) |
| **Avertissement** | Les alertes (jaune-orangé par défaut, `#FECA57`) |

Cliquez sur un carré de couleur pour ouvrir le sélecteur : **l'aperçu se met à jour instantanément**. Les boutons principaux sont dérivés de la couleur de l'instance et atteignent toujours le contraste **WCAG AA** : le serveur assombrit leur couleur juste assez pour qu'un texte blanc y soit lisible (4,5 : 1), même sur un orange ou un turquoise vif, ce que l'aperçu montre déjà ; le thème enregistré s'applique avant le premier affichage.

::: tip
Gardez Succès / Erreur / Avertissement **proches du vert / rouge / orange** : ce sont des repères universels.
:::

## 9.2. Typographie et formes

- **Police** — Inter (par défaut), Système, Grotesque, Serif, Arrondie.
- **Arrondi des coins** — Standard, Net, Doux, Rond : de anguleux à très arrondi, sur boutons et cartes.

## 9.3. Publier le thème

Rien n'est appliqué au site public avant [Enregistrer]{.ui} (« Thème enregistré. » / « Échec de l'enregistrement du thème. »). <kbd>Ctrl</kbd> + <kbd>S</kbd> fonctionne ; l'onglet vous prévient si vous le quittez avec des modifications.

Si le serveur enregistre le thème mais ne peut pas récrire sa feuille de style, le message le dit : « Le thème a été enregistré, mais la feuille de style n'a pas pu être mise à jour. Les pages publiques gardent l'ancien aspect jusqu'à un nouvel enregistrement. » Vérifiez les droits d'écriture du dossier `config/` (§16.3). Une valeur qui contient `/*` ou un guillemet seul ne casse plus la feuille de style.

::: warning
**Vérifiez le contraste.** Une couleur primaire très claire sur fond clair devient illisible. Après enregistrement, ouvrez le site public et vérifiez que tout se lit, en thème clair **et** sombre.
:::

# 10. Pages — l'éditeur visuel, les versions et l'import / export

::: chapter-intro
- Modifier le contenu des pages du site **comme dans un logiciel de mise en page** : 27 éléments, sections, colonnes, traduction, variables, sans écrire une ligne de code.
- Brouillon enregistré tout seul ; **rien n'est public avant [Publier]{.ui}**.
- Garder jusqu'à **50 versions** de chaque page, et déplacer des pages d'un site à l'autre (§10.9 à §10.12).
:::

C'est la fonction la plus riche du panneau.

## 10.1. Choisir une page

![L'onglet Pages.](img/tab-pages.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | La **page** à modifier. |
| 2 | [Nouvelle page]{.ui}. |
| 3 | La **langue** que vous éditez. |
| 4 | [Modifier avec l'éditeur]{.ui} : ouvre l'éditeur plein écran. |
| 5 | [Supprimer]{.ui} : efface une page que vous avez créée. |
| 6 | [Exporter]{.ui} : ouvre l'onglet **Import / export de pages** (§10.11). |
| 7 | [Importer]{.ui} : ouvre le même onglet (§10.12). |
:::

Deux pages existent d'origine : **`home`** (l'accueil) et **`about`** (À propos). La mention *(intégrée)* signifie qu'elles utilisent encore le modèle fourni : dès votre première publication, votre version prend le relais. Elles ne peuvent **pas** être supprimées (« réinitialisez-les » depuis l'éditeur).

Les modèles d'accueil et À propos ne contiennent plus de carte « Tracking » ni « Wholemount » : ces catégories n'existent plus.

## 10.2. L'éditeur

L'éditeur s'ouvre **dans son propre onglet** pour disposer de tout l'écran.

![L'éditeur de page.](img/editor-overview.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | **Quitter** : revient au panneau. |
| 2 | La page en cours d'édition. |
| 3 | La langue éditée. |
| 4 | **Annuler / Rétablir** (<kbd>Ctrl</kbd> + <kbd>Z</kbd> / <kbd>Ctrl</kbd> + <kbd>Y</kbd>). |
| 5 | Aperçu **ordinateur / tablette / mobile**. |
| 6 | **Publier** : rend la version visible au public. |
| 7 | La **barre latérale** : éléments à insérer, réglages de la sélection. |
| 8 | **La vraie page** : son vrai menu, son vrai pied de page, son vrai thème. |
:::

### La barre du haut

![Barre de l'éditeur.](img/editor-topbar.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 – 2 | **Annuler** et **Rétablir**. |
| 3 | **Ouvrir** : affiche la page publiée dans un nouvel onglet, pour comparer. |
| 4 | **Défaut** : revient au modèle d'origine. Efface votre mise en page. |
| 5 | **Brouillon** : enregistre sans publier. |
| 6 | **Publier** : met votre version en ligne. |
:::

::: remember
**Brouillon ≠ Publier.** Tant que vous n'avez pas cliqué [Publier]{.ui}, les visiteurs voient l'ancienne version. Vous pouvez travailler plusieurs jours sans rien casser.
:::

### L'indicateur d'enregistrement

L'éditeur enregistre **automatiquement le brouillon**, jamais la version publiée. Une pastille dit où vous en êtes :

| Pastille | Sens |
|---|---|
| ● Non enregistré | Des modifications attendent. |
| ✓ Enregistré hh:mm | Le brouillon est à jour. |
| ⚠ Échec de la sauvegarde auto, cliquez pour réessayer | Nouvelle tentative automatique, et au retour du réseau. |
| 🔒 Ouverte dans un autre onglet, cliquez pour reprendre | Verrou entre deux onglets d'édition de la **même page**, dans ce navigateur. |
| ⚠ Modifiée ailleurs — cliquez pour choisir | La page a été enregistrée ailleurs (un autre navigateur, un autre poste) depuis que vous l'avez ouverte. |
| ⚠ Page illisible, rechargez avant de modifier | Le contenu n'a pas pu être lu : l'éditeur refuse d'enregistrer, pour ne pas remplacer la page par une page vide. Rechargez. |

- Reprendre la main sur une page ouverte ailleurs demande « Cette page est ouverte dans un autre onglet. Enregistrer ici écrasera ses modifications. Continuer ? ».
- Une sauvegarde venue d'un onglet **périmé** n'écrase jamais une version plus récente : la pastille passe à « ⚠ Modifiée ailleurs — cliquez pour choisir ». Un clic propose d'**écraser** (« Cette page a été modifiée ailleurs. Enregistrer ici écrasera ces modifications (une copie est conservée dans l'historique). Continuer ? ») : la version du serveur est d'abord rangée sous « Avant écrasement » (§10.10).
- Sinon, il propose de **recharger** la version du serveur (« Recharger la version du serveur ? Les modifications de cet onglet seront perdues. »).
- Changer de page enregistre d'abord l'ancienne ; si cela échoue : « Les dernières modifications de cette page n'ont pas pu être enregistrées. Changer de page quand même ? ». Quitter : « Modifications non enregistrées. Quitter sans publier ? ».

## 10.3. Ajouter un élément

L'onglet **Éléments** de la barre latérale contient tout ce qui peut être posé dans une page.

![La palette d'éléments.](img/editor-palette.png){.shot width=50%}

- **Cliquez** sur un élément : il s'ajoute à la fin de la page.
- **Glissez-le** à l'endroit voulu : des zones de dépôt apparaissent.

Le champ **Rechercher un élément** filtre la liste : il y en a **27**.

**Bases**

| Élément | Ce que c'est |
|---|---|
| **Titre** | Un titre de section |
| **Texte** | Un paragraphe |
| **Image** | Une image |
| **Icône** | Un pictogramme |
| **Bouton** | Un bouton cliquable |
| **Badges** | De petites étiquettes colorées |

**Contenu**

| Élément | Ce que c'est |
|---|---|
| **Héros** | Le grand bandeau d'introduction |
| **Bandeau d'action** | Un encart qui invite à cliquer |
| **Carte icône** | Icône + titre + texte |
| **Citation** | Une citation mise en valeur |
| **Galerie** | Plusieurs images en grille |
| **Profil** | Une fiche de personne |
| **Citation copiable** | Une référence avec bouton « copier » |
| **Compteur animé** | Un chiffre qui défile |
| **Vidéo** | Une vidéo intégrée |
| **Bandeau de logos** | Une rangée de logos partenaires |

**Listes & données**

| Élément | Ce que c'est |
|---|---|
| **Accordéon / FAQ** | Des questions qui se déplient |
| **Frise chronologique** | Une suite d'étapes datées |
| **Statistiques** | Une rangée de chiffres clés |
| **Derniers datasets** | **Se remplit tout seul** avec vos jeux de données récents |
| **Liste à icônes** | Une liste à puces illustrées |
| **Onglets** | Du contenu réparti en onglets |
| **Liste de liens** | Une liste de liens |
| **Fiche d'informations** | Un tableau libellé / valeur |

**Structure**

| Élément | Ce que c'est |
|---|---|
| **Séparateur** | Un trait horizontal |
| **Espace** | Un espace vide réglable |
| **HTML** | Du code HTML libre — **réservé aux utilisateurs avertis** |

::: tip
**Les éléments qui se remplissent seuls.** *Derniers datasets* et *Statistiques* puisent dans les données du site : nombre de jeux de données, de spécimens, de cellules suivies. Le chiffre se met à jour quand vous ajoutez des données.
:::

::: note
L'élément **HTML** est nettoyé par **liste blanche** : liens, vidéo/audio et bordures de tableaux sont conservés ; scripts, gestionnaires d'évènements, SVG et liens dangereux sont retirés.
:::

## 10.4. Modifier un élément existant

**Cliquez dessus dans la page** : il se cerne de vert et la barre latérale bascule sur ses réglages.

![Un élément sélectionné.](img/editor-selected.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Le **fil d'Ariane** : `Section 2 › Colonne 1 › Compteur animé`. Chaque niveau est cliquable. |
| 2 | Les trois onglets de réglages : **Contenu**, **Style**, **Avancé**. |
:::

### Les mini-barres d'outils

![Barre d'outils d'un élément.](img/editor-widget-toolbar.png){.shot width=60%}

**Une seule barre est visible à la fois** : celle du niveau le plus intérieur sous votre curseur (élément, puis colonne, puis section).

| Niveau | Boutons |
|---|---|
| **Élément** | ⠿ poignée de déplacement · ⧉ dupliquer · 🗑 supprimer |
| **Colonne** | ‹ › déplacer · ⚙ réglages · ⧉ · 🗑 |
| **Section** | ⌃ ⌄ monter / descendre · ▥ ajouter une colonne · ⚙ réglages · ⧉ · 🗑 |

### Les trois onglets de réglages

**Contenu** — ce qui est écrit : textes, images, liens, source des données. **Style** — couleurs, tailles, espacements, alignement, arrondis. **Avancé** — marges, comportement au survol, **visibilité selon l'appareil**, CSS personnalisé.

:::: cols
::: col
![Onglet Style.](img/editor-settings-style.png){.shot width=88%}
:::
::: col
![Onglet Avancé.](img/editor-settings-advanced.png){.shot width=88%}
:::
::::

::: note
**Les images de la médiathèque.** Dans l'onglet **Contenu**, [Choisir une image]{.ui} ouvre la médiathèque du site ; « Cliquez ou déposez une image à téléverser » en ajoute une. Formats PNG, JPG, WebP, GIF et AVIF, **8 Mo** au plus. Sur un hébergement PHP réglé par défaut (`post_max_size` de 8 Mo), la limite pratique est d'environ **6 Mo**, car l'image voyage encodée dans la requête. Au-delà : « Fichier vide ou trop volumineux (8 Mo au plus). ». Deux images du même nom ne s'écrasent pas.
:::

::: tip
Pour modifier un texte plus vite, **double-cliquez** dessus dans la page et tapez. <kbd>Entrée</kbd> valide, <kbd>Échap</kbd> annule.
:::

### Les raccourcis clavier

| Raccourci | Action |
|---|---|
| <kbd>Ctrl</kbd> + <kbd>Z</kbd> | Annuler |
| <kbd>Ctrl</kbd> + <kbd>Y</kbd> (ou <kbd>Ctrl</kbd> + <kbd>Maj</kbd> + <kbd>Z</kbd>) | Rétablir |
| <kbd>Ctrl</kbd> + <kbd>S</kbd> | Enregistrer un brouillon |
| <kbd>Ctrl</kbd> + <kbd>D</kbd> | Dupliquer l'élément sélectionné |
| <kbd>Ctrl</kbd> + <kbd>C</kbd> / <kbd>V</kbd> | Copier / coller un élément |
| <kbd>Suppr</kbd> (ou <kbd>Retour arrière</kbd>) | Supprimer l'élément |
| <kbd>Échap</kbd> | Désélectionner |

Sur Mac, remplacez <kbd>Ctrl</kbd> par <kbd>Cmd</kbd>. Les raccourcis sont désactivés pendant que vous tapez dans un champ.

## 10.5. Sections, colonnes et mobile

Une page est construite en trois niveaux : **Section** (une bande sur toute la largeur) › **Colonne** (un découpage vertical) › **Élément**.

Six dispositions de colonnes : **1** (pleine largeur), **2**, **3**, **4** colonnes égales, **⅔ ⅓** et **⅓ ⅔**. Sur un téléphone, les colonnes **se remettent automatiquement les unes sous les autres**.

![Aperçu mobile.](img/editor-mobile.png){.shot width=70%}

Les trois icônes (ordinateur / tablette / mobile) redimensionnent l'aperçu. **Vérifiez en mobile avant de publier** : une bonne partie des visiteurs sont sur téléphone.

## 10.6. Fond animé, traduction, variables

:::: cols3
::: col
![Onglet Fond.](img/editor-side-background.png){.shot width=88%}

**Fond** : *Aucun fond*, *Souris* (réagit au curseur), *Passif* (se déroule seul). Respecte la préférence « réduire les animations ».
:::
::: col
![Onglet Traduire.](img/editor-side-translate.png){.shot width=88%}

**Traduire** liste **tous les textes** de la page et signale ceux qui manquent (« 24 textes · 7 traductions manquantes »).
:::
::: col
![Onglet Variables.](img/editor-side-variables.png){.shot width=88%}

**Variables** : un texte défini **une fois**, réutilisé partout avec `{nom}`.
:::
::::

**Méthode conseillée pour traduire** : rédigez toute la page dans une langue, puis passez sur l'onglet Traduire pour la traduire d'un bloc.

**Les variables** — créez-en une (nom, par exemple `contact` ; valeur, `microscopy@ulb.be`), écrivez `{contact}` dans n'importe quel texte, et la valeur s'affiche. Le jour où l'adresse change, vous la corrigez à **un seul endroit**. Règles de nom : une lettre, puis lettres, chiffres ou `_`, 32 caractères au plus.

Des variables existent déjà : `{brand}` (nom du site), `{specimen}` (votre objet d'étude), `{org}`, `{year}`, et pour les catégories `{type3d}`, `{type2d}`, `{typeLive}` (chapitre 6).

## 10.7. Créer une nouvelle page

::: steps
1. Dans l'onglet **Pages**, cliquez [Nouvelle page]{.ui}.
2. Répondez aux **deux invites** : « Identifiant de la page (lettres, chiffres, tirets) : » (minuscules, chiffres, `-`, `_`, 64 caractères) puis « Libellé dans le menu : ».
3. Construisez la page dans l'éditeur.
4. Cliquez **Publier**.
:::

Toast : « Page créée. ». La page est ajoutée au menu **masquée** ; elle devient **visible à la première publication** : **rien à cocher dans Identité**. Elle est alors à l'adresse `https://<votre-site>/page.html?slug=protocoles` (pour l'identifiant `protocoles`).

Erreurs :

- « Identifiant invalide. » : l'identifiant ne respecte pas les règles.
- « Cette page existe déjà. » : une page de ce nom existe, même si elle a été créée ou importée depuis un autre onglet. Rien n'est écrasé.
- « Échec de l’enregistrement. » : le serveur a refusé la création ; aucune page n'est créée et l'éditeur ne s'ouvre pas.
- « Page enregistrée, mais le menu n'a pas pu être mis à jour. » : la page existe ; ajoutez-la au menu depuis **Identité › Navigation**.

Supprimer demande « Supprimer cette page ? » et efface vraiment le fichier de configuration.

::: note
**Les versions de la page, elles, sont gardées.** Une page qui avait au moins une version enregistrée peut être restaurée depuis l'onglet **Import / export de pages** (§10.12). Une page jamais versionnée est perdue : avant de supprimer, cliquez [Enregistrer l'état actuel comme version]{.ui} (§10.10) pour pouvoir revenir en arrière.
:::

## 10.8. Marche à suivre recommandée

::: steps
1. **Modifier avec l'éditeur**, faire ses modifications.
2. **Brouillon** de temps en temps (en plus de l'enregistrement automatique).
3. Vérifier en **aperçu mobile**.
4. Compléter l'onglet **Traduire**.
5. **Publier**, puis **Ouvrir** pour vérifier le résultat en ligne.
:::

## 10.9. L'onglet Import / export de pages {.page}

Cet onglet du groupe **Site public** garde l'**historique** de chaque page et fait passer des pages d'un site à l'autre. Les boutons [Exporter]{.ui} et [Importer]{.ui} de l'onglet Pages y mènent aussi.

![L'onglet Import / export de pages : une carte par page, avec son état.](img/tab-pages-io.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | L'entrée **Import / export de pages** du menu, entre Pages et Mentions légales. |
| 2 | [Actualiser]{.ui} : relit les pages et leurs versions. |
| 3 | [Importer un fichier…]{.ui} (§10.12). |
| 4 | [Exporter…]{.ui} (§10.11). |
| 5 | La version de ce site : « Ce site : v1.101.3 ». |
| 6 | La **zone de dépôt** : déposez un fichier de pages, ou cliquez pour en choisir un. |
| 7 | Une carte « À jour avec « … » » : la page en ligne est identique à cette version. |
| 8 | Une carte « Modifiée depuis « … » » : la page a changé depuis cette version. |
| 9 | Une carte « Page supprimée — restaurable ». |
:::

Une carte par page : l'**Accueil** et **À propos**, chaque page personnalisée du menu, et les pages supprimées dont l'historique a été gardé. Chaque carte donne le nom de la page, son nombre de versions (« Aucune version », « 1 version », « {n} versions ») et une pastille d'état.

### Les pastilles d'état

| Pastille | Ce qu'elle veut dire |
|---|---|
| À jour avec « {nom} » | Ce que voient les visiteurs est exactement cette version. |
| Modifiée depuis « {nom} » | La page a été modifiée après cette version : pensez à enregistrer son état. |
| Sans version | La page a un contenu, mais aucune version n'est gardée. |
| Page par défaut — rien d'enregistré | La page n'a encore aucun contenu propre et aucune version : Accueil ou À propos encore sur le modèle fourni, ou une page créée mais encore vide. |
| Page supprimée — restaurable | La page n'existe plus, son historique oui (§10.12). |
| Illisible | Le contenu de la page n'a pas pu être lu. |

::: note
**Un serveur trop ancien.** Si l'onglet affiche « Ce serveur ne connaît pas encore les versions de pages : mettez la plateforme à jour (onglet Mises à jour), puis rechargez cette page. », le code du serveur date d'avant la 1.87.0 : mettez à jour (chapitre 14).
:::

## 10.10. Les versions d'une page

Une **version** est une copie complète d'une page (texte publié, brouillon, titre), avec un nom et une note. Cliquez le nom d'une carte pour dérouler ses versions.

![Une carte ouverte : trois versions et le menu Autres actions.](img/pages-io-versions.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Le **nom** de la version et son **origine** : *automatique*, *importée*, *enregistrée* ou *copie*. Sur la capture, la version automatique s'appelle « Before activation » : le nom suit la langue du panneau qui a créé la copie (« Avant activation » depuis un panneau en français). |
| 2 | Les badges *active* (la dernière version mise en ligne avec [Activer]{.ui} ; [Activer en brouillon]{.ui} ne la change pas) et *sur le site* (identique à la page en ligne). |
| 3 | ✓ [Activer]{.ui} : met cette version en ligne. Les boutons de ligne sont des icônes ; leur nom s'affiche au survol. |
| 4 | [Modifier dans l'éditeur de page]{.ui}. |
| 5 | Le crayon : [Renommer]{.ui}. |
| 6 | La flèche : [Exporter cette version]{.ui}. |
| 7 | Le menu « … » [Autres actions]{.ui} : [Activer en brouillon]{.ui}, [Modifier la note]{.ui}, [Mettre à jour depuis la page en ligne]{.ui}, [Dupliquer]{.ui}, [Supprimer]{.ui}. |
| 8 | Les actions de la carte : [Enregistrer l'état actuel comme version]{.ui}, [Ouvrir dans l'éditeur]{.ui}, [Exporter la page]{.ui}, [Exporter avec toutes les versions]{.ui}, [Supprimer l'historique]{.ui}. |
:::

**Garder l'état actuel.** [Enregistrer l'état actuel comme version]{.ui} demande « Nom de cette version : » (par défaut « Enregistrée le {date} »). Faites-le avant une grosse modification : c'est votre point de retour.

**Activer ou activer en brouillon.**

- [Activer]{.ui} met la version **en ligne** : les visiteurs la voient tout de suite (« « {nom} » est maintenant en ligne. »).
- [Activer en brouillon]{.ui} la place seulement dans le **brouillon** de la page : les visiteurs ne voient rien changer ; vous la publiez ensuite depuis l'éditeur.
- Avant de changer la page, le serveur range la page en ligne comme version **automatique** nommée « Avant activation », sauf si elle est déjà identique à une version gardée. Le message ajoute alors « L'état précédent a été conservé comme version. ».

**Modifier une ancienne version.** [Modifier dans l'éditeur de page]{.ui} place la version dans le brouillon (l'état précédent est gardé de la même façon) et ouvre l'éditeur **dans un nouvel onglet**.

- Si le navigateur bloque ce nouvel onglet, autorisez les fenêtres contextuelles pour ce site.
- Ce nouvel onglet enregistre normalement ; un ancien onglet d'éditeur ouvert sur la même page lui cède la main sans rien enregistrer.

::: warning
**50 versions au plus par page.** Au-delà : « Cette page conserve déjà le nombre maximal de versions. Supprimez-en d'abord quelques-unes. ». Une activation qui doit garder une copie « Avant activation » est refusée de la même façon quand l'historique est plein. La version active ne se supprime pas : activez d'abord une autre version.
:::

- Un **nom** de version fait 120 caractères au plus, une **note** 2 000. <kbd>Entrée</kbd> valide un nom, <kbd>Échap</kbd> annule.
- Une version créée par une plateforme **plus récente** que ce site porte un ⚠ devant son numéro de version ; l'activer demande d'abord confirmation.
- [Supprimer l'historique]{.ui} efface toutes les versions de la page ; la page elle-même reste telle quelle.

## 10.11. Exporter des pages

::: steps
1. Cliquez [Exporter…]{.ui} : la fenêtre « Exporter des pages » s'ouvre.
2. Cochez les pages à emporter.
3. Cochez [Inclure toutes les versions de chaque page]{.ui} pour une sauvegarde complète ; sinon seul l'état actuel part.
4. Laissez cochée la case [Inclure les images de la médiathèque utilisées par ces pages]{.ui}, puis cliquez [Télécharger]{.ui}.
:::

Une seule page s'exporte aussi depuis sa carte ([Exporter la page]{.ui}, [Exporter avec toutes les versions]{.ui}) ou depuis une version ([Exporter cette version]{.ui}).

Le nom du fichier dit d'où il vient : `<site>_<pages>_<jjMMaaHHmm>.json`, à l'heure locale. Exemple : `bemine.be_about_1911261445.json` est la page `about` du site `bemine.be`, exportée le 19/11/2026 à 14 h 45. Plusieurs pages s'écrivent `home+about`, ou `5-pages` quand la liste serait trop longue.

- Les images de la médiathèque utilisées par les pages voyagent **dans le fichier**. Une image absente ou de plus de **8 Mo** est laissée de côté, avec un message qui la nomme.
- Un fichier où chaque page n'apparaît qu'une fois est au format `lumen-pages/1`, lisible par un site plus ancien ; dès qu'une page y figure avec plusieurs versions, c'est `lumen-pages/2`. Ce site lit les deux.

## 10.12. Importer des pages

Déposez le fichier sur la zone de dépôt, ou cliquez [Importer un fichier…]{.ui}. Un fichier de plus de **128 Mo** est refusé. Le fichier est d'abord **vérifié** : rien n'est écrit avant que vous cliquiez le bouton d'import.

**La vérification.** Chaque ligne a un niveau : **OK** (✓), **Avertissement** (⚠) ou **Erreur**. Elle contrôle la structure du fichier, son format, la version de la plateforme qui l'a créé, les éléments utilisés, les limites de taille, les images (8 Mo chacune au plus), les variables et les pages qui existent déjà. Les variables de marque (`{brand}`, `{brandShort}`, `{org}`, `{specimen}`) ne sont jamais signalées.

**Le verdict.**

- **Tout le fichier est refusé** (« Ce fichier ne peut pas être importé. Rien n'a été écrit. ») s'il vient d'une plateforme **plus récente** que ce site, s'il a un format plus récent, ou s'il est illisible. Mettez d'abord ce site à jour.
- **Une page seule est bloquée** si elle utilise un élément que ce site n'a pas, ou un format de page plus récent : « {n} version(s) ne peuvent pas être importées sur ce site ; les autres le peuvent. ».
- Sinon : « Le fichier peut être importé. {n} point(s) à vérifier. » ou « Toutes les vérifications sont passées : le fichier est compatible avec ce site. ».

**Choisir, version par version.** Sous **Ce qui sera importé**, chaque version a sa case, sa **Page de destination** et son **Action** :

| Page de destination | Actions possibles |
|---|---|
| Une page qui existe | « Ajouter seulement comme version (la page en ligne n'est pas touchée) », **le choix par défaut** ; ou « Remplacer la page en ligne (l'état actuel est conservé) » |
| Une page nouvelle | « Créer la page et mettre cette version en ligne » ; ou « Ajouter seulement comme version (la page en ligne n'est pas touchée) » |

En bas, choisissez [Mettre la version importée en ligne maintenant]{.ui} ou [La mettre seulement dans le brouillon (les visiteurs continuent de voir la version actuelle)]{.ui}. Avec le brouillon, les libellés deviennent « Créer la page avec cette version comme brouillon » et « Remplacer le brouillon (…) ».

![Un fichier vérifié : un avertissement, le verdict, puis ce qui sera importé.](img/pages-io-import.png){.shot width=70%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | La liste **Vérification** : un contrôle par ligne. |
| 2 | Une ligne **Avertissement** (ici, des images absentes du fichier). |
| 3 | Le **verdict**, en tête du panneau. |
| 4 | La case « Importer « … » » d'une version. |
| 5 | Le champ **Page de destination** : importer sous un autre nom. |
| 6 | Le choix **Action** : ici les deux choix d'une page qui existe ; par défaut « Ajouter seulement comme version (la page en ligne n'est pas touchée) ». |
| 7 | Mettre en ligne maintenant, ou seulement dans le brouillon. |
| 8 | [Importer {n} version(s)]{.ui}. |
:::

::: steps
1. Lisez la vérification et le verdict.
2. Décochez ce que vous ne voulez pas, changez la destination ou l'action si besoin.
3. Cliquez [Importer {n} version(s)]{.ui}. Si une page doit être remplacée, une confirmation rappelle que ce qu'elle affiche est gardé dans son historique.
4. Lisez le **Résultat de l'import** : une ligne par version, puis un message récapitulatif.
:::

::: remember
**Un import ne détruit rien.** Une page remplacée garde ce qu'elle affichait comme version automatique « Avant l'import », que vous pouvez réactiver à tout moment (§10.10).
:::

- Une **page nouvelle** est ajoutée au menu ; elle n'y apparaît qu'une fois publiée. Si le menu ne peut pas être mis à jour, le résultat le dit : ajoutez-la depuis **Identité › Navigation**.
- Une variable déjà définie sur ce site garde **la valeur de ce site** ; une variable inconnue s'affichera telle quelle.
- Une image déjà présente à l'identique est réutilisée, pas copiée une seconde fois.

### Restaurer une page supprimée

Une page supprimée dans l'onglet Pages garde son historique. Sa carte porte la pastille « Page supprimée — restaurable » et la phrase « Cette page n'existe plus sur le site ; son historique a été conservé. Activez une version pour la ramener. ».

- Cliquez [Restaurer la page]{.ui} : la version active (à défaut, la première de la liste) revient en ligne, et la page retrouve sa place dans le menu.
- Ou activez une autre de ses versions (§10.10).
- [Supprimer l'historique]{.ui} d'une page supprimée la fait disparaître **pour de bon** : la confirmation le rappelle.

# 11. Mentions légales

![L'onglet Mentions légales.](img/tab-legal.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Le sélecteur **Langue**. |
| 2 | [Ajouter une section]{.ui} : un **titre** et un **texte**. |
| 3 | [Enregistrer]{.ui} : publie. |
| 4 | [Réinitialiser]{.ui}. |
:::

Un éditeur simple, à mise en page fixe, pour le texte légal. Les sections s'affichent dans l'ordre où vous les créez ; chacune a un « Titre de section », un « Texte… » et un bouton [Supprimer]{.ui}. Sans section : « Aucune section. Ajoutez-en une. ». Résultat : « Mentions légales enregistrées. ». <kbd>Ctrl</kbd> + <kbd>S</kbd> enregistre. [Enregistrer]{.ui} s'active dès qu'une section est ajoutée, modifiée ou supprimée, et reste actif jusqu'à l'enregistrement, même si vous changez de langue d'édition.

**Ce que voit une installation neuve.** Aucune section n'est enregistrée au départ : l'onglet et la page publique affichent alors les **six modèles neutres** fournis avec la plateforme (Éditeur du site, Protection des données & vie privée, Cookies & stockage local, Propriété intellectuelle, Avertissement & responsabilité, Contact). Ils contiennent des **[crochets]** à remplacer, et ne sont pas des conseils juridiques. Dès que vous enregistrez, vos sections remplacent les modèles ; [Réinitialiser]{.ui} les rétablit.

**Sections habituelles :** éditeur du site, hébergeur, propriété intellectuelle, données personnelles, contact.

::: warning
**Deux choses à ne pas oublier.** (1) La case « Afficher « Mentions légales » » (**Identité › Navigation**) ne contrôle que le **lien du pied de page** : la page `legal.html` reste accessible à son adresse. Sur une installation neuve la case est **cochée** par défaut, donc le lien apparaît. (2) Le contenu juridique dépend de votre pays et de votre institution : rapprochez-vous du service compétent plutôt que de recopier un modèle trouvé en ligne.
:::

# 12. Plugins — les fonctions du visualiseur

::: chapter-intro
- Presque tout ce qu'un visiteur peut faire est fourni par un **plugin**, un petit module indépendant.
- **Par défaut, un plugin n'a pas le droit de s'exécuter** : c'est vous qui l'autorisez.
- Tout se passe dans **un seul onglet** : la liste, la page de chaque plugin et la vue **Marketplace** (chapitre 13).
:::

C'est le chapitre le plus technique, mais aussi celui qui donne le plus de contrôle. Prenez le temps de lire §12.1 : le reste en découle.

## 12.1. Qu'est-ce qu'un plugin, ici ?

::: analogy
**Un établi et ses outils.** Le visualiseur est un établi minimal. Mesurer une distance, prendre une capture, régler un histogramme, choisir un mode de rendu : chaque fonction est **un outil rangé sur l'établi**. Vous décidez lesquels sont posés dessus.
:::

Chaque plugin occupe l'un des **quatre emplacements** :

| Emplacement | Où ça apparaît pour le visiteur | Exemples |
|---|---|---|
| **Outils** (barre d'outils) | Les boutons en haut du visualiseur | Mesure de distance, capture d'écran, mode présentation, graphiques |
| **Canaux** (par canal) | Les réglages sous chaque canal de fluorescence | Histogramme, flou gaussien |
| **Modes de rendu** (shaders) | Le menu déroulant qui choisit comment le volume est dessiné | Fluorescence (type Imaris), Fluorescence naturelle (profondeur), Structure (DVR) |
| **Vues du Studio** | Une vue de plus dans le Studio de figure, à côté de la vue Simple | Advanced Studio (la vue [Avancé]{.ui}) |

## 12.2. L'écran

![Le haut de l'onglet Plugins : les deux boutons, puis une ligne par plugin.](img/tab-plugins.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | [Marketplace]{.ui} : ouvre la vue où l'on installe de nouveaux plugins (chapitre 13). |
| 2 | [Télécharger un plugin custom]{.ui} : **envoie** un plugin en `.zip` depuis votre ordinateur (§12.10). |
| 3 | Une **carte par emplacement**, avec son compteur `actifs / total`. |
| 4 | Le **logo**, le **nom** et le **niveau de confiance** (§12.4). |
| 5 | Version · auteur · dossier · **empreinte** du code, puis la **description** en deux lignes. |
| 6 | L'**interrupteur** actif / inactif. |
| 7 | [Révoquer]{.ui} : retire l'autorisation (§12.5). Absent sur un plugin `intégré` ou `dev`. |
:::

Les quatre cartes : « Outils (barre d'outils) », « Canaux (par-canal) », « Modes de rendu (shaders) », « Vues du Studio ». **Cliquez une ligne** pour ouvrir la page du plugin (§12.9).

Liste vide : « Aucun plugin installé — Les plugins s'installent à la demande depuis la marketplace. » : cliquez [Marketplace]{.ui}, en haut. Si la liste ne charge pas : « Impossible de charger la liste des plugins. » et [Réessayer]{.ui}.

## 12.3. Activer ou désactiver un plugin

Basculez l'interrupteur. Le changement est enregistré immédiatement et prend effet **au prochain chargement du visualiseur** : demandez à un visiteur de recharger sa page, ou rechargez l'aperçu de l'onglet Datasets. Désactiver ne supprime rien : vous pouvez réactiver à tout moment.

::: warning
**L'interrupteur n'est pas toujours là.** Un plugin **non fiable** n'en a pas : il faut d'abord l'approuver (§12.5). Un plugin **protégé** (le dernier mode de rendu actif) ou **incompatible** en a un, grisé.
:::

::: note
**Une seule protection** : il doit toujours rester **au moins un mode de rendu actif**. Si vous essayez de désactiver le dernier : « Au moins un mode de rendu doit rester actif. ».
:::

**Une opération à la fois.** Tant qu'une installation, une mise à jour ou une désinstallation de plugin tourne (dans Plugins, sa vue Marketplace ou Mises à jour), une seconde est refusée : « Une opération sur les plugins est déjà en cours. ». Attendez la fin de la première.

## 12.4. Les niveaux de confiance — pourquoi ils existent

Un plugin est du **vrai code** qui s'exécute dans le navigateur des visiteurs. Un plugin malveillant pourrait afficher n'importe quoi. La plateforme part donc du principe inverse de l'habitude : **par défaut, un plugin n'a pas le droit de s'exécuter**. Chaque plugin porte une étiquette :

| Étiquette | Signification | Ce que ça implique |
|---|---|---|
| **`intégré`** | Le contenu des fichiers correspond exactement à celui de la version officielle publiée (manifeste de la release) | De confiance. Rien à faire. |
| **`approuvé`** | Vous l'avez autorisé à s'exécuter dans la page | De confiance parce que **vous** l'avez décidé. |
| **`sandbox`** | Autorisé, mais **enfermé dans un bac à sable** : isolé du reste de la page et du panneau | Le mode le plus sûr. |
| **`dev`** | Plugin local d'une machine de développement lancée avec le drapeau `--dev-trust-local` | N'existe pas sur un site en production. Sans ce drapeau, un clone n'a **aucun** plugin local de confiance. |
| **`non fiable`** | **Refusé** : le plugin n'est pas chargé du tout | Voir §12.5. |
| **`protégé`** | Le dernier mode de rendu actif | L'interrupteur est grisé. |
| **`incompatible`** | Il demande une autre version de la plateforme | Grisé ; voir chapitre 14. |
| **`màj disponible`** | Une version plus récente et compatible existe | Voir §12.6. |
| **`non supporté (forcé)`** | Conçu pour une autre édition de la plateforme, vous avez choisi de l'exécuter quand même | Voir §14.7. |

**L'empreinte** (le code du type `#06c7945439b8`, sous chaque nom) signe le contenu exact des fichiers. Votre autorisation est **liée à cette empreinte précise** : si quelqu'un modifie un caractère du plugin, l'empreinte change, l'autorisation devient caduque et le plugin repasse en **non fiable**. Un plugin approuvé ne peut donc pas être remplacé en douce.

## 12.5. Approuver un plugin non fiable

Vous verrez ce cas pour tout plugin qui ne vient pas de la marketplace officielle :

- un plugin que vous avez **envoyé en `.zip`** (§12.10) ;
- un plugin d'une **marketplace ajoutée** par vous (§13.5) ;
- un plugin **déposé sur le serveur** par FTP ;
- un plugin déjà approuvé dont **un fichier a changé**.

![Un plugin non approuvé.](img/plugins-untrusted.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | L'étiquette rouge **non fiable** : le plugin n'est pas chargé. |
| 2 | [Approuver (bac à sable)]{.ui} : le plugin tourne isolé. **Choix recommandé.** |
| 3 | [Approuver (in-page)]{.ui} : le plugin tourne avec les pleins pouvoirs de la page. |
:::

::: steps
1. Cliquez l'un des deux boutons.
2. Une fenêtre récapitule ce que vous approuvez : **empreinte** du code et **capacités** accordées.
3. Le panneau demande de **retaper votre mot de passe** : « Confirmez votre mot de passe administrateur pour approuver : ».
4. « Plugin approuvé ✓ (rechargez le viewer) » : actif au prochain chargement.
:::

::: why
**Pourquoi redemander le mot de passe ?** Approuver est la seule action qui autorise du code extérieur à s'exécuter. Même si quelqu'un s'asseyait devant votre écran ouvert, il ne pourrait pas approuver sans votre mot de passe.
:::

::: warning
**« In-page » plutôt que « bac à sable » ?** Presque jamais, sauf si vous avez lu le code ou s'il vient d'une personne de confiance. Les plugins de **canal** et de **mode de rendu** ne peuvent techniquement pas être mis en bac à sable : ils dialoguent directement avec la carte graphique. Les **vues du Studio** (Advanced Studio) non plus : elles s'exécutent toujours dans la page.
:::

Messages : « Mot de passe incorrect. », « Le contenu du plugin a changé — rechargez la liste et revérifiez. » (l'empreinte a bougé entre-temps), « Approbation révoquée ✓ » après [Révoquer]{.ui}.

Si le serveur ne peut pas écrire son registre d'autorisations : « L'approbation du plugin n'a pas pu être enregistrée. Vérifiez que le serveur peut écrire dans son dossier de données, puis réessayez. ». Rien n'est approuvé ; essayez **Sécurité › [Réparer les permissions]{.ui}** (§16.3), puis recommencez.

## 12.6. Mettre à jour un plugin

![La mise à jour depuis l'onglet Plugins, avec les nouveautés dépliées.](img/plugins-update.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Le **bandeau** compte les plugins concernés. |
| 2 | [Tout mettre à jour]{.ui} : à partir de deux plugins ; **un seul mot de passe** pour le lot. |
| 3 | La ligne : étiquette **màj disponible**, trajet `v1.0.0 → v1.1.0`, [Mettre à jour]{.ui}. |
| 4 | **Nouveautés (n)** : ce qu'apporte chaque version entre la vôtre et la dernière. |
:::

**Lisez les Nouveautés avant de cliquer** : une version par ligne repliable, la plus récente ouverte. Le même bloc existe dans la marketplace et dans **Mises à jour**. Les notes des plugins sont en anglais.

- Le bouton n'apparaît que si **une version plus récente existe ET qu'elle se déclare compatible** avec votre plateforme. Sinon : « Nécessite une plateforme plus récente » ; mettez d'abord la plateforme à jour (chapitre 14).
- La copie qui fonctionne est **mise de côté, pas supprimée** : si quoi que ce soit échoue ensuite, elle est remise en place.
- C'est aussi le cas quand l'autorisation de la nouvelle version ne peut pas être enregistrée : l'ancienne revient et la mise à jour est signalée en échec.

::: note
**Un plugin n'est mis à jour que depuis sa source d'origine.** Un plugin de la marketplace officielle revient approuvé. Un plugin d'une marketplace tierce revient **non fiable** : son contenu a changé, approuvez-le de nouveau (§12.5). Un plugin envoyé en `.zip` se met à jour en envoyant le nouveau fichier.
:::

Un lot [Tout mettre à jour]{.ui} s'arrête avec une phrase claire après un mot de passe erroné, un blocage pour essais répétés ou un catalogue refusé (§13.1).

## 12.7. Dans un panneau, une vue divisée, l'aperçu

Un plugin doit déclarer qu'il sait **être piloté de l'extérieur** pour se charger quand la page est **embarquée** : aperçu de l'onglet Datasets, panneaux de la page *Comparer*, volets de la vue divisée. Sinon il n'est chargé que sur la page complète.

Les onze plugins **« page seulement »** — Presentation Mode, Download Center, Decompose by Channel, Screenshot, Screenshot (sandboxed), Chunk Debug, Split View, Figure Panel Builder, Tracking Charts, Cell Distance, Advanced Studio — n'apparaissent donc pas dans l'aperçu. **Ce n'est pas un bug.**

**Graphs** fait l'inverse : il se charge sur la page complète, dans l'aperçu, dans chaque panneau de *Comparer* **et sur la page Comparer elle-même**, où il ouvre un tiroir sous les panneaux qui superpose les données de tous les jeux affichés.

Un plugin peut aussi être **limité à des types** de données : les cinq plugins 2D ne se chargent que sur une photographie ; les cinq plugins de suivi, uniquement sur un dataset Live qui possède un suivi ; Advanced Studio, uniquement sur un volume 3D ou Live.

## 12.8. Les 30 plugins du catalogue

Le catalogue en compte **30** : 24 outils, 2 réglages de canaux, 3 modes de rendu et 1 vue du Studio. Une installation neuve n'en contient **aucun** : ils s'installent à la demande, par l'assistant (étape 5) ou par la vue Marketplace. L'assistant coche d'office les **23** plugins marqués « recommandés » ; les **7** autres (Calibrated Grid, Chunk Debug, Display Adjustments, Figure Panel Builder, Orientation 2D, Screenshot (sandboxed), Split View) se cochent à la main.

**Modes de rendu**

| Plugin | Ce que ça fait pour le visiteur |
|---|---|
| **Fluorescence (type Imaris)** | Le rendu par défaut : chaque canal émet sa couleur, comme sur un microscope à fluorescence |
| **Fluorescence naturelle (profondeur)** | Chaque fluorophore brille de sa couleur ; les structures denses masquent ce qui est derrière |
| **Structure (DVR)** | Rendu volumique avec profondeur et ombrage, qui fait ressortir les formes |

**Canaux**

| Plugin | Ce que ça fait |
|---|---|
| **Histogram Controls** | L'histogramme d'intensité et les curseurs min / max / gamma |
| **Gaussian Filter** | Un curseur de flou pour lisser le bruit d'un canal |

**Outils (volumes et séries temporelles)**

| Plugin | Ce que ça fait |
|---|---|
| **Measure Distance** | Cliquer deux points pour obtenir la distance réelle en µm |
| **Slice through Volume** | Une coupe plane orientable à travers le volume |
| **Z-Stack Browser** | Parcourir les coupes : ouverture à plat animée, cran 3D, rognage haut / bas, barre d'épaisseur réglable, curseur « Rotation » |
| **Decompose by Channel** | Afficher les canaux côte à côte |
| **Download Center** | Récupérer les fichiers du dossier `download/` et le CSV des mesures |
| **Screenshot** | Capturer la vue 3D en PNG |
| **Screenshot (sandboxed)** | La même capture, en bac à sable : l'exemple de plugin isolé |
| **Presentation Mode** | Plein écran sans interface, pour projeter |
| **Orientation Axes** | Le repère rouge / vert / bleu 1-2, renommables (§3.8) |
| **Toggle Grid**, **Toggle Axes**, **Hide / Show 3D Volume** | Afficher ou masquer la grille, les axes, le volume |
| **Chunk Debug** | Diagnostic technique. **Peut être désactivé sans risque** en production |

**Outil commun aux volumes, aux séries et aux photographies**

| Plugin | Ce que ça fait |
|---|---|
| **Graphs** (bouton [Graphiques]{.ui} pour le visiteur) | Des graphiques en direct des données affichées : profils d'intensité, histogrammes, colocalisation, mesures du suivi cellulaire. Export PNG et CSV. Fonctionne aussi dans *Comparer*, une couleur par jeu de données |

**Outils des photographies 2D**

| Plugin | Ce que ça fait |
|---|---|
| **Calibrated Grid** | Une grille calibrée en µm ou mm sur la photographie |
| **Display Adjustments** | Luminosité, contraste, gamma (affichage seulement) |
| **Orientation 2D** | Rotation et miroir de la photographie |
| **Split View** | Deux vues côte à côte |
| **Figure Panel Builder** | Composer plusieurs photographies en une figure à l'échelle commune |

**Outils du suivi cellulaire (séries Live avec suivi)**

| Plugin | Ce que ça fait |
|---|---|
| **Tracking Trails** | Les trajectoires sur le volume |
| **Tracking Surface** | La surface de l'embryon dans le volume |
| **Cell Inspector** | Métriques, lignée, voisins d'une cellule |
| **Tracking Charts** | Graphiques de population, vitesse, mitoses |
| **Cell Distance** | Distances entre cellules |

**Vues du Studio**

| Plugin | Ce que ça fait |
|---|---|
| **Advanced Studio** | Un éditeur de type ImageJ / Fiji pour la figure du Studio (la vue [Avancé]{.ui}) : piles, mesures, filtres, macros. Demande la plateforme **1.88.0 ou plus** ; seulement sur un volume 3D ou Live, en page complète |

::: note
**Slice through Volume** et **Z-Stack Browser** sont **exclusifs** : ouvrir l'un ferme l'autre.
:::

::: note
**Advanced Studio ne pèse rien au chargement de la page.** Ses fichiers ne sont demandés que la première fois qu'un visiteur ouvre le Studio. Il travaille sur une **copie** dans le navigateur du visiteur : les données du serveur ne sont jamais modifiées. Il lit le **TIFF d'origine** d'un jeu de données quand son dossier `download/` en contient un (§15.3). Son mode d'emploi est dans la documentation complète, chapitres 13A et 13B.
:::

## 12.9. La page d'un plugin {.page}

Cliquez un plugin de la liste : sa page dit tout ce que le panneau sait de lui.

![La page d'un plugin installé (Graphs).](img/plugin-page.png){.shot width=80%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | [Retour aux plugins]{.ui}. |
| 2 | Le logo, le nom, la version, l'auteur, l'emplacement et les étiquettes. |
| 3 | Les **actions** : interrupteur, [Révoquer]{.ui} (ou les deux boutons d'approbation), [Désinstaller]{.ui}. |
| 4 | **Description** : ce que fait le plugin, comment s'en servir, avec des images légendées. |
| 5 | La **fiche d'identité** (tableau ci-dessous). |
| 6 | **Notes de version** : une entrée repliable par version, avec sa date. |
:::

| Champ de la fiche | Ce qu'il dit |
|---|---|
| **Version**, **Publiée le**, **Installé le** | La version en place, sa date de publication, la date d'installation |
| **Auteur**, **Emplacement** | Qui l'a écrit, et où il apparaît (§12.1) |
| **Source** | « Marketplace officiel », « Marketplace « … » », « Plugin personnalisé (envoyé en .zip) » ou « Déposé à la main sur le serveur » |
| **Compatibilité** | Les versions de la plateforme acceptées, et `compatible` ou la raison du refus |
| **Types de données**, **Contextes** | Sur quels jeux de données et dans quelles pages il se charge (§12.7) |
| **Exécution** | « Bac à sable (isolé) », « In-page (confiance totale) » ou « Pas encore approuvé : ne s'exécute pas » |
| **Capacités** | Ce qu'un plugin en bac à sable demande à pouvoir faire |
| **Empreinte** | La signature de son contenu exact (§12.4) |

Un champ sans information n'est pas affiché. Les descriptions et les notes sont écrites par l'auteur du plugin, en anglais pour ceux du projet.

### Désinstaller

[Désinstaller]{.ui} se trouve **sur la page du plugin**. Le panneau demande « Désinstaller « {nom} » ? Son dossier est supprimé du serveur. », puis confirme : « Plugin désinstallé. ». Vous pourrez le réinstaller ensuite.

- **Un seul refus** : le **dernier mode de rendu** (« Impossible : dernier mode de rendu. »).
- Un plugin `intégré` n'a pas ce bouton.
- Si le serveur ne parvient pas à retirer le dossier (droits d'accès) : « Échec de la désinstallation. ». Lancez **Sécurité › [Réparer les permissions]{.ui}** (§16.3), puis recommencez.

## 12.10. Ajouter un plugin personnalisé (.zip)

Un collègue vous a donné un plugin en `.zip` ? Plus besoin de FTP : envoyez-le depuis l'onglet.

::: steps
1. Cliquez [Télécharger un plugin custom]{.ui} et choisissez le fichier `.zip` (il contient `plugin.json` à sa racine).
2. Le serveur vérifie l'archive, puis : « Plugin « {nom} » v{version} ajouté. Approuvez-le dans la liste pour l'activer. ».
3. Le plugin est là, mais **non fiable** : il ne s'exécute pas.
4. Vérifiez son origine, puis approuvez-le (§12.5).
:::

::: warning
**Malgré son nom, ce bouton n'enregistre rien sur votre ordinateur** : il *envoie* un fichier vers le site.
:::

**Le plugin existe déjà ?** Le panneau demande : « « {chemin} » est déjà installé (v1.0.0). Le remplacer par la v1.1.0 ? Le nouveau contenu devra être approuvé de nouveau. ». Si le remplacement échoue, l'ancienne copie est remise en place.

| Refus | Ce que ça veut dire |
|---|---|
| « Ce fichier n'est pas une archive .zip valide. » · « Le fichier est vide. » | Le fichier est abîmé, ou n'est pas un `.zip`. |
| « Ce fichier est trop volumineux (… Mo au plus). » | La limite est de **8 Mo**, ou moins si l'hébergeur accepte moins par requête. |
| « Le paquet est refusé : … » | L'archive contient un fichier interdit (un script serveur, un fichier caché, un chemin qui sort du dossier) ou un `plugin.json` incorrect. |
| « Emplacement de plugin non pris en charge… » | Le plugin vise un emplacement que votre version ne connaît pas. |
| « Ce plugin est livré avec la plateforme : il ne peut pas être remplacé par un fichier. » | Un plugin `intégré` ne se remplace pas ainsi. |

# 13. Marketplace — installer de nouveaux plugins

::: chapter-intro
- La **Marketplace** est une vue de l'onglet **Plugins** : elle fonctionne comme un **magasin d'applications**.
- Un plugin officiel : un clic + votre **mot de passe**, et il est vérifié, installé et **approuvé**.
- Vous pouvez **ajouter d'autres marketplaces** ; leurs plugins ne sont **jamais** approuvés à votre place.
:::

Pour l'ouvrir : onglet **Plugins**, bouton [Marketplace]{.ui}. [Retour aux plugins]{.ui} ramène à la liste.

![La vue Marketplace : les sources, les filtres et une carte par plugin.](img/plugin-market.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Les **sources** : [Officiel]{.ui}, puis les marketplaces que vous avez ajoutées. |
| 2 | [Ajouter une marketplace]{.ui} (§13.5). |
| 3 | L'étiquette **signature vérifiée** (ou **non signé**) de la source choisie. |
| 4 | La **recherche** et les filtres par emplacement. |
| 5 | Une **carte** : logo, nom, version, auteur, date de publication, description. |
| 6 | Les **étiquettes** de la carte (§13.3). |
| 7 | Son état ou son bouton : [Installer]{.ui}, [Mettre à jour]{.ui}, ou « Installé ». |
:::

Les plugins sont rangés par emplacement : outils, canaux, modes de rendu, vues du Studio. **Cliquez une carte** pour ouvrir la page du plugin (§13.4). [Actualiser]{.ui} relit le catalogue.

## 13.1. Installer un plugin

::: steps
1. Trouvez la carte du plugin (recherche ou filtres).
2. Cliquez [Installer]{.ui}.
3. « Installer ce plugin ? Confirmez avec votre mot de passe administrateur : ».
4. « Installation en cours (téléchargement + vérification)… » puis « Plugin installé et approuvé ✓ ».
:::

Le serveur contrôle que le fichier correspond **au bit près** à ce que le catalogue annonce. Au moindre écart, l'installation est **annulée** : « Échec de la mise à jour (vérification échouée). » (le message est le même pour une installation).

| Refus | Ce que ça veut dire |
|---|---|
| « Mot de passe incorrect. » · « Déjà installé. » | Recommencez, ou rien à faire. |
| « Le serveur exécute encore le code de la version … alors que ses fichiers sont en version …. Redémarrez-le, ou demandez à l'hébergeur de vider l'opcache, avant d'installer des plugins. » | Le serveur tourne sur un code plus ancien que ses fichiers : rien n'est installé tant que ce n'est pas réglé. Voir §14.6. |
| « Ce plugin cible l'emplacement « … », que cette plateforme ne gère pas. » | Votre version ne connaît pas cet emplacement ; le bouton est normalement déjà grisé. Mettez la plateforme à jour (chapitre 14). |
| « L'approbation du plugin n'a pas pu être enregistrée… » | Le plugin n'a pas pu être approuvé : voir §12.5. |
| « Ce plugin a été installé depuis une autre source : désinstallez-le d'abord. » | Une copie venue d'ailleurs est en place (§12.9 pour la désinstaller). |
| « Une opération sur les plugins est déjà en cours. » | Une autre installation ou mise à jour tourne : attendez sa fin. |

::: why
**Catalogue plus ancien refusé (anti-retour-arrière).** Chaque catalogue signé porte un **numéro de série croissant**. Le serveur refuse un catalogue plus ancien qu'un catalogue déjà accepté : « Catalogue refusé : il est plus ancien (n° … ) qu'un catalogue déjà accepté par ce serveur (n° … ). Il pourrait réinstaller des versions de plugins corrigées depuis. ». Il n'y a **rien à faire** de votre côté, et ce message ne se contourne pas.
:::

## 13.2. Mettre à jour, désinstaller

- **Mettre à jour** : la carte d'un plugin installé montre [Mettre à jour]{.ui} dès qu'une version plus récente **et** compatible existe. Pour tout faire d'un coup, utilisez [Tout mettre à jour]{.ui} dans la liste des plugins (§12.6).
- **Désinstaller** : ce n'est plus ici, mais sur la page du plugin, dans la liste des plugins installés (§12.9).

## 13.3. Les étiquettes des cartes

| Étiquette | Signification |
|---|---|
| **`bac à sable`** | Affichée sur **tous** les plugins de la barre d'outils. La façon dont un plugin tourne réellement se lit sur sa page, ligne **Exécution** (§12.9) : Screenshot (sandboxed) tourne isolé ; les autres, Graphs compris, s'exécutent dans la page. |
| **`confiance totale`** | Le plugin s'exécute dans la page, avec tous ses droits : inévitable pour les modes de rendu et les canaux, qui pilotent la carte graphique, et pour les vues du Studio. |
| **`compatible`** | La version proposée fonctionne avec votre plateforme. |
| **`incompatible`** | La version proposée demande une autre version, ou une autre édition, de la plateforme. |
| **`Installé`** | Déjà en place, à la dernière version. |
| **`installé depuis une autre source`** | Une copie venue d'une autre marketplace, ou d'un `.zip`, est en place. |

::: note
**Un plugin installé peut porter `incompatible`** : c'est sa **prochaine** version qui attend une plateforme plus récente (« Nécessite une plateforme plus récente »). Celle qui tourne chez vous continue de fonctionner.
:::

Messages possibles : « Impossible de charger le catalogue. Réessayez. », « Catalogue indisponible : … » avec la raison, « Aucun plugin dans cette marketplace. », « Aucun plugin ne correspond à cette recherche. ».

## 13.4. La page d'un plugin, avant de l'installer

![La page d'un plugin dans la marketplace.](img/plugin-market-page.png){.shot width=80%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | [Retour à la marketplace]{.ui}. |
| 2 | L'**image** choisie, et les vignettes des autres. |
| 3 | [Installer]{.ui}, [Mettre à jour]{.ui} ou « Installé ». |
| 4 | La **fiche** : version, date, auteur, emplacement, compatibilité, source. |
| 5 | **Description** : des rubriques courtes et illustrées. |
| 6 | **Historique des versions** : ce que chaque version a changé. |
:::

Si le plugin est installé et qu'une version plus récente existe, un bloc **Nouveautés** s'ajoute : seulement les versions que vous n'avez pas encore.

## 13.5. Ajouter une autre marketplace

Un autre laboratoire peut publier son propre catalogue de plugins. Ajoutez son adresse : ses plugins apparaissent à côté des officiels.

![Le formulaire « Ajouter une marketplace ».](img/plugin-market-add.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | **Adresse du catalogue** : elle commence par `https://`. |
| 2 | **Nom** (facultatif) : celui affiché dans la liste des sources. |
| 3 | **Clé publique Ed25519** (facultatif) : à remplir si l'auteur signe son catalogue et vous donne sa clé. |
| 4 | [Ajouter]{.ui} : demande votre mot de passe. |
:::

::: steps
1. Cliquez [Ajouter une marketplace]{.ui}, collez l'adresse, puis [Ajouter]{.ui}.
2. Tapez votre mot de passe. Le catalogue est lu et vérifié **avant** d'être gardé.
3. « Marketplace « {nom} » ajoutée ({n} plugin(s)). » : elle devient la source affichée.
4. Installez un plugin : il arrive **inactif**.
5. Le panneau vous ramène à la liste : approuvez-le à la main (§12.5).
:::

::: warning
**Le panneau n'approuve jamais un plugin tiers à votre place.** Il vérifie que le fichier est bien celui que le catalogue annonce, pas que son code est inoffensif. N'ajoutez que la marketplace d'une personne de confiance, et préférez [Approuver (bac à sable)]{.ui}.
:::

- **Avec une clé**, la signature du catalogue est exigée à chaque lecture. **Sans clé**, il porte l'étiquette **non signé** : « Ce catalogue n'est pas signé : son contenu n'est pas garanti. ».
- Un plugin garde la mémoire de sa source et **ne se met à jour que depuis elle**.
- [Retirer cette marketplace]{.ui} l'enlève de la liste ; « Les plugins déjà installés restent en place. ».
- La liste (20 marketplaces au plus) est conservée par les mises à jour de la plateforme.

| Refus | Ce que ça veut dire |
|---|---|
| « L'adresse doit commencer par https://. » | Une adresse `http://` n'est pas acceptée. |
| « Cette adresse mène au réseau de ce serveur, pas à un site public : elle est refusée. » | Un catalogue sur votre réseau interne demande un réglage du serveur (variable `LUMEN_MARKETPLACE_ALLOW_PRIVATE=1`). |
| « Le serveur a répondu par une erreur (…) (les redirections ne sont pas suivies). » | Donnez l'adresse finale du fichier, pas un raccourci. |
| « Ce fichier n'est pas un catalogue de plugins. » | L'adresse mène à une page, pas au fichier du catalogue. |
| « La signature du catalogue ne correspond pas à la clé donnée. » | Vérifiez la clé auprès de l'auteur. |
| « Ce catalogue ne donne pas l'empreinte du paquet : installation refusée. » | Le catalogue est incomplet : signalez-le à son auteur. |

# 14. Mises à jour — faire évoluer le site

::: chapter-intro
- Cet onglet met à jour **le logiciel** : la plateforme, les plugins, et vous signale le **pack Pipeline**.
- Avant l'installation, un **rapport de vérification** dit ce qui sera touché.
- Une version qui ne démarre pas est **remplacée automatiquement** par l'ancienne.
- Le site suit une **source** : le dépôt officiel, ou un *fork* que vous choisissez (§14.7).
:::

::: warning
**Ne confondez pas** avec l'onglet [Mises à jour des données]{.ui} (chapitre 5), qui met à niveau le **format** de vos jeux de données.
:::

![L'onglet Mises à jour (site à jour).](img/tab-updates.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | [Vérifier]{.ui} : relance tous les contrôles. |
| 2 | **Versions installées** : Plateforme Web et Pipeline de préprocessing. |
| 3 | **Source des mises à jour** : d'où viennent les versions (§14.7). |
| 4 | **Mise à jour GitHub** : « Vous êtes à jour. » ou « Mise à jour disponible : vX ». |
| 5 | **Mises à jour des plugins**. |
| 6 | **Pack de traitement** : le pack Pipeline est-il à jour ? |
:::

Deux numéros de version sont affichés, deux composants indépendants : **Plateforme Web** (le site : **c'est celui qui compte**) et **Pipeline de préprocessing** (l'outil du chapitre 15, qui évolue à son rythme). Une valeur inconnue n'est pas affichée. Sur un fork, la version porte son nom (`1.101.3-fork_monlab`) et l'**Édition installée** s'ajoute.

## 14.1. Lancer une mise à jour de la plateforme

Quand une nouvelle version existe, ses **notes de version** s'affichent. Lisez-les : elles décrivent ce qui change.

![Une mise à jour disponible : les notes de chaque version sautée (exemple : un site resté en 1.100.0).](img/updates-release-notes.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Une **pastille par version** apportée ; la dernière est marquée « sera installée ». |
| 2 | Les notes de la version choisie, en **arbre repliable** (ADDED, OPTIMIZED, FIXED, CHANGED). |
| 3 | [Afficher les détails]{.ui} / [Titres seulement]{.ui}. |
| 4 | [Ouvrir dans une page]{.ui} : la page *Notes de version* (§14.3). |
| 5 | [Mettre à jour maintenant]{.ui}. |
:::

Si votre site a **sauté plusieurs versions**, chacune a sa pastille (« 4 nouvelles versions ») : vous lisez ce que **chaque** version apporte, pas seulement la dernière. Les notes sont en **anglais** depuis la 1.55.0 (les plus anciennes sont en français).

::: steps
1. Cliquez [Mettre à jour maintenant]{.ui}.
2. Le **rapport de vérification** apparaît (ci-dessous).
3. Cliquez [Confirmer la mise à jour]{.ui}.
4. Laissez faire : une barre d'étapes défile.
:::

![Le rapport de vérification avant installation.](img/updates-preflight.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Le **rapport** : plugins compatibles avec la nouvelle version, plugins mis en quarantaine, blocage éventuel. |
| 2 | [Confirmer la mise à jour]{.ui} : n'apparaît pas si quelque chose **bloque**. |
| 3 | [Annuler]{.ui}. |
:::

Le rapport indique, **avant** que rien ne soit installé : combien de plugins resteront compatibles ; lesquels seront **mis en quarantaine** parce qu'ils ne fonctionnent pas encore avec la nouvelle version (ils ne sont pas supprimés et **se réactivent tout seuls** dès qu'une mise à jour les rend compatibles) ; si quelque chose bloque.

- Si la vérification elle-même échoue, aucun rapport ne s'affiche : un message d'erreur (« Échec du lancement de la mise à jour. » suivi de la raison) et le bouton [Mettre à jour maintenant]{.ui} redevient cliquable.

Pendant l'installation, le bouton [Vérifier]{.ui} disparaît et la carte de progression reste affichée, même si vous changez la langue du panneau : elle est redessinée dans la nouvelle langue, et une seconde mise à jour ne peut pas être lancée. Les boutons ne reviennent qu'en cas d'échec ou de refus.

Les étapes qui défilent : **Vérifications → Sauvegarde → Téléchargement → Intégrité → Préparation → Contrôle de démarrage → Plan de basculement → Basculement → Redémarrage du serveur**. Le serveur redémarre : **reconnectez-vous**. Le succès n'est annoncé que quand la **nouvelle version répond réellement**.

## 14.2. Les garde-fous

- **Une sauvegarde complète** est faite avant tout.
- **Le fichier téléchargé est vérifié**, et c'est **obligatoire** : seule l'archive nommée d'après la version, listée dans `SHA256SUMS` signé (signature Ed25519, clé épinglée), est appliquée. Jamais le zip « source » de GitHub. Sinon : « Cette version ne peut pas être vérifiée (aucune empreinte pour son archive) et n'a pas été appliquée. » avec la raison.
- **La nouvelle version est testée avant d'être mise en service.** Si elle ne démarre pas : « restauration automatique effectuée » : le site fonctionne toujours, rien à réparer.
- **Vos données sont préservées** : `DATA_WEB`, identifiants, statistiques, réglages Identité / Pages / Apparence. Aucun retraitement des jeux de données n'est exigé.
- **Les fichiers abandonnés sont nettoyés** : ceux que l'ancienne version fournissait et que la nouvelle ne contient plus sont supprimés. Vos plugins et vos données ne sont jamais touchés.
- **Chaque version publiée a passé toute la suite de tests** avant d'être construite.

::: tech
La **première** mise à jour vers une version ≥ 1.57 se vérifie par somme de contrôle seulement (la clé de signature n'était pas encore dans l'ancienne version) ; les suivantes vérifient la signature. Les lignes `.htaccess` **hors** du bloc `# BEGIN LUMEN3D` / `# END LUMEN3D` survivent aux mises à jour ; la mise à jour vers la 1.57 remplace **une fois** le `.htaccess` racine (ressaisissez alors une éventuelle ligne d'hébergeur, type `AddHandler`).
:::

| Message | Ce que ça veut dire |
|---|---|
| Vous êtes à jour | Rien à faire. |
| Limite de l'API GitHub atteinte | Trop de vérifications en peu de temps ; réessayez dans quelques minutes. |
| Impossible de contacter GitHub | Problème de réseau côté serveur ; réessayez plus tard. |
| Aucune release publiée sur GitHub | Aucune version n'est encore publiée. |
| Le magasin de certificats de PHP est inutilisable | À signaler à la personne qui gère le serveur (fichier `cacert.pem` à téléverser). |
| Mise à jour terminée avec succès. Le serveur a redémarré — reconnectez-vous. | Succès ; [Compris]{.ui} ferme la carte « Dernière mise à jour ». |
| La nouvelle version n'a pas démarré — restauration automatique effectuée. | Le site est revenu à l'ancienne version ; il n'y a rien à réparer. |
| Le serveur ne répond plus. Vérifiez logs/update-pivot-*.log. | Rechargez ; à signaler si ça persiste. |
| Échec du lancement de la mise à jour. (raison) | La mise à jour n'a pas démarré, ou s'est arrêtée ; la raison entre parenthèses est traduite (le détail technique reste dans le journal du serveur). Voir les raisons courantes ci-dessous. |
| Le serveur exécute un code plus ancien que ses fichiers | Bandeau en haut de l'onglet : voir §14.6. |

Les raisons les plus courantes de « Échec du lancement de la mise à jour. » :

| Raison affichée | Que faire |
|---|---|
| les vérifications préalables ont échoué | Relancez [Vérifier]{.ui}, puis réessayez. |
| le téléchargement a échoué · GitHub est injoignable · l'archive de la version n'a pas pu être téléchargée | Problème de réseau côté serveur : réessayez plus tard. |
| la version téléchargée n'a pas pu être vérifiée · la signature de la version est absente ou invalide · l'archive téléchargée ne correspond pas à son empreinte | L'archive est refusée par sécurité : rien n'a été installé. Réessayez plus tard ; si ça persiste, signalez-le. |
| espace disque insuffisant | Libérez de la place sur le serveur, puis relancez. |
| un fichier n'a pas pu être écrit : vérifiez les droits du dossier du site (la mise à jour peut être relancée) | Lancez **Sécurité › [Réparer les permissions]{.ui}** (§16.3), puis relancez. |
| une autre mise à jour est déjà en cours | Attendez la fin de la première. |
| la nouvelle version a échoué au contrôle de démarrage | Rien à réparer : la version en place continue de servir le site. Signalez le message. |
| erreur inattendue : voir le journal du serveur | Transmettez le journal à la personne qui gère le serveur. |

## 14.3. La page « Notes de version »

Le bouton [Ouvrir dans une page]{.ui} ouvre, dans un nouvel onglet, `admpan.html?changelog=1` : une page **sans menu**, pour lire à l'aise.

![La page Notes de version : « Nouveau dans cette mise à jour ».](img/changelog-page.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | [Tout déplier]{.ui} (et [Tout replier]{.ui}). |
| 2 | L'étiquette **nouvelle** : une version à venir. |
| 3 | L'étiquette **sera installée** : la plus récente. |
| 4 | Le groupe « Nouveau dans cette mise à jour ». |
:::

Si vous êtes à jour : « Rien à installer : vous êtes à jour. ». Chaque version, chaque section et chaque entrée se plie séparément. Pendant le chargement : « Chargement des notes de version… » ; en cas d'échec : « Notes de version indisponibles. ».

## 14.4. Mettre à jour les plugins

Une carte **Mises à jour des plugins** répond à la même question pour les modules : « {n} plugin(s) à mettre à jour », avec [Tout mettre à jour]{.ui} (un seul mot de passe). Un plugin dont la nouvelle version exige une plateforme plus récente apparaît dans une seconde liste, **« Mises à jour qui attendent la plateforme »**, avec la raison : il n'est pas escamoté. C'est le cas d'**Advanced Studio** sur un site antérieur à la 1.88.0 : mettez d'abord la plateforme à jour, puis le plugin.

Sous chaque plugin, **Nouveautés (n)** se déplie : lisez ce que la mise à jour apporte avant de la lancer. Cette carte ne traite que les plugins de la marketplace officielle ; ceux d'une autre marketplace se mettent à jour dans l'onglet **Plugins** (§12.6).

![Mises à jour des plugins.](img/updates-plugins.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Le **nombre** de plugins à traiter. |
| 2 | Pour chacun : la version installée et la version vers laquelle on irait. |
| 3 | [Tout mettre à jour]{.ui} : un seul mot de passe pour le lot. |
| 4 | **Nouveautés (n)** : les notes des versions à venir. |
:::

## 14.5. Le pack de traitement

La carte **Pack de traitement** compare le pack Pipeline **installé ici** et celui joint à la **dernière release GitHub**. États : « Le pack de traitement est à jour. (v0.23.3) » ou « Nouveau pack de traitement : vX (ici : vY) » avec [Télécharger le pack]{.ui}.

Il s'installe **sur le poste de traitement, pas sur ce serveur** : téléchargez-le et remplacez le dossier utilisé là-bas. **La plateforme n'a pas besoin d'être mise à jour** pour obtenir un pack plus récent. Si GitHub est injoignable : « Impossible de joindre GitHub pour vérifier le pack de traitement. ».

## 14.6. Quand le serveur exécute un code plus ancien que ses fichiers

Après une mise à jour ou un envoi de fichiers par SFTP, il arrive que le serveur garde **l'ancien code en mémoire** : les fichiers sur le disque sont neufs, mais ce n'est pas eux qui répondent. Le panneau le détecte et affiche un bandeau jaune en tête de l'onglet **Mises à jour**.

::: analogy
**Un livre déjà appris par cœur.** PHP garde une copie « compilée » de chaque fichier (l'*opcache*) pour aller plus vite. Si vous remplacez le livre sur l'étagère sans qu'il s'en aperçoive, il continue de réciter l'ancienne édition.
:::

![Le bandeau « code plus ancien que ses fichiers » (serveur Python).](img/updates-stale-code.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Le titre : « Le serveur exécute un code plus ancien que ses fichiers ». |
| 2 | Les **deux versions** : celle du code qui répond, celle des fichiers. |
| 3 | Le **remède** adapté à votre serveur (ici : redémarrer `dev_server.py`). |
| 4 | [Revérifier]{.ui}. |
:::

Le bandeau dit par exemple : « Le serveur exécute encore le code de la version 1.95.0 alors que ses fichiers sont en version 1.101.3. L'installation de plugins est refusée tant que ce n'est pas corrigé. ». Le bandeau disparaît pendant une mise à jour et se recalcule à chaque [Vérifier]{.ui}.

Sur un hébergement PHP, une ligne « Détails pour votre hébergeur : … » ajoute les faits bruts à lui transmettre.

### Que faire, selon le serveur

| Situation | Ce que fait le panneau | Ce que vous faites |
|---|---|---|
| **Serveur Python** (`dev_server.py`) | Il signale seulement : il ne redémarre jamais tout seul. | Arrêtez puis relancez `dev_server.py`, puis [Revérifier]{.ui}. |
| **Hébergement PHP**, cas courant | Le serveur se répare seul : il met en place les fichiers restés en attente et vide sa copie en mémoire. L'onglet revérifie tout seul, jusqu'à 4 fois à 1,5 s d'intervalle. Le bouton [Essayer de corriger automatiquement]{.ui} est proposé. | Rien, si le bandeau disparaît ; sinon, cliquez le bouton (ci-dessous). |
| PHP, d'autres processus gardent l'ancien code | « … Si l'avertissement persiste, demandez à votre hébergeur de redémarrer PHP. » | Attendez un peu ; sinon, demandez à l'hébergeur de redémarrer PHP. |
| PHP ne peut pas modifier certains fichiers (ils appartiennent à un autre compte) | Il les liste, avec « PHP s'exécute sous … ». | Téléversez-les à nouveau par SFTP, ou demandez à l'hébergeur de donner les droits d'écriture à l'utilisateur PHP. |
| Une mise à jour s'est arrêtée à mi-chemin (code plus récent que les fichiers) | « Relancez la mise à jour (Vérifier, puis mettre à jour)… » | [Vérifier]{.ui}, puis [Mettre à jour maintenant]{.ui}. |

### Le bouton « Essayer de corriger automatiquement »

::: steps
1. Cliquez [Essayer de corriger automatiquement]{.ui} (hébergement PHP seulement). Le bouton affiche « Correction en cours… ».
2. Le serveur met en place les fichiers en attente, vide l'opcache là où l'hébergeur le permet, rafraîchit la date des fichiers corrects et, si un fichier n'a pas été écrit, répare les permissions et **réinstalle la version présente** (téléchargée et vérifiée comme une mise à jour).
3. La carte liste ce qui a été fait, une ligne par action (par exemple « Opcache : 12 fichiers vidés »), puis revérifie. Si PHP doit relire ses fichiers après un délai, la carte l'annonce (« Revérification automatique à 14:32:05. ») et l'onglet revérifie tout seul.
4. Succès : « Le serveur exécute maintenant le nouveau code. ». Sinon : « Rien n'a pu être corrigé depuis ici. » ; passez au remède affiché.
:::

::: warning
**Envoi par SFTP : désactivez « conserver les dates ».** PHP ne relit un fichier que si sa **date** a changé. Un fichier envoyé avec son ancienne date n'est jamais relu : l'ancien code reste en service. Dans votre client SFTP, désactivez l'option qui conserve les dates des fichiers (ou ouvrez puis réenregistrez le fichier dans le gestionnaire de fichiers de l'hébergeur).
:::

::: note
**Un site resté sur une version antérieure à la 1.84.1 ne peut pas se détecter lui-même** : cette vérification n'existait pas encore. Si un tel site semble ignorer une mise à jour, envoyez **une fois** à la main le dossier `api/` de la nouvelle version (dates non conservées), ou demandez à l'hébergeur de vider l'opcache. Ensuite, chaque mise à jour se fait en un clic.
:::

## 14.7. La source des mises à jour : dépôt officiel ou fork

::: tldr
- Par défaut, le site suit le **dépôt officiel**. **Si personne ne vous a demandé d'en changer, laissez ainsi.**
- Un **fork** est une version de la plateforme modifiée et publiée par quelqu'un d'autre.
- [Analyser]{.ui} ne change rien ; **basculer** réinstalle tout et demande le nom du fork et votre mot de passe.
:::

::: analogy
**Changer de garage.** Le dépôt officiel est le garage du constructeur. Un fork est un autre garage, qui part du même modèle et y ajoute ses propres pièces. Vous pouvez y aller, mais il révisera **toute** la voiture à sa façon.
:::

La carte **Source des mises à jour** affiche **Officiel** ou **Fork**, le dépôt suivi et l'empreinte de sa clé.

### Analyser un fork

::: steps
1. Cliquez [Mettre à jour depuis un fork…]{.ui}.
2. Collez l'**Adresse du fork sur GitHub**.
3. Cliquez [Analyser]{.ui} et lisez le rapport. **Rien n'est installé.**
:::

![Le rapport d'analyse d'un fork, avant la bascule (exemple fictif).](img/tab-updates-source.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Le nom du fork, son dépôt, et l'étiquette « Fork GitHub du dépôt officiel » si GitHub le confirme. |
| 2 | **Version à installer**, **Installée actuellement**, **Basé sur l'officiel**, **Cœur gelé**. |
| 3 | Les **empreintes des clés** : comparez-les avec celles que l'auteur du fork a publiées. |
| 4 | Les **avertissements**, en rouge. |
| 5 | La confirmation : le nom du fork et le **Mot de passe administrateur**. |
| 6 | [Basculer vers ce fork et réinstaller]{.ui}. |
:::

Ce que l'analyse contrôle :

| Contrôle | Pourquoi c'est important |
|---|---|
| **Signature** de la version, avec la clé annoncée par le fork | Prouve que les fichiers viennent bien de son auteur. Sans signature valide, la bascule est impossible. |
| **Cœur gelé** : « identique à la version officielle », « n élément(s) modifié(s) » ou « non comparable » | Le cœur gelé regroupe les mises à jour, la vérification des signatures, le contrôle des plugins et la politique de sécurité. Un fork ne devrait pas y toucher. |
| **Numéro de version** | Un fork **plus ancien** que votre site pourrait ne plus ouvrir des jeux de données convertis depuis. |
| **Plugins installés** | La liste de ceux qui ne se chargeront plus, et une alerte s'il ne reste aucun mode de rendu. |

::: warning
**Le code du fork s'exécute sur votre serveur avec tous les droits.** L'analyse prouve *qui* a publié ce code, pas qu'il est inoffensif. Ne basculez que vers un fork dont vous connaissez l'auteur.
:::

### Basculer

Tapez le nom du fork et votre mot de passe, puis cliquez [Basculer vers ce fork et réinstaller]{.ui}. La réinstallation est **forcée** : tous les fichiers sont remplacés, même si le numéro de version est le même. Vos données, vos réglages et votre mot de passe sont conservés.

- La version s'affiche ensuite avec le nom du fork : `1.101.3-fork_monlab`.
- Les **mises à jour officielles s'arrêtent** ; versions et plugins viennent du fork.
- La case [Garder les plugins installés actifs quand même (forcés, non supportés par le fork)]{.ui}, présente si des plugins sont concernés, évite de les perdre à la bascule.
- Si le fork republie une version avec d'autres fichiers, la carte **Mise à jour GitHub** le dit et propose [Réinstaller tous les fichiers maintenant]{.ui}.

**La réinstallation ne s'est pas terminée ?** La carte affiche **Bascule en attente** :

| Bouton | Effet |
|---|---|
| [Réinstaller maintenant]{.ui} | Relance la réinstallation. |
| [Annuler la bascule]{.ui} | Revient à la source précédente. Impossible si une partie des fichiers a déjà été remplacée : relancez alors la réinstallation. |

### Les plugins d'une autre édition

Chaque plugin est conçu pour une **édition** : l'officielle, ou celle d'un fork. Ailleurs, il est `incompatible` et ne se charge pas. Vous pouvez passer outre, plugin par plugin :

- sur la **page du plugin** : [Forcer sur cette plateforme (non supporté)]{.ui}, puis [Ne plus forcer]{.ui} pour revenir en arrière ;
- dans la **marketplace** : [Forcer l'installation (non supporté)]{.ui}.

L'étiquette **`non supporté (forcé)`** le rappelle en permanence. Le forçage ne vaut que pour les **fichiers actuels** du plugin : s'ils changent, il tombe. Un plugin qui demande une autre *version* de la plateforme, lui, ne peut pas être forcé.

### Revenir au dépôt officiel

::: steps
1. Cliquez [Revenir au dépôt officiel…]{.ui}.
2. Lisez la liste des plugins **qui ne se chargeront plus**, et l'alerte éventuelle s'il ne reste aucun mode de rendu.
3. Tapez `official`, puis votre mot de passe.
4. Cliquez [Revenir au dépôt officiel et réinstaller]{.ui}.
:::

La dernière version officielle est installée **quel que soit son numéro**. Les plugins officiels fonctionnent à nouveau.

| Message de la carte | Que faire |
|---|---|
| « Ce n'est pas l'adresse d'un dépôt GitHub… » · « Dépôt introuvable sur GitHub (privé, renommé ou supprimé). » | Vérifiez l'adresse. |
| « Sa dernière version ne contient pas de fork.json : ce n'est pas une version de fork Lumen3D. » | Ce dépôt n'est pas prévu pour être suivi. |
| « Sa version n'est pas signée… » · « La signature de sa version ne correspond pas à la clé déclarée… » | N'insistez pas : prévenez l'auteur du fork. |
| « Le fork a changé depuis l'analyse : analysez-le à nouveau. » | Cliquez [Analyser]{.ui} et relisez le rapport. |
| « Un autre fork portant le même nom est installé ici : revenez d'abord au dépôt officiel. » | Passez par le dépôt officiel, puis basculez. |
| « Ce serveur PHP ne peut pas vérifier les signatures (extension sodium absente)… » | Demandez à l'hébergeur d'activer l'extension `sodium`. |

# 15. Pipeline — préparer de nouvelles données

::: chapter-intro
- Cet onglet ne traite **rien** sur le serveur : il vous fait **télécharger un pack**.
- Le pack s'exécute sur un **ordinateur puissant**, typiquement le poste d'analyse.
- Le dossier produit s'envoie ensuite par l'onglet **Import**.
:::

![L'onglet Pipeline : le trajet des données et les deux éditions.](img/tab-pipeline.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Le **trajet des données** en quatre étapes. |
| 2 | « Livré avec la plateforme vX » : la version du pack livrée avec ce site. |
| 3 | **Édition légère** (recommandée). |
| 4 | **Édition complète** (hors-ligne). |
| 5 | [Télécharger]{.ui}. |
:::

**Pourquoi séparer ?** Convertir un volume demande énormément de mémoire vive. Le panneau indique environ **32 Go de RAM** pour un volume de 3789 × 3789 × 178 ; un essai mesuré a échoué (fichier d'échange trop petit, Windows) sur 3789 × 3789 × 125 × 4 canaux, sur une machine de 63,5 Gio. Un hébergement mutualisé n'est pas prévu pour ce traitement.

## 15.1. Le principe

| Étape | Ce que c'est |
|---|---|
| **Fichiers bruts** | Ce qui sort du microscope : `.ims` pour les volumes, export Excel pour le suivi, `.tif` pour les photographies |
| **`RUN.bat`** | Le lanceur, sur un poste Windows |
| **Jeu de données** | Ce que le pack produit : volumes découpés, photographie, trajectoires |
| **`DATA_WEB\`** | Le dossier du serveur : le dataset apparaît aussitôt dans le catalogue |

Le pack contient **deux pipelines** (volumes avec tracking, analyse de tracking), l'**import de photographies 2D**, des exemples d'entrée (utilisable tout de suite pour se faire la main), et un lanceur qui **vérifie sa propre intégrité** (SHA-256).

::: note
**Deux numéros, et c'est normal.** La pastille de l'onglet affiche `pipeline v0.23.3` et le lanceur `pack v0.23.3` : c'est la version **du pack**, pas celle du site. Depuis la 0.23.0, le pipeline écrit **le format 6** par défaut (les options `--format 4` et `--format 5` restent disponibles), **conserve la curation** faite dans le panneau quand on retraite un dataset (masqué, nom, orientation…) et **publie tout ou rien**.
:::

Quand une version plus récente du pack est publiée, un **bandeau** apparaît en tête : « Nouvelle version du pack : v… — Ce serveur propose la v…. Téléchargez la nouvelle ci-dessous — la plateforme n'a pas besoin d'être mise à jour pour ça. » avec [Télécharger la v…]{.ui} ; pour l'édition légère, [Version installée]{.ui} garde accessible le pack du serveur.

Pendant que l'onglet lit l'état des packs, le bouton de téléchargement affiche « Vérification… ». Si cette lecture échoue : « Impossible de lire l’état des packs de traitement. » avec un bouton [Réessayer]{.ui}. Ce n'est pas que les éditions manquent : seule la lecture a échoué.

## 15.2. Quelle édition choisir

Une seule question : **le poste de traitement a-t-il accès à internet ?**

| | **Édition légère** *(recommandée)* | **Édition complète** *(hors-ligne)* |
|---|---|---|
| Pour qui | Poste connecté à internet | Poste isolé du réseau, ou environnement à figer |
| Taille | ~3 Mo | ~70 Mo (≈ 200 Mo décompressé) — ordres de grandeur ; le panneau affiche la taille réelle du fichier |
| Internet | **une seule fois**, au premier lancement | **jamais** |
| Python | installé par le pack, à part du système | embarqué, versions figées |

L'édition légère ne modifie **jamais** le Python déjà installé sur le poste.

::: warning
L'édition complète est jointe à la version publiée sur GitHub, pas au site. Si elle est indisponible, le panneau le dit (« Cette édition n'est pas jointe à la dernière version publiée. Utilisez l'édition légère… ») et l'édition légère reste téléchargeable.
:::

## 15.3. Comment s'en servir

![La carte « Utilisation ».](img/tab-pipeline-usage.png){.shot width=66%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Les trois étapes d'**utilisation**. |
| 2 | La mise en garde : le nom du fichier Excel doit contenir l'intervalle entre images. |
:::

::: steps
1. Décompressez l'archive sur le poste de traitement, double-cliquez **`RUN.bat`**.
2. Déposez les `.ims` dans `input\` et les exports Excel dans `tracking\DATA\<échantillon>\`.
3. Copiez le dossier produit dans le `DATA_WEB\` du serveur, **ou, sans accès FTP, glissez-le dans l'onglet Import** (chapitre 4). Il apparaît aussitôt dans le catalogue.
:::

::: warning
**Le nom du fichier Excel doit contenir l'intervalle entre images** (par exemple `30min`) : l'analyse y lit sa base de temps.
:::

Le menu du lanceur propose : **[1]** Preprocessing de volumes Imaris (`.ims` → `output\`, tracking inclus) ; **[2]** Analyse de tracking Imaris (Excel → `tracking\OUTPUT\`) ; **[3]** Import de photographies 2D (`.tif` → `output\2d\`) ; **[4]** Attacher un tracking à un dataset déjà traité ; **[5]** Vérifier l'environnement seulement ; **[0]** Quitter.

::: warning
**Pack antérieur à la 0.23.3 : le suivi des séries Live était sauté.** Avec un ancien pack, l'option **[1]** produisait des séries temporelles **sans leur suivi cellulaire**, sans message. Téléchargez le pack actuel, puis retraitez la série, ou rattachez son suivi avec l'option **[4]**.
:::

::: tip
**Pour que les biologistes analysent les intensités brutes.** À l'option **[1]**, le lanceur demande `Generer aussi les archives de telechargement (plus long) ? [o/N]`. Répondez `o` : le dossier `download/` reçoit un **TIFF d'origine** (environ 2048 pixels de côté au plus ; pour une série Live, un seul point de temps). La vue Avancée du Studio le lit (étiquette **TIFF** dans « Ouvrir depuis la bibliothèque… »). Sans lui, elle travaille sur le volume traité (fond soustrait, 8 bits).
:::

::: note
**Un dataset occupé au moment de la publication.** Si le serveur garde des fichiers du dataset ouverts au moment de la publication, le pipeline attend jusqu'à **2 minutes**. Passé ce délai, la préparation terminée est gardée dans le dossier de sortie, sous `.unpublished_<type>__<dossier>` (par exemple `output\.unpublished_3d__<dossier>`) ; la console dit si le dataset publié est resté inchangé ou s'il sera restauré au prochain passage, et affiche la commande qui publie la préparation sans tout retraiter : `run_preprocess.py --publish-staged "<ce dossier>"`.
:::

::: see
Le détail de ce que fait chaque étape (nettoyage du bruit, pyramide, briques, suivi) est dans la **documentation complète**, chapitres 4 à 8.
:::

# 16. Sécurité — mot de passe et permissions

::: chapter-intro
- Changer le mot de passe demande l'**ancien**.
- Un changement **déconnecte toutes vos autres sessions**.
- Le mot de passe n'est **jamais** stocké en clair.
:::

![L'onglet Sécurité.](img/tab-security.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | **Changer le mot de passe** : actuel, nouveau, confirmation. |
| 2 | **Stockage sécurisé** : comment il est gardé. |
| 3 | **Permissions des fichiers** : l'état, et [Réparer les permissions]{.ui}. |
| 4 | [Changer le mot de passe]{.ui}. |
:::

## 16.1. Changer le mot de passe

Remplissez les trois champs et cliquez [Changer le mot de passe]{.ui}. Il faut connaître l'ancien : cela empêche quelqu'un qui trouverait votre session ouverte de vous verrouiller dehors.

- **8 caractères minimum** (« Mot de passe trop court (8 caractères minimum). »).
- Autres messages : « Les mots de passe ne correspondent pas. », « Mot de passe actuel incorrect. », « Échec du changement de mot de passe. », puis « Mot de passe modifié ✓ ».
- Vous **restez connecté**, mais **toutes les autres sessions sont fermées**. Les mots de passe déjà stockés sont ré-empreints avec un coût plus élevé à la prochaine connexion.

::: tip
Visez **12 caractères ou plus**. Une phrase facile à retenir vaut mieux qu'un mot compliqué : `microscope-embryon-2026` est nettement plus solide que `M1cr0!`.
:::

## 16.2. Comment le mot de passe est stocké

- **Jamais en clair.** Le serveur n'en garde qu'une empreinte irréversible (PBKDF2-HMAC-SHA256 avec sel). Depuis l'empreinte, on ne remonte pas au mot de passe.
- **Le fichier d'identifiants n'est jamais servi.** Même en tapant son adresse exacte, on obtient une erreur.
- **Si le fichier est supprimé**, le panneau repropose la création d'un mot de passe : c'est la porte de secours (annexe B).
- **La création initiale ne peut jamais écraser** un mot de passe existant.
- **Les essais répétés sont freinés** (§1.4) et les sessions durent 8 heures.

## 16.3. Réparer les permissions

Utile sur certains hébergements mutualisés, où le site tourne sous un compte système différent de celui du FTP : des fichiers créés par le site deviennent illisibles ou non modifiables. **Symptôme :** un enregistrement échoue sans raison apparente.

La ligne d'état dit par exemple « PHP (www-data) ≠ propriétaire du site (…) » ou « PHP tourne sous le propriétaire du site (…) ». Dans le premier cas, cliquez [Réparer les permissions]{.ui} : l'opération est sans danger et réapplique les droits corrects (toast « {n} entrées corrigées ({failed} échecs). »).

- S'il reste des échecs, le message nomme jusqu'à **trois** des chemins concernés (suivis de « … » s'il y en a d'autres) : transmettez-les à l'hébergeur.
- Les réserves privées du serveur (sessions, compteurs d'essais, verrous, secrets) reçoivent des droits réservés au seul propriétaire (`0700` pour les dossiers, `0600` pour les fichiers) : c'est voulu.
- Sur un serveur Windows : « Hôte Windows : les permissions POSIX ne s'appliquent pas. » : rien à faire.

# 17. Documentation — les guides de la plateforme

::: chapter-intro
- C'est ici que vous trouverez **ce document**, et tous ceux qui seront publiés.
- Ils viennent du **dépôt du projet** : un guide corrigé arrive **sans mise à jour du site**.
- **Votre langue** est choisie d'office.
:::

![L'onglet Documentation.](img/tab-docs.png){.shot width=88%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | [Actualiser]{.ui} : relit la liste depuis le dépôt. |
| 2 | Une **carte par document**, toutes langues et versions confondues. |
| 3 | La **langue** proposée (la vôtre est choisie d'office). |
| 4 | [Lire]{.ui} : ouvre le document dans le panneau ; à côté, [Télécharger]{.ui}. |
| 5 | [Versions précédentes]{.ui}. |
:::

## 17.1. D'où viennent ces documents

Pas de cette installation : ils sont publiés dans le dépôt et récupérés à l'affichage. Si le serveur ne peut pas joindre GitHub, la liste ne s'affiche pas et un bandeau vous dit pourquoi (« Impossible de contacter GitHub pour lire la liste des documents. ») ; ce n'est pas une panne du site, seulement de cette liste. Autres messages : « Limite de l'API GitHub atteinte… », « Le dossier DOCS/ n'existe pas encore dans le dépôt. ».

La liste est mise en mémoire **dix minutes** : un document publié à l'instant peut mettre un moment à apparaître. [Actualiser]{.ui} force la relecture. Après une erreur de GitHub, le serveur réessaie au bout d'**une minute** (**cinq minutes** si la limite de GitHub est atteinte) et, en attendant, continue d'afficher la dernière liste lue correctement, s'il en a une.

## 17.2. Choisir la langue et lire

Les langues disponibles (Français, English, Nederlands, Español, Deutsch, Italiano, Português, Multilingue) s'affichent en boutons. Le choix se fait dans cet ordre : **votre langue d'interface**, sinon **l'anglais**, sinon **Multilingue**, sinon la première disponible : jamais une carte vide parce qu'une traduction manque.

[Versions précédentes]{.ui} déplie les anciennes éditions : un document corrigé **ne remplace pas** l'ancien, il s'ajoute. [Lire]{.ui} affiche le document dans le panneau ; [Nouvel onglet]{.ui} l'ouvre en grand, [Fermer]{.ui} referme.

::: note
**Tous les formats ne s'affichent pas.** PDF, images (`png`, `jpg`) et texte (`txt`, `md`) se lisent dans le panneau. Les autres (Word, classeur, archive) n'ont pas de bouton [Lire]{.ui} : ils se téléchargent. C'est un choix de sécurité.
:::

## 17.3. Publier un document

Réservé à la personne qui gère le dépôt, mais bon à savoir pour demander la bonne chose. Un document se publie en déposant un fichier dans le dossier `DOCS/` du dépôt, nommé selon une règle stricte :

```
261007 - GUIDE-ADMIN - FR.pdf
└─┬──┘   └────┬────┘   └┬┘
  │           │         └── la langue
  │           └──────────── l'identifiant du document, le même d'une version à l'autre
  └──────────────────────── la date AAMMJJ : c'est le numéro de version
```

- **La date** classe les versions : la plus récente est proposée, les autres restent accessibles. Par exemple, « 261102 » (2 novembre 2026) l'emporte sur « 261007 » (7 octobre 2026).
- **L'identifiant** doit rester **identique** d'une version à l'autre, sinon le panneau y voit deux documents différents.
- Un fichier qui ne suit pas la règle est **signalé comme ignoré** (« Fichiers ignorés (nom non conforme) ») en bas de l'onglet : une faute de frappe se voit.

# Annexe A — Première installation

::: chapter-intro
- Elle ne concerne que la **toute première mise en service** d'un site neuf.
- Un assistant en **5 étapes** ; seule la première est obligatoire.
- Le mot de passe de l'étape 1 sert aussi aux installations de plugins de l'étape 5.
:::

Quand aucun compte administrateur n'existe, l'ouverture de `admpan.html` déclenche l'**Installation guidée**. Une barre de 5 segments montre l'avancement ; en bas : [Retour]{.ui}, [Passer]{.ui}, [Suivant]{.ui} (puis [Terminer]{.ui}). Si vous cliquez [Passer]{.ui}, l'assistant se termine tout de suite : les valeurs déjà saisies sont gardées, **les étapes suivantes ne sont pas faites** (donc **aucun plugin n'est installé** si vous passez avant l'étape 5 : faites-le dans Plugins › Marketplace).

**Ce que montre une installation neuve, avant l'assistant.** Le nom de l'instance est « Lumen3D », l'accroche « 3D Imaging Data Viewer », le pied de page « © Lumen3D », l'objet « sample » / « samples », et la couleur de marque est le vert par défaut. Les liens **Explorer**, **Comparer** et **À propos** sont affichés dans la navigation ; le lien **Mentions légales** figure dans le pied de page. Les noms des types sont les noms par défaut (chapitre 6). Aucun plugin n'est installé.

## Étape 1 — Compte administrateur

![Assistant, étape 1.](img/wizard-1-account.png){.shot width=75%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | La **progression** (5 segments). |
| 2 | **Identifiant** (`admin` par défaut). |
| 3 | **Nouveau mot de passe** : **8 caractères minimum**. |
| 4 | **Confirmer le mot de passe**. |
| 5 | [Suivant]{.ui}. |
:::

C'est **la seule étape obligatoire**. La création est **exclusive** : elle ne peut jamais écraser un compte existant (« Un mot de passe existe déjà. Rechargez la page pour vous connecter. »). La session est ouverte ensuite : vous ne vous reconnectez pas. Erreurs : « Mot de passe trop court (8 caractères minimum). », « Les mots de passe ne correspondent pas. ».

## Étape 2 — Identité

![Assistant, étape 2.](img/wizard-2-identity.png){.shot width=75%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | **Nom de l'instance**. |
| 2 | **Organisation** (option.). |
| 3 | **Objet (singulier)** et **(pluriel)** : le mot qui désigne vos objets d'étude. |
| 4 | [Passer]{.ui}. |
:::

Modifiable ensuite dans **Identité** (chapitre 8).

## Étape 3 — Thème

![Assistant, étape 3.](img/wizard-3-theme.png){.shot width=75%}

Une **couleur de marque** parmi six (vert présélectionné). Affinable ensuite dans **Apparence** (chapitre 9).

## Étape 4 — Textes

![Assistant, étape 4.](img/wizard-4-texts.png){.shot width=75%}

L'**accroche** et la **mention de pied de page**. Modifiables ensuite dans **Identité**.

## Étape 5 — Plugins

![Assistant, étape 5.](img/wizard-5-plugins.png){.shot width=75%}

::: legend
| n | ce que c'est |
|-|----------------------|
| 1 | Le groupe **Rendu** (les modes de rendu). |
| 2 | Le groupe **Canaux**. |
| 3 | Le groupe **Outils**. |
| 4 | Le groupe **Studio** (Advanced Studio). |
| 5 | Une case cochée : sur un site neuf, seuls les plugins recommandés le sont d'office (ici tous, car déjà installés sur la machine de démonstration). |
| 6 | [Terminer]{.ui}. |
:::

La liste, groupée **Rendu / Canaux / Outils / Studio**, vient du catalogue signé (« Chargement du catalogue… »). Les plugins recommandés sont **déjà cochés** ; décochez ce dont vous n'avez pas besoin. Un plugin incompatible est grisé « (incompatible) ». Si le catalogue est injoignable : « Catalogue indisponible — vous pourrez installer des plugins plus tard depuis l'onglet Catalogue. » ; il s'agit aujourd'hui de l'onglet **Plugins**, bouton [Marketplace]{.ui}.

[Terminer]{.ui} installe la sélection (« Installation des plugins… (i/n) », « {n} plugin(s) installé(s). ») et ouvre le panneau. **Le mot de passe de l'étape 1 autorise ces installations** : rien n'est demandé deux fois.

::: note
L'assistant n'écrit que le nom de l'instance, l'objet, l'organisation, l'accroche, le pied de page et la couleur de marque choisie. [Retour]{.ui} ne revient pas à l'étape 1 : le compte est déjà créé.
:::

# Annexe B — En cas de problème

::: chapter-intro
- Presque tout se **défait** par un bouton « Réinitialiser » ou « Reset ».
- Un transfert interrompu **reprend** si vous reglissez le même dossier.
- Les messages « restauration automatique effectuée » **ne demandent rien**.
:::

### « J'ai oublié le mot de passe administrateur »

Il est **impossible** de le retrouver : le serveur n'en garde qu'une empreinte irréversible. La solution demande un accès aux fichiers du serveur (FTP, SFTP, gestionnaire de fichiers de l'hébergeur) :

::: steps
1. Supprimez, ou mieux **renommez**, le fichier `api/admin_credential.json`.
2. Rouvrez `admpan.html` : l'assistant de première installation réapparaît.
3. Créez un nouveau mot de passe.
:::

**Rien d'autre n'est perdu** : ni datasets, ni pages, ni réglages. Pendant ce court laps de temps, n'importe qui ouvrant la page pourrait créer le compte à votre place : faites-le d'une traite.

Si vous avez accès à la ligne de commande du serveur Python, `python dev_server.py --set-password` réécrit le mot de passe sans demander l'ancien (opération réservée à l'opérateur).

### « Trop de tentatives. Réessayez dans N min. »

Après 10 échecs en 15 minutes, l'accès est bloqué 15 minutes ; le message indique l'attente restante en minutes. Attendez, puis reprenez avec le bon mot de passe. Un plafond général (200 tentatives par 15 min, toutes adresses confondues) existe aussi. Derrière un proxy, voir §1.4.

### « J'ai modifié quelque chose et le site est cassé »

| Onglet | Comment revenir en arrière |
|---|---|
| **Identité** | [Réinitialiser]{.ui} |
| **Apparence** | [Réinitialiser]{.ui} |
| **Pages** | [Défaut]{.ui} dans l'éditeur, puis **Publier** |
| **Mentions légales** | [Réinitialiser]{.ui} |
| **Types de données** | [Noms par défaut]{.ui}, puis [Enregistrer]{.ui} |
| **Datasets** | [↺ Reset]{.ui} (avant d'avoir sauvegardé) ; l'œil se rebascule |
| **Mises à jour des données** | Le bouton [Annuler]{.ui} du volet : le dataset reste tel quel tant que la mise à jour n'est pas finalisée |
| **Import** | [Supprimer]{.ui} efface les fichiers envoyés (jamais un dataset publié) |

### « Un jeu de données n'apparaît pas dans la liste »

1. Regardez le filtre : [Masqués]{.ui} n'affiche que les datasets masqués, [Import]{.ui} que les imports en attente ; revenez sur [Tous]{.ui}.
2. S'il vient d'un **import** : [Publier]{.ui}, puis **activez la visibilité** (un dataset publié par l'Import est masqué par défaut).
3. Vérifiez qu'il est bien dans `DATA_WEB/3d/`, `DATA_WEB/2d/` ou `DATA_WEB/live/` (noms de dossiers imposés ; renommer un *type* ne change que l'affichage) et que son dossier contient un `metadata.json`.
4. Rechargez la page. Il n'y a **aucun catalogue à régénérer**.

Sur un hébergement PHP, si l'onglet est entièrement vide, c'est que la réponse de la liste n'a pas pu se lire : demandez à la personne qui gère le serveur de vérifier `api/datasets.php?action=list`.

### « ⚠ Métadonnées illisibles » sur une ligne de Datasets

**Cause :** le fichier `metadata.json` de ce dataset est endommagé, ou encore en cours de copie. Un clic ne l'ouvre pas, et rien n'est modifié. **Solution :** attendez la fin d'une copie en cours, puis rechargez. Si le badge reste, recopiez le dossier sur le serveur ou réimportez-le (§3.2).

### « Mon import s'est arrêté » / « Connexion perdue »

- **Connexion perdue** : rien à faire, le transfert reprend tout seul quand le réseau revient.
- **Import interrompu** (onglet fermé, panne) : **reglissez le même dossier**. Il reprend au bloc près. Sans reprise, le serveur libère la place après **7 jours**.
- **Espace disque insuffisant** : libérez de la place, puis reglissez.
- **Une validation échoue** (`missing_pack`, `truncated_pack`…) : reglissez le dossier pour renvoyer ce qui manque, puis [Vérifier]{.ui} de nouveau.

### « L'option Le serveur est grisée dans Mises à jour des données »

L'hébergement ne sait pas lire ou écrire le WebP, n'a pas NumPy (serveur Python) ou zlib, ou limite trop la mémoire ou le temps. L'info-bulle donne la raison. **Utilisez [Ce navigateur]{.ui}** : il ne dépend pas des capacités du serveur.

Un hébergement **PHP** fait lui aussi toutes les étapes depuis la **1.101.0**. Si l'info-bulle dit « sur ce serveur, cette mise à jour s'exécute dans le navigateur », la plateforme est incomplète ou ancienne : mettez-la à jour (chapitre 14).

### « Pas encore de conversion en arrière-plan »

**Cause :** aucune tâche planifiée n'est passée sur cet hébergement depuis 20 minutes. **Solution :** mettez-la en place (§5.11). Si elle existe déjà, regardez ce que répond l'adresse dans le journal du service de cron :

| Réponse | Ce que ça veut dire | Que faire |
|---|---|---|
| `"ok":true` | Le passage a eu lieu (`"busy":true` : un autre passage travaillait déjà). | Rien : le cadre le dira. |
| `403` · `bad_token` | L'adresse a été remplacée ou oubliée, ou mal recopiée. | Créez une nouvelle adresse. |
| `503` · `not_installed` | La mise à jour de la plateforme est incomplète, ou PHP garde l'ancien code. | Relancez la mise à jour, ou voyez §14.6. |
| `500` · `run_failed` | Le passage a été coupé. `reason` dit pourquoi ; `fate` dit si le dataset sera retenté (`retry`) ou est mis de côté (`failed`). | Lisez le cadre de l'onglet (§5.11). |
| `500` · `internal_error` | Une erreur avant le travail. `reason` donne les mots du serveur. | Transmettez `reason` à la personne qui maintient la plateforme. |

### « Conversion en arrière-plan arrêtée » : un dataset mis de côté

**Cause :** une erreur, ou deux coupures de suite par l'hébergeur (mémoire, temps). Les autres datasets continuent. **Solution :** lisez la raison, puis [Réessayer en arrière-plan]{.ui}. Si elle revient, convertissez ce dataset dans [Ce navigateur]{.ui} : les unités déjà faites sont gardées. Pour demander de l'aide, joignez le texte de **Détails techniques** (§5.11).

### « Call to undefined function link() » (ou une autre fonction)

**Cause :** certains hébergeurs désactivent des fonctions de PHP (`link`, `chmod`, `set_time_limit`…). Avant la **1.101.3**, la conversion s'arrêtait à la dernière étape. **Solution :** mettez la plateforme à jour (chapitre 14), puis [Réessayer en arrière-plan]{.ui} ou [Mettre à jour]{.ui} : seule la dernière étape est refaite.

### Intégrité des données dit « v4 », mais rien n'est proposé à la mise à jour

**Cause :** le plus souvent, le résultat affiché date d'avant la conversion. **Solution :** revenez dans l'onglet, la ligne est relue toute seule (§7.3), ou cliquez [Relancer]{.ui}. Si le dataset figure dans **À vérifier** (§5.3), c'est qu'il a un problème : la raison est écrite à côté.

### « Mon adresse a été bloquée par l'hébergeur pendant une mise à jour de données »

Laissez **un seul onglet** ouvert, ne relancez pas en boucle, attendez : le régulateur réseau ralentit tout seul (6 requêtes en vol au plus) et reprend. Si le blocage persiste, contactez l'hébergeur.

### « Mon adresse a été bloquée en ouvrant le visualiseur »

**Cause :** la version **1.87.0** de la plateforme envoyait une rafale de requêtes à l'ouverture du visualiseur (247 pour un volume 3D), qu'un hébergeur qui bloque les pics prend pour une attaque. 

::: tip
**Solution :** mettez la plateforme à jour vers la **1.87.1 ou plus** (chapitre 14). Les fichiers des plugins sont alors gardés une semaine par le navigateur, demandés six à la fois au plus, et ceux du Studio seulement à sa première ouverture. Une seconde visite ne redemande plus aucun fichier de plugin. Si votre adresse est encore bloquée, demandez à l'hébergeur de la débloquer.
:::

### « Le serveur exécute un code plus ancien que ses fichiers »

**Cause :** après une mise à jour ou un envoi SFTP, le serveur garde l'ancien code en mémoire. Les installations de plugins sont refusées tant que ça dure. **Solution :** suivez le remède affiché par le bandeau de l'onglet Mises à jour (§14.6).

### « Une image est moins nette qu'attendu » (Chargement rapide)

**Cause :** sur un jeu de données au format 6, la case [Chargement rapide]{.ui} est **cochée par défaut** : le volume s'affiche en WebP qualité 30, plus léger. **Solution :** décochez-la dans la section Qualité de Rendu de l'aperçu : les résolutions sans perte se chargent (téléchargements plus gros). Ce choix ne vaut que pour ce navigateur.

### « Qualité {quality} indisponible » ou une case absente

**Cause :** la case [Chargement rapide]{.ui} n'existe que pour un jeu de données au **format 6** ; un format 5 affiche le tableau Résolution / Qualité. Le message signale que la qualité demandée n'existe pas pour ce volume. **Solution :** choisissez une autre résolution dans la liste.

### « Ce navigateur a refusé à la page un contexte 3D (WebGL) »

**Cause :** après un plantage du pilote graphique, le navigateur bloque WebGL pour le site jusqu'à son redémarrage complet. **Solution :** fermez **entièrement** le navigateur (sur Android : Paramètres › Applications › Chrome › Forcer l'arrêt), puis rouvrez la page. Si cela persiste, vérifiez que l'accélération matérielle est activée.

### « Dans un autre onglet » ou « … se partagent un seul quota de requêtes »

**Cause :** un autre onglet de ce même navigateur convertit déjà ce dataset (« Dans un autre onglet »), ou plusieurs onglets convertissent en même temps et se partagent un seul quota de requêtes. **Solution :** rien à faire ; suivez la mise à jour dans l'autre onglet, ou fermez-le si vous ne voulez plus qu'il travaille.

### « Reprise automatique dans N s » qui ne s'arrête pas

**Cause :** l'hébergeur ou le réseau est instable : les pannes se répètent. **Solution :** attendez. Après cinq reprises sans nouvelle unité, la mise à jour s'arrête : cliquez [Réessayer]{.ui}, ou passez sur [Ce navigateur]{.ui} si l'exécutant serveur échoue.

### « Le serveur ne peut pas verrouiller le fichier de journal de cette mise à jour »

Ou « Le serveur n'a pas pu verrouiller cette mise à jour… ». **Cause :** le serveur ne peut pas créer le verrou de la mise à jour de données dans `uploads/migrations/`, faute de droits d'écriture, ou parce qu'un **dossier** occupe la place du fichier `<…>.lock`. La mise à jour ne démarre pas sans verrou, par sécurité. **Solution :** retirez ce dossier s'il existe, ou lancez **Sécurité › [Réparer les permissions]{.ui}** (§16.3), puis [Réessayer]{.ui} (§5.9).

### « HTTP 500 » ou une réponse vide dans Intégrité des données

**Cause :** le contrôle a reçu HTTP 500, ou une réponse vide : le texte affiché donne le détail (délai de la passerelle, ou PHP à court de mémoire sur un hébergement PHP). **Solution :** transmettez le message à la personne qui gère le serveur (le journal d'erreurs PHP le détaille), puis cliquez [Revérifier]{.ui}.

### La place ne se met pas à jour dans Stockage

**Cause :** le résultat est **gardé 10 minutes**. **Solution :** cliquez [Recalculer]{.ui}.

### « Une fonction a disparu du visualiseur »

Regardez l'onglet **Plugins** : le plugin est probablement désactivé, ou passé en **non fiable** après une modification de ses fichiers (§12.5). Dans l'aperçu de Datasets, les plugins « page seulement » sont absents : c'est normal (§12.7).

### « La vue Avancée n'apparaît pas dans le Studio »

**Causes possibles :**

- le plugin **Advanced Studio** n'est pas installé ou est désactivé (onglet Plugins) ;
- la plateforme est antérieure à la **1.88.0** (la marketplace le marque `incompatible`) ;
- le Studio est ouvert sur une **photographie 2D**, dans un panneau de *Comparer* ou dans l'aperçu de Datasets, où ce plugin ne se charge pas (§12.7).

**Bouton [Avancé]{.ui} présent mais grisé :**

- la figure n'est pas une coupe alignée sur un axe (plan oblique) ;
- c'est une figure de *Comparer* ;
- c'est une coupe d'une série stabilisée.

Une info-bulle donne la raison.

**Solution :** installez ou activez le plugin, mettez la plateforme à jour, ou ouvrez la figure depuis le visualiseur en page complète, avec une coupe XY, XZ ou YZ ou le navigateur de pile Z.

### « Ce fichier ne peut pas être importé. Rien n'a été écrit. » (Import / export de pages)

**Cause :** le fichier de pages vient d'une plateforme **plus récente** que ce site, utilise un format de fichier plus récent, ou est illisible. La liste de vérification dit lequel (« … mettez d'abord ce site à jour. »). **Solution :** mettez ce site à jour (chapitre 14), puis importez de nouveau (§10.12). Quand seules certaines versions sont bloquées (un élément inconnu de ce site), le verdict est différent (« … version(s) ne peuvent pas être importées sur ce site ; les autres le peuvent. ») et les autres s'importent normalement.

### « Un enregistrement échoue sans message clair »

Essayez **Sécurité › [Réparer les permissions]{.ui}** (§16.3) : c'est une cause possible sur les hébergements mutualisés.

### « Mon plugin envoyé en .zip, ou d'une autre marketplace, ne fait rien »

**Cause :** il attend votre approbation : il porte l'étiquette **non fiable**. **Solution :** approuvez-le dans l'onglet **Plugins** (§12.5), puis rechargez le visualiseur.

### « Bascule en attente » dans Mises à jour

**Cause :** le site a changé de source, mais la réinstallation ne s'est pas terminée. **Solution :** [Réinstaller maintenant]{.ui}, ou [Annuler la bascule]{.ui} si le bouton est proposé (§14.7).

### « Le serveur Python s'est arrêté pendant la mise à jour »

**Cause :** sur un serveur **Python** resté sur une version de la 1.42.5 à la 1.98.1, la mise à jour en un clic ne pouvait pas aboutir : le serveur s'arrêtait, ou revenait à l'ancienne version. **Solution :** relancez `dev_server.py`, puis faites installer **une fois à la main** les fichiers d'une version 1.98.2 ou plus récente. Ensuite, chaque mise à jour se fait en un clic. Les hébergements PHP ne sont pas concernés.

### « La mise à jour a échoué »

Si le message dit « restauration automatique effectuée », **il n'y a rien à faire** : le site est revenu à sa version précédente. Réessayez plus tard, ou signalez le message d'erreur.

### « Le panneau est illisible / les menus déroulants sont blancs sur blanc »

Faites un **rechargement forcé** : <kbd>Ctrl</kbd> + <kbd>Maj</kbd> + <kbd>R</kbd> (Windows) ou <kbd>Cmd</kbd> + <kbd>Maj</kbd> + <kbd>R</kbd> (Mac). Le navigateur garde parfois d'anciens fichiers en mémoire.

### « Impossible de charger cet onglet. Rechargez la page. »

**Cause :** le code de l'onglet n'a pas pu se charger ou s'est arrêté à l'ouverture (par exemple après une coupure réseau). **Solution :** cliquez [Réessayer]{.ui} en haut de l'onglet ; si le message revient, faites un rechargement forcé (entrée précédente).

### « Votre session a changé dans un autre onglet. Rechargez cette page puis réessayez. »

**Cause :** vous vous êtes reconnecté dans un autre onglet du navigateur ; celui-ci garde un jeton de sécurité périmé, et la nouvelle tentative automatique n'a pas suffi (§2.3). **Solution :** rechargez la page, puis refaites la modification.

# Annexe C — Petit glossaire

::: chapter-intro
- Les mots techniques croisés dans ce guide, **en une ligne chacun**.
- Classés par thème : données, extensions, pages, sécurité.
:::

### Les données

| Terme | Ce que ça veut dire ici |
|---|---|
| **Canal** | Un marquage fluorescent (DAPI, GFP, Pecam1…). Un jeu de données en contient souvent plusieurs, superposés. |
| **Voxel** | L'équivalent d'un pixel en trois dimensions. Sa taille réelle est donnée par la calibration (§3.6). |
| **Brique** | Un petit cube de volume (64×64×64 voxels, ou 66³ avec bordure aux formats 4 à 6). Le site les charge à la demande pour afficher des volumes de plusieurs gigaoctets sans tout télécharger. |
| **LOD** | *Level of Detail* : plusieurs résolutions du même volume. Le site affiche d'abord une version grossière, puis affine. |
| **Type de jeu de données** | L'une des trois catégories : `3d` (volume figé), `2d` (photographie calibrée), `live` (série temporelle 4D, avec éventuellement le suivi de ses cellules). Ce sont les dossiers du serveur ; le nom vu du public se règle dans **Types de données** (chapitre 6). |
| **Format de données** (`formatVersion`) | Le « niveau d'aménagement » d'un dataset publié, de 1 à 6 (courant : 6). Se met à niveau dans **Mises à jour des données**. |
| **Format 6** (`iribhm-bricks-v6`) | Le format courant : deux colonnes seulement, `ll` (sans perte) et `q30` (WebP qualité 30). Atteint par la mise à jour 5 → 6. |
| **Q30** | WebP à **qualité 30**, la version affichée par défaut pour un jeu de données au format 6. Plus légère que le sans-perte ; les exports restent sans perte. |
| **Niveau sans perte** | La colonne `ll` : chaque voxel est exact. C'est elle que lisent les exports ; la case [Chargement rapide]{.ui} décide si l'aperçu la charge. |
| **Chargement rapide** | Case de la section Qualité de Rendu, pour un jeu de données au format 6. Cochée : WebP Q30 ; décochée : sans perte. Mémorisée dans ce navigateur (§3.3). |
| **Budget GPU** | La part de la mémoire vidéo que le visualiseur accepte d'utiliser. Calculée seule (aucun réglage) : 60 % de la mémoire d'une carte graphique reconnue, 16 Gio au plus ; sinon une estimation selon le type de carte (de 256 Mio à 4 Gio), divisée par deux après chaque plantage graphique de la semaine (§3.3). |
| **Stockage** | Onglet qui montre la place occupée sur le disque, par type de données et par jeu de données (§7.2). |
| **Intégrité des données** | Onglet qui vérifie que chaque jeu de données est complet et au format courant (§7.3). |
| **Dans un autre onglet** | État d'un jeu de données déjà converti par un autre onglet du même navigateur. La ligne n'a pas de boutons (§5.7). |
| **Plans** (`planes/`) | Format 2 : une copie du niveau natif **plan par plan** (PNG sans perte), pour des coupes XY rapides dans le Studio. |
| **Projections de couche** (`mips/`) | Format 3 : la projection maximale de chaque couche de 64 plans, pour des figures z-stack rapides. |
| **Pyramide de briques v3** | Format 4 : briques 66³ avec bordure d'un voxel, niveaux réduits aussi en Z, `index.bin`. Apporte le filtrage sans couture. |
| **Matrice (format 5)** | Format 5 : le même volume à plusieurs résolutions (toutes les tranches gardées) et en cinq compressions (sans perte, ±2, ±4, légère, très légère), plus des copies pour les coupes rapides. Le visiteur choisit sa case dans un tableau ; les exports restent sans perte ; les mesures se prennent sur l'image affichée. |
| **Sens de l'échantillon** | Réglage qui dit si le fichier montre l'échantillon vu de dessus (« à l'endroit ») ou de dessous (« à l'envers »). |
| **Vue par défaut** | La pose dans laquelle un dataset s'ouvre, enregistrée depuis l'aperçu. |
| **Plage temporelle visible** | Pour une série Live, le premier et le dernier point de temps que le visiteur peut atteindre sur la timeline du visualiseur. Ne coupe jamais les données : téléchargements et exports gardent toute la série (§3.6). |

### Les transferts et les mises à jour de données

| Terme | Ce que ça veut dire ici |
|---|---|
| **Staging / import en attente** | La zone privée où arrivent les fichiers d'un import, jamais servie par URL, avant votre clic sur [Publier]{.ui}. |
| **Exécutant** | Qui fait le calcul d'une mise à jour de données : **ce navigateur** ou **le serveur**. Chacun a sa file. |
| **Arrière-plan** | La file de datasets que le serveur convertit seul, page fermée (§5.11). |
| **Tâche planifiée (cron)** | Un rendez-vous régulier : l'hébergeur, ou un service en ligne, déclenche une action toutes les quelques minutes. |
| **Régulateur réseau** | Le garde-fou qui limite le nombre de requêtes envoyées à l'hébergeur (6 en vol, 4 à 6 par seconde) pour éviter qu'il bloque votre adresse. |
| **Journal** | Le carnet tenu par le serveur de ce qui est déjà arrivé ou converti : il permet de **reprendre** au bon endroit. |

### Les extensions, les pages, la sécurité

| Terme | Ce que ça veut dire ici |
|---|---|
| **Plugin** | Un module qui ajoute une fonction au visualiseur (§12.1). |
| **Marketplace** | Le magasin de plugins, dans l'onglet Plugins. L'officielle est signée ; vous pouvez en ajouter d'autres (chapitre 13). |
| **Fork** | Une version de la plateforme modifiée et publiée par quelqu'un d'autre, que le site peut suivre à la place du dépôt officiel (§14.7). |
| **Édition** | La famille d'une version ou d'un plugin : officielle, ou celle d'un fork (§14.7). |
| **Cœur gelé** | Les parties de la plateforme qu'un fork ne doit pas modifier : mises à jour, signatures, contrôle des plugins, sécurité. |
| **Bac à sable** | Un mode d'exécution isolé : le plugin fonctionne, mais ne peut pas accéder au reste de la page. |
| **Vue du Studio** (emplacement `studio`) | Le quatrième emplacement de plugin : une vue de plus dans le Studio de figure. Aujourd'hui une seule, la vue Avancée d'Advanced Studio (§12.8). |
| **Vue Avancée** | La vue de type ImageJ / Fiji du Studio, apportée par Advanced Studio. Elle travaille sur une copie dans le navigateur du visiteur. |
| **Graphiques** (plugin Graphs) | L'outil qui trace en direct les données affichées (intensités, colocalisation, suivi), aussi dans *Comparer* (§12.8). |
| **Code périmé** (bandeau) | Le serveur exécute encore l'ancien code alors que ses fichiers sont plus récents. Signalé en tête de l'onglet Mises à jour (§14.6). |
| **Opcache** | La copie compilée que PHP garde de chaque fichier pour aller plus vite ; elle peut retarder la prise en compte d'une mise à jour (§14.6). |
| **Empreinte** | Une signature du contenu exact d'un fichier : si le fichier change d'un caractère, l'empreinte change. |
| **Slug** | L'adresse courte d'une page (`protocoles` dans `page.html?slug=protocoles`). |
| **Section / Colonne / Élément** | Les trois niveaux de construction d'une page (§10.5). |
| **Brouillon** | Une version enregistrée mais **pas encore visible** du public. |
| **Version de page** | Une copie enregistrée d'une page, gardée dans son historique (50 au plus par page). On peut la réactiver ; une copie de sécurité « Avant activation » est prise d'abord (§10.10). |
| **Import / export de pages** | L'onglet qui enregistre des pages dans un fichier et les réimporte, sur ce site ou sur un autre, après vérification (§10.9). |
| **SEO** | Les textes qu'affichent les moteurs de recherche et les réseaux sociaux. |

---

*Document écrit pour la version **1.101.3** de la plateforme (pipeline 0.23.3, format de données 6). Les captures d'écran montrent un jeu de démonstration (embryons synthétiques) ; les couleurs peuvent différer si le thème a été modifié.*
