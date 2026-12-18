# Lumen3D — Marketplace de plugins (first-party, signé)

Ce dossier est le **catalogue de plugins** que la plateforme propose à l'installation depuis
le panneau admin (onglet **Catalogue**) et l'assistant de première installation. Il est
**entièrement curé** : seul l'éditeur de la plateforme y publie, et chaque plugin est
distribué en **release signée Ed25519**, vérifiée *fail-closed* à l'installation.

```
marketplace/
├── marketplace-catalog.json         # le catalogue (liste des plugins) — SIGNÉ
├── marketplace-catalog.json.sig     # signature Ed25519 détachée du catalogue
└── plugins/<id>/                    # artefacts de release par plugin :
    ├── plugin-<id>-<ver>.zip        #   le plugin, zip déterministe
    ├── SHA256SUMS                   #   empreinte du zip (format coreutils)
    ├── SHA256SUMS.sig               #   signature Ed25519 détachée du SHA256SUMS
    └── version.json                 #   {id, placement, version, files:{rel:sha256}}
```

---

## Ajouter (ou mettre à jour) un plugin — **une seule commande**

```bash
python tools/publish_plugin.py chemin/vers/mon-plugin --push
```

C'est tout. L'outil :
1. **package + signe** le plugin → `marketplace/plugins/<id>/`,
2. **ajoute/met à jour** son entrée dans `marketplace-catalog.json` (avec les bonnes URLs),
3. **re-signe** le catalogue,
4. avec `--push` : commit **de `marketplace/` seulement** (jamais le reste de l'index) puis push ; le plugin est **live** une fois sur la branche du catalogue (`main`).

Le paquet est construit à côté du dossier publié puis échangé : un `plugin.json` qui échoue au build laisse la version publiée intacte. La graine de signature vient de `LUMEN_MARKETPLACE_SIGNING_KEY` ou de `secrets/marketplace-signing-seed.hex` (voir *Sous le capot*).

Sans `--push`, l'outil prépare tout localement et t'affiche la commande git à lancer.

### Options utiles

| Commande | Effet |
|---|---|
| `publish_plugin.py <dossier>` | prépare (package + catalogue + signature), **sans** pousser |
| `publish_plugin.py <dossier> --push` | + commit + push → **live** |
| `publish_plugin.py <dossier> --recommended false --push` | publie mais **non coché** par défaut dans le sélecteur de 1ʳᵉ install |
| `publish_plugin.py --remove <id> --push` | **dépublie** (retire du catalogue + supprime les artefacts + re-signe) |
| `publish_plugin.py --resign --push` | re-émet le catalogue **inchangé** sous le `serial` suivant (voir *Serial anti-rollback*) |
| `publish_plugin.py <dossier> --allow-same-version` | remplace les octets publiés d'une version **déjà publiée** dont le contenu a changé (aucun hôte ne la reprendra : à éviter) |

> Re-publier un plugin **inchangé** ne crée rien (« rien à committer ») — la signature Ed25519
> est déterministe et le catalogue n'est réécrit que si son contenu change. Pour publier une
> mise à jour, **monte la `version`** : un hôte ne propose une mise à jour que pour une version
> plus haute, donc l'outil refuse de publier un contenu différent sous une version déjà publiée.

### Un changement de plugin se livre par le plugin seul

Un changement qui ne touche qu'un plugin n'a **pas** besoin d'une nouvelle version de la
plateforme : on monte la `version` du plugin, on ajoute sa section au `CHANGELOG.md`, on publie.
Les hôtes reçoivent la mise à jour depuis l'onglet **Plugins**, **Catalogue** ou **Mises à jour**
de l'admin, sans mettre la plateforme à jour. Il faut la plateforme (et un `platformCompat`
relevé) seulement quand le plugin a besoin d'une capacité que le cœur n'expose pas encore.

### Le `CHANGELOG.md` d'un plugin (obligatoire pour publier)

Chaque plugin publié dit ce que chaque version change, dans `CHANGELOG.md` à la racine de son dossier
(en anglais, comme les changelogs de la plateforme) :

```markdown
# Changelog — Mon Plugin

## 1.1.0
- **Titre court**: ce qui change et pourquoi.

### [FIXED]
- **Autre titre**: …

## 1.0.0
- **First release**: …
```

- une section `## <version>` par version, la plus récente d'abord (`## [1.1.0] - 2026-12-01` et
  `## v1.1.0 (2026-12-01)` sont aussi lus) ; la **version publiée doit avoir sa section, non vide** ;
- les 10 sections les plus récentes (8 000 caractères au plus chacune) sont copiées dans l'entrée
  **signée** du catalogue (`changelog`) : l'opérateur les lit **avant** de mettre à jour (carte du
  Catalogue, onglets Plugins et Mises à jour), sans appel réseau de plus ;
- le fichier voyage aussi dans le zip : un plugin installé affiche son propre historique
  (bouton *Notes de version* de l'onglet Plugins), et c'est la seule source d'un plugin custom.

---

## Logo, images, description et date de publication

Un plugin se présente lui-même, par trois clés de `plugin.json` :

```json
{
  "logo": "assets/logo.png",
  "images": [{ "path": "assets/shot-1.webp", "caption": "Ce que montre l'image." }],
  "sections": [
    { "title": "What it does", "text": "Texte brut.\n\n- une étape\n- une autre", "image": 0 }
  ]
}
```

- `logo` : un seul petit fichier (png, jpg, webp ou gif, jamais svg ; 128 Kio au plus), la marque du plugin
  dans la liste, les cartes et l'en-tête de sa page.
- `images` : jusqu'à douze images (chemins relatifs dans le dossier du plugin, ou `{path, caption}` ; 512 Kio
  au plus chacune ; la première est la couverture de la carte).
- `sections` : jusqu'à douze `{title, text, image}` (`image` = l'indice d'une des `images`). Le texte est brut
  (paragraphes séparés par une ligne vide, puces `- `, `**gras**`, `*italique*`, `` `code` ``, 2 400 caractères au
  plus) : la page l'échappe, le serveur le nettoie.

`publish_plugin.py` vérifie que ce sont de vraies images, copie le logo (`logo.<ext>`) et chaque image
(`img-<n>.<ext>`) à côté du paquet et met dans l'entrée signée du catalogue `logo`, `images: [{url, sha256,
caption}]`, `sections` et `publishedAt` (le jour de la 1ʳᵉ publication de cette version ; une re-signature
d'un paquet inchangé le garde). La page de l'admin ne charge que des images de sa propre origine : l'image
passe par la plateforme (`marketplace_image`, `n=logo` pour le logo), qui la vérifie (sha256 du catalogue,
type réel du fichier) avant de la servir.

Les images des plugins de la plateforme sont de **vraies captures** du viewer sur de vrais jeux de données,
annotées (`tools/plugin_shots/` : Playwright, annotations, logos) ; jamais des dessins qui imitent
l'interface. Le logo est l'icône du plugin sur une tuile colorée selon son emplacement.
`tests/test_plugin_metadata.py` exige pour chaque plugin une description, un logo, une description détaillée
(`sections`) et une section de CHANGELOG pour sa version.

## Ajouter une autre marketplace

Dans l'admin, *Plugins* › *Marketplace* › *Ajouter une marketplace* : on colle l'adresse du
`marketplace-catalog.json` d'un autre éditeur (et, s'il est signé, sa clé publique Ed25519 : le
catalogue et son `.sig` sont alors vérifiés, sinon il est affiché « non signé »). Même format que
ce catalogue ; l'adresse est enregistrée dans `api/marketplace-sources.json` (conservée par les mises
à jour). Règles :

- l'adresse, les paquets et les images doivent être en **https** et mener à un hôte **public** ;
  aucune redirection n'est suivie ; `LUMEN_MARKETPLACE_ALLOW_PRIVATE=1` lève ces deux règles pour un
  catalogue hébergé sur un réseau de confiance ;
- chaque entrée doit donner le `sha256` de son paquet (sinon l'installation est refusée) ;
- un plugin d'une marketplace ajoutée n'est **jamais approuvé automatiquement** : il est déposé
  inactif, et l'opérateur approuve son contenu exact (mot de passe) dans la liste des plugins ;
- un plugin n'est mis à jour que depuis la source dont il vient.

## Éditions : plateforme officielle ou fork

Un plugin est construit pour une **édition** : `plugin.json#edition` (absent = `official`, sinon
`fork_<nom>`). Une installation dont l'édition diffère le refuse comme incompatible, sauf si
l'opérateur le force pour ces octets exacts (`api/plugin-edition-overrides.json`). Conséquences :

- la marketplace suit l'édition **installée** : un hôte qui a basculé sur un fork lit le catalogue
  et la clé déclarés par le `fork.json` de ce fork, plus celui-ci ;
- dans un fork, `publish_plugin.py` signe avec la clé marketplace du fork et refuse un plugin
  d'une autre édition ; les plugins officiels doivent être adoptés (`edition`, `version`,
  `CHANGELOG.md`) ou retirés du fork ;
- règles complètes : [`FORK-RULES.md`](../FORK-RULES.md) §4–§5.

## Plugins personnalisés — sans marketplace ni FTP

Un plugin qui n'est pas dans le catalogue (le tien, ou celui d'un labo voisin) s'ajoute depuis
l'admin : onglet **Plugins** › bouton *Télécharger un plugin custom*, on choisit le `.zip` (`plugin.json`
à la racine, ou dans un seul dossier). Pour fabriquer ce zip :

```bash
python tools/build_plugin_release.py chemin/vers/mon-plugin --out dist
# → dist/plugin-<id>-<version>.zip (déterministe, non signé sans graine)
```

L'archive passe par les mêmes vérifications qu'un paquet du catalogue (pas de traversée de
chemin, pas de script serveur ni de fichier caché, 500 entrées et 24 Mio au plus, 8 Mio le zip). Le
plugin est **déposé non approuvé** : rien ne l'exécute tant que l'opérateur n'a pas approuvé son
contenu exact (bac à sable ou in-page, avec le mot de passe) dans la liste, comme pour un dossier
déposé en FTP. Remplacer un plugin déjà installé demande une confirmation (et une nouvelle
approbation, le hash ayant changé) ; un plugin livré avec la plateforme ne peut pas l'être.
Actions : `POST /api/admin.php?action=upload_plugin[&replace=1]`, corps = le zip brut (Python et PHP).

---

## À quoi ressemble un plugin

Un plugin est un dossier contenant au minimum `plugin.json` + `index.js` (+ `lang/<code>.json`).
Voir les plugins existants sous `js/modules/<placement>/<id>/` comme modèles.

`plugin.json` (la plateforme lit le fichier complet ; le catalogue n'en retient qu'un sous-ensemble, voir ci-dessous) :

```json
{
  "id": "mon-plugin",                 // = nom du dossier, [A-Za-z0-9_][A-Za-z0-9._-]*
  "name": "Mon Plugin",
  "version": "1.0.0",
  "platformCompat": ">=1.8.0",        // versions de plateforme compatibles (résolveur compat.js)
  "creator": "Mon Labo",
  "placement": "tools",               // "tools" | "channels" | "shaders"
  "subtype": "action",                // tools : "action" | "toggle" | "tool" ; channels : "per-channel"
  "group": "view",                    // cluster de la barre d'outils
  "icon": "info",                     // icône Lucide
  "order": 60,
  "dataTypes": ["3d", "live", "2d"],  // types couverts (3d | 2d | live) ; absent = chargé seulement par le visualiseur de volumes (viewer.js)
  "contexts": ["page", "panel"],      // "page" = page autonome ; "panel" = embarqué (page Comparer, vue divisée, aperçu admin) ; absent = ["page"]
  "requires": ["tracking"],           // optionnel : sources que le dataset doit offrir pour que le bouton apparaisse
  "description": "Ce que fait le plugin (affiché sur la carte du catalogue).",
  "sandbox": true,                    // true = exécuté isolé (iframe) ; réservé aux tools action/toggle, voir ci-dessous
  "sandboxCapabilities": ["toolbar.addButton", "viewer.getInfo", "ui.toast"],
  "i18nTitle": "title",
  "i18nLanguages": ["en", "fr"]
}
```

**Ce que retient le catalogue.** L'entrée de `marketplace-catalog.json` porte `id`, `name`,
`placement`, `subtype`, `description`, `creator`, `icon`, `platformCompat`, `sandboxCapabilities`,
`latestVersion` (le `version`), `recommended`, les trois URLs des artefacts et le `sha256` du zip.
`dataTypes`, `contexts`, `requires` et `sandbox` ne sont **pas** recopiés : ils restent dans le
`plugin.json` du zip, que la plateforme lit à l'installation.

### Sandboxé (recommandé) vs in-page — **le niveau de confiance**

- **`"sandbox": true`** — le plugin tourne dans une **iframe null-origin**, sans accès au DOM,
  au `ViewerContext`, aux cookies ni à l'API admin : uniquement le SDK `LumenPlugin` qui broke
  un jeu **restreint de capacités** (`toolbar.addButton`, `ui.toast`, `ui.download`,
  `viewer.getCanvasBlob`, `viewer.getInfo`, `viewer.setRenderMode`, `channels.getState`,
  `events.subscribe`). Un plugin qui ne déclare pas `sandboxCapabilities` reçoit `toolbar.addButton`,
  `ui.toast` et `viewer.getInfo`. C'est le mode **le plus sûr** ; à privilégier. Seuls les `tools`
  (`action`/`toggle`) peuvent être sandboxés : `plugin-registry.js` met en quarantaine tout autre placement sandboxé.
- **In-page (`sandbox` absent/false)** — le plugin s'exécute **en pleine confiance** dans la page
  (accès direct au viewer). Obligatoire pour les `shaders` (GLSL synchrone) et les `channels`
  (remise directe du nœud DOM). Barre de risque plus haute — réservé au first-party.

L'onglet Catalogue et le sélecteur affichent le badge (**bac à sable** vs **confiance totale**).
À l'installation, le plugin atterrit dans le **même trust gate** : approbation opérateur épinglée
au **hash recalculé côté serveur** (jamais celui déclaré — anti-TOCTOU).

### Le flag `recommended`

Chaque entrée du catalogue porte `recommended: true|false`. Les recommandés sont **pré-cochés**
dans le sélecteur de plugins de la **première installation** (l'opérateur peut décocher).
Contrôlé par `--recommended true|false` (par défaut : conserve l'existant, `true` pour un nouveau).

---

## Sous le capot (comment ça reste sûr)

- **Clé de signature.** La graine privée Ed25519 est lue depuis `secrets/marketplace-signing-seed.hex`
  (gitignoré, machine-local) ou la variable d'env `LUMEN_MARKETPLACE_SIGNING_KEY` (prioritaire). Ce n'est
  **pas** `LUMEN_SIGNING_KEY`, la graine des releases du core : `publish_plugin.py` refuse une graine
  dont la clé publique n'est pas `_MARKETPLACE_PUBKEY_HEX`, car tous les hôtes rejetteraient le
  catalogue. La **clé publique** est
  épinglée dans la source (`dev_server.py:_MARKETPLACE_PUBKEY_HEX` + `api/_admin_lib.php:MARKETPLACE_PUBKEY`)
  et committée — elle ship dans chaque release et survit aux auto-updates.
- **Chaîne de vérification (fail-closed).** À l'installation : signature du **catalogue** vérifiée
  sous la clé épinglée → download du zip → signature du **`SHA256SUMS`** vérifiée → sha256 du zip lu
  depuis ces octets authentifiés → extraction durcie (rejet traversal/absolu/bombe) → validation
  `plugin.json` id/placement → gate de compatibilité → move atomique → approbation opérateur.
  **Toute échec laisse `js/modules/` intact.**
- **URLs.** L'outil dérive automatiquement la base d'URL du `_MARKETPLACE_CATALOG_URL` épinglé, donc
  les `assetUrl`/`sumsUrl`/`sigUrl` correspondent toujours à ce que la plateforme va chercher. Le
  catalogue est servi via **GitHub raw** sur la **branche** de cette URL (**`main`**, la branche stable
  des releases) — un plugin n'est **live** qu'une fois sur `main`. Comme le dev se fait sur `dev`
  (CLAUDE.md §1.6), publie puis **merge `dev → main`** (avec `--push`, l'outil t'avertit si la branche
  courante n'est pas `main`).
- **Octets stables.** `SHA256SUMS` et le catalogue sont écrits en **octets bruts (LF)** pour que
  *signé == publié* (une conversion CRLF casserait la signature). Les zips sont **déterministes**
  (entrées triées, timestamp 1980, 0644) → sha256 reproductible.
- **Modèle app-store.** Les plugins ne sont **pas** livrés en dur dans une release (le build
  `tools/build_release.py` les exclut) : une install fraîche démarre sans plugin et installe la
  sélection à la demande depuis ce catalogue.

## Serial anti-rollback

Le catalogue porte un entier `serial` et une date `issuedAt`. `publish_plugin.py` incrémente le
`serial` à chaque changement de contenu (et sur `--resign`), jamais sur une publication sans effet.
Chaque hôte enregistre le plus haut `serial` qu'il a accepté, dans `api/marketplace-state.json`
(Python : `dev_server.py:_marketplace_check_serial` ; PHP : `api/_admin_lib.php:mkt_check_serial`), et
refuse un catalogue de `serial` inférieur (erreur `catalog_rollback`, affichée dans l'onglet Catalogue).
Seul un catalogue dont la signature est vérifiée peut faire monter ce `serial` : un hôte non keyé ne
peut pas être figé par un faux `serial` énorme.

## État du catalogue

Au moment de cette mise à jour, `marketplace-catalog.json` compte **28 plugins** au `serial` **6**
(émis le 2026-10-09). Chacun des 28 dossiers `plugins/<id>/` contient son zip, `SHA256SUMS`,
`SHA256SUMS.sig` et `version.json`, et correspond à une entrée du catalogue. La liste exacte se lit
dans le catalogue lui-même ; elle change à chaque publication.

## Amorcer la clé (déjà fait sur ce dépôt)

La clé publique et l'URL du catalogue sont déjà épinglées dans les sources. Cette procédure ne sert
que pour une nouvelle paire de clés :

```bash
python tools/gen_signing_key.py     # génère la paire
# → coller la CLÉ PUBLIQUE dans dev_server.py:_MARKETPLACE_PUBKEY_HEX ET api/_admin_lib.php:MARKETPLACE_PUBKEY, puis commit
# → stocker la GRAINE PRIVÉE dans secrets/marketplace-signing-seed.hex (gitignoré) et/ou la variable LUMEN_MARKETPLACE_SIGNING_KEY
#   (jamais dans LUMEN_SIGNING_KEY : c'est la clé des releases du core, une autre paire)
# → renseigner _MARKETPLACE_CATALOG_URL / MARKETPLACE_CATALOG_URL (URL raw du catalogue)
```

Clé vide + URL vide = marketplace **inactif** (état par défaut sûr).
