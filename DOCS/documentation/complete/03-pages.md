# 3. Le tour des pages

::: chapter-intro
- Le site public compte quatre grandes pages : **Accueil**, **Explorateur**, **Viewer** (3D et Live) et **Comparer**, plus la page **2D** et les pages **À propos** / **Mentions légales**.
- On passe de l'une à l'autre par la barre du haut ou par les boutons des fiches ; **l'adresse (URL)** d'une page retient quel jeu de données est ouvert, et même votre vue.
- Chaque section ci-dessous montre une vraie capture d'écran (jeu de démonstration) avec des repères numérotés.
:::

## 3.1 La carte des pages

![Les pages publiques et leurs liens. Les flèches pleines sont des clics ; les pointillés, des liens directs.](img/ch03/carte-navigation.svg){width=95%}

Toutes les pages publiques partagent la même barre du haut : le logo, les quatre liens, puis trois boutons à droite : **langue**, **filtre pour daltoniens** et **thème clair/sombre**.

Une adresse qui ne mène à aucune page (un lien mal saisi, une page supprimée) affiche une **page 404** au style du site : un grand « 404 », [Page introuvable]{.ui} et deux boutons, [Retour à l’accueil]{.ui} et [Explorateur]{.ui}.

::: note
Les captures de ce document sont en français et en thème sombre. Le nom du site (« IRIBHM — ULB »), les couleurs et même les textes de l'accueil sont ceux de l'instance photographiée : une autre institution peut les avoir changés (chapitre 16).
:::

## 3.2 L'Accueil {.page}

C'est la vitrine : un message d'accueil, quelques chiffres et trois cartes, une par type de données.

![Page d'accueil (index.html).](img/ch03/accueil.png){.shot width=76%}

::: legend
| n | ce que c'est |
|--|----------------------|
| 1 | La barre de navigation : Accueil, Explorateur, Comparer, À propos. |
| 2 | Le titre : « Explorez les embryons ». Le mot « embryons » vient d'un réglage de l'instance. |
| 3 | [Explorer les données]{.ui} ouvre l'Explorateur ; [En savoir plus]{.ui} ouvre À propos. |
| 4 | Les compteurs : jeux de données, embryons, cellules suivies, régions. Ils se calculent sur le catalogue publié, et affichent « — » quand il est vide ou n'a pas pu être chargé. |
| 5 | Les cartes de types : un clic ouvre l'Explorateur déjà filtré (`explorer.html?type=3d`). |
:::

En dessous, la section [Jeux de données en vedette]{.ui} met en avant trois jeux choisis automatiquement (le suivi le plus riche, le volume le plus profond…). Si le catalogue ne peut pas être chargé, cette section affiche [Impossible de charger les jeux de données]{.ui} et propose [Réessayer]{.ui}. L'administrateur peut remplacer toute l'accueil par une page de son cru.

::: note
**Sur un téléphone.** Sous 900 pixels de large, les liens de la barre du haut se replient derrière un bouton de menu (☰, info-bulle [Menu de navigation]{.ui}) ; Échap, un clic à côté ou un lien le referme (chapitre 16).
:::

## 3.3 L'Explorateur {.page}

L'Explorateur liste les jeux publiés. Les jeux **masqués** n'y figurent pas.

![Explorateur de données (explorer.html).](img/ch03/explorateur.png){.shot width=70%}

::: legend
| n | ce que c'est |
|--|----------------------|
| 1 | La recherche : elle cherche dans le nom, la description, les noms de canaux, le stade et l'embryon. |
| 2 | Le filtre [Type de données]{.ui} : 3D, Live ou 2D. |
| 3 | Le filtre [Stade]{.ui} : [Tous les stades]{.ui}, puis une entrée par stade présent (E8, E8.5, E9…). [Effacer les filtres]{.ui} remet tout à zéro. |
| 4 | Le tri ([Nom (A-Z)]{.ui}, [Nom (Z-A)]{.ui}, [Plus récents d'abord]{.ui}, [Stade (le plus précoce)]{.ui}) et le choix grille / liste ; à côté, le nombre de résultats. |
| 5 | Une fiche : miniature, type, pastilles, nom, description, stade et date. |
:::

Sur chaque fiche, trois actions :

- [Voir]{.ui} ouvre le viewer (ou la page 2D pour une photographie) ;
- [Comparer]{.ui} ajoute le jeu à la page Comparer ;
- [Télécharger]{.ui} ouvre le centre de téléchargement du jeu (originaux et exports, quand l'administrateur les a joints).

Quand la liste est vide, l'Explorateur dit pourquoi : une icône de nuage avec [Impossible de charger les jeux de données]{.ui} et [Réessayer]{.ui} (le catalogue n'a pas pu être joint), [Aucun jeu de données pour le moment]{.ui} (rien n'est publié), ou [Aucun résultat trouvé]{.ui} (votre recherche ou vos filtres ne correspondent à rien).

::: tip
Les pastilles de la fiche en disent long : **Web** (affichable), **Brut** (fichier d'origine à télécharger), **Suivi** (cellules suivies), **Lié** (d'autres jeux sont rattachés, par exemple une photographie du même embryon).
:::

## 3.4 Le viewer 3D {.page}

C'est le cœur de la plateforme. Ouvrez un jeu 3D : le volume apparaît d'abord flou puis s'affine.

![Le viewer sur un jeu 3D (viewer.html?id=3d/…).](img/ch03/viewer-3d.png){.shot width=92%}

::: legend
| n | ce que c'est |
|--|----------------------|
| 1 | Groupe **Outils** : [Naviguer]{.ui} (par défaut), [Couper à travers le volume]{.ui}, [Mesurer la distance]{.ui}, [Graphiques]{.ui} (graphiques du jeu affiché, chapitre 12). |
| 2 | Groupe **Exporter** : [Centre de téléchargement]{.ui}, [Capture d'écran]{.ui}. |
| 3 | Groupe **Visuels** : grille, axes, axes d'orientation, masquer le volume, débogage des briques. |
| 4 | Groupe **Dispositions** : [Mode présentation]{.ui}, [Décomposer par canal]{.ui}, [Explorateur Z-Stack]{.ui}. |
| 5 | Panneau [Canaux]{.ui} : une ligne par canal (case, couleur, histogramme réglable). |
| 6 | [Qualité de Rendu]{.ui} : la liste des résolutions (sur un jeu au format 6, la case [Chargement rapide]{.ui} choisit la version compressée ou sans perte) ; sur un jeu au format 5, deux listes, [Résolution]{.ui} et [Qualité]{.ui}. La ligne dessous donne la qualité réellement affichée (chapitre 10). |
| 7 | Quatre boutons sur le volume : centrer l'échantillon, réinitialiser la vue, exporter la vue en PNG, réinitialiser l'espace de travail. |
:::

**Bouger** : glisser = tourner ; <kbd>Maj</kbd> + glisser (ou bouton droit) = déplacer ; molette = zoomer ; deux doigts = déplacer et pincer.

Sous les canaux, le panneau [Affichage]{.ui} règle le [Mode de rendu]{.ui} (par défaut « Fluorescence (type Imaris) »), la [Visibilité (exposition)]{.ui} et l'[Arrière-plan]{.ui}. Plus bas, [Échelle Physique]{.ui} règle la [Surcharge Z]{.ui} : elle étire l'affichage en Z, de ×0,25 à ×2, sans toucher aux mesures.

Avec [Décomposer par canal]{.ui} (groupe **Dispositions**), un cadre rouge posé sur la vue montre la zone que capture la figure ; l'export reprend le cadrage de l'écran (chapitre 12).

![Décomposer par canal (capture de test) : le cadre rouge sur la vue et les vignettes du panneau Séparer.](img/ch09/channel-split.png){.shot width=90%}

::: legend
| n | ce que c'est |
|--|----------------------|
| 1 à 3 | Les boutons de disposition et d'export du panneau [Séparer]{.ui} (chapitre 12). |
| 4 | Le cadre rouge : la zone de la vue que capture la figure. |
:::

::: note
Les boutons dépendent des **plugins installés** sur votre instance. Chapitre 12 : chaque outil ; chapitre 11 : couleurs et histogrammes. Quand le Studio avancé est installé, l'en-tête du Studio a un sélecteur [Simple]{.ui} / [Avancé]{.ui} : [Avancé]{.ui} ouvre des outils de type ImageJ sur la figure (chapitre 13A).
:::

::: note
**Quand un jeu ne s'ouvre pas.** Une carte [Erreur de chargement]{.ui} reste à l'écran avec une phrase simple (par exemple « La description de ce jeu de données n’est pas valide. ») et un lien [Retour à l’explorateur]{.ui} ; le détail technique va dans la console du navigateur. Si la page elle-même n'a pas démarré au bout de 20 secondes, une carte [Cette page met trop de temps à se charger]{.ui} propose [Recharger]{.ui} (chapitre 19).
:::

::: tip
**Partager votre vue.** L'adresse du navigateur se termine bientôt par `#state=…` : elle contient caméra, canaux, outil actif et mesures. Copiez-la, la personne qui l'ouvre peut [Ouvrir la vue enregistrée]{.ui}.
:::

## 3.5 Le viewer Live : la ligne de temps

Un jeu Live s'ouvre dans la même page. Deux choses s'ajoutent : la grande **ligne de temps** en bas, et, s'il a été suivi, la couche [Points de suivi]{.ui} dans le panneau des canaux. Sur un vrai time-lapse, la lecture **attend** que l'instant demandé soit chargé : vous voyez des images terminées, à la vitesse où elles arrivent (chapitre 10).

L'administrateur peut ne montrer qu'une partie d'une série : sa **plage temporelle visible**. La ligne de temps court alors de la première à la dernière image visible, et le jeu s'ouvre sur la première ; les numéros d'image restent ceux de l'acquisition (chapitre 12).

![Le viewer sur un jeu Live (jeu de démonstration à 4 instants, 50 cellules suivies). Le menu des outils est ouvert.](img/ch03/viewer-live.png){.shot width=80%}

::: legend
| n | ce que c'est |
|--|----------------------|
| 1 | Le menu des outils. Quand le titre est long ou la fenêtre étroite, les groupes se replient derrière le bouton ☰. Y figurent les outils de suivi (inspecter une cellule, distance entre cellules, graphiques, trajectoires, surface) et [Graphiques]{.ui}. |
| 2 | La couche [Points de suivi]{.ui} : taille et opacité des sphères, mitoses, fusions, couleur par région. |
| 3 | Lecture / pause et vitesse (en images par seconde ; chaque clic change de vitesse). |
| 4 | Le compteur : instant actuel / dernier instant (numérotés à partir de 0 ; avec une plage temporelle visible, le dernier numéro est la dernière image de la fenêtre). |
| 5 | Le curseur de temps ; la bande claire indique les instants déjà en mémoire. |
:::

## 3.6 La page 2D {.page}

Une photographie de stéréomicroscope, calibrée en micromètres. Pas de canaux ni de 3D : on déplace, on zoome, on mesure.

![La page 2D (2d.html?id=2d/…).](img/ch03/page-2d.png){.shot width=100%}

::: legend
| n | ce que c'est |
|--|----------------------|
| 1 | La barre d'outils : Naviguer, Mesurer ; Studio, téléchargement, planche, capture ; ajuster, résolution native 1:1, isoler le marquage ; navigation dans la collection. |
| 2 | La fiche du [Spécimen]{.ui} : stade, lignée, coloration, dissection, zoom, taille de pixel, champ. |
| 3 | La section [Mesures]{.ui} : cliquer deux points donne une distance en µm. |
| 4 | La barre d'échelle (ici 200 µm), qui suit le zoom. |
| 5 | Le zoom affiché, et la taille d'un pixel d'écran en µm. |
:::

- Molette = zoom, glisser = déplacer, double-clic = ajuster à l'écran.
- [Parcourir la collection]{.ui} ouvre une planche-contact de toutes les photographies ; ← et → passent à la suivante.
- La page affiche d'abord un aperçu léger, puis la résolution native dès qu'elle est prête.
- Sur un écran de 700 pixels de large ou moins, la page s'ouvre avec son panneau latéral replié.
- [Graphiques]{.ui} trace les couleurs de la photographie : histogrammes du rouge, du vert, du bleu, de la luminance ou de l'excès de bleu (le marquage X-gal), et couleur le long de X ou de Y (chapitre 12).

## 3.7 Comparer {.page}

Jusqu'à **quatre panneaux** côte à côte. Chaque panneau est un **vrai viewer** (ou une vraie page 2D) intégré : tout ce que vous savez faire dans le viewer, vous le faites ici, et on peut mélanger volumes et photographies.

![Comparer deux volumes et une photographie (jeux de démonstration).](img/ch03/comparer.png){.shot width=86%}

::: legend
| n | ce que c'est |
|--|----------------------|
| 1 | [Ajouter un jeu de données]{.ui} : ouvre une fenêtre de choix avec recherche et filtres par type. |
| 2 | Les outils communs (Naviguer, Couper, Mesurer…) : un clic s'applique à tous les panneaux. |
| 3 | [Studio]{.ui} : une figure composée de tous les panneaux. |
| 4 | [Exporter]{.ui} : la figure des panneaux sous forme d'image. |
| 5 | [Sauvegarder]{.ui} et [Restaurer]{.ui} l'espace de travail. |
| 6 | [Disposition Auto]{.ui} (colonnes, lignes, grille). |
| 7 | [Qualité auto]{.ui}. |
| 8 | **SYNC** : ce qui est synchronisé entre panneaux, [Plan Z]{.ui}, [Temps]{.ui}, [Caméra / vue]{.ui}, [Canaux]{.ui}, [Affichage]{.ui}. Tout est coché par défaut. |
| 9 | Le nom du jeu du panneau. |
| 10 | Les boutons propres à un panneau (grille, axes, orientation, volume, Z-stack), son réglage et sa fermeture. |
| 11 | [Graphiques]{.ui} : ouvre un tiroir sous les panneaux où chaque jeu répond à la même question, une couleur par jeu (chapitre 12). |
:::

- **Caméra / vue** coché : tourner un embryon fait tourner les autres, même calibrés différemment.
- **Temps** coché : des séries de longueurs différentes se suivent par la **fraction** de la ligne de temps que chacune montre, sa plage temporelle visible quand l'administrateur en a fixé une ; deux séries de même longueur sans fenêtre se suivent image par image.
- **Affichage** coché : la grille, les axes, le masquage du volume et le mode de rendu passent d'un panneau aux autres (les photographies sont laissées de côté).
- **Qualité auto** : les panneaux s'ouvrent à 512, puis montent un par un (jusqu'à 1024 pour deux volumes, 512 au-delà). Les panneaux se partagent la mémoire graphique de la machine : la page planifie avec 70 % du plus petit budget que les panneaux annoncent pour eux-mêmes (chapitre 13).
- Sur un écran de moins de 720 pixels de large, [Disposition Auto]{.ui} empile les panneaux dans une seule colonne défilante.
- Un seul volume à plusieurs canaux ? Le bouton [Décomposer]{.ui} le clone en un panneau par canal.
- L'adresse de la page (`#state=…`) retient les panneaux et leur disposition : copiez-la pour partager la comparaison.


## 3.8 À propos et Mentions légales

**À propos** présente le projet. Son contenu par défaut est une page modifiable par l'administrateur (éditeur de pages, chapitre 16). **Mentions légales** affiche le texte juridique saisi dans l'onglet [Mentions légales]{.ui} ; le lien du pied de page n'apparaît que s'il est activé.

![La page À propos.](img/ch03/a-propos.png){.shot width=66%}

::: note
Sur une installation neuve, les mentions légales sont un modèle à compléter (nom de l'organisation, adresse, hébergeur) : ce sont des champs entre crochets que l'administrateur remplit. Le lien du pied de page y est déjà activé, et la page affiche six sections de modèle : éditeur du site, protection des données & vie privée, cookies & stockage local, propriété intellectuelle, avertissement & responsabilité, contact.
:::

D'autres pages peuvent exister : l'administrateur peut créer des **pages personnalisées**, ouvertes par `page.html?slug=<nom>` et ajoutées à la barre du haut.

## 3.9 L'administration : un aperçu

L'administration vit dans `admpan.html` et demande un mot de passe. Elle n'est pas dans la barre publique. Voici seulement son allure ; le détail est au chapitre 14.

![Le panneau d'administration, onglet Datasets.](img/ch03/admin-apercu.png){.shot width=78%}

::: legend
| n | ce que c'est |
|--|----------------------|
| 1 | La famille **Données** du menu : jeux de données, import, mises à jour des données, intégrité, types, statistiques, stockage. |
| 2 | La famille **Site public**, dont [Import / export de pages]{.ui}. |
| 3 | La famille **Extensions** : un seul onglet, [Plugins]{.ui}, qui ouvre aussi la marketplace. |
| 4 | La famille **Système** : mises à jour, pipeline, sécurité, documentation. Le menu compte **17 onglets** en tout. |
| 5 | Où vous êtes : famille › onglet. |
| 6 | Le thème clair / sombre. |
| 7 | La langue. |
| 8 | La déconnexion. |
| 9 | [Réduire]{.ui} : replie le menu sur ses icônes. |
| 10 | [← Explorer]{.ui} : retour au site public. |
:::

## 3.10 Les adresses à connaître {.page}

Une adresse (URL) peut tout dire d'une page. Les plus utiles :

| Adresse | Effet |
|---|---|
| `viewer.html?id=3d/<dossier>` | ouvre un volume 3D (même forme pour `live/…`) |
| `2d.html?id=2d/<dossier>` | ouvre une photographie |
| `explorer.html?type=3d` | Explorateur déjà filtré (`3d`, `live` ou `2d`) |
| `compare.html?add=<id>&add=<id>` | Comparer avec ces jeux déjà posés (4 au plus) |
| `…#state=…` | la vue exacte (caméra, canaux, outils, mesures) : à copier pour partager |
| `page.html?slug=<nom>` | une page personnalisée |

::: warning
Les paramètres `hideHeader` et `panelIndex` servent à la page Comparer pour intégrer des pages sans leur en-tête ; ne les utilisez pas pour un usage normal.
:::

::: tip
**Raccourcis clavier** (viewer) : <kbd>V</kbd> ou <kbd>Échap</kbd> Naviguer ; <kbd>C</kbd> couper ; <kbd>M</kbd> mesurer ; <kbd>I</kbd> inspecter une cellule ; <kbd>D</kbd> distance entre cellules. Page 2D : <kbd>F</kbd> ajuster, <kbd>B</kbd> planche, ← → photographie précédente / suivante.
:::
