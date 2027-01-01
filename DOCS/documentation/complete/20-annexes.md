# 20. Annexes

::: chapter-intro
- Cinq annexes de **référence** : à consulter, pas à lire d'une traite.
- **A** : où est quoi dans le code. **B** : ce que votre navigateur retient et les paramètres d'adresse. **C** : ce que Lumen3D ne fait pas.
- **D** : tous les chiffres importants au même endroit, avec le chapitre qui les explique. **E** : l'histoire des versions.
:::

## 20.A Carte des modules

Lumen3D est écrit en JavaScript « simple » : pas de framework, pas de compilation. Chaque fichier a **un rôle** et porte un nom qui le dit. Cette annexe en est l'index, un fichier par ligne.

![Les familles de fichiers. Les pages orchestrent, les viewers dessinent, le noyau rend service, les workers calculent, les plugins ajoutent des outils ; le serveur répond à tous.](img/ch20/carte-modules.svg){width=100%}

::: analogy
**Un restaurant.** Les *pages* sont les serveurs qui prennent votre commande. Les *viewers* sont les cuisiniers qui dessinent le plat. Le *noyau* est la réserve, les couteaux et le plan de travail. Les *workers* sont la plonge, en coulisses : on ne la voit pas, mais rien ne sortirait sans elle.
:::

### Le noyau : `js/core/` (43 fichiers)

| Fichier | Ce qu'il fait, en clair | Chap. |
|---|---|---|
| `brick-loader.js` | va chercher les briques dans les packs, par lots, sans télécharger deux fois la même chose | 10 |
| `brick-decode-worker.js` | worker : décode les images WebP et redécoupe les mosaïques en briques | 10 |
| `svr-manager.js` | gère l'atlas 3D en mémoire graphique et son budget de mémoire, détecté d'après la carte | 10 |
| `bc-codec.js` | compresse les briques en blocs RGTC (BC4 / BC5) pour l'atlas graphique | 10 |
| `cell-max.js` | calcule, pour chaque cellule de 8³ voxels, la valeur maximale à sauter dans le rendu | 9, 10 |
| `cut-store.js` | lit les copies de coupe du format 5 et 6 (`xz/`, `yz/`, `cuts/`) pour le Studio | 7, 12 |
| `q30-export.js` | le téléchargement `.q30.zip` d'un jeu au format 6 | 12, 17 |
| `ome-zarr.js` / `ome-zarr-export.js` | écrivent l'export OME-Zarr sans perte, dans le navigateur | 12, 17 |
| `data-access.js` | `ctx.data` : les voxels exacts, sans perte, pour les outils qui mesurent | 15 |
| `catalog.js` | charge la liste des jeux de données, la filtre, la cherche, trouve les jeux liés | 3 |
| `utils.js` | boîte à outils commune : vocabulaire des types (3d, 2d, live), dates, barres d'échelle 1-2-5 | 1 |
| `tool-manager.js` | sait quel outil est actif (naviguer, couper, mesurer) et gère les raccourcis clavier | 12 |
| `volume-source-manager.js` | normalise la description des « sources » d'un jeu (briques, série temporelle) | 10 |
| `time-range.js` | la plage temporelle visible d'un timelapse : les images que la frise propose ; une plage mal formée veut dire toute la série | 12, 17 |
| `panel-resources.js` | Comparer : répartit la mémoire graphique, le processeur et le réseau de la machine entre les panneaux | 12, 13 |
| `url-state.js` | écrit et relit l'état de la vue dans l'adresse (`#state=`) | 12 |
| `workspace-state.js` | enregistre et restaure l'espace de travail dans le navigateur | 12 |
| `measurement-store.js` | garde en mémoire les distances mesurées pendant la session | 12 |
| `export-manager.js` | moteur du Centre de téléchargement : espace de travail, mesures, métadonnées, citation | 12 |
| `display-presets.js` | fonds de l'affichage 3D : sombre, clair, papier, transparent, personnalisé | 9 |
| `slice-compositor.js` | recolore une coupe à partir de ses valeurs brutes, pour le Studio | 12 |
| `plane-loader.js` / `plane-codec.js` | lisent les plans XY du format 2 et définissent leur format PNG | 7, 17 |
| `plugin-registry.js` | découvre, charge et branche les plugins ; construit la barre d'outils | 15 |
| `plugin-trust.js` | vérifie l'empreinte d'un plugin et son niveau de confiance | 15 |
| `plugin-sandbox.js` | la cage (iframe isolée) des plugins tiers approuvés | 15 |
| `compat.js` | dit si un plugin est compatible avec la version de la plateforme | 15 |
| `i18n.js` | traductions : anglais, français, espagnol, néerlandais et langues ajoutées | 16 |
| `instance-config.js` | lit la configuration du site (nom, spécimen, textes) : la « marque blanche » | 16 |
| `theme.js` / `theme-boot.js` | bascule clair/sombre ; `theme-boot` l'applique avant le premier affichage | 16 |
| `colorblind.js` | huit simulations de daltonisme, appliquées à toute la page | 16 |
| `page-renderer.js` | dessine une page construite dans l'éditeur (sections, colonnes, widgets) | 16 |
| `page-templates.js` | contenu par défaut de la page À propos | 16 |
| `page-edit-frame.js` | mode édition en direct de l'éditeur de pages | 16 |
| `page-vars.js` | variables dans les textes de page (année, date, nombre de jeux…) | 16 |
| `page-background.js` | fonds animés des pages construites | 16 |
| `dialog.js` | petites fenêtres de choix (Confirmer / Annuler) ; Échap = annuler | 16 |
| `ui-actions.js` | gère les clics des boutons d'en-tête (la politique de sécurité interdit les gestionnaires dans le HTML) | 19 |
| `font-loader.js` | active les polices Google sans retarder le premier affichage | 19 |
| `perf-telemetry.js` | chronomètres de diagnostic, gardés sur place, jamais envoyés | 10 |

### Les viewers : `js/viewers/` (5 fichiers)

| Fichier | Ce qu'il fait, en clair | Chap. |
|---|---|---|
| `volume-viewer.js` | le cœur : la scène 3D, le lancer de rayons, la caméra, les captures | 9 |
| `volume-slicer.js` | calcule une coupe plane (droite ou oblique) dans le volume | 12 |
| `volume-grid.js` | grille de référence, repère d'axes et barre d'échelle 3D | 12 |
| `tracking-overlay.js` | dessine les cellules suivies d'un timelapse par-dessus le volume | 12 |
| `2d-viewer.js` | dessine une photographie 2D (zoom, déplacement, échelle) | 12 |

### Les composants : `js/components/` (5 fichiers)

| Fichier | Ce qu'il fait, en clair | Chap. |
|---|---|---|
| `channel-panel.js` | le panneau des canaux : couleur, fenêtre, gamma, opacité | 11 |
| `decomposition-panel.js` | l'interface « Décomposer par canal » | 12 |
| `studio-editor.js` | le Studio : annoter et exporter une figure | 12 |
| `timeline.js` | la frise temporelle et le lecteur de séries | 12 |
| `dataset-gallery.js` | la galerie d'images rattachées à un jeu, avec son agrandissement | 12 |

### Les workers : `js/workers/` (11 fichiers)

Un worker est un employé d'arrière-plan : il travaille sans bloquer l'écran (chapitre 2).

| Fichier | Ce qu'il fait, en clair | Chap. |
|---|---|---|
| `gaussian-blur-worker.js` | flou gaussien d'un canal, plan par plan | 11 |
| `plane-decode-worker.js` | décode les tuiles PNG des plans XY | 7 |
| `studio-plane-worker.js` / `studio-plane-ops.js` | maximum par canal sur une épaisseur ; les calculs purs sont dans `ops` | 12 |
| `pixel-2d-worker.js` / `pixel-ops-2d.js` | réglages d'affichage et isolement du marquage d'une photographie ; calculs purs dans `ops` | 12 |
| `tracks-load-worker.js` | prépare les tables de suivi cellulaire (entiers 32 bits) | 12 |
| `cut-decode-worker.js` | décode les briques de coupe du Studio, hors de la page | 12 |
| `ome-zarr-worker.js` | encode les morceaux de l'export OME-Zarr | 12 |
| `upload-worker.js` | envoie les fichiers d'un import : lecture, empreinte, envoi, reprises | 17 |
| `migration-worker.js` | exécute les unités d'une conversion de format côté navigateur | 17 |

### Les pages : `js/pages/` (11 fichiers)

| Fichier | Ce qu'il fait, en clair | Chap. |
|---|---|---|
| `viewer.js` | la page principale : assemble tout pour un volume 3D ou une série | 3 |
| `2d.js` | la page des photographies 2D | 12 |
| `explorer.js` | la grille de jeux de données, ses filtres et la recherche | 3 |
| `compare.js` | la page Comparer : jusqu'à quatre panneaux synchronisés | 12 |
| `compare-policy.js` | choisit la qualité de chaque panneau pour tenir dans un budget commun | 12 |
| `landing.js` | la page d'accueil | 3 |
| `about.js` / `legal.js` / `page-view.js` | À propos, Mentions légales, pages personnalisées | 3, 16 |
| `not-found.js` | la page « page introuvable » (`404.html`), aux couleurs et dans la langue du site | 18 |
| `admpan.js` | la page d'administration (démarre le module `shell`) | 14 |

### L'administration : `js/pages/admin/` (40 fichiers)

| Fichier | Ce qu'il fait, en clair | Chap. |
|---|---|---|
| `shell.js` / `shared.js` / `bus.js` | le cadre (menu, thème, connexion), les outils communs (requêtes, messages) et la messagerie entre onglets | 14 |
| `tab-datasets.js` | l'onglet [Datasets]{.ui} : liste, éditeur, orientation, galerie | 14 |
| `tab-upload.js`, `upload-manager.js`, `upload-dock.js` | l'onglet [Import]{.ui}, son orchestrateur et la pastille flottante | 17 |
| `tab-dataset-updates.js`, `migration-runner.js` | [Mises à jour des données]{.ui} et son moteur (reprise automatique, nombre de workers) | 17 |
| `dupd-scan.js` | l'analyse progressive des jeux à l'ouverture de cet onglet | 17 |
| `migration-tabs.js` | coordonne les onglets ouverts : un seul onglet par jeu, quota de requêtes partagé | 17 |
| `tab-storage.js` | l'onglet [Stockage]{.ui} : répartition du volume et table par jeu | 14 |
| `tab-dataset-integrity.js` | l'onglet [Intégrité des données]{.ui} : contrôle en lecture seule | 14, 17 |
| `dataset-trash.js` | la corbeille des jeux supprimés (60 jours) | 14 |
| `pages-transfer.js` / `pages-transfer-ui.js` | export et import des pages (`lumen-pages/1`) | 16 |
| `tab-dataset-types.js` | [Types de données]{.ui} : renommer 3d, 2d, live | 16 |
| `tab-branding.js`, `tab-appearance.js`, `theme-contrast.js`, `tab-legal.js` | [Identité]{.ui}, [Apparence]{.ui} (avec la couleur de bouton lisible du thème), [Mentions légales]{.ui} | 16 |
| `tab-pages.js` + `pages-controls.js`, `pages-translate.js`, `pages-variables.js` | l'éditeur de pages et ses panneaux | 16 |
| `tab-pages-io.js`, `pages-io-api.js`, `pages-versions.js` | [Import / export de pages]{.ui} : les versions de chaque page, la vérification de l'import, l'export | 14, 16 |
| `tab-plugins.js`, `plugin-market.js`, `plugin-update.js` | l'onglet [Plugins]{.ui} (liste et page de chaque plugin), sa marketplace, et la règle commune de mise à jour des plugins | 15 |
| `tab-updates.js`, `tab-changelog.js`, `markdown.js` | [Mises à jour]{.ui}, la page des notes de version, le lecteur de Markdown | 18 |
| `update-channel.js` | la carte [Source des mises à jour]{.ui} : analyser un fork, basculer, revenir | 18 |
| `stale-code.js` | transforme la réponse du serveur en bandeau « ancien code du serveur » et son remède | 18 |
| `tab-pipeline.js`, `tab-docs.js`, `tab-security.js`, `tab-stats.js` | [Pipeline]{.ui}, [Documentation]{.ui}, [Sécurité]{.ui}, [Statistiques]{.ui} | 14 |

### Hors de `js/`

| Fichier | Ce qu'il fait, en clair | Chap. |
|---|---|---|
| `dev_server.py` | le serveur Python : sert les pages et fait aussi le travail de l'administration | 2, 18 |
| `api/*.php` et `router.php` | le serveur jumeau en PHP, pour les hébergements sans Python | 2, 18 |
| `api/_bootstrap.php` | chargé en premier par chaque point d'entrée PHP : en cas de panne interne, une courte réponse JSON au lieu d'une erreur PHP brute | 18, 19 |
| `api/_host_functions.php` | remplaçants des fonctions PHP qu'un hébergeur a désactivées | 18 |
| `api/migrations-cron.php` | l'entrée de la tâche planifiée : fait avancer les conversions en arrière-plan | 17, 18 |
| `api/page-versions.php` | l'historique des versions de chaque page, gardé dans le dossier privé `api/page-versions/` (une session d'administration est exigée, même pour lire) | 16 |
| `api/tiff-index.php` | public, ne lit que les en-têtes : la table des pages et des bandes d'un TIFF d'origine de `download/`, pour que le Studio avancé ne télécharge que les coupes dont il a besoin | 13A, 18 |
| `404.html` | la page affichée pour une adresse qui n'existe pas | 18 |
| `fast_server.py` | un serveur statique rapide, sans administration (tests de performance) | 2 |
| `upload_staging.py` | le moteur d'import (liste blanche, journal, validation, publication) | 17 |
| `dataset_migrations.py` | les conversions de format de données, côté Python | 17 |
| `format5.py` | le moteur partagé des formats 5 et 6 (niveaux, compressions, mosaïques, paquets, copies de coupe), utilisé par les migrations et par le pipeline | 7, 17 |
| `dataset_integrity.py` | le contrôle en lecture seule de l'onglet Intégrité des données (aussi `api/integrity.php` et `api/_integrity_lib.php`) | 14, 17 |
| `tools/convert_dataset.py` | convertir un jeu au dernier format sur son propre ordinateur | 17 |
| `update_channel.py` | la source des mises à jour (officielle ou fork), les éditions et le cœur gelé | 18 |
| `FORK-RULES.md` | les règles que doit suivre l'auteur d'un fork | 18 |
| `ed25519_pure.py` | vérificateur de signatures Ed25519, en Python pur | 19 |
| `js/migrations/` | les conversions `m002` à `m006` côté navigateur, et un bloc de test de vitesse | 17 |
| `js/modules/` | les plugins : `tools/` (barre d'outils), `channels/` (panneau des canaux), `shaders/` (modes de rendu), `studio/` (vues du Studio) | 12, 15 |
| `js/modules/tools/graphs/` | l'outil **Graphiques** : une table des données à l'écran, une question (X, Y, comment résumer), un tracé ; ses calculs tournent dans son propre worker | 12, 13 |
| `js/modules/studio/advanced-studio/` | le **Studio avancé** (plugin **Advanced Studio** de la marketplace) : commandes ImageJ et Fiji, piles, macros, et son propre worker de calcul. Tout vit dans ce dossier : retirer le plugin retire tout | 13A, 13B |
| `js/vendor/` | les bibliothèques tierces, hébergées sur place (Three.js, Lucide, Plotly) | 2 |
| `preprocess/` | le pipeline de préparation, en Python | 4 à 8 |
| `tests/`, `tools/` | la suite de tests (707 fichiers) et les outils de publication | 18 |

## 20.B Mémoires du navigateur et paramètres d'adresse {.page}

Un navigateur offre plusieurs « tiroirs » où un site peut ranger des choses. Lumen3D en utilise **six**. Le viewer n'y range jamais de donnée d'étude ; seul le Studio avancé y garde votre travail sur une coupe ou une pile, sur votre ordinateur et nulle part ailleurs.

![Six endroits où vit une information. Cinq restent sur votre ordinateur.](img/ch20/memoires.svg){width=100%}

::: note
Tout accès à ces tiroirs est protégé : en navigation privée, ou si le stockage est bloqué, la page fonctionne, simplement sans mémoire (chapitre 19). Vider les données du site efface tout ce qui suit sans rien casser, mais efface aussi le travail enregistré du Studio avancé, les dossiers accordés aux macros, les macros installées et tout résultat de macro de Firefox ou Safari pas encore téléchargé (§ B.1b).
:::

### B.1 Ce que ce navigateur retient (`localStorage`)

| Clé | Ce qu'elle garde |
|---|---|
| `iribhm-theme` | le thème choisi, clair ou sombre |
| `iribhm-lang` | la langue de l'interface |
| `iribhm-colorblind` | le filtre de simulation de daltonisme |
| `iribhm.workspace.<portée>.<id>` | l'espace de travail enregistré d'un jeu (caméra, canaux, outils), en JSON ; `<id>` est du type `3d/Nom-du-jeu` |
| `iribhm.viewer.zScale.<id>` | l'étirement d'affichage en Z, jeu par jeu |
| `iribhm.viewer.playbackFps` | la vitesse de lecture préférée des séries temporelles (une seule pour le viewer) |
| `iribhm-gallery-dock` | l'état de la galerie : ouverte, large ou réduite en pastille |
| `lumen3d.gpuContextLosses` | les dates des dernières pertes de contexte graphique (8 au plus) : chaque perte de la semaine divise le budget par deux |
| `lumen3d.renderScale` | une échelle imposée pour la première passe du rendu Fluorescence, lue quand l'adresse ne porte pas `?renderScale=` (§ B.3) ; absente = automatique |
| `lumen3d.ij.prefs` | les choix mémorisés du Studio avancé (par exemple le type de projection de [Projection Z…]{.ui}) et le texte de l'éditeur de macros |
| `lumen3d.ij.measurements` | les colonnes choisies dans [Analyse › Définir les mesures…]{.ui} du Studio avancé |
| `lumen3d.ij.win.<id>` | la position de chaque fenêtre du Studio avancé |
| `lumen3d.studio.macroPrefs` | les préférences qu'une macro écrit avec `call("ij.Prefs.set", …)` : 256 au plus, 8 192 caractères chacune, 65 536 caractères en tout (noms compris) |
| `lumen3d.fastLoading` | le réglage [Chargement rapide]{.ui} : `0` = désactivé, absent ou autre = activé (défaut) |
| `lumen3d.gpuCompressionFailed` | mémorise un échec de compression graphique, pour ne pas la retenter à chaque ouverture |
| `lumen3d.brickTreeHandoff` | mémorise le passage à l'arbre de briques conservé d'une conversion (`bricks.previous`, chapitre 17) |
| `lumen3d.vramBudgetMB`, `lumen3d.gpuCompression` | **anciens réglages**, supprimés au chargement depuis la v1.73.2 : le budget et la compression sont désormais détectés |
| `adm-theme`, `adm-sidebar-collapsed` | thème et menu replié du panneau d'administration |
| `adm-upload-dock-size` | taille de la pastille d'import |
| `lumen-dupd-ds-executor`, `lumen-dupd-speedtest`, `lumen-dupd-log` | conversions de données : exécutant choisi par jeu, dernier test de vitesse, journal des 20 dernières opérations |

::: tip
Pour qu'un budget graphique trop prudent (après plusieurs pertes de contexte) revienne à la normale, supprimez `lumen3d.gpuContextLosses` dans les outils du navigateur, ou attendez une semaine.
:::

### B.1b La base du navigateur (IndexedDB) et le système de fichiers privé

Seul le Studio avancé se sert de ces deux tiroirs plus grands. Rien de ce qu'ils contiennent n'est envoyé au serveur, et un autre ordinateur ou un autre navigateur ne les voit pas.

| Où | Nom | Ce qu'il garde |
|---|---|---|
| IndexedDB | `lumen3d-ij` | votre travail dans le Studio avancé, pas à pas (sessions, images, journal) : c'est ce que relisent [Reprendre votre travail ?]{.ui} et [Fichier › Récupérer…]{.ui} (chapitre 13A) |
| IndexedDB | `lumen3d-ij-macro` | les dossiers accordés aux macros et leurs alias, les réglages de la section [Fichiers]{.ui}, les macros installées et de démarrage, les valeurs des paramètres `#@`, les réglages de Traitement par lot et de Math (chapitre 13B) |
| système de fichiers privé | dossier `lumen3d-ij-macro` | le dossier `/tmp/` des macros (un par ouverture du Studio, retiré quand plus aucune page ne le tient), les modifications en attente de téléchargement sur Firefox et Safari, et le ZIP en cours de construction pour elles (chapitre 13B) |

::: analogy
**Un casier à la salle de sport.** Le système de fichiers privé est un casier que le navigateur confie à un seul site : le site peut y poser des fichiers et les reprendre, mais vous ne pouvez pas le parcourir depuis l'explorateur de fichiers de votre ordinateur, et aucun autre site ne peut l'ouvrir.
:::

### B.2 Ce que cet onglet retient (`sessionStorage`) et le cookie

| Nom | Rôle |
|---|---|
| `lumen_visit` | « la visite a déjà été comptée » : un compteur de visites par session, pas par page |
| `lumen_view_<id>` | « la vue de ce jeu a déjà été comptée » (les aperçus de l'administration ne comptent pas) |
| `lumenWidgetClip` | presse-papiers d'un widget copié dans l'éditeur de pages |
| `lumen3d.upload.chunkCeiling` | une taille de bloc d'import plus petite, gardée pour la session après que l'hébergeur a refusé un bloc comme trop gros (jamais sous 256 Kio) |
| cookie `admpan_token` | la session d'administration : 8 heures, invisible aux scripts (`HttpOnly`). Les visiteurs n'en reçoivent pas |

### B.3 Les paramètres d'adresse

Ils se placent après `?` (par exemple `viewer.html?id=3d/Embryo-E95-Em2-Pecam1-Sox2&quality=high`).

| Page | Paramètre | Sens |
|---|---|---|
| `viewer.html`, `2d.html` | `id=<type>/<dossier>` | le jeu à ouvrir |
| `viewer.html` | `quality=` | `preview` (256), `balanced` (512), `high` (1024), `2048x2048`, `4096x4096` ou `native` ; les formes `512x512`, `1024x1024`, `low`, `medium` sont acceptées |
| `viewer.html`, `2d.html` | `hideHeader=true` | page « sans bandeau » : c'est ainsi qu'un panneau de Comparer l'intègre |
| idem | `panelIndex=<n>` | numéro du panneau dans Comparer |
| idem | `mode=admin` | aperçu de l'administration : la vue n'est **pas** comptée dans les statistiques |
| idem | `path=<type>/<dossier>` ou `staging:<type>/<dossier>` | avec `mode=admin` : ouvrir un jeu pas encore publié |
| `explorer.html` | `type=3d`, `2d` ou `live` | pré-coche le filtre de type |
| `compare.html` | `add=<id>` (répétable) | jeux à mettre dans les panneaux (quatre au plus) |
| `page.html` | `slug=<nom>` | la page personnalisée à afficher |
| `page.html`, `about.html`, `index.html` | `preview=draft` | affiche le brouillon plutôt que la version publiée |
| `page.html` | `edit=1` | mode édition (utilisé dans l'éditeur de pages) |
| `admpan.html` | `editor=<slug>` | ouvre l'éditeur de pages seul sur cette page |
| `admpan.html` | `changelog=1` | la page des notes de version, sans le panneau |
| toutes les pages de vue | `#state=…` | **la vue complète**, compressée ; écrite toute seule quand vous changez quelque chose, au plus une fois par seconde |
| `viewer.html` | `panels=<n>` | posé par Comparer : le nombre de panneaux de volume, pour que chacun dimensionne ses workers et ses caches pour sa part |

::: tech
`#state=` est un JSON compressé (deflate) puis écrit en base64. Il peut contenir caméra, canaux, outils, mesures et état des plugins. Plafonds : 64 Kio écrits dans l'adresse, 2 Mio de texte lus, 16 Mio une fois décompressé (protection contre les « bombes »). Un lien trop gros ou altéré est ignoré. Les paramètres d'une page embarquée dans Comparer sont posés par Comparer lui-même : `compare.html?perf=1`, `?denseCells=1` ou `?rawCache=0` sont transmis à chaque panneau ; `renderScale` ne l'est pas.
:::

#### Interrupteurs de diagnostic (viewer)

Quatre interrupteurs pour mesurer le rendu sur un appareil. Un visiteur n'en a jamais besoin.

| Paramètre | Effet |
|---|---|
| `perf=1` | une petite boîte vert sur noir en haut à gauche : temps entre deux images, taille du tampon de dessin, chemin de rendu, taille du volume, nombre de passes |
| `renderScale=` | impose l'échelle de la première passe du rendu Fluorescence : `native` ou `1` = pleine résolution de l'écran, un nombre supérieur à 0 et au plus 1 = cette fraction (sous 0,25, compte pour 0,25) ; toute autre valeur est ignorée (automatique). Lu aussi dans `lumen3d.renderScale` (§ B.1) |
| `denseCells=1` | un volume tenu en une seule texture dense reçoit aussi les maxima par cellule de 8³, pour sauter les cellules vides (désactivé par défaut : plus lent sur une carte de bureau) |
| `rawCache=0` | désactive le cache des maxima du rendu Fluorescence : la passe unique classique, pour comparer |

## 20.C Ce que Lumen3D ne fait pas {.page}

Un bon outil dit ce qu'il ne sait pas faire. Voici les limites **assumées**, vérifiées dans le code. Depuis le Studio avancé (chapitre 13A), cinq d'entre elles ne valent que pour le viewer : la vue Avancée fait ce travail sur une **copie** d'une coupe ou d'une pile, dans votre navigateur, et le jeu publié ne change jamais.

![Huit limites. En turquoise, les quatre que la vue Avancée couvre sur une copie.](img/ch20/limites.svg){width=100%}

| Limite | Pourquoi, et que faire |
|---|---|
| **Pas de quantification calibrée de l'intensité dans le viewer** | Le pipeline ramène 12 ou 16 bits sur 0–255 entre un fond et un signal estimés ; les gris affichés sont **relatifs** (chapitres 5 et 11). Là où l'opérateur a construit les paquets de téléchargement, la vue Avancée lit à la place le TIFF d'origine : intensités brutes, à la profondeur de bits du TIFF ([Fichier › Ouvrir depuis la bibliothèque…]{.ui}, [Projection Z…]{.ui}, chapitre 13A). Sinon, revenez au fichier Imaris d'origine |
| **Pas d'objets plus fins qu'environ 3 voxels** | Le nettoyage retire les points isolés puis lisse le fond par une médiane : un point, un fil ou une feuille d'un ou deux voxels d'épaisseur est effacé, même brillant (chapitre 5, § 5.10). Vérifiez dans le fichier Imaris d'origine |
| **4 canaux affichés au maximum** | Les volumes sont chargés dans une texture à quatre composantes (rouge, vert, bleu, alpha). Le pipeline écrit tous les canaux ; le viewer dessine les quatre premiers (chapitre 11) |
| **Pas de déconvolution, pas de correction de champ plat** | Le pipeline soustrait un fond et règle une fenêtre ; il ne corrige ni le flou de l'objectif (fonction d'étalement) ni l'éclairage inégal |
| **Pas de segmentation dans le viewer** | Le suivi cellulaire est **lu** dans l'analyse faite sous Imaris, jamais recalculé (chapitre 8). Le viewer ne détecte rien ; la vue Avancée seuille, segmente et compte sur une copie (Analyser les particules, Trouver les maxima, Ligne de partage des eaux (Watershed), Compteur d'objets 3D, chapitre 13A) |
| **Vos données ne sont jamais modifiées** | Le viewer lit les données et ne les modifie pas ; flou, fenêtre ou gamma sont des réglages d'**affichage**. Le seul changement de valeur est la réduction 16 → 8 bits du pipeline (chapitre 6). La vue Avancée change les valeurs d'une copie tenue dans votre navigateur (filtres, calcul d'images, changement de type) ; le jeu sur le serveur reste tel quel |
| **Pas de compensation du photoblanchiment dans le viewer** | Le pipeline en **mesure** le niveau par image (chapitre 5), mais aucun réglage du viewer ne l'utilise : une série qui s'éteint s'affiche plus sombre. L'outil Graphiques trace ces niveaux (chapitre 12) ; [Image › Ajuster › Correction du photoblanchiment]{.ui} corrige une copie d'une pile de timelapse dans la vue Avancée (chapitre 13A) |
| **Mesures non enregistrées sur le serveur** | Elles vivent en mémoire pendant la session et dans le lien ou l'espace de travail que vous enregistrez (chapitre 12). Le travail de la vue Avancée est gardé dans ce navigateur, sur cet ordinateur (§ 20.B) : enregistrez un TIFF pour garder un fichier |
| **Statistiques de région seulement dans la vue Avancée** | Dans le viewer : distances, coupes, figures. Dans la vue Avancée : surface, intensité moyenne et autres mesures d'une sélection 2D ([Analyse › Mesurer]{.ui}, [Gestionnaire de ROI…]{.ui}), et volume et intensité de chaque objet d'une pile ([Compteur d'objets 3D]{.ui}, chapitre 13A) |
| **Un seul compte d'administration** | Le public n'a pas de compte ; l'administrateur est unique, protégé par un mot de passe (chapitre 19) |
| **WebGL2 obligatoire** | Sans textures 3D, les briques ne peuvent pas être affichées : un message l'explique (chapitre 19). Sur un mobile, la mémoire graphique limite la qualité |
| **Entrées : fichiers Imaris `.ims` et photographies TIFF** | D'autres formats de microscope doivent d'abord être convertis ; les photographies attendent le TIFF exporté par ImageJ/Fiji depuis un fichier Leica (chapitre 4). La vue Avancée ouvre des TIFF, PNG, JPEG et quelques autres fichiers de votre ordinateur ([Fichier › Ouvrir…]{.ui}, ou une macro qui lit un dossier accordé), mais dans le Studio seulement, jamais comme un jeu du site (chapitres 13A et 13B) |
| **Pas de pyramide d'images 2D** | Une photographie est un seul fichier WebP natif accompagné d'un aperçu ; l'ancien visualiseur à tuiles a été supprimé |

::: warning
« Ne le fait pas » ne veut pas dire « le fait mal ». Si votre question scientifique demande l'une de ces fonctions, faites-la dans l'outil d'analyse adapté, puis utilisez Lumen3D pour **montrer** le résultat.
:::

## 20.D Chiffres clés de la plateforme

Toutes les constantes importantes, regroupées. La dernière colonne dit où l'idée est expliquée.

### D.1 Les données

| Constante | Valeur | Chap. |
|---|---|---|
| Brique | 64³ voxels utiles ; 66³ stockés avec 1 voxel de bordure (formats 4 à 6) | 7 |
| Mosaïque d'une brique | 9 × 8 coupes de 66² : une image WebP sans perte de 594 × 528 px | 7 |
| Pack | au plus 64 briques ou 16 Mio, par super-blocs de 4 × 4 × 4 briques | 7 |
| Niveaux de détail | divisés par deux en X et Y ; en Z seulement tant que vz ≤ 1,5 × vxy | 6, 7 |
| Format de données courant | 6 (les formats 1 à 5 sont convertis en place ; le pipeline écrit le 6 par défaut depuis la 0.23.0) | 7, 17 |
| Format 6 : affichage | WebP qualité 30, zone morte ; la colonne sans perte reste pour les exports et les téléchargements | 7, 12, 17 |
| Plan XY (format 2) | un fichier par plan ; tuiles PNG de 512 × 512 | 7, 17 |
| Projection par couche (format 3) | une projection d'intensité maximale par couche de 64 plans | 7 |
| Taille maximale acceptée | 2²⁰ voxels par axe ; 64 canaux au plus acceptés, **4 affichés** | 19 |
| Réduction de profondeur | 16 ou 12 bits → 8 bits (une seule perte du pipeline) | 5, 6 |
| Plage temporelle visible | `{start, end}` : première et dernière image qu'un visiteur peut atteindre, comptées depuis 0, bornes incluses, dans la numérotation de l'acquisition ; une valeur mal formée ou hors limites montre toute la série ; elle ne coupe jamais les données | 12, 17 |

### D.2 Le nettoyage du fond (pipeline)

| Constante | Valeur | Chap. |
|---|---|---|
| Plancher de fond `bg_floor` | 99e percentile des 8 cubes de coin | 5 |
| Saturation `sig_max` | 99,9e percentile (d'un voxel sur 4) | 5 |
| Seuil du masque | plus de 1,1 × `bg_floor` | 5 |
| Nettoyage du masque | ouverture, puis dilatation × 3 | 5 |
| Série temporelle | `sig_max` calculé sur les seuls voxels au-dessus du fond, s'ils sont au moins 1 000 | 5 |

### D.3 Le streaming et la mémoire graphique

| Constante | Valeur | Chap. |
|---|---|---|
| Chargements simultanés de briques | 24 | 10 |
| Corps de pack simultanés | 4 | 10 |
| Mémoire de packs compressés gardés | 192 Mio (packs) · 64 Mio (plages) · 32 Mio (préchargement) | 10 |
| Anticipation | 64 Mio d'avance sur la brique décodée | 10 |
| Délais d'attente | 30 s sans réponse (téléchargement) · 30 s (décodage) | 10, 19 |
| Essais d'une brique | 3, avec 0,5 s puis 1 s d'attente | 19 |
| Remplacements d'un worker | 3 au plus, puis décodage dans la page | 19 |
| Qualité 512 | niveau le plus fin dont le plus grand côté XY est ≤ 768 voxels | 10 |
| Qualité 1024 | idem ≤ 1 536 voxels | 10 |
| Atlas | jusqu'à 8 pages | 10 |
| Budget graphique : carte reconnue dans la table | 60 % de sa mémoire dédiée, 2 Gio laissés au système, entre 1 et 16 Gio | 10 |
| Budget graphique : rendu logiciel | 256 Mio | 10 |
| Budget graphique : carte intégrée (non reconnue) | 0,5 · 1 · 2 Gio selon la mémoire de l'appareil | 10 |
| Budget graphique : carte dédiée (non reconnue) | 3 ou 4 Gio | 10 |
| Budget graphique : inconnue | 1 ou 2 Gio | 10 |
| Perte de contexte graphique | budget ÷ 2 par perte de la semaine (plancher 256 Mio) | 19 |
| Garde-fou | 3 pertes en moins de 120 s : plus de rechargement automatique | 19 |
| Comparer : panneaux | 4 au plus ; 180 s pour qu'un panneau se stabilise | 12 |
| Comparer : mémoire graphique | tous les panneaux ensemble : 70 % du plus petit budget qu'un panneau s'accorderait seul, entre 192 Mio et 6 Gio (1,5 Gio seulement si aucun panneau n'en annonce, page plus ancienne) ; chaque panneau : son atlas × 1,15 plus une part égale du reste, au moins 128 Mio | 12, 13 |
| Comparer : processeur et réseau | workers de décodage, chargements simultanés, corps de pack en vol et mémoire de packs divisés par le nombre de panneaux de volume | 13 |

### D.4 Le rendu

| Constante | Valeur | Chap. |
|---|---|---|
| Résolution de l'image | pleine résolution du canevas, en mouvement comme au repos (la première passe du mode Fluorescence peut être plus grossière, voir ci-dessous) ; plus de qualité adaptative pendant un glissement (v1.74.0) | 9 |
| Échantillons par voxel | un échantillon par voxel, au mouvement comme au repos | 9 |
| Plafond d'échantillons par rayon | `6·10⁹ / pixels` (`SETTLED_PIXEL_SAMPLE_BUDGET`), réduit seulement si une image dépasse 200 ms | 9 |
| Saut des cellules vides | cellules de 8³ voxels (au lieu de briques de 64³) : un rayon saute une cellule dont le maximum ne se voit pas | 9, 10 |
| Fluorescence : première passe (maxima) | environ 2 pixels d'écran par voxel ; échelle de 0,25 à 1 de l'écran, par pas de 1/16 ; captures toujours en pleine résolution | 9 |
| Garde-fou Windows (TDR) | un calcul graphique de plus de 2 s environ réinitialise la carte | 9 |

### D.5 Sécurité et accès

| Constante | Valeur | Chap. |
|---|---|---|
| Mot de passe | 8 caractères au moins ; PBKDF2-HMAC-SHA256 avec sel, nombre de tours fixé par le serveur | 19 |
| Échecs de connexion | 10 en 15 minutes depuis une adresse → blocage de 15 minutes ; plafond global de 200 par fenêtre | 19 |
| Session d'administration | 8 heures ; fermée à chaque changement de mot de passe | 19 |
| Lien `#state=` | 64 Kio écrits · 2 Mio lus · 16 Mio décompressés | 12, 20.B |
| Galerie d'un jeu | 40 images, 8 Mio chacune | 14 |
| Compteurs de visites | par adresse : 60 en rafale puis 1 par seconde ; global : 600 puis 20 par seconde ; 4 096 emplacements | 19 |

### D.6 Import, conversions et mises à jour

| Constante | Valeur | Chap. |
|---|---|---|
| Morceau d'import | 8 Mio (entre 256 Kio et 16 Mio) ; 4 envois en parallèle | 17 |
| Essais d'un morceau | 6, attente 1 s doublée jusqu'à 30 s ; sonde réseau 2 s à 15 s | 19 |
| Délai d'une requête d'import | au moins 60 s (jusqu'à 50 Ko/s au plancher) | 17 |
| Régulateur de requêtes (conversions) | 6 en vol, 0,5 à 6 par seconde (départ à 4), pause de 5 s à 60 s | 17 |
| Workers de conversion (navigateur) | 4 au plus, 2 sous 8 Go de mémoire déclarée, et au plus la moitié des cœurs ; 2 unités par worker | 17 |
| Reprise automatique d'une conversion en échec | après 10 s, 30 s, 1 min, 2 min, 5 min ; abandon après 5 échecs sans unité terminée | 17 |
| Briques lues par requête | 128 | 17 |
| Corps d'une unité de conversion | 32 Mio au plus, et moins si `post_max_size` est plus petit (hôtes PHP) | 17, 18 |
| Unité de conversion | une couche de 64 plans × un canal × une tuile de 512² (8 × 8 briques) ; m006 : un super-bloc 4 × 4 × 4 | 17 |
| Conversion en arrière-plan (PHP) | passage du cron : environ 9 minutes, à lancer toutes les 10 ; appel de l'adresse : 25 s au plus, toutes les 5 minutes ; considérée comme active si un passage a eu lieu dans les 20 dernières minutes ; 2 arrêts forcés de suite mettent un jeu de côté | 17, 18 |
| Analyse des jeux de données | 1 à 16 jeux par requête | 17 |
| Calcul de l'état du stockage | gardé 600 s (10 minutes) | 14, 18 |
| Sonde de santé après mise à jour (Python) | environ 30 s | 18 |
| Plugins de la marketplace officielle | 30 (24 outils, 2 réglages de canal, 3 modes de rendu, 1 vue du Studio) | 15 |
| Marketplaces ajoutées | 20 au plus | 15 |
| Paquet d'un plugin | 8 Mio au plus, 500 fichiers et 24 Mio une fois décompressé | 15 |
| Présentation d'un plugin | 12 images de 512 Kio, un logo de 128 Kio, 12 sections de 2 400 caractères | 15 |
| Versions gardées par page | 50 | 16 |
| Fichiers de tests | 707 (un processus par fichier) | 18 |

### D.7 Outils d'analyse

| Constante | Valeur | Chap. |
|---|---|---|
| Mémoire du Studio avancé | ¼ de la mémoire déclarée par l'appareil, entre 512 Mio et 2 Gio (1 Gio si elle n'est pas déclarée) ; images, copies d'annulation et caches la partagent | 13A |
| TIFF d'origine lu par le Studio avancé | 6 requêtes par seconde au plus par hôte (rafales de 6) | 13A, 18 |
| Graphiques : lecture | volume : le niveau le plus fin d'au plus 6 millions de voxels et 18 millions de voxels × canaux, sans perte ; photographie : 2 millions de pixels au plus | 12 |
| Graphiques : tracé | 24 courbes au plus ; 20 000 points au plus dans un nuage de points ; 2 à 400 classes | 12 |

## 20.E Versions et historique {.page}

La plateforme web et le pipeline de préparation sont deux logiciels, avec **deux numéros** indépendants. Chaque version a une note, `changelog/changelog_X.Y.Z.md` pour la plateforme et `preprocess/changelog/` pour le pipeline.

![Les grandes étapes de la plateforme et du pipeline.](img/ch20/chronologie.svg){width=100%}

::::: cols-wide-left
:::: col
::: note
La version de la plateforme n'existe que dans le **nom du dernier fichier de notes** : pour passer à une nouvelle version, on ajoute une note. La version du serveur Python (`dev_server.py`) est un troisième numéro, distinct et plus ancien : elle suit l'outil serveur, pas la plateforme.
:::
::::
:::: col
::: remember
Version actuelle de ce document : plateforme **1.101.3**, pipeline **0.23.3**, format de données **6**.
:::
::::
:::::

### E.1 Plateforme web

| Version | Ce qu'elle apporte |
|---|---|
| 1.3 – 1.4 | Centre de téléchargement en explorateur de fichiers ; refonte complète du panneau d'administration |
| **1.5** | **Première version publique sur GitHub** : mise à jour sûre par échange de dossiers avec retour arrière, sonde de santé, installeur en un fichier, compatibilité plugin ↔ plateforme |
| 1.6 | Isolation des plugins tiers : confiance, bac à sable, politique de sécurité stricte, bibliothèques hébergées sur place |
| 1.7 | Versions signées (Ed25519), politique de sécurité aussi sur les hébergements PHP, durcissement du bac à sable |
| 1.8 – 1.13 | Marque blanche : configuration du site, assistant de premier lancement, catalogue de plugins signé (1.12), éditeur de pages sections → colonnes → widgets (1.13) |
| 1.14 | Mise à jour des hébergements PHP (1.14.2) |
| 1.25 | La page À propos devient une page modifiable |
| 1.31 | Le suivi cellulaire est enfin dessiné dans le viewer |
| 1.43 – 1.44 | Import d'un jeu depuis le navigateur, par paliers et reprenable ; pack Pipeline téléchargeable comme une version |
| 1.45 – 1.49 | Galerie d'images par jeu ; viewer de photographies 2D (1.47) |
| 1.51 | Un seul vocabulaire de types : `3d`, `2d`, `live` |
| 1.53 – 1.54 | Le suivi cellulaire devient une couche d'une série (1.53) ; Comparer pilote les vraies pages (1.54) |
| 1.55 – 1.56 | Poses de caméra et explorateur Z-stack ; export de la vue 3D, rotation des annotations, recoloration des canaux dans le Studio |
| **1.57** | « Vague d'audit » : streaming réécrit en lots, budget de mémoire graphique, version signée et suite de tests obligatoire à chaque publication |
| **1.58** | Mises à jour des données : conversion en place d'un jeu vers le format 2 |
| **1.59** | Formats 3 et 4 (briques v3 avec bordure, `index.bin`, détail au zoom) ; exécutant choisi par jeu et test de vitesse (1.59.1) ; régulateur de requêtes (1.59.2) ; huit fois moins de requêtes (1.59.3) |
| 1.60 – 1.62 | Compression graphique des timelapses (1.60) ; corbeille de 60 jours pour les jeux supprimés (1.62) ; import / export des pages (1.61) |
| **1.63 – 1.65** | **Format 5** : la matrice résolution × compression, les copies de coupe, l'accès sans perte pour les outils (`ctx.data`), un choix « sans perte » à chaque export (1.64) ; conversion dans le navigateur sur tout hébergement, import d'un arbre v5, outil de conversion locale (1.65) |
| 1.66 | Export OME-Zarr des niveaux sans perte, construit dans le navigateur |
| 1.67 | Réglage de la mémoire graphique (retiré en 1.73.2) ; affinage « sans perte une fois la vue posée » (retiré en 1.72) |
| 1.68 | Conversion du format 5 par lots dans le navigateur ; jusqu'à quatre workers ; envois fragmentés pour les hôtes PHP |
| 1.69 | **Onglet Stockage** (groupe Données) ; onglets d'administration coordonnés : un seul onglet par jeu, un quota de requêtes partagé (1.69.2) |
| **1.70** | **Format 6** : chaque niveau en deux copies, sans perte et en WebP Q30 ; le Q30 devient l'affichage de tous les volumes ; exports sans perte à la résolution affichée ; téléchargement `.q30.zip`; conversion `m006-q30` |
| 1.70.1 | Correctif des tablettes Android à GPU Adreno (repli explicite si le navigateur refuse WebGL) |
| 1.71 | Compression graphique (RGTC) pour tous les volumes, et répartition sur deux atlas sans RGTC |
| 1.72 | Détail de zone (« Zoom detail ») retiré : la qualité choisie est celle affichée, tout l'embryon reste en mémoire |
| 1.72.1 – 1.72.2 | Prévisualisation d'un import en cours réparée ; une conversion en échec redémarre seule (10 s à 5 min) |
| **1.73** | **Onglet Intégrité des données** : contrôle en lecture seule de chaque jeu |
| 1.73.2 – 1.73.4 | Réglage [Chargement rapide]{.ui} ; budget graphique détecté (les réglages manuels disparaissent) ; bouton [Revérifier]{.ui} par jeu |
| **1.74** | Image au plein rendu, un échantillon par voxel, saut des cellules vides de 8³ voxels ; changer de canal ne recompile plus le shader |
| 1.75 | Projection maximale : modifier l'affichage n'impose plus une nouvelle marche dans le volume |
| **1.76** | Étude BC7 : prototype mesuré, non retenu ; la qualité actuelle reste BC5 + BC4 (chapitre 13) |
| 1.77 – 1.79 | Un mode Fluorescence plus rapide : maxima parcourus à environ 2 pixels par voxel, recolorés à la résolution de l'écran (1.77 – 1.78) ; version de stabilité : messages d'erreur traduits qui se terminent par un bouton Réessayer, une page « page introuvable », néerlandais complet (1.79) |
| **1.80** | **Graphiques** : un graphique en direct des données à l'écran, sur le viewer, la page 2D et Comparer |
| 1.81 – 1.82 | Les panneaux de Comparer se partagent la mémoire graphique, le processeur et le réseau de la machine, et la synchronisation de l'[Affichage]{.ui} (1.81) ; une figure de timelapse dans le Studio reste sur son image (1.82) |
| **1.83** | Le **Studio avancé** : ImageJ dans le Studio, comme seconde vue ([Simple]{.ui} / [Avancé]{.ui}) ; nouvelle destination de plugin `studio` |
| 1.84 | Trente outils ImageJ de plus (1.84.0) ; le serveur détecte un code plus ancien que ses fichiers et dit comment le corriger (1.84.1 – 1.84.3) |
| 1.85 – 1.86 | Graphiques : l'intensité le long d'une ligne de mesure (1.85) ; [Ouvrir depuis la bibliothèque]{.ui}, TIFF d'origine lus coupe par coupe, premiers outils Fiji (1.86) |
| **1.87** | Jusqu'à 50 **versions** par page et l'onglet **Import / export de pages** ; bien moins de requêtes à l'ouverture du viewer (1.87.1) |
| **1.88** | **Piles** d'images dans le Studio avancé : canaux × coupes × images |
| **1.89 – 1.91** | **Macros** ImageJ : le langage (1.89), vos propres fichiers par des dossiers accordés (1.90), l'enregistreur, les paramètres `#@`, les macros installées, le traitement par lot et Math (1.91) |
| **1.92** | La **plage temporelle visible** d'un timelapse, et une frise plus grande |
| 1.93 | Version de stabilité après un audit complet : 367 corrections, aucune fonction nouvelle |
| 1.94 – 1.96 | Tout le langage de macros (1.94) ; les commandes ImageJ et Fiji qui manquaient, sauf deux : filtres 3D, Vues orthogonales, tables de couleurs de Fiji, Correction du photoblanchiment… (1.95) ; version de stabilité du Studio avancé (1.96.0) ; une image qui se charge a sa propre fenêtre et sa propre barre, plusieurs à la fois (1.96.2) |
| **1.97** | **Un seul onglet [Plugins]{.ui}** : une page par plugin, la marketplace, d'autres marketplaces, l'envoi d'un `.zip`, les notes de version de chaque plugin |
| **1.98** | **Source des mises à jour** : suivre un fork de la plateforme, l'analyser avant de basculer, revenir à l'officiel ; éditions de plugins (1.98.0) ; la mise à jour en un clic des serveurs Python, en panne depuis la 1.42.5, est réparée (1.98.2) |
| 1.99 | Chaque plugin se présente : logo, captures légendées, bloc [Description]{.ui} |
| 1.100 | L'analyse des jeux de données est visible et progressive (1.100.0) ; une conversion coupée en plein échange est de nouveau proposée, l'intégrité nomme ses dossiers (1.100.1) ; [Historique des versions]{.ui} dans la marketplace (1.100.2) |
| **1.101** | Un hébergement PHP convertit lui-même aux formats 5 et 6, et les conversions peuvent continuer **page fermée** (1.101.0) ; échecs expliqués, avec [Détails techniques]{.ui} (1.101.1 – 1.101.2) ; hébergeurs qui désactivent des fonctions PHP (1.101.3) |

### E.2 Pipeline de préparation

| Version | Ce qu'elle apporte |
|---|---|
| 0.12 – 0.13 | Seuil d'Otsu abandonné (0.12.0) ; fond estimé par percentile des coins et débruitage par masque (0.12.13 à 0.13.0) |
| 0.14 | Lanceur autonome en un seul fichier |
| 0.15 – 0.16 | Vraies séries 4D ; suivi cellulaire rattaché tout seul |
| 0.17 – 0.18 | Importeur de photographies ; nouveau vocabulaire de types |
| 0.19 | Publication « tout ou rien » en zone d'attente, avec reprise après interruption |
| 0.20 | Plans XY écrits directement (format 2) |
| 0.21 | Format 4 écrit directement, identique octet pour octet à la conversion ; saut exact de l'espace vide |
| 0.22 | Format 5 sur demande (`--format 5`), identique octet pour octet à la conversion m005 |
| **0.23** | Format 6 par défaut (`--format 6`) : ll sans perte et Q30 pour l'affichage |
| 0.23.1 – 0.23.3 | Formats 5 et 6 construits sans passe jetable par le format 4 ; niveaux de photoblanchiment classés sur le signal (`signalBasis`) ; `--publish-staged` quand le serveur web tient encore les fichiers ; une boîte d'affichage stabilisée serrée (0.23.1). La plage temporelle visible conservée au retraitement, le TIFF de téléchargement sur la première image visible (0.23.2). Le suivi cellulaire n'est plus ignoré par le pack téléchargeable (0.23.3) |
