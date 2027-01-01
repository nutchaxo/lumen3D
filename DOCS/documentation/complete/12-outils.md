# 12. Les outils, un par un

::: chapter-intro
- Ce chapitre est le **mode d'emploi** de chaque bouton du viewer, de la page Comparer, de l'outil **Graphiques**, de la frise temporelle et de la page 2D.
- Chaque outil suit le même plan : **à quoi il sert**, **comment l'utiliser**, **ce qu'il fait vraiment** (en mots simples) et **ses limites**. La vue [Avancé]{.ui} du Studio (ImageJ dans le Studio) a ses propres chapitres, 13A et 13B.
- Toutes les captures montrent le **jeu de démonstration** (embryons synthétiques générés pour cette documentation, pas des données réelles du laboratoire).
:::

## 12.1 La barre d'outils d'un coup d'œil

Survolez un bouton : une info-bulle donne son nom. La barre est rangée en **cinq groupes** (Outils, Exporter, Visuels, Dispositions, Aide). Quand la fenêtre est étroite ou le titre très long, elle se replie derrière le bouton ☰.

![La barre d'outils du viewer, numérotée (jeu de démonstration).](img/ch12/barre-outils.png){.shot width=64%}

:::::: cols
::::: col
::: legend
| n | ce que c'est |
|---|---|
| 1 | [Naviguer]{.ui} (<kbd>V</kbd> ou <kbd>Échap</kbd>) |
| 2 | [Couper à travers le volume]{.ui} (<kbd>C</kbd>) |
| 3 | [Mesurer la distance]{.ui} (<kbd>M</kbd>) |
| 4 | [Graphiques]{.ui} (§ 12.9) |
| 5 | [Centre de téléchargement]{.ui} |
| 6 | Capture en « bac à sable » (plugin de démonstration) |
| 7 | [Capture d'écran]{.ui} |
| 8 | [Basculer la Grille (Aucune / Normale / Fine)]{.ui} |
| 9 | [Basculer les Axes]{.ui} |
| 10 | [Basculer les axes d'orientation]{.ui} |
| 11 | [Masquer / Afficher le Volume 3D (conserver les projections)]{.ui} |
| 12 | [Débogage des chunks (arêtes des bricks)]{.ui} |
:::
:::::
::::: col
::: legend
| n | ce que c'est |
|---|---|
| 13 | [Mode présentation]{.ui} |
| 14 | [Décomposer par canal]{.ui} |
| 15 | [Explorateur Z-Stack]{.ui} |
| 16 | [Aide et méthodes]{.ui} : la page À propos |
| 17 | [Filtres daltonisme]{.ui} |
| 18 | [Changer le thème]{.ui} (clair / sombre) |
| 19 | [Centrer l'échantillon]{.ui} |
| 20 | [Réinitialiser la vue]{.ui} |
| 21 | [Exporter la vue 3D en PNG]{.ui} |
| 22 | [Réinitialiser l'espace de travail (vue, outils, mesures)]{.ui} |
| 23 | Le panneau [Canaux]{.ui} (voir le chapitre 11) |
:::
:::::
::::::

::: note
**Votre barre peut être différente.** Les outils sont des *plugins* installés par l'administrateur depuis la marketplace (chapitre 15). Le débogage des chunks, la capture « bac à sable » et les outils 2D sont optionnels. Les outils de suivi cellulaire n'apparaissent que sur une série temporelle suivie.
:::

### Je veux… → j'utilise…

| Je veux… | J'utilise… | Raccourci |
|---|---|---|
| Mesurer une distance en µm | [Mesurer la distance]{.ui} | <kbd>M</kbd> |
| Voir une coupe, même oblique | [Couper à travers le volume]{.ui} | <kbd>C</kbd> |
| Feuilleter les plans un par un | [Explorateur Z-Stack]{.ui} | — |
| Savoir où est l'avant de l'embryon | [Basculer les axes d'orientation]{.ui} | — |
| Une figure annotée pour un article | Le Studio (§ 12.7) | — |
| Analyser une coupe comme dans Fiji | La vue [Avancé]{.ui} du Studio (chapitre 13A) | — |
| Tracer des intensités ou des mesures de cellules | [Graphiques]{.ui} (§ 12.9) | — |
| Une image 3D très grande ou transparente | [Exporter la vue 3D en PNG]{.ui} | — |
| Une capture rapide de l'écran | [Capture d'écran]{.ui} | — |
| Un panneau par canal | [Décomposer par canal]{.ui} | — |
| Récupérer le fichier d'origine | [Centre de téléchargement]{.ui} | — |
| Comparer deux embryons | La page Comparer (§ 12.8) | — |
| Suivre des cellules dans le temps | Les cinq outils de suivi (§ 12.10) | <kbd>I</kbd>, <kbd>D</kbd> |
| Partager ce que je vois | Copier l'adresse de la page (§ 12.12) | — |

## 12.2 Mesurer une distance

::: tldr
- **À quoi ça sert** : connaître en micromètres la distance entre deux points du volume.
- Le point ne se pose pas « au hasard » : il se place sur **la première structure vive** sous votre curseur.
- Un clic dans le vide est **refusé**.
:::

![Deux points (1, 2), le segment et la liste des mesures. Jeu de démonstration, 204,8 µm.](img/ch12/mesure-distance.png){.shot width=88%}

::: legend
| n | ce que c'est |
|---|---|
| 1, 2 | Les points A et B posés par vos deux clics |
| 3 | La liste : couleur, nom modifiable, valeur, œil (masquer), poubelle |
| 4 | Case [Valeurs 3D]{.ui} : affiche ou non l'étiquette dans la vue, avec son curseur de taille |
| 5 | La consigne du panneau [Mesure de Distance]{.ui} |
:::

::: steps
1. Appuyez sur <kbd>M</kbd> (ou cliquez la règle). Le panneau [Mesure de Distance]{.ui} s'ouvre.
2. Cliquez le point A sur une partie **visible** de l'échantillon.
3. Cliquez le point B : la distance et l'écart en Z s'affichent, un segment coloré apparaît.
4. Un troisième clic commence une nouvelle mesure. Glissez pour tourner l'embryon sans poser de point.
:::

### Comment le point est trouvé

Le viewer ne garde **aucune copie** du volume en mémoire centrale : il interroge la carte graphique. Pour votre clic, il refait un mini-rendu d'**un seul pixel** avec exactement les mêmes réglages que l'écran (fenêtre, gamma, canaux allumés, rognage).

![Le point mesuré est la première structure qui atteint 55 % du maximum affiché.](img/ch12/pick.svg){width=85%}

::: tech
Deux passes le long du rayon. Passe 1 : le maximum affiché `m`. Passe 2 : le premier point où la valeur affichée atteint `max(0,02 ; 0,55 × m)`, interpolé entre les deux échantillons qui encadrent le seuil. Le plancher 0,02 empêche de « mesurer » du bruit quand tout est presque noir. Conséquence : **éteindre un canal ou changer sa fenêtre déplace le point** (vous mesurez ce que vous voyez).
:::

::: warning
Un clic sans structure dessous (fond noir) est **refusé** : [Aucune structure sous le curseur : cliquez sur une partie visible de l'échantillon.]{.ui} Sans calibration physique dans les métadonnées, la mesure est aussi refusée. Sur une **paroi de la grille** (§ 12.5), le point est posé sur la paroi, pas sur l'échantillon.
:::

### Le calcul, avec de vrais nombres

Les coordonnées normalisées (0 à 1) sont converties en micromètres avec la taille physique du volume (nombre de voxels × taille de voxel). Puis, sur les coordonnées **physiques** :

`d = √( (Δx)² + (Δy)² + (Δz)² )`

::: example
Les points de la capture : A = (498,5 ; 163,4 ; 211,1) µm et B = (639,3 ; 311,9 ; 203,2) µm. Les écarts valent Δx = 140,8, Δy = 148,5, Δz = 8,0 µm. Donc d = √(19 838 + 22 043 + 63) = √41 944 ≈ **204,8 µm**, la valeur affichée.
:::

![Pourquoi on ne peut pas « compter les voxels » : Z est 2,5 fois plus long.](img/ch12/voxels.svg){width=80%}

::: why
Le jeu de démonstration a des voxels de 1,2 × 1,2 × 3,0 µm. Compter les voxels comme s'ils étaient cubiques sous-estime ici de 20 % une distance en biais. Le viewer fait toujours le calcul en µm, jamais en voxels.
:::

**Où sont gardées les mesures ?** Uniquement **en mémoire de la page** : fermer l'onglet les efface. Pour les conserver, copiez l'adresse de la page (elles voyagent dans le lien, § 12.12) ou téléchargez [Mesures CSV]{.ui} dans le Centre de téléchargement.

::: note
**Sur un jeu au format 6**, le point est trouvé dans l'image **affichée**, donc dans les briques WebP Q30 par défaut. Pour mesurer sur les données sans perte, décochez [Chargement rapide]{.ui} (chapitre 10, § 10.2) avant de poser vos points.
:::

### La barre d'échelle de la vue 3D

Allumez la grille (bouton 8) : une barre d'échelle apparaît en bas à droite, avec une longueur « ronde » (règle **1-2-5** : 1, 2, 5, 10, 20, 50, 100 µm…). Elle vise environ 20 % de la largeur de la vue, entre 60 et 200 pixels.

![La grille et la barre d'échelle (1) : 100 µm. Le bouton de la grille est le 2.](img/ch12/grille-echelle.png){.shot width=80%}

À cause de la **perspective**, un objet lointain paraît plus petit : la barre n'est exacte qu'à la profondeur du **centre de l'échantillon**.

![Même longueur, trois profondeurs : la barre vaut pour le plan central.](img/ch12/perspective.svg){width=80%}

::: tech
µm par pixel = 2·tan(champ/2) · profondeur · (taille physique X / échelle du cube) / hauteur de la vue en pixels. La barre est masquée sans calibration ou si la grille est éteinte.
:::

## 12.3 La coupe oblique

::: tldr
- **À quoi ça sert** : voir une tranche plane du volume, droite ou inclinée, au lieu de la vue d'ensemble.
- Pendant l'outil, **les deux vues échangent leur place** : la coupe prend tout l'écran, le 3D devient une petite fenêtre.
- On ne peut pas l'utiliser en même temps que l'explorateur Z-Stack.
:::

![Coupe XY au milieu du volume (jeu de démonstration).](img/ch12/coupe-oblique.png){.shot width=88%}

:::::: cols
::::: col
::: legend
| n | ce que c'est |
|---|---|
| 1 | La coupe, calculée par la carte graphique, avec les couleurs de vos canaux |
| 2 | Barre d'échelle exacte de la coupe (200 µm ici) |
| 3 | Le volume en miniature : on y déplace le plan |
| 4 | Préréglages [XY]{.ui}, [XZ]{.ui}, [YZ]{.ui} |
:::
:::::
::::: col
::: legend
| n | ce que c'est |
|---|---|
| 5 | [Position]{.ui} du plan, puis [Lacet]{.ui}, [Tangage]{.ui}, [Roulis]{.ui} |
| 6 | [Épaisseur]{.ui} : nombre d'échantillons dans la tranche |
| 7 | [Projection]{.ui} : [Unique]{.ui}, [MIP]{.ui} ou [Moyenne]{.ui} |
| 8 | Bouton vers le Studio (§ 12.7) |
:::
:::::
::::::

::: steps
1. Appuyez sur <kbd>C</kbd> : un plan translucide apparaît, la coupe remplit l'écran.
2. Choisissez un préréglage, ou déplacez le plan dans la miniature (molette sur le plan : 2 % du volume par cran).
3. Les curseurs [Lacet]{.ui}, [Tangage]{.ui}, [Roulis]{.ui} rendent le plan **oblique**.
4. Épaississez la tranche et choisissez comment l'écraser : une seule coupe, le plus clair (MIP) ou la moyenne.
:::

::: tech
La coupe lit le **même atlas** que la vue 3D, donc mêmes fenêtres, gamma et couleurs. Le plan est la rotation Ry(−lacet)·Rx(−tangage)·Rz(roulis) dans le repère aux proportions physiques ; comme les voxels sont plus longs en Z, la normale du plan est corrigée (n_tex ∝ S⁻¹·n). Pendant que vous déplacez le plan, l'image fait 1024 px ; une fois immobile (160 ms), elle est affinée jusqu'à 2048 px. Une épaisseur compte en échantillons (au plus 1024), pas en µm.
:::

::: warning
Les préréglages XY/XZ/YZ suivent les axes **du fichier**, pas ceux de l'embryon, sauf si le jeu de données a été calibré (§ 12.5).
:::

## 12.4 L'explorateur Z-Stack

::: tldr
- **À quoi ça sert** : feuilleter les plans de la pile comme dans un logiciel de microscopie.
- À l'ouverture, la pile **se couche à plat** en 1,5 s, face supérieure vers vous.
- Le curseur peut montrer une coupe, plusieurs coupes (une « épaisseur ») ou toute la pile en 3D.
:::

::::::: cols-wide-left
:::::: col
![Z-stack en mode coupe : 12 coupes (59 à 70), soit 36 µm.](img/ch12/zstack-coupe-c.png){.shot width=100%}
::::::
:::::: col
::: legend
| n | ce que c'est |
|---|---|
| 1 | Le **curseur** : sa hauteur = nombre de coupes montrées |
| 2 | [59–70 / 112]{.ui} : coupes affichées / total |
| 3 | [Épaisseur]{.ui} : 12 coupes = 36,00 µm |
| 4 | [Rotation]{.ui} 0–360° |
| 5 | Position : 174 à 207 µm de profondeur |
| 6 | [Ouvrir dans le Studio de coupe]{.ui} : ouvrir la tranche dans le Studio |
| 7 | Le **cran 3D** : curseur ici = toute la pile en 3D |
| 8 | La **piste** : une position par coupe |
| 9 | **Triangles de rognage** (dessus / dessous) |
:::
::::::
:::::::

::: steps
1. Cliquez [Explorateur Z-Stack]{.ui} : la pile se couche à plat, en mode 3D (cran 7).
2. Tirez le curseur **vers le bas** dans la piste (8) : la vue se verrouille de dessus sur la coupe choisie.
3. Tirez un **bord** du curseur, ou le bouton [Épaisseur]{.ui}, pour montrer plusieurs coupes.
4. Les triangles (9) masquent des coupes en haut ou en bas ([Les 112 coupes sont conservées]{.ui} devient [Conservées…]{.ui}). Remontez le curseur dans le cran 7 pour revenir au 3D.
:::

::: tech
Une seule opération rogne le volume en Z : `setClipRange_z` avec l'intervalle `[début / z ; (fin+1) / z]`. Le calcul de rendu se confine à cette boîte et corrige l'émission (« gain de tranche mince ») pour qu'une coupe unique ne soit pas noire. Profondeur = indice × taille de voxel Z (3 µm ici). Au clavier, curseur sélectionné : ↑ ↓ une coupe, PageHaut/PageBas 10 % de la pile, Début = cran 3D, Fin = dernière coupe, + / − épaisseur, <kbd>Maj</kbd>+↑/↓ le rognage du haut, <kbd>Alt</kbd>+↑/↓ celui du bas ; <kbd>Entrée</kbd> ou <kbd>Espace</kbd> sur le cran 3D montre de nouveau toutes les coupes conservées.
:::

**Échantillon « à l'envers ».** Certains fichiers Imaris montrent l'échantillon vu de dessous. L'administrateur l'indique dans les métadonnées (`upsideDown`) : la « face supérieure » est alors la face −Z, et le Z-stack, ainsi que les figures du Studio, la présentent du bon côté. La calibration d'orientation n'en dépend pas.

## 12.5 Les axes d'orientation, la grille et les affichages

::: tldr
- **Axes d'orientation** : une boussole de l'embryon (R1/R2, G1/G2, B1/B2).
- **Grille** : trois murs gradués avec projections ; **Axes** : un repère XYZ déplaçable.
- **Volume** : masque le volume 3D en gardant les projections.
:::

### Les axes d'orientation

![La boussole : rouge R1/R2 (±X), vert G1/G2 (±Y), bleu B1/B2 (±Z).](img/ch12/orientation.png){.shot width=80%}

Chaque bras a un **nom court** (R1, R2, G1, G2, B1, B2). L'administrateur peut les renommer (« Antérieur », « Dorsal »…) ou en masquer. Glissez la petite sphère centrale pour déplacer la boussole ; sa position est conservée dans l'espace de travail.

::: analogy
**Une calibration d'orientation, c'est un geste de la main.** Le microscope enregistre l'embryon dans l'orientation où il était posé, pas « tête en haut ». La calibration dit : « pour remettre l'embryon à l'endroit, faites tourner le fichier d'**un** mouvement, autour de **cet** axe, de **tant** de degrés ». L'ordinateur range ce geste sous forme de quatre nombres (un *quaternion*). Vous n'avez rien à régler : l'administrateur la fait une fois, dans le panneau d'administration.
:::

**La vue par défaut** est une pose de l'embryon (par exemple « face ventrale, antérieur en haut ») enregistrée avec le jeu de données : elle est appliquée **avant** le chargement de la première brique, et le bouton [Réinitialiser la vue]{.ui} y revient. Les préréglages proposés sont ventral, dorsal, gauche, droite, antérieur, postérieur.

::: tech
Le fichier a sa rotation `Q_base` (axes du fichier → axes anatomiques). La boussole est dessinée avec `Q_anat = Q_cube · Q_base⁻¹`, et une vue par défaut est stockée sous la forme `Q_anat`, appliquée en `Q_cube = Q_anat · Q_base`. La calibration n'est modifiable que depuis l'administration (aperçu ↔ viewer par messages) ; un visiteur ne peut ni la changer, ni enregistrer une vue par défaut.
:::

### La grille, les axes, le volume

- **Grille** (8) : un clic fait défiler *Aucune → Normale (10 divisions) → Fine (40) → Aucune*. Les trois murs montrent une **projection** du volume avec le même mode de rendu. Une poignée orange redimensionne un mur (double-clic : retour).
- **Axes** (9) : un repère XYZ coloré, à ne pas confondre avec la boussole. Glissez sa sphère pour le déplacer.
- **Volume** (11) : cache le volume ray-marché ; la grille, les axes, les mesures et le suivi restent.

## 12.6 Capture, export, présentation, téléchargement, canaux, chunks

::: tldr
- Trois façons d'obtenir une image : [Capture d'écran]{.ui} (rapide), [Exporter la vue 3D en PNG]{.ui} (grande taille), le Studio (figure annotée).
- Le [Centre de téléchargement]{.ui} ne donne pas des captures : il donne les **fichiers** du jeu de données.
:::

### Capture d'écran et export de la vue 3D

La **capture** (bouton 7) enregistre en un clic ce qui est à l'écran, au format PNG (`<jeu>_screenshot.png`), à la résolution de l'écran.

L'**export de la vue 3D** (bouton 21) refait le rendu **à n'importe quelle taille**.

:::::: cols
::::: col
![La fenêtre d'export de la vue 3D (bouton 21 de la barre), avec le choix de qualité.](img/f5/export-vue.png){.shot width=90%}
:::::
::::: col
- [Taille]{.ui} : [Écran]{.ui}, 2×, 4×, [Personnalisé]{.ui} (largeur de 16 à 16 384 px).
- [Arrière-plan]{.ui} : comme affiché, [Transparent]{.ui}, noir, blanc.
- [Barre d'échelle]{.ui} : désactivée sans calibration (elle compterait des voxels, pas des µm).
- [Qualité]{.ui} (jeu d'un format antérieur au 6) : [Actuelle]{.ui} (la case affichée) ou [Sans perte]{.ui}. *Sans perte* charge la colonne sans perte du niveau natif, ou du niveau le plus fin que la carte graphique peut contenir (la fenêtre dit lequel), rend l'image, puis remet la qualité précédente.
- Jeu au **format 6** : la case [Qualité]{.ui} disparaît. L'image est **toujours sans perte**, au niveau affiché (la fenêtre l'indique). La qualité à l'écran ne change pas.
- Fichier : `<jeu>_3d_<L>x<H>.png`.
:::::
::::::

::: tech
Une carte graphique ne sait pas dessiner d'un coup une image géante. Le viewer attend la fin du chargement, puis rend la vue **par tuiles** d'au plus 2048 px (chacune est une fenêtre du champ de vision, une tuile par tâche pour ne pas figer la page) avec le nombre de pas d'un rendu au repos. Le fond transparent écrit une opacité par pixel `a = max(opacité, max(canaux))` ; sur noir, il redonne l'écran. Si l'affichage change pendant le rendu, il recommence (3 essais). Plafond : 16 384 px de côté, 268 mégapixels.
:::

::: warning
**Un export sans perte ne retombe jamais sur l'image compressée.** Si le niveau sans perte ne peut pas être affiché (le rechargement a été interrompu, ou la carte graphique s'est arrêtée sur un niveau plus grossier), l'export s'arrête avec [Le niveau sans perte n’a pas pu être affiché pour l’export. Réessayez une fois le chargement du volume terminé.]{.ui} Une série temporelle en lecture est d'abord mise en pause : l'export montre une seule image.
:::

### Mode présentation

Le bouton 13 masque l'interface pour que le volume remplisse l'écran : utile pour projeter ou filmer. La barre d'outils est masquée aussi : on quitte avec <kbd>Échap</kbd> ou avec le bouton flottant [Quitter le mode présentation]{.ui} sur le canevas.

### Centre de téléchargement

![Les fichiers du dossier `download/` d'un jeu de données (jeu de démonstration).](img/ch12/centre-telechargement.png){.shot width=72%}

Dans le viewer, il affiche une **liste de fichiers** : le fichier Imaris d'origine, le TIFF calibré, les projections par canal (PNG), l'archive web, un fichier README. Ils n'existent que si le pipeline a été lancé avec les téléchargements (chapitre 8). Ces fichiers sont toujours servis en **pièce jointe**. S'il y a des mesures, un bouton [Mesures CSV]{.ui} apparaît (colonnes : étiquette, type, distance, unité, point A, point B…).

Deux exports s'ajoutent sous la liste, **dans le viewer seulement** (pas sur la page Comparer) :

- **Export OME-Zarr** (« Export OME-Zarr (napari, Fiji, Python) ») : les voxels **sans perte** des niveaux que vous cochez, dans un seul fichier `.ome.zarr.zip` calibré en µm. Bouton [Exporter .ome.zarr.zip]{.ui}. Il se construit dans votre navigateur.
- **Briques d'affichage (WebP Q30)** : seulement sur un jeu au **format 6**. Ce sont les briques affichées, telles quelles, pour les niveaux cochés (le niveau natif est coché par défaut), dans un `.q30.zip`. Ce format se lit avec les outils Lumen3D seulement. Bouton [Télécharger le .q30.zip]{.ui}. Cette section apparaît dès qu'une image est affichée.

Sur une série temporelle, ces deux exports portent sur l'instant affiché.

Pendant qu'un export tourne :

- Vous pouvez fermer le Centre de téléchargement et le rouvrir : l'export en cours est montré de nouveau, avec sa barre de progression et [Annuler]{.ui}.
- S'il échoue, la ligne de progression dit pourquoi : [Échec de l’export : {error}]{.ui}, par exemple quand le navigateur refuse d'enregistrer le fichier ou que le disque est plein.
- Parcourir une série temporelle ne dérange aucun des deux exports : chacun lit l'image qui était affichée à son départ. Ouvrir **un autre jeu de données** arrête l'export OME-Zarr : [Un autre jeu de données a été ouvert pendant l’export. Rouvrez ce jeu de données, puis relancez l’export.]{.ui}

### Décomposer par canal

::::::: cols-wide-left
:::::: col
![Une vignette par canal : DAPI, Pecam1, Sox2.](img/ch12/decomposer-c.png){.shot width=100%}
::::::
:::::: col
Chaque canal allumé reçoit sa **vignette** (le même volume, avec ce canal seul). Cliquer une vignette permet de régler ce canal dans le panneau de gauche ([Terminé]{.ui} pour sortir, [Revenir à l'original]{.ui}). Les trois boutons (1) choisissent la disposition ; [Exporter]{.ui} (2) écrit un PNG `decomposition_<disposition>_<date>.png`. Chaque vignette est rendue à la taille du volume (512 à 4096 px) et le viewer refuse une image trop grande pour la carte graphique (« Trop de vues pour une seule image »).
::::::
:::::::

::: note
- Un **cadre rouge** sur la vue 3D montre la zone que capture l'image principale. Il disparaît en disposition grille.
- L'export reprend le **cadrage de l'écran**.
- Sur un jeu d'un format antérieur au 6, l'export propose d'abord la version sans perte, comme le Studio. Sur le format 6, il est toujours sans perte.
:::

### Débogage des chunks

![Les briques de 64³ voxels dessinées en jaune ; survol de l'une d'elles.](img/ch12/chunk-debug.png){.shot width=84%}

L'outil le plus pédagogique du chapitre 7 : il **dessine les arêtes de chaque brique non vide** du niveau affiché. Survolez une brique : son identifiant, sa taille (ici 64×64×48 voxels, 76,8 × 76,8 × 144 µm), sa taille stockée (66³ avec une bordure d'un voxel), son fichier de pack et son niveau de détail. Clic : copie ces informations. <kbd>Ctrl</kbd> + molette : parcourt les briques superposées sous le curseur.

## 12.7 Le Studio : annoter et exporter une figure

::: tldr
- **À quoi ça sert** : fabriquer une figure de publication à partir d'une coupe (barre d'échelle, flèches, mesures, texte).
- Il s'ouvre **tout de suite** sur un aperçu. Sauf sur le format 6, il recharge ensuite la coupe à la **résolution native**.
- Sur le format 6, la version sans perte n'est calculée qu'**à l'export**.
- Les canaux se **recolorient** dans le Studio sans refaire le rendu du volume.
:::

![Le Slice Studio avec un rectangle tourné de 20°, une flèche, une distance, une barre d'échelle.](img/ch12/studio.png){.shot width=92%}

:::::: cols
::::: col
::: legend
| n | ce que c'est |
|---|---|
| 1 | Outils : sélection, rectangle, ellipse, flèche, ligne, texte, distance, angle, barre d'échelle |
| 2 | Calques (réordonner, masquer, verrouiller) |
| 3 | Une mesure de distance : 399,68 µm (étiquette calculée en µm) |
| 4 | [Propriétés]{.ui} du calque choisi : nom, couleur, opacité, épaisseur, [Rotation]{.ui} (−180 à 180°) |
| 5 | [Canaux]{.ui} : couleur, min/max, gamma, on/off, avec leurs histogrammes |
:::
:::::
::::: col
::: legend
| n | ce que c'est |
|---|---|
| 6 | [Importer JSON]{.ui} / [Sauvegarder JSON]{.ui} |
| 7 | [Exporter PNG]{.ui} |
| 8 | Rotation de la **vue** (affichage seulement) |
| 9 | Mini-carte |
| 10 | [Simple]{.ui} / [Avancé]{.ui} : les deux vues du Studio |
:::
:::::
::::::

::: steps
1. Dans la coupe oblique ou le Z-stack, cliquez le bouton d'ouverture du Studio.
2. Annotez : chaque outil a une lettre (tableau § 12.12). Une barre d'échelle est posée à l'ouverture si le volume est calibré.
3. Recolorez les canaux si besoin (colonne de droite).
4. [Exporter PNG]{.ui} pour l'image, [Sauvegarder JSON]{.ui} pour pouvoir reprendre plus tard.
:::

### La vue Avancée

Quand l'administrateur a installé le plugin **Advanced Studio**, l'en-tête du Studio montre un sélecteur (10) : [Simple]{.ui} et [Avancé]{.ui}. Le Studio s'ouvre toujours en [Simple]{.ui}, la vue d'annotation décrite dans cette section. [Avancé]{.ui} la remplace par un espace de travail dans le style d'ImageJ (menus, filtres, seuillage, mesures, macros) qui travaille sur une copie des coupes de la figure dans votre navigateur ; le jeu de données sur le serveur n'est jamais modifié. Le chapitre 13A l'explique, le chapitre 13B ses macros.

- La première fois que vous ouvrez le Studio sur une page, le sélecteur montre une entrée grisée [Chargement…]{.ui} pendant que la vue est récupérée ; [Avancé]{.ui} apparaît ensuite. Si elle ne peut pas l'être, la vue Simple reste utilisable et [Les autres vues du Studio n’ont pas pu être chargées.]{.ui} s'affiche ; l'ouverture suivante réessaie.
- [Avancé]{.ui} est grisé, avec une info-bulle qui dit pourquoi, pour un plan oblique (il faut un plan XY, XZ ou YZ, ou l'explorateur Z-Stack), sans volume à l'écran et pour un plan d'une série temporelle stabilisée. Il n'est pas proposé sur la page 2D, dans le Studio de la page Comparer ni dans un panneau Comparer.

### Les calques

- **Distance** : l'étiquette vaut `√((Δx·px_x)² + (Δy·px_y)²)` µm, avec la taille de pixel de la figure. **Angle** : trois clics, calculé en µm. **Barre d'échelle** : sa longueur (µm, mm, cm ou px) est convertie en pixels.
- **Rotation d'un calque** : un rectangle, une ellipse ou un texte tourne autour de son centre ; une ligne, une flèche ou une distance voient leurs points tournés (la distance garde sa valeur en µm). Curseur, champ, poignée au-dessus de la sélection (<kbd>Maj</kbd> = pas de 15°), ou <kbd>[</kbd> / <kbd>]</kbd>.
- L'historique garde 80 étapes (<kbd>Ctrl</kbd>+<kbd>Z</kbd>).

### La passe « native »

L'aperçu (au plus 2048 px) vient de la carte graphique. La passe native va chercher les **voxels de la résolution maximale** pour ce plan précis, et remplace l'image pendant qu'elle arrive. Une barre indique octets, chunks et temps restant, avec [S'arrêter ici]{.ui}.

- Une coupe **XY** lit le dossier `planes/` quand il existe : uniquement les voxels du plan.
- Une coupe **XZ** ou **YZ** d'un jeu au **format 5 ou 6** lit une ligne du paquet `xz/` ou `yz/` de chaque canal. Une coupe **oblique** ne lit que les petites briques de 32 × 32 × *bz* que le plan traverse (section 7.11). Si une copie manque ou échoue, la passe retombe sur les briques. Les images sont identiques, voxel pour voxel.
- Un plan **oblique** sur un volume ancien passe par les briques (lectures d'octets ciblées, chapitre 10).
- Une brique absente parce que vide est comptée comme **zéro**, jamais comme « manquante ».
- Pour une **figure de pile Z** (plusieurs coupes) qui demanderait plus de 256 Mo, une boîte propose le natif, un niveau inférieur ou l'aperçu.

::: note
Sur le **format 6**, la passe native se fait au **niveau affiché** et seulement pour l'export (voir ci-dessous). Les lectures sont les mêmes ; elles sont lancées plus tard.
:::

::: note
Sur le jeu de démonstration (768 × 576 px), le natif est aussi petit que l'aperçu : la barre de progression n'a presque rien à charger. Elle prend tout son sens sur un volume de plusieurs gigaoctets.
:::

### Sur une série temporelle

Une figure appartient à **une seule image** : celle qui était affichée à l'ouverture du Studio.

- Ouvrir le Studio **met la lecture en pause**. La passe native, et sur le format 6 la passe sans perte de l'export PNG, portent sur l'image de la figure. Si cette image est encore en chargement, la barre indique [Attente de la fin du chargement de l’image {frame} de la série pour sa version native…]{.ui} ; si une autre image est affichée, l'image de la figure est d'abord rechargée ([Rechargement de l’image {frame} de la série pour sa version native…]{.ui}).
- Si la série passe à une autre image pendant la passe, celle-ci s'arrête et l'aperçu est conservé : [La série n’est plus sur l’image {frame}, celle de cette figure : sa version native n’a pas été chargée et l’aperçu est conservé.]{.ui}
- Les lettres du Studio (<kbd>V</kbd>, <kbd>D</kbd>…) et <kbd>Échap</kbd> n'agissent que sur le Studio : elles ne changent plus l'outil du viewer en dessous.

Une figure de pile Z de plus de 1 024 coupes couvre toute la plage conservée : le plan de coupe prend au plus 1 024 échantillons, répartis régulièrement sur la profondeur.

### Exports et limites

- **PNG** : taille native, fond noir, avec une **ligne de légende toujours incrustée** en haut à gauche (jeu | plan | taille | pixel µm). Une figure qui réunit plusieurs images n'écrit que le jeu et la taille. Refusé au-delà de 16 384 px de côté ou 2²⁸ pixels.
- Sur un jeu d'un **format antérieur au 6**, l'export PNG d'un aperçu pose une question : [Native sans perte]{.ui} ou [Cette image]{.ui} ; une figure déjà en qualité native est exportée sans la poser. *Native sans perte* attend la passe native (ou la relance si vous l'aviez arrêtée) ; les calques sont remis à l'échelle de la nouvelle image et **gardent leur place**.
- Sur le **format 6**, aucune question : l'export est **toujours sans perte**, au niveau affiché.
- **JSON** (`<jeu>_studio.json`) : calques, repères, canaux, plan, calibration. **Jamais de pixels.** À l'import, un fichier de plus de **5 Mo**, 2 000 calques ou 10 000 points est refusé ; un fichier d'une autre figure n'applique que les calques.
- Au-delà de 4 canaux, seuls les 4 premiers sont montrés. Sans calibration : pas de barre d'échelle, mesures en pixels.

## 12.8 La page Comparer

::: tldr
- **À quoi ça sert** : afficher jusqu'à **quatre** jeux de données côte à côte, en gardant les vues synchronisées.
- Chaque panneau est la **vraie page** du viewer (ou de la page 2D) : mêmes outils, mêmes raccourcis.
- Une mémoire graphique unique est **partagée** entre les panneaux (qualité automatique).
:::

![Trois panneaux : deux volumes et une photographie. (1) ajouter, (2) outils communs, (8) synchronisations, (11) Graphiques.](img/ch12/comparer.png){.shot width=82%}

:::::: cols
::::: col
::: legend
| n | ce que c'est |
|---|---|
| 1 | [Ajouter un jeu de données]{.ui} (recherche, filtre par type) |
| 2 | Outils communs : ce qu'offrent les pages ouvertes |
| 3 | [Studio]{.ui} : une figure avec tous les panneaux |
| 4 | [Exporter]{.ui} : figure PNG / WebP de la grille |
| 5 | [Sauvegarder]{.ui} / [Restaurer]{.ui} l'espace de travail |
| 6 | [Disposition Auto]{.ui} |
:::
:::::
::::: col
::: legend
| n | ce que c'est |
|---|---|
| 7 | [Qualité auto]{.ui} |
| 8 | Options SYNC (tableau ci-dessous) |
| 9 | Le nom du jeu de données du panneau |
| 10 | Les boutons à bascule **décrits par la page** de ce panneau |
| 11 | [Graphiques]{.ui} (§ 12.9) |
:::
:::::
::::::

[Disposition Auto]{.ui} propose Auto, colonnes, lignes et grille, avec des gouttières réglables ; [Qualité auto]{.ui} propose auto, 512, 1024 et natif.

### Ce qui est synchronisé

| Option | Ce qui voyage entre panneaux |
|---|---|
| [Plan Z]{.ui} | coupe du Z-stack, plan de la coupe oblique |
| [Temps]{.ui} | position **en fraction** des images que montre chaque panneau (sa plage temporelle visible, § 12.10) : 100 images et 10 images restent alignées. Deux séries de même longueur sans plage temporelle visible se suivent image pour image |
| [Caméra / vue]{.ui} | angle de vue 3D (corrigé de la calibration de chacun) ; pour une photographie, l'échelle physique |
| [Canaux]{.ui} | état et exposition, **par nom de canal** |
| [Affichage]{.ui} | grille, axes, volume masqué et mode de rendu ; les photographies sont laissées de côté |

Chaque option est cochée par défaut. Un panneau ajouté tard est « rattrapé » : il reçoit la dernière caméra, le dernier temps, l'état d'affichage, etc.

### La mémoire partagée

::: analogy
**Un buffet dimensionné pour le plus petit convive.** Chaque panneau volumique dit combien de mémoire graphique il s'accorderait s'il était seul, et ce que coûte chaque qualité. Comparer garde **70 %** du plus petit de ces budgets pour l'ensemble des panneaux (au moins 192 Mio, au plus 6 Gio). Le viewer rabaisse le panneau le plus gourmand tant que le total est trop haut, puis remonte le plus modeste tant que ça rentre, sans dépasser 1024 en automatique. Une photographie 2D n'a pas de qualité.
:::

- Les panneaux démarrent en 512 ; la montée de qualité se fait **un panneau à la fois**. Un panneau qui ne se stabilise pas en 180 s est abandonné (message dans la console) et le suivant est traité. Tant que le Studio de Comparer est ouvert, les panneaux sont masqués et ce délai attend.
- Choisir 512/1024/Natif dans la barre de Comparer force le niveau. Une résolution choisie dans la **barre latérale propre** d'un panneau est conservée aussi : Comparer ne la change plus.

::: tech
Chaque panneau reçoit la mémoire dont son atlas a besoin × 1,15, plus une part égale de ce qui reste, et jamais moins de 128 Mio ; un panneau fermé rend sa part. Seulement quand aucun panneau n'annonce de budget (pages plus anciennes), Comparer retombe sur 1,5 Gio. Le processeur et le réseau sont partagés aussi : avec N panneaux volumiques, chacun reçoit environ 1/N des processus de décodage (au moins 1, au plus 8), des téléchargements parallèles et des caches de téléchargement.
:::

**Sur un téléphone.** Sous 720 px de large, [Disposition Auto]{.ui} empile les panneaux dans une colonne qui défile, chacun d'au moins 60 % de la hauteur de l'écran. [Colonnes]{.ui}, [Lignes]{.ui} et [Grille]{.ui} ne changent pas.

### Décomposer, figure, espace de travail

![Un volume à trois canaux, [Décomposer]{.ui} : trois panneaux, un canal chacun. La synchro [Canaux]{.ui} (1) a été décochée automatiquement.](img/ch12/comparer-decomposer.png){.shot width=55%}

- **Décomposer** n'apparaît que s'il y a **un seul** panneau volumique de plusieurs canaux : il le clone en panneaux (4 au plus), un canal chacun, en gardant temps et caméra synchrones.
- **Studio** : une figure avec tous les panneaux, en [Taille Visuelle]{.ui} ou en [Échelle Physique]{.ui} (une seule échelle en µm/px pour tous, jamais sur-échantillonnée). La figure composée fait au plus 8 192 px de côté et 16,8 mégapixels ; une figure plus grande est réduite pour y tenir.
- **Exporter** compose la grille visible (4096 px de côté au plus). Ce sont les images **affichées** : sur un jeu au format 6, elles sont en WebP Q30, pas sans perte.
- **Sauvegarder** garde l'espace de travail dans le navigateur ; **Restaurer** le recharge. L'adresse de la page contient aussi l'état (`#state=…`). Les deux gardent aussi le tiroir Graphiques : ouvert ou fermé, table, graphique rapide et axes.

## 12.9 Graphiques : tracer ce qui est à l'écran {.page}

::: tldr
- **À quoi ça sert** : un tracé en direct du jeu de données que vous regardez : un profil d'intensité, un histogramme, une co-localisation, la vitesse des cellules dans le temps…
- Vous choisissez une **table** (ce que sont les lignes), puis ce qui va en **X** et en **Y**, et comment les valeurs de chaque intervalle de X sont résumées.
- Il fonctionne sur le viewer 3D, une série temporelle, la page 2D, et dans Comparer, où chaque jeu de données a sa propre couleur sur les mêmes axes.
:::

![Le panneau [Graphiques]{.ui} sur le volume de démonstration, graphique rapide « Intensité selon la profondeur ».](img/ch12/graphes-volume.png){.shot width=92%}

:::::: cols
::::: col
::: legend
| n | ce que c'est |
|---|---|
| 1 | [Données]{.ui} : la table qui est lue |
| 2 | [Graphique rapide]{.ui} : une question toute prête |
| 3 | [Axe X]{.ui} |
| 4 | [Variables Y (une courbe chacune)]{.ui} |
:::
:::::
::::: col
::: legend
| n | ce que c'est |
|---|---|
| 5 | [Afficher]{.ui} : comment Y est résumé |
| 6 | [Seulement le signal (au-dessus du seuil)]{.ui} : ne garder que les voxels au-dessus du seuil ; la cocher (ou choisir un comptage, un volume de signal, une part ou une carte de densité) fait apparaître le curseur [Seuil de signal]{.ui}, de 0 à 254 |
| 7 | Le tracé |
| 8 | [Télécharger le graphique (PNG)]{.ui}, [Télécharger les données (CSV)]{.ui} |
:::
:::::
::::::

::: steps
1. Cliquez [Graphiques]{.ui} (bouton 4 de la barre). Un panneau s'ouvre sur la vue.
2. Sous [Données]{.ui}, choisissez la table : sur un volume, c'est [Volume (voxels)]{.ui}.
3. Sous [Graphique rapide]{.ui}, choisissez une question, par exemple [Intensité selon la profondeur]{.ui} : chaque réglage est rempli pour vous.
4. Ajustez si vous le souhaitez : un autre X, plus de variables Y, [Une courbe par]{.ui}, le seuil. Choisissez [Personnalisé]{.ui} pour partir de zéro.
:::

### Ce que l'on peut tracer, selon le type de jeu de données

| Jeu de données | Table ([Données]{.ui}) | Une ligne est… | Exemples de variables |
|---|---|---|---|
| Volume, série temporelle | [Volume (voxels)]{.ui} | un voxel | X, Y, Z en µm ou en % de l'étendue ; l'intensité de chaque canal, dans sa couleur |
| Volume, série temporelle | [Intensité le long d'une mesure]{.ui} | un échantillon le long d'une mesure de distance | distance le long de la ligne, % de sa longueur, canaux |
| Photographie (2D) | [Photographie (pixels)]{.ui} | un pixel | X, Y, rouge, vert, bleu, luminance, saturation, excès de bleu (B − R, le marquage X-gal) |
| Série temporelle suivie | [Cellules dans le temps (cellule × image)]{.ui} | une cellule à une image | temps, âge de la cellule, vitesse, distance depuis le départ, voisins, région |
| Série temporelle suivie | [Cellules (une ligne par cellule)]{.ui} | une cellule | durée de vie, déplacement net, rectitude, vitesse moyenne et maximale, moment de division |
| Série temporelle suivie | [Motilité (déplacement quadratique moyen)]{.ui} | un décalage temporel | déplacement quadratique moyen |
| Série temporelle avec niveaux de signal | [Points temporels (niveau de signal)]{.ui} | une image | niveau de signal par canal, signal par rapport à la première image (courbe de blanchiment) |

Une table n'apparaît que si le jeu de données a ce qu'il lui faut : sans suivi, pas de tables de cellules. Une série temporelle propose aussi ses temps en **% de l'acquisition**, pour que des séries de longueurs différentes partagent un même axe.

### Résumés et échelles

[Afficher]{.ui} décide de ce qui est tracé pour chaque intervalle de X :

- [Moyenne]{.ui}, [Médiane]{.ui}, [Minimum]{.ui}, [Maximum]{.ui}, [Écart-type]{.ui}, [95e centile]{.ui}, [Somme]{.ui}, [Nombre]{.ui} ;
- [Volume / surface de signal]{.ui} (les voxels ou pixels au-dessus du seuil, en µm³, ou en µm² sur une photographie calibrée) et [Part au-dessus du seuil (%)]{.ui} ;
- pour deux variables numériques, [Chaque point (nuage)]{.ui} ou [Carte de densité (2 variables)]{.ui}.

À côté : [Échelle]{.ui} ([Valeurs brutes]{.ui}, [Relatif au maximum]{.ui}, [Part du total]{.ui}, [Relatif à la première valeur]{.ui}), [Classes]{.ui} (2 à 400 ; en *auto*, une classe par coupe, image ou niveau d'intensité quand il y en a 400 au plus, sinon 64, ou 50 pour une variable en %), [Échelle X]{.ui} / [Échelle Y]{.ui} linéaire ou log, [Seulement le signal (au-dessus du seuil)]{.ui} et [Montrer la dispersion (± écart-type)]{.ui} pour une moyenne.

::: note
Au plus **24 courbes** sont tracées ([Seules les 24 premières courbes sont tracées.]{.ui}), et un nuage de points montre au plus **20 000 points** : au-delà, une ligne sur *n* est tracée, et le graphique le dit. Le CSV contient les valeurs calculées du tracé.
:::

### Co-localisation

![[Co-localisation (canal 1 vs 2)]{.ui} : une carte de densité (1) et ses coefficients (2).](img/ch12/graphes-coloc.png){.shot width=80%}

La carte de densité compte, dans chaque petit carré, les voxels qui ont cette paire de valeurs. Au-dessus, le *r* de Pearson et les coefficients de Manders **M1 / M2** :

- **Pearson** est calculé sur les voxels où **l'un ou l'autre** des canaux dépasse le seuil : le fond noir commun le dominerait sinon.
- **Manders M1** = somme du canal 1 sur les voxels où le canal 2 dépasse le seuil ÷ somme du canal 1 sur **tous** les voxels ; M2 dans l'autre sens (les dénominateurs classiques).

::: example
Seuil 20, quatre voxels (canal 1, canal 2) : (100, 80), (60, 10), (0, 50), (5, 5). M1 = (100 + 0) ÷ (100 + 60 + 0 + 5) = 100 ÷ 165 ≈ **0,61**. M2 = (80 + 10) ÷ (80 + 10 + 50 + 5) = 90 ÷ 145 ≈ **0,62**. Pearson n'utilise que les trois premiers voxels : le quatrième est sous le seuil sur les deux canaux.
:::

### Intensité le long d'une ligne de mesure

![Deux mesures de distance (1) et leurs profils, une courbe par canal et par mesure (2), avec la ligne d'information (3).](img/ch12/graphes-ligne.png){.shot width=88%}

Tracez une ou plusieurs distances avec [Mesurer la distance]{.ui} (§ 12.2) : la table [Intensité le long d'une mesure]{.ui} apparaît. Ses deux graphiques rapides sont [Intensité le long des lignes de mesure]{.ui} (X en µm) et [Intensité le long des lignes, en % de leur longueur]{.ui}. Avec plusieurs canaux, chaque courbe garde la couleur de son canal et le tiret distingue les mesures (trait plein pour Mesure 1, tirets pour Mesure 2) ; avec une seule variable Y, chaque ligne a sa propre couleur. Le tracé suit les mesures que vous ajoutez, masquez ou supprimez.

- Au plus 12 lignes visibles sont lues ; pas sur la page 2D.
- Le pas d'échantillonnage d'une ligne est le plus petit côté du voxel (plus grossier seulement pour s'en tenir à 400 échantillons par ligne), sur les voxels sans perte de l'image affichée.

### Dans Comparer

![Comparer avec deux volumes : le bouton [Graphiques]{.ui} (1), le tiroir (2), une couleur par jeu de données (3), « 2 jeux de données comparés » (4).](img/ch12/graphes-comparer.png){.shot width=70%}

Sur la page Comparer, [Graphiques]{.ui} ouvre un **tiroir sous les panneaux**. Chaque panneau répond à la même question à partir de son propre jeu de données, et les courbes sont superposées :

- **une couleur par jeu de données** ; le tiret et le marqueur distinguent les séries d'un même jeu. [Couleur par]{.ui} échange les deux. Les cartes de densité sont dessinées côte à côte.
- Les canaux sont appariés **par nom**. Utilisez les variables en **%** (par exemple [Profondeur (% de la pile)]{.ui}) pour aligner des jeux de tailles différentes.
- Un jeu de données auquel il manque une variable, ou qui ne répond pas en 180 s, est nommé sous le tracé : [Non tracé pour : {names} (il lui manque une variable de ce graphique, ou il n'a pas répondu).]{.ui}
- Tant que le tiroir est ouvert, il demande une fois par seconde aux panneaux si leurs données ont changé et se redessine quand une série temporelle avance.

::: warning
- **Ce qui est lu** : le volume est lu **sans perte** au niveau le plus fin qui compte au plus 6 millions de voxels et 18 millions de voxels × canaux (une photographie : au plus 2 millions de pixels). La ligne d'information sous le tracé indique quelle taille.
- **Une série temporelle** : la table suit l'image **affichée à l'écran**. Pendant la lecture, le panneau attend que l'image reste en place avant de la lire. La plage temporelle visible (§ 12.10) ne s'applique pas ici : Graphiques lit directement la série.
- **Mémoire** : fermer le panneau libère la table, qui peut dépasser 100 Mo sur un gros volume ; la rouvrir la relit.
:::

::: tech
Les calculs tournent dans un worker du plugin : faire glisser le seuil ne fige donc pas la vue 3D, et une question plus récente remplace celle qui attend encore. La bibliothèque de tracé est chargée une fois par page et partagée avec les graphiques de suivi. La construction des tables et les messages de Comparer : § 13.11.
:::

## 12.10 La frise temporelle et le suivi cellulaire

::: tldr
- Une **série temporelle** (type *Live*) ajoute une frise en bas de l'écran pour la lire.
- Si elle a un suivi cellulaire, **cinq outils** s'ajoutent : trajectoires, surface, inspecteur, distance entre cellules, graphiques.
- Exemple : le jeu de démonstration de 4 images avec suivi (50 cellules).
:::

![La frise : lecture (1), vitesse (2), compteur (3), piste (4), la couche [Points de suivi]{.ui} (5) et le libellé du tampon (6).](img/ch12/timeline-c.png){.shot width=100%}

::: legend
| n | ce que c'est |
|---|---|
| 1 | Lecture / pause |
| 2 | Vitesse : un clic fait défiler 0,5 → 1 → 2 → 5 → 10 → 20 img/s |
| 3 | Compteur : image en cours / dernière image visible, dans la numérotation de l'acquisition (000 / 003 = 4 images) |
| 4 | Piste : glisser pour aller à une image ; la bande indique les images déjà chargées |
| 5 | Couche de points de suivi : taille, opacité, mitoses, fusions, légende par région |
| 6 | Libellé du tampon : combien d'images sont gardées en mémoire |
:::

- La lecture saute des images plutôt que de les empiler ; l'horloge **attend** l'image si elle n'est pas arrivée (jusqu'à 15 s).
- Les images suivantes sont préchargées. [Tampon 4/4 · 512x512 · Q30]{.ui} indique ce qui tient en mémoire.
- Il n'y a pas d'horloge en minutes sur la frise : l'affichage est en numéro d'image.
- Seul le bouton **gauche** de la souris lit, met en pause ou fait glisser la piste.
- **Au clavier**, piste sélectionnée : ← / ↓ image précédente, → / ↑ suivante, <kbd>PageBas</kbd> / <kbd>PageHaut</kbd> 10 images, <kbd>Début</kbd> / <kbd>Fin</kbd> la première / dernière image visible.

### La plage temporelle visible

L'administrateur peut limiter ce que propose la frise à une **fenêtre** de l'acquisition, par exemple pour écarter des images du début ou de la fin. Vous ne voyez alors que ces images ; rien n'est supprimé.

![Une plage temporelle visible : la frise propose les images 40 à 80, les données gardent toutes les images.](img/ch12/plage-temporelle.svg){width=90%}

- La piste, les touches, la boucle de lecture et le tampon restent dans la fenêtre, et la série s'ouvre sur sa première image visible.
- Les numéros restent ceux de l'acquisition : au début d'une fenêtre 40 à 80, le compteur affiche **040 / 080**. Un lien ou une vue enregistrée qui pointe hors de la fenêtre atterrit sur l'image visible la plus proche.
- Les briques sur le serveur, le fichier Imaris d'origine proposé au téléchargement, l'outil Graphiques et les graphiques de suivi gardent toute la série.

::::::: cols
:::::: col
![Sur cette série, la barre est repliée : le menu ☰ regroupe les outils de suivi (capture faite avant l'ajout du bouton [Graphiques]{.ui} au groupe Outils).](img/ch12/suivi-menu.png){.shot width=100%}
::::::
:::::: col
::: legend
| n | ce que c'est |
|---|---|
| 1 | [Inspecter une cellule]{.ui} (<kbd>I</kbd>) |
| 2 | [Distance entre cellules]{.ui} (<kbd>D</kbd>) |
| 3 | [Graphiques de suivi]{.ui} |
| 4 | [Trajectoires]{.ui} |
| 5 | [Surface de suivi]{.ui} |
:::
::::::
:::::::

### Trajectoires et surface

::::::: cols-wide-left
:::::: col
![[Trajectoires]{.ui} (1) et [Surface de suivi]{.ui} (2) dans la colonne de gauche, dernière image.](img/ch12/suivi-trajectoires-c.png){.shot width=100%}
::::::
:::::: col
- **Trajectoires** : longueur de la trace (0 = toutes les images), chemin à venir, opacité, couleur par **région** ou par **vitesse** (bleu lent → rouge rapide, échelle fixe sur toute la série).
- **Surface de suivi** : la surface du tissu (`model.glb`) dans le volume, colorée en uniforme, par **densité cellulaire** ou par région, avec une palette au choix et un **plan de coupe** (XY, XZ, YZ ou oblique).
::::::
:::::::

::: tech
Densité locale d'un sommet : somme de gaussiennes `exp(−|v−c|²/2σ²)` sur les cellules de l'image courante, avec σ = 0,52 × rayon de voisinage, borné entre 8 et 54 µm, puis deux lissages sur le maillage. Vitesse d'un segment : |Δposition| en µm / Δt.
:::

::: warning
Sur le jeu de démonstration, les cellules se déplacent de quelques micromètres seulement entre deux images : aucun trait n'était lisible dans nos captures en rendu logiciel. Les curseurs et le résumé s'appliquent bien ; essayez sur une série réelle.
:::

### Inspecter une cellule

![Cellule 15 sélectionnée (1). Colonne de gauche : identifiant (2), métriques (3), voisines (4).](img/ch12/suivi-inspecteur-c.png){.shot width=100%}

::: steps
1. Appuyez sur <kbd>I</kbd>, puis cliquez une sphère (ou tapez son numéro et [Trouver]{.ui}).
2. Lisez les tuiles : piste, région, images, vitesse moyenne, longueur du trajet, déplacement net, rectitude, évènement.
3. Explorez le lignage (mère, filles) et les **voisines** à moins de 35, 55, 85 ou 120 µm.
:::

::: tech
Longueur du trajet = Σ |p(f+1) − p(f)| ; déplacement net = |p(dernière) − p(première)| ; **rectitude = déplacement / longueur** (1 = ligne droite). Vitesse moyenne = longueur / durée, en µm/image, et en µm/min si l'intervalle est connu. Ici 4,35 µm de trajet pour 4,04 µm de déplacement : rectitude 0,93.
:::

Boutons d'export : [CSV de la piste]{.ui}, [CSV des voisines]{.ui}, [JSON du lignage]{.ui}.

### Distance entre cellules et graphiques

:::::: cols
::::: col
![Deux cellules (1, 2) et le panneau (3) : 41,4 µm.](img/ch12/suivi-distance-c.png){.shot width=100%}
:::::
::::: col
![Population par région (jeu de démonstration).](img/ch12/suivi-graphiques-c.png){.shot width=100%}
:::::
::::::

- **Distance entre cellules** (<kbd>D</kbd>) : cliquez deux cellules suivies. Mode [Instantané]{.ui} (positions gardées) ou [Suivre les cellules]{.ui} (relue à chaque image ; « Hors image » si l'une disparaît). Formule : √(Δx² + Δy² + Δz²) en µm. Sur une série stabilisée, passer des images stabilisées aux images brutes redessine les instantanés sur leurs cellules ; la distance ne change pas. L'export **JSON** note, pour chaque mesure, le repère de ses positions (`coordinateSpace` : `stabilized` ou `raw`, celui affiché au moment de l'export) ; le CSV a des colonnes fixes et ne le note pas.
- **Graphiques de suivi** : [Population]{.ui}, [Vitesse]{.ui}, [Voisines]{.ui}, [Mitoses]{.ui}, échelle [Linéaire]{.ui} ou [Log]{.ui}, une courbe par région.

## 12.11 La page 2D : les photographies

::: tldr
- **À quoi ça sert** : afficher une photographie calibrée (stéréomicroscope, ici X-gal), la mesurer et la comparer.
- Le moteur est plus simple qu'en 3D : un canevas qu'on déplace et qu'on zoome.
- **Isoler le marquage** est une aide visuelle : rien de ce qui est mesuré ne la lit.
:::

![La page 2D (1 à 17 : les boutons ; 18 : barre d'échelle ; 19 : zoom et µm/px ; 20 : fiche du spécimen).](img/ch12/2d-barre.png){.shot width=92%}

:::::: cols
::::: col
::: legend
| n | ce que c'est |
|---|---|
| 1, 2 | [Naviguer]{.ui}, [Mesurer la distance]{.ui} |
| 3 | [Ouvrir dans le Studio (annoter)]{.ui} |
| 4, 5, 6 | Téléchargement, [Constructeur de planche]{.ui}, capture |
| 7, 8 | [Ajuster à l'écran (F)]{.ui}, [Résolution native 1:1]{.ui} |
:::
:::::
::::: col
::: legend
| n | ce que c'est |
|---|---|
| 9 | [Isoler le marquage]{.ui} |
| 10, 11, 12 | [Grille calibrée]{.ui}, [Réglages d'affichage]{.ui}, [Orientation]{.ui} |
| 13, 14, 15 | Photographie précédente, parcourir la collection, suivante |
| 16, 17 | Mode présentation, [Vue divisée]{.ui} |
:::
:::::
::::::

- **Navigation** : molette pour zoomer autour du curseur, glisser pour déplacer, double-clic pour ajuster. Le zoom va de 0,25 × l'ajustement à 32 pixels d'écran par pixel d'image.
- **Chargement en deux temps** : un aperçu (≈ 640 px) puis l'image native.
- **Barre d'échelle** en bas à gauche, valeur 1-2-5, calculée avec la taille de pixel (ici 2,000 µm/px). Sans calibration : [Non calibré]{.ui}.
- [Parcourir la collection]{.ui} (<kbd>B</kbd>) ouvre une planche-contact filtrable par stade et lignée.

![Une mesure : 1,58 mm (1,576 mm dans la liste).](img/ch12/2d-mesure.png){.shot width=80%}

La mesure est `√(Δx² + Δy²) × taille de pixel` : la photographie est plane, il n'y a pas de Z. Les étiquettes se déplacent à la souris.

### Isoler le marquage (X-gal)

![Avant (à gauche) et après (à droite) : le marquage bleu ressort, le reste devient gris sombre.](img/ch12/2d-avant-apres.png){.shot width=100%}

Le X-gal rend un pixel plus **bleu** que le tissu voisin. Mais le fond mat porte aussi des grains bleutés. Pour ne pas les allumer, l'outil exige que le bleu soit **à l'intérieur d'un tissu jaune**.

![Le calcul, pixel par pixel.](img/ch12/xgal.svg){width=90%}

::: tech
Constantes du code : rapport bas 1,0, haut 1,8 ; contexte à 1/4 de résolution, flou de rayon 5 (≈ 40 px), seuil 5. Luminosité = 0,299 R + 0,587 V + 0,114 B. Le tout tourne dans un *worker* (la page reste fluide), seule la dernière requête est traitée, la carte de contexte est gardée tant que l'image ne change pas. L'outil est réglé pour du X-gal sur tissu jaune : d'autres colorations ou fonds peuvent être mal détectés.
:::

### Affichage, grille, orientation

![[Grille calibrée]{.ui} (200 µm) : une échelle de lecture sur la photographie.](img/ch12/2d-grille.png){.shot width=80%}


::::::: cols-wide-left
:::::: col
![[Réglages d'affichage]{.ui} (panneau [Affichage]{.ui}).](img/ch12/2d-affichage-c.png){.shot width=100%}
::::::
:::::: col
- **Réglages d'affichage** : [Luminosité]{.ui}, [Contraste]{.ui}, [Gamma]{.ui}, balance [Rouge]{.ui}/[Bleu]{.ui}, [Aplatir le fond (vignettage)]{.ui}. *Affichage seulement* : les mesures lisent la photo intacte. Par canal : `x = (v/255 · balance − ½)(1 + contraste/100) + ½ + luminosité/100`, puis `x^(1/gamma)`.
- **Aplatir le fond** : une surface lissée (quadratique) est ajustée sur les 40 % de pixels les plus sombres (le fond) et le gain correspondant est appliqué, entre 0,5 et 3.
::::::
:::::::

- **Grille calibrée** : un clic = aucune → large (≈ 120 px) → fine (≈ 60 px), pas en 1-2-5 µm.

![[Orientation]{.ui} : rotation de 25°, boussole A (antérieur) / P (postérieur).](img/ch12/2d-orientation.png){.shot width=75%}

L'**orientation** tourne l'image sans changer l'échelle (rotation, ±90°, miroir). L'administrateur enregistre la pose avec le jeu de données ; elle est réappliquée à chaque ouverture.

### Vue divisée et planche de figure

![[Vue divisée]{.ui} : deux embryons au **même grossissement physique**.](img/ch12/2d-vue-divisee.png){.shot width=85%}

La vue divisée échange une vue **physique** (µm par pixel d'écran + position) entre les deux côtés : deux photos prises à des zooms différents sont à la même échelle, et déplacer l'une déplace l'autre de la même distance réelle.

![Le [Constructeur de planche]{.ui} : liste (1), options (2), aperçu (3), export (4).](img/ch12/2d-planche.png){.shot width=80%}

La planche assemble plusieurs photographies en un PNG : **même échelle physique** (une barre commune, chaque image est ramenée au pixel le plus grossier, jamais agrandie) ou **même taille d'image** (une barre par panneau). Limites : 6000 px de large, 120 mégapixels. Elle s'ouvre aussi dans le Studio.

## 12.12 Raccourcis clavier et partage d'une vue

::: tldr
- Les raccourcis sont ignorés quand vous tapez dans un champ.
- **Partager une vue** = copier l'adresse de la page : l'état est dans le lien.
:::

:::::: cols
::::: col
**Viewer 3D**

| Touche | Action |
|---|---|
| <kbd>V</kbd> / <kbd>Échap</kbd> | Naviguer |
| <kbd>C</kbd> | Coupe |
| <kbd>M</kbd> | Mesurer |
| <kbd>I</kbd> | Inspecter une cellule |
| <kbd>D</kbd> | Distance entre cellules |

**Page 2D**

| Touche | Action |
|---|---|
| ← / → | Photo précédente / suivante |
| <kbd>B</kbd> | Planche-contact |
| <kbd>F</kbd> | Ajuster à l'écran |
:::::
::::: col
**Studio**

| Touche | Action |
|---|---|
| <kbd>V</kbd> <kbd>R</kbd> <kbd>E</kbd> | Sélection, rectangle, ellipse |
| <kbd>A</kbd> <kbd>L</kbd> <kbd>T</kbd> | Flèche, ligne, texte |
| <kbd>D</kbd> <kbd>G</kbd> <kbd>S</kbd> | Distance, angle, barre d'échelle |
| <kbd>Espace</kbd> | Déplacer (maintenu) |
| <kbd>Ctrl</kbd>+<kbd>K</kbd> | Palette de commandes |
| <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Maj</kbd>+<kbd>Z</kbd> | Annuler / rétablir |
| <kbd>Suppr</kbd> | Supprimer le calque |
| <kbd>[</kbd> / <kbd>]</kbd> | Tourner de −15° / +15° |

**Souris** : clic gauche glissé = tourner ; <kbd>Maj</kbd> ou clic droit/milieu = déplacer ; molette = zoom.
:::::
::::::

### Partager une vue

La page écrit toutes les secondes son état dans l'adresse (`#state=…`, compressé) : caméra, canaux, outil actif, plan de coupe, **mesures**, image de la série, qualité, réglages des outils. Copiez simplement l'adresse.

- Celui qui ouvre le lien voit : [Ce lien contient une vue enregistrée]{.ui} avec [Ouvrir la vue enregistrée]{.ui} ou [Ouvrir le jeu de données à neuf]{.ui}.
- [Réinitialiser l'espace de travail]{.ui} (bouton 22) remet la vue, les outils, les canaux, les mesures, le mode de rendu, l'exposition et le fond à leur état d'ouverture ; la **qualité** n'est pas modifiée.
- Le viewer n'a pas de bouton « Sauvegarder » : c'est l'adresse qui sert de sauvegarde. La page Comparer, elle, a [Sauvegarder]{.ui} / [Restaurer]{.ui} (§ 12.8).

::: remember
- Une mesure est calculée en **µm** sur ce que **vous voyez** ; un clic dans le vide est refusé.
- Coupe oblique et Z-stack s'excluent l'un l'autre.
- Le Studio exporte sans perte (au niveau affiché sur le format 6) ; son JSON ne contient jamais de pixels.
- Sur le format 6, l'affichage est en WebP Q30. Les **exports** sont sans perte ; les **mesures** suivent l'affichage (case [Chargement rapide]{.ui}).
- Comparer = les vraies pages dans des cadres, avec un budget mémoire partagé.
- Graphiques trace ce qui est à l'écran, à partir des voxels sans perte ; dans Comparer, une couleur par jeu de données.
- « Isoler le marquage » est une aide visuelle, pas une mesure.
:::
