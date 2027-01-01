# 14. Le panneau d'administration en bref

::: chapter-intro
- Le panneau d'administration est la **salle des machines** de Lumen3D : c'est là que l'on met des données en ligne, que l'on vérifie leur état, que l'on règle l'apparence du site et que l'on met la plateforme à jour.
- Il compte **17 onglets en 4 groupes**. Vous n'en utiliserez que quelques-uns au quotidien.
- Ce chapitre est un **survol**. Le mode d'emploi pas à pas est le « **Guide de l'administrateur** », publié dans l'onglet [Documentation]{.ui} du panneau lui-même.
:::

## 14.1 À quoi sert le panneau, et comment y accéder

Le site public est la vitrine : les visiteurs regardent des embryons. Le panneau d'administration est l'**arrière-boutique**. Il sert à :

- **mettre des datasets en ligne** et les décrire (nom, stade, couleurs, orientation) ;
- **choisir ce que le public voit** (visible ou masqué) ;
- **personnaliser le site** : nom, couleurs, pages, mentions légales ;
- **installer des plugins** et **mettre la plateforme à jour** ;
- **contrôler** les données (intégrité, espace disque).

::: note
Le panneau n'a **aucun lien public**. On l'ouvre en tapant l'adresse `admpan.html` à la suite de celle du site (par exemple `https://votre-site/admpan.html`). Il demande un identifiant et un mot de passe. Le mot de passe est créé lors de la toute première visite, grâce à un assistant en 5 étapes (compte, identité, thème, textes, plugins).
:::

## 14.2 Les 17 onglets, en 4 groupes

La barre latérale de gauche range les onglets en quatre groupes. Le fil d'Ariane en haut rappelle où vous êtes (par exemple [Données › Datasets]{.ui}).

| Onglet | Ce qu'il fait | Fréquence |
|---|---|---|
| **Données** | | |
| [Datasets]{.ui} | Liste, aperçu, réglages | souvent |
| [Import]{.ui} | Envoyer un dossier du pipeline | à chaque nouveau dataset |
| [Mises à jour des données]{.ui} | Mettre les datasets au dernier format (6) | rarement |
| [Intégrité des données]{.ui} | Vérifier que rien ne manque ni ne traîne | après un import ou une panne |
| [Types de données]{.ui} | Renommer 3D, 2D, Live | une fois |
| [Statistiques]{.ui} | Visites, vues, téléchargements | à l'occasion |
| [Stockage]{.ui} | Ce qui occupe le disque, et ce qui reste libre | à l'occasion |
| **Site public** | | |
| [Identité]{.ui} | Nom, vocabulaire, SEO, menu | à l'installation |
| [Apparence]{.ui} | Couleurs, police, arrondis | à l'installation |
| [Pages]{.ui} | Éditeur visuel de pages | parfois |
| [Import / export de pages]{.ui} | Déplacer des pages d'un site à l'autre, garder jusqu'à 50 versions de chaque page | parfois |
| [Mentions légales]{.ui} | Textes légaux, par langue | une fois |
| **Extensions** | | |
| [Plugins]{.ui} | Installer depuis la marketplace, activer, approuver, mettre à jour | parfois |
| **Système** | | |
| [Mises à jour]{.ui} | Mettre la plateforme à jour | régulièrement |
| [Pipeline]{.ui} | Télécharger le pack (ch. 4 à 8) | à chaque nouveau pack |
| [Sécurité]{.ui} | Mot de passe, permissions | rarement |
| [Documentation]{.ui} | Lire les guides publiés | à la demande |

![Le panneau d'administration, onglet Datasets ouvert (jeu de démonstration).](img/ch14/admin-overview.png){.shot width=70%}

::: legend
| n | ce que c'est |
|---|---|
| 1 | Groupe [Données]{.ui} : les jeux de données, leur contrôle et leur stockage |
| 2 | Groupe [Site public]{.ui} : apparence, textes et pages vus par les visiteurs, y compris [Import / export de pages]{.ui} |
| 3 | Groupe [Extensions]{.ui} : un seul onglet, [Plugins]{.ui} |
| 4 | Groupe [Système]{.ui} : mises à jour, sécurité, documentation |
| 5 | Fil d'Ariane : groupe puis onglet courant |
| 6 | Thème clair / sombre du panneau |
| 7 | Langue : français, anglais, espagnol, néerlandais |
| 8 | Déconnexion |
| 9 | [Réduire]{.ui} : replier le menu sur ses icônes |
| 10 | [← Explorer]{.ui} : le site public, dans un nouvel onglet |
:::

::: remember
Deux onglets commencent par « Mises à jour » : [Mises à jour des données]{.ui} (groupe Données : remettre **vos datasets** au format actuel) et [Mises à jour]{.ui} (groupe Système : mettre à jour **la plateforme**). Ne les confondez pas.
:::

::: tip
Une pastille orange « Modifications non sauvegardées » s'allume en haut dès qu'un onglet contient des changements pas encore enregistrés. <kbd>Ctrl</kbd>+<kbd>S</kbd> enregistre l'onglet visible parmi cinq : [Datasets]{.ui}, [Types de données]{.ui}, [Identité]{.ui}, [Apparence]{.ui} et [Mentions légales]{.ui}.
:::



## 14.3 Mettre un dataset en ligne

Le pipeline (chapitres 4 à 8) produit **un dossier**. Il y a deux façons de le déposer sur le serveur.

![Deux chemins pour mettre un dataset en ligne.](img/ch14/flux-dataset.svg){width=100%}

::: example
**Voie A** : vous copiez le dossier dans `DATA_WEB/3d/` par FTP. Le dataset apparaît tout de suite : le catalogue est recalculé à chaque requête à partir des fichiers `metadata.json`, il n'y a rien à régénérer.
:::

### L'onglet Import, pas à pas

![L'onglet Import, avant le dépôt d'un dossier.](img/ch14/admin-import.png){.shot width=66%}

[1]{.callout-num} Zone de dépôt : glissez le dossier ou cliquez sur [Choisir un dossier]{.ui} · [2]{.callout-num} Rappel : transit par un dossier privé, seuls les fichiers attendus sont acceptés. Une fois le dossier déposé, l'onglet affiche la progression globale (pourcentage, volume, vitesse, temps restant) et une carte par dataset avec son état et ses boutons [Éditer]{.ui}, [Vérifier]{.ui}, [Publier]{.ui}, [Supprimer]{.ui}.

Les états d'un dataset en cours d'import :

| État affiché | Ce que cela veut dire |
|---|---|
| [Envoi — non éditable]{.pill .amber} | les fichiers indispensables à l'ouverture ne sont pas tous là |
| [Envoi — éditable]{.pill .blue} | ouvrable en basse résolution : renommez, réglez les canaux pendant que le reste arrive |
| [Envoyé — à publier]{.pill .green} | transfert complet et vérifié ; il reste à publier |
| [Interrompu]{.pill .grey} | redéposez le même dossier pour reprendre ; sans reprise, le transfert est purgé au bout de 7 jours |

L'import accepte les arbres au **format 6** (ceux que produit le pipeline 0.23.0 ou une version plus récente, ou l'outil `tools/convert_dataset.py`) comme au format 5. Un fichier qui n'appartient pas au format de l'arbre (une copie de qualité d'un autre format, par exemple) est refusé. Le bouton [Éditer]{.ui} ouvre l'aperçu d'un dataset encore en cours d'import, qui s'affiche comme un dataset publié.

::: analogy
**Un déménagement par camion-navette.** Le dossier part en petits cartons numérotés (blocs de 8 Mio) vers un entrepôt privé. Si le camion tombe en panne, on repart au dernier carton livré. Les cartons les plus utiles (fiche, plan, vue grossière) partent en premier : on peut commencer à décorer avant que tout soit arrivé.
:::

::: warning
Un dataset publié par l'Import est **masqué par défaut**. Allez dans [Datasets]{.ui} puis activez l'œil (ou l'interrupteur [Visibilité]{.ui}) pour le montrer au public.
:::

::: note
**Deux garde-fous du transfert.**

- Un bloc refusé comme trop gros par un proxy ou un pare-feu (HTTP 413) réduit la taille des blocs pour le reste de la session du navigateur, jusqu'à 256 Kio au minimum. Les octets déjà stockés sont conservés : redéposez le dossier pour reprendre (« Taille de bloc réduite à {n} — relancez le dossier pour reprendre. »).
- Un second [Publier]{.ui} du même import (un double clic, deux onglets) est refusé. Si le dataset existe déjà, le panneau demande s'il faut le remplacer ; sinon il dit « Publication refusée : {reason} ».
:::

::: tip
Un dataset qui n'est pas au dernier format, ou dont le transfert est incomplet, se signale dans [Intégrité des données]{.ui} (section 14.9). L'import ne le répare pas à votre place.
:::

## 14.4 Éditer un dataset

Cliquez un dataset dans la liste de l'onglet [Datasets]{.ui} : l'aperçu s'ouvre au centre, les réglages à droite. Voici ce que vous pouvez y régler :

| Section | Ce que vous y décidez |
|---|---|
| [Visibilité]{.ui} | visible ou masqué dans l'explorateur (**appliqué immédiatement**) |
| [Identification]{.ui} | nom d'affichage, stade, embryon, description |
| [Galerie d'images]{.ui} | jusqu'à 40 images (8 Mo max) avec légendes, affichées dans le viewer |
| [Calibration physique]{.ui} | taille du voxel X, Y, Z en µm |
| [Paramètres d'affichage]{.ui} | exposition par défaut |
| [Plage temporelle visible]{.ui} (Live seulement) | la première et la dernière image qu'un visiteur peut atteindre ; l'acquisition et ses téléchargements restent entiers (chapitre 12) |
| [Orientation]{.ui} | sens de l'échantillon, repère de référence, axes affichés, vue par défaut |
| Canaux (dans l'aperçu) | nom, couleur, min, max, gamma de chaque canal |

::: remember
Ce que l'éditeur enregistre est un **réglage** : il est fusionné dans le `metadata.json` du dataset. Le panneau ne touche jamais aux pixels du niveau natif. La position de la caméra, le mode de rendu ou le plan de coupe ne sont pas conservés : ils appartiennent au visiteur.
:::

Le bouton [Redéfinir la preview]{.ui} (sous l'aperçu) fait de la vue actuelle la vignette de l'explorateur. L'orientation 3D (axes, vue par défaut) est expliquée au chapitre 12.

L'éditeur refuse ce qui abîmerait un dataset, avec un message plutôt qu'un changement silencieux :

| Situation | Ce que fait le panneau |
|---|---|
| Une taille de voxel égale à 0, négative ou qui n'est pas un nombre | refusée à [Sauvegarder]{.ui} : « La taille du voxel doit être un nombre positif. » (un champ vide garde la valeur précédente) |
| [Sauvegarder]{.ui} pressé pendant que le dataset suivant se charge encore | refusé : « Le dataset est encore en cours de chargement, réessayez dans un instant. » (les réglages d'un dataset n'atterrissent jamais dans un autre) |
| Un `metadata.json` abîmé | la ligne affiche [⚠ Métadonnées illisibles]{.pill .amber} ; l'éditeur ne s'ouvre pas et le fichier n'est pas touché |
| Une fenêtre de 860 px de large ou moins | la colonne d'aperçu est masquée ; l'orientation et la vue par défaut, qui se règlent en regardant le volume, attendent une fenêtre plus large |

## 14.5 Mises à jour des données

La façon dont les datasets sont stockés a évolué **six fois** (**formats 1 à 6**, voir chapitre 7). Un ancien dataset reste lisible, mais il peut être **mis au format actuel sans repasser par le pipeline**, comme on met à jour un logiciel.

| Étape | Ce qu'elle ajoute |
|---|---|
| 1 → 2 | `planes/` : un fichier par plan, coupes XY natives rapides dans le Studio |
| 2 → 3 | `mips/` : projection max de chaque couche de 64 plans, figures z-stack rapides |
| 3 → 4 | pyramide de briques v3 : 66³ avec une bordure d'un voxel, index binaire |
| 4 → 5 | matrice : niveaux qui gardent toutes les tranches, cinq compressions, copies de coupe |
| 5 → 6 | **une seule qualité d'affichage** : WebP qualité 30 à chaque niveau, et le sans perte gardé à côté |

::: note
Au format 6, chaque niveau est stocké **deux fois** : en WebP qualité 30, ce que vous voyez à l'écran, et sans perte, ce que lisent les exports. Les copies intermédiaires du format 5 disparaissent. Les coupes rapides (plans XY, XZ, YZ et cubes de coupe) restent sans perte.
:::

::: why
Le niveau natif est conservé voxel pour voxel dans la version sans perte : rien de vos mesures n'est perdu. La nouvelle version s'écrit **à côté** de l'ancienne, et l'ancienne n'est retirée qu'une fois la nouvelle complète. Une mise à jour interrompue reprend là où elle s'est arrêtée.
:::

- Un dataset produit par le pipeline **0.23.0 ou une version plus récente** est déjà au format 6 : cette page ne lui propose rien.
- Un dataset au format 4 ou 5 est converti **étape par étape** jusqu'au format 6 (la carte indique « étape 2 sur 3 », par exemple).
- Sur un hébergement PHP, les étapes 4 → 5 et 5 → 6 se font **par défaut dans le navigateur**, plus rapide. Le serveur PHP sait aussi les faire : choisissez [Le serveur]{.ui} sur la carte du dataset.

![L'onglet Mises à jour des données pendant une conversion (jeu de démonstration).](img/ch14/dupd-running.png){.shot width=65%}

::: legend
| n | ce que c'est |
|---|---|
| 1 | [Pause]{.ui} |
| 2 | Les deux files : ce navigateur et le serveur, chacune avec son dataset en cours |
| 3 | La carte d'un dataset, avec son chemin de formats et ses étapes |
| 4 | Le choix de l'exécutant, dataset par dataset (verrouillé pendant l'exécution) |
| 5 | La progression |
| 6 | [Annuler]{.ui} (la croix) |
:::

Le détail est dans le *Guide de l'administrateur*, chapitre 5.

### Ce que vous voyez dans l'onglet

| Élément | Ce qu'il fait |
|---|---|
| [Analyse des jeux de données]{.ui} | à l'ouverture, l'onglet lit les datasets un à un : barre de progression, dataset en cours, temps restant. Les listes se remplissent au fur et à mesure et les premières lignes sont déjà utilisables |
| [Actualiser]{.ui} / [Arrêter]{.ui} | relance l'analyse, ou l'interrompt |
| [À vérifier]{.ui} | les datasets qui ont un problème et rien à convertir, chacun avec sa raison en une phrase |
| [Tout mettre à jour]{.ui} | lance toutes les mises à jour en attente, en file ; disponible une fois l'analyse terminée |
| [Test de vitesse]{.ui} | 5 s : les deux exécutants convertissent le même bloc de test (une brique 64³ synthétique) en même temps. Le plus rapide est proposé par défaut (★). Il attend la fin de l'analyse |
| [Ce navigateur]{.ui} / [Le serveur]{.ui} | le choix d'exécutant de **chaque** dataset ; deux datasets sur des exécutants différents avancent en même temps |
| [Pause]{.ui} / [Reprendre]{.ui} | arrête ou relance la file, sans rien perdre |
| [Mettre à jour]{.ui}, [Reprendre]{.ui}, [Réessayer]{.ui}, [Réparer]{.ui} | le bouton de la carte selon l'état du dataset |
| [En arrière-plan]{.ui} | confie le dataset au serveur, qui le convertit même page fermée (voir plus bas) |
| [Annuler]{.ui} (croix) | abandonne la progression ; le dataset reste tel quel |
| [Historique]{.ui} | le journal des mises à jour et des redémarrages |

::: tech
- **Progression** : elle commence à 0 %. Une unité sans donnée (par exemple une brique vide) est comptée comme faite et affichée à part : « N sans données, déjà terminées ».
- **Ce navigateur** : jusqu'à **4 workers**, deux seulement si le navigateur annonce moins de 8 Go de mémoire, et jamais plus de la moitié des cœurs du processeur. Chaque worker traite deux unités à la fois.
- **Régulateur réseau** : une seule file de requêtes est partagée par les onglets du même navigateur ; l'onglet ralentit lui-même si l'hébergeur répond lentement ou renvoie une erreur 429 ou 503.
:::

### Quand ça s'arrête, et quand ça repart

Un échec (un worker qui plante, une unité qui échoue encore et encore, un lien perdu) **relance la mise à jour toute seule**, après 10 s, 30 s, 1 min, 2 min, puis 5 min. La reprise part du journal : rien n'est recalculé.

- Elle **s'arrête** après cinq tentatives sans aucune unité terminée entre-temps. Le bouton [Réessayer]{.ui} la relance à la main.
- Elle **ne se relance pas** dans trois cas : une unité que le serveur ne peut pas convertir dans son délai, l'absence d'exécutant capable, une préparation qui échoue. Une session expirée demande de vous reconnecter.

::: tech
**Après le point de non-retour.** Dès que la dernière étape d'une conversion a mis le nouvel arbre en place, la tâche ne peut plus qu'avancer : [Réessayer]{.ui} la termine et [Annuler]{.ui} est refusé (`finalize_in_progress`), si bien qu'un dataset n'est jamais laissé à moitié converti. Deux autres refus nomment leur cause : le serveur ne peut pas verrouiller le fichier journal de la tâche (`lock_unavailable` : vérifiez les permissions de `uploads/migrations`) ou, sur PHP, une unité convertie dépasse la mémoire du serveur (relevez `memory_limit`).
:::

::: warning
**Gardez l'onglet ouvert** pendant une mise à jour lancée avec [Mettre à jour]{.ui}. Le quitter la met en pause ; rien n'est perdu, vous reprenez plus tard. Un autre onglet du même navigateur ne peut pas mettre le **même** dataset à jour : il affiche « Dans un autre onglet ». N'ouvrez pas non plus plusieurs onglets pour accélérer : un hébergeur a déjà bloqué l'adresse d'un opérateur qui lançait trop de requêtes.
:::

### Convertir avec la page fermée

Le bouton [En arrière-plan]{.ui} d'un dataset le confie au serveur, qui avance seul, étape par étape. L'encadré de l'onglet dit où vous en êtes :

- [La conversion en arrière-plan est active]{.ui} : vous pouvez fermer la page. C'est toujours le cas sur un serveur Python.
- [Pas encore de conversion en arrière-plan]{.ui} : sur un hébergement PHP, il faut d'abord programmer une **tâche planifiée**. L'encadré donne la ligne à copier ; le chapitre 18 (section 18.19) explique comment faire.

Un dataset envoyé en arrière-plan n'est plus piloté par la page : il sort de [Tout mettre à jour]{.ui}. [Retirer de l’arrière-plan]{.ui} vous le rend. En cas d'échec, [Détails techniques]{.ui} contient ce que le serveur a répondu, avec un bouton [Copier]{.ui} pour l'envoyer à la personne qui maintient la plateforme. → chapitre 17, section 17.19.

### Conserver la version précédente

Une case à cocher (replier la liste « Conserver la version précédente ») garde, pour les mises à jour **3 → 4** et **4 → 5**, les anciennes briques à côté des nouvelles. Le viewer peut afficher l'une ou l'autre (outil *Chunk debug*) pour comparer. Cela prend autant de place que les briques de chaque dataset : supprimez-les ensuite depuis la liste [Versions précédentes conservées]{.ui} une fois la comparaison faite.

::: note
Ces mises à jour ne sont **pas obligatoires**. Un ancien dataset reste lisible par le viewer ; la mise à jour améliore l'affichage et accélère certaines opérations du Studio. Les datasets **en cours d'import** n'apparaissent pas ici : leur contrôle est dans [Intégrité des données]{.ui}.
:::

## 14.6 Plugins : un onglet, une marketplace

Les plugins sont les outils du viewer (chapitre 12). Ils **ne sont pas livrés avec la plateforme** : on les installe à la demande, comme dans une boutique d'applications. Tout se passe dans l'onglet [Plugins]{.ui}.

| Où | Ce que vous y faites |
|---|---|
| **La liste** | quatre cartes (Outils, Canaux, Modes de rendu, [Vues du Studio]{.ui}) ; par plugin : logo, description, interrupteur, étiquette de confiance (`intégré`, `approuvé`, `sandbox`, `non fiable`…) |
| **La page d'un plugin** (cliquez son nom) | sa description illustrée, sa version, sa source, sa compatibilité, ses [Notes de version]{.ui} ; approuver, mettre à jour, [Désinstaller]{.ui} |
| [Marketplace]{.ui} | parcourir, chercher et installer des plugins ; ajouter une autre marketplace |
| [Télécharger un plugin custom]{.ui} | **envoyer** au serveur le `.zip` d'un plugin, sans passer par FTP |

- La marketplace officielle est **signée** : un plugin non vérifié n'est jamais installé (chapitre 19). L'installation demande votre **mot de passe**, puis le plugin est installé et approuvé.
- Un plugin venu d'**ailleurs** (une autre marketplace, un `.zip`) arrive **inactif** : vous l'approuvez à la main.
- Avant une mise à jour, [Nouveautés]{.ui} liste ce que change chaque version.
- La marketplace officielle compte **30 plugins**. Deux se distinguent : **Graphs** (graphiques du dataset affiché, aussi dans la page Comparer) et **Advanced Studio**, la seule vue du Studio (traitement de style ImageJ d'une figure du Studio, chapitre 13A ; il exige la plateforme 1.88.0 ou plus récente).
- Certains plugins n'apparaissent pas dans l'aperçu de l'onglet Datasets, ni dans la page Comparer : ils ne se déclarent compatibles qu'avec la page complète. Advanced Studio en fait partie. Ce n'est pas une panne.
- Une seule opération sur les plugins à la fois : pendant une installation ou une mise à jour, une seconde est refusée avec « Une opération sur les plugins est déjà en cours. » (chapitre 15).


## 14.7 Mettre à jour la plateforme {.page}

Depuis [Système › Mises à jour]{.ui}, un bouton lance la mise à jour. Ce qui se passe derrière a été pensé pour qu'**un site ne reste jamais cassé**.

![La bascule de mise à jour et son filet de sécurité.](img/ch14/mise-a-jour-plateforme.svg){width=100%}

::: analogy
**Le déménagement bleu-vert.** On monte le nouvel appartement à côté de l'ancien, on vérifie que l'eau et l'électricité marchent, et seulement alors on y emménage. Si quelque chose cloche, on retourne dans l'ancien, resté intact.
:::

- La carte [Source des mises à jour]{.ui} dit **d'où** viennent les versions : le dépôt officiel, ou un **fork** (une variante de la plateforme publiée par quelqu'un d'autre) que vous avez choisi de suivre. Laissez-la sur [Officiel]{.ui} sauf raison précise. → chapitre 18, section 18.21.
- L'onglet affiche les **notes de version** de chaque version qui sera installée, et vérifie vos plugins avant : ceux qui seraient incompatibles sont mis de côté, puis réactivés plus tard.

::: warning
Ce filet de sécurité complet (bascule vérifiée par une sonde de santé, **retour automatique** à l'ancienne version) existe sur un serveur **Python**. Sur un hébergement **PHP**, la mise à jour se fait en une seule requête, avec la même vérification d'empreinte SHA-256 et de signature, mais **sans retour automatique** : les fichiers déjà copiés restent en place. → chapitre 18.
:::

- Il montre aussi la version du **pack Pipeline** (onglet [Pipeline]{.ui}) : c'est un autre logiciel, qui s'installe sur le poste de traitement, pas sur le serveur.
- Une carte d'avertissement, « Le serveur exécute un code plus ancien que ses fichiers », apparaît quand le serveur fait encore tourner le code d'une version antérieure à celle des fichiers de son disque (un cache de l'hébergeur a gardé l'ancien code). Elle nomme les deux versions et le remède qui convient ; les installations de plugins sont refusées tant que ce n'est pas corrigé. → chapitre 18 et *Guide de l'administrateur*, §14.6.

## 14.8 Personnaliser le site (marque blanche)

Lumen3D n'est pas lié à un laboratoire : tout ce que le public voit se règle sans écrire de code.

| Onglet | Ce que vous y personnalisez |
|---|---|
| [Identité]{.ui} | nom de l'instance, nom du « spécimen » (embryon, organe…), accroche, pied de page, liens du menu |
| [Apparence]{.ui} | couleur de marque, police, arrondis, avec aperçu en direct |
| [Pages]{.ui} | éditeur visuel : sections, colonnes, widgets ; sauvegarde automatique du brouillon |
| [Import / export de pages]{.ui} | les **versions** de chaque page (jusqu'à 50 ; en activer une garde d'abord une copie de la page en ligne) et le transfert de pages entre sites, vérifié avant toute écriture (chapitre 16) |
| [Mentions légales]{.ui} | sections de texte, une langue à la fois |
| [Types de données]{.ui} | le **nom** donné à « 3d », « 2d » et « live » dans les badges et les filtres |

::: note
Renommer un type de données ne change que le **texte affiché** : jamais les dossiers, les identifiants ni les adresses. Le nom du spécimen et des types s'adapte automatiquement dans tout le site.
:::

## 14.9 Vérifier l'intégrité des données

L'onglet [Intégrité des données]{.ui} contrôle chaque dataset, **publié ou en cours d'import**, sans rien modifier.

::: tldr
- Un contrôle en **lecture seule** : il ne répare rien et n'écrit rien.
- Il dit ce qui **manque**, ce qui **traîne** en trop, et si le dataset est au **dernier format** (6).
- Chaque constat dit comment le corriger, en quatre langues.
:::

### Lancer le contrôle

Rien ne se lance à l'ouverture de l'onglet : cliquez [Lancer le diagnostic]{.ui}. Le bouton devient [Relancer]{.ui} ensuite. Le tableau se remplit au fur et à mesure (deux datasets à la fois) ; le compteur en haut affiche l'avancement.

| Carte | Ce qu'elle compte |
|---|---|
| [Sains]{.ui} | datasets sans constat |
| [Avertissements]{.ui} | datasets à corriger sans urgence : vignette absente, format ancien, fichiers en trop, mise à jour interrompue |
| [Erreurs]{.ui} | datasets dont un élément indispensable manque ou est abîmé (`metadata.json`, manifest, pack, index, image de galerie listée) |
| [Dernier format]{.ui} | le numéro du format le plus récent (6) |

Un dataset est « en erreur » dès qu'un de ses constats est une erreur ; les simples **informations** (par exemple un ancien arbre de briques conservé) ne comptent pas.

Une case [Seulement les datasets avec des constats]{.ui} masque les datasets sains.

Si vous convertissez des datasets puis revenez sur l'onglet, il relit de lui-même les seules lignes qu'une mise à jour a pu changer. L'heure du diagnostic est affichée ([Vérifié à …]{.ui}).

### Ce qui est vérifié

| Famille | Exemples de constats |
|---|---|
| Métadonnées | `metadata.json` absent ou illisible ; « type » ou « id » qui ne correspond pas au dossier |
| Images | `thumbnail.webp` absent ; `image.webp` ou `preview.webp` absent (photographies 2D) |
| Briques | manifest absent ; un pack nommé par le manifest est absent ou plus court ; un index ne correspond pas à son empreinte |
| Galerie et suivi | image de galerie listée et absente ; fichier de galerie non listé ; fichier de suivi cellulaire absent |
| Restes | une mise à jour des données arrêtée avant la fin (une **erreur** si le dataset ne peut plus s'ouvrir) ou encore en cours (simple information) ; un ancien arbre de briques conservé ; des fichiers que l'import n'accepterait pas |
| Format | pas au dernier format (conversion en attente) ; une structure à réparer |
| Import en cours | fichiers pas entièrement reçus ; fichiers jamais prévus ; un dataset publié du même nom existe déjà |

Un import en cours est jugé avec **la même validation que la publication** : ce que le contrôle signale est donc ce qui bloquerait la publication.

### Lire un constat

- Chaque ligne a un **état** (OK, avertissement, erreur), son type, son format et le nombre de constats.
- [Détails]{.ui} déplie la liste : le message, les fichiers concernés, leur taille, puis une ligne **Pour corriger :**.
- [Revérifier]{.ui} relance le contrôle **de ce seul dataset**, sur place, sans toucher au reste du tableau.

::: tip
Une réparation de format ou de structure se fait dans [Mises à jour des données]{.ui} (section 14.5). Un fichier en trop se supprime en SFTP, ou par une réimportation. Le contrôle ne fait jamais le travail à votre place.
:::

::: warning
Si le contrôle lui-même échoue, la ligne le dit : le code HTTP et le début de la réponse, ou, sur un hébergement PHP, l'erreur fatale (mémoire ou temps dépassés). Revérifier ce dataset seul suffit souvent. Si le message parle de mémoire ou de temps, la limite de PHP doit être relevée par l'hébergeur.
:::

## 14.10 Surveiller le stockage

L'onglet [Stockage]{.ui} répond à une question simple : **où part le disque** ?

![L'onglet Stockage : la barre du volume, les cartes et le tableau par dataset.](../admin-guide/img/tab-storage.png){.shot width=70%}

::: legend
| n | ce que c'est |
|---|---|
| 1 | [Recalculer]{.ui} : nouvelle mesure tout de suite |
| 2 | La barre de répartition du volume, segment par segment |
| 3 | La carte [Capacité totale]{.ui} (à côté : [Occupé]{.ui} et [Disponible]{.ui}) |
| 4 | La carte [Données publiées]{.ui} (une ligne par type) |
| 5 | Le tableau [Par dataset]{.ui} |
:::

::: tldr
- Trois chiffres au sommet : capacité totale, occupé, disponible.
- Ce qui est occupé est rangé en **données publiées**, **imports et corbeille**, **plateforme et code**, et le reste du volume.
- Le calcul de l'occupation est gardé **10 minutes** ; le disque libre est lu à chaque ouverture.
:::

### Le volume

| Chiffre | Ce qu'il veut dire |
|---|---|
| Capacité totale | la taille du volume qui héberge l'installation |
| Occupé | ce qui est utilisé, avec sa part de la capacité |
| Disponible | l'espace **libre réel** du volume |

La barre colorée montre la répartition, segment par segment :

| Segment | Ce qu'il regroupe |
|---|---|
| Données publiées | les dossiers `DATA_WEB/` des trois types (3d, 2d, live) |
| Imports & corbeille | les imports en cours, la corbeille, les migrations et les journaux d'import |
| Plateforme & code | le code, les bibliothèques embarquées, la documentation, les journaux du serveur |
| Autres sur le volume | ce que le volume contient d'autre que la plateforme, si le volume est partagé |
| Disponible | l'espace libre |

::: note
« Autres sur le volume » est calculé par soustraction : l'espace utilisé du volume moins ce que la plateforme compte. « Disponible » est l'espace libre réel ; un quota plus strict de l'hébergeur n'y apparaît pas. Les liens durs ne sont comptés qu'une fois, et les liens symboliques ne sont pas suivis.
:::

### Les cartes et la table

| Carte | Contenu |
|---|---|
| Données publiées | une ligne par type (3d, 2d, live) avec son nombre de datasets, puis « Autres fichiers » |
| Imports & corbeille | Imports en cours, Corbeille (60 jours), Migrations de données, Journaux d'import |
| Plateforme & code | Plugins, Bibliothèques embarquées, API serveur, Traductions, Documentation, Pipeline de prétraitement, etc. |
| Par dataset | une ligne par dataset : nom, type, taille, nombre de fichiers, part, puis le détail par dossier |

Dans la table [Par dataset]{.ui}, le détail sort les quatre plus gros dossiers de premier niveau du dataset (par exemple `bricks`, `planes`, `mips`, `download`, `gallery`).

[Recalculer]{.ui} refait l'inventaire tout de suite, au lieu d'attendre les dix minutes. À utiliser après un import ou une suppression.

::: tip
Le plus gros poste est souvent `bricks` (les briques de chaque niveau, dans chaque dataset). La **corbeille** garde un dataset supprimé pendant 60 jours avant de le libérer : son poids reste compté jusque-là.
:::

::: see
- La façon dont un dataset est rangé sur le disque : chapitre 7.
- Les anciennes versions gardées par une mise à jour : section 14.5.
- Les fichiers anormaux qui gonflent un dataset : section 14.9.
:::

::: see
Pour le détail de chaque écran, des messages d'erreur et des cas particuliers, consultez le « **Guide de l'administrateur** » (onglet [Documentation]{.ui}). Pour la sécurité du panneau, voir le chapitre 19.
:::
