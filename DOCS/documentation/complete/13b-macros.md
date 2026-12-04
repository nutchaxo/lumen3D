# 13B. Les macros ImageJ dans le Studio avancé

::: chapter-intro
- Une **macro** est une recette écrite dans le langage de macros d'ImageJ (`.ijm`). La vue Avancée du Studio (chapitre 13A) l'exécute sur les images que vous avez ouvertes, dans votre navigateur.
- Vous pouvez **écrire** une macro, en **enregistrer** une pendant que vous cliquez, **installer** vos préférées dans le menu et **traiter tout un dossier** d'images avec l'une d'elles.
- Une macro n'atteint jamais le réseau, les jeux de données du site ni le serveur. Elle ne lit et n'écrit que dans les dossiers de **votre ordinateur** que vous lui confiez, un par un.
:::

::: note
Tout ce chapitre se passe dans la **vue Avancée** du Studio, sur un jeu de données `3d` ou `live`, en pleine page (jamais dans un panneau de Comparer ni sur la page 2D). Le chapitre 13A explique comment l'ouvrir. Les menus des macros se trouvent dans sa barre de menus de style ImageJ, aux mêmes endroits que dans Fiji.
:::

## 13B.1 Une macro est une recette enregistrée

::: analogy
**Une fiche de protocole de labo.** « Flou de sigma 2, seuil, comptage des particules de plus de 50 pixels » : vous pourriez le faire à la main sur chaque image, ou l'écrire une fois sur une fiche et laisser quelqu'un suivre la fiche. Une macro est cette fiche, et le Studio la suit à la lettre, à chaque fois.
:::

Le langage est celui d'**ImageJ 1.54p**, au complet : chaque fonction et chaque espace de noms d'ImageJ fonctionne, ou s'arrête avec une phrase qui en donne la raison. Une macro écrite pour Fiji tourne donc ici sans changement, tant que les commandes qu'elle appelle existent dans le Studio et qu'elle reste dans les limites du § 13B.5. Une commande absente l'arrête avec [*commande* n’est pas disponible pour les macros : cette commande n’est pas encore dans le Studio.]{.ui}

![Le menu Plugins › Macros de la vue Avancée.](img/ch13b/menu-macros.png){.shot width=100%}

::: legend
| n | ce que c'est |
|---|---|
| 1 | [Installer…]{.ui} : mettre un fichier de macros dans ce menu (§ 13B.10) |
| 2 | [Exécuter…]{.ui} (un fichier de macros) et [Exécuter du code…]{.ui} (du code saisi) |
| 3 | [Éditer…]{.ui} : l'éditeur de macro (§ 13B.2) |
| 4 | [Macros de démarrage…]{.ui} (§ 13B.10) |
| 5 | [Enregistreur…]{.ui} : l'enregistreur, aussi <kbd>U</kbd> (§ 13B.9) |
:::

### Où se trouvent les commandes de macros

| Chemin de menu | Ce qu'il ouvre |
|---|---|
| [Plugins]{.ui} › [Macros]{.ui} | [Installer…]{.ui}, [Exécuter…]{.ui}, [Exécuter du code…]{.ui}, [Éditer…]{.ui}, [Macros de démarrage…]{.ui}, [Enregistreur…]{.ui}, [Outils de macro]{.ui}, [Retirer les macros installées]{.ui} |
| [Édition]{.ui} › [Options]{.ui} › [Démarrage…]{.ui} | le code exécuté à chaque ouverture (§ 13B.10) |
| [Traitement]{.ui} › [Traitement par lot]{.ui} › [Macro…]{.ui} | une macro sur tout un dossier d'images (§ 13B.12) |
| [Traitement]{.ui} › [Maths]{.ui} › [Macro…]{.ui} | une formule appliquée à chaque pixel (§ 13B.12) |
| [Fenêtre]{.ui} › [Journal]{.ui} | la fenêtre où écrit `print()` |

### Pendant qu'une macro s'exécute

- La macro tourne dans le **moteur de calcul** du Studio, un *worker* qui travaille à côté de la page (§ 10.5). Une longue boucle ne fige pas l'onglet.
- Les **menus et les raccourcis de commandes sont désactivés** pendant l'exécution : la macro ne vous attend pas, et un clic ne pourrait pas se glisser entre deux de ses étapes. La ligne d'état indique [Exécution de la macro]{.ui}.
- Quitter la vue Avancée pendant qu'une macro s'exécute ([Retour à la vue Simple]{.ui}, fermeture du Studio) demande [Une macro est en cours. L’arrêter et quitter ?]{.ui}, avec [Arrêter et quitter]{.ui} et [Annuler]{.ui}.

::: example
Les notes de version ont mesuré une boucle sur 512 × 512 qui lit et écrit chaque pixel (`setPixel(x, y, getPixel(x, y))`) : environ **0,2 s**, soit 262 144 lectures et 262 144 écritures.
:::

## 13B.2 Écrire et exécuter une macro

[Plugins]{.ui} › [Macros]{.ui} › [Éditer…]{.ui} ouvre l'**éditeur de macro** : une zone de texte avec numéros de ligne, une rangée de boutons et, dessous, la section [Fichiers]{.ui} (§ 13B.6).

![L'éditeur de macro : une courte macro, une ligne en erreur dans la marge, la section Fichiers ouverte.](img/ch13b/editeur-macros.png){.shot width=90%}

::: legend
| n | ce que c'est |
|---|---|
| 1 | [Exécuter]{.ui} : tout le texte (<kbd>Ctrl</kbd> + <kbd>Entrée</kbd>) |
| 2 | [Exécuter la sélection]{.ui} : le texte sélectionné, ou la ligne du curseur quand rien n'est sélectionné (<kbd>Ctrl</kbd> + <kbd>Maj</kbd> + <kbd>Entrée</kbd>) |
| 3 | [Interrompre]{.ui} : arrêter l'exécution (<kbd>Échap</kbd>) |
| 4 | [Ouvrir…]{.ui} / [Enregistrer…]{.ui} : un fichier `.ijm` ou `.txt` de votre ordinateur |
| 5 | [Installer]{.ui} : le texte devient vos macros installées (§ 13B.10) |
| 6 | Le numéro de la ligne en erreur, en rouge |
| 7 | La section [Fichiers]{.ui} : [Ajouter un dossier…]{.ui}, [Choisir en lecture seule…]{.ui}, la zone de dépôt, et un dossier autorisé avec son état, son [Mode]{.ui} et son [Écriture]{.ui} |
:::

::: steps
1. Saisissez ou collez la macro. La ligne d'état sous les boutons indique [Exécution…]{.ui}, puis [Terminé]{.ui}.
2. Pour essayer une seule ligne, placez le curseur dessus et appuyez sur <kbd>Ctrl</kbd> + <kbd>Maj</kbd> + <kbd>Entrée</kbd> (comme *Evaluate Line* dans Fiji).
3. Pour garder la macro, cliquez sur [Enregistrer…]{.ui} : le navigateur enregistre `<nom>.ijm` à l'endroit que vous choisissez.
:::

::: note
**Le texte survit à un rechargement** de la page jusqu'à **60 000 caractères**. Une macro plus longue affiche « Cette macro est trop longue pour être conservée après un rechargement. » : enregistrez-la dans un fichier. [Ouvrir…]{.ui} et [Installer…]{.ui} refusent un fichier de plus de **1 Mio**.
:::

### Exécuter… et Exécuter du code…

- [Exécuter…]{.ui} ouvre le sélecteur de fichiers de votre navigateur. Le fichier de macros choisi est ajouté à la section [Fichiers]{.ui} (§ 13B.6), sous `/Files/`, et s'exécute aussitôt. À l'intérieur, `File.directory` vaut `/Files/` : une macro qui ouvre des fichiers placés à côté d'elle sur votre disque a besoin que ce dossier soit autorisé avec [Ajouter un dossier…]{.ui}.
- [Exécuter du code…]{.ui} ouvre une boîte [Code de la macro :]{.ui}, pré-remplie avec le texte de l'éditeur : pratique pour quelques lignes collées depuis un collègue.
- Un texte qui commence par `#include` va chercher le fichier nommé **dans vos dossiers autorisés**, jamais sur le réseau.

### Le Journal, les fenêtres de texte et les erreurs

`print()` écrit dans la fenêtre [Journal]{.ui}, avec ses boutons [Effacer]{.ui} et [Copier]{.ui} ; les commandes `\\Clear`, `\\Update:` et `\\Close` d'ImageJ fonctionnent. `print("[Notes]", …)` ouvre une fenêtre de texte nommée *Notes* dans son propre onglet.

::: tech
**Deux limites, deux fenêtres.** Le [Journal]{.ui} garde les **100 000 dernières lignes** (`LOG_MAX_LINES`, `ij-proc-macro.js`) ; les plus anciennes sont remplacées par une seule ligne [… n lignes supprimées]{.ui}. Les lignes `print()` d'une formule [Traitement]{.ui} › [Maths]{.ui} › [Macro…]{.ui} lancée à la main sont conservées avec l'étape, puis transmises au Journal à la fin, au plus **10 000** (`MAX_LOG` dans `ij-macro-math.js`, `LOG_LINES_MAX` dans `ij-engine.js`).
:::

Une erreur ouvre [Erreur de macro]{.ui} avec le texte propre à ImageJ et son repère `<token>`. Le lien [Afficher dans l’éditeur]{.ui} sélectionne la ligne fautive, dont le numéro devient rouge dans la marge.

![Une erreur et le Journal de la même exécution.](img/ch13b/erreur-macro.png){.shot width=75%}

::: legend
| n | ce que c'est |
|---|---|
| 1 | Le texte d'erreur d'ImageJ, en anglais comme dans ImageJ (ici « Undefined variable in line 6 »), le mot fautif entre `<` et `>` |
| 2 | [Afficher dans l’éditeur]{.ui} |
| 3 | La fenêtre [Journal]{.ui} |
:::

## 13B.3 `run()` pilote toutes les commandes

Chaque commande de la vue Avancée peut être appelée par son **nom ImageJ** avec la **chaîne d'options** d'ImageJ : `run("Gaussian Blur...", "sigma=2")`. Les clés sont le premier mot de chaque champ de la boîte de dialogue, en minuscules.

| Vous écrivez | Cela signifie |
|---|---|
| `sigma=2` | un champ numérique |
| `display` | une case cochée (absente = décochée) |
| `size=50-Infinity` | un champ de texte |
| `title=[My image]` | une valeur contenant des espaces, entre crochets |
| `sigma=&s` | la valeur de la variable de macro `s` |
| `""` (options vides) | la boîte de dialogue **s'affiche** et la macro vous attend, comme dans Fiji |

::: example
**Compter les noyaux de la projection ouverte.**

```
run("Gaussian Blur...", "sigma=2");
setAutoThreshold("Default dark");
run("Convert to Mask");
run("Analyze Particles...", "size=50-Infinity pixel display clear summarize");
print("Particles: " + nResults);
```

Cinq lignes, une seule étape d'annulation (§ 13B.4). La fenêtre [Résultats]{.ui} liste une ligne par particule d'au moins 50 pixels ; le Journal affiche leur nombre. Sans `pixel`, les tailles sont lues dans l'unité calibrée de l'image (µm² sur une projection d'un jeu de données).
:::

- Une macro écrite pour un **ImageJ plus ancien** continue de fonctionner : les anciens noms d'options (`radius=` de Gaussian Blur, `noise=` de Find Maxima, `red=`/`green=` de Merge Channels…) sont traduits comme le fait ImageJ.
- Une option que la boîte de dialogue ne connaît pas est **nommée** au lieu d'être ignorée en silence : « *commande* : l’option « *clé* » ne peut pas être lue par la boîte de dialogue du Studio. »
- Un choix qui n'est pas dans la liste arrête la macro avec l'erreur exacte d'ImageJ.

### Commandes qu'une macro ne peut pas lancer

Quelques commandes changeraient le Studio autour de la macro. Elles répondent [*commande* n’est pas disponible pour les macros : *raison*]{.ui} :

| Commande | Raison donnée |
|---|---|
| [Fichier]{.ui} › [Ouvrir depuis la bibliothèque…]{.ui}, la [Projection Z]{.ui} de l'entrée | [les macros ne peuvent pas ouvrir les jeux de données du site.]{.ui} |
| [Retour à la vue Simple]{.ui}, [Fermer le Studio]{.ui} | [cela fermerait le Studio dans lequel la macro s’exécute.]{.ui} |
| [Récupérer…]{.ui} | [cela remplace la session ouverte.]{.ui} |
| [Annuler]{.ui}, [Rétablir]{.ui} | [l’exécution d’une macro forme une seule étape d’annulation.]{.ui} |
| [Macros de démarrage…]{.ui}, [Édition]{.ui} › [Options]{.ui} › [Démarrage…]{.ui} | [elle modifie ce qui s'exécute à chaque ouverture du Studio.]{.ui} |
| [Retirer les macros installées]{.ui} | [elle modifie les macros installées.]{.ui} |
| [Enregistreur…]{.ui} | [une macro ne peut pas piloter l'enregistreur.]{.ui} |

## 13B.4 Une exécution, une étape d'annulation

::: remember
- Après une macro, [Édition]{.ui} › [Annuler]{.ui} remet **chaque image que l'exécution a modifiée** dans son état d'avant l'exécution, quel que soit le nombre de commandes lancées.
- Pendant l'exécution, Annuler est refusé : « Annuler n’est pas disponible pendant l’exécution d’une macro : toute l’exécution forme une seule étape d’annulation. »
- Si le moteur s'arrête au milieu d'une macro, le travail récupéré est l'état **d'avant l'exécution** (le journal du § 13A.11 n'est écrit qu'une fois, à la fin).
:::

- **Mode batch** (`setBatchMode(true)`) : les images de la macro restent cachées et temporaires. Elles ne sont jamais enregistrées avec votre session, et celles qui sont encore ouvertes à la fin sont fermées, sauf si la macro les affiche.
- Chaque image est validée séparément : [Interrompre]{.ui} garde les modifications déjà terminées sur les autres images.
- Faute de mémoire, une image peut perdre sa copie d'avant l'exécution. L'avertissement le dit : « Annuler n’est pas disponible pour les modifications de la macro sur *titre* : mémoire insuffisante. »

::: tip
`Image Calculator` sans `create` modifie la **première image** quand une macro le lance, comme dans ImageJ. Depuis le menu, sa boîte de dialogue n'a pas cette case et le résultat s'ouvre toujours dans une nouvelle fenêtre.
:::

## 13B.5 Ce qu'une macro ne peut jamais faire

Une macro est du code que quelqu'un d'autre a peut-être écrit. Le Studio lui donne donc une pièce fermée avec quelques portes, que vous ouvrez vous-même.

![La macro tourne dans le moteur du Studio. Elle atteint les dossiers que vous avez autorisés et deux espaces de travail du navigateur, jamais le réseau, les jeux de données du site ni les fichiers du serveur.](img/ch13b/bac-a-sable.svg){width=92%}

| Refusé | Ce que vous voyez |
|---|---|
| Le réseau : URL, chemins réseau | [Les macros ne peuvent pas utiliser le réseau.]{.ui} |
| Les jeux de données du site | [les macros ne peuvent pas ouvrir les jeux de données du site.]{.ui} |
| Un dossier que vous n'avez pas autorisé | « Dossier non autorisé : *chemin* — choisissez-le dans la section Fichiers de l’éditeur de macros. » |
| `exec()` (lancer un programme de l'ordinateur) | [exec() n’est pas disponible dans le navigateur.]{.ui} |
| `eval()` d'un autre langage de script | [Seul du code de macro peut être évalué dans le navigateur.]{.ui} |
| Les extensions de macro `Ext.*` | [Les extensions de macro ne sont pas disponibles.]{.ui} |
| Le débogueur (`debug`) | [Le débogueur de macro n’est pas disponible.]{.ui} |

::: warning
**`call()` ne répond qu'à dix cibles Java**, celles dont une macro se sert pour de petites tâches : `ij.Prefs.get` et `ij.Prefs.set`, `ij.IJ.freeMemory`, `currentMemory`, `maxMemory` et `pad`, `RoiManager.getName`, `ThresholdAdjuster.setMode`, `ImageWindow.setNextLocation`, `ImagePlus.setDefault16bitRange`. Tout autre `call()` arrête la macro et énumère celles-ci.
:::

::: tech
`ij.Prefs.set` conserve au plus **256 préférences, de 8 Ko chacune, 64 Ko en tout**, dans ce navigateur (clé `localStorage` `lumen3d.studio.macroPrefs`). `ij.IJ.pad` est limité à une longueur de **4096**. `setDefault16bitRange` n'accepte que 0 (automatique) : une plage fixe (8 à 16 bits) est refusée, car le Studio règle lui-même la plage d'affichage 16 bits.
:::

::: why
Dans Fiji, une macro s'exécute avec tous vos droits sur l'ordinateur : elle peut supprimer un dossier ou envoyer un fichier n'importe où. Dans une page web, ce serait inacceptable, puisque la page vient d'un serveur. La règle est donc inversée : **rien n'est permis tant que vous ne l'avez pas permis**, dossier par dossier (§ 13B.6). Les jeux de données du site restent hors de portée parce qu'une macro ne doit pas pouvoir télécharger toute une collection dans une boucle.
:::

## 13B.6 Fichiers : les dossiers que vous autorisez

Une macro voit des **chemins virtuels**, jamais les vrais chemins de votre disque. Chaque dossier autorisé devient une racine : autorisez `D:\Lab\Embryos` et la macro voit `/Embryos/`.

| Chemin dans une macro | Où il se trouve vraiment |
|---|---|
| `/Embryos/E85/stack.tif` | le fichier `stack.tif` du sous-dossier `E85` du dossier que vous avez autorisé |
| `/tmp/` | un dossier brouillon **dans le navigateur**, un par ouverture du Studio ; il est vidé à la prochaine ouverture du Studio, n'y gardez donc rien |
| `/Downloads/` | un espace de travail du navigateur dont les fichiers vous reviennent par [Télécharger les résultats]{.ui} (§ 13B.7) |
| `getDirectory("home")` | `/home/` |
| `C:\Users\me\data\` (écrit dans une vieille macro) | le dossier que vous choisissez pour lui, une fois, sous [Chemins écrits dans les macros]{.ui} |

`..` s'arrête à la racine : une macro ne peut pas remonter au-dessus du dossier que vous lui avez donné. Les noms `tmp`, `home`, `macros`, `luts`, `imagej` et `Downloads` sont réservés aux racines propres du Studio.

::: example
La macro d'un collègue commence par `dir = "C:\\Users\\anna\\data\\";`. Collez-la dans l'éditeur : la section [Fichiers]{.ui} repère ce chemin et affiche, sous [Chemins écrits dans les macros]{.ui}, un bouton [Choisir le dossier pour C:\\Users\\anna\\data\\…]{.ui} avec une liste [Utiliser pour]{.ui} des niveaux du chemin. Choisissez votre propre dossier `Data` : la ligne indique alors [C:\\Users\\anna\\data\\ → /Data/]{.ui} et la macro s'exécute sans changement.
:::

### Autoriser un dossier, pas à pas

::: steps
1. Dans l'éditeur de macro, ouvrez [Fichiers]{.ui}. Quand rien n'est autorisé, la section indique « Aucun dossier pour l’instant. Les macros ne peuvent utiliser que les dossiers ajoutés ici. »
2. Cliquez sur [Ajouter un dossier…]{.ui} (ou déposez un dossier sur la section) et choisissez le dossier. Sur Chrome et Edge, [Choisir en lecture seule…]{.ui} l'autorise sans écriture.
3. Réglez son [Mode]{.ui} : [Lecture seule]{.ui}, [Demander]{.ui} (**le réglage par défaut**) ou [Autoriser]{.ui}.
4. Vérifiez son état : [Prêt]{.ui}, [Votre autorisation est nécessaire]{.ui} (cliquez sur [Autoriser à nouveau…]{.ui}) ou [À choisir à nouveau]{.ui} (cliquez sur [Choisir à nouveau…]{.ui}).
:::

| Mode | Lecture | Nouveau fichier | Remplacer, supprimer, renommer un fichier existant |
|---|---|---|---|
| [Lecture seule]{.ui} | oui | refusé | refusé |
| [Demander]{.ui} | oui | oui | la macro **fait une pause** et vous demande |
| [Autoriser]{.ui} | oui | oui | oui |

La colonne [Écriture]{.ui} dit où atterrissent les écritures : [Dans le dossier]{.ui} (Chrome, Edge) ou [Espace de travail du navigateur]{.ui} (Firefox, Safari, § 13B.7). Si Chrome refuse la permission d'écrire, le dossier bascule sur l'espace de travail du navigateur et la section le dit.

::: warning
Sur Chrome et Edge, la section prévient : « Chrome refuse certains dossiers (la racine d’un disque, votre profil utilisateur, les dossiers système) : choisissez un sous-dossier. » Autorisez `D:\Lab\Embryos`, pas `D:\`.
:::

### La pause du mode Demander

Sous [Demander]{.ui}, la première fois qu'une exécution veut remplacer, supprimer ou renommer un fichier existant, la macro s'arrête et une carte apparaît dans l'éditeur ; la ligne d'état indique [En attente de vous…]{.ui}.

![La macro veut remplacer un fichier d'un dossier en mode Demander.](img/ch13b/pause-demander.png){.shot width=75%}

::: legend
| n | ce que c'est |
|---|---|
| 1 | Le message, par exemple [La macro veut remplacer /demo-images/results.txt.]{.ui} |
| 2 | [Autoriser pour cette exécution]{.ui} : le reste de cette exécution peut écrire librement |
| 3 | [Refuser (erreur de macro)]{.ui} : la macro s'arrête sur une erreur |
:::

Un troisième bouton, [Interrompre]{.ui}, arrête l'exécution.

### Sélecteurs : comptés d'abord, ouverts sur un clic

Un navigateur n'ouvre un sélecteur de dossier ou de fichier qu'après un clic de votre part. Avant l'exécution, l'éditeur **compte** donc les sélecteurs que la macro va demander (`getDirectory("Choose a Directory")`, `File.openDialog`…) et affiche [Cette macro demande *n* dossiers et *n* fichiers]{.ui}, avec un bouton [Choisir : *invite*]{.ui} par sélecteur. Annuler un sélecteur arrête la macro, comme dans Fiji.

Pendant une exécution, une commande du Studio n'ouvre jamais de sélecteur elle-même : une telle commande arrête la macro et dit qu'elle « demande un fichier choisi à la main : il ne peut pas être lancé depuis une macro. » Hors exécution, [Fichier]{.ui} › [Ouvrir…]{.ui} fonctionne comme d'habitude.

## 13B.7 Firefox et Safari : les résultats reviennent en téléchargements

Firefox et Safari ne laissent pas une page écrire dans un dossier de votre ordinateur. Le Studio lit donc le dossier comme une **copie**, et chaque écriture va dans un espace de travail du navigateur posé par-dessus.

![Sur Firefox et Safari : le dossier est lu comme un instantané, les écritures restent dans le navigateur, et Télécharger les résultats les rend.](img/ch13b/firefox.svg){width=92%}

::: steps
1. Exécutez la macro comme d'habitude. La section [Fichiers]{.ui} compte les changements : [3 fichiers modifiés]{.ui}.
2. Cliquez sur [Télécharger les résultats]{.ui}.
3. **Trois fichiers ou moins**, et rien de supprimé ni de renommé : un lien par fichier, [Télécharger *nom*]{.ui}.
4. Sinon : une archive `<dossier>-results.zip`. Décompressez-la là où se trouve le dossier et chaque fichier retrouve sa place.
:::

![La section Fichiers dans un navigateur sans sélecteur de dossier, après Télécharger les résultats : trois liens, un par fichier.](img/ch13b/firefox-resultats.png){.shot width=75%}

::: legend
| n | ce que c'est |
|---|---|
| 1 | [3 fichiers modifiés]{.ui} |
| 2 | [Télécharger les résultats]{.ui} |
| 3 | [Abandonner les modifications]{.ui} |
:::

- Si des fichiers ont été **supprimés ou renommés**, l'archive contient un `README.txt` qui les liste, car un ZIP ne peut pas supprimer de fichier : faites-le à la main.
- [Abandonner les modifications]{.ui} demande « Abandonner les 3 modifications faites à Embryos ? Elles n’existent que dans ce navigateur. »
- L'archive n'est pas compressée et passe en **ZIP64** au-delà de 4 Gio ou de 65 535 entrées : un gros résultat ne la casse donc jamais.
- Dans ces navigateurs, les dossiers doivent être choisis à nouveau à chaque visite.

::: warning
**Safari peut effacer l'espace de travail.** « Safari peut supprimer cet espace de travail du navigateur après 7 jours sans visite : téléchargez les résultats à conserver. » Téléchargez vos résultats le jour même.
:::

::: example
Un traitement par lot écrit 40 TIFF dans `/Embryos/out/` sur Firefox. Plus de 3 fichiers : [Télécharger les résultats]{.ui} construit `Embryos-results.zip` (étiquette [Construction de l’archive]{.ui}). Décompressée dans le dossier qui contient `Embryos`, l'archive recrée `Embryos/out/` avec les 40 fichiers.
:::

## 13B.8 Les formats qu'une macro peut ouvrir et enregistrer

Ces formats sont accessibles **depuis une macro** (`open()`, `saveAs()`, `run("…")`), sur vos dossiers autorisés. Plusieurs n'ont **aucune entrée de menu** dans le Studio : ils n'existent que pour les macros.

| Famille | Lecture | Écriture |
|---|---|---|
| Images | TIFF (piles et hyperpiles), PNG, JPEG, ZIP d'un TIFF, BMP, PGM, FITS, GIF, AVI, OME-TIFF, LSM, DICOM | TIFF, PNG, JPEG, ZIP, BMP, PGM, FITS, GIF (aussi animé), AVI, Raw |
| Séries | séquences d'images d'un dossier (début, pas, nombre, filtre, tri), `Stack From List...` | séquence d'images |
| Données brutes | 8 à 64 bits, RVB 24 bits (planaire ou BGR), entiers 24 bits, ARGB / ABGR 32 bits, bitmap 1 bit | Raw |
| Analyse | ROI et jeux de ROI, Résultats, tableaux, texte, coordonnées XY, LUT | les mêmes |

- L'importeur **Bio-Formats** ne fonctionne que pour les **fichiers TIFF**. Sur un `.ims`, `.czi`, `.lif`, `.nd2`…, il répond « Bio-Formats n’est pas disponible dans le navigateur : enregistrez l’image en TIFF dans Fiji (File › Save As › Tiff…) et ouvrez le TIFF. »
- Un GIF d'une image RVB de plus de 256 couleurs est refusé : convertissez-la d'abord avec [Image]{.ui} › [Type]{.ui} › [8 bits couleur]{.ui}.
- Un fichier qui ne tiendrait pas dans la mémoire du Studio (§ 13A.12) est refusé **avant** d'être lu : « Mémoire insuffisante pour créer cette image dans le navigateur. »

::: tip
Pour amener une acquisition `.ims` dans une macro, partez du **TIFF du lot de téléchargement** (Centre de téléchargement, chapitre 12) : la vue Avancée le lit avec sa profondeur de bits d'origine.
:::

## 13B.9 L'enregistreur {.page}

L'enregistreur écrit la macro **à votre place** pendant que vous travaillez : le moyen le plus rapide d'apprendre la chaîne d'options d'une commande.

![L'enregistreur après un flou gaussien et un seuillage.](img/ch13b/enregistreur.png){.shot width=85%}

::: legend
| n | ce que c'est |
|---|---|
| 1 | [Enregistrer :]{.ui} [Macro]{.ui} |
| 2 | Les lignes enregistrées, avec les mots d'ImageJ 1.54p |
| 3 | [Créer]{.ui} : les copier dans l'éditeur de macro |
:::

::: steps
1. [Plugins]{.ui} › [Macros]{.ui} › [Enregistreur…]{.ui}, ou appuyez sur <kbd>U</kbd>. La fenêtre [Enregistreur]{.ui} s'ouvre, [Nom :]{.ui} `Macro.ijm`.
2. Travaillez comme d'habitude. Les commandes avec les options que vous avez choisies, les sélections, l'image vers laquelle vous basculez, les outils, ainsi que les fenêtres Seuil, Luminosité/Contraste, Gestionnaire de ROI et Canaux sont notés.
3. Cliquez sur [Créer]{.ui}. Si l'éditeur contient du texte non enregistré, l'enregistreur demande avant de le remplacer ([Remplacer]{.ui}).
:::

- [Exécuter]{.ui} dans l'enregistreur exécute les lignes sélectionnées, ou la ligne du curseur (<kbd>Ctrl</kbd> + <kbd>Entrée</kbd>).
- Ce que fait une macro en cours d'exécution n'est **jamais** enregistré : seulement vos propres clics.
- Une commande qui n'existe que dans le Studio est suivie du commentaire `// Studio only` : Fiji ne la connaîtrait pas.
- Un fichier choisi hors de vos dossiers autorisés est écrit comme une ligne en commentaire avec son **nom seul**, terminée par `// folder unknown: chosen outside the folders granted to macros`. Un vrai chemin de votre ordinateur n'est jamais écrit.

## 13B.10 Macros installées et macros de démarrage

**Installer** un fichier de macros place chacun de ses blocs `macro "Nom"` dans le menu [Plugins]{.ui} › [Macros]{.ui}, comme dans Fiji.

::: steps
1. [Plugins]{.ui} › [Macros]{.ui} › [Installer…]{.ui}, puis choisissez un fichier `.ijm` ou `.txt` (ou cliquez sur [Installer]{.ui} dans l'éditeur de macro).
2. Un message confirme [3 macros installées]{.ui}.
3. Un bloc nommé `macro "Measure nuclei [n]"` reçoit le raccourci <kbd>N</kbd>, quand cette touche est libre. Les touches déjà prises, ou réservées par le navigateur, sont listées dans la boîte [Installer des macros]{.ui}.
:::

- Une macro `AutoRun` s'exécute à l'installation, comme dans ImageJ.
- Les blocs nommés `macro "… Tool"` apparaissent dans la fenêtre [Outils de macro]{.ui} ([Plugins]{.ui} › [Macros]{.ui} › [Outils de macro]{.ui}), pas dans la barre d'outils.
- [Retirer les macros installées]{.ui} vide le menu, en revenant à l'ensemble de démarrage s'il y en a un.
- Un ensemble installé **par une macro en cours d'exécution** ne dure que pour cette ouverture.

Les **macros de démarrage** reviennent à chaque ouverture : [Plugins]{.ui} › [Macros]{.ui} › [Macros de démarrage…]{.ui} contient un ensemble de macros installé à chaque fois ([Enregistrer]{.ui}, [Rétablir]{.ui}) ; [Édition]{.ui} › [Options]{.ui} › [Démarrage…]{.ui} contient du code qui s'exécute à chaque fois (sa liste [Ajouter du code :]{.ui} propose [Fond noir]{.ui}, [Définir le dossier par défaut]{.ui}, [Ajouter à la superposition]{.ui}).

| À chaque ouverture de la vue Avancée, dans cet ordre | Exécute du code ? |
|---|---|
| 1. L'ensemble de démarrage est installé | non |
| 2. Le code de démarrage s'exécute (s'il dépasse 4 caractères) | **oui** |
| 3. Votre dernier ensemble installé revient dans le menu | **non**, pas avant que vous choisissiez l'une de ses lignes |
| 4. La macro `AutoRun` de l'ensemble de démarrage s'exécute | **oui** |

::: why
Une macro que vous avez installée hier ne doit pas s'exécuter toute seule aujourd'hui : vous avez peut-être oublié ce qu'elle fait, ou quelqu'un a pu se servir du même navigateur. Un ensemble restauré attend donc votre clic. Seuls le code de démarrage et l'`AutoRun` de démarrage, que vous avez écrits exprès pour cela, s'exécutent d'eux-mêmes. Une macro ne peut modifier aucun des deux.
:::

## 13B.11 Les paramètres de script `#@` {.page}

Une macro qui commence par les **paramètres de script** de Fiji ouvre **une boîte de dialogue avant l'exécution** (intitulée *Macro* depuis l'éditeur, ou du nom du fichier pour [Exécuter…]{.ui}).

::: example
```
#@ Integer (label="Minimum size (pixels)", value=50) minSize
#@ String (choices={"Default", "Otsu", "Triangle"}) method
#@ Boolean (label="Show results") show
setAutoThreshold(method + " dark");
run("Convert to Mask");
run("Analyze Particles...", "size=" + minSize + "-Infinity pixel display clear");
```

La boîte affiche un champ numérique (50), une liste (Default, Otsu, Triangle) et une case à cocher. À la prochaine ouverture, elle reprend les valeurs que vous aviez saisies en dernier.
:::

- [Annuler]{.ui} n'exécute rien.
- Un paramètre `File` ou dossier propose vos dossiers autorisés et `/tmp/`.
- Les valeurs `#@output` (et un `result` implicite) apparaissent dans la fenêtre [Sorties]{.ui}, colonnes [Nom]{.ui} et [Valeur]{.ui}.
- Un paramètre impossible à fournir arrête la macro **avant** son exécution, dans une boîte [Paramètres du script]{.ui} : un service inconnu, un type non pris en charge, une ligne illisible, ou un paramètre image sans image ouverte ([#@ ImagePlus imp : une image doit être ouverte.]{.ui}).

## 13B.12 Traiter un dossier et formules par pixel {.page}

### Traitement › Traitement par lot › Macro…

Une macro appliquée à **chaque image d'un dossier**, comme le BatchProcessor de Fiji.

![Le panneau Traitement par lot, entrée et sortie dans le dossier brouillon du navigateur.](img/ch13b/traitement-lot.png){.shot width=85%}

::: legend
| n | ce que c'est |
|---|---|
| 1 | [Entrée…]{.ui} / [Sortie…]{.ui} : un dossier autorisé ou `/tmp/` |
| 2 | [Format de sortie :]{.ui} |
| 3 | [Ajouter du code de macro :]{.ui} : des extraits prêts à l'emploi |
| 4 | Le code appliqué à chaque image |
| 5 | [Tester]{.ui} : la première image |
| 6 | [Traiter]{.ui} : toutes les images |
:::

::: steps
1. [Traitement]{.ui} › [Traitement par lot]{.ui} › [Macro…]{.ui} : le panneau [Traitement par lot]{.ui} s'ouvre.
2. Choisissez [Entrée…]{.ui} et [Sortie…]{.ui}. Renseignez au besoin [Le nom de fichier contient :]{.ui}.
3. Choisissez un [Format de sortie :]{.ui} : TIFF, 8-bit TIFF, JPEG, GIF, PNG, PGM, BMP, FITS, Text Image, ZIP ou Raw.
4. Saisissez le code, ou insérez-en un depuis [Ajouter du code de macro :]{.ui} (Ajouter une bordure, Convertir en RVB, Rogner, Flou gaussien, Inverser, Dimension maximale, Mesurer, Afficher l'indice et le titre, Redimensionner, Mettre à l'échelle, Afficher les infos du fichier, Masque flou).
5. [Tester]{.ui} sur la première image, puis [Traiter]{.ui}. La progression indique [12/40 : E85-03.tif]{.ui} ; Annuler s'arrête entre deux images.
:::

- La variable `i` contient l'indice de l'image, comme dans Fiji.
- Aucune étape d'annulation n'est laissée : les résultats sont des fichiers.
- Les erreurs apparaissent dans une boîte [Traitement par lot]{.ui} : [Veuillez choisir un dossier d'entrée]{.ui}, [La zone de texte ne contient aucun code de macro]{.ui}, [Le fichier est trop volumineux]{.ui} (un fichier de code de plus de 30 000 caractères, la limite d'ImageJ)…

### Traitement › Maths › Macro…

Une **formule appliquée à chaque pixel** de l'image ouverte : la boîte [Évaluateur d'expression]{.ui}, champ [Code :]{.ui}, par défaut `v=v+50*sin(d/10)`.

| Variable | Signification |
|---|---|
| `v` | la valeur du pixel (ce que vous changez) |
| `x`, `y`, `z` | les coordonnées du pixel |
| `w`, `h` | la largeur et la hauteur de l'image |
| `a`, `d` | l'angle et la distance par rapport au centre |

::: example
`v = v * 2` double chaque pixel. Sur une image 16 bits, un pixel de 1 200 devient 2 400 ; un code sans `=`, comme `v*2`, est lu comme `v = v*2`.
:::

- Fonctionne sur les images 8, 16 et 32 bits et RVB, sur une sélection et sur les piles ; une image multicanal propose [Traiter tous les canaux]{.ui}.
- L'**[Aperçu]{.ui}** montre le résultat en direct avant que vous confirmiez. Toute la formule forme **une seule étape d'annulation**.
- Une formule qui boucle indéfiniment peut être annulée ; le Studio reste utilisable.

## 13B.13 Ce que le navigateur conserve pour les macros

Rien de ce qui suit n'est envoyé au serveur. Tout reste **dans ce navigateur, sur cet ordinateur** (chapitre 20, annexe B).

| Où dans le navigateur | Ce qu'il conserve |
|---|---|
| `localStorage` `lumen3d.studio.macroPrefs` | les préférences `ij.Prefs.set` de vos macros |
| `localStorage` `lumen3d.ij.prefs` (clé `mac.editorText`) | le texte de l'éditeur de macro (≤ 60 000 caractères) |
| IndexedDB `lumen3d-ij-macro` | dossiers autorisés et alias, réglages de Fichiers, macros installées et de démarrage, valeurs `#@`, réglages du traitement par lot, code Maths, code de démarrage |
| Système de fichiers privé `lumen3d-ij-macro` | `/tmp/` (un dossier par ouverture), les espaces de travail Firefox/Safari, l'archive en cours de construction |

::: warning
**Effacer les données du site** dans les réglages du navigateur supprime tout cela : vos dossiers autorisés, vos macros installées et, sur Firefox et Safari, les résultats que vous n'avez **pas encore téléchargés**.
:::

::: see
Le chapitre 13A explique la vue Avancée elle-même (§ 13A.11 pour le travail qu'elle enregistre, § 13A.12 pour sa mémoire). Le chapitre 20, annexe B, liste tout ce que ce navigateur retient d'autre pour la plateforme.
:::
