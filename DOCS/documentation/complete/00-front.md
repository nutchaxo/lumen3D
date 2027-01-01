---
title: "Lumen3D, de A à Z"
subtitle: "Documentation complète de la plateforme"
eyebrow: "IRIBHM · ULB — Lumen3D"
version: "Plateforme Web 1.101.3 · Pipeline 0.23.3 · Format de données 6"
date: "Décembre 2026"
abstract: "Comment un fichier Imaris de plusieurs gigaoctets devient un embryon que l'on fait tourner dans un navigateur — et tout ce qui entoure ce voyage : les langages et les pages, le nettoyage de l'image, la compression, les briques, le rendu 3D, le streaming, les histogrammes, chaque outil et son fonctionnement interne, les graphiques, le Studio avancé (outils et macros ImageJ), les plugins, la personnalisation et les langues, les formats de données, l'import, l'hébergement, les mises à jour, la sécurité. 21 chapitres, plus les chapitres 13A et 13B sur le Studio avancé, écrits pour des biologistes et illustrés à chaque page."
lang: fr
toc-title: "Sommaire"
toc-class: compact
cover-image: img/cover.png
---

# Comment lire ce document {.unnumbered}

::: lead
Ce document explique **tout** ce que fait Lumen3D, sans programmation.
:::

## Quatre façons de le lire

:::: {.cards .two}
::: card
#### 🚀 En 20 minutes
Les encadrés **« En 30 secondes »** et les figures.
:::
::: card
#### 🧬 « Mon dataset »
Chapitres **4 à 8** : le sort de votre fichier Imaris.
:::
::: card
#### 🖥️ « L'écran »
Chapitres **9 à 12**, **13A** et **13B** : le viewer, ses outils, le Studio avancé.
:::
::: card
#### ⚙️ « Les coulisses »
Chapitres **13** et **14 à 20** : fonctionnement interne, administration, plugins, formats, hébergement.
:::
::::

## Les encadrés

:::: cols3
::: col
::: tldr
Le résumé, en trois points.
:::
:::
::: col
::: analogy
Une comparaison du quotidien.
:::

::: example
Un calcul avec de vrais nombres.
:::
:::
::: col
::: warning
Une limite à connaître.
:::

::: tech
Détail technique : vous pouvez le sauter.
:::
:::
::::

## Les conventions

| Vous voyez… | Cela signifie… |
|---|---|
| [Enregistrer]{.ui} | un bouton ou un libellé tel qu'il apparaît à l'écran |
| [3]{.callout-num} | le repère n° 3 de la capture au-dessus |
| `metadata.json` | un nom de fichier ou une valeur technique |
| → chapitre 7 | la notion est expliquée en détail ailleurs |

<small>Images : embryons de démonstration synthétiques, pas de données du laboratoire. Chiffres lus dans le code (plateforme 1.101.3, pipeline 0.23.3). Version courte : « L'essentiel », dans l'administration.</small>
