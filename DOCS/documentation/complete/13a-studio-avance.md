# 13A. Le Studio avancé : ImageJ dans le Studio

::: chapter-intro
- Le Studio a une seconde vue, [Avancé]{.ui} : les outils d'**ImageJ 1.54p** et un ensemble de commandes de **Fiji 2.18.0**, avec leurs menus, leurs boîtes de dialogue et leurs chiffres, dans votre navigateur.
- Vous aplatissez la figure en une image (Projection Z), ou vous ouvrez n'importe quel jeu de données du site, puis vous **seuillez, comptez, mesurez, filtrez, colocalisez** comme dans Fiji, et vous enregistrez des fichiers TIFF, PNG ou CSV.
- Le jeu de données n'est jamais modifié : vous travaillez sur une **copie** conservée dans ce navigateur, qui survit à un onglet fermé ou à un plantage.
:::

::: note
La vue Avancé est un plugin, **Advanced Studio** (son nom dans la marketplace, version 1.8.6 au moment de la rédaction). L'administrateur l'installe depuis l'onglet [Plugins]{.ui}, bouton [Marketplace]{.ui} ; il demande la plateforme web 1.88.0 ou plus récente. Sans lui, le Studio n'offre que sa vue Simple (chapitre 12). Les macros, l'autre moitié de ce plugin, ont leur propre chapitre (13B).
:::

## 13A.1 Deux vues d'un même Studio

La vue **Simple** du Studio (§ 12.7) est une planche de dessin : vous ajoutez des flèches, du texte, des distances et une barre d'échelle sur une image, puis vous exportez une figure. Elle ne regarde jamais la valeur des voxels.

La vue **Avancé** fait l'inverse. Elle lit les voxels du plan que vous avez choisi, en pleine précision, et vous donne les outils d'ImageJ pour travailler dessus : segmenter, compter, mesurer, filtrer, comparer des canaux.

::: analogy
**Une paillasse à côté du microscope.** Le viewer est le microscope : vous regardez, vous ne touchez jamais à l'échantillon. La vue Avancé est la paillasse voisine, où vous posez une **copie** d'un champ et la traitez comme vous voulez. Quoi que vous renversiez sur la paillasse, la lame du microscope reste propre.
:::

![Les deux vues. La vue Simple annote une image ; la vue Avancé transforme la figure en une image que vous analysez. Le jeu de données sur le serveur est seulement lu.](img/ch13a/deux-vues.svg){width=96%}

:::: cols
::: col
**À quoi elle sert**

- analyser **un plan** ou **une pile de coupes** d'un jeu de données ;
- la routine habituelle d'ImageJ : seuil, Analyser les particules, mesures, gestionnaire de ROI, colocalisation ;
- lire les **intensités brutes** du TIFF d'origine, quand l'administrateur a construit les archives de téléchargement (§ 8.7).
:::
::: col
**À quoi elle ne sert pas**

- à modifier le jeu de données : la copie du serveur est en **lecture seule** ;
- au suivi cellulaire : les trajectoires viennent toujours d'Imaris (§ 8.4) ;
- à analyser en entier le volume d'une acquisition de plusieurs gigaoctets : la mémoire du navigateur fixe la limite (§ 13A.12).
:::
::::

Les commandes ImageJ sont un **portage d'ImageJ 1.54p** : mêmes menus, mêmes champs de dialogue, mêmes valeurs par défaut, et leurs résultats sont vérifiés contre des fichiers enregistrés avec ImageJ lui-même. Les commandes Fiji ont été **réécrites à partir des sorties publiées de Fiji**, jamais de son code, et vérifiées contre les sorties d'un vrai Fiji 2.18.0.

::: warning
Tout ce que vous faites dans la vue Avancé modifie **votre copie**, dans votre navigateur. Les autres visiteurs du site, et le jeu de données lui-même, ne le voient jamais. Pour garder un résultat, enregistrez un fichier (TIFF, PNG, CSV). La copie du navigateur est un filet de sécurité, pas une archive (§ 13A.11).
:::

## 13A.2 Ouvrir la vue Avancé {.page}

::: steps
1. Dans le viewer, ouvrez une figure dans le Studio comme d'habitude : depuis l'inspecteur de coupe sur un plan **XY, XZ ou YZ**, ou depuis l'explorateur Z-Stack ([Ouvrir dans le Studio de coupe]{.ui}).
2. En haut du Studio, le sélecteur affiche [Simple]{.ui} | [Avancé]{.ui}. Le Studio s'ouvre toujours en Simple. Cliquez sur [Avancé]{.ui}.
3. La fenêtre Avancé prend toute la zone du Studio, encore vide, et la boîte **Projection Z** s'ouvre aussitôt par-dessus (§ 13A.3).
4. Pour revenir : [Fichier › Retour à la vue Simple]{.ui}. Pour fermer le Studio : [Fichier › Fermer le Studio]{.ui}. Si certaines images contiennent des modifications non enregistrées, on vous le demande d'abord.
:::

![L'en-tête du Studio avec ses deux vues (repère 10).](img/ch12/studio.png){.shot width=60%}

::: legend
| n | ce que c'est |
|--|--------------|
| 10 | Le sélecteur de vue : [Simple]{.ui} / [Avancé]{.ui} |
:::

La première fois que vous ouvrez le Studio sur une page, le sélecteur montre une entrée grisée [Chargement…]{.ui} à côté de [Simple]{.ui}, à la place de [Avancé]{.ui}, pendant que les fichiers du plugin arrivent. Ils ne sont récupérés qu'à ce moment : un visiteur qui n'ouvre jamais le Studio n'en télécharge aucun. S'ils n'arrivent pas, la vue Simple continue de fonctionner et un message dit *Les autres vues du Studio n’ont pas pu être chargées.* ; l'ouverture suivante réessaie.

### Quand le bouton [Avancé]{.ui} est grisé

Passez la souris dessus : une info-bulle donne la raison.

| Info-bulle | Pourquoi | Que faire |
|---|---|---|
| *La vue Avancée nécessite un plan aligné sur un axe (inspecteur XY, XZ ou YZ, ou navigateur de pile Z).* | la figure est un plan **oblique** | utilisez un plan XY, XZ ou YZ, ou ouvrez le plan oblique depuis la bibliothèque (§ 13A.10) |
| *La vue Avancée nécessite un volume affiché.* | aucun volume n'est monté | ouvrez d'abord un jeu de données |
| *La vue Avancée n’est pas disponible pour cette figure.* | une figure de Comparer, une page affichée dans une autre page, ou un plan de série temporelle **stabilisée** | ouvrez le jeu de données seul dans le viewer ; utilisez les images brutes |

::: note
La vue Avancé n'existe que dans le viewer de volumes, sur les jeux de données **3D** et **Live**. Elle n'est jamais proposée sur la page des photographies 2D, ni dans Comparer (ni ses panneaux, ni son propre Studio). Une photographie peut quand même être ouverte depuis la bibliothèque (§ 13A.10).
:::

## 13A.3 Aplatir la figure : Projection Z

La figure que vous avez amenée du viewer est une **tranche** de coupes (pour l'explorateur Z-Stack, les coupes sous sa barre). La boîte Projection Z la transforme en image ImageJ, exactement comme le fait la commande [Image › Piles › Projection Z…]{.ui} d'ImageJ.

![La boîte Projection Z, deux cas : à gauche l'embryon de démonstration (ligne Résolution), à droite un jeu de données de démonstration, qui a un TIFF d'origine (ligne Source). Une même boîte montre l'une ou l'autre ligne, jamais les deux.](img/ch13a/z-project.png){.shot width=74%}

::: legend
| n | ce que c'est |
|--|--------------|
| 1 | [Première coupe]{.ui} / [Dernière coupe]{.ui} : les coupes de la tranche à utiliser |
| 2 | [Type de projection]{.ui} |
| 3 | [Résolution]{.ui} (à gauche) : une ligne par niveau du jeu de données, avec sa mémoire à 8 et 32 bits |
| 4 | [Source]{.ui} (à droite) : TIFF d'origine ou volume traité, affiché seulement quand le jeu de données a un TIFF |
:::

- **Type de projection** : [Intensité moyenne]{.ui} (par défaut la première fois), [Intensité maximale]{.ui}, [Intensité minimale]{.ui}, [Somme des coupes]{.ui}, [Écart type]{.ui}, [Médiane]{.ui}, ou [Pile (sans projection)]{.ui}, qui garde toutes les coupes comme une vraie pile en z (§ 13A.5). La méthode choisie est mémorisée pour la fois suivante (sauf *Pile (sans projection)*).
- **Résolution** : chaque ligne indique la taille, le nombre de canaux et la mémoire à 8 et à 32 bits, par exemple `1946 × 1946 px, 3 c — 11 Mo (8 bits) / 43 Mo (32 bits)`. Une ligne n'est proposée que si le résultat **et une copie d'annulation** tiennent dans la mémoire de la vue ; un niveau qui ne tient pas est marqué *trop grand pour cet appareil* (§ 13A.12).
- **Les canaux** : le résultat est toujours **une seule** image composite, avec un élément par canal (le curseur `c` les parcourt). Pour obtenir une image par canal, utilisez ensuite [Image › Couleur › Séparer les canaux]{.ui}.
- Une figure qui est un **plan unique** n'a pas de champs de coupes : la boîte dit *La figure est un plan unique : elle s’ouvre telle qu’elle est stockée.*
- Sur une série temporelle, l'image est prise dans **l'image de la figure**.

Le résultat est une nouvelle image nommée d'après le jeu de données, l'axe, les coupes et la méthode.

### Pendant le chargement

La fenêtre de l'image s'ouvre **tout de suite**, avec une carte de chargement en son centre.

![Deux images se chargent en même temps : chaque fenêtre a sa barre et son bouton Annuler.](img/ch13a/chargements.png){.shot width=88%}

::: legend
| n | ce que c'est |
|--|--------------|
| 1 | La fenêtre de l'image en cours de chargement, déjà à son nom |
| 2 | Ce qui est lu : bande, plans et voxels (`Chargement 40 % — bande 2/5, plans 1–72 — …`) |
| 3 | La barre de progression de **cette** image |
| 4 | [Annuler]{.ui} : n'arrête que ce chargement |
| 5 | Une deuxième image, avec sa propre barre |
:::

- **Plusieurs à la fois** : pendant qu'une image arrive, vous pouvez en ouvrir une autre ou travailler sur une image déjà ouverte.
- **Fermer la fenêtre** revient à cliquer sur [Annuler]{.ui}. Les autres chargements continuent.
- Une image terminée passe au premier plan, sauf si vous travaillez déjà sur une autre.

::: example
**La tranche de démonstration.** L'embryon de démonstration fait 1946 × 1946 pixels, 72 coupes, 3 canaux. Une intensité maximale des 72 coupes en pleine résolution lit 72 × 1946² × 3 ≈ 818 millions de voxels et donne **une** image de 1946² × 3 octets = **11 Mo**. *Pile (sans projection)* garde les 72 coupes : environ **780 Mio** à 8 bits, plus autant pour l'annulation. Cela ne tient que dans le plus grand budget de mémoire (2 Gio) ; avec un budget plus petit, choisissez moins de coupes ou une résolution plus grossière.
:::

### Profondeur en bits : ce que vous obtenez

| Source | Maximum, Minimum, Moyenne | Médiane | Somme, Écart type |
|---|---|---|---|
| Volume traité (8 bits) | 8 bits | 8 bits | 32 bits |
| TIFF d'origine | la profondeur propre du TIFF | 8 bits pour un TIFF 8 bits, sinon 32 bits | 32 bits |

::: warning
**Le volume traité n'est pas votre donnée brute.** Ses voxels sont en 8 bits, le fond a été soustrait et la dynamique fenêtrée par le pipeline (chapitres 5 et 6). Ils sont lus **sans perte** (rien n'est recompressé), mais les intensités mesurées dessus sont relatives, pas les comptes de la caméra. Quand le champ [Source]{.ui} propose le **TIFF d'origine**, choisissez-le pour toute mesure d'intensité : c'est l'acquisition brute à sa propre profondeur (souvent 16 bits), sans soustraction du fond.
:::

::: tech
- La voie TIFF lit le TIFF d'origine **coupe par coupe** depuis le serveur, par requêtes d'intervalles d'octets : seules les coupes de votre plage sont téléchargées. Le TIFF contient un niveau de résolution du `.ims` (l'option `--with-downloads` du pipeline, § 8.7) ; s'il est plus grossier que le volume, la boîte le dit.
- Les règles 8 bits et 32 bits sont celles du `ZProjector` d'ImageJ appliquées à une entrée 8 bits ; la somme et l'écart type sont en flottants 32 bits parce qu'ils dépassent 255.
:::

## 13A.4 La fenêtre : menus, outils, barre d'état {.page}

![La vue Avancé après une projection d'intensité maximale, avec la fenêtre Luminosité/Contraste ouverte.](img/ch13a/vue-avancee.png){.shot width=95%}

:::::: cols
::::: col
::: legend
| n | ce que c'est |
|--|--------------|
| 1 | Barre de menus, de [Fichier]{.ui} à [Aide]{.ui} |
| 2 | Barre d'outils (sélections, baguette, zoom, main) |
| 3 | L'onglet de l'image, avec son sous-titre (canal, taille, type, mémoire) |
:::
:::::
::::: col
::: legend
| n | ce que c'est |
|--|--------------|
| 4 | Barre des canaux (`c: tous` et son curseur) |
| 5 | Barre d'état : coordonnées, valeur, progression et [Annuler]{.ui} |
| 6 | Une fenêtre flottante (ici Luminosité/Contraste) |
:::
:::::
::::::

**Les menus** sont ceux d'ImageJ : [Fichier]{.ui}, [Édition]{.ui}, [Image]{.ui}, [Traitement]{.ui}, [Analyse]{.ui}, [Plugins]{.ui}, [Fenêtre]{.ui}, [Aide]{.ui}.

**La barre d'outils**, de gauche à droite : [Rectangle]{.ui}, [Ovale]{.ui}, [Polygone]{.ui}, [Main levée]{.ui}, [Ligne droite]{.ui}, [Ligne brisée]{.ui}, [Angle]{.ui}, [Point]{.ui}, [Baguette (contour)]{.ui}, puis [Zoom]{.ui} et [Déplacer (main)]{.ui}. La ligne, le point et la baguette ont des options (double-clic sur le bouton).

**Les étapes longues** affichent une barre de progression dans la barre d'état. [Annuler]{.ui}, ou <kbd>Échap</kbd>, les arrête ; une étape annulée laisse l'image telle qu'elle était, sauf une étape lancée sans annulation (§ 13A.12), qui garde les canaux déjà traités.

**Les fenêtres d'outils** (Luminosité/Contraste, Seuil, Outil canaux, gestionnaire de ROI, Résultats, graphiques, tableaux) flottent au-dessus des images et peuvent être déplacées.

### Chaque image dans sa propre vue

Chaque image ouverte a un **onglet**. Vous les disposez comme les fenêtres d'un bureau, à l'intérieur du Studio :

- faites glisser un onglet sur un autre panneau : déposez-le au **centre** pour l'y ajouter comme onglet, sur un **bord** pour scinder le panneau ;
- chaque onglet peut être **réduit** dans le dock [Images réduites]{.ui} (et restauré), **ancré**, **détaché** en fenêtre flottante, ou fermé ;
- faites glisser un séparateur pour redimensionner ; double-cliquez sur un séparateur pour égaliser les panneaux ; double-cliquez sur un onglet pour donner toute la zone à son groupe ;
- [Fenêtre › Mosaïque]{.ui} et [Fenêtre › Cascade]{.ui} réorganisent tout ; la disposition revient après un rechargement.

![Après *Image › Couleur › Séparer les canaux* : le composite et ses vues par canal dans une même grille, un canal réduit dans le dock, pendant qu'un onglet est glissé.](img/ch13a/canaux-separes.png){.shot width=78%}

::: legend
| n | ce que c'est |
|--|--------------|
| 1 | L'image composite |
| 2 | Une vue par canal (`C2-…`) |
| 3 | Zone de dépôt de l'onglet glissé |
| 4 | Le dock [Images réduites]{.ui} |
:::

<div class="pagebreak"></div>

### Raccourcis clavier

Comme dans ImageJ, la plupart des raccourcis sont de **simples touches** sans modificateur. [Aide › Raccourcis clavier…]{.ui} les liste tous ; les principaux :

:::: cols
::: col
| Touche | Commande |
|---|---|
| <kbd>Ctrl</kbd>+<kbd>S</kbd> | Enregistrer sous › TIFF… |
| <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd> | Annuler / Rétablir |
| <kbd>Maj</kbd>+<kbd>C</kbd> | Luminosité/Contraste… |
| <kbd>Maj</kbd>+<kbd>T</kbd> | Seuil… |
| <kbd>Maj</kbd>+<kbd>D</kbd> | Dupliquer… |
| <kbd>Maj</kbd>+<kbd>X</kbd> | Recadrer |
| <kbd>Maj</kbd>+<kbd>H</kbd> | Vues orthogonales |
:::
::: col
| Touche | Commande |
|---|---|
| <kbd>m</kbd> | Mesurer |
| <kbd>t</kbd> | Ajouter au gestionnaire de ROI |
| <kbd>h</kbd> / <kbd>k</kbd> | Histogramme / Profil d'intensité |
| <kbd>&lt;</kbd> <kbd>&gt;</kbd> | coupe précédente / suivante |
| <kbd>+</kbd> / <kbd>-</kbd> | zoom avant / arrière |
| <kbd>l</kbd> | Chercher une commande… |
| <kbd>Espace</kbd> (maintenue) | déplacer l'image |
:::
::::

::: tip
Perdu dans les menus ? [Plugins › Utilitaires › Chercher une commande…]{.ui} (<kbd>l</kbd>) retrouve une commande par son nom. <kbd>Ctrl</kbd>+<kbd>Maj</kbd>+<kbd>P</kbd> (Propriétés) et <kbd>Ctrl</kbd>+<kbd>Maj</kbd>+<kbd>S</kbd> (Lisser) sont des touches d'ImageJ, mais certains navigateurs se les réservent : les entrées de menu fonctionnent toujours.
:::

## 13A.5 Les piles : canaux × coupes × images {.page}

Une image de la vue Avancé est une **hyperpile** ImageJ : C canaux × Z coupes × T images. Une projection est une pile d'une seule coupe ; *Pile (sans projection)*, la bibliothèque et les fichiers TIFF donnent de vraies piles.

![Comment les plans d'une hyperpile sont numérotés, et la barre des canaux avec sa position « tous ».](img/ch13a/hyperpile.svg){width=86%}

![Une pile de 72 coupes à trois canaux.](img/ch13a/pile.png){.shot width=66%}

::: legend
| n | ce que c'est |
|--|--------------|
| 1 | Le sous-titre, comme dans ImageJ : `c:… z:…`, type, taille |
| 2 | Le curseur des canaux, ici sur `c: tous` |
| 3 | Le curseur `z` et son compteur `n/N` |
| 4 | Le bouton de lecture |
| 5 | La lecture de la valeur, une par canal (`value=a,b,c`) |
:::

- **Curseurs** : un par dimension sous l'image, `z` (coupes) et `t` (images), chacun avec son compteur et un bouton ▶ qui le lit. La vitesse (de 0,1 à 1000 images par seconde), la première et la dernière image et la boucle se règlent dans [Image › Piles › Animation › Options d’animation…]{.ui}.
- **Touches** : <kbd>&lt;</kbd> ou <kbd>,</kbd> coupe précédente, <kbd>&gt;</kbd> ou <kbd>.</kbd> coupe suivante, <kbd>\\</kbd> démarre ou arrête l'animation, <kbd>/</kbd> lance Re-découper.
- **La barre des canaux a une position de plus qu'il n'y a de canaux.** La position `c: tous` montre tous les canaux ensemble et la lecture liste chaque valeur ; la position `c: 2/3 (nom)` montre ce canal seul.

::: why
**Pourquoi `c: tous`, alors qu'ImageJ n'en a pas ?** Dans ImageJ, le composite n'a pas de position propre sur le curseur. Ici, les canaux d'une pile en z restent dans **une seule** image : vous les voyez ensemble, vous en mesurez un, ou vous les séparez, sans jongler entre trois fenêtres. C'est un changement volontaire par rapport à ImageJ.
:::

### Traiter toutes les images ?

Un filtre ou une opération sur les pixels lancé sur une pile pose la question **Traiter la pile ?** : *Traiter les 216 images ?* sur la pile de démonstration (3 canaux × 72 coupes ; le nombre compte tous les plans : canaux × coupes × images), avec [Oui]{.ui}, [Non]{.ui}, [Annuler]{.ui} :

- [Oui]{.ui} traite tous les plans (chaque canal, chaque coupe, chaque image) ;
- [Non]{.ui} seulement le plan affiché ; [Annuler]{.ui} rien ;
- une image à plan unique n'est jamais interrogée ; une image multicanal affichée en mode **Composite** est traitée en entier, sans la question (la question apparaît quand un seul canal est affiché).

![La question posée avant qu'un filtre s'exécute sur toute une pile (Flou gaussien sur la pile de démonstration, un canal affiché).](img/ch13a/traiter-pile.png){.shot width=50%}

### Les menus des piles

| Menu | Ce qu'il contient |
|---|---|
| [Image › Piles]{.ui} | ajouter / supprimer une coupe, choisir la coupe, Images vers pile, Pile vers images, Créer un montage…, Re-découper, Projection Z…, Projection 3D…, Vues orthogonales, Profil sur l’axe Z, Étiqueter…, Statistiques, Mesurer la pile… |
| [Image › Piles › Outils]{.ui} | Combiner…, Concaténer…, Projection Z groupée…, Insérer…, Créer une sous-pile… (`2-14`, `1-100-2`, `7,9,25,27`), Réduire…, Inverser |
| [Image › Hyperstacks]{.ui} | Nouvelle hyperpile…, Pile vers hyperpile…, Hyperpile vers pile, Réduire la dimensionnalité…, Créer un sous-ensemble…, Réordonner l’hyperpile, Code couleur temporel |
| [Image › Type]{.ui} | 8 bits, 16 bits, 32 bits pour une pile entière ; Couleur RVB, Pile RVB, Pile TSL, Pile Lab, 8 bits couleur |

::: tech
- Une image **RVB** est faite de trois plans 8 bits affichés comme une seule image ; sa lecture est `value=R,G,B` et l'Outil canaux dit *Image RVB : ses plans rouge, vert et bleu ne sont pas des canaux.* Les mesures lisent sa luminance avec les poids 1/3, 1/3, 1/3, ou 0,299, 0,587, 0,114 quand [Édition › Options › Conversions… › Conversions RVB pondérées]{.ui} est cochée.
- Les mesures notent où elles ont été prises dans les colonnes `Slice`, `Frame` et `Ch` ; une sélection se souvient de sa coupe, si bien que « Tout afficher » du gestionnaire de ROI dessine chacune sur son propre plan.
:::

## 13A.6 Mesurer et segmenter

C'est la routine habituelle de Fiji, avec les mêmes menus.

::: steps
1. **Régler l'échelle** : une image venue de la figure porte déjà la taille de voxel de son niveau, en µm. Vérifiez-la dans [Image › Afficher les infos…]{.ui}.
2. **Choisir ce qu'on mesure** : [Analyse › Définir les mesures…]{.ui} (aire, moyenne, périmètre, descripteurs de forme, Feret, limiter au seuil, rediriger vers un autre canal…).
3. **Sélectionner** : dessinez avec la barre d'outils, ou cliquez avec la baguette à l'intérieur d'un objet.
4. **Mesurer** (<kbd>m</kbd>), ou ajoutez la sélection au gestionnaire de ROI (<kbd>t</kbd>) et mesurez-les toutes d'un coup.
5. **Garder le tableau** : dans la fenêtre Résultats, [Fichier]{.ui} l'enregistre en CSV.
:::

::: example
Sur l'embryon de démonstration en pleine résolution, un pixel mesure 1,277 × 1,277 µm, donc **un pixel = 1,632 µm²**. Une sélection de 10 000 pixels a une aire de **16 316 µm²**, ce que montre la colonne `Area` une fois l'image calibrée.
:::

**La fenêtre Résultats** est le tableau dans lequel écrivent toutes les commandes d'Analyse : Mesurer, Analyser les particules, le gestionnaire de ROI, les statistiques de l'histogramme. Une ligne par mesure. Ses nombres sont écrits **exactement comme ImageJ les écrit** : une valeur copiée depuis ce tableau est le même texte que dans Fiji. La fenêtre montre au plus 20 000 lignes à l'écran ; enregistrez le tableau en CSV pour les avoir toutes.

![Trois sélections ovales dans le gestionnaire de ROI, mesurées ensemble avec Mesure multiple.](img/ch13a/resultats-roi.png){.shot width=72%}

::: legend
| n | ce que c'est |
|--|--------------|
| 1 | Le gestionnaire de ROI |
| 2 | Le tableau Résultats de [Mesure multiple]{.ui} : une ligne par canal, un groupe de colonnes par sélection (AREA1 … MAX3) |
| 3 | Le numéro de ligne et la colonne `CH` : le canal de chaque ligne (pas de colonne `Slice` sur un plan unique) |
:::

### Seuiller et segmenter

![La fenêtre Seuil sur une projection, avec la surcouche rouge.](img/ch13a/seuil.png){.shot width=88%}

::: legend
| n | ce que c'est |
|--|--------------|
| 1 | La méthode |
| 2 | Les curseurs inférieur et supérieur |
| 3 | La surcouche : les pixels retenus, en rouge |
| 4 | [Appliquer]{.ui} |
:::

- [Image › Ajuster › Seuil…]{.ui} (<kbd>Maj</kbd>+<kbd>T</kbd>) : les curseurs ne changent que l'**affichage** tant que vous n'appuyez pas sur [Appliquer]{.ui}. Un pixel exactement sur un seuil compte comme au-dessus.
- [Image › Ajuster › Auto Threshold]{.ui} (les 17 méthodes globales de Fiji, *Tout essayer* compris) et [Auto Local Threshold]{.ui} (9 méthodes locales).
- [Traitement › Binaire]{.ui} : Convertir en masque, Éroder, Dilater, Ouverture, Fermeture, Remplir les trous, Contour, Squelettiser, Carte de distance, Points ultimes, **Ligne de partage des eaux (Watershed)**, Voronoï.
- [Traitement › Trouver les maxima…]{.ui} : un point par maximum local, avec un aperçu en direct ; sorties Nombre, Sélection de points, Liste, Particules segmentées…
- [Analyse › Analyser les particules…]{.ui} : compte et mesure les objets d'une image seuillée de 8, 16 ou 32 bits, coupe par coupe sur une pile.
- **Fiji** : [Analyse › Compteur d'objets 3D]{.ui} (objets en 3D, à travers les coupes), [Plugins › Squelette › Squelettiser (2D/3D)]{.ui} et [Analyse › Squelette › Analyser le squelette (2D/3D)]{.ui}, [Analyse › Épaisseur locale]{.ui}, et [Plugins › Analyse › Compteur de cellules › Cell Counter]{.ui} pour compter à la main.

::: tech
- Un polygone, une sélection à main levée ou une ligne épaisse couvre exactement les pixels qu'ImageJ couvre (sa règle `PolygonFiller`) : un centre de pixel sur un bord gauche est dehors, sur un bord droit dedans. Le triangle (0,0)–(4,0)–(0,4) couvre **10 pixels**.
- Analyser les particules sur une image binaire sans seuil prend 255 comme objets. Une image RVB doit d'abord être seuillée avec [Image › Ajuster › Seuil de couleur…]{.ui}.
- Les étapes lourdes sur une image de 5735 × 5735 prennent quelques secondes : mesuré dans un navigateur, Trouver les maxima segmenté environ 10 s, la ligne de partage des eaux environ 11 s.
:::

## 13A.7 Colocalisation

[Analyse › Colocalisation…]{.ui} compare deux canaux (ou deux images) pixel par pixel, sur toute l'image ou dans une sélection.

![Colocalisation des canaux 2 (GFP) et 3 (Pecam1) avec les seuils automatiques de Costes.](img/ch13a/coloc.png){.shot width=88%}

::: legend
| n | ce que c'est |
|--|--------------|
| 1 | Le tableau de résultats |
| 2 | L'histogramme 2D (comptes en log, droite de régression, seuils) |
| 3 | Les seuils utilisés (T1, T2, pixels au-dessus des deux, `THRESHOLDS = Costes (ok)`) |
:::

- **Seuils** : [Aucun (au-dessus de zéro)]{.ui}, [Manuel]{.ui} ou [Costes automatique]{.ui} ; [Exclure les pixels zéro-zéro]{.ui} écarte le fond où les deux canaux valent 0.
- **Résultats** : r de Pearson (tous les pixels, et au-dessus des deux seuils), M1 et M2 de Manders, tM1 et tM2 seuillés (l'en-tête de colonne nomme le dénominateur choisi dans [Dénominateur de tM1 / tM2]{.ui}), le seuil de Costes, l'ICQ de Li et le coefficient de recouvrement.
- [Analyse › Colocalisation › Coloc 2]{.ui} lance le Coloc 2 de Fiji avec ses propres options.

::: example
**M1 de Manders sur quatre pixels.** Le canal 1 a les valeurs 100, 50, 30 et 20 (total 200). Le canal 2 est au-dessus de son seuil sur les deux premiers pixels seulement. M1 = (100 + 50) / 200 = **0,75** : les trois quarts du signal du canal 1 se trouvent là où le canal 2 est présent.
:::

::: see
L'outil **Graphiques** du viewer (§ 12.9) trace une carte de densité de deux canaux avec Pearson et Manders sur les voxels du volume affiché, en 3D. La commande Colocalisation travaille sur une image 2D ou une sélection, avec les seuils automatiques de Costes ; Coloc 2 y ajoute le test de significativité de Costes.
:::

## 13A.8 Filtres, contraste et domaine fréquentiel

Chaque boîte de dialogue de filtre a une case **[Aperçu]{.ui}** : vous voyez le résultat sur la zone visible avant de valider. Sur une très grande image, si la mémoire manque, la boîte dit *Pas assez de mémoire pour un aperçu en direct* au lieu de l'aperçu.

| Famille et menu | Commandes |
|------------|---------------------------------|
| **Filtres 2D**, [Traitement › Filtres]{.ui} | Flou gaussien, Médian (rayon ≤ 100), Moyenne, Minimum, Maximum (rayon ≤ 1000), Masque flou, Convolution (noyau jusqu'à 31 × 31), Variance, Chapeau haut-de-forme |
| **Filtres 3D**, [Traitement › Filtres]{.ui} | Flou gaussien 3D, Médiane 3D, Moyenne 3D, Minimum 3D, Maximum 3D, Variance 3D (rayon ou sigma en X, Y et Z) |
| **Fond**, [Traitement › Soustraire le fond…]{.ui} | bille roulante ou paraboloïde glissant, rayon de 50 pixels par défaut |
| **Contraste**, [Traitement › Améliorer le contraste…]{.ui} et [Améliorer le contraste local (CLAHE)]{.ui} | 0,35 % de pixels saturés par défaut ; normaliser, égaliser |
| **Bruit**, [Traitement › Bruit]{.ui} | Supprimer les grains, Supprimer les valeurs aberrantes, Supprimer les NaN, Ajouter du bruit, Poivre et sel |
| **Calcul d'images**, [Traitement › Maths]{.ui} et [Traitement › Calculatrice d’images…]{.ui} | Ajouter, Soustraire, Multiplier, Logarithme, Gamma… ; une image avec une autre |
| **Fréquences**, [Traitement › FFT]{.ui} | FFT, FFT inverse, Filtre passe-bande, Filtre personnalisé, Math FD (taille complétée d'au plus 8192 × 8192) |
| **Relief**, [Traitement › Ombres]{.ui} | ombres selon 8 directions |
| **Fiji**, [Image › Ajuster › Correction du photoblanchiment]{.ui} et [Plugins › Traitement › Anisotropic Diffusion 2D]{.ui} | correction du photoblanchiment d'une pile temporelle ; lissage qui préserve les contours |

::: warning
**Le fond est déjà soustrait.** Le pipeline a retiré le fond du volume traité (chapitre 5). Lancer [Soustraire le fond…]{.ui} dessus agit une **seconde fois** sur des données 8 bits déjà nettoyées, ce qui peut manger du signal faible. Utilisez-le sur une image lue depuis le **TIFF d'origine**, qui est brut.
:::

- **Fond clair est décoché par défaut** dans Soustraire le fond, contrairement à ImageJ, parce que les images de fluorescence ont un fond sombre. Votre dernier choix est conservé pour la session.
- **La correction du photoblanchiment** (Rapport simple, Ajustement exponentiel, Appariement d'histogramme) corrige l'affaiblissement d'une série temporelle **sur votre copie**. Le viewer lui-même ne compense toujours pas le photoblanchiment (§ 5.13).
- La FFT d'une image **RVB** transforme sa luminosité (TSL) puis la remet dans les couleurs.

::: note
Le filtre gaussien du viewer (chapitre 11) est un réglage d'affichage de la vue 3D. Les filtres d'ici modifient les pixels de votre copie, et peuvent être annulés tant que la mémoire le permet.
:::

## 13A.9 Vues et figures {.page}

![Une pile avec ses Vues orthogonales : les coupes XZ et YZ suivent le réticule.](img/ch13a/vues-orthogonales.png){.shot width=88%}

::: legend
| n | ce que c'est |
|--|--------------|
| 1 | L'image XY (la pile) |
| 2 | La vue XZ |
| 3 | La vue YZ |
| 4 | Le réticule : cliquez sur l'une des trois images pour le déplacer |
:::

- [Image › Piles › Vues orthogonales]{.ui} (<kbd>Maj</kbd>+<kbd>H</kbd>) : des coupes XZ et YZ à côté de la pile, mises à jour en direct quand vous cliquez ou changez de coupe. Elles sont refusées quand les coupes sont plus de 100 fois plus espacées que les pixels.
- [Image › Piles › Projection 3D…]{.ui} : une projection tournante de la pile (Point le plus proche, Point le plus brillant ou Valeur moyenne ; rotation autour de X, Y ou Z), en nouvelle pile.
- [Image › Hyperstacks › Code couleur temporel]{.ui} : colore chaque image d'une série temporelle selon son instant, dans une seule image.
- **Tables de couleurs** : [Image › Tables de couleurs]{.ui} contient les tables d'ImageJ (Feu, Gris, Glace, Spectre, HiLo…) et les **34 tables de Fiji** (mpl-viridis, glasbey, Thermal…). [Image › Couleur › Afficher les LUT]{.ui} les montre toutes ; [Modifier la LUT…]{.ui} en change une.
- **Sur l'image** : [Analyse › Outils › Barre d'étalonnage…]{.ui}, [Analyse › Étiquette]{.ui}, barre d'échelle et grille ([Analyse › Outils]{.ui}), surimpressions ([Image › Surimpression]{.ui} : Ajouter la sélection <kbd>b</kbd>, Aplatir), [Image › Piles › Créer un montage…]{.ui}.
- **Graphiques** : [Analyse › Profil d’intensité]{.ui} (<kbd>k</kbd>), [Image › Piles › Profil sur l’axe Z]{.ui}, [Analyse › Tracé de surface...]{.ui}, [Analyse › Histogramme]{.ui} (<kbd>h</kbd>). Les fenêtres de graphiques et de tableaux s'exportent en PNG et en CSV.

![Code couleur temporel : chaque plan de la pile coloré selon sa position, avec son échelle de couleurs.](img/ch13a/code-couleur-temporel.png){.shot width=70%}

::: example
Sur l'embryon de démonstration, les coupes sont espacées de 5,54 µm et les pixels larges de 1,28 µm : un rapport d'environ 4,3, bien en dessous de la limite de 100 : les Vues orthogonales s'ouvrent.
:::

::: note
Le texte dessiné dans une image (étiquettes, barre d'étalonnage, titres de graphiques) utilise la police du navigateur aux positions d'ImageJ : il a un aspect légèrement différent d'une figure Fiji.
:::

## 13A.10 Ouvrir d'autres images : Ouvrir depuis la bibliothèque et fichiers {.page}

[Fichier › Ouvrir depuis la bibliothèque…]{.ui} amène **n'importe quel jeu de données du site** dans la vue Avancé, sans l'ouvrir dans le viewer.

![Ouvrir depuis la bibliothèque sur la série temporelle de démonstration, en mode pile en z.](img/ch13a/bibliotheque.png){.shot width=92%}

:::::: cols
::::: col
::: legend
| n | ce que c'est |
|--|--------------|
| 1 | [Rechercher un jeu de données]{.ui} |
| 2 | Pastilles de type |
| 3 | Le badge [TIFF]{.ui} : le jeu de données a un TIFF d'origine (affiché une fois la fiche sélectionnée) |
| 4 | Le jeu de données affiché ([À l'écran]{.ui}) |
:::
:::::
::::: col
::: legend
| n | ce que c'est |
|--|--------------|
| 5 | Mode : [Pile en z (projection)]{.ui} ou [Plan oblique]{.ui} |
| 6 | La ligne de résultat, avant toute lecture |
| 7 | [Ouvrir]{.ui} |
:::
:::::
::::::

::: steps
1. Choisissez un jeu de données à gauche (recherche, filtre par type).
2. À droite, choisissez **Pile en z (projection)** (première et dernière coupe, type de projection, *Pile (sans projection)* compris, résolution, et le point temporel d'une série temporelle) ou **Plan oblique** (lacet, tangage, roulis, position, épaisseur de la tranche). Une photographie s'ouvre telle quelle.
3. Lisez la ligne **Résultat** : taille, canaux, profondeur en bits et mémoire, et pour un TIFF la quantité qui sera téléchargée.
4. [Ouvrir]{.ui}. Une pile ou une projection s'ouvre dans sa propre fenêtre, avec sa barre de progression ; [Annuler]{.ui} l'arrête et aucune image n'est ouverte.
:::

- Une fiche marquée **TIFF** (cliquez sur une fiche pour voir si elle porte le badge) lit ses piles en z depuis le **TIFF d'origine** : intensités brutes à la profondeur propre du TIFF (le 16 bits reste 16 bits), seules les coupes de votre plage étant téléchargées. Tous les autres jeux de données s'ouvrent depuis le volume traité (fond soustrait, 8 bits).
- Un TIFF n'existe que là où l'administrateur a construit les **archives de téléchargement** (§ 8.7). Aucun badge nulle part ? Demandez à l'administrateur.
- Une demande qui ne tient pas dans la mémoire de la vue est refusée **avec sa taille, avant toute lecture** : *Cette pile demande … en mémoire et la vue avancée peut en utiliser ….*

::: tech
Le navigateur demande au serveur la table des pages du TIFF (`api/tiff-index`, en-têtes seulement), puis ne télécharge que les bandes dont il a besoin, par intervalles d'octets, à au plus **6 requêtes par seconde** et par hôte, pour qu'un pare-feu ne prenne pas le flux pour une attaque. Sur un hébergeur dont le proxy refuse les requêtes à intervalles multiples, il demande un intervalle par requête.
:::

### Fichiers de votre ordinateur

- [Fichier › Ouvrir…]{.ui} accepte TIFF, PNG, JPEG, GIF, BMP, images texte, sélections `.roi`, jeux de ROI (`.zip`) et tables de couleurs (`.lut`). Les images de plus de 268 millions de pixels sont refusées.
- Les piles et hyperpiles TIFF sont lues **comme ImageJ les lit** (canaux, coupes, images, calibration, tables de couleurs). Un TIFF multipage sans description ImageJ s'ouvre comme une **pile en z**. Le TIFF composite d'une archive de téléchargement s'ouvre comme une vraie hyperpile.
- **Enregistrer** : [Fichier › Enregistrer sous › TIFF…]{.ui} (<kbd>Ctrl</kbd>+<kbd>S</kbd>) : un TIFF d'hyperpile ImageJ que Fiji rouvre avec sa calibration, ses tables de couleurs et ses plages d'affichage. [PNG…]{.ui} enregistre l'image telle qu'affichée, [Jpeg…]{.ui} le plan à l'écran (qualité 85 par défaut), [Résultats…]{.ui} le tableau de mesures.

## 13A.11 Votre travail est enregistré dans ce navigateur {.page}

Chacune de vos étapes est **journalisée dans le navigateur** au fur et à mesure (son stockage IndexedDB). Rien n'est envoyé au serveur.

![Rouvrir une figure qui a du travail enregistré.](img/ch13a/reprendre.png){.shot width=62%}

::: legend
| n | ce que c'est |
|--|--------------|
| 1 | [Reprendre le travail enregistré]{.ui} |
| 2 | [Repartir des données]{.ui} |
:::

- **Rouvrir la même figure** pose la question *Reprendre votre travail ?* avec la date du travail enregistré. [Repartir des données]{.ui} ne le supprime jamais : il reste dans [Fichier › Récupérer…]{.ui}. Le travail issu des deux sources d'une figure (TIFF d'origine et volume traité) est proposé séparément. Les images de la bibliothèque ouvertes à côté de la figure reviennent avec elle, dans leurs panneaux.
- [Fichier › Récupérer…]{.ui} liste chaque session enregistrée (date, nombre d'images) avec [Restaurer]{.ui} et [Supprimer]{.ui}, et [Supprimer tout le travail enregistré]{.ui}.
- **Images conservées en l'état.** Si un outil ou la mémoire dont une image a besoin n'est pas disponible, elle revient telle qu'elle était stockée et un message le dit (*Certaines images n’ont été restaurées qu’en partie : vos modifications sur elles ne sont pas enregistrées.*). La copie stockée reste intacte, mais les nouvelles modifications de ces images ne sont **pas enregistrées** : rechargez quand l'outil est disponible, ou enregistrez-les en TIFF.
- **Une restauration partielle garde la copie stockée.** Si certaines images ne peuvent pas revenir (copie endommagée, trop grande pour cet appareil), les autres reviennent, un message compte les manquantes, et la session enregistrée est conservée jusqu'à ce que vous en décidiez.
- **Partir** avec des images non enregistrées pose la question *Travail non enregistré* : [Enregistrer en TIFF…]{.ui}, [Garder pour plus tard]{.ui} (reste dans ce navigateur) ou [Abandonner]{.ui}. Si le navigateur ne peut pas tout stocker, la page reste ouverte et le dit : *Le navigateur n’a pas pu enregistrer tout votre travail. Enregistrez un TIFF ou abandonnez-le.*

### Quand le moteur ne répond plus

Les calculs tournent dans un moteur séparé (un *Web Worker*). S'il reste muet pendant **20 s** (**60 s** pendant une étape longue, **3 s** après un clic sur [Annuler]{.ui}), le Studio demande *Le moteur de calcul ne répond pas* : [Attendre]{.ui} (par défaut) ou [Redémarrer le moteur]{.ui}, qui propose ensuite de récupérer votre travail depuis le dernier instantané. Rien n'est arrêté sans qu'on vous le demande. Si le moteur a planté, *Le moteur de calcul s’est arrêté* propose [Récupérer]{.ui} ou [Pas maintenant]{.ui}.

::: remember
- Le travail enregistré vit dans **ce navigateur, sur cet ordinateur**. Un autre navigateur, un autre ordinateur, une fenêtre privée ou l'effacement des données du site : il n'y est pas.
- Les fenêtres de tableaux et de graphiques ne sont pas conservées au rechargement ; le tableau **Résultats** l'est, jusqu'à 100 000 lignes (enregistrez les tableaux plus longs en CSV).
- La seule copie durable est un **fichier** : enregistrez un TIFF.
:::

::: tech
Chaque plan est stocké dans son propre bloc, si bien qu'une pile plus grande qu'une valeur de navigateur (environ 133 Mo dans Chromium) est quand même enregistrée. Fermer le Studio dans un onglet n'efface jamais une session reprise dans un autre onglet.
:::

## 13A.12 La mémoire : ce qui tient

Une page de navigateur ne peut pas utiliser toute la mémoire de l'ordinateur. La vue Avancé prend un **budget** et reste dedans, de sorte qu'une grande image est refusée poliment au lieu de faire planter l'onglet.

- **Le budget** est un quart de la mémoire que le navigateur déclare, au moins **512 Mio** et au plus **2 Gio** ; **1 Gio** quand le navigateur ne la déclare pas. [Image › Afficher les infos…]{.ui} l'indique : *Mémoire de cette vue : … Mo (images, annulations et caches la partagent).*
- **Les images, les copies d'annulation et les caches se le partagent.** Une étape dont le résultat ne tient que sans sa copie d'annulation pose la question *Pas assez de mémoire pour garder une étape d'annulation* : [Exécuter sans annulation]{.ui} la lance, mais elle ne pourra pas être annulée.
- **Refusé avant la lecture** : une résolution qui ne tient pas est marquée *trop grand pour cet appareil* ; une lecture de bibliothèque qui ne tient pas donne sa taille et le budget ; une *Pile* de Projection Z qui ne tient pas dit *La pile ne tient pas en mémoire*. Une image est limitée à **1 048 576 plans** et **64 canaux**.
- Une grille de canaux séparés qui utilise plus de la moitié du budget avertit : *La mémoire se remplit : fermez l'image source pour la libérer.*

![Comment le budget est choisi et partagé.](img/ch13a/memoire.svg){width=96%}

::: example
**Un plan de 5735 × 5735, 3 canaux.** À 8 bits il pèse 5735² × 3 octets ≈ **94 Mio** ; avec sa copie d'annulation, 188 Mio : il tient partout. Converti en 32 bits il pèse **376 Mio**, 753 Mio avec sa copie d'annulation : trop pour un budget de 512 Mio (appareil de 2 Go), sans problème avec 1 ou 2 Gio.
:::

::: tech
- Les navigateurs Chromium déclarent la mémoire de l'appareil arrondie, à 8 Go au plus, ce qui donne le plafond de 2 Gio. Firefox et Safari ne la déclarent pas : 1 Gio.
- L'image à l'écran est dessinée à partir de tuiles conservées sur la carte graphique, dans un cache séparé d'au plus 256 Mio, prélevé sur le budget GPU de la plateforme une fois le volume du viewer payé, jamais en dessous de 32 Mio. Il ne compte pas dans le budget ci-dessus.
:::

## 13A.13 Où cela diffère d'ImageJ et de Fiji

Le but est le comportement d'ImageJ, nombre pour nombre. Quelques différences sont voulues ; quelques-unes sont des limites connues.

| Changement voulu | Pourquoi |
|---|---|
| [Effacer]{.ui} et [Effacer l’extérieur]{.ui} utilisent 0 (noir), [Remplir]{.ui} le maximum | les images de fluorescence ont un fond sombre |
| Convertir en masque et [Appliquer]{.ui} du Seuil créent une **nouvelle** image | la source reste disponible pour la mesure |
| La barre des canaux a une position `c: tous` | les canaux d'une pile restent dans une seule image |
| Soustraire le fond : Fond clair décoché par défaut | fond sombre, comme ci-dessus |

**Limites connues** :

- quelques méthodes de Fiji diffèrent d'un pixel ou d'un niveau de gris sur certaines images (Auto Local Threshold Phansalkar, Auto Threshold Li en 16 bits, Correction du photoblanchiment par Ajustement exponentiel sur les égalités d'arrondi, Anisotropic Diffusion à un niveau de gris près) ;
- Analyser le squelette peut élaguer et lister les branches dans un autre ordre ; Coloc 2 arrête sa recherche de Costes selon une autre règle et écrit moins de colonnes de journal ; Directionality analyse au plus 100 morceaux ;
- les symboles des graphiques sont tous dessinés en carrés ; le texte utilise la police du navigateur ;
- deux commandes d'ImageJ ne sont pas encore dans le Studio : [Image › Surimpression › Add Image…]{.ui} et [Édition › Sélection › Image to Selection…]{.ui}.

::: why
**Pourquoi réécrire plutôt que faire tourner Fiji ?** Fiji est un programme Java : un navigateur ne peut pas l'exécuter. Le code d'ImageJ est dans le domaine public, le Studio le porte donc. Les plugins de Fiji sont sous licence GPL : leur code n'a jamais été lu, et chaque commande a été reconstruite à partir de méthodes publiées et vérifiée contre les sorties d'un vrai Fiji. La plateforme ne contient aucun code de Fiji, au prix des petites différences ci-dessus.
:::

::: see
Chapitre 13B : enregistrer et exécuter des **macros ImageJ** dans la vue Avancé, et les dossiers de votre ordinateur qu'une macro peut utiliser.
:::
