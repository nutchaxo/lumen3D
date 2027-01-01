---
title: "Handleiding voor de beheerder"
subtitle: "Het beheerpaneel van Lumen3D, tabblad voor tabblad"
eyebrow: "IRIBHM · ULB — Lumen3D"
version: "Webplatform 1.101.3"
date: "December 2026"
abstract: "Alles wat u kunt doen vanuit het beheerpaneel van de site: datasets beheren en importeren, ze naar het huidige formaat brengen, de publieke site aanpassen, functies installeren en het platform bijwerken. Geschreven voor iemand die dit paneel nog nooit heeft gezien en niet kan programmeren."
lang: nl
toc-class: compact
toc-title: "Inhoud"
cover-image: img-nl/shell-overview.png
---

# Hoe u deze handleiding leest {.unnumbered}

::: lead
Dit document legt uit **wat u allemaal kunt doen vanuit het beheerpaneel** van de site.
Het is geschreven voor iemand die **dit paneel nog nooit heeft gezien** en die **niet kan programmeren**: geen commando's, geen bestanden om te bewerken, alles gebeurt met de muis, in een browser.
:::

::: remember
**Twee regels om te onthouden voordat u begint**

1. **Er gaat niets verloren zolang u niet op [Opslaan]{.ui} hebt geklikt** (of op [Publiceren]{.ui}). U mag gerust overal klikken om rond te kijken. Enige uitzonderingen, telkens aangegeven: het oogje voor de zichtbaarheid van een dataset, het toevoegen van een afbeelding aan de galerij en de data-updates werken meteen.
2. **Het paneel wijzigt nooit de pixels van uw beelden.** De waarden van het oorspronkelijke niveau (native) blijven voxel voor voxel bewaard. Het paneel past namen, teksten, kleuren en zichtbaarheid aan; het kan ook **afgeleide bestanden toevoegen of opnieuw opbouwen** (import, data-updates, galerij), altijd op uw verzoek.
:::

## Het paneel in vier groepen

Het linkermenu ordent de 17 tabbladen in **vier groepen**, afhankelijk van wat u aan het doen bent. Deze handleiding volgt dezelfde volgorde.

| Groep | Tabbladen | Hoofdstukken |
|---|---|---|
| **Aan de slag** | Inloggen, rondleiding door het paneel | 1 – 2 |
| **Gegevens** | Datasets · Importeren · Data-updates · Soorten data · Statistieken, opslag en integriteit | 3 – 7 |
| **Publieke site** | Identiteit · Vormgeving · Pagina's · Pagina’s importeren / exporteren · Juridisch | 8 – 11 |
| **Extensies** | Plug-ins (de lijst, daarna de weergave *Marketplace*) | 12 – 13 |
| **Systeem** | Updates (en de pagina *Versienotities*) · Verwerkingsketen · Beveiliging · Documentatie | 14 – 17 |
| **Bijlagen** | Eerste installatie · Als er iets misgaat · Woordenlijst | A – C |

## Hoe u deze handleiding gebruikt

:::: cards
::: card
#### 🚀 Ik ben net begonnen
Hoofdstukken **1 en 2**, daarna **bijlage B** (“Als er iets misgaat”). Tien minuten is genoeg.
:::
::: card
#### 📦 Ik heb nieuwe data
Hoofdstuk **4** (Importeren), daarna **3** (Datasets) om ze een naam te geven en openbaar te maken.
:::
::: card
#### 🛠 Ik onderhoud de site
Hoofdstukken **5**, **7** en **12 tot 14**: data-updates, opslag en integriteit, plug-ins, versie van het platform.
:::
::::

De woorden tussen blauwe haken, zoals [Opslaan]{.ui}, zijn **de exacte teksten die op het scherm staan**. De genummerde rode cirkels op de schermafbeeldingen verwijzen naar de tabel direct eronder. Alle schermafbeeldingen tonen een demodataset.

# 1. Inloggen op het paneel

::: chapter-intro
- Het paneel is **nergens gelinkt** vanaf de publieke site: u typt het adres zelf in.
- Een gebruikersnaam, een wachtwoord, en u hebt **8 uur** sessie.
- Na te veel mislukte pogingen laat het paneel u **15 minuten wachten**.
:::

## 1.1. Het adres

Het beheerpaneel is **niet** bereikbaar via een link op de publieke site: er staat bewust geen knop “Beheer” op de zichtbare pagina's, en het paneel vraagt zoekmachines om het niet te indexeren.

Om er te komen moet u **het adres met de hand intypen** in de adresbalk van de browser:

```
https://<adres-van-de-site>/admpan.html
```

Vervang `<adres-van-de-site>` door het gebruikelijke adres van de site. Als de publieke site bijvoorbeeld `https://microscopy.example.be` is, dan staat het paneel op `https://microscopy.example.be/admpan.html`.

::: tip
Zet dit adres als bladwijzer in uw browser: dan hoeft u het niet te onthouden.
:::

## 1.2. De inloggegevens

::: note
**Toegangsgegevens**

- **Gebruikersnaam:** [ ]{.field-line}
- **Wachtwoord:** [ ]{.field-line}

*(Zelf in te vullen. Geef deze gegevens alleen door aan mensen die de site echt moeten beheren.)*
:::

In de pdf-versie van deze handleiding kunt u deze pagina afdrukken en met de hand invullen, of het bestand veilig bewaren.

## 1.3. Het inlogscherm

![Inlogscherm van het paneel (demodataset).](img-nl/login.png){.shot width=62%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | Uw **gebruikersnaam** (standaard `admin`). |
| 2 | Uw **wachtwoord**. |
| 3 | [Inloggen]{.ui} opent het paneel. De toets <kbd>Enter</kbd> doet hetzelfde. |
:::

Het is een echt formulier: de wachtwoordbeheerder van uw browser (Chrome, Firefox…) kan **de gebruikersnaam en het wachtwoord** onthouden en invullen.

Mislukt het inloggen, dan verschijnt boven de velden een bericht. Het zegt **waarom**:

| Bericht | Wat het betekent |
|---|---|
| “Onjuiste inloggegevens.” | De gebruikersnaam of het wachtwoord is fout. |
| “Te veel pogingen. Probeer het over N min opnieuw.” of “Te veel pogingen. Probeer het later opnieuw.” | Te veel recente mislukte pogingen: wacht even (§1.4). |
| “De server is niet bereikbaar. Controleer de verbinding en probeer het opnieuw.” | De server antwoordde niet: netwerk onderbroken, of server gestopt. |
| “De server kon de aanmelding niet verwerken (HTTP {status}). Probeer het opnieuw of controleer de serverlogboeken.” | Een storing van de server, geen fout wachtwoord. Het HTTP-nummer helpt de hoster. |
| “Aanmelden is niet beschikbaar: de server kan de pogingen niet registreren. Controleer de rechten van de map api/.” | De server kan zijn teller van pogingen niet wegschrijven: een probleem met rechten (hoofdstuk 16). |

Een juist wachtwoord helpt dus niets zolang het bericht niet “Onjuiste inloggegevens.” is: los eerst het netwerk- of serverprobleem op.

## 1.4. Herhaalde pogingen en duur van de sessie

::: warning
**Het paneel beschermt zich tegen herhaalde pogingen.** Elke mislukte poging wordt geteld **vóór** de controle van het wachtwoord, per adres: na **10 mislukte pogingen in 15 minuten** is de toegang **15 minuten** geblokkeerd (“Te veel pogingen. Probeer het over N min opnieuw.”, in de taal van het paneel; hetzelfde bericht geldt voor het wijzigen van het wachtwoord, het goedkeuren van een plug-in en de installatie vanuit de marketplace). Een algemene grens van 200 pogingen per 15 minuten beschermt de site bovendien tegen een aanval vanaf meerdere adressen.
:::

- Een verkeerde gebruikersnaam kost **evenveel tijd** als een verkeerd wachtwoord: niemand kan raden welke accounts bestaan.
- De sessie duurt **8 uur**, daarna moet u opnieuw inloggen. Ze eindigt ook bij elke wijziging van het wachtwoord.
- Op een Python-server eindigen **alle** sessies ook wanneer het wachtwoordbestand op de server wordt vervangen of gewist, of wanneer de hoster `python dev_server.py --set-password` uitvoert. Een wijziging in het tabblad Beveiliging houdt uw sessie in stand en sluit de andere.
- Het sessietoken is **niet** leesbaar voor de pagina's van de site; het verdwijnt bij het uitloggen.

::: tech
Achter een “reverse proxy” moet de server het adres van de proxy kennen (optie `--trusted-proxy`, variabele `LUMEN_TRUSTED_PROXIES` of bestand `api/trusted-proxies.json`). Anders lijken alle bezoekers op de proxy en delen ze dezelfde teller voor pogingen. Dit is een hostinginstelling: vraag het aan de persoon die de server beheert.
:::

::: warning
**Het wachtwoord staat nergens op de server.** Het wordt omgezet in een onomkeerbare vingerafdruk (zie hoofdstuk 16). Niemand, ook de hoster niet, kan het terugvinden. **Als u het kwijt bent**, staat de enige oplossing in [bijlage B](#bijlage-b--als-er-iets-misgaat).
:::

# 2. De rondleiding

::: chapter-intro
- Een linkermenu in **4 groepen**, een balk bovenaan, een werkgebied.
- Een oranje stip waarschuwt u als **u niet-opgeslagen wijzigingen hebt**.
- <kbd>Ctrl</kbd> + <kbd>S</kbd> slaat het geopende tabblad op.
:::

Na het inloggen is het scherm verdeeld in drie zones die nooit veranderen: het **menu**, de **bovenbalk** en het **werkgebied** waar het gekozen tabblad verschijnt.

## 2.1. Het linkermenu

![Overzicht van het paneel: het menu in vier groepen, de bovenbalk.](img-nl/shell-overview.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | Groep **Gegevens**: Datasets, Importeren, Data-updates, Data-integriteit, Soorten data, Statistieken, Opslag (hoofdstuk 7). |
| 2 | Groep **Publieke site**: Identiteit, Vormgeving, Pagina's, Pagina’s importeren / exporteren, Juridisch. |
| 3 | Groep **Extensies**: Plug-ins. |
| 4 | Groep **Systeem**: Updates, Verwerkingsketen, Beveiliging, Documentatie. |
| 5 | **Kruimelpad**: “groep › tabblad” dat open is. |
| 6 | Lichte of donkere **thema** van het paneel (alleen uw eigen weergave). |
| 7 | **Taal** van het paneel: Frans, Engels, Spaans, Nederlands. |
| 8 | **Uitloggen.** |
| 9 | [Inklappen]{.ui}: klapt het menu in tot pictogrammen om ruimte te winnen (de keuze wordt onthouden). |
| 10 | [← Verkenner]{.ui}: opent de publieke site in een nieuw tabblad, handig om het effect van een wijziging te controleren. |
:::

De knop [Inklappen]{.ui} klapt het menu in tot alleen pictogrammen. Een **klein gekleurd stipje** verschijnt naast [Updates]{.ui} wanneer er een nieuwe versie van het platform bestaat. Een ander verschijnt naast [Importeren]{.ui} wanneer er een overdracht bezig is.

Op een telefoon wordt het menu een lade (knop [Menu]{.ui}). Het paneel is bedoeld voor een **breed scherm**, vooral de datasetbewerker.

::: note
**Smal venster (860 px breed of minder).** Het tabblad Datasets verbergt zijn voorbeeld. Zonder voorbeeld zijn [🧭 Oriëntatie bepalen]{.ui} en de standaardweergave uitgeschakeld, met deze herinnering: “Maak het venster breder om de voorvertoning te tonen: het referentiekader en de standaardweergave stel je in terwijl je naar het volume kijkt.”. De zijde van het monster en de asnamen blijven bewerkbaar. Maakt u het venster weer breder, dan komt het voorbeeld terug.
:::

## 2.2. De bovenbalk

![De bovenbalk met de stip “Niet-opgeslagen wijzigingen”.](img-nl/shell-topbar.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | Het **kruimelpad**: groep, dan tabblad. |
| 2 | De oranje stip **“Niet-opgeslagen wijzigingen”**. |
| 3 | Het **thema** van het paneel. |
| 4 | De **taal** van het paneel. |
| 5 | Uw **gebruikersnaam**. |
| 6 | **Uitloggen**. |
:::

## 2.3. Niet-opgeslagen wijzigingen

Zodra u iets wijzigt zonder op te slaan, verschijnt de oranje stip. Het is een **herinnering**, geen fout: zolang hij er staat, zijn uw wijzigingen alleen voor u zichtbaar.

- Hij wordt **per tabblad** berekend (Datasets, Soorten data, Identiteit, Vormgeving, Juridisch, Pagina's). Hij gaat niet meer branden alleen omdat u een dataset hebt **geopend**.
- Wisselt u van tabblad met wijzigingen in behandeling, dan verschijnt “Niet-opgeslagen wijzigingen. Doorgaan zonder op te slaan?”. Ja antwoorden **gooit de wijzigingen echt weg**. Nee antwoorden **laat u op het tabblad**, met de wijzigingen intact.
- <kbd>Ctrl</kbd> + <kbd>S</kbd> (<kbd>Cmd</kbd> + <kbd>S</kbd> op Mac) **slaat het zichtbare tabblad op**: Datasets, Soorten data, Identiteit, Vormgeving, Juridisch.

::: note
**Sessie verlopen terwijl u werkt?** Het paneel toont het inlogscherm weer met het bericht “Sessie verlopen: uw niet-opgeslagen wijzigingen blijven bewaard. Meld u opnieuw aan.”. De tabbladen blijven erachter staan: na het opnieuw inloggen vindt u uw werk terug.
:::

::: note
**Paneel geopend in twee browsertabbladen?** Logt u in het ene opnieuw in, dan houdt het andere een verlopen token. Een opslag die daarom wordt geweigerd, wordt **één keer vanzelf opnieuw geprobeerd** met een nieuw token. Volstaat dat niet: “Uw sessie is in een ander tabblad gewijzigd. Herlaad deze pagina en probeer het opnieuw.”. Herlaad en voer de wijziging opnieuw uit.
:::

Is er een **import bezig**, dan vragen uitloggen en links die het paneel verlaten om bevestiging (hoofdstuk 4). De tabbladen worden bij het eerste openen geladen: een eerste bezoek kan een fractie van een seconde duren.

- Een tabblad dat niet kan laden, toont bovenaan “Dit tabblad kon niet worden geladen. Herlaad de pagina.” en een knop [Opnieuw proberen]{.ui}, die het tabblad van voren af aan herlaadt.
- De **berichten** (onderaan het scherm) blijven 3 tot 8 seconden staan, afhankelijk van hun lengte, en verdwijnen niet zolang de muis erop staat. Een **foutmelding blijft staan** tot u haar sluit (kruisje ✕). Er zijn nooit meer dan vijf berichten tegelijk zichtbaar.

## 2.4. De tabbladen in één oogopslag

| Tabblad | Waarvoor | Frequentie |
|---|---|---|
| **Datasets** | Elke dataset een naam geven, beschrijven, oriënteren, tonen of verbergen | Vaak |
| **Importeren** | De door de verwerkingsketen gemaakte map versturen, vanuit de browser | Vaak |
| **Data-updates** | De gepubliceerde datasets naar het huidige gegevensformaat brengen | Af en toe |
| **Soorten data** | De publieke naam van de drie categorieën (3D, 2D, Live) | Zelden |
| **Statistieken** | Zien hoeveel de site wordt bezocht | Af en toe |
| **Opslag** | Zien hoeveel schijfruimte de installatie gebruikt, en waaruit | Af en toe |
| **Data-integriteit** | Controleren of elke dataset compleet is en het nieuwste formaat heeft (alleen lezen) | Af en toe |
| **Identiteit** | Naam van de site, vocabulaire, voettekst, menu | Zelden |
| **Vormgeving** | Kleuren, lettertype en hoeken van de publieke site | Zelden |
| **Pagina's** | De inhoud van de pagina's wijzigen (start, over…) | Vaak |
| **Pagina’s importeren / exporteren** | Pagina's tussen sites verplaatsen, meerdere versies per pagina bewaren | Af en toe |
| **Juridisch** | Juridische tekst | Zelden |
| **Plug-ins** | De functies van de viewer installeren, activeren, goedkeuren, bijwerken, verwijderen | Zelden |
| **Updates** | Het **platform**, de plug-ins en het pakket van de verwerkingsketen bijwerken | Af en toe |
| **Verwerkingsketen** | Het hulpmiddel downloaden dat nieuwe data voorbereidt | Zelden |
| **Beveiliging** | Wachtwoord en rechten | Zelden |
| **Documentatie** | De gepubliceerde gidsen lezen en downloaden | Af en toe |

::: warning
**Twee tabbladen beginnen met “Updates” of lijken erop, en ze doen niet hetzelfde.** [Data-updates]{.ui} (groep Gegevens) brengt het **formaat van de datasets** op niveau. [Updates]{.ui} (groep Systeem) werkt **de software** bij: platform, plug-ins, verwerkingspakket.
:::

# 3. Datasets — de gegevensverzamelingen

::: chapter-intro
- Dit is het tabblad dat u het vaakst opent: het **beschrijft** de datasets en beslist **welke openbaar zijn**.
- Drie kolommen: de **lijst**, het **voorbeeld** (de echte viewer), de **instellingen**.
- Een dataset komt binnen via het tabblad **Importeren** (of via FTP); hier maakt u hem presentabel.
:::

![Het tabblad Datasets met een geopende dataset (demodataset).](img-nl/tab-datasets.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | Het totale aantal datasets. |
| 2 | Het **zoekveld**: naam, stadium, specimen. |
| 3 | De **filters** per soort (zie §3.2). |
| 4 | De geselecteerde dataset in de lijst. |
| 5 | Het **voorbeeld**: de echte viewer, met de zijbalk van de kanalen. |
| 6 | De **instellingen** van de dataset (rechterkolom). |
:::

::: analogy
**Een bibliotheek en haar fiches.** De volumes zijn de boeken, door de verwerkingsketen op de planken gezet. Dit tabblad schrijft de boeken niet: het vult **de fiche** van elk boek in (leesbare titel, beschrijving, oriëntatie, omslagafbeelding) en beslist of het **in het publieke rek** staat of in het magazijn.
:::

## 3.1. Hoe komt een dataset hier terecht?

U **maakt** geen dataset aan vanuit het paneel. Er zijn twee wegen:

::: steps
1. De ruwe microscoopbeelden worden verwerkt door de **verwerkingsketen** (hoofdstuk 15).
2. De geproduceerde map wordt naar de server gestuurd: ofwel via het tabblad **Importeren** (slepen en neerzetten in de browser, hoofdstuk 4), ofwel via FTP naar `DATA_WEB` gekopieerd.
3. Hij **verschijnt meteen** in deze lijst: er hoeft niets opnieuw te worden gegenereerd, er hoeft op geen knop te worden geklikt.
:::

::: warning
Een dataset die **via Importeren is gepubliceerd**, komt **verborgen** voor de publieke verkenner aan. U moet hier komen, hem openen en [Zichtbaarheid]{.ui} aanzetten (of op het oogje van zijn rij klikken). Een dataset die via FTP is gekopieerd, is wel meteen zichtbaar.
:::

## 3.2. De linkerkolom: een dataset vinden

:::::: cols-wide-right
::::: col
![De lijst, met een verborgen dataset (de eerste).](img-nl/datasets-list.png){.shot width=100%}
:::::
::::: col
::: legend
| n | wat het is |
|-|----------------------|
| 1 | Het **aantal** datasets. |
| 2 | Het **zoekveld**: een stukje van een naam, de lijst filtert live; het kruisje wist. |
| 3 | De **filters**: [Alle]{.ui}, **één filter per soort data** ([3D]{.ui}, [2D]{.ui}, [Live]{.ui}), [Verborgen]{.ui} en [Import]{.ui}. |
| 4 | Het **stadium** van het embryo. |
| 5 | De badge **verborgen**: deze dataset is niet openbaar. |
| 6 | Het **oogje**: toont of verbergt de dataset **meteen**, zonder via [Opslaan]{.ui} te gaan. |
| 7 | Het **gekleurde puntje**: [Ingesteld]{.ui} (groen) of [Niet ingesteld]{.ui} (amber). |
:::
:::::
::::::

- De namen van de soortfilters zijn **die u zelf hebt gekozen** in het tabblad Soorten data (hoofdstuk 6). Er zijn **drie** soorten: celtracking is een laag van een *Live*-dataset, geen aparte soort.
- Het filter [Import]{.ui} toont de datasets waarvan de overdracht niet is gepubliceerd (§3.10).
- Het **gekleurde puntje is geen integriteitscontrole**: groen betekent dat de dataset al minstens één keer vanuit dit paneel is opgeslagen (of een miniatuur heeft); amber dat dit nog nooit is gebeurd.

::: note
Het oogje wijzigt de zichtbaarheid **meteen** (toast “Dataset verborgen in de verkenner.” of “Dataset zichtbaar in de verkenner.”). Het is de enige wijziging van een dataset die niet via [Opslaan]{.ui} loopt.
:::

::: warning
**Badge “⚠ Metadata onleesbaar”.** Het beschrijvingsbestand (`metadata.json`) van deze dataset is beschadigd, of wordt nog gekopieerd. De dataset blijft in de lijst staan, onder zijn mapnaam, maar een klik opent hem niet: een bericht zegt “Het beschrijvingsbestand van de dataset is beschadigd of wordt nog geüpload. Er is niets gewijzigd; probeer het zo opnieuw.”. Blijft de badge staan, dan moet het bestand op de server worden hersteld of opnieuw gekopieerd (bijvoorbeeld door de map opnieuw te importeren).
:::

Een lege lijst toont “Geen dataset gevonden.”. Kan de lijst niet worden geladen: “Kan de datasets niet laden. Controleer of PHP draait.” en een knop [Opnieuw proberen]{.ui}.

## 3.3. De middelste kolom: het voorbeeld

:::::: cols-wide-right
::::: col
![Het voorbeeld: de echte viewer in het paneel.](img-nl/datasets-preview.png){.shot width=100%}
:::::
::::: col
::: legend
| n | wat het is |
|-|----------------------|
| 1 | De **3D-viewer** (of 2D voor een foto), zoals een bezoeker hem ziet. |
| 2 | De naam van de dataset en zijn **afmetingen** (`X×Y×Z · n kanalen`, of `X×Y px`). |
| 3 | [📸 Voorbeeld opnieuw instellen]{.ui}: legt de huidige weergave vast als **miniatuur** van de dataset in de verkenner. |
:::
:::::
::::::

U kunt het volume laten draaien, de kleuren wijzigen, het contrast instellen: precies zoals een bezoeker. Het laden van een groot volume duurt enkele seconden (de data komen in kleine blokken binnen).

::: note
Alleen de plug-ins die **ingebed** mogen draaien (context “panel”) worden in het voorbeeld geladen: Presentation Mode, Download Center, Screenshot en enkele andere verschijnen er niet. **Dit is geen bug** (zie hoofdstuk 12).
:::

::: tip
**Voorbeeld opnieuw instellen**: oriënteer het volume zoals u het in de verkenner wilt laten verschijnen en klik dan. De knop toont achtereenvolgens “Vastleggen…” en “Opslaan…”; een toast bevestigt “Voorbeeld bijgewerkt ✓”. De knop werkt ook voor een **2D-foto**: kader hem in en klik.
:::

Is het voorbeeld nog niet klaar met laden, of reageert het niet binnen **8 seconden**, dan komt de knop vrij met “Het voorbeeld reageerde niet. Wacht tot het volledig geladen is en probeer het opnieuw.”. Mislukt het vastleggen: “Het voorbeeld kon niet worden vastgelegd. Probeer het opnieuw; blijft het mislukken, laad het voorbeeld dan opnieuw.”.

### Wat het voorbeeld bewaart, en wat het vergeet

Sommige instellingen in het voorbeeld worden **door het paneel opgepikt** en bewaard wanneer u op [Opslaan]{.ui} klikt:

- de **kanaalinstellingen**: naam, kleur, min / max / gamma, getoond of verborgen;
- de **helderheid** (belichting);
- de **oriëntatie** als u die aan het bepalen bent (§3.8).

Al de rest — cameraposisie, weergavemodus, kwaliteit, achtergrond, snijvlak — dient om te kijken en wordt **niet bewaard**.

### De renderkwaliteit van het voorbeeld

Het voorbeeld is de echte viewer. Het paneel **Renderkwaliteit** in de zijbalk bepaalt wat de bezoekers zien, en wat erin staat hangt af van het **formaat** van de dataset (zie hoofdstuk 5).

**Formaat 6** (alle nieuwe datasets): de lijst **Resolutie**, van fijn naar grof, met per niveau de grootte en het GPU-geheugen. Eronder staat het vakje **Snel laden**:

- **aan** (standaard): de resoluties laden uit de gecomprimeerde bricks in WebP-kwaliteit 30;
- **uit**: dezelfde resoluties uit de verliesvrije bricks: grotere downloads, pixel voor pixel exact.

Het vakje onthoudt uw keuze in deze browser. Een notitie zegt dat elk volume in WebP-kwaliteit 30 wordt getoond, en dat metingen het getoonde beeld lezen (de Q30-kopie zolang het vakje aan staat), terwijl exports altijd verliesvrij zijn op de resolutie die op het scherm staat.

**Formaat 5**: twee lijsten naast elkaar, **Resolutie** en **Kwaliteit**.

| Kwaliteit | Wat ze bewaart |
|---|---|
| **Max** | Elke voxel zoals gemeten, niets verloren. Voor figuren en exports. |
| **Extra** | Geen enkele voxel verschuift met meer dan 2 van de 256 grijswaarden. |
| **High** | Geen enkele voxel verschuift met meer dan 4 grijswaarden. |
| **Medium** | WebP-kwaliteit 80: lichter, met iets minder textuur en ruis. |
| **Low** | WebP-kwaliteit 50: het lichtst, met zichtbaar verlies van fijne details. |

Elke cel toont de downloadgrootte. De **kleur** van een resolutie zegt of de kaart het niveau aankan (het GPU-geheugen van dat niveau, dat voor elke kwaliteit gelijk is omdat de kaart de uitgepakte voxels krijgt):

- **groen**: minder dan 75 % van het budget;
- **oranje**: tussen 75 % en 100 %;
- **rood**: boven het budget. De viewer toont dan het eerstvolgende grovere niveau, en de regel “Getoond op …” zegt welk niveau dat is.

Met de knop [Hoe kiezen?]{.ui} opent een venster “Resolutie en kwaliteit kiezen”: alle combinaties met hun grootte, downloadtijd en GPU-geheugen, de betekenis van elke kwaliteit, en de aanbeveling van het paneel: de fijnste resolutie in groen, in kwaliteit Extra; voor een meting of een figuur: Max op Native. De tijden gelden tegen de gemeten downloadsnelheid, of tegen 5, 20 of 100 Mb/s.

**Datasets van formaat 1 tot 4** hebben het gewone menu: 256×256, 512×512, 1024×1024 en Native.

::: note
**Er is geen keuze meer voor het GPU-geheugen, de GPU-compressie, het detail bij inzoomen of het verliesvrij laden in rust.** Het paneel leidt het geheugen en de compressie af van de kaart, en een eerder handmatig gekozen waarde wordt bij het laden gewist. De gekozen kwaliteit is de getoonde kwaliteit, en het hele volume blijft geladen. Zie hieronder.
:::

**Het GPU-geheugen wordt automatisch vastgesteld.**

- De viewer herkent de grafische kaart aan de naam die de browser meldt, en zoekt haar geheugen op in een tabel van modellen van NVIDIA, AMD en Intel Arc.
- Het budget is **60 %** van dat geheugen, nooit meer dan het geheugen min **2 GiB** (de rest blijft voor de browser en de pagina), met een plafond van **16 GiB** en een ondergrens van **1 GiB**.
- Een kaart die niet in de tabel staat, krijgt een schatting op basis van haar type (geïntegreerd, aparte kaart, software).
- De **GPU-compressie** staat op automatisch: elk volume met bricks wordt gecomprimeerd zodra de kaart dat ondersteunt.

::: tech
De formule staat in `SVRManager.vramBudget` (`js/core/svr-manager.js`): `min(16 GiB, max(1 GiB, min(0,6 × geheugen, geheugen − 2 GiB)))`. Elk verlies van de WebGL-context in de afgelopen week halveert het budget (ondergrens 256 MiB).
:::

**Het beeld tijdens het draaien.**

- **Niet grover tijdens het slepen.** Het beeld blijft even scherp terwijl u draait als in rust. Het verandert niet meer wanneer u de muis loslaat.
- **De modus Fluorescentie (Imaris-achtig) reageert direct.** In deze modus passen helderheid, contrast, gamma en het aan- of uitzetten van kanalen onmiddellijk aan: het volume wordt dan niet opnieuw doorlopen. Dat gebeurt wel wanneer de camera, de stand, het uitknipvlak of de data veranderen.

## 3.4. De rechterkolom: de instellingen

:::::: cols-wide-right
::::: col
![Bovenaan de rechterkolom: zichtbaarheid en identificatie.](img-nl/datasets-config-top.png){.shot width=100%}
:::::
::::: col
::: legend
| n | wat het is |
|-|----------------------|
| 1 | [💾 Opslaan]{.ui} (<kbd>Ctrl</kbd> + <kbd>S</kbd>): slaat het formulier op. |
| 2 | [↺ Herstellen]{.ui}: maakt uw niet-opgeslagen wijzigingen ongedaan. |
| 3 | **Zichtbaarheid**: de schakelaar werkt **meteen**. |
| 4 | **Weergavenaam**: de naam die bezoekers zien. |
| 5 | **Stadium** (en **Embryo**, ernaast): de filterlabels. |
| 6 | **Beschrijving**: vrije tekst van de publieke fiche. |
| 7 | **Bronmap** (en **Afmetingen**): grijs, niet te wijzigen. |
:::
:::::
::::::

Kop van de kolom: de naam van de dataset en daaronder “soort · id” (bijvoorbeeld “3D · 3d/Embryo-E105-Em3-Pecam1”).

**Zichtbaarheid** — een label [Zichtbaar]{.ui} (“Zichtbaar in de publieke verkenner.”) of [Verborgen]{.ui} (“Niet zichtbaar in de publieke verkenner.”). Een verborgen dataset blijft op de server en blijft bereikbaar via zijn exacte adres, maar verschijnt niet meer in de lijsten. Handig tijdens een controle, of voor een nog niet gepubliceerd artikel.

**Identificatie**

- **Weergavenaam** — vervangt de technische mapnaam. Maakt u het veld **leeg**, dan blijft de oude naam behouden.
- **Stadium** en **Embryo** (het label neemt het woord uit uw Terminologie over) — vooraf ingevuld op basis van de mapnaam; corrigeer als de herkenning fout zat. Het numerieke stadium wordt bij het opslaan herberekend.
- **Beschrijving** — wat een collega helpt: kleuringen, omstandigheden, bijzonderheden.
- **Bronmap** en **Afmetingen** — uit de bestanden gelezen. Voor een volume: “X × Y × Z px · n kanaal/kanalen”; voor een foto: “X × Y px · 0,xxx µm/px” of “niet gekalibreerd”.

::: tech
[Opslaan]{.ui} **voegt** het formulier **samen** met `metadata.json` (atomisch schrijven, onder een slot). De **soort** en de **id** van een dataset worden nooit vanuit het paneel gewijzigd. Resultaat: toast “Dataset opgeslagen ✓” of “Fout bij het opslaan.”.

Twee weigeringen beschermen uw gegevens:

- u hebt zojuist op een andere dataset geklikt en die is nog niet geladen: “De dataset wordt nog geladen, probeer het zo opnieuw op te slaan.” (opslaan, verwijderen en het vastleggen van een miniatuur wachten; de server weigert ook een formulier dat niet voor de juiste dataset bedoeld is);
- de dataset is intussen verwijderd (bijvoorbeeld vanuit een ander tabblad): “Deze dataset bestaat niet meer. De lijst is vernieuwd.”. Zijn map wordt **niet** opnieuw aangemaakt.
:::

Een onjuist opgebouwde dataset wordt **geweigerd** in plaats van scheef geladen: toast “Onjuist opgebouwde dataset, laden geweigerd (reden)”, met een van deze redenen: leeg antwoord, identificatie ontbreekt, ongeldig type, afmetingen ontbreken of ongeldige afmetingen, kanalen ontbreken, afbeeldingsblok ontbreekt of ongeldig afbeeldingsblok.

## 3.5. De afbeeldingengalerij

Met een galerij kunt u aan een dataset **geannoteerde opnames, schema's en figuren** koppelen. Ze verschijnen in de viewer, rechtsonder, als miniaturen die bij een klik groter worden.

:::::: cols-wide-right
::::: col
![De sectie “Afbeeldingengalerij” met drie demo-afbeeldingen.](img-nl/datasets-gallery.png){.shot width=100%}
:::::
::::: col
::: legend
| n | wat het is |
|-|----------------------|
| 1 | De **dropzone**: sleep afbeeldingen hierheen, of klik om te bladeren. |
| 2 | Het **bijschrift** (optioneel, 400 tekens). |
| 3 | ↑ ↓: de afbeelding in de weergavevolgorde **verplaatsen**. |
| 4 | 🗑: de afbeelding **verwijderen** (bevestiging, dan “Afbeelding verwijderd ✓”). |
| 5 | Formaten: PNG, JPEG, WebP, GIF — max. 8 MB. |
:::
:::::
::::::

- **Maximaal 40 afbeeldingen** per dataset (“Maximaal 40 afbeeldingen per dataset.”).
- De **bytes worden meteen verstuurd** bij het toevoegen. De **volgorde** en de **bijschriften** worden bewaard door [Opslaan]{.ui}.
- Tijdens het versturen van meerdere afbeeldingen **stopt het openen van een andere dataset de resterende verzendingen**: “Er is een andere dataset geopend: {count} afbeelding(en) niet verzonden.”. Ga terug naar de dataset en voeg ze opnieuw toe.
- Het formaat wordt herkend aan de **werkelijke inhoud** van het bestand, nooit aan de naam. De grens van 8 MB volgt de limiet van de server als die lager is.
- De miniaturen (320 px) worden door de server gemaakt zodat de lijst licht blijft.
- Een dataset die **als vervanger opnieuw wordt geïmporteerd, behoudt zijn galerij** (hoofdstuk 4).
- Bij een niet-gepubliceerde import is de zone uitgeschakeld: “Publiceer de import voordat u er afbeeldingen aan koppelt.”.

Mogelijke fouten: ““X”: niet-ondersteund formaat (PNG, JPEG, WebP, GIF).”, ““X” is groter dan 8 MB.”, “Kan “X” niet uploaden: …”, “Kan de afbeelding niet verwijderen.”.

## 3.6. Fysieke kalibratie, weergave en zichtbaar tijdbereik

:::::: cols-wide-right
::::: col
![Het midden van de kolom: kalibratie, belichting, begin van de oriëntatie.](img-nl/datasets-config-bottom.png){.shot width=100%}
:::::
::::: col
::: legend
| n | wat het is |
|-|----------------------|
| 1 | **Voxel X / Y / Z**: de werkelijke grootte van een voxel, in µm. |
| 2 | **Zichtbaarheid (belichting)**: de helderheid bij het openen. |
| 3 | **Zijde van het monster** (§3.8). |
| 4 | [🧭 Oriëntatie bepalen]{.ui} (§3.8). |
:::
:::::
::::::

**Fysieke kalibratie — het belangrijkste veld.** De drie waarden `Voxel X / Y / Z` (stappen van 0,001) geven de werkelijke grootte van een punt van het beeld, in micrometer. **Alle metingen van de bezoekers hangen ervan af**: afstandsmeting, schaalbalk, getoonde afmetingen.

::: warning
Deze waarden worden uit het microscoopbestand gelezen en zijn normaal juist. **Wijzig ze alleen als u een precieze reden hebt om ze onjuist te vinden**: een foute waarde vervalst alle gepubliceerde metingen, zonder enige waarschuwing. Een **leeg** veld behoudt de oude waarde. Een waarde die nul, negatief of geen getal is, wordt **geweigerd**: het veld wordt rood, er wordt niets opgeslagen en een bericht zegt “De voxelgrootte moet een positief getal zijn.”.
:::

`Voxel Z` is vaak veel groter dan X en Y (bijvoorbeeld `0,52 / 0,52 / 3,40`): dat is normaal, de afstand tussen twee doorsneden is groter dan de resolutie in het vlak.

**Weergave-instellingen** — de schuifregelaar **Zichtbaarheid (belichting)** (van 0,20× tot 5,00×) stelt de helderheid bij het openen in; hij volgt die van het voorbeeld. Lijkt een dataset te donker, verhoog hem dan: bezoekers kunnen hem altijd nog bijstellen.

Deze twee secties zijn **verborgen bij een 2D-foto** (§3.9).

### Zichtbaar tijdbereik (Live-reeksen)

Bij een **Live**-dataset (een tijdreeks) verschijnt tussen [Weergave-instellingen]{.ui} en [3D-oriëntatie]{.ui} een sectie [Zichtbaar tijdbereik]{.ui}. Ze kiest **het eerste en het laatste tijdpunt dat een bezoeker kan bereiken**: de tijdlijn van de viewer loopt dan alleen nog tussen die twee. Handig om het nog wazige begin van een opname te verbergen, of een oninteressant einde.

![De sectie “Zichtbaar tijdbereik” van een Live-reeks, met een bereik beperkt tot de beelden 1 → 2.](img-nl/datasets-time-range.png){.shot width=95%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | Het **spoor**: de hele opname; de verlichte band is het zichtbare bereik. |
| 2 | De **twee handvatten**: begin en einde van het bereik. |
| 3 | De velden [Eerste zichtbare beeld]{.ui} en [Laatste zichtbare beeld]{.ui}. |
| 4 | De **samenvattingsregel**: “Beelden {start} → {end} · {count} van {total} tijdpunten zichtbaar”. |
| 5 | [Toon de hele reeks]{.ui}: wist het bereik (alleen zichtbaar als er een bereik is ingesteld). |
| 6 | Het **voorbeeld**, dat het beeld van het verplaatste handvat toont. |
:::

::: steps
1. Open de Live-reeks in de lijst.
2. Sleep een handvat. Of klik op het kale spoor: het dichtstbijzijnde handvat springt daarheen. Met het toetsenbord, op een handvat: pijltjes ±1 beeld, <kbd>Pg. omhoog</kbd> / <kbd>Pg. omlaag</kbd> ±10, <kbd>Home</kbd> = eerste beeld, <kbd>End</kbd> = laatste. U kunt de nummers ook in de twee velden typen.
3. Kijk naar het voorbeeld: het **springt naar het beeld** van het handvat dat u verplaatst.
4. Klik op [Opslaan]{.ui}.
:::

- De handvatten kruisen elkaar niet: een bereik van **één enkel beeld** is toegestaan, een omgekeerd bereik niet.
- Een bereik dat de hele reeks beslaat, wordt niet opgeslagen: de samenvattingsregel zegt dan “De hele reeks is zichtbaar ({total} tijdpunten)”.

::: warning
**De beeldnummers beginnen bij 0**: een reeks van 4 beelden loopt van 0 tot 3. Dat zijn de nummers die de teller van de viewer toont.
:::

**Wat het bereik verandert, en wat het nooit verandert.**

- Het verandert **alleen de tijdlijn van de viewer**: de bezoeker kan een beeld buiten het bereik niet afspelen, niet doorlopen en niet via een link openen (een gedeelde link komt uit op het dichtstbijzijnde zichtbare beeld).
- Het snijdt **niets** af: de bricks, de downloads (`.ims`, archief `_web.zip`) en de exports behouden de hele reeks.
- Het voorbeeld van het paneel toont altijd de hele reeks.

- Het bereik **overleeft een nieuwe verwerking** door de verwerkingsketen en een **nieuwe import** van dezelfde dataset: het hoort bij de velden die u zelf hebt ingevuld.
- Het TIFF-bestand en de MIP-beelden in de downloadmap van een reeks tonen het **eerste zichtbare beeld** (beeld 0 zonder bereik). Een TIFF die al is opgebouwd op een inmiddels verborgen beeld, wordt opnieuw gemaakt de eerstvolgende keer dat de downloadbestanden worden opgebouwd (hoofdstuk 15).

## 3.7. De kanalen instellen

Een volume bevat meerdere **kanalen**, één per fluorescente kleuring. Hier beslist u hoe ze er **standaard** uitzien. De instellingen doet u in de **zijbalk van het voorbeeld** en ze worden bewaard door [Opslaan]{.ui}.

![De kanaalinstellingen in de zijbalk van het voorbeeld.](img-nl/datasets-channels.png){.shot width=70%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | Het **selectievakje**: kanaal getoond of verborgen bij het openen. |
| 2 | De **naam** van het kanaal: klik en typ om te hernoemen. |
| 3 | De weergave**kleur**. |
| 4 | De **samenvatting** van de instellingen (min–max, gamma, dekking). |
| 5 | Het **gedetailleerde paneel**: histogram en schuifregelaars, via de punthaak. |
:::

- **De naam.** De kanalen komen binnen als “Canal 1”, “Canal 2”… Vervang ze door de werkelijke kleuring: `DAPI`, `GFP`, `Pecam1`.
- **De kleur.** Sommige worden op basis van de naam toegekend: `DAPI` wordt blauw, `GFP` groen, `Pecam1` magenta. Anders gelden reservekleuren: groen, magenta, blauw, rood.
- **Getoond of verborgen.** Vink een weinig informatief kanaal uit (leeg, autofluorescentie): het blijft beschikbaar, maar de bezoeker ziet het eerst niet.
- **Min / max / gamma.** Het histogram toont de verdeling van de intensiteiten; de handvatten stellen de lage drempel, de hoge drempel en de gamma in. [Auto]{.ui}, [Zacht]{.ui}, [Contrast]{.ui} bieden kant-en-klare instellingen, [Herstellen]{.ui} keert terug naar het begin.
- **Kanaal solo** is een schakelaar: een tweede druk herstelt de vorige weergave.

::: warning
**Deze instellingen zijn cosmetisch, niet destructief.** Ze wijzigen de *weergave*, nooit de data. Vergeet [Opslaan]{.ui} niet: zonder gaan de kanaalinstellingen verloren als u van dataset wisselt.
:::

## 3.8. De oriëntatie van het specimen

De sectie **3D-oriëntatie** heeft vier instellingen, van boven naar beneden: de **zijde van het monster**, het **referentiekader**, de **getoonde assen** en de **standaardweergave**.

![De sectie 3D-oriëntatie met de assengizmo in het voorbeeld.](img-nl/datasets-orientation.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | **Zijde van het monster**: twee keuzerondjes. |
| 2 | [🧭 Oriëntatie bepalen]{.ui}: plaatst de assengizmo in het voorbeeld. |
| 3 | **Getoonde assen**: aanvinken, verbergen, hernoemen. |
| 4 | **Standaardweergave**: de openingspositie van de dataset. |
| 5 | [📌 Huidige weergave gebruiken]{.ui}: legt de stand van het voorbeeld vast. |
:::

### Zijde van het monster

Twee keuzes: “Rechtop — het bestand toont het monster van bovenaf” (standaard) of “Ondersteboven — het bestand toont het van onderaf (omgekeerd weergegeven)”.

::: tip
Een uit Imaris geëxporteerde confocale stapel staat **meestal ondersteboven**. Kies de zijde die lijkt op het monster **gezien van boven de microscoop**.
:::

Zodra u een keuze aanvinkt, **gaat het voorbeeld plat liggen** (animatie van ongeveer een seconde), met de als *bovenkant* gekozen zijde naar u toe: dat zal de Z-Stack Browser tonen.

![Het voorbeeld na het kiezen van “Ondersteboven”.](img-nl/datasets-sample-side.png){.shot width=88%}

De zijde wordt gebruikt door de beginweergave, de knop om de weergave te herstellen, de “3d”-weergave en de Z-Stack Browser. Ze **wijzigt noch het referentiekader noch de standaardweergave**.

### Referentiekader en assen

De knop [🧭 Oriëntatie bepalen]{.ui} (die [❌ Oriëntatie annuleren]{.ui} wordt) dient om aan te geven waar voor, boven en rechts van het specimen liggen. Hij vertrekt van de reeds opgeslagen uitlijning. Drie gekleurde assen verschijnen op het volume in het voorbeeld (zie de figuur hierboven).

| As | Kleur | Getoond |
|---|---|---|
| **Rood 1 / Rood 2** | rood | R1 / R2 |
| **Groen 1 / Groen 2** | groen | G1 / G2 |
| **Blauw 1 / Blauw 2** | blauw | B1 / B2 |

De assen **leggen geen enkele nomenclatuur op**: vink in de lijst **Getoonde assen** een as uit om hem te verbergen, of hernoem hem (12 tekens, bijvoorbeeld “anterieur”, “dorsaal”). De wijzigingen zijn live te zien in het voorbeeld.

**Zo gaat het:**

::: steps
1. Klik op [🧭 Oriëntatie bepalen]{.ui} (status: “Lijn het specimen uit op de assen (klik daarna op Opslaan)…”).
2. Draai het volume tot het specimen op de assen is uitgelijnd.
3. Klik op [💾 Opslaan]{.ui}. De status wordt “Oriëntatie ingesteld ✓”.
:::

[❌ Oriëntatie annuleren]{.ui} sluit af zonder iets te wijzigen. Zonder oriëntatie: “(Geen oriëntatie ingesteld)”.

::: note
Bij stap 3 vraagt het paneel eerst de oriëntatie aan het voorbeeld. Antwoordt het voorbeeld niet op tijd (volume nog niet getoond), dan wordt **niets opgeslagen**, blijven de assen staan en zegt een bericht “De voorvertoning gaf de oriëntatie niet terug. Wacht tot het volume getoond wordt en sla daarna opnieuw op.”.
:::

### Standaardweergave

De lijst **Standaardweergave** kiest hoe de dataset **opent**: “Geen — ruwe oriëntatie van het volume”, of een van de zes voorinstellingen “naar de camera, boven” die **uw asnamen** overnemen (bijvoorbeeld “Rood 1 naar de camera, Groen 1 boven”), of “Aangepast (vastgelegde weergave)”.

De knop [📌 Huidige weergave gebruiken]{.ui} legt de stand vast die u in het voorbeeld hebt gemaakt (toast “Standaardweergave ingesteld — sla op om die toe te passen.”). Met een standaardweergave opent de dataset **meteen in die stand, zonder de assen te tonen**.

Een standaardweergave kiezen **terwijl** u de oriëntatie bepaalt, wordt geweigerd: “Rond eerst het instellen van de oriëntatie af (Opslaan) en kies daarna de standaardweergave.”. Is de oriëntatie opgeslagen, dan houdt het voorbeeld er meteen rekening mee: de weergave die u daarna vastlegt, steunt op het nieuwe referentiekader.

::: note
De oriëntatie-instellingen hangen af van de plug-in **Orientation Axes** (hoofdstuk 12): ontbreekt die, dan meldt het paneel dat (“De plug-in “Orientation Axes” reageert niet — installeer die om een standaardweergave in te stellen.”). De weergave wordt bewaard als een *anatomische* stand: het referentiekader later verfijnen maakt haar niet ongeldig.
:::

::: warning
Een dataset waarvan de zijde onder versie 1.55.7 van het platform is omgeschakeld, heeft een vertekend referentiekader: **bepaal zijn oriëntatie opnieuw**.
:::

## 3.9. De 2D-foto's

Een dataset van het soort **2D** is **een gekalibreerde foto** van een stereomicroscoop. Het voorbeeld opent de 2D-pagina; de rechterkolom past zich aan.

![Een geopende 2D-foto: geen voxelkalibratie, afmetingen in px en µm/px.](img-nl/datasets-2d.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | Het **2D-voorbeeld**: foto, schaalbalk, paneel “Specimen”. |
| 2 | **Afmetingen**: “X × Y px · 0,xxx µm/px” (of “niet gekalibreerd”). |
:::

- **Fysieke kalibratie** en **Weergave-instellingen** zijn **afwezig**.
- De sectie heet **Oriëntatie**: rotatie en spiegeling (plug-in Orientation 2D), geen assen of standaardweergave.
- Geen kanalen: er wordt er bij het opslaan geen gemaakt.

## 3.10. Datasets die nog worden geïmporteerd

Een dataset die wordt verstuurd, verschijnt **in deze lijst** (filter [Import]{.ui}), met een statuslabel in plaats van het oogje. Hem openen toont een **statusbanner** bovenaan de rechterkolom.

:::::: cols-wide-right
::::: col
![Een dataset “Bezig — bewerkbaar”.](img-nl/datasets-staging-banner.png){.shot width=100%}
:::::
::::: col
::: legend
| n | wat het is |
|-|----------------------|
| 1 | De **statusbanner** (pictogram, status, hulpzin). |
| 2 | **Zichtbaarheid**: grijs, een import is nog niet openbaar. |
| 3 | De identificatievelden: **bewerkbaar** zodra de status “bewerkbaar” is. |
| 4 | [Opslaan]{.ui}. |
:::
:::::
::::::

| Status | Wat u kunt doen in het tabblad Datasets |
|---|---|
| **Bezig — niet bewerkbaar** | Niets: formulier vergrendeld, voorbeeld vervangen door een bericht. |
| **Bezig — bewerkbaar** | Alles bewerken **behalve** Zichtbaarheid en Galerij. |
| **Verzonden — klaar om te publiceren** | Idem. Publiceren doet u in het tabblad Importeren. |
| **Onderbroken** | Niets: formulier vergrendeld. |

De banner en het formulier **werken zichzelf bij** wanneer de status verandert. De knop [Bewerken]{.ui} van het tabblad Importeren opent hier meteen de juiste dataset.

Het **voorbeeld** laadt zodra de dataset bewerkbaar is, ook terwijl de rest nog binnenkomt. Tot dan toont het paneel een plaatsaanduiding in plaats van een foutmelding.

Publiceert u de import die hier open staat (vanuit het tabblad Importeren of de dock), dan heropent de bewerker hem meteen als gepubliceerde dataset. Verwijdert u hem, dan sluit de bewerker. In beide gevallen volgen niet-opgeslagen wijzigingen niet: de dock vraagt eerst “Niet-opgeslagen wijzigingen. Doorgaan zonder op te slaan?”. Sla op vóór u publiceert.

## 3.11. Als er geen dataset is geselecteerd

![Datasets, niets geselecteerd.](img-nl/tab-datasets-empty.png){.shot width=80%}

Dit is het beginscherm van het tabblad: “Geen dataset geselecteerd — Klik op een dataset in de lijst om die hier te bekijken.”. Om een dataset te verwijderen, zie § 3.12. Er is ook geen knop “catalogus opnieuw genereren”: de lijst wordt bij elke weergave opnieuw berekend.

## 3.12. Een dataset verwijderen

Een gepubliceerde dataset verwijderen **wist hem niet meteen**. Het prullenbakpictogram in zijn rij, met het label “Verwijderen (prullenbak, 60 dagen)”, verplaatst de map naar de **prullenbak**. De dataset verdwijnt uit de lijsten. De knop [Prullenbak]{.ui} van het tabblad, met een teller van de items, opent de prullenbak.

::: note
**De prullenbak bewaart elke verwijdering 60 dagen**, daarna wist hij ze definitief. Elk item toont de datum van verwijdering en het aantal resterende dagen. Per item kunt u:

- [Herstellen]{.ui}: zet hem terug. Bestaat er al een dataset met dezelfde naam, dan vraagt het paneel om een andere naam.
- [Definitief verwijderen]{.ui}: wist hem meteen, na bevestiging (“Dit kan niet ongedaan worden gemaakt.”).
- [Prullenbak legen]{.ui}: wist alle items, na bevestiging.
:::

<div class="pagebreak"></div>

Mislukt een herstel, dan blijft de dataset in de prullenbak en geeft een bericht de reden:

| Bericht | Wat te doen |
|---|---|
| “Herstellen mislukt: onvoldoende schijfruimte” | Maak ruimte vrij op de server en probeer opnieuw. |
| “Herstellen mislukt: de map wordt door een ander proces gebruikt (conversie bezig?)” | Wacht tot de conversie klaar is (hoofdstuk 5) en probeer opnieuw. |
| “Herstellen mislukt: dit item in de prullenbak is beschadigd” | Het item kan niet worden teruggezet: overleg met de hoster. |

::: tech
Staan de prullenbak en de data op **twee verschillende schijven**, dan **kopieert** een verwijdering of herstel de map eerst naar een verborgen map en zet haar daarna in één keer op haar plaats zodra de kopie compleet is. Op geen enkel moment zijn beide kopieën tegelijk onvolledig. Een onderbroken kopie wordt pas na 24 uur zonder schrijfactiviteit opgeruimd.
:::

::: tip
Een dataset **die nog wordt geïmporteerd** heeft geen prullenbakpictogram: verwijder hem in plaats daarvan via het tabblad [Importeren]{.ui} (hoofdstuk 4), met de knop [Verwijderen]{.ui}.
:::

# 4. Importeren — data versturen vanuit de browser

::: chapter-intro
- U **sleept de map** die de verwerkingsketen heeft gemaakt: geen FTP meer nodig.
- De overdracht wordt **hervat** waar ze stopte en **byte voor byte gecontroleerd**.
- Niets is openbaar vóór u op [Publiceren]{.ui} klikt (en daarna op het oogje, in Datasets).
:::

::: analogy
**Een traceerbaar pakket, afgeleverd in een afhaalkluis.** Uw bestanden reizen door een privézone van de server, niet bereikbaar via een URL. Bij aankomst **weegt en controleert** de server het pakket. Daarna beslist alleen u om het **in het rek te zetten** (Publiceren) en voor het publiek te **openen** (het oogje).
:::

## 4.1. Het lege tabblad

![Het tabblad Importeren, vóór er iets is neergezet.](img-nl/import-empty.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | [Vernieuwen]{.ui}: leest de wachtende imports aan serverzijde opnieuw. |
| 2 | De **dropzone**: sleep er een map in (of klik ergens binnenin). |
| 3 | [Map kiezen]{.ui}: de mapkiezer van de browser. |
| 4 | De **veiligheidsbanner**: privézone, validatie vóór publicatie, alleen verwachte bestanden. |
:::

U kunt **de hele `DATA_WEB`** neerzetten, een map `3d` / `2d` / `live`, of **één enkele dataset**: het soort wordt gelezen uit de `metadata.json` van elke dataset, op elke diepte. U moet **de map van de dataset neerzetten, niet de inhoud ervan**: de mapnaam wordt de id.

::: tip
Een map die u **naast** de zone loslaat, wordt genegeerd: de browser verlaat de pagina niet en een lopende overdracht gaat niet verloren.
:::

## 4.2. Een overdracht bezig

![Twee toestanden van dezelfde overdracht: globale voortgang en kaart van de dataset.](img-nl/import-running.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | De **globale voortgang**: [Voortgang]{.ui}, [Overgedragen]{.ui}, [Snelheid]{.ui}, [Resterende tijd]{.ui}, en de balk. |
| 2 | [Pauze]{.ui} (wordt [Hervatten]{.ui}); ernaast [Stoppen]{.ui}. |
| 3 | De **kaart van een dataset**: naam, soort, bytes, aantal bestanden. |
| 4 | Het **statuslabel** (zie §4.3). |
| 5 | [Bewerken]{.ui}: opent de dataset in het tabblad Datasets, vóór het einde van de overdracht. |
| 6 | Het menu **“n bestand(en) genegeerd”**: wat in deze dataset is geweigerd. |
:::

- [Stoppen]{.ui} vraagt bevestiging: “Overdracht stoppen? Al verzonden bestanden blijven bewaard en de overdracht hervat zodra u de map opnieuw sleept.”.
- [Stoppen]{.ui} werkt ook terwijl het paneel de map **leest en voorbereidt**: de overdracht start daarna niet. Een [Pauze]{.ui} die u op dat moment vraagt, blijft bewaard en [Hervatten]{.ui} wordt aangeboden.
- [Opnieuw proberen]{.ui} verschijnt als er nog mislukte bestanden zijn. Het verstuurt geen dataset opnieuw die u intussen hebt verwijderd.
- Valt het netwerk weg: “Verbinding verbroken: de overdracht hervat vanzelf zodra het netwerk terug is.”.
- Een bestand dat u hebt **gewijzigd** (ook als het kleiner is geworden) en daarna opnieuw sleept, wordt opnieuw verstuurd en rondt normaal af. Een bestand dat om zijn inhoud is geweigerd, begint opnieuw van nul: corrigeer het, sleep de map opnieuw, en het wordt opnieuw verstuurd.
- De vermelding “al gepubliceerd” verschijnt als een gepubliceerde dataset dezelfde naam draagt.

## 4.3. De vijf toestanden van een import

| Status | Wat het betekent | Wat te doen |
|---|---|---|
| **Bezig — niet bewerkbaar** | De bestanden die nodig zijn om te openen zijn nog niet allemaal aangekomen (metadata, manifest, miniatuur, grofste niveau). | Wachten. |
| **Bezig — bewerkbaar** | “Te openen in lage resolutie: u kunt hem nu al hernoemen, de kanalen instellen en de preview kiezen terwijl de rest binnenkomt.” | [Bewerken]{.ui}, [Opslaan]{.ui}. |
| **Verzonden — klaar om te publiceren** | “Overdracht volledig en integriteit gecontroleerd. Publiceer hem om hem naar de gepubliceerde datasets te verplaatsen.” | [Bewerken]{.ui}, [Controleren]{.ui}, [Publiceren]{.ui}, [Verwijderen]{.ui}. |
| **Onderbroken** | “Sleep dezelfde map opnieuw om te hervatten waar de overdracht stopte.” | **Dezelfde map** opnieuw slepen. |
| **Gepubliceerd** | Verplaatst naar de gepubliceerde datasets, voor het publiek **verborgen** tot u hem inschakelt. | Naar Datasets gaan. |

::: warning
Een **onderbroken** import wordt niet eeuwig bewaard: de kaart toont “wordt gewist over {d}”, en na **7 dagen** zonder hervatting maakt de server de ruimte vrij. Een import “Verzonden — klaar om te publiceren” wordt daarentegen **nooit** automatisch gewist.
:::

::: why
**Waarom zo vroeg “bewerkbaar”?** De bestanden vertrekken in **stappen**: eerst `metadata.json`, het manifest en de miniatuur, dan het grofste niveau van elk kanaal, de tussenliggende niveaus, het native niveau, ten slotte `planes/`, `mips/` en `download/`. Na de eerste twee stappen is een dataset te openen en te bewerken, **minuten** na het begin van een overdracht die uren kan duren. De `metadata.json` die u bewerkt, wordt dan **vergrendeld**: de rest van de overdracht overschrijft hem niet. Een miniatuur die u zelf hebt vastgelegd ([📸 Voorbeeld opnieuw instellen]{.ui}) wordt op dezelfde manier vergrendeld: de map opnieuw slepen vervangt haar niet door die van de verwerkingsketen.
:::

## 4.4. Wanneer de overdracht klaar is

![Een dataset “Verzonden — klaar om te publiceren”.](img-nl/import-staged.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | De kaart van de dataset: 100 %, alle bestanden. |
| 2 | De status **Verzonden — klaar om te publiceren**. |
| 3 | [Bewerken]{.ui}: hernoemen, kanalen en oriëntatie instellen. |
| 4 | [Controleren]{.ui}: start de integriteitsvalidatie. |
| 5 | [Publiceren]{.ui}: verplaatst de dataset naar de gepubliceerde datasets. |
| 6 | [Verwijderen]{.ui}: wist de reeds verzonden bestanden. |
:::

**[Controleren]{.ui}** leest alles wat is aangekomen opnieuw en controleert of elke brick-index naar aanwezige pakketten verwijst. Toast “Dataset geldig ✓”, of “Validatie mislukt:” gevolgd door codes (bijvoorbeeld `missing_pack:…`: een pakket ontbreekt; `truncated_pack:…`: een pakket is afgekapt; `incomplete_files`; `stray_files`; `index_hash_mismatch`; `foreign_column:…`: een bestand van een kolom die het formaat van de dataset niet heeft).

**[Publiceren]{.ui}**: toast “Dataset gepubliceerd ✓ (verborgen in de verkenner — schakel hem in via het tabblad Datasets)”.

Een **tweede** klik op [Publiceren]{.ui} (dubbelklik, of twee tabbladen van het paneel) wordt door de server geweigerd: de zojuist gepubliceerde dataset wordt nooit vervangen door een halfleeg gebleven map. Een weigering verschijnt als “Publicatie geweigerd: {reason}”. Is de reden dat een gepubliceerde dataset al die naam draagt, dan stelt het paneel de vervangingsvraag hieronder.

::: warning
**Publiceren maakt de dataset niet openbaar.** Hij komt **verborgen** aan. Ga naar Datasets, open hem en zet [Zichtbaarheid]{.ui} aan.
:::

**Een reeds gepubliceerde dataset vervangen**: bestaat de naam al, dan vraagt het paneel “Er bestaat al een gepubliceerde dataset met deze naam. Vervangen? De afbeeldingengalerij en de velden die u invulde (naam, oriëntatie, bijschriften…) blijven behouden als de nieuwe import ze niet levert.”. Na de vervanging somt een toast op wat behouden bleef (de galerij, enz.). Let op: een `metadata.json` die door de verwerkingsketen is gemaakt, bevat altijd een naam; daarom wordt **de nieuwe naam** getoond. De oriëntatie, de galerij en het zichtbare tijdbereik (§3.6) worden wel overgenomen van de oude versie. Een wijziging die tijdens de vervanging in Datasets is opgeslagen, gaat niet verloren.

**[Verwijderen]{.ui}**: “De al verzonden bestanden van deze dataset definitief verwijderen?”, daarna “Import verwijderd.”. Beschikbaar in alle statussen behalve **Gepubliceerd**.

## 4.5. De genegeerde bestanden

![De geweigerde bestanden, met de reden.](img-nl/import-rejected.png){.shot width=88%}

Alleen de bestanden die de verwerkingsketen maakt worden aanvaard. **Al de rest wordt geweigerd nog voor er één byte is geschreven**: `.php`- en `.js`-bestanden, verborgen bestanden, opklimmende paden (`../`), bestanden buiten een datasetmap.

| Getoonde reden | Wat het betekent |
|---|---|
| bestandstype dat het platform niet verwacht | De verwerkingsketen schrijft dit soort bestand niet. |
| buiten een datasetmap (geen metadata.json) | Het bestand zit niet in een dataset. |
| pad geweigerd, ongeldige grootte | Onaanvaardbare naam of grootte. |
| item(s) onleesbaar bij het lezen van de map | Lokale rechten controleren. |

Het zijn **waarschuwingen**, geen blokkades: de rest van de import gaat door.

## 4.6. De zwevende dock

Zodra er een import te melden is, hangt rechtsonder een kleine **dock**, **in alle tabbladen**: u kunt elders werken terwijl het wordt verstuurd. Hij heeft drie formaten, die in de browser worden onthouden.

:::: cols
::: col
![De bel.](img-nl/import-dock-bubble.png){.shot width=70%}

| n | wat het is |
|-|----------------------|
| 1 | Voortgangsring en percentage. Een klik vergroot hem. |
:::
::: col
![De balk (standaardformaat).](img-nl/import-dock-bar.png){.shot width=88%}

| n | wat het is |
|-|----------------------|
| 1 | Punthaak: inklappen tot een bel. |
| 2–4 | Statustitel, balk, snelheid en resterende tijd. |
| 5 | [Details]{.ui}: opent het paneel. |
:::
::::

![Het paneel: één regel per dataset, met zijn knoppen.](img-nl/import-dock-panel.png){.shot width=70%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | Titel “Dataset-import”. |
| 2 | De globale voortgang. |
| 3 | Een **regel per dataset**: naam, status, balk, bytes, bestanden. |
| 4 | [Bewerken]{.ui}, [Publiceren]{.ui}, [Verwijderen]{.ui}. |
| 5 | Het tabblad Importeren openen, inklappen. |
:::

Statustitels van de dock: “Overdracht bezig”, “Overdracht gepauzeerd”, “Overdracht voltooid”, “Voltooid met {n} mislukte bestand(en)”, “Verbinding verbroken, hervat automatisch”, “Wachtende imports”…

## 4.7. Weggaan tijdens een overdracht

![Het bericht dat verschijnt als u probeert weg te gaan.](img-nl/import-exit-guard.png){.shot width=70%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | [Op deze pagina blijven]{.ui}: de overdracht gaat door. |
| 2 | [Pauzeren en verlaten]{.ui}: de overdracht wordt gepauzeerd, de verzonden bestanden blijven bewaard. |
:::

Dit bericht verschijnt wanneer u op **uitloggen** klikt of op een link die het paneel verlaat. Het tabblad sluiten of herladen roept het gebruikelijke dialoogvenster van de browser op; de overdracht wordt daarvoor gepauzeerd. Om te hervatten: **sleep dezelfde map opnieuw**.

## 4.8. Onder de motorkap

::: tech
- De overdracht draait in een **Web Worker**: de interface blijft vloeiend. Ruwe blokken van **8 MiB**, **4 blokken tegelijk**.
- Weigert de server een te groot blok (een PHP-host met strenge limieten, of een “proxy”-server ervoor, zoals nginx met zijn standaardlimiet van 1 MiB), dan wordt de blokgrootte verlaagd voor **de hele browsersessie**, zonder onder **256 KiB** te komen: “Blokgrootte verlaagd naar {n} — sleep de map opnieuw om te hervatten.”. De al opgeslagen bytes blijven bewaard; [Opnieuw proberen]{.ui} hervat.
- Elk blok draagt een **SHA-256-vingerafdruk** die **vóór** het schrijven wordt gecontroleerd. Een **serverjournaal** onthoudt de ontvangen blokken: dezelfde map opnieuw slepen hervat **tot op het blok nauwkeurig**; een al volledig bestand wordt niet opnieuw verstuurd.
- Het journaal is hetzelfde onder beide servers (Python of PHP): een import die onder de ene is begonnen, kan onder de andere hervat worden.
- Aanvaarde formaten: **formaten 2 tot 6** (`planes/`, `mips/`, bricks v3 en `index.bin`, de matrix van formaat 5 en 6 met zijn indexen per kolom en zijn snijkopieën `xy/`, `xz/`, `yz/`, `cuts/`, als laatste verzonden). Formaat 6 heeft de kolommen `ll` en `q30`; een kolom die het formaat van de boom niet heeft, wordt geweigerd.
:::

## 4.9. Als er iets misgaat

| Bericht | Wat te doen |
|---|---|
| Geen bestand gevonden in deze actie. | De map is leeg of onleesbaar: zet haar opnieuw neer. |
| Geen dataset gevonden: de map moet een metadata.json bevatten. | Zet de door de verwerkingsketen gemaakte map neer. |
| Sleep de MAP van de dataset, niet de inhoud ervan… | Sleep de bovenliggende map. |
| Datasetsoort niet gevonden… | `metadata.json` moet `"type"` declareren: `3d`, `2d` of `live`. |
| Imports vereisen een beveiligde verbinding (HTTPS of localhost). | Open het paneel via `https://`: de SHA-256-vingerafdrukken vereisen dat. |
| Onvoldoende schijfruimte op de server ({needed} nodig, {free} vrij) | Maak ruimte vrij. De controle gebeurt **vóór** het versturen. |
| “X” is groter dan de server voor één bestand accepteert. | Limiet van de server, te bespreken met de hoster. |
| Sessie verlopen — meld u opnieuw aan en sleep de map nogmaals. | Log opnieuw in en sleep opnieuw. Het bericht komt pas na ongeveer 30 seconden vernieuwingspogingen (5 pogingen): een korte onderbreking toont het niet. |
| Publicatie geweigerd: {reason} | De server heeft de publicatie geweigerd (bijvoorbeeld een tweede klik op [Publiceren]{.ui}). Vernieuw de lijst; zie §4.4. |
| Mislukt bij {pad} ({reden}) / {n} bestand(en) konden niet worden verzonden. | [Opnieuw proberen]{.ui}, of sleep de map opnieuw. |
| De server reageert niet… / De overdrachtsmotor kon niet starten. | Controleer de verbinding, herlaad de pagina, sleep opnieuw. |
| Alles is al verzonden — niets over te dragen. | Informatie: de dataset is al volledig. |

# 5. Data-updates — het formaat van de datasets

::: chapter-intro
- Een gepubliceerde dataset heeft een **formaat** (1 tot 6). Het huidige formaat is **6**.
- Dit tabblad brengt ze **ter plekke** op niveau, zoals een software-update.
- U kiest **wie het werk doet**: deze browser of de server. Niets is verplicht.
- Een dataset kan ook **op de achtergrond** worden omgezet, met de pagina dicht (§5.11).
:::

::: analogy
**De verhuizing van een bibliotheek naar nieuwe rekken.** De boeken (uw pixels) veranderen niet; er komen **indexen** en **beter geordende planken** bij zodat ze sneller tevoorschijn komen. Wordt de verhuizing onderbroken, dan gaat u verder bij de doos waar u was gebleven.
:::

## 5.1. Waarom en voor wie

Elke volumedataset (`3d`, `live`) heeft een **gegevensformaat** (`formatVersion`, afwezig = formaat 1). De huidige versie is **formaat 6**. Een dataset die de verwerkingsketen **0.23.0** of nieuwer maakt, is al in formaat 6 en heeft geen stap nodig. Een oudere dataset krijgt de ontbrekende stappen, in volgorde: een dataset in formaat 4 krijgt **4 → 5** en **5 → 6**, een dataset in formaat 5 alleen **5 → 6**. De **2D-foto's** worden nooit geraakt.

::: note
**Data-updates zijn niet nodig om de site te laten werken.** De viewer leest altijd de formaten 1 tot 6; de Studio valt terug op de bricks als `planes/` ontbreekt. Ze **versnellen** bepaalde bewerkingen van de Studio en **verbeteren** de weergavekwaliteit.
:::

## 5.2. De vijf stappen

Ze volgen elkaar in volgorde op: een dataset in formaat 1 krijgt ze alle vijf.

| Stap | Titel op het scherm | Wat ze aanmaakt | Wat het oplevert |
|---|---|---|---|
| **1 → 2** | Kopie per vlak van het native niveau (snelle XY-sneden in de Studio) | `planes/`: één bestand per z-vlak, verliesloze PNG-tegels van 512² (≈ 1,3× het native niveau in schijfruimte). De bricks worden niet aangeraakt. | Een native XY-snede leest **één vlak** in plaats van een laag van 64 vlakken: tientallen keren minder bytes, resultaat pixelidentiek. |
| **2 → 3** | Maximumprojecties van elke brick-laag (snelle z-stackfiguren over de hele stapel) | `mips/`: één maximumprojectie per laag van 64 vlakken. | Een z-stackfiguur over de hele stapel leest ~3 pakketten in plaats van ongeveer 150. |
| **3 → 4** | Brick-piramide v3: ook in Z gehalveerd, rand van één voxel, binaire index | **Bouwt** `bricks/` **opnieuw op**: bricks van 66³ met rand, ook in Z gehalveerde niveaus, `index.bin`. | Naadloze filtering tussen de bricks, lichtere atlassen voor 1 tot 2 kanalen. |
| **4 → 5** | Matrix resolutie × compressie: niveaus op 256·2ᵏ met alle coupes, vijf compressies, snelle sneden | **Bouwt** `bricks/` **opnieuw op**: niveaus van 4096, 2048… 256 voxels breed die alle coupes behouden; elk in vijf compressies (Max, Extra, High, Medium, Low); kopieën voor XY-, XZ / YZ- en schuine sneden. | De bezoeker kiest zijn vakje in een **kwaliteitstabel**; lichtere downloads; snelle native sneden in alle richtingen; metingen en exports altijd verliesvrij. |
| **5 → 6** | Eén weergavekwaliteit: WebP Q30 op elk niveau, verliesvrij bewaard voor exports en downloads | **Voegt ter plaatse** per niveau de kolom `q30` toe (`index/q30.bin` en de q30-pakketten, naast de verliesvrije kolom `ll`), de grofste niveaus eerst. Daarna verwijdert hij de kolommen `b2`, `b4`, `q80` en `q50`. | Elk volume wordt in WebP-kwaliteit 30 getoond: lichter en sneller. Metingen en exports lezen de verliesvrije gegevens op de gekozen resolutie. |

::: warning
**Stappen 3 → 4 en 4 → 5 bouwen de boom `bricks/` opnieuw op.** Het **native niveau blijft voxel voor voxel behouden**; de grovere niveaus worden herberekend. De oude boom wordt verwijderd **nadat** de versie is omgezet, behalve als het vakje [Vorige versie bewaren]{.ui} is aangevinkt (hij blijft dan ernaast staan als `bricks.previous/`, om te vergelijken met het hulpmiddel *Chunk debug*; hij neemt de ruimte van de bricks een tweede keer in, verwijder hem na de vergelijking). Bewaar bij kostbare data een reservekopie, zoals bij elke bewerking op bestanden.
:::

::: warning
**Stap 5 → 6 gebeurt ter plaatse**: de bestaande bricks blijven staan, er komt per niveau een kolom WebP Q30 bij, en de vier kolommen `b2`, `b4`, `q80` en `q50` worden daarna verwijderd. [Vorige versie bewaren]{.ui} geldt daarom **niet** voor deze stap.
:::

::: tech
De stap 5 → 6 heet `m006-q30` (`dataset_migrations.py`, `js/migrations/m006-q30.js`, en de PHP-tweeling in `api/_migrations_lib.php`). Hij draait op de Python-server en in de browser; op een PHP-host alleen in de browser.
:::

::: note
**Formaat 5 neemt veel meer schijfruimte in**: het bewaart hetzelfde volume meerdere keren. Bij de demodataset worden 9 MB bricks ongeveer 80 MB. Formaat 6 bewaart er twee per niveau: de stap 5 → 6 verwijdert vier kolommen en voegt er één toe. Het paneel weigert te starten als het resultaat niet past (§ 5.9).
:::

## 5.3. Overzicht van het tabblad

### De scan bij het openen

Bij het openen van het tabblad, en bij elke klik op [Vernieuwen]{.ui}, leest het paneel de datasets **in kleine groepen na elkaar** en toont het hoever het is.

![De scan bezig: de balk loopt op, de lijsten vullen zich eronder.](img-nl/tab-dataupdates-scan.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | De kaart **Datasets scannen** en zijn teller: gelezen / gevonden, percentage. |
| 2 | [Stoppen]{.ui}: beëindigt de scan meteen. |
| 3 | De **voortgangsbalk**. |
| 4 | “Nu bezig met …”: de dataset die wordt gelezen (“+ n meer” wanneer ze in groep worden gelezen). |
| 5 | De voorlopige telling: “n bij te werken”, “n up-to-date”, “n te controleren”. |
| 6 | De lijst **Bij te werken datasets**, die zich gaandeweg vult. |
:::

- Een rij die al gelezen is, is **meteen bruikbaar**: u hoeft het einde niet af te wachten om op [Bijwerken]{.ui} te klikken.
- [Alles bijwerken]{.ui}, [Vernieuwen]{.ui} en de **snelheidstest** wachten tot de scan klaar is (onder de snelheidstest: “Beschikbaar zodra de scan klaar is.”).
- Aan het einde krimpt de kaart tot één regel: “34 datasets gelezen in 6 s”, met de eindtelling.
- Komt u terug in het tabblad terwijl er een conversie loopt, dan wordt de scan niet opnieuw gestart.

::: warning
**Een gestopte scan heeft niet alles gelezen.** Na [Stoppen]{.ui}, een verlopen sessie of een hoster die niet meer antwoordt, zegt de kaart “Scan gestopt na 12 van 34 datasets. Vernieuw om de rest te lezen.”. [Alles bijwerken]{.ui} blijft dan grijs. Een onleesbare dataset wordt bij naam genoemd: “Een dataset kon niet worden gelezen (…). Vernieuw om het opnieuw te proberen.”.
:::

### De drie lijsten

| Lijst | Wat erin staat |
|---|---|
| **Bij te werken datasets** | Die met minstens één stap te doen, of een herstel. |
| **Te controleren (n)** | Die met een **probleem** en niets om te converteren, met de reden in gewone taal. |
| **Up-to-date (n)** | Die met het nieuwste formaat (inklapbaar blok, open tijdens de scan). |

De mogelijke redenen in **Te controleren**:

| Bericht | Wat te doen |
|---|---|
| de dataset heeft geen brick-manifest | Importeer hem opnieuw (hoofdstuk 4). |
| het brick-manifest van de dataset is ongeldig · de brickbestanden van de dataset zijn inconsistent | Start **Data-integriteit** (§7.3) voor het detail; importeer opnieuw, of herstel een back-up. |
| de map van deze dataset verwijst buiten de gegevensmap | De map is een koppeling: zet de echte map op zijn plaats. |
| deze dataset kon niet worden gelezen | [Vernieuwen]{.ui}; houdt het aan, kijk dan in het serverlogboek. |

### Tijdens een conversie

![Het tabblad tijdens een conversie: de ene dataset op deze browser, de andere op de server.](img-nl/dupd-running.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | [Pauzeren]{.ui} (of [Hervatten]{.ui}); ernaast [Vernieuwen]{.ui} en [Alles bijwerken]{.ui}. |
| 2 | De **strook met de twee wachtrijen**: een label per uitvoerder, met zijn status. |
| 3 | De **kaart van een dataset**: naam, soort, “formaat 4 → 6”, geschatte eenheden en grootte, genummerde **stappen**. |
| 4 | De **uitvoerderskiezer**: [Deze browser]{.ui} of [De server]{.ui}. |
| 5 | Het **voortgangsgebied**: “stap i van n”, balk, percentage, voltooide eenheden, **resterende tijd**, eenheden per minuut. De balk begint bij **0 %** en telt alleen de eenheden met gegevens mee; de andere staan apart: “N zonder gegevens, al klaar”. |
| 6 | Het kruisje: **annuleren**: “De voortgang van deze update verwijderen? De dataset blijft zoals hij was.” |
:::

Van boven naar beneden: de kop met zijn knoppen, de regel van de scan, de kaart **Bij te werken datasets** (met het vak voor de achtergrond, §5.11, en de lijsten), de kaart **Snelheidstest**, en twee blokken: **Gegevensformaten** en **Geschiedenis**.

[Alles bijwerken]{.ui} verwerkt alle datasets die klaar zijn, één per uitvoerder tegelijk. Het laat die **In een ander tabblad** staan (§5.7) en die welke aan de **achtergrond** zijn toevertrouwd (§5.11).

Alles bijgewerkt: “Alle datasets hebben het nieuwste formaat.”. Geen gepubliceerd volume: “Geen gepubliceerde volumedataset.”.

## 5.4. Deze browser of de server?

Twee “uitvoerders” kunnen het werk doen:

| Uitvoerder | Wie rekent | Wat nodig is |
|---|---|---|
| **Deze browser** | Uw browser downloadt de bricks, zet ze opnieuw samen (Web Workers) en stuurt het resultaat **eenheid voor eenheid** terug. | Een browser die kan comprimeren, PNG-tegels exact terug kan lezen en verliesloze WebP kan coderen; voor stap 5 → 6 ook verliesgevende WebP (kwaliteit 30). |
| **De server** | De server converteert zelf, via kleine verzoeken met een tijdslimiet. Geschikt voor gedeelde hosting. | WebP lezen en schrijven (GD van PHP of Pillow van Python): verliesloos vanaf stap 3 → 4, verliesgevend voor 4 → 5 en 5 → 6. Verder zlib, NumPy aan Python-kant, minstens 128 MiB per verzoek en 10 s uitvoertijd. |

- De keuze gebeurt **per dataset**, **vóór** het starten; ze is **tijdens de uitvoering vergrendeld** en tussen twee uitvoeringen te wijzigen.
- Een uitvoerder die het niet kan, is **grijs**, met een tooltip die zegt waarom (bijvoorbeeld “de server kan lossless WebP-afbeeldingen niet decoderen”).
- Elke uitvoerder heeft **zijn eigen wachtrij**: een dataset op de browser en een andere op de server worden **tegelijk** geconverteerd.
- Een stap die de gekozen uitvoerder niet kan, wordt aan de andere toevertrouwd. Kan geen van beide het: “geen uitvoerder” in het rood.
- Het label **★** markeert de uitvoerder die **het snelst was in de snelheidstest**.
- **Alles op:** [Deze browser]{.ui} / [De server]{.ui}, bovenaan de kaart, stelt alle datasets in één keer in.
- Beide schrijven in **hetzelfde journaal** aan serverzijde: u kunt van uitvoerder wisselen en hervatten.

::: tip
Staat op een gedeelde hosting de optie [De server]{.ui} op grijs, dan **werkt [Deze browser]{.ui} altijd**: hij doet het werk, de server bewaart alleen.
:::

::: note
**De stappen 4 → 5 en 5 → 6 op een PHP-host.** Sinds versie **1.101.0** voert een PHP-server **alle** stappen zelf uit. [Deze browser]{.ui} wordt voor deze twee stappen toch standaard voorgesteld, ook als de snelheidstest de server als winnaar geeft: de test zet een eenvoudig blok om en ziet dit verschil niet.
:::

| Op PHP, stappen 4 → 5 en 5 → 6 | Deze browser | De server |
|---|---|---|
| **Snelheid** | De snelste: meerdere werkers tegelijk | Eén eenheid tegelijk; ongeveer **3 tot 4 keer trager** dan een Python-server |
| **Pagina dicht** | De conversie pauzeert | Ze kan doorgaan **op de achtergrond** (§5.11) |
| **Wanneer kiezen** | U zit voor het scherm | Veel te converteren, 's nachts, of een bescheiden computer |

::: tech
Een eenheid van stap 4 → 5 kan ongeveer een minuut PHP vragen, meer dan een gedeelde hosting aan één verzoek toestaat. De server doet ze dus **in stukken** die één voor één worden bewaard: een afgebroken verzoek verliest alleen het stuk dat bezig was. Beide uitvoerders kunnen elkaar op dezelfde dataset aflossen. Op de demodataset E8 (een oud formaat 1) duurde stap 4 → 5 **339 eenheden en 4 minuten** in de browser.
:::

## 5.5. De snelheidstest

Eén knop: [Test starten (5 s)]{.ui} (daarna [Opnieuw]{.ui}). Gedurende 5 seconden (twee balken in een race, één per uitvoerder) zetten de browser **en** de server **tegelijk** hetzelfde synthetische blok om (een 64³-brick die met het platform wordt meegeleverd). **Er wordt geen dataset gelezen of gewijzigd.**

![Het resultaat: de snelste wordt de standaardkeuze.](img-nl/dupd-speedtest-result.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | De test [Opnieuw]{.ui} uitvoeren. |
| 2 | De score van **Deze browser**. |
| 3 | De badge **Snelste**. |
| 4 | Het **oordeel**: “De server is 1,2× sneller: deze wordt standaard voorgesteld voor elke dataset.” |
:::

Zijn beide even snel: “Beide uitvoerders zijn even snel: kies er een.”. Een onbruikbare kant toont **zijn reden** in plaats van een score. Het resultaat wordt in deze browser bewaard (“Getest op …”). De test is niet beschikbaar tijdens een update en tijdens de scan van de datasets.

## 5.6. Een update starten, stap voor stap

::: steps
1. (Optioneel) Start de **snelheidstest**.
2. Kies voor elke dataset de **uitvoerder** (de ★ wordt vanzelf voorgesteld).
3. Klik op [Bijwerken]{.ui}, of op [Alles bijwerken (n)]{.ui}.
4. **Houd het tabblad open** tot het einde: “Houd dit tabblad open: sluiten of verlaten pauzeert de updates.” Wilt u het kunnen sluiten, ga dan via de achtergrond (§5.11).
5. Een toast “{naam} bijgewerkt naar formaat {v}” bevestigt elke voltooide dataset.
:::

De hoofdknop heet [Herstellen]{.ui} als de dataset zegt up-to-date te zijn maar zijn structuur ontbreekt of ongeldig is (label “herstel”), [Hervatten]{.ui} als een taak gepauzeerd is, [Opnieuw proberen]{.ui} na een mislukking.

## 5.7. Tijdens de conversie

![Het tabblad Data-updates in rust: de scan is klaar, en per dataset het formaat, het aantal eenheden en de grootte.](img-nl/tab-dataupdates.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | Knop [Alles bijwerken (n)]{.ui}. |
| 2 | De regel van de **afgeronde scan** en zijn telling. |
| 3 | Vinkje [Vorige versie bewaren]{.ui}. |
| 4 | Datasetrij: formaat 5 → 6, aantal eenheden, grootte. |
| 5 | Keuze van de uitvoerder: [Deze browser]{.ui} / [De server]{.ui}. |
| 6 | [Op de achtergrond]{.ui} (§5.11) en [Bijwerken]{.ui}. |
:::

Getoonde statussen: **Wacht op zijn beurt** (“volgende op de server”), **Bezig**, **Pauzeren…**, **Gepauzeerd** (met de oorzaak: tabblad verlaten, pagina gesloten, sessie verlopen, server onbereikbaar), **Samenstellen** (“Vlakken samenstellen x/y”, “samenstellen en publiceren…”), **Mislukt** (met de oorzaak), en **In een ander tabblad** (zie hieronder).

- **[Pauzeren]{.ui}** pauzeert alle wachtrijen; **[Hervatten]{.ui}** gaat verder waar ze waren gebleven.
- **Het tabblad verlaten**: “Er loopt een update. Dit tabblad verlaten pauzeert hem (u kunt later hervatten). Verlaten?”. **Er gaat niets verloren**: dankzij het serverjournaal kunt u hervatten na een herlaadbeurt, een onderbreking of een wissel van uitvoerder.
- **De voortgang begint bij 0 %.** Eenheden zonder gegevens (de achtergrond rond het monster, gebieden van een kanaal zonder signaal) hoeven niets te rekenen. Ze staan vanaf het begin als klaar aangegeven (“n zonder gegevens, al klaar”) en tellen niet mee in het percentage.
- **De grootte blijft op de rij staan.** Terwijl de update loopt of gepauzeerd is, toont de rij de grootte van de dataset met wat er nog over is, bijvoorbeeld “163 MB (nog 84,3 MB)”.
- **Eén tabblad per dataset.** Een dataset wordt in één tabblad van de browser bijgewerkt. Een ander tabblad van dezelfde browser toont hem als **In een ander tabblad**, zonder knoppen: volg de update daar.
- **Gedeeld quotum.** Zodra meerdere tabbladen van deze browser datasets bijwerken, meldt het paneel: “{n} tabbladen van deze browser werken datasets bij: ze delen één verzoekquotum.”
- **Tot vier werkers.** Het tabblad gebruikt maximaal vier werkers: twee bij minder dan 8 GB geheugen, en nooit meer dan de helft van de processorkernen van de computer.
- **Grootte van een aanvraag op een PHP-host.** PHP weigert een aanvraag die groter is dan zijn limiet `post_max_size`. Het paneel kent die limiet en houdt zich eraan: een aanvraag is hooguit het kleinste van 32 MiB en de limiet minus 64 KiB, met een ondergrens van 1 MiB. Een grotere uitkomst van een eenheid gaat in stukken.

::: warning
**Start dezelfde update niet in meerdere tabbladen**, en herstart niet in een lus. In versie 1.59.1 leidde een stortvloed aan verzoeken ertoe dat een hoster het **adres van een operator blokkeerde**. Sinds 1.59.2 lopen **alle** verzoeken van het tabblad via een **regelaar** (maximaal 6 tegelijk; sinds 1.59.3 4 tot 6 per seconde, omdat elke eenheid al haar invoergegevens in één verzoek leest; hij vertraagt en pauzeert wanneer de host traag antwoordt of 429 / 503 teruggeeft). U kunt zien: “De host antwoordt traag: verzoeken worden vertraagd zodat hij dit adres niet blokkeert.” of “Verbinding verbroken — wachten op het netwerk, er gaat niets verloren.”. **Laat het gewoon gebeuren.**
:::

### Automatisch opnieuw starten na een mislukking

Mislukt een update door een tijdelijke oorzaak (een werker die vastloopt, een verbroken verbinding, een eenheid die even niet lukt), dan start het paneel hem **zelf opnieuw**, na een wachttijd van **10 s, 30 s, 1 min, 2 min en 5 min**. Elke herstart wordt gemeld: “{naam}: {fout} — herstart vanzelf over {s} s (poging {n})”, en komt in de geschiedenis.

- **Vijf herstarts op rij** zonder dat één nieuwe eenheid klaar is, en de zesde mislukking is definitief. Het paneel meldt “Update van {naam} mislukt: …”. Dan is het aan u: [Opnieuw proberen]{.ui}.
- De teller begint opnieuw zodra er weer een eenheid klaar is.
- Een **netwerkonderbreking** is geen definitieve mislukking: de update wacht en hervat zodra de verbinding terug is.
- Er is **geen** automatische herstart bij een verlopen sessie (u moet opnieuw inloggen), bij een eenheid die de server niet binnen zijn tijdslimiet kan converteren, bij een stap die geen enkele uitvoerder kan doen, en bij een geannuleerde update.

## 5.8. De onderste blokken

![De blokken “Gegevensformaten” en “Geschiedenis” uitgeklapt.](img-nl/dupd-folds.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | **Gegevensformaten**: het nieuwste formaat (6) en de lijst van de vijf updates (“1 → 2”… “5 → 6”). |
| 2 | **Geschiedenis**: de laatste bewerkingen (hoogstens 1000), onthouden in deze browser. |
| 3 | [Wissen]{.ui}: maakt de geschiedenis leeg. |
:::

Een geschiedenisregel toont “formaat {v} · {n} eenheden · {duur} · {uitvoerder}”, of de **reden van de mislukking**. Conversies op de achtergrond staan er niet in: ze staan in hun eigen vak (§5.11). De blokken blijven open of dicht staan terwijl het tabblad zichzelf bijwerkt.

## 5.9. Beveiligingen en fouten

- **Schijf**: het paneel weigert te starten als het resultaat niet past (“onvoldoende schijfruimte op de server (nodig / vrij)”).
- **Oorspronkelijke data**: nooit gewijzigd vóór de laatste omschakeling; de eindstap is **hervatbaar** en gebeurt onder hetzelfde slot als de datasetbewerker.
- **Intussen opnieuw verwerkte dataset**: “de dataset is opnieuw verwerkt sinds de update begon” → [Opnieuw proberen]{.ui} begint van nul. Een verwijderde dataset wordt **nooit opnieuw aangemaakt**.
- **Server te traag voor een eenheid** (gedeelde hosting): de stap schakelt vanzelf **over naar de browser** na twee dode verzoeken. Alleen verzoeken die de hoster heeft afgebroken (tijds- of geheugenlimiet) tellen mee; een gewone fout, die de server zelf heeft afgehandeld, telt niet.
- **Grootte van de verzendingen (PHP-hosting)**: een verzoek is nooit groter dan het kleinste van **32 MiB** en `post_max_size` − 64 KiB (minstens 1 MiB). Een groter resultaat wordt **in stukken** verstuurd en door de server weer samengevoegd; een samengestelde eenheid mag tot **256 MiB** wegen. Dat geldt ook voor de stappen 1 → 2 en 3 → 4 die in de browser worden uitgevoerd: een dataset in formaat 1 of 3 wordt zelfs met een kleine `post_max_size` geconverteerd.
- **Slot**: elke update werkt onder een vergrendelbestand in `uploads/migrations/`. Kan de server het niet nemen (schrijfrechten, of een **map** op de plaats van het bestand), dan wordt de stap geweigerd in plaats van zonder slot te draaien.
- **Onderbroken na de laatste omschakeling**: zodra het nieuwe formaat op zijn plaats staat, maakt [Opnieuw proberen]{.ui} het werk af, en het kruisje (annuleren) wordt geweigerd (“De taak kon niet worden verwijderd.”) zodat de geconverteerde boom nooit wordt gewist. Klik op [Opnieuw proberen]{.ui}.
- **Host die PHP-functies uitschakelt** (`link`, `chmod`, `set_time_limit`…): de conversie loopt sinds **1.101.3** tot het einde. Ontbreekt `link`, dan worden de verliesloze bestanden **gekopieerd** in plaats van gekoppeld: reken op iets meer ruimte tijdens stap 4 → 5.
- **Onderbroken omschakeling**: werd de server stilgelegd tijdens de laatste wissel van mappen, dan **blijft de dataset in de lijst staan** met [Hervatten]{.ui}; een klik maakt de wissel af.
- **Beschermd formaat**: een dataset opslaan in het tabblad Datasets verandert zijn formaat nooit meer. Een dataset die (vóór 1.100.1) per vergissing op zijn oude nummer is teruggezet, staat hier weer in de lijst; zijn update duurt maar **enkele seconden**, zonder iets opnieuw te converteren.

| Bericht | Wat te doen |
|---|---|
| Sessie verlopen — meld u opnieuw aan en hervat. | Log opnieuw in, [Hervatten]{.ui}. |
| Update van {naam} mislukt: … | Lees de oorzaak; [Opnieuw proberen]{.ui}, of wissel van uitvoerder. |
| Geen enkele uitvoerder kan alle stappen uitvoeren van: … | Probeer [Deze browser]{.ui}, of verwerk opnieuw met de verwerkingsketen. |
| Update van {naam} gestopt: de server kan een eenheid niet binnen zijn tijdslimiet converteren. | Start hem opnieuw in deze browser. |
| … De server kan het journaalbestand van deze update niet vergrendelen. Controleer de rechten van de map uploads/migrations. | Verwijder een eventuele map `uploads/migrations/<…>.lock`, of start **Beveiliging › [Rechten herstellen]{.ui}** (§16.3), en klik daarna op [Opnieuw proberen]{.ui}. |
| … een geconverteerde eenheid is groter dan het geheugen van de server toelaat; verhoog memory_limit in de PHP-instellingen | Vraag de hoster `memory_limit` te verhogen, of converteer in deze browser. |
| … een geconverteerde eenheid is groter dan wat de server in één verzoek aanneemt ({limit}); verhoog post_max_size in de PHP-instellingen | Vraag de hoster `post_max_size` te verhogen. |
| De taak kon niet worden verwijderd. | Meestal is de update al voorbij zijn laatste omschakeling: klik op [Opnieuw proberen]{.ui} om hem af te ronden. Controleer anders de verbinding en probeer opnieuw. |
| De updatestatus kon niet worden gelezen. | [Vernieuwen]{.ui}. |

## 5.10. Op een computer converteren en daarna importeren

Voor een zeer grote dataset, of een te trage host, kan de conversie **op een computer** met Python gebeuren (bijvoorbeeld de verwerkingswerkplek):

::: steps
1. Kopieer de map van de dataset (bijvoorbeeld `DATA_WEB/3d/<map>`) naar de computer, in een kopie van het platform.
2. Start `python tools/convert_dataset.py DATA_WEB/3d/<map>`. Dat brengt de dataset tot het nieuwste formaat (6). `--list` toont alleen de wachtende stappen; `--keep-previous` bewaart de oude boom; `--to 4` stopt eerder.
3. Een onderbroken conversie **gaat verder** waar ze stopte als u de opdracht opnieuw start.
4. Sleep de geconverteerde map naar het tabblad **Importeren** (hoofdstuk 4): het aanvaardt een dataset in formaat 5 of 6 en controleert hem volledig voordat u hem kunt publiceren.
:::

## 5.11. Op de achtergrond converteren, met de pagina dicht

::: tldr
- [Op de achtergrond]{.ui}, op de rij van een dataset, vertrouwt zijn hele conversie aan **de server** toe.
- Op een **Python-server** hoeft u niets in te stellen. Op een **PHP-hosting** is een **geplande taak** nodig.
- Het tabblad zegt of de pagina **dicht mag**, of nog niet.
:::

::: analogy
**Een nachtwaker.** Normaal zegt uw geopende pagina tegen de server “ga door”. Op de achtergrond komt om de paar minuten een nachtwaker langs, brengt het werk vooruit, noteert het uur van zijn ronde en gaat weer weg. Zonder nachtwaker wacht het werk.
:::

![Het vak van de achtergrond op een PHP-hosting, met een dataset onderweg.](img-nl/tab-dataupdates-background.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | De **toestand**: “Conversie op de achtergrond staat aan” of “Nog geen conversie op de achtergrond”. |
| 2 | De **laatste ronde**: “Een geplande taak kwam … geleden langs: …”. |
| 3 | Het blok **Omzetten zonder deze pagina open te houden**: de inrichting. |
| 4 | De **opdrachtregel** voor de cron van de hoster, met [Kopiëren]{.ui}. |
| 5 | [Adres aanmaken]{.ui}: het geheime adres voor een online cron-dienst. |
| 6 | Een dataset “Wordt op de achtergrond omgezet”, zijn voortgang en [Van de achtergrond halen]{.ui}. |
:::

### De taak instellen (PHP-hosting)

Eén van de twee methoden volstaat:

| Methode | Frequentie | Wat u doet |
|---|---|---|
| **De cron van de hoster** (in zijn configuratiescherm) | Elke **10 minuten** | Kopieer de getoonde opdracht, van het type `php "/…/api/migrations-cron.php"`. |
| **Een online cron-dienst** (bijvoorbeeld cron-job.org) | Elke **5 minuten** | Klik op [Adres aanmaken]{.ui}, kopieer het adres en geef het aan de dienst. |

::: tip
**Geef de voorkeur aan de cron van de hoster als die bestaat**: elke ronde werkt tot **9 minuten**. Een aanroep van het geheime adres werkt hooguit **25 seconden**.
:::

::: warning
**Het adres wordt maar één keer getoond**: kopieer het meteen. Wie het heeft, kan alleen de wachtende conversies laten doorgaan, niets anders. [Nieuw adres aanmaken]{.ui} vervangt het oude; [Adres vergeten]{.ui} verwijdert het.
:::

### Weten of de pagina dicht mag

PHP kan niet zeggen of een hoster geplande taken aanbiedt. Elke ronde laat daarom een **tijdgestempeld spoor** na, en het vak leest het:

| Wat het vak zegt | Mag de pagina dicht? |
|---|---|
| “Deze server zet de naar de achtergrond gestuurde datasets zelf om, of deze pagina nu open is of niet.” (Python-server) | **Ja.** |
| “Een geplande taak kwam … geleden langs: de naar de achtergrond gestuurde datasets gaan door als deze pagina gesloten is.” (een ronde in de **laatste 20 minuten**) | **Ja.** |
| “Er is op deze host nog geen geplande taak langsgekomen. …” | **Nog niet.** Stel de taak in. |
| “De laatste geplande taak kwam … geleden langs. …” | **Nee**: de taak is gestopt. Controleer hem bij de hoster of de cron-dienst. |

Zolang er geen taak langskomt, **wacht** een naar de achtergrond gestuurde dataset: “n dataset(s) wachten op de volgende geplande run.”.

### Een dataset versturen, hem terugnemen

::: steps
1. Vink eerst [Vorige versie bewaren]{.ui} aan als u hem wilt: de keuze wordt bij het versturen genomen.
2. Klik op [Op de achtergrond]{.ui} op de rij van de dataset: “{naam} wordt op de achtergrond omgezet.”.
3. Zijn status gaat van “Wacht op de achtergrond” naar “Wordt op de achtergrond omgezet”. Het tabblad, als het open is, ververst zich elke 30 seconden.
4. Aan het einde meldt het vak “op de achtergrond omgezet (formaat 6)”. De vermelding verdwijnt na **7 dagen**, of met het kruisje.
:::

- De datasets gaan **na elkaar**, met al hun stappen achter elkaar.
- De knop verschijnt alleen als de server **alle** stappen van de dataset kan, en als hij niet al in de pagina loopt.
- [Van de achtergrond halen]{.ui} geeft u de teugels terug. **Er gaat niets verloren**: [Hervatten]{.ui} gaat op dezelfde plek verder, in de pagina.

### Wanneer een ronde stopt

- Een fout stopt **alleen de betrokken dataset**; de andere gaan door.
- Breekt de hoster het werk af (geheugen, tijd), dan wordt de dataset bij de volgende ronde **één keer opnieuw** geprobeerd. Bij de tweede afbreking op rij wordt hij **opzij gezet** met zijn reden.
- [Opnieuw op de achtergrond]{.ui} zet hem weer in de wachtrij en houdt de al gedane eenheden.

| Getoonde reden | Wat te doen |
|---|---|
| de server had te weinig geheugen (op PHP: zijn memory_limit) | Vraag de hoster `memory_limit` te verhogen, of converteer in [Deze browser]{.ui}. |
| de server stopte het verzoek op zijn tijdslimiet (op PHP: max_execution_time) | Probeer opnieuw; anders verhoogt u die limiet, of gebruikt u [Deze browser]{.ui}. |
| de host beëindigde het serverproces zonder melding (een limiet van de hosting: geheugen, tijd) | Een limiet van de hosting: gebruik [Deze browser]{.ui}. |
| een onverwachte fout op de server | Open **Technische details** (hieronder). |

::: tip
**Technische details**, een ingeklapt blok onder het bericht, toont wat de server antwoordde. [Kopiëren]{.ui} zet die tekst op het klembord: stuur ze naar wie het platform onderhoudt. Er is geen SFTP en geen PHP-logboek voor nodig.
:::

# 6. Soorten data — de publieke naam van elke categorie

::: chapter-intro
- Het platform deelt elke dataset in bij een van **drie categorieën**: 3D, 2D, Live.
- U beslist over het **woord** dat het publiek voor elk ziet.
- U wijzigt **alleen getoonde namen**: nooit een map, een adres of een bestand.
:::

![Het tabblad Soorten data.](img-nl/tab-dataset-types.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | [Standaardnamen]{.ui}: maakt de velden leeg (daarna moet u nog [Opslaan]{.ui}). |
| 2 | [Opslaan]{.ui} (<kbd>Ctrl</kbd> + <kbd>S</kbd>), alleen actief als er een wijziging is. |
| 3 | De **technische id** van het soort (`3d`, `2d`, `live`): niet te wijzigen. |
| 4 | Het aantal gepubliceerde **datasets** van dit soort. |
| 5 | **Korte naam (meertalig)**: een regel per taal (EN, FR, ES, NL). |
| 6 | **Lange titel (startpagina)**: inklapbaar blok. |
:::

| Categorie | Wat ze bevat | Standaardnaam (Nederlands) |
|---|---|---|
| **3D** (`3d`) | Een vast volume: meerkanaals 3D-beeldstapel | 3D · “3D-beeldvorming” |
| **2D** (`2d`) | Een gekalibreerde stereomicroscoopfoto | 2D · “2D-beeldvorming” |
| **Live** (`live`) | Een 4D-tijdreeks, eventueel met de tracking van zijn cellen | Live · “Live beeldvorming” |

- **Korte naam** — labels, filters, lijsten. **Lange titel** — grote kaarten van de startpagina.
- **Laat een veld leeg om de standaardnaam te behouden**: het platform valt dan terug op zijn eigen vertaling, in de taal van de bezoeker.
- [Standaardnamen]{.ui} vraagt “De vertaalde standaardnamen voor alle soorten herstellen?”. Het **maakt** de velden **leeg**, het schrijft geen vaste tekst.
- Resultaat: toast “Namen van de soorten opgeslagen.” (of “Opslaan mislukt.”). Lukt het opslaan niet, dan toont de melding ook de HTTP-status en de foutcode van de server (bijvoorbeeld `HTTP 403`): geef die door aan de persoon die de server beheert.

::: note
**Wat dit tabblad niet wijzigt.** Niet de mappen van de server (`DATA_WEB/3d/`, `DATA_WEB/2d/`, `DATA_WEB/live/`), niet de adressen van de pagina's, niet de links die uw bezoekers al hebben opgeslagen, niets in de datasets. Het **maakt geen** categorie aan: de drie soorten zijn die welke de software kan tonen. Celtracking is **geen** soort: het is een laag van een Live-dataset.
:::

De paginavariabelen `{type3d}`, `{type2d}` en `{typeLive}` (hoofdstuk 10) nemen deze namen over. Het tabblad schrijft alleen het blok `datasetTypes` van de configuratie: het overschrijft niet wat u in Identiteit hebt gedaan. Het waarschuwt u als u het verlaat met wijzigingen.

# 7. Statistieken, opslag en integriteit — wie bekijkt wat, waar de ruimte heen gaat en of alles compleet is

::: chapter-intro
- Drie tabbladen uit de groep **Gegevens** om te **zien wat er gebeurt**: wie de site bezoekt, hoeveel schijfruimte de installatie gebruikt en of elke dataset compleet is.
- Ze **wijzigen niets**: ze lezen en tonen.
- De bezoekcijfers lopen door. De schijfruimte wordt tien minuten bewaard; de integriteit wordt gecontroleerd wanneer u de controle start.
:::

## 7.1. Wie bekijkt wat

![Het tabblad Statistieken.](img-nl/tab-stats.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | [Vernieuwen]{.ui}: laadt de cijfers opnieuw. |
| 2 | Drie **tellers**, opgeteld sinds de installatie. |
| 3 | De kleine curve van de **laatste 30 dagen**. |
| 4 | Het detail **per dataset**; klik op een kop (Dataset, Weergaven, Downl.) om te sorteren. |
:::

- **Bezoeken** — één per browsertabblad, op de eerste openbare pagina waarop de bezoeker binnenkomt, welke ook (startpagina, verkenner, viewer, 2D-pagina…); het beheerpaneel en een pagina die in een andere is ingesloten (een paneel van Vergelijken, de beheervoorvertoning, de pagina-editor) tellen niet mee. Een bezoeker die rechtstreeks op een dataset binnenkomt, telt dus één bezoek en één weergave.
- **Datasetweergaven** — keren dat een dataset (volume of 2D-foto) is geopend, één keer per tabblad: de meest veelzeggende indicator.
- **Downloads** — volledige downloads van een bestand uit de map `download/` van een dataset (het Download Center), op dezelfde manier geteld op een Python- of PHP-host; een gedeeltelijke hervatting wordt niet opnieuw geteld. Onder elk cijfer herinnert een regel van het tabblad aan de definitie.

De tabel “Per dataset” geeft weergaven, downloads en laatste raadpleging. Zonder gegevens: “Nog geen gebruiksgegevens.”. Een soort hernoemen verandert deze cijfers niet. Een verborgen dataset die weergaven heeft ontvangen, staat er onder zijn weergegeven naam, op een PHP-host net als op Python.

- **Eerste keer laden mislukt**: het tabblad toont “De statistieken konden niet worden geladen.” en een knop [Opnieuw proberen]{.ui}.
- **Vernieuwen mislukt** terwijl er cijfers worden getoond: ze blijven op het scherm staan en een foutmelding herhaalt dezelfde zin.

::: note
**Er worden geen persoonsgegevens verzameld.** Het zijn gewone tellers: geen trackingcookie, geen opgeslagen IP-adres, geen externe dienst. Er verlaat niets de server. De server beperkt bovendien de snelheid van de statistiekbakens.
:::

## 7.2. Opslag — waar de schijfruimte naartoe gaat

Dit tabblad beantwoordt één vraag: **waar gaat de schijfruimte naartoe?** Het wijzigt geen enkel bestand. De teksten volgen de taal van het paneel, zoals de andere tabbladen.

::: analogy
**Een opslagkast.** U ziet hoeveel van de kast vol is, hoeveel de gepubliceerde boeken innemen, hoeveel de dozen van de verhuizing innemen, en hoeveel er nog vrij is. Alleen die laatste ruimte kunt u echt gebruiken.
:::

### De vijf delen van de balk

![Het tabblad Opslag: de balk van het volume, de kaarten en de tabel per dataset.](img-nl/tab-storage.png){.shot width=75%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | Knop [Opnieuw berekenen]{.ui} |
| 2 | Capaciteitsbalk van het volume |
| 3 | Kaart **Totale capaciteit** |
| 4 | Kaart **Gepubliceerde gegevens** |
| 5 | Tabel **Per dataset** (kop en eerste rijen) |
:::

De bovenste kaart, **Volume van het platform**, toont het volume waarop de installatie staat: de **totale capaciteit**, de **bezette** ruimte en de **vrije** ruimte. Eronder verdeelt een balk de ruimte in vijf delen:

| Naam op het scherm | Wat het is |
|---|---|
| **Gepubliceerde gegevens** | De gepubliceerde datasets: bricks, planes, mips, downloads en miniaturen (map `DATA_WEB`). |
| **Imports & prullenbak** | Imports die nog binnenkomen of wachten, de prullenbak en de resten van data-updates (map `uploads`). |
| **Platform & code** | De programmabestanden: plug-ins, bibliotheken, scripts, vertalingen, configuratie en documentatie. |
| **Overig op het volume** | Wat op hetzelfde volume staat zonder bij de installatie te horen, bijvoorbeeld de bestanden van een andere dienst. |
| **Beschikbaar** | De werkelijk vrije ruimte van het volume. |

::: note
Het volume is dat van de installatie. Wordt het gedeeld met andere diensten, dan groepeert **Overig op het volume** hun ruimte. **Beschikbaar** is de echte vrije ruimte van het volume: een strenger quotum van de hoster verschijnt er niet in. Een bestand dat op twee plaatsen tegelijk staat (een harde koppeling) telt één keer, zoals op de schijf zelf.
:::

### De kaarten en de tabel “Per dataset”

- **Gepubliceerde gegevens**: het volume per soort data (3D, 2D, Live, en “Overige bestanden” voor de rest), met het aantal datasets. De namen zijn die u zelf hebt gekozen in Soorten data (hoofdstuk 6).
- **Imports & prullenbak**: de imports die nog binnenkomen (*Lopende imports*), de prullenbak (*Prullenbak (60 dagen)*), de migraties (*Datamigraties*), de importjournalen (*Importlogboeken*) en de rest, elk met het aantal bestanden.
- **Platform & code**: de programmamappen, zoals plug-ins, bibliotheken, scripts, vertalingen, configuratie, de documentatie en het pipelinepakket.
- **Per dataset** (de tabel): per dataset de grootte, het aantal bestanden, het aandeel en de vier grootste mappen (bijvoorbeeld `bricks`, `planes`). Van groot naar klein gesorteerd.

### Herberekenen

- Het meten van de mappen duurt enkele seconden. Het resultaat blijft **tien minuten** op de server bewaard: opnieuw openen is dan meteen klaar. De kop van de kaart zegt wanneer er gemeten is.
- **Beschikbaar** wordt elke keer dat u het tabblad opent opnieuw gelezen, zodat die waarde altijd actueel is.
- [Opnieuw berekenen]{.ui} dwingt een nieuwe meting af (“Opslag wordt gemeten…”).
- Mislukt de meting, dan toont het tabblad “De opslag kon niet worden gemeten.” en een knop [Opnieuw proberen]{.ui}.

### Als de schijf vol raakt

| Wat neemt ruimte in | Wat u kunt doen |
|---|---|
| Bewaarde vorige versies van bricks | Tabblad **Data-updates**, blok *Bewaarde vorige versies*, knop *Verwijderen* (hoofdstuk 5). |
| Een import die niet is gepubliceerd | Tabblad **Importeren**, knop [Verwijderen]{.ui} (hoofdstuk 4). Een gepubliceerde dataset wordt daarmee nooit gewist. |
| Verwijderde datasets | Ze blijven **60 dagen** in de prullenbak (`uploads/trash`). Daarna maakt de server de ruimte automatisch vrij. |

::: warning
Verwijder bestanden in `DATA_WEB` nooit met de hand zonder reservekopie. Gebruik de knoppen van het paneel: die weten wat bij elkaar hoort.
:::

::: tech
- De meting wordt gedaan door `api/admin.php?action=storage` (Python: `dev_server.py`): één doorloop van de installatie, elk bestand één keer ingedeeld, harde koppelingen één keer geteld.
- `refresh=1` dwingt een nieuwe meting af; de server bewaart de meting 600 seconden.
- Tests: `tests/test_storage_report.py` en `tests/test_storage_report_php.php`.
:::

## 7.3. Data-integriteit — controleren, zonder iets te wijzigen

Dit tabblad controleert **elke dataset**, gepubliceerd of nog in import, op wat ontbreekt, wat te veel is, en of hij in het **nieuwste formaat** staat.

::: analogy
**Een controleur die de dozen telt.** Hij vergelijkt de lijst op het etiket met wat er echt in de doos zit. Ontbreekt er iets, dan schrijft hij dat op; ligt er iets dat niet op de lijst staat, dan schrijft hij dat ook op. Hij opent de doos niet en legt niets om.
:::

### Wat er wordt gecontroleerd

| Vraag | Voorbeelden |
|---|---|
| Ontbreekt er iets? | `metadata.json`, de miniatuur, het manifest en de index, elk pakket dat het manifest noemt (met de juiste lengte), de galerijafbeeldingen die in `metadata.json` staan. |
| Is er iets teveel? | Losse of onderbroken bestanden, resten van een onderbroken update (`*.pre-swap`), galerijbestanden die niet in `metadata.json` staan, bestanden die een import nooit had gepland. |
| Is het formaat het nieuwste? | Een dataset die nog niet in formaat 6 staat, krijgt de bevinding dat de conversie in afwachting is. |
| Staat er een data-update halverwege? | Werkmappen van een gestopte update, een update die op de dataset werkt, een dataset die de data-updates niet kunnen lezen (`bricks/manifest.json` ontbreekt, of de map is een koppeling). |

::: note
Een import die **nog bezig is**, wordt gecontroleerd tot wat er is aangekomen. De bevinding “Import bezig — gecontroleerd tot wat ontvangen is.” zegt dat. Controleer opnieuw zodra de overdracht klaar is.
:::

### Het scherm

![Het tabblad Data-integriteit: de samenvatting en de tabel met de datasets.](img-nl/tab-integrity.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | Knop [Opnieuw uitvoeren]{.ui} |
| 2 | Vinkje “Alleen datasets met bevindingen” |
| 3 | Statuspil “1 bevinding(en)” (waarschuwing) |
| 4 | Knop [Opnieuw controleren]{.ui} (één dataset) |
| 5 | Het tijdstip van de controle: “Gecontroleerd om …” |
:::

- Bovenaan vier kaarten: **In orde**, **Waarschuwingen**, **Fouten** en **Nieuwste formaat**. De kaart zegt ook **wanneer** de controle plaatsvond: “Gecontroleerd om 14:32”.
- [Controle starten]{.ui} begint de controle van alle datasets. Daarna heet de knop [Opnieuw uitvoeren]{.ui}. De tabel vult zich naarmate de resultaten binnenkomen.
- Het vakje [Alleen datasets met bevindingen]{.ui} verbergt de datasets zonder bevinding.
- Per rij: de **status** (OK, of het aantal bevindingen), de **dataset** (met het label *import* bij een import), het **soort**, het **formaat**, en [Details]{.ui} met de bevindingen en hun oplossing.
- [Opnieuw controleren]{.ui} verschijnt alleen bij een waarschuwing of een fout. Hij controleert **die ene dataset** opnieuw en laat de rest van de tabel staan.

### De bevindingen en hoe u ze oplost

De teksten hieronder zijn die van het paneel.

| Bevinding | Oplossing |
|---|---|
| Een pack uit het manifest ontbreekt | Importeer de dataset opnieuw (alleen ontbrekende bestanden worden opnieuw verstuurd) of herstel ze uit een back-up. |
| Een pack is korter dan het manifest aangeeft | Het bestand is afgekapt: importeer de dataset opnieuw, alleen beschadigde bestanden worden opnieuw verstuurd. |
| Een brick-index komt niet overeen met zijn hash | Importeer de dataset opnieuw of herstel de indexbestanden uit een back-up. |
| Niet in het nieuwste formaat — conversie in afwachting | Open Data-updates en voer de openstaande conversie uit. |
| Een datastructuur ontbreekt of is ongeldig — herstel in afwachting | Open Data-updates: het herstel staat daar en draait als een conversie. |
| Galerijafbeeldingen uit metadata ontbreken | Datasets > bewerken > Galerij: verwijder de ontbrekende items of upload de afbeeldingen opnieuw. |
| Galeriebestanden die niet in metadata staan | Datasets > bewerken > Galerij: sla op om de lijst af te stemmen, of verwijder de overtollige bestanden. |
| Resten van een onderbroken update | Voer de conversie opnieuw uit via Data-updates; verwijder de *.pre-swap-resten pas als de dataset correct opent. |
| Een vorige bricks-boom wordt bewaard | Te verwijderen zodra de dataset in orde is: Data-updates > vorige versie verwijderen. |
| Bestanden nog niet volledig ontvangen | Open het tabblad Importeren en hervat deze import. |
| Bestanden die de import nooit gepland had | Verwijder deze bestanden uit de import, of annuleer de import en begin opnieuw. |
| Er bestaat al een gepubliceerde dataset met dezelfde naam | Publiceren zou de gepubliceerde dataset vervangen. Annuleer deze import als het een duplicaat is. |
| Bestanden in de databomen die geen import zou accepteren | Deze bestanden horen bij geen enkel formaat. Verwijder ze via SFTP als u ze niet bewust hebt toegevoegd. |
| Het importjournaal is verdwenen | Annuleer en importeer opnieuw. |

::: tip
Een bevinding is een **waarschuwing** of een **fout**. Begin met de fouten. Een waarschuwing over het formaat verdwijnt zodra de conversie is uitgevoerd en de dataset opnieuw is gecontroleerd.
:::

### De bevindingen die bij de data-updates horen

| Getoonde bevinding | Wat te doen |
|---|---|
| “Een data-update is gestopt voordat hij klaar was.” (met de namen van de mappen) | Open **Data-updates**. Staat de dataset in de lijst, hervat dan zijn update. Is hij bijgewerkt en opent hij correct, dan zijn die mappen resten en mogen ze weg. **Fout** als de map in gebruik ontbreekt (de dataset opent niet), anders waarschuwing. |
| “Een data-update werkt aan deze dataset.” | Niets: wacht tot hij klaar is. Dit is een **informatie**: de dataset wordt als OK getoond. |
| “De data-updates kunnen deze dataset niet lezen: bricks/manifest.json ontbreekt.” | Hervat een onderbroken update als er een is; importeer de dataset anders opnieuw. Dit is een **fout**. |
| “De datasetmap is een koppeling naar een plek buiten de map van zijn type: de data-updates kunnen hem niet lezen.” | Zet de map zelf in de map van zijn type, in plaats van een koppeling. |

::: note
**Wanneer u in dit tabblad terugkomt**, worden de rijen die een update kan hebben gewijzigd (oud formaat, update bezig of onderbroken) **vanzelf opnieuw gelezen**: hun getoonde formaat is het juiste. De andere rijen houden het resultaat van de laatste controle; [Opnieuw uitvoeren]{.ui} leest alles opnieuw.
:::

### Alleen-lezen?

::: warning
**Op de Python-server wijzigt de controle niets.** Op een PHP-host repareert de controle eerst het `type` en de `id` van een `metadata.json` die niet meer bij de naam van de map passen; alleen die twee velden worden herschreven. Het tabblad zegt “Alleen-lezen: er wordt niets gewijzigd”: dat klopt op de Python-server, niet op PHP.
:::

### Als de controle zelf mislukt

De bevinding **“De controle zelf is mislukt”** betekent dat de controle van die dataset **niet** is uitgevoerd. De dataset kan in orde zijn. Het detail zegt wat de server antwoordde:

- **HTTP 401**: uw sessie is verlopen. Het tabblad meldt “Je sessie is verlopen: meld je opnieuw aan en gebruik daarna «Opnieuw controleren».”. Meld u opnieuw aan en controleer opnieuw.
- **HTTP met een tekst** (bijvoorbeeld HTTP 500): de server heeft de controle afgebroken; het begin van het antwoord staat erbij, zoals de server het zelf heeft geschreven.
- **Leeg antwoord**: “HTTP {status}: leeg antwoord van de server (time-out van een gateway of van PHP, of PHP had geen geheugen meer).”. Is de server onbereikbaar, dan staat er “Netwerkfout: de server is niet bereikbaar.”.
- **Een fout tijdens de controle van een dataset** (bevinding `check_failed`): alleen de **naam van de fout** (bijvoorbeeld `OSError`); het detail staat in het logboek van de server.
- **PHP stopped**: PHP heeft de controle afgebroken. Na “PHP stopped:” staat de bereikte limiet: `memory_limit=…` (geheugen), `max_execution_time=…s` (duur) of `fatal_error` (andere oorzaak). Vraag de hoster die limiet te verhogen; de volledige tekst van de fout staat in het PHP-logboek van de server, niet op het scherm.
- **De lijst van datasets kon niet worden geladen**: een rode melding zegt het onder de knoppen. Raadpleeg het logboek van de server en start de diagnose opnieuw.

Gebruik dan [Opnieuw controleren]{.ui} op deze dataset, niet de hele controle opnieuw. Komt de fout terug, dan kan de persoon die de server beheert de PHP-limieten verhogen (`memory_limit` en `max_execution_time`).

::: tech
De controle draait in `dataset_integrity.py` (Python, via `dev_server.py` `_handle_integrity`) en in `api/_integrity_lib.php` (PHP, via `api/integrity.php`). Ze vereist een beheerdersessie en hergebruikt de validatie van de import en van de data-updates. Op een PHP-host vraagt de controle om 1 GiB geheugen en 300 seconden, voordat ze een grote timelapse-manifest leest.
:::

# 8. Identiteit — de naam en het vocabulaire van de site

::: chapter-intro
- De site **volledig** hernoemen, zonder aan de code te komen.
- Het **woord** voor uw studieobjecten (embryo, monster, orgaan…) wordt **overal** overgenomen.
- Elke tekst bestaat **per taal**: EN, FR, ES, NL.
:::

Hierdoor kan hetzelfde platform een embryologielab of een neurowetenschappelijk instituut dienen. Werkelijke paginatitel: “Identiteit en huisstijl”.

![Het tabblad Identiteit: namen, terminologie, slogan en SEO.](img-nl/tab-branding.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | [Herstellen]{.ui}: keert terug naar de standaardwaarden (“De eigen inhoud gaat verloren.”). |
| 2 | [Opslaan]{.ui}: actief zodra een veld verandert. |
| 3 | Kaart **Identiteit**: de namen van uw site. |
| 4 | Kaart **Terminologie**: het woord voor uw studieobjecten. |
| 5 | Kaart **Slogan en SEO**. |
| 6 | Een **meertalig** veld: een regel per taal. |
:::

## 8.1. De meertalige velden

De velden **(MEERTALIG)** tonen **een regel per beschikbare taal**: `EN`, `FR`, `ES`, `NL`.

::: tip
**Vul altijd minstens `EN` in.** Het is de reserveversie: leest een bezoeker de site in het Nederlands en is `NL` leeg, dan ziet hij de Engelse tekst, nooit een lege plek.
:::

## 8.2. Kaart “Identiteit”

| Veld | Waarvoor | Voorbeeld |
|---|---|---|
| **Naam van de instantie** | De volledige naam, gebruikt in paginatitels | `IRIBHM Microscopy Platform` |
| **Korte naam** | Gebruikt waar de ruimte ontbreekt | `Lumen3D` |
| **Productnaam** | De naam van de software in de teksten | `Lumen3D` |
| **Monogram (2–3 tekens)** | De letters van het logolabel | `IR` |
| **Logo-emoji** | De emoji naast de naam | 🔬 |
| **Organisatie** | Uw lab of instelling | `IRIBHM — ULB` |
| **Link van de organisatie** | Het adres van haar site: de naam van de organisatie verwijst ernaar in de openbare voettekst | `https://…` |

## 8.3. Kaart “Terminologie” — de nuttigste

U legt vast **het woord voor wat u afbeeldt** (“Het woord voor het afgebeelde object (monster, orgaan, embryo…).”), in het **enkelvoud** en het **meervoud**, in elke taal.

Dit woord wordt daarna **automatisch** overgenomen in de hele publieke interface: titels, filters, statistieken, beschrijvingen. Schrijft u `embryo / embryo's`, dan spreekt de site over embryo's; schrijft u `monster / monsters`, dan over monsters. Overal, zonder verdere wijziging. In de Datasets-bewerker heet het veld “Embryo” of “Monster”… naargelang uw keuze.

## 8.4. Kaarten “Slogan en SEO”, “Voettekst” en “Navigatie”

![Voettekst en navigatie.](img-nl/tab-branding-nav.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | Kaart **Voettekst**: de copyrightvermelding (per taal). |
| 2 | Een **link** van de voettekst: [Label]{.ui} + adres (`http://`, `https://`, `mailto:` of een relatief adres van deze site), getoond vóór “Juridisch”; het kruisje verwijdert hem. |
| 3 | [Link toevoegen]{.ui}. |
| 4 | Kaart **Navigatie**. |
| 5 | De vakjes die de ingangen van het publieke menu bepalen. |
:::

- **Slogan** — de ondertitel onder de naam van de site.
- **Beschrijving (SEO)** — de samenvatting die Google en sociale netwerken tonen: twee duidelijke zinnen volstaan.
- **Trefwoorden (SEO)** — enkele termen, gescheiden door komma's.
- **Navigatie** — de vakjes ““Verkenner” tonen”, ““Vergelijken” tonen”, ““Over” tonen”, ““Juridisch” tonen”. Uitvinken haalt de ingang uit het menu **zonder de pagina te verwijderen**.

::: warning
**“Juridisch” staat op een nieuwe installatie aangevinkt.** Vinkt u het uit, dan verdwijnt de link en blijft de pagina onzichtbaar: vink het weer aan zodra uw juridische informatie klaar is (hoofdstuk 11).
:::

::: note
De **eigen pagina's** die u in het tabblad Pagina's maakt, worden bij hun eerste publicatie **vanzelf** aan het menu toegevoegd (hoofdstuk 10): hier hoeft u er niets meer voor aan te vinken.
:::

::: note
**Een link van de voettekst die niet verschijnt.** Een adres dat met een ander voorvoegsel begint (`javascript:`, `data:`…) of met `//` wordt nooit op de publieke site getoond, ook niet als een onzichtbaar teken het verbergt. Corrigeer het adres.
:::

::: tech
**Het pictogram van het browsertabblad** (favicon) heeft geen veld in dit tabblad. Om het meegeleverde pictogram te vervangen, schrijft u `brand.favicon` in `config/instance.json`: een pad binnen de installatie of een `http(s)://`-adres.
:::

Herstellen vraagt “Identiteit terugzetten op de standaardwaarden? De eigen inhoud gaat verloren.”. Toasts: “Identiteit opgeslagen.” / “Identiteit hersteld.”. Het opslaan herschrijft **alleen de sleutels van dit tabblad**: een intussen gedane wijziging in Soorten data of Pagina's wordt niet overschreven. <kbd>Ctrl</kbd> + <kbd>S</kbd> slaat op; een waarschuwing verschijnt als u weggaat met wijzigingen.

# 9. Vormgeving — de kleuren van de site

::: chapter-intro
- Kleuren, lettertype en hoeken van de **publieke site**, met **live voorbeeld**.
- Niets wordt toegepast vóór [Opslaan]{.ui}.
- De knoppen blijven **leesbaar**: het contrast wordt voor u berekend.
:::

![Het tabblad Vormgeving.](img-nl/tab-appearance.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | **Merkkleuren**. |
| 2 | **Typografie**: het lettertype. |
| 3 | **Vormen**: de afronding van de hoeken. |
| 4 | **Live voorbeeld**: nog niet gepubliceerd. |
| 5 | [Opslaan]{.ui}: past het thema toe op de publieke site. |
| 6 | [Herstellen]{.ui}: “Thema terugzetten op de standaardwaarden?”. |
:::

## 9.1. De kleuren

| Kleur | Waar ze voorkomt |
|---|---|
| **Primaire kleur** | De dominante: hoofdknoppen, links, actieve elementen |
| **Accentkleur** | De tweede, voor accenten |
| **Geslaagd** | De bevestigingen (standaard groen) |
| **Fout** | De foutmeldingen (standaard rood) |
| **Waarschuwing** | De waarschuwingen (standaard oranje) |

Klik op een kleurvlak om de kiezer te openen: **het voorbeeld wordt direct bijgewerkt**. De hoofdknoppen worden afgeleid van de kleur van de instantie en halen altijd het **WCAG AA**-contrast: de server maakt hun kleur net donker genoeg om witte tekst erop leesbaar te maken (4,5 : 1), zelfs op fel oranje of turkoois, zoals het voorbeeld al toont; het opgeslagen thema wordt toegepast vóór de eerste weergave.

::: tip
Houd Geslaagd / Fout / Waarschuwing **dicht bij groen / rood / oranje**: het zijn universele herkenningspunten.
:::

## 9.2. Typografie en vormen

- **Lettertype** — Inter (standaard), Systeem, Grotesk, Schreef, Afgerond.
- **Hoekafronding** — Standaard, Scherp, Zacht, Rond: van hoekig tot sterk afgerond, op knoppen en kaarten.

## 9.3. Het thema publiceren

Niets wordt op de publieke site toegepast vóór [Opslaan]{.ui} (“Thema opgeslagen.” / “Opslaan van het thema mislukt.”). <kbd>Ctrl</kbd> + <kbd>S</kbd> werkt; het tabblad waarschuwt u als u het verlaat met wijzigingen.

Slaat de server het thema op maar kan hij het stijlblad niet herschrijven, dan zegt het bericht het: “Het thema is opgeslagen, maar het stijlblad kon niet worden bijgewerkt. Openbare pagina's behouden de vorige weergave tot het opnieuw wordt opgeslagen.” Controleer de schrijfrechten van de map `config/` (§16.3). Een waarde met `/*` of een alleenstaand aanhalingsteken breekt het stijlblad niet meer.

::: warning
**Controleer het contrast.** Een zeer lichte primaire kleur op een lichte achtergrond wordt onleesbaar. Open na het opslaan de publieke site en controleer of alles leesbaar is, in het lichte **én** het donkere thema.
:::

# 10. Pagina's — de visuele editor, de versies en importeren / exporteren

::: chapter-intro
- De inhoud van de pagina's van de site wijzigen **zoals in opmaaksoftware**: 27 elementen, secties, kolommen, vertaling, variabelen, zonder één regel code te schrijven.
- Concept wordt vanzelf opgeslagen; **niets is openbaar vóór [Publiceren]{.ui}**.
- Tot **50 versies** van elke pagina bewaren, en pagina's van de ene site naar de andere brengen (§10.9 tot §10.12).
:::

Dit is de rijkste functie van het paneel.

## 10.1. Een pagina kiezen

![Het tabblad Pagina's.](img-nl/tab-pages.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | De te bewerken **pagina**. |
| 2 | [Nieuwe pagina]{.ui}. |
| 3 | De **taal** die u bewerkt. |
| 4 | [Bewerken met de editor]{.ui}: opent de editor op volledig scherm. |
| 5 | [Verwijderen]{.ui}: wist een pagina die u zelf hebt gemaakt. |
| 6 | [Exporteren]{.ui}: opent het tabblad **Pagina’s importeren / exporteren** (§10.11). |
| 7 | [Importeren]{.ui}: opent hetzelfde tabblad (§10.12). |
:::

Er bestaan twee pagina's van het begin af: **`home`** (de startpagina) en **`about`** (Over). De vermelding *(ingebouwd)* betekent dat ze nog het meegeleverde sjabloon gebruiken: vanaf uw eerste publicatie neemt uw versie het over. Ze kunnen **niet** worden verwijderd (“zet ze terug op standaard” vanuit de editor).

De sjablonen van start en Over bevatten geen kaart “Tracking” of “Wholemount” meer: die categorieën bestaan niet meer.

## 10.2. De editor

De editor opent **in een eigen tabblad** zodat u het hele scherm hebt.

![De pagina-editor.](img-nl/editor-overview.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | **Sluiten**: keert terug naar het paneel. |
| 2 | De pagina die u bewerkt. |
| 3 | De bewerkte taal. |
| 4 | **Ongedaan maken / Opnieuw** (<kbd>Ctrl</kbd> + <kbd>Z</kbd> / <kbd>Ctrl</kbd> + <kbd>Y</kbd>). |
| 5 | Voorbeeld **computer / tablet / mobiel**. |
| 6 | **Publiceren**: maakt de versie zichtbaar voor het publiek. |
| 7 | De **zijbalk**: in te voegen elementen, instellingen van de selectie. |
| 8 | **De echte pagina**: haar echte menu, haar echte voettekst, haar echte thema. |
:::

### De bovenbalk

![Balk van de editor.](img-nl/editor-topbar.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 – 2 | **Ongedaan maken** en **Opnieuw**. |
| 3 | **Openen**: toont de gepubliceerde pagina in een nieuw tabblad, om te vergelijken. |
| 4 | **Standaard**: keert terug naar het oorspronkelijke sjabloon. Wist uw opmaak. |
| 5 | **Concept**: slaat op zonder te publiceren. |
| 6 | **Publiceren**: zet uw versie online. |
:::

::: remember
**Concept ≠ Publiceren.** Zolang u niet op [Publiceren]{.ui} hebt geklikt, zien bezoekers de oude versie. U kunt dagenlang werken zonder iets stuk te maken.
:::

### De opslagindicator

De editor slaat **automatisch het concept** op, nooit de gepubliceerde versie. Een label zegt waar u staat:

| Label | Betekenis |
|---|---|
| ● Niet opgeslagen | Er wachten wijzigingen. |
| ✓ Opgeslagen uu:mm | Het concept is bijgewerkt. |
| ⚠ Automatisch opslaan mislukt, klik om opnieuw te proberen | Automatische nieuwe poging, ook zodra het netwerk terug is. |
| 🔒 Open in een ander tabblad, klik om over te nemen | Slot tussen twee bewerkingstabbladen van **dezelfde pagina**, in deze browser. |
| ⚠ Elders gewijzigd - klik om te kiezen | De pagina is elders (in een andere browser, op een ander toestel) opgeslagen sinds u haar opende. |
| ⚠ Pagina onleesbaar, herlaad voor het bewerken | De inhoud kon niet worden gelezen: de editor weigert op te slaan, om de pagina niet door een lege pagina te vervangen. Herlaad. |

- De controle terugnemen over een elders geopende pagina vraagt “Deze pagina is open in een ander tabblad. Hier opslaan overschrijft de wijzigingen daar. Doorgaan?”.
- Een opslag vanuit een **verouderd** tabblad overschrijft nooit een recentere versie: de badge wordt “⚠ Elders gewijzigd - klik om te kiezen”. Een klik biedt u twee keuzes, de ene na de andere:
  - **overschrijven** (“Deze pagina is elders gewijzigd. Hier opslaan overschrijft die wijzigingen (een kopie blijft in de geschiedenis). Doorgaan?”): de versie van de server wordt eerst bij de versies van de pagina bewaard, onder de naam “Vóór overschrijven” (§10.10), daarna wordt uw concept opgeslagen;
  - anders de versie van de server **opnieuw laden** (“De serverversie opnieuw laden? Wijzigingen in dit tabblad gaan verloren.”).
- Van pagina wisselen slaat eerst de oude op; mislukt dat: “De laatste wijzigingen aan deze pagina konden niet worden opgeslagen. Toch van pagina wisselen?”. Weggaan: “Niet-opgeslagen wijzigingen. Sluiten zonder te publiceren?”.

## 10.3. Een element toevoegen

Het tabblad **Elementen** van de zijbalk bevat alles wat in een pagina kan worden geplaatst.

![Het elementenpalet.](img-nl/editor-palette.png){.shot width=50%}

- **Klik** op een element: het wordt aan het einde van de pagina toegevoegd.
- **Sleep het** naar de gewenste plek: er verschijnen neerzetzones.

Het veld **Een element zoeken…** filtert de lijst: er zijn er **27**.

**Basis**

| Element | Wat het is |
|---|---|
| **Kop** | Een sectiekop |
| **Tekst** | Een alinea |
| **Afbeelding** | Een afbeelding |
| **Pictogram** | Een pictogram |
| **Knop** | Een klikbare knop |
| **Badges** | Kleine gekleurde labels |

**Inhoud**

| Element | Wat het is |
|---|---|
| **Hero** | De grote introductiebanner |
| **Oproep tot actie** | Een blok dat uitnodigt om te klikken |
| **Pictogramkaart** | Pictogram + titel + tekst |
| **Citaat** | Een uitgelicht citaat |
| **Galerij** | Meerdere afbeeldingen in een raster |
| **Profiel** | De fiche van een persoon |
| **Kopieerbare citatie** | Een verwijzing met een knop “kopiëren” |
| **Geanimeerde teller** | Een getal dat oploopt |
| **Video** | Een ingebedde video |
| **Logostrook** | Een rij logo's van partners |

**Lijsten en data**

| Element | Wat het is |
|---|---|
| **Accordeon / FAQ** | Vragen die openklappen |
| **Tijdlijn** | Een reeks gedateerde stappen |
| **Cijfers** | Een rij kerncijfers |
| **Recentste datasets** | **Vult zichzelf** met uw recente datasets |
| **Pictogramlijst** | Een lijst met geïllustreerde opsommingstekens |
| **Tabbladen** | Inhoud verdeeld over tabbladen |
| **Linklijst** | Een lijst met links |
| **Infofiche** | Een tabel label / waarde |

**Structuur**

| Element | Wat het is |
|---|---|
| **Scheidingslijn** | Een horizontale lijn |
| **Tussenruimte** | Een instelbare lege ruimte |
| **HTML** | Vrije HTML-code — **voorbehouden aan gevorderde gebruikers** |

::: tip
**De elementen die zichzelf vullen.** *Recentste datasets* en *Cijfers* putten uit de gegevens van de site: aantal datasets, specimens, getrackte cellen. Het getal wordt bijgewerkt wanneer u data toevoegt.
:::

::: note
Het element **HTML** wordt gezuiverd via een **witte lijst**: links, video/audio en tabelranden blijven behouden; scripts, gebeurtenishandlers, SVG en gevaarlijke links worden verwijderd.
:::

## 10.4. Een bestaand element wijzigen

**Klik erop in de pagina**: het krijgt een groene omlijning en de zijbalk schakelt naar zijn instellingen.

![Een geselecteerd element.](img-nl/editor-selected.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | Het **kruimelpad**: `Sectie 2 › Kolom 1 › Geanimeerde teller`. Elk niveau is klikbaar. |
| 2 | De drie tabbladen met instellingen: **Inhoud**, **Stijl**, **Geavanceerd**. |
:::

### De mini-werkbalken

![Werkbalk van een element.](img-nl/editor-widget-toolbar.png){.shot width=60%}

**Er is steeds maar één balk zichtbaar**: die van het binnenste niveau onder uw cursor (element, dan kolom, dan sectie).

| Niveau | Knoppen |
|---|---|
| **Element** | ⠿ verplaatsgreep · ⧉ dupliceren · 🗑 verwijderen |
| **Kolom** | ‹ › verplaatsen · ⚙ instellingen · ⧉ · 🗑 |
| **Sectie** | ⌃ ⌄ omhoog / omlaag · ▥ een kolom toevoegen · ⚙ instellingen · ⧉ · 🗑 |

### De drie tabbladen met instellingen

**Inhoud** — wat er staat: teksten, afbeeldingen, links, gegevensbron. **Stijl** — kleuren, groottes, ruimtes, uitlijning, afrondingen. **Geavanceerd** — marges, gedrag bij aanwijzen, **zichtbaarheid per apparaat**, aangepaste CSS.

:::: cols
::: col
![Tabblad Stijl.](img-nl/editor-settings-style.png){.shot width=88%}
:::
::: col
![Tabblad Geavanceerd.](img-nl/editor-settings-advanced.png){.shot width=88%}
:::
::::

::: note
**De afbeeldingen van de mediabibliotheek.** In het tabblad **Inhoud** opent [Een afbeelding kiezen]{.ui} de mediabibliotheek van de site; “Klik of sleep een afbeelding om te uploaden” voegt er een toe. Formaten PNG, JPG, WebP, GIF en AVIF, hoogstens **8 MB**. Op een PHP-host met de standaardinstelling (`post_max_size` van 8 MB) ligt de praktische grens rond **6 MB**, omdat de afbeelding gecodeerd in het verzoek reist. Daarboven: “Leeg of te groot bestand (maximaal 8 MB).”. Twee afbeeldingen met dezelfde naam overschrijven elkaar niet.
:::

::: tip
Om een tekst sneller te wijzigen, **dubbelklikt** u erop in de pagina en typt. <kbd>Enter</kbd> bevestigt, <kbd>Esc</kbd> annuleert.
:::

### De sneltoetsen

| Sneltoets | Actie |
|---|---|
| <kbd>Ctrl</kbd> + <kbd>Z</kbd> | Ongedaan maken |
| <kbd>Ctrl</kbd> + <kbd>Y</kbd> (of <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd>) | Opnieuw |
| <kbd>Ctrl</kbd> + <kbd>S</kbd> | Een concept opslaan |
| <kbd>Ctrl</kbd> + <kbd>D</kbd> | Het geselecteerde element dupliceren |
| <kbd>Ctrl</kbd> + <kbd>C</kbd> / <kbd>V</kbd> | Een element kopiëren / plakken |
| <kbd>Del</kbd> (of <kbd>Backspace</kbd>) | Het element verwijderen |
| <kbd>Esc</kbd> | Selectie opheffen |

Vervang op Mac <kbd>Ctrl</kbd> door <kbd>Cmd</kbd>. De sneltoetsen zijn uitgeschakeld terwijl u in een veld typt.

## 10.5. Secties, kolommen en mobiel

Een pagina is opgebouwd uit drie niveaus: **Sectie** (een strook over de volle breedte) › **Kolom** (een verticale indeling) › **Element**.

Zes kolomindelingen: **1** (volle breedte), **2**, **3**, **4** gelijke kolommen, **⅔ ⅓** en **⅓ ⅔**. Op een telefoon **komen de kolommen vanzelf onder elkaar te staan**.

![Mobiel voorbeeld.](img-nl/editor-mobile.png){.shot width=70%}

De drie pictogrammen (computer / tablet / mobiel) wijzigen het formaat van het voorbeeld. **Controleer in mobiele weergave vóór u publiceert**: een flink deel van de bezoekers zit op een telefoon.

## 10.6. Geanimeerde achtergrond, vertaling, variabelen

:::: cols3
::: col
![Tabblad Achtergrond.](img-nl/editor-side-background.png){.shot width=88%}

**Achtergrond**: *Geen achtergrond*, *Muis* (reageert op de cursor), *Passief* (loopt vanzelf). Houdt rekening met de voorkeur “beweging verminderen”.
:::
::: col
![Tabblad Vertalen.](img-nl/editor-side-translate.png){.shot width=88%}

**Vertalen** somt **alle teksten** van de pagina op en geeft aan welke ontbreken (“24 teksten · 7 ontbrekende vertalingen”).
:::
::: col
![Tabblad Variabelen.](img-nl/editor-side-variables.png){.shot width=88%}

**Variabelen**: een tekst die u **één keer** definieert en overal hergebruikt met `{naam}`.
:::
::::

**Aanbevolen methode om te vertalen**: schrijf de hele pagina in één taal en ga dan naar het tabblad Vertalen om haar in één keer te vertalen.

**De variabelen** — maak er een aan (naam, bijvoorbeeld `contact`; waarde, `microscopy@ulb.be`), schrijf `{contact}` in eender welke tekst, en de waarde verschijnt. De dag dat het adres verandert, corrigeert u het op **één enkele plek**. Regels voor de naam: een letter, dan letters, cijfers of `_`, hoogstens 32 tekens.

Er bestaan al variabelen: `{brand}` (naam van de site), `{specimen}` (uw studieobject), `{org}`, `{year}`, en voor de categorieën `{type3d}`, `{type2d}`, `{typeLive}` (hoofdstuk 6).

## 10.7. Een nieuwe pagina maken

::: steps
1. Klik in het tabblad **Pagina's** op [Nieuwe pagina]{.ui}.
2. Beantwoord de **twee vragen**: “Identificatie van de pagina (letters, cijfers, koppeltekens):” (kleine letters, cijfers, `-`, `_`, 64 tekens) en daarna “Menulabel:”.
3. Bouw de pagina in de editor.
4. Klik op **Publiceren**.
:::

Toast: “Pagina aangemaakt. Ze verschijnt na publicatie in het menu.”. De pagina wordt **verborgen** aan het menu toegevoegd; ze wordt **zichtbaar bij de eerste publicatie**: **er hoeft niets te worden aangevinkt in Identiteit**. Ze staat dan op het adres `https://<uw-site>/page.html?slug=protocollen` (voor de id `protocollen`).

Fouten:

- “Ongeldige identificatie.”: de identificatie volgt de regels niet.
- “Deze pagina bestaat al.”: er bestaat een pagina met die naam, ook als ze vanuit een ander tabblad is gemaakt of geïmporteerd. Er wordt niets overschreven.
- “Opslaan mislukt.”: de server weigerde het aanmaken; er wordt geen pagina gemaakt en de editor opent niet.
- “Pagina opgeslagen, maar het menu kon niet worden bijgewerkt.”: de pagina bestaat; voeg haar toe aan het menu via **Identiteit › Navigatie**.

Verwijderen vraagt “Deze pagina verwijderen?” en wist echt het configuratiebestand. **De versies van de pagina blijven wel bewaard**: een pagina die minstens één opgeslagen versie had, kan worden hersteld via het tabblad **Pagina’s importeren / exporteren** (§10.12). Een pagina die nooit een versie had, is verloren: klik vóór het verwijderen op [Huidige staat als versie opslaan]{.ui} (§10.10) als u terug wilt kunnen.

## 10.8. Aanbevolen werkwijze

::: steps
1. **Bewerken met de editor**, uw wijzigingen aanbrengen.
2. Af en toe een **Concept** (naast het automatisch opslaan).
3. Controleren in het **mobiele voorbeeld**.
4. Het tabblad **Vertalen** aanvullen.
5. **Publiceren**, daarna **Openen** om het resultaat online te controleren.
:::

## 10.9. Het tabblad Pagina’s importeren / exporteren {.page}

Dit tabblad uit de groep **Publieke site** bewaart de **geschiedenis** van elke pagina en brengt pagina's van de ene site naar de andere. De knoppen [Exporteren]{.ui} en [Importeren]{.ui} van het tabblad Pagina's leiden er ook heen.

![Het tabblad Pagina’s importeren / exporteren: een kaart per pagina, met haar status.](img-nl/tab-pages-io.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | De ingang **Pagina’s importeren / exporteren** van het menu, tussen Pagina's en Juridisch. |
| 2 | [Vernieuwen]{.ui}: leest de pagina's en hun versies opnieuw. |
| 3 | [Bestand importeren…]{.ui} (§10.12). |
| 4 | [Exporteren…]{.ui} (§10.11). |
| 5 | De versie van deze site: “Deze site: v1.101.3”. |
| 6 | De **dropzone**: zet een paginabestand neer, of klik om er een te kiezen. |
| 7 | Een kaart “Gelijk aan “…””: de live pagina is identiek aan die versie. |
| 8 | Een kaart “Gewijzigd sinds “…””: de pagina is veranderd sinds die versie. |
| 9 | Een kaart “Verwijderde pagina — herstelbaar”. |
:::

Een kaart per pagina: **Home** en **Over**, elke eigen pagina van het menu, en de verwijderde pagina's waarvan de geschiedenis is bewaard. Elke kaart geeft de naam van de pagina, het aantal versies (“Geen versie”, “1 versie”, “{n} versies”) en een statusbadge:

| Badge | Wat ze betekent |
|---|---|
| Gelijk aan “{naam}” | Wat bezoekers zien is precies deze versie. |
| Gewijzigd sinds “{naam}” | De pagina is na deze versie gewijzigd: denk eraan haar staat op te slaan. |
| Geen versie | De pagina heeft inhoud, maar er wordt geen versie bewaard. |
| Standaardpagina — niets opgeslagen | Home of Over staat nog op het meegeleverde sjabloon. |
| Verwijderde pagina — herstelbaar | De pagina bestaat niet meer, haar geschiedenis wel (§10.12). |
| Niet leesbaar | De inhoud van de pagina kon niet worden gelezen. |

::: note
**Een te oude server.** Toont het tabblad “Deze server kent paginaversies nog niet: werk het platform bij (tabblad Updates) en laad deze pagina opnieuw.”, dan dateert de servercode van vóór 1.87.0: werk bij (hoofdstuk 14).
:::

## 10.10. De versies van een pagina

Een **versie** is een volledige kopie van een pagina (gepubliceerde tekst, concept, titel), met een naam en een notitie. Klik op de naam van een kaart om haar versies uit te klappen.

![Een geopende kaart: drie versies en het menu Meer acties.](img-nl/pages-io-versions.png){.shot width=52%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | De **naam** van de versie en haar **oorsprong**: *automatisch*, *geïmporteerd*, *opgeslagen* of *kopie*. |
| 2 | De badges *actief* (de laatst geactiveerde versie) en *op de site* (identiek aan de live pagina). |
| 3 | ✓ [Activeren]{.ui}: zet deze versie live. De knoppen van een rij zijn pictogrammen; hun naam verschijnt als u erover beweegt. |
| 4 | [Bewerken in de pagina-editor]{.ui}. |
| 5 | Het potlood: [Hernoemen]{.ui}. |
| 6 | De pijl: [Deze versie exporteren]{.ui}. |
| 7 | Het menu “…” [Meer acties]{.ui}: [Activeren als concept]{.ui}, [Notitie bewerken]{.ui}, [Bijwerken vanaf de live pagina]{.ui}, [Dupliceren]{.ui}, [Verwijderen]{.ui}. |
| 8 | De acties van de kaart: [Huidige staat als versie opslaan]{.ui}, [Openen in de editor]{.ui}, [Pagina exporteren]{.ui}, [Exporteren met alle versies]{.ui}, [Geschiedenis verwijderen]{.ui}. |
:::

**De huidige staat bewaren.** [Huidige staat als versie opslaan]{.ui} vraagt “Naam van deze versie:” (standaard “Opgeslagen op {datum}”). Doe dit vóór een grote wijziging: het is uw terugkeerpunt.

**Activeren of als concept activeren.**

- [Activeren]{.ui} zet de versie **live**: bezoekers zien haar meteen (“{naam}” staat nu live.).
- [Activeren als concept]{.ui} zet haar alleen in het **concept** van de pagina: bezoekers zien niets veranderen; u publiceert haar daarna vanuit de editor.
- Voordat de pagina verandert, bewaart de server de live pagina als **automatische** versie met de naam “Vóór activering”, tenzij ze al identiek is aan een bewaarde versie. Het bericht voegt er dan “De vorige staat is als versie bewaard.” aan toe.

**Een oude versie bewerken.** [Bewerken in de pagina-editor]{.ui} zet de versie in het concept (de vorige staat wordt op dezelfde manier bewaard) en opent de editor **in een nieuw tabblad**. Blokkeert de browser dat nieuwe tabblad, sta dan pop-ups toe voor deze site. Dat nieuwe tabblad slaat gewoon op; een oud editortabblad dat op dezelfde pagina openstaat, draagt de controle aan hem over zonder iets op te slaan.

::: warning
**Hoogstens 50 versies per pagina.** Daarboven: “Deze pagina bewaart al het maximale aantal versies. Verwijder er eerst enkele.”. Een activering die een kopie “Vóór activering” moet bewaren, wordt op dezelfde manier geweigerd zodra de geschiedenis vol is. De actieve versie kan niet worden verwijderd: activeer eerst een andere versie.
:::

- De **naam** van een versie telt hoogstens 120 tekens, een **notitie** 2 000. <kbd>Enter</kbd> bevestigt een naam, <kbd>Esc</kbd> annuleert.
- Een versie die door een **nieuwer** platform dan deze site is gemaakt, draagt een ⚠ voor haar versienummer; activeren vraagt eerst om bevestiging.
- [Geschiedenis verwijderen]{.ui} wist alle versies van de pagina; de pagina zelf blijft zoals ze is.

## 10.11. Pagina's exporteren

::: steps
1. Klik op [Exporteren…]{.ui}: het venster “Pagina’s exporteren” opent.
2. Vink de pagina's aan die u meeneemt.
3. Vink [Alle versies van elke pagina opnemen]{.ui} aan voor een volledige reservekopie; anders vertrekt alleen de huidige staat.
4. Laat het vakje [De afbeeldingen uit de mediabibliotheek meenemen die deze pagina’s gebruiken]{.ui} aangevinkt en klik op [Downloaden]{.ui}.
:::

Eén enkele pagina exporteert u ook vanaf haar kaart ([Pagina exporteren]{.ui}, [Exporteren met alle versies]{.ui}) of vanaf een versie ([Deze versie exporteren]{.ui}).

De bestandsnaam zegt waar het vandaan komt: `<site>_<pagina's>_<ddMMjjuumm>.json`, in lokale tijd. Voorbeeld: `bemine.be_about_1911261445.json` is de pagina `about` van de site `bemine.be`, geëxporteerd op 19-11-2026 om 14.45 u. Meerdere pagina's worden `home+about`, of `5-pages` wanneer de lijst te lang zou worden.

- De afbeeldingen uit de mediabibliotheek die de pagina's gebruiken, reizen **in het bestand** mee. Een ontbrekende afbeelding, of een van meer dan **8 MB**, blijft achter, met een bericht dat haar noemt.
- Een bestand zonder meerdere versies heeft het formaat `lumen-pages/1`, leesbaar voor een oudere site; met alle versies is het `lumen-pages/2`. Deze site leest beide.

## 10.12. Pagina's importeren

Zet het bestand op de dropzone neer, of klik op [Bestand importeren…]{.ui}. Een bestand van meer dan **128 MB** wordt geweigerd. Het bestand wordt eerst **gecontroleerd**: er wordt niets geschreven voordat u op de importknop klikt.

**De controle.** Elke regel heeft een niveau: **OK** (✓), **Waarschuwing** (⚠) of **Fout**. Ze controleert de structuur van het bestand, het formaat, de platformversie die het heeft gemaakt, de gebruikte elementen, de groottegrenzen, de afbeeldingen (elk hoogstens 8 MB), de variabelen en de pagina's die al bestaan. De merkvariabelen (`{brand}`, `{brandShort}`, `{org}`, `{specimen}`) worden nooit gemeld.

**Het oordeel.**

- **Het hele bestand wordt geweigerd** (“Dit bestand kan niet worden geïmporteerd. Er is niets geschreven.”) als het van een **nieuwer** platform dan deze site komt, een nieuwer formaat heeft of onleesbaar is. Werk deze site eerst bij.
- **Eén enkele pagina wordt geblokkeerd** als ze een element gebruikt dat deze site niet heeft, of een nieuwer paginaformaat: “{n} versie(s) kunnen niet op deze site worden geïmporteerd; de andere wel.”.
- Anders: “Het bestand kan worden geïmporteerd. {n} punt(en) om te controleren.” of “Alle controles zijn geslaagd: het bestand is compatibel met deze site.”.

![Een gecontroleerd bestand: een waarschuwing, het oordeel, daarna wat er wordt geïmporteerd.](img-nl/pages-io-import.png){.shot width=55%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | De lijst **Controle**: één controle per regel. |
| 2 | Een regel **Waarschuwing** (hier afbeeldingen die niet in het bestand zitten). |
| 3 | Het **oordeel**, bovenaan het paneel. |
| 4 | Het vakje “… importeren” van een versie. |
| 5 | Het veld **Doelpagina**: onder een andere naam importeren. |
| 6 | De keuze **Actie** (standaard “Alleen als versie toevoegen”). |
| 7 | Nu live zetten, of alleen in het concept. |
| 8 | [{n} versie(s) importeren]{.ui}. |
:::

**Versie per versie kiezen.** Onder **Wat er wordt geïmporteerd** heeft elke versie haar vakje, haar **Doelpagina** en haar **Actie**:

| Doelpagina | Mogelijke acties |
|---|---|
| Een bestaande pagina | “Alleen als versie toevoegen (de live pagina blijft ongemoeid)”, **de standaardkeuze**; of “De live pagina vervangen (de huidige staat blijft bewaard)” |
| Een nieuwe pagina | “De pagina maken en deze versie live zetten”; of “Alleen als versie toevoegen (de live pagina blijft ongemoeid)” |

Kies onderaan [De geïmporteerde versie nu live zetten]{.ui} of [Alleen in het concept zetten (bezoekers blijven de huidige versie zien)]{.ui}. Met het concept worden de labels “De pagina maken met deze versie als concept” en “Het concept vervangen (…)”.

::: steps
1. Lees de controle en het oordeel.
2. Vink af wat u niet wilt, wijzig zo nodig de bestemming of de actie.
3. Klik op [{n} versie(s) importeren]{.ui}. Moet een pagina worden vervangen, dan herinnert een bevestiging eraan dat wat ze toont in haar geschiedenis wordt bewaard.
4. Lees het **Resultaat van de import**: een regel per versie, daarna een samenvattend bericht.
:::

::: remember
**Een import vernietigt niets.** Een vervangen pagina bewaart wat ze toonde als automatische versie “Vóór de import”, die u op elk moment opnieuw kunt activeren (§10.10).
:::

- Een **nieuwe pagina** wordt aan het menu toegevoegd; ze verschijnt er pas zodra ze is gepubliceerd. Kan het menu niet worden bijgewerkt, dan zegt het resultaat het: voeg haar toe via **Identiteit › Navigatie**.
- Een variabele die op deze site al is gedefinieerd, behoudt **de waarde van deze site**; een onbekende variabele wordt letterlijk getoond.
- Een afbeelding die al identiek aanwezig is, wordt hergebruikt, niet een tweede keer gekopieerd.

### Een verwijderde pagina herstellen

Een pagina die u in het tabblad Pagina's hebt verwijderd, behoudt haar geschiedenis. Haar kaart draagt de badge “Verwijderde pagina — herstelbaar” en de zin “Deze pagina bestaat niet meer op de site; de geschiedenis is bewaard. Activeer een versie om haar terug te brengen.”.

- Klik op [Pagina herstellen]{.ui}: de actieve versie (anders de eerste van de lijst) komt weer live, en de pagina krijgt haar plaats in het menu terug.
- Of activeer een andere van haar versies (§10.10).
- [Geschiedenis verwijderen]{.ui} van een verwijderde pagina laat haar **definitief** verdwijnen: de bevestiging herinnert eraan.

# 11. Juridisch

![Het tabblad Juridisch.](img-nl/tab-legal.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | De keuzelijst **Taal**. |
| 2 | [Sectie toevoegen]{.ui}: een **titel** en een **tekst**. |
| 3 | [Opslaan]{.ui}: publiceert. |
| 4 | [Herstellen]{.ui}. |
:::

Een eenvoudige editor met vaste opmaak voor de juridische tekst. De secties worden getoond in de volgorde waarin u ze maakt; elk heeft een “Titel van de sectie”, een “Tekst…” en een knop [Verwijderen]{.ui}. Zonder sectie: “Geen secties. Voeg er een toe.”. Resultaat: “Juridische informatie opgeslagen.”. <kbd>Ctrl</kbd> + <kbd>S</kbd> slaat op. [Opslaan]{.ui} wordt actief zodra een sectie wordt toegevoegd, gewijzigd of verwijderd, en blijft actief tot het opslaan, ook als u van bewerkingstaal wisselt. De titel van het tabblad is “Juridische informatie”.

**Op een nieuwe installatie** staat het vakje “Juridisch” tonen aangevinkt (de link staat in de voettekst) en toont de juridische pagina zes sjabloonsecties — Uitgever, Gegevensbescherming & privacy, Cookies & lokale opslag, Intellectuele eigendom, Disclaimer & aansprakelijkheid, Contact — waarvan u de [tussen haken] geplaatste velden vervangt door uw gegevens.

**Gebruikelijke secties:** uitgever van de site, hoster, intellectueel eigendom, persoonsgegevens, contact.

::: warning
**Twee dingen om niet te vergeten.** (1) De pagina blijft onzichtbaar zolang het vakje ““Juridisch” tonen” niet is aangevinkt in **Identiteit › Navigatie**. (2) De juridische inhoud hangt af van uw land en uw instelling: wend u tot de bevoegde dienst in plaats van een online gevonden sjabloon over te nemen.
:::

# 12. Plug-ins — de functies van de viewer

::: chapter-intro
- Bijna alles wat een bezoeker kan doen, wordt geleverd door een **plug-in**, een kleine zelfstandige module.
- **Standaard mag een plug-in niet draaien**: u geeft toestemming.
- Alles gebeurt in **één tabblad**: de lijst, de pagina van elke plug-in en de weergave **Marketplace** (hoofdstuk 13).
:::

Dit is het technischste hoofdstuk, maar ook dat met de meeste controle. Neem de tijd om §12.1 te lezen: de rest volgt eruit.

## 12.1. Wat is een plug-in, hier?

::: analogy
**Een werkbank en haar gereedschap.** De viewer is een minimale werkbank. Een afstand meten, een opname maken, een histogram instellen, een weergavemodus kiezen: elke functie is **een stuk gereedschap op de werkbank**. U beslist welke erop liggen.
:::

Elke plug-in neemt een van de **vier plaatsen** in:

| Plaats | Waar het voor de bezoeker verschijnt | Voorbeelden |
|---|---|---|
| **Gereedschap** (werkbalk) | De knoppen bovenaan de viewer | Afstandsmeting, schermopname, presentatiemodus, grafieken |
| **Kanalen** (per kanaal) | De instellingen onder elk fluorescentiekanaal | Histogram, gaussiaans filter |
| **Weergavemodi** (shaders) | Het keuzemenu dat bepaalt hoe het volume wordt getekend | Fluorescentie (Imaris-achtig), Natuurlijke fluorescentie (diepte), Structuur (DVR) |
| **Studio-weergaven** | Een extra weergave in de figuurstudio, naast de weergave Eenvoudig | Advanced Studio (de weergave [Geavanceerd]{.ui}) |

## 12.2. Het scherm

![Bovenaan het tabblad Plug-ins: de twee knoppen, daarna een regel per plug-in.](img-nl/tab-plugins.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | [Marketplace]{.ui}: opent de weergave waar u nieuwe plug-ins installeert (hoofdstuk 13). |
| 2 | [Een eigen plugin uploaden]{.ui}: **verstuurt** een plug-in als `.zip` vanaf uw computer (§12.10). |
| 3 | Een **kaart per plaats**, met zijn teller `actief / totaal`. |
| 4 | Het **logo**, de **naam** en het **vertrouwensniveau** (§12.4). |
| 5 | Versie · auteur · map · **vingerafdruk** van de code, daarna de **beschrijving** op twee regels. |
| 6 | De **schakelaar** actief / inactief. |
| 7 | [Intrekken]{.ui}: trekt de toestemming in (§12.5). Afwezig bij een plug-in `ingebouwd` of `dev`. |
:::

De vier kaarten: “Gereedschap (werkbalk)”, “Kanalen (per kanaal)”, “Weergavemodi (shaders)”, “Studio-weergaven”. **Klik op een regel** om de pagina van de plug-in te openen (§12.9).

Lege lijst: “Geen plug-ins geïnstalleerd — Plugins worden op verzoek vanuit de marketplace geïnstalleerd.”: klik bovenaan op [Marketplace]{.ui}. Laadt de lijst niet: “Kan de lijst met plug-ins niet laden.” en [Opnieuw proberen]{.ui}.

## 12.3. Een plug-in in- of uitschakelen

Zet de schakelaar om. De wijziging wordt meteen opgeslagen en gaat in **bij de eerstvolgende lading van de viewer**: vraag een bezoeker zijn pagina te herladen, of herlaad het voorbeeld van het tabblad Datasets. Uitschakelen verwijdert niets: u kunt op elk moment weer inschakelen.

::: warning
**De schakelaar is er niet altijd.** Een **niet-vertrouwde** plug-in heeft er geen: hij moet eerst worden goedgekeurd (§12.5). Een **beschermde** plug-in (de laatste actieve weergavemodus) of **niet-compatibele** heeft er een, maar grijs.
:::

::: note
**Eén enkele bescherming**: er moet altijd **minstens één weergavemodus actief** blijven. Probeert u de laatste uit te schakelen: “Er moet minstens één weergavemodus actief blijven.”
:::

**Eén bewerking tegelijk.** Zolang een installatie, een update of een verwijdering van een plug-in loopt (in Plug-ins, zijn weergave Marketplace of Updates), wordt een tweede geweigerd: “Er is al een pluginbewerking bezig.”. Wacht tot de eerste klaar is.

## 12.4. De vertrouwensniveaus — waarom ze bestaan

Een plug-in is **echte code** die in de browser van de bezoekers draait. Een kwaadaardige plug-in zou van alles kunnen tonen. Het platform gaat dus uit van het omgekeerde van de gewoonte: **standaard mag een plug-in niet draaien**. Elke plug-in draagt een label:

| Label | Betekenis | Wat het inhoudt |
|---|---|---|
| **`ingebouwd`** | Meegeleverd met de officiële versie van de site, code identiek aan de gepubliceerde | Vertrouwd. Niets te doen. |
| **`goedgekeurd`** | U hebt hem toestemming gegeven om in de pagina te draaien | Vertrouwd omdat **u** het hebt beslist. |
| **`sandbox`** | Toegestaan, maar **opgesloten in een zandbak**: geïsoleerd van de rest van de pagina en van het paneel | De veiligste modus. |
| **`dev`** | Lokale plug-in van een ontwikkelmachine die met de vlag `--dev-trust-local` is gestart | Bestaat niet op een productiesite. Zonder die vlag heeft een kloon **geen enkele** vertrouwde lokale plug-in. |
| **`niet vertrouwd`** | **Geweigerd**: de plug-in wordt helemaal niet geladen | Zie §12.5. |
| **`beschermd`** | De laatste actieve weergavemodus | De schakelaar is grijs. |
| **`niet compatibel`** | Hij vraagt een andere versie van het platform | Grijs; zie hoofdstuk 14. |
| **`update beschikbaar`** | Er bestaat een nieuwere, compatibele versie | Zie §12.6. |
| **`niet ondersteund (geforceerd)`** | Gemaakt voor een andere editie van het platform; u hebt gekozen hem toch uit te voeren | Zie §14.7. |

**De vingerafdruk** (de code van het type `#06c7945439b8`, onder elke naam) ondertekent de exacte inhoud van de bestanden. Uw toestemming is **aan precies die vingerafdruk gebonden**: wijzigt iemand één teken van de plug-in, dan verandert de vingerafdruk, vervalt de toestemming en valt de plug-in terug op **niet vertrouwd**. Een goedgekeurde plug-in kan dus niet stiekem worden vervangen.

## 12.5. Een niet-vertrouwde plug-in goedkeuren

U ziet dit geval bij elke plug-in die niet uit de officiële marketplace komt:

- een plug-in die u **als `.zip` hebt verstuurd** (§12.10);
- een plug-in uit een **marketplace die u hebt toegevoegd** (§13.5);
- een plug-in die via FTP **op de server is gezet**;
- een al goedgekeurde plug-in waarvan **een bestand is gewijzigd**.

![Een niet-goedgekeurde plug-in.](img-nl/plugins-untrusted.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | Het rode label **niet vertrouwd**: de plug-in wordt niet geladen. |
| 2 | [Goedkeuren (sandbox)]{.ui}: de plug-in draait geïsoleerd. **Aanbevolen keuze.** |
| 3 | [Goedkeuren (in de pagina)]{.ui}: de plug-in draait met de volledige rechten van de pagina. |
:::

::: steps
1. Klik op een van de twee knoppen.
2. Een venster vat samen wat u goedkeurt: **vingerafdruk** van de code en toegekende **rechten**.
3. Het paneel vraagt u **uw wachtwoord opnieuw te typen**: “Bevestig uw beheerderswachtwoord om goed te keuren:”.
4. “Plug-in goedgekeurd ✓ (herlaad de viewer)”: actief bij de volgende lading.
:::

::: why
**Waarom het wachtwoord opnieuw vragen?** Goedkeuren is de enige actie die externe code laat draaien. Zelfs als iemand voor uw geopende scherm zou gaan zitten, kan hij zonder uw wachtwoord niets goedkeuren.
:::

::: warning
**“In de pagina” in plaats van “sandbox”?** Bijna nooit, behalve als u de code hebt gelezen of ze van een vertrouwd persoon komt. Plug-ins voor **kanalen** en **weergavemodi** kunnen technisch niet in een zandbak draaien: ze praten rechtstreeks met de grafische kaart. De **Studio-weergaven** (Advanced Studio) ook niet: ze draaien altijd in de pagina.
:::

Berichten: “Onjuist wachtwoord.”, “De inhoud van de plug-in is gewijzigd — herlaad de lijst en controleer opnieuw.” (de vingerafdruk is intussen veranderd), “Goedkeuring ingetrokken ✓” na [Intrekken]{.ui}.

Kan de server zijn register van toestemmingen niet wegschrijven: “De goedkeuring van de plugin kon niet worden opgeslagen. Controleer of de server naar zijn gegevensmap kan schrijven en probeer het opnieuw.”. Er is niets goedgekeurd; probeer **Beveiliging › [Rechten herstellen]{.ui}** (§16.3) en begin dan opnieuw.

## 12.6. Een plug-in bijwerken

![Het bijwerken vanuit het tabblad Plug-ins, met de nieuwigheden uitgeklapt.](img-nl/plugins-update.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | De **banner** telt de betrokken plug-ins. |
| 2 | [Alles bijwerken]{.ui}: vanaf twee plug-ins; **één wachtwoord** voor de reeks. |
| 3 | De regel: label **update beschikbaar**, traject `v1.0.0 → v1.1.0`, [Bijwerken]{.ui}. |
| 4 | **Wat is nieuw (n)**: wat elke versie tussen de uwe en de laatste brengt. |
:::

**Lees “Wat is nieuw” voordat u klikt**: één inklapbare regel per versie, de nieuwste open. Hetzelfde blok bestaat in de marketplace en in **Updates**. De notities van de plug-ins zijn in het Engels.

- De knop verschijnt alleen als **er een nieuwere versie bestaat EN die zich compatibel verklaart** met uw platform. Anders: “Vereist een nieuwer platform”; werk eerst het platform bij (hoofdstuk 14).
- Het exemplaar dat werkt, wordt **opzij gezet, niet verwijderd**: mislukt er daarna iets, dan wordt het teruggezet.
- Dat geldt ook als de goedkeuring van de nieuwe versie niet kan worden opgeslagen: de oude versie komt terug en de update wordt als mislukt gemeld.

::: note
**Een plug-in wordt alleen bijgewerkt vanuit zijn oorspronkelijke bron.** Een plug-in uit de officiële marketplace komt goedgekeurd terug. Een plug-in uit een marketplace van derden komt **niet vertrouwd** terug: zijn inhoud is veranderd, keur hem opnieuw goed (§12.5). Een als `.zip` verstuurde plug-in werkt u bij door het nieuwe bestand te versturen.
:::

Een reeks [Alles bijwerken]{.ui} stopt met een duidelijke zin na een verkeerd wachtwoord, een blokkade wegens herhaalde pogingen of een geweigerde catalogus (§13.1).

## 12.7. In een paneel, een gesplitste weergave, het voorbeeld

Een plug-in moet verklaren dat hij **van buitenaf kan worden aangestuurd** om te worden geladen wanneer de pagina **ingebed** is: voorbeeld van het tabblad Datasets, panelen van de pagina *Vergelijken*, vlakken van de gesplitste weergave. Anders wordt hij alleen op de volledige pagina geladen.

De elf plug-ins **“alleen pagina”** — Presentation Mode, Download Center, Decompose by Channel, Screenshot, Screenshot (sandboxed), Chunk Debug, Split View, Figure Panel Builder, Tracking Charts, Cell Distance, Advanced Studio — verschijnen dus niet in het voorbeeld. **Dit is geen bug.**

**Graphs** doet het omgekeerde: hij wordt geladen op de volledige pagina, in het voorbeeld, in elk paneel van *Vergelijken* **en op de pagina Vergelijken zelf**, waar hij onder de panelen een lade opent die de data van alle getoonde datasets over elkaar legt.

Een plug-in kan ook **beperkt zijn tot bepaalde soorten** data: de vijf 2D-plug-ins worden alleen op een foto geladen; de vijf trackingplug-ins alleen op een Live-dataset die tracking heeft; Advanced Studio alleen op een 3D-volume of een Live-dataset.

## 12.8. De 30 plug-ins van de catalogus

De catalogus telt er **30**: 24 gereedschappen, 2 kanaalinstellingen, 3 weergavemodi en 1 Studio-weergave. Een nieuwe installatie bevat er **geen enkele**: ze worden op aanvraag geïnstalleerd, via de wizard (stap 5) of de weergave Marketplace. De wizard vinkt vanzelf de **23** plug-ins aan die als “aanbevolen” zijn gemarkeerd; de **7** andere (Calibrated Grid, Chunk Debug, Display Adjustments, Figure Panel Builder, Orientation 2D, Screenshot (sandboxed), Split View) vinkt u zelf aan.

**Weergavemodi**

| Plug-in | Wat het voor de bezoeker doet |
|---|---|
| **Fluorescentie (Imaris-achtig)** | De standaardweergave: elk kanaal geeft zijn kleur af, zoals in een fluorescentiemicroscoop |
| **Natuurlijke fluorescentie (diepte)** | Elk fluorofoor gloeit in zijn kleur; dichte structuren verbergen wat erachter ligt |
| **Structure (DVR)** | Volumeweergave met diepte en schaduw, die vormen laat uitkomen |

**Kanalen**

| Plug-in | Wat het doet |
|---|---|
| **Histogram Controls** | Het intensiteitshistogram en de schuifregelaars min / max / gamma |
| **Gaussian Filter** | Een vervagingsschuifregelaar om de ruis van een kanaal glad te strijken |

**Gereedschap (volumes en tijdreeksen)**

| Plug-in | Wat het doet |
|---|---|
| **Measure Distance** | Twee punten aanklikken voor de werkelijke afstand in µm |
| **Slice through Volume** | Een richtbare vlakke snede door het volume |
| **Z-Stack Browser** | Door de doorsneden bladeren: geanimeerde vlakke opening, 3D-inkeping, bijsnijden boven / onder, instelbare dikteband, schuifregelaar “Rotatie” |
| **Decompose by Channel** | De kanalen naast elkaar tonen |
| **Download Center** | De bestanden van de map `download/` en de CSV van de metingen ophalen |
| **Screenshot** | De 3D-weergave als PNG vastleggen |
| **Screenshot (sandboxed)** | Dezelfde opname, in een zandbak: het voorbeeld van een geïsoleerde plug-in |
| **Presentation Mode** | Volledig scherm zonder interface, om te projecteren |
| **Orientation Axes** | Het rood / groen / blauw 1-2-referentiekader, hernoembaar (§3.8) |
| **Toggle Grid**, **Toggle Axes**, **Hide / Show 3D Volume** | Het raster, de assen, het volume tonen of verbergen |
| **Chunk Debug** | Technische diagnose. **In productie zonder risico uit te schakelen** |

**Gereedschap voor volumes, reeksen en foto's samen**

| Plug-in | Wat het doet |
|---|---|
| **Graphs** (voor de bezoeker de knop [Graphs]{.ui}) | Live grafieken van de getoonde data: intensiteitsprofielen, histogrammen, colocalisatie, metingen van de celtracking. Export als PNG en CSV. Werkt ook in *Vergelijken*, met één kleur per dataset |

**Gereedschap voor 2D-foto's**

| Plug-in | Wat het doet |
|---|---|
| **Calibrated Grid** | Een in µm of mm gekalibreerd raster op de foto |
| **Display Adjustments** | Helderheid, contrast, gamma (alleen weergave) |
| **Orientation 2D** | Rotatie en spiegeling van de foto |
| **Split View** | Twee weergaven naast elkaar |
| **Figure Panel Builder** | Meerdere foto's tot één figuur samenstellen met een gemeenschappelijke schaal |

<div class="pagebreak"></div>

**Gereedschap voor celtracking (Live-reeksen met tracking)**

| Plug-in | Wat het doet |
|---|---|
| **Tracking Trails** | De trajecten op het volume |
| **Tracking Surface** | Het oppervlak van het embryo in het volume |
| **Cell Inspector** | Metrieken, afstamming, buren van een cel |
| **Tracking Charts** | Grafieken van populatie, snelheid, mitosen |
| **Cell Distance** | Afstanden tussen cellen |

**Studio-weergaven**

| Plug-in | Wat het doet |
|---|---|
| **Advanced Studio** | Een editor in de stijl van ImageJ / Fiji voor de figuur van de Studio (de weergave [Geavanceerd]{.ui}): stapels, metingen, filters, macro's. Vraagt platform **1.88.0 of hoger**; alleen op een 3D-volume of Live-dataset, op de volledige pagina |

::: note
**Slice through Volume** en **Z-Stack Browser** sluiten elkaar **uit**: de een openen sluit de ander.
:::

::: note
**Advanced Studio weegt niets bij het laden van de pagina.** Zijn bestanden worden pas opgevraagd wanneer een bezoeker de Studio voor het eerst opent. Hij werkt op een **kopie** in de browser van de bezoeker: de data op de server worden nooit gewijzigd. Hij leest de **originele TIFF** van een dataset wanneer de map `download/` er een bevat (§15.3). Zijn gebruiksaanwijzing staat in de volledige documentatie, hoofdstukken 13A en 13B.
:::

## 12.9. De pagina van een plug-in {.page}

Klik op een plug-in in de lijst: zijn pagina zegt alles wat het paneel over hem weet.

![De pagina van een geïnstalleerde plug-in (Graphs).](img-nl/plugin-page.png){.shot width=80%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | [Terug naar de plugins]{.ui}. |
| 2 | Het logo, de naam, de versie, de auteur, de plaats en de labels. |
| 3 | De **acties**: schakelaar, [Intrekken]{.ui} (of de twee goedkeuringsknoppen), [Verwijderen]{.ui}. |
| 4 | **Beschrijving**: wat de plug-in doet en hoe u hem gebruikt, met illustraties met bijschrift. |
| 5 | De **identiteitskaart** (tabel hieronder). |
| 6 | **Release-notities**: een inklapbare regel per versie, met zijn datum. |
:::

| Veld van de kaart | Wat het zegt |
|---|---|
| **Versie**, **Gepubliceerd op**, **Geïnstalleerd op** | De versie die er staat, haar publicatiedatum, de installatiedatum |
| **Auteur**, **Plaats** | Wie hem schreef, en waar hij verschijnt (§12.1) |
| **Bron** | “Officiële marketplace”, “Marketplace "…"”, “Eigen plugin (verzonden als .zip)” of “Met de hand op de server geplaatst” |
| **Compatibiliteit** | De aanvaarde versies van het platform, en `compatibel` of de reden van de weigering |
| **Gegevenstypen**, **Contexten** | Op welke datasets en in welke pagina's hij wordt geladen (§12.7) |
| **Uitvoering** | “Sandbox (geïsoleerd)”, “In-page (volledig vertrouwen)” of “Nog niet goedgekeurd: draait niet” |
| **Mogelijkheden** | Wat een plug-in in een sandbox mag vragen te doen |
| **Vingerafdruk** | De handtekening van zijn exacte inhoud (§12.4) |

Een veld zonder informatie wordt niet getoond. De beschrijvingen en de notities worden geschreven door de auteur van de plug-in, in het Engels bij die van het project.

### Verwijderen

[Verwijderen]{.ui} staat **op de pagina van de plug-in**. Het paneel vraagt “"{naam}" verwijderen? De map wordt van de server gewist.” en bevestigt dan: “Plug-in verwijderd.”. U kunt hem daarna opnieuw installeren.

- **Eén enkele weigering**: de **laatste weergavemodus** (“Niet mogelijk: laatste weergavemodus.”).
- Een plug-in `ingebouwd` heeft deze knop niet.
- Lukt het de server niet de map te verwijderen (toegangsrechten): “Verwijderen mislukt.”. Start **Beveiliging › [Rechten herstellen]{.ui}** (§16.3) en begin dan opnieuw.

## 12.10. Een eigen plug-in toevoegen (.zip)

Heeft een collega u een plug-in als `.zip` gegeven? FTP is niet meer nodig: verstuur hem vanuit het tabblad.

::: steps
1. Klik op [Een eigen plugin uploaden]{.ui} en kies het `.zip`-bestand (met `plugin.json` in de hoofdmap).
2. De server controleert het archief en meldt: “Plugin "{naam}" v{versie} toegevoegd. Keur hem in de lijst goed om hem te activeren.”.
3. De plug-in staat er, maar is **niet vertrouwd**: hij draait niet.
4. Controleer zijn herkomst en keur hem dan goed (§12.5).
:::

**Bestaat de plug-in al?** Het paneel vraagt: “"{pad}" is al geïnstalleerd (v1.0.0). Vervangen door v1.1.0? De nieuwe inhoud moet opnieuw worden goedgekeurd.”. Mislukt de vervanging, dan wordt het oude exemplaar teruggezet.

| Weigering | Wat het betekent |
|---|---|
| “Dit bestand is geen geldig .zip-archief.” · “Het bestand is leeg.” | Het bestand is beschadigd, of is geen `.zip`. |
| “Dit bestand is te groot (maximaal … MB).” | De grens is **8 MB**, of minder als de hoster per verzoek minder aanvaardt. |
| “Het pakket wordt geweigerd: …” | Het archief bevat een verboden bestand (een serverscript, een verborgen bestand, een pad dat de map uitgaat) of een onjuiste `plugin.json`. |
| “Niet-ondersteunde pluginlocatie: …” | De plug-in mikt op een plaats die uw versie niet kent. |
| “Deze plugin wordt met het platform geleverd: hij kan niet door een bestand worden vervangen.” | Een plug-in `ingebouwd` wordt niet zo vervangen. |

# 13. Marketplace — nieuwe plug-ins installeren

::: chapter-intro
- De **Marketplace** is een weergave van het tabblad **Plug-ins**: ze werkt als een **appwinkel**.
- Een officiële plug-in: één klik + uw **wachtwoord**, en hij wordt geverifieerd, geïnstalleerd en **goedgekeurd**.
- U kunt **andere marketplaces toevoegen**; hun plug-ins worden **nooit** voor u goedgekeurd.
:::

Openen: tabblad **Plug-ins**, knop [Marketplace]{.ui}. [Terug naar de plugins]{.ui} brengt u terug naar de lijst.

![De weergave Marketplace: de bronnen, de filters en een kaart per plug-in.](img-nl/plugin-market.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | De **bronnen**: [Officieel]{.ui}, daarna de marketplaces die u hebt toegevoegd. |
| 2 | [Een marketplace toevoegen]{.ui} (§13.5). |
| 3 | Het label **handtekening geverifieerd** (of **niet ondertekend**) van de gekozen bron. |
| 4 | De **zoekbalk** en de filters per plaats. |
| 5 | Een **kaart**: logo, naam, versie, auteur, publicatiedatum, beschrijving. |
| 6 | De **labels** van de kaart (§13.3). |
| 7 | De status of de knop: [Installeren]{.ui}, [Bijwerken]{.ui} of “Geïnstalleerd”. |
:::

De plug-ins zijn per plaats gerangschikt: gereedschap, kanalen, weergavemodi, Studio-weergaven. **Klik op een kaart** om de pagina van de plug-in te openen (§13.4). [Vernieuwen]{.ui} leest de catalogus opnieuw.

## 13.1. Een plug-in installeren

::: steps
1. Zoek de kaart van de plug-in (zoekbalk of filters).
2. Klik op [Installeren]{.ui}.
3. “Deze plug-in installeren? Bevestig met uw beheerderswachtwoord:”.
4. “Bezig met installeren (downloaden + verifiëren)…” en daarna “Plug-in geïnstalleerd en goedgekeurd ✓”.
:::

De server controleert of het bestand **tot op de bit** overeenkomt met wat de catalogus aankondigt. Bij het minste verschil wordt de installatie **afgebroken**: “Bijwerken mislukt (verificatie mislukt).” (het bericht is hetzelfde voor een installatie).

| Weigering | Wat het betekent |
|---|---|
| “Verkeerd wachtwoord.” · “Al geïnstalleerd.” | Begin opnieuw, of er is niets te doen. |
| “De server draait nog de code van versie …, terwijl zijn bestanden versie … zijn. Herstart hem, of vraag de host de opcache te legen, voordat u plugins installeert.” | De server draait op oudere code dan zijn bestanden: er wordt niets geïnstalleerd zolang dit niet is opgelost. Zie §14.6. |
| “Deze plugin richt zich op de plaatsing "…", die dit platform niet ondersteunt.” | Uw versie kent die plaats niet; de knop is normaal al grijs. Werk het platform bij (hoofdstuk 14). |
| “De goedkeuring van de plugin kon niet worden opgeslagen…” | De plug-in kon niet worden goedgekeurd: zie §12.5. |
| “Deze plugin is vanuit een andere bron geïnstalleerd: verwijder hem eerst.” | Er staat al een exemplaar uit een andere bron (§12.9 om hem te verwijderen). |
| “Er is al een pluginbewerking bezig.” | Er loopt al een andere installatie of update: wacht tot ze klaar is. |

::: why
**Oudere catalogus geweigerd (tegen terugdraaien).** Elke ondertekende catalogus draagt een **oplopend serienummer**. De server weigert een catalogus die ouder is dan een reeds aanvaarde: “Catalogus geweigerd: ouder (nr. …) dan een catalogus die deze server al aanvaardde (nr. …). Hij kan sindsdien gecorrigeerde pluginversies opnieuw installeren.”. Er is aan uw kant **niets te doen**, en dit bericht is niet te omzeilen.
:::

## 13.2. Bijwerken, verwijderen

- **Bijwerken**: de kaart van een geïnstalleerde plug-in toont [Bijwerken]{.ui} zodra er een nieuwere **én** compatibele versie bestaat. Voor alles in één keer gebruikt u [Alles bijwerken]{.ui} in de lijst van de plug-ins (§12.6).
- **Verwijderen**: dat gebeurt niet meer hier, maar op de pagina van de plug-in, in de lijst van de geïnstalleerde plug-ins (§12.9).

## 13.3. De labels op de kaarten

| Label | Betekenis |
|---|---|
| **`sandbox`** | Op **alle** plug-ins van de werkbalk getoond. Hoe een plug-in echt draait, leest u op zijn pagina, regel **Uitvoering** (§12.9): Screenshot (sandboxed) draait geïsoleerd; de andere, Graphs inbegrepen, draaien in de pagina. |
| **`volledig vertrouwen`** | De plug-in draait in de pagina, met al zijn rechten: onvermijdelijk voor weergavemodi en kanalen, die de grafische kaart aansturen, en voor Studio-weergaven. |
| **`compatibel`** | De voorgestelde versie werkt met uw platform. |
| **`niet compatibel`** | De voorgestelde versie vraagt een andere versie, of een andere editie, van het platform. |
| **`Geïnstalleerd`** | Staat er al, in de laatste versie. |
| **`geïnstalleerd vanuit een andere bron`** | Er staat een exemplaar uit een andere marketplace, of uit een `.zip`. |

::: note
**Een geïnstalleerde plug-in kan `niet compatibel` dragen**: zijn **volgende** versie wacht op een nieuwer platform (“Vereist een nieuwer platform”). Die welke bij u draait, blijft werken.
:::

Mogelijke berichten: “De catalogus kon niet worden geladen. Probeer het opnieuw.”, “Catalogus niet beschikbaar: …” met de reden, “Geen plugin in deze marketplace.”, “Geen plugin komt overeen met deze zoekopdracht.”.

## 13.4. De pagina van een plug-in, vóór de installatie

![De pagina van een plug-in in de marketplace.](img-nl/plugin-market-page.png){.shot width=80%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | [Terug naar de marketplace]{.ui}. |
| 2 | De gekozen **afbeelding**, en de miniaturen van de andere. |
| 3 | [Installeren]{.ui}, [Bijwerken]{.ui} of “Geïnstalleerd”. |
| 4 | De **kaart**: versie, datum, auteur, plaats, compatibiliteit, bron. |
| 5 | **Beschrijving**: korte, geïllustreerde rubrieken. |
| 6 | **Versiegeschiedenis**: wat elke versie heeft gewijzigd. |
:::

Is de plug-in geïnstalleerd en bestaat er een nieuwere versie, dan komt er een blok **Wat is nieuw** bij: alleen de versies die u nog niet hebt.

## 13.5. Een andere marketplace toevoegen

Een ander laboratorium kan zijn eigen plug-incatalogus publiceren. Voeg zijn adres toe: zijn plug-ins verschijnen naast de officiële.

![Het formulier “Een marketplace toevoegen”.](img-nl/plugin-market-add.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | **Adres van de catalogus**: het begint met `https://`. |
| 2 | **Naam** (optioneel): die in de lijst van de bronnen wordt getoond. |
| 3 | **Openbare Ed25519-sleutel** (optioneel): invullen als de auteur zijn catalogus ondertekent en u zijn sleutel geeft. |
| 4 | [Toevoegen]{.ui}: vraagt uw wachtwoord. |
:::

::: steps
1. Klik op [Een marketplace toevoegen]{.ui}, plak het adres en dan [Toevoegen]{.ui}.
2. Typ uw wachtwoord. De catalogus wordt gelezen en gecontroleerd **voordat** hij wordt bewaard.
3. “Marketplace "{naam}" toegevoegd ({n} plugin(s)).”: hij wordt de getoonde bron.
4. Installeer een plug-in: hij komt **inactief** binnen (“Plugin geïnstalleerd, inactief: keur hem goed in de lijst om hem te activeren.”).
5. Het paneel brengt u terug naar de lijst: keur hem met de hand goed (§12.5).
:::

::: warning
**Het paneel keurt nooit een plug-in van derden voor u goed.** Het controleert dat het bestand precies is wat de catalogus aankondigt, niet dat zijn code onschadelijk is. Voeg alleen de marketplace toe van iemand die u vertrouwt, en geef de voorkeur aan [Goedkeuren (sandbox)]{.ui}.
:::

- **Met sleutel** wordt de handtekening van de catalogus bij elke lezing geëist. **Zonder sleutel** draagt hij het label **niet ondertekend**: “Deze catalogus is niet ondertekend: de inhoud is niet gegarandeerd. Elke plugin moet met de hand worden goedgekeurd.”.
- Een plug-in onthoudt zijn bron en **wordt alleen vanuit die bron bijgewerkt**.
- [Deze marketplace verwijderen]{.ui} haalt hem uit de lijst: “De marketplace "{naam}" verwijderen? Al geïnstalleerde plugins blijven staan.”.
- De lijst (hoogstens 20 marketplaces) blijft behouden bij de updates van het platform.

| Weigering | Wat het betekent |
|---|---|
| “Het adres moet met https:// beginnen.” | Een adres met `http://` wordt niet aanvaard. |
| “Dit adres leidt naar het eigen netwerk van deze server, niet naar een openbare site: het wordt geweigerd.” | Een catalogus op uw intern netwerk vraagt een instelling van de server (variabele `LUMEN_MARKETPLACE_ALLOW_PRIVATE=1`). |
| “De server antwoordde met een fout (…) (doorverwijzingen worden niet gevolgd).” | Geef het definitieve adres van het bestand, geen snelkoppeling. |
| “Dit bestand is geen plugincatalogus.” | Het adres leidt naar een pagina, niet naar het bestand van de catalogus. |
| “De handtekening van de catalogus komt niet overeen met de opgegeven sleutel.” | Controleer de sleutel bij de auteur. |
| “Deze catalogus geeft de vingerafdruk van het pakket niet: installatie geweigerd.” | De catalogus is onvolledig: meld het aan zijn auteur. |

# 14. Updates — de site laten meegroeien

::: chapter-intro
- Dit tabblad werkt **de software** bij: het platform, de plug-ins, en meldt het **pakket van de verwerkingsketen**.
- Vóór de installatie zegt een **controlerapport** wat er geraakt wordt.
- Een versie die niet start, wordt **automatisch vervangen** door de oude.
- De site volgt een **bron**: de officiële repository, of een *fork* die u kiest (§14.7).
:::

::: warning
**Verwar het niet** met het tabblad [Data-updates]{.ui} (hoofdstuk 5), dat het **formaat** van uw datasets op niveau brengt.
:::

![Het tabblad Updates (site up-to-date).](img-nl/tab-updates.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | [Controleren]{.ui}: start alle controles opnieuw. |
| 2 | **Geïnstalleerde versies**: Webplatform en Voorbewerkingspijplijn. |
| 3 | **Updatebron**: waar de versies vandaan komen (§14.7). |
| 4 | **GitHub-update**: “U bent bij.” of “Update beschikbaar: vX”. |
| 5 | **Plug-in-updates**. |
| 6 | **Verwerkingspakket**: is het pakket van de verwerkingsketen up-to-date? |
:::

Er worden twee versienummers getoond, twee onafhankelijke onderdelen: **Webplatform** (de site: **dat telt**) en **Voorbewerkingspijplijn** (het hulpmiddel uit hoofdstuk 15, dat zijn eigen tempo volgt). Een onbekende waarde wordt niet getoond. Op een fork draagt de versie zijn naam (`1.101.3-fork_mijnlab`) en komt er een regel **Geïnstalleerde editie** bij.

## 14.1. Een update van het platform starten

Als er een nieuwe versie bestaat, worden de **versienotities** getoond. Lees ze: ze beschrijven wat er verandert.

![Een beschikbare update: de notities van elke overgeslagen versie (voorbeeld: een site die op 1.100.0 is gebleven).](img-nl/updates-release-notes.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | Een **label per versie** die de update brengt; de laatste is gemarkeerd “wordt geïnstalleerd”. |
| 2 | De notities van de gekozen versie, als **inklapbare boom** (ADDED, OPTIMIZED, FIXED, CHANGED). |
| 3 | [Details tonen]{.ui} / [Alleen de titels]{.ui}. |
| 4 | [In een pagina openen]{.ui}: de pagina *Release notes* (§14.3). |
| 5 | [Nu bijwerken]{.ui}. |
:::

Heeft uw site **meerdere versies overgeslagen**, dan heeft elke zijn label (“4 nieuwe versies”): u leest wat **elke** versie brengt, niet alleen de laatste. De notities zijn sinds 1.55.0 in het **Engels** (de oudste zijn in het Frans).

::: steps
1. Klik op [Nu bijwerken]{.ui}.
2. Het **controlerapport** verschijnt (hieronder).
3. Klik op [Update bevestigen]{.ui}.
4. Laat het gebeuren: een stappenbalk loopt door.
:::

![Het controlerapport vóór de installatie.](img-nl/updates-preflight.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | Het **rapport**: plug-ins die met de nieuwe versie werken, plug-ins in quarantaine, eventuele blokkade. |
| 2 | [Update bevestigen]{.ui}: verschijnt niet als er iets **blokkeert**. |
| 3 | [Annuleren]{.ui}. |
:::

Het rapport vermeldt, **voordat** er iets is geïnstalleerd: hoeveel plug-ins compatibel blijven; welke **in quarantaine** gaan omdat ze nog niet met de nieuwe versie werken (ze worden niet verwijderd en **worden vanzelf weer ingeschakeld** zodra een update ze compatibel maakt); of er iets blokkeert. Mislukt de controle zelf, dan verschijnt er geen rapport: een foutmelding (“Starten van de update mislukt.” gevolgd door de reden) en de knop [Nu bijwerken]{.ui} is weer klikbaar.

Tijdens de installatie blijft de voortgangskaart zichtbaar, ook als u de taal van het paneel wijzigt of op [Controleren]{.ui} klikt: ze wordt gewoon in de nieuwe taal opnieuw getekend, en een tweede update kan niet worden gestart. De knoppen komen alleen terug bij een mislukking of weigering.

De stappen die voorbijkomen: **Controles → Back-up → Downloaden → Integriteit → Voorbereiding → Opstartcontrole → Omschakelplan → Omschakelen → Server opnieuw opstarten**. De server herstart: **log opnieuw in**. Het succes wordt pas gemeld wanneer de **nieuwe versie echt antwoordt**.

## 14.2. De beveiligingen

- **Een volledige back-up** wordt vooraf gemaakt.
- **Het gedownloade bestand wordt gecontroleerd**, en dat is **verplicht**: alleen het archief dat naar de versie is genoemd en in de ondertekende `SHA256SUMS` staat (Ed25519-handtekening, vastgezette sleutel) wordt toegepast. Nooit de “source”-zip van GitHub. Anders: “Deze release kan niet worden geverifieerd (geen controlesom voor het archief) en is niet toegepast.” met de reden.
- **De nieuwe versie wordt getest voordat ze in gebruik wordt genomen.** Start ze niet: “De nieuwe versie startte niet — automatisch teruggezet.”: de site werkt nog steeds, er valt niets te herstellen.
- **Verlaten bestanden worden opgeruimd**: die welke de oude versie leverde en de nieuwe niet meer bevat, worden verwijderd. Uw plug-ins en uw data worden nooit aangeraakt.
- **Uw data blijven behouden**: `DATA_WEB`, inloggegevens, statistieken, instellingen van Identiteit / Pagina's / Vormgeving. Het opnieuw verwerken van datasets is niet nodig.
- **Elke gepubliceerde versie is door de hele testreeks gegaan** voordat ze werd gebouwd.

::: tech
De **eerste** update naar een versie ≥ 1.57 wordt alleen met een controlesom geverifieerd (de ondertekeningssleutel zat nog niet in de oude versie); de volgende controleren de handtekening. De `.htaccess`-regels **buiten** het blok `# BEGIN LUMEN3D` / `# END LUMEN3D` overleven de updates; de update naar 1.57 vervangt **eenmalig** de `.htaccess` in de hoofdmap (typ dan een eventuele regel van de hoster opnieuw in, zoals `AddHandler`).
:::

| Bericht | Wat het betekent |
|---|---|
| U bent bij | Niets te doen. |
| Limiet van de GitHub-API bereikt | Te veel controles in korte tijd; probeer over enkele minuten opnieuw. |
| Kan GitHub niet bereiken | Netwerkprobleem aan serverzijde; probeer later opnieuw. |
| Nog geen versie gepubliceerd op GitHub | Er is nog geen versie gepubliceerd. |
| De certificaatopslag van PHP op deze host is onbruikbaar | Melden aan de persoon die de server beheert (bestand `cacert.pem` te uploaden). |
| Update met succes voltooid. De server is opnieuw opgestart — log opnieuw in. | Succes; [Begrepen]{.ui} sluit de kaart “Laatste update”. |
| De nieuwe versie startte niet — automatisch teruggezet. | De site is teruggekeerd naar de oude versie; er valt niets te herstellen. |
| De server antwoordt niet. Bekijk logs/update-pivot-*.log. | Herlaad; melden als het blijft duren. |
| Starten van de update mislukt. (reden) | De update is niet gestart of is gestopt; de reden tussen haakjes is vertaald (de technische details staan in het logboek van de server). Zie de veelvoorkomende redenen hieronder. |
| De server draait oudere code dan zijn bestanden | Banner bovenaan het tabblad: zie §14.6. |

De meest voorkomende redenen bij “Starten van de update mislukt.”:

| Getoonde reden | Wat te doen |
|---|---|
| de controles vooraf zijn mislukt | Start [Controleren]{.ui} opnieuw en probeer het dan nog eens. |
| het downloaden is mislukt · GitHub is niet bereikbaar · het archief van de versie kon niet worden gedownload | Netwerkprobleem aan serverzijde: probeer het later opnieuw. |
| de gedownloade versie kon niet worden geverifieerd · de handtekening van de versie ontbreekt of is ongeldig · het gedownloade archief komt niet overeen met zijn controlegetal | Het archief wordt uit veiligheid geweigerd: er is niets geïnstalleerd. Probeer het later opnieuw; blijft het zo, meld het dan. |
| onvoldoende vrije schijfruimte | Maak ruimte vrij op de server en start opnieuw. |
| een bestand kon niet worden geschreven: controleer de rechten van de map van de site (de update kan opnieuw worden uitgevoerd) | Start **Beveiliging › [Rechten herstellen]{.ui}** (§16.3) en start daarna opnieuw. |
| er loopt al een andere update | Wacht tot de eerste klaar is. |
| de nieuwe versie faalde bij de opstartcontrole | Niets te herstellen: de huidige versie blijft de site bedienen. Meld het bericht. |
| onverwachte fout: zie het serverlogboek | Geef het logboek door aan de persoon die de server beheert. |

## 14.3. De pagina “Release notes”

De knop [In een pagina openen]{.ui} opent in een nieuw tabblad `admpan.html?changelog=1`: een pagina **zonder menu**, om op uw gemak te lezen.

![De pagina Release notes: “Nieuw in deze update”.](img-nl/changelog-page.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | [Alles uitklappen]{.ui} (en [Alles inklappen]{.ui}). |
| 2 | Het label **nieuw**: een komende versie. |
| 3 | Het label **wordt geïnstalleerd**: de nieuwste. |
| 4 | De groep “Nieuw in deze update”. |
:::

Bent u bij: “Niets te installeren: u bent up-to-date.”. Elke versie, elke sectie en elk item klapt apart in. Tijdens het laden: “Release notes laden…”; bij mislukking: “Release notes niet beschikbaar.”.

## 14.4. De plug-ins bijwerken

Een kaart **Plug-in-updates** beantwoordt dezelfde vraag voor de modules: “{n} plug-in(s) bij te werken”, met [Alles bijwerken]{.ui} (één wachtwoord). Een plug-in waarvan de nieuwe versie een recenter platform vereist, staat in een tweede lijst, **“Updates die op het platform wachten”**, met de reden: hij wordt niet weggemoffeld. Dat is het geval voor **Advanced Studio** op een site van vóór 1.88.0: werk eerst het platform bij, daarna de plug-in.

Onder elke plug-in klapt **Wat is nieuw (n)** open: lees wat de update brengt voordat u haar start. Deze kaart verwerkt alleen de plug-ins van de officiële marketplace; die van een andere marketplace werkt u bij in het tabblad **Plug-ins** (§12.6).

![Plug-in-updates.](img-nl/updates-plugins.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | Het **aantal** te verwerken plug-ins. |
| 2 | Per plug-in: de geïnstalleerde versie en de versie waarnaar zou worden gegaan. |
| 3 | [Alles bijwerken]{.ui}: één wachtwoord voor de reeks. |
| 4 | **Wat is nieuw (n)**: de notities van de komende versies. |
:::

## 14.5. Het verwerkingspakket

De kaart **Verwerkingspakket** vergelijkt het pakket van de verwerkingsketen dat **hier is geïnstalleerd** met dat bij de **laatste GitHub-release**. Toestanden: “Het verwerkingspakket is up-to-date. (v0.23.3)” of “Nieuw verwerkingspakket: vX (hier: vY)” met [Het pakket downloaden]{.ui}.

Het wordt **op het verwerkingswerkstation geïnstalleerd, niet op deze server**: download het en vervang de map die daar wordt gebruikt. **Het platform hoeft niet te worden bijgewerkt** om een nieuwer pakket te krijgen. Is GitHub onbereikbaar: “GitHub kon niet worden bereikt om het verwerkingspakket te controleren.”.

## 14.6. Wanneer de server oudere code draait dan zijn bestanden

Na een update of een upload via SFTP gebeurt het dat de server **de oude code in het geheugen houdt**: de bestanden op schijf zijn nieuw, maar zij zijn het niet die antwoorden. Het paneel merkt dat en toont een gele banner bovenaan het tabblad **Updates**.

::: analogy
**Een boek dat al van buiten is geleerd.** PHP bewaart een “gecompileerde” kopie van elk bestand (de *opcache*) om sneller te zijn. Vervangt u het boek op de plank zonder dat het dit merkt, dan blijft het de oude uitgave opzeggen.
:::

![De banner “oudere code dan zijn bestanden” (Python-server).](img-nl/updates-stale-code.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | De titel: “De server draait oudere code dan zijn bestanden”. |
| 2 | De **twee versies**: die van de code die antwoordt, die van de bestanden. |
| 3 | De **oplossing** die bij uw server past (hier: `dev_server.py` herstarten). |
| 4 | [Opnieuw controleren]{.ui}. |
:::

De banner zegt bijvoorbeeld: “De server draait nog de code van versie 1.95.0, terwijl zijn bestanden versie 1.101.3 zijn. Plugins installeren wordt geweigerd tot dit is opgelost.”. Op een PHP-hosting voegt een regel “Details voor uw host: …” de ruwe feiten toe die u aan de host kunt doorgeven. De banner verdwijnt tijdens een update en wordt bij elke [Controleren]{.ui} opnieuw berekend.

### Wat te doen, naargelang de server

| Situatie | Wat het paneel doet | Wat u doet |
|---|---|---|
| **Python-server** (`dev_server.py`) | Hij meldt het alleen: hij herstart nooit vanzelf. | Stop `dev_server.py` en start hem opnieuw, en klik dan op [Opnieuw controleren]{.ui}. |
| **PHP-hosting**, gewoonlijk geval | De server herstelt zichzelf: hij zet de wachtende bestanden op hun plaats en leegt zijn kopie in het geheugen. Het tabblad controleert vanzelf opnieuw, tot 4 keer met 1,5 s ertussen. De knop [Automatisch proberen te herstellen]{.ui} wordt aangeboden. | Niets, als de banner verdwijnt; anders klikt u op de knop (hieronder). |
| PHP, andere processen houden de oude code vast | “PHP heeft zijn gecachete kopie losgelaten, maar andere PHP-processen van de host houden nog de oude vast. … Blijft de waarschuwing staan, vraag uw host dan PHP te herstarten.” | Wacht even; anders vraagt u de host PHP te herstarten. |
| PHP kan sommige bestanden niet wijzigen (ze horen bij een ander account) | Hij somt ze op, met “PHP draait als …”. | Upload ze opnieuw via SFTP, of vraag de host de PHP-gebruiker schrijfrechten te geven. |
| Een update is halverwege gestopt (code nieuwer dan de bestanden) | “Voer de update opnieuw uit (Controleren, dan updaten) …” | [Controleren]{.ui}, daarna [Nu bijwerken]{.ui}. |

### De knop “Automatisch proberen te herstellen”

::: steps
1. Klik op [Automatisch proberen te herstellen]{.ui} (alleen bij PHP-hosting). De knop toont “Bezig met herstellen…”.
2. De server zet de wachtende bestanden op hun plaats, leegt de opcache waar de host dat toestaat, vernieuwt de datum van de juiste bestanden en, als een bestand niet is geschreven, herstelt hij de rechten en **installeert hij de aanwezige versie opnieuw** (gedownload en geverifieerd als een update).
3. De kaart noemt wat er is gedaan, één regel per actie (bijvoorbeeld “Opcache: 12 bestanden geleegd”), en controleert dan opnieuw. Moet PHP zijn bestanden na enige tijd opnieuw inlezen, dan meldt de kaart dat (“Automatische controle om 14:32.”) en controleert het tabblad vanzelf opnieuw.
4. Succes: “De server draait nu de nieuwe code.”. Anders: “Er kon vanaf hier niets worden hersteld.”; ga dan naar de getoonde oplossing.
:::

::: warning
**Upload via SFTP: schakel “tijdstempels behouden” uit.** PHP leest een bestand alleen opnieuw in als de **datum** is gewijzigd. Een bestand dat met zijn oude datum is geüpload, wordt nooit opnieuw ingelezen: de oude code blijft in dienst. Schakel in uw SFTP-client de optie uit die de datum van de bestanden behoudt (of open het bestand in de bestandsbeheerder van uw host en sla het opnieuw op).
:::

::: note
**Een site die op een versie van vóór 1.84.1 is gebleven, kan zichzelf niet opsporen**: die controle bestond nog niet. Lijkt zo'n site een update te negeren, upload dan **eenmalig** met de hand de map `api/` van de nieuwe versie (datums niet behouden), of vraag de host de opcache te legen. Daarna verloopt elke update met één klik.
:::

## 14.7. De updatebron: officiële repository of fork

::: tldr
- Standaard volgt de site de **officiële repository**. **Heeft niemand u gevraagd dat te wijzigen, laat het dan zo.**
- Een **fork** is een versie van het platform die door iemand anders is aangepast en gepubliceerd.
- [Analyseren]{.ui} wijzigt niets; **overstappen** installeert alles opnieuw en vraagt de naam van de fork en uw wachtwoord.
:::

::: analogy
**Van garage veranderen.** De officiële repository is de garage van de constructeur. Een fork is een andere garage, die van hetzelfde model uitgaat en er eigen onderdelen aan toevoegt. U kunt erheen, maar hij zal **de hele** auto op zijn manier nakijken.
:::

De kaart **Updatebron** toont **Officieel** of **Fork**, de gevolgde repository en de vingerafdruk van zijn sleutel.

### Een fork analyseren

::: steps
1. Klik op [Bijwerken vanuit een fork…]{.ui}.
2. Plak het **Adres van de fork op GitHub**.
3. Klik op [Analyseren]{.ui} en lees het rapport. **Er wordt niets geïnstalleerd.**
:::

![Het analyserapport van een fork, vóór de overstap (fictief voorbeeld).](img-nl/tab-updates-source.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | De naam van de fork, zijn repository, en het label “GitHub-fork van de officiële repository” als GitHub dat bevestigt. |
| 2 | **Te installeren release**, **Nu geïnstalleerd**, **Gebaseerd op officieel**, **Bevroren kern**. |
| 3 | De **vingerafdrukken van de sleutels**: vergelijk ze met die welke de auteur van de fork heeft gepubliceerd. |
| 4 | De **waarschuwingen**, in het rood. |
| 5 | De bevestiging: de naam van de fork en het **Beheerderswachtwoord**. |
| 6 | [Overstappen naar deze fork en herinstalleren]{.ui}. |
:::

Wat de analyse controleert:

| Controle | Waarom het belangrijk is |
|---|---|
| De **handtekening** van de release, met de sleutel die de fork aankondigt | Bewijst dat de bestanden echt van zijn auteur komen. Zonder geldige handtekening is overstappen onmogelijk. |
| **Bevroren kern**: “identiek aan de officiële release”, “n onderdeel/onderdelen gewijzigd” of “niet vergelijkbaar” | De bevroren kern bundelt de updates, de controle van handtekeningen, de controle van plug-ins en het beveiligingsbeleid. Een fork hoort daar niet aan te komen. |
| Het **versienummer** | Een fork die **ouder** is dan uw site kan datasets die sindsdien zijn omgezet misschien niet meer openen. |
| De **geïnstalleerde plug-ins** | De lijst van die welke niet meer laden, en een waarschuwing als er geen weergavemodus overblijft. |

::: warning
**De code van de fork draait op uw server met volledige rechten.** De analyse bewijst *wie* die code heeft gepubliceerd, niet dat ze onschadelijk is. Stap alleen over naar een fork waarvan u de auteur kent.
:::

### Overstappen

Typ de naam van de fork en uw wachtwoord en klik op [Overstappen naar deze fork en herinstalleren]{.ui}. De herinstallatie is **geforceerd**: alle bestanden worden vervangen, ook als het versienummer gelijk is. Uw data, instellingen en wachtwoord blijven behouden.

- De versie wordt daarna met de naam van de fork getoond: `1.101.3-fork_mijnlab`.
- De **officiële updates stoppen**; versies en plug-ins komen van de fork.
- Het vakje [De geïnstalleerde plugins toch laten draaien (geforceerd, niet ondersteund door de fork)]{.ui}, aanwezig als er plug-ins bij betrokken zijn, voorkomt dat u ze bij de overstap kwijtraakt.
- Publiceert de fork een versie opnieuw met andere bestanden, dan zegt de kaart **GitHub-update** het en biedt [Alle bestanden nu herinstalleren]{.ui} aan.

**Is de herinstallatie niet afgerond?** De kaart toont **Overstap in behandeling**:

| Knop | Effect |
|---|---|
| [Nu herinstalleren]{.ui} | Start de herinstallatie opnieuw. |
| [Overstap annuleren]{.ui} | Keert terug naar de vorige bron. Onmogelijk als een deel van de bestanden al is vervangen: start dan de herinstallatie opnieuw. |

### De plug-ins van een andere editie

Elke plug-in is gemaakt voor een **editie**: de officiële, of die van een fork. Elders is hij `niet compatibel` en laadt hij niet. U kunt dat per plug-in omzeilen:

- op de **pagina van de plug-in**: [Forceren op dit platform (niet ondersteund)]{.ui}, daarna [Niet meer forceren]{.ui} om terug te gaan;
- in de **marketplace**: [Installatie forceren (niet ondersteund)]{.ui}.

Het label **`niet ondersteund (geforceerd)`** herinnert er voortdurend aan. Het forceren geldt alleen voor de **huidige bestanden** van de plug-in: veranderen die, dan vervalt het. Een plug-in die een andere *versie* van het platform vraagt, kan niet worden geforceerd.

### Terug naar de officiële repository

::: steps
1. Klik op [Terug naar de officiële repository…]{.ui}.
2. Lees de lijst van de plug-ins die **niet meer laden**, en de eventuele waarschuwing dat er geen weergavemodus overblijft.
3. Typ `official` (“Typ official om te bevestigen”) en dan uw wachtwoord.
4. Klik op [Terug naar de officiële repository en herinstalleren]{.ui}.
:::

De nieuwste officiële release wordt geïnstalleerd, **ongeacht het nummer**. De officiële plug-ins werken weer.

| Bericht van de kaart | Wat te doen |
|---|---|
| “Geen adres van een GitHub-repository (…).” · “Repository niet gevonden op GitHub (privé, hernoemd of verwijderd).” | Controleer het adres. |
| “De nieuwste release bevat geen fork.json: het is geen release van een Lumen3D-fork.” | Deze repository is niet bedoeld om gevolgd te worden. |
| “De release is niet ondertekend (geen SHA256SUMS.sig).” · “De handtekening van de release past niet bij de sleutel die de fork.json opgeeft.” | Dring niet aan: waarschuw de auteur van de fork. |
| “De fork is gewijzigd sinds de analyse: analyseer opnieuw.” | Klik op [Analyseren]{.ui} en lees het rapport opnieuw. |
| “Hier is een andere fork met dezelfde naam geïnstalleerd: ga eerst terug naar de officiële repository.” | Ga via de officiële repository en stap dan over. |
| “Deze PHP-server kan geen handtekeningen controleren (de sodium-extensie ontbreekt): vraag de host om ze in te schakelen.” | Vraag de hoster de extensie `sodium` in te schakelen. |

# 15. Verwerkingsketen — nieuwe data voorbereiden

::: chapter-intro
- Dit tabblad verwerkt **niets** op de server: u **downloadt een pakket**.
- Het pakket draait op een **krachtige computer**, meestal het analysewerkstation.
- De geproduceerde map stuurt u daarna via het tabblad **Importeren**.
:::

![Het tabblad Verwerkingsketen: het traject van de data en de twee edities.](img-nl/tab-pipeline.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | Het **traject van de data** in vier stappen. |
| 2 | “Geleverd met platform vX”: de versie van het pakket die met deze site wordt meegeleverd. |
| 3 | **Lichte editie** (aanbevolen). |
| 4 | **Volledige editie** (offline). |
| 5 | [Downloaden]{.ui}. |
:::

**Waarom scheiden?** Een volume converteren vraagt enorm veel werkgeheugen: reken op ongeveer **32 GB RAM** voor een volume van 3789 × 3789 × 178. Geen enkele gedeelde webserver kan dat.

## 15.1. Het principe

| Stap | Wat het is |
|---|---|
| **Ruwe bestanden** | Wat uit de microscoop komt: `.ims` voor volumes, Excel-export voor tracking, `.tif` voor foto's |
| **`RUN.bat`** | De starter, op een Windows-werkstation |
| **Dataset** | Wat het pakket produceert: opgedeelde volumes, foto, trajecten |
| **`DATA_WEB\`** | De map van de server: de dataset verschijnt meteen in de catalogus |

Het pakket bevat **twee pipelines** (volumes met tracking, trackinganalyse), de **import van 2D-foto's**, voorbeeldinvoer (meteen bruikbaar om te oefenen) en een starter die **zijn eigen integriteit controleert** (SHA-256).

::: note
**Twee nummers, en dat is normaal.** De kop van het tabblad toont `pipeline v0.23.3` en de starter `pack v0.23.3`: de versie **van het pakket**, niet die van de site. Sinds 0.23.0 schrijft de pipeline standaard **formaat 6** en kan hij ook formaat 4 of 5 maken (optie `--format`). Een dataset die hij maakt, heeft geen stap nodig in **Data-updates**. Hij **behoudt de curatie** die in het paneel is gedaan wanneer een dataset opnieuw wordt verwerkt (verborgen, naam, oriëntatie…) en **publiceert alles of niets**.
:::

Wanneer een nieuwere versie van het pakket wordt gepubliceerd, verschijnt bovenaan een **banner**: “Nieuwe versie van het pakket: v… — Deze server biedt v… aan. Download hieronder de nieuwe versie; het platform zelf hoeft hiervoor niet te worden bijgewerkt.” met [Download v…]{.ui}; voor de lichte editie houdt [Geïnstalleerde versie]{.ui} het pakket van de server bereikbaar.

Terwijl het tabblad de status van de pakketten uitleest, toont de downloadknop “Controleren…”. Mislukt dat uitlezen: “Kan de status van de verwerkingspakketten niet uitlezen.” met een knop [Opnieuw proberen]{.ui}. Dat betekent niet dat de edities ontbreken: alleen het uitlezen is mislukt.

## 15.2. Welke editie kiezen

Eén vraag: **heeft het verwerkingswerkstation internettoegang?**

| | **Lichte editie** *(aanbevolen)* | **Volledige editie** *(offline)* |
|---|---|---|
| Voor wie | Werkstation met internet | Werkstation zonder netwerk, of een vast te leggen omgeving |
| Grootte | ~3 MB | ~70 MB (≈ 200 MB uitgepakt) |
| Internet | **eenmalig**, bij de eerste start | **nooit** |
| Python | door het pakket geïnstalleerd, los van het systeem | meegeleverd, versies vastgezet |

De lichte editie wijzigt **nooit** de Python die al op het werkstation staat.

::: warning
De volledige editie is bij de op GitHub gepubliceerde versie gevoegd, niet bij de site. Is ze niet beschikbaar, dan meldt het paneel dat (“Deze editie is niet bijgevoegd bij de laatst gepubliceerde versie. Gebruik de lichte editie…”) en blijft de lichte editie te downloaden.
:::

## 15.3. Hoe u het gebruikt

![De kaart “Gebruik”.](img-nl/tab-pipeline-usage.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | De drie stappen van het **gebruik**. |
| 2 | De waarschuwing: de naam van het Excel-bestand moet het interval tussen beelden bevatten. |
:::

::: steps
1. Pak het archief uit op het verwerkingswerkstation en dubbelklik op **`RUN.bat`**.
2. Zet de `.ims` in `input\` en de Excel-exports in `tracking\DATA\<monster>\`.
3. Kopieer de geproduceerde map naar de `DATA_WEB\` van de server, **of sleep haar, zonder FTP-toegang, naar het tabblad Importeren** (hoofdstuk 4). Ze verschijnt meteen in de catalogus.
:::

::: warning
**De naam van het Excel-bestand moet het interval tussen beelden bevatten** (bijvoorbeeld `30min`): de analyse leest daaruit haar tijdbasis.
:::

Het menu van de starter biedt: **[1]** Preprocessing van Imaris-volumes (`.ims` → `output\`, tracking inbegrepen); **[2]** Imaris-trackinganalyse (Excel → `tracking\OUTPUT\`); **[3]** Import van 2D-foto's (`.tif` → `output\2d\`); **[4]** Een tracking aan een reeds verwerkte dataset koppelen; **[5]** Alleen de omgeving controleren; **[0]** Afsluiten.

::: warning
**Pakket van vóór 0.23.3: de tracking van Live-reeksen werd overgeslagen.** Met een oud pakket produceerde optie **[1]** tijdreeksen **zonder hun celtracking**, zonder enig bericht. Download het huidige pakket en verwerk de reeks opnieuw, of koppel de tracking met optie **[4]**.
:::

::: tip
**Zodat biologen de ruwe intensiteiten kunnen analyseren.** Bij optie **[1]** vraagt de starter (in het Frans) “Generer aussi les archives de telechargement (plus long) ?”, dat wil zeggen of de downloadarchieven er ook bij moeten. Antwoord `o` (oui, ja): de map `download/` van de dataset krijgt dan onder meer een **originele TIFF** (ruwe intensiteiten, zonder achtergrondaftrek). Naast het Download Center leest ook de weergave Geavanceerd van de Studio (de plug-in Advanced Studio) die TIFF: zijn kaarten dragen het label **TIFF** in “Openen uit bibliotheek…”, en alleen de nodige doorsneden worden gedownload. Zonder die TIFF werkt hij op het verwerkte volume (achtergrond afgetrokken, 8-bit).
:::

::: note
**Een dataset die bezet is op het moment van publiceren.** Houdt de server bestanden van de dataset open op het moment van publiceren, dan wacht de pipeline tot **2 minuten**. Daarna blijft de gepubliceerde dataset intact en wordt de voltooide voorbereiding bewaard in `DATA_WEB\.unpublished_<type>__<map>`; de console toont het commando dat haar publiceert zonder alles opnieuw te verwerken: `run_preprocess.py --publish-staged "<deze map>"`.
:::

::: see
Het detail van wat elke stap doet (ruisverwijdering, piramide, bricks, tracking) staat in de **volledige documentatie**, hoofdstukken 4 tot 8.
:::

# 16. Beveiliging — wachtwoord en rechten

::: chapter-intro
- Het wachtwoord wijzigen vraagt het **oude**.
- Een wijziging **logt al uw andere sessies uit**.
- Het wachtwoord wordt **nooit** leesbaar opgeslagen.
:::

![Het tabblad Beveiliging.](img-nl/tab-security.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | **Wachtwoord wijzigen**: huidig, nieuw, bevestiging. |
| 2 | **Veilige opslag**: hoe het wordt bewaard. |
| 3 | **Bestandsrechten**: de status, en [Rechten herstellen]{.ui}. |
| 4 | [Wachtwoord wijzigen]{.ui}. |
:::

## 16.1. Het wachtwoord wijzigen

Vul de drie velden in en klik op [Wachtwoord wijzigen]{.ui}. U moet het oude kennen: zo kan iemand die uw geopende sessie vindt u niet buitensluiten.

- **Minstens 8 tekens** (“Wachtwoord te kort (minimaal 8 tekens).”).
- Andere berichten: “De wachtwoorden komen niet overeen.”, “Het huidige wachtwoord is onjuist.”, “Wijzigen van het wachtwoord mislukt.”, daarna “Wachtwoord gewijzigd ✓”.
- U **blijft ingelogd**, maar **alle andere sessies worden gesloten**. De reeds opgeslagen wachtwoorden worden bij de volgende aanmelding opnieuw gehasht met een hogere kost.

::: tip
Mik op **12 tekens of meer**. Een zin die u makkelijk onthoudt is beter dan een ingewikkeld woord: `microscoop-embryo-2026` is veel sterker dan `M1cr0!`.
:::

## 16.2. Hoe het wachtwoord wordt opgeslagen

- **Nooit leesbaar.** De server bewaart er alleen een onomkeerbare vingerafdruk van (PBKDF2-HMAC-SHA256 met salt). Uit de vingerafdruk komt men niet terug bij het wachtwoord.
- **Het bestand met de inloggegevens wordt nooit geserveerd.** Zelfs door zijn exacte adres te typen krijgt men een fout.
- **Wordt het bestand verwijderd**, dan stelt het paneel voor een wachtwoord aan te maken: dat is de nooduitgang (bijlage B).
- **Het eerste aanmaken kan nooit** een bestaand wachtwoord **overschrijven**.
- **Herhaalde pogingen worden afgeremd** (§1.4) en sessies duren 8 uur.

## 16.3. De rechten herstellen

Nuttig bij sommige gedeelde hostings, waar de site onder een ander systeemaccount draait dan dat van de FTP: door de site aangemaakte bestanden worden onleesbaar of niet wijzigbaar. **Symptoom:** een opslag mislukt zonder duidelijke reden.

De statusregel zegt bijvoorbeeld “PHP (www-data) ≠ eigenaar van de site (…)” of “PHP draait als de eigenaar van de site (…)”. Klik in het eerste geval op [Rechten herstellen]{.ui}: de bewerking is ongevaarlijk en past de juiste rechten opnieuw toe (toast “{n} items gecorrigeerd ({failed} mislukt).”). Blijven er mislukkingen, dan noemt het bericht tot **drie** van de betrokken paden (gevolgd door “…” als er meer zijn): geef ze door aan de hoster. De privéopslag van de server (sessies, pogingentellers, vergrendelingen, geheimen) krijgt rechten die alleen de eigenaar voorbehouden zijn (`0700` voor mappen, `0600` voor bestanden): dat is zo bedoeld. Op een Windows-server: “Windows-host: POSIX-rechten zijn niet van toepassing.”: niets te doen.

# 17. Documentatie — de gidsen van het platform

::: chapter-intro
- Hier vindt u **dit document**, en alle andere die worden gepubliceerd.
- Ze komen uit de **repository van het project**: een gecorrigeerde gids komt aan **zonder update van de site**.
- **Uw taal** wordt vanzelf gekozen.
:::

![Het tabblad Documentatie.](img-nl/tab-docs.png){.shot width=88%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | [Vernieuwen]{.ui}: leest de lijst opnieuw uit de repository. |
| 2 | Een **kaart per document**, alle talen en versies samen. |
| 3 | De voorgestelde **taal** (de uwe wordt vanzelf gekozen). |
| 4 | [Lezen]{.ui}: opent het document in het paneel; ernaast [Downloaden]{.ui}. |
| 5 | [Vorige versies]{.ui}. |
:::

## 17.1. Waar die documenten vandaan komen

Niet van deze installatie: ze worden in de repository gepubliceerd en bij het tonen opgehaald. Kan de server GitHub niet bereiken, dan wordt de lijst niet getoond en zegt een banner waarom (“Kan GitHub niet bereiken om de lijst met documenten te lezen.”); dat is geen storing van de site, alleen van deze lijst. Andere berichten: “Limiet van de GitHub-API bereikt…”, “De map DOCS/ bestaat nog niet in de repository.”.

De lijst wordt **tien minuten** in het geheugen bewaard: een zojuist gepubliceerd document kan even op zich laten wachten. [Vernieuwen]{.ui} dwingt het opnieuw lezen af. Na een fout van GitHub probeert de server het na **een minuut** opnieuw (**vijf minuten** als de limiet van GitHub is bereikt) en blijft hij intussen de laatst goed gelezen lijst tonen, als hij die heeft.

## 17.2. De taal kiezen en lezen

De beschikbare talen (Français, English, Nederlands, Español, Deutsch, Italiano, Português, Meertalig) verschijnen als knoppen. De keuze volgt deze volgorde: **uw interfacetaal**, anders **Engels**, anders **Meertalig**, anders de eerste beschikbare: nooit een lege kaart omdat een vertaling ontbreekt.

[Vorige versies]{.ui} klapt de oudere edities uit: een gecorrigeerd document **vervangt de oude niet**, het komt erbij. [Lezen]{.ui} toont het document in het paneel; [Nieuw tabblad]{.ui} opent het groot, [Sluiten]{.ui} sluit weer.

::: note
**Niet alle formaten kunnen worden getoond.** Pdf, afbeeldingen (`png`, `jpg`) en tekst (`txt`, `md`) lees je in het paneel. De andere (Word, rekenblad, archief) hebben geen knop [Lezen]{.ui}: ze worden gedownload. Dit is een veiligheidskeuze.
:::

## 17.3. Een document publiceren

Voorbehouden aan de persoon die de repository beheert, maar goed om te weten om het juiste te vragen. Een document wordt gepubliceerd door een bestand in de map `DOCS/` van de repository te zetten, met een strenge naamregel:

```
261102 - GUIDE-ADMIN - NL.pdf
└─┬──┘   └────┬────┘   └┬┘
  │           │         └── de taal
  │           └──────────── de id van het document, dezelfde van versie tot versie
  └──────────────────────── de datum JJMMDD: dat is het versienummer
```

- **De datum** rangschikt de versies: de recentste wordt voorgesteld, de andere blijven bereikbaar. Deze handleiding, gedateerd **2 november 2026**, wordt “de recentste” ten opzichte van de vorige edities.
- **De id** moet van versie tot versie **identiek** blijven, anders ziet het paneel er twee verschillende documenten in.
- Een bestand dat de regel niet volgt, wordt onderaan het tabblad **als genegeerd gemeld** (“Genegeerde bestanden (naam voldoet niet)”): een tikfout valt op.

# Bijlage A — Eerste installatie

::: chapter-intro
- Ze geldt alleen voor de **allereerste ingebruikname** van een nieuwe site.
- Een wizard in **5 stappen**; alleen de eerste is verplicht.
- Het wachtwoord van stap 1 dient ook voor de plug-ininstallaties van stap 5.
:::

Als er geen beheerdersaccount bestaat, start het openen van `admpan.html` de **Begeleide installatie**. Een balk van 5 segmenten toont de voortgang; onderaan: [Terug]{.ui}, [Overslaan]{.ui}, [Volgende]{.ui} (daarna [Voltooien]{.ui}). Klikt u op [Overslaan]{.ui}, dan eindigt de wizard meteen: de reeds ingevoerde waarden blijven behouden, **de volgende stappen worden niet uitgevoerd** (dus **er wordt geen plug-in geïnstalleerd** als u vóór stap 5 overslaat: doe dat in Plug-ins › Marketplace).

## Stap 1 — Beheerdersaccount

![Wizard, stap 1.](img-nl/wizard-1-account.png){.shot width=75%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | De **voortgang** (5 segmenten). |
| 2 | **Gebruikersnaam** (standaard `admin`). |
| 3 | **Nieuw wachtwoord**: **minstens 8 tekens**. |
| 4 | **Wachtwoord bevestigen**. |
| 5 | [Volgende]{.ui}. |
:::

Dit is **de enige verplichte stap**. Het aanmaken is **exclusief**: het kan nooit een bestaand account overschrijven (“Er bestaat al een wachtwoord. Herlaad de pagina om in te loggen.”). Daarna wordt de sessie geopend: u hoeft niet opnieuw in te loggen. Fouten: “Wachtwoord te kort (minimaal 8 tekens).”, “De wachtwoorden komen niet overeen.”.

## Stap 2 — Identiteit

![Wizard, stap 2.](img-nl/wizard-2-identity.png){.shot width=75%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | **Naam van de instantie**. |
| 2 | **Organisatie** (optioneel). |
| 3 | **Object (enkelvoud)** en **(meervoud)**: het woord voor uw studieobjecten. |
| 4 | [Overslaan]{.ui}. |
:::

Later te wijzigen in **Identiteit** (hoofdstuk 8).

## Stap 3 — Thema

![Wizard, stap 3.](img-nl/wizard-3-theme.png){.shot width=75%}

Een **merkkleur** uit zes (groen voorgeselecteerd). Later te verfijnen in **Vormgeving** (hoofdstuk 9).

## Stap 4 — Teksten

![Wizard, stap 4.](img-nl/wizard-4-texts.png){.shot width=75%}

De **slogan** en de **voettekst**. Later te wijzigen in **Identiteit**.

## Stap 5 — Plug-ins

![Wizard, stap 5.](img-nl/wizard-5-plugins.png){.shot width=40%}

::: legend
| n | wat het is |
|-|----------------------|
| 1 | De groep **Weergave** (de weergavemodi). |
| 2 | De groep **Kanalen**. |
| 3 | De groep **Gereedschap**. |
| 4 | De groep **Studio** (Advanced Studio). |
| 5 | Een aanbevolen plug-in, **al aangevinkt**. |
| 6 | [Voltooien]{.ui}. |
:::

De lijst, gegroepeerd per **Weergave / Kanalen / Gereedschap / Studio**, komt uit de ondertekende catalogus (“Catalogus laden…”). De aanbevolen plug-ins staan **al aangevinkt**; vink uit wat u niet nodig hebt. Een niet-compatibele plug-in is grijs “(niet compatibel)”. Is de catalogus onbereikbaar: “Catalogus niet beschikbaar — u kunt plug-ins later installeren via het tabblad Catalogus.”; dat is nu het tabblad **Plug-ins**, knop [Marketplace]{.ui}.

[Voltooien]{.ui} installeert de selectie (“Plug-ins installeren…”, “{n} plug-in(s) geïnstalleerd.”) en opent het paneel. **Het wachtwoord van stap 1 machtigt deze installaties**: er wordt niets tweemaal gevraagd.

::: note
De wizard schrijft alleen het merk, het object, de organisatie, de voettekst en het gekozen thema.
:::

# Bijlage B — Als er iets misgaat

::: chapter-intro
- Bijna alles is **terug te draaien** met een knop “Herstellen” of “Reset”.
- Een onderbroken overdracht **hervat** als u dezelfde map opnieuw sleept.
- De berichten “automatisch teruggezet” **vragen niets** van u.
:::

### “Ik ben het beheerderswachtwoord vergeten”

Het is **onmogelijk** het terug te vinden: de server bewaart er alleen een onomkeerbare vingerafdruk van. De oplossing vereist toegang tot de bestanden van de server (FTP, SFTP, bestandsbeheer van de hoster):

::: steps
1. Verwijder, of liever **hernoem**, het bestand `api/admin_credential.json`.
2. Open `admpan.html` opnieuw: de wizard voor de eerste installatie verschijnt weer.
3. Maak een nieuw wachtwoord aan.
:::

**Er gaat verder niets verloren**: geen datasets, geen pagina's, geen instellingen. In dat korte tijdsbestek zou iedereen die de pagina opent het account in uw plaats kunnen aanmaken: doe het dus in één keer.

### “Te veel pogingen. Probeer het over N min opnieuw.”

Na 10 mislukte pogingen in 15 minuten is de toegang 15 minuten geblokkeerd; het bericht geeft de resterende wachttijd in minuten. Wacht en ga dan verder met het juiste wachtwoord. Achter een proxy: zie §1.4.

### “Ik heb iets gewijzigd en de site is stuk”

| Tabblad | Hoe terug te gaan |
|---|---|
| **Identiteit** | [Herstellen]{.ui} |
| **Vormgeving** | [Herstellen]{.ui} |
| **Pagina's** | [Standaard]{.ui} in de editor, daarna **Publiceren** |
| **Juridisch** | [Herstellen]{.ui} |
| **Soorten data** | [Standaardnamen]{.ui}, daarna [Opslaan]{.ui} |
| **Datasets** | [↺ Herstellen]{.ui} (vóór het opslaan); het oogje schakelt u weer om |
| **Data-updates** | Het kruisje **annuleren**: de dataset blijft zoals hij was |
| **Importeren** | [Verwijderen]{.ui} wist de verzonden bestanden (nooit een gepubliceerde dataset) |

### “Een dataset verschijnt niet in de lijst”

1. Kijk naar de filters: [Verborgen]{.ui} en [Import]{.ui} verbergen rijen; ga terug naar [Alle]{.ui}.
2. Komt hij van een **import**: [Publiceren]{.ui}, **zet daarna de zichtbaarheid aan** (een via Importeren gepubliceerde dataset is standaard verborgen).
3. Controleer of hij echt in `DATA_WEB/3d/`, `DATA_WEB/2d/` of `DATA_WEB/live/` staat (opgelegde mapnamen; een *soort* hernoemen verandert alleen de weergave) en of zijn map een `metadata.json` bevat.
4. Herlaad de pagina. Er is **geen catalogus om opnieuw te genereren**.

Als op een PHP-hosting het tabblad volledig leeg is, kon het antwoord van de lijst niet worden gelezen: vraag de persoon die de server beheert `api/datasets.php?action=list` te controleren.

### “⚠ Metadata onleesbaar” op een regel van Datasets

**Oorzaak:** het bestand `metadata.json` van die dataset is beschadigd, of wordt nog gekopieerd. Een klik opent het niet en er wordt niets gewijzigd. **Oplossing:** wacht tot een lopende kopie klaar is en herlaad dan. Blijft het label staan, kopieer de map dan opnieuw naar de server of importeer haar opnieuw (§3.2).

### “Mijn import is gestopt” / “Verbinding verbroken”

- **Verbinding verbroken**: niets te doen, de overdracht hervat vanzelf zodra het netwerk terug is.
- **Onderbroken import** (tabblad gesloten, storing): **sleep dezelfde map opnieuw**. Hij hervat tot op het blok nauwkeurig. Zonder hervatting maakt de server de ruimte na **7 dagen** vrij.
- **Onvoldoende schijfruimte**: maak ruimte vrij en sleep dan opnieuw.
- **Een validatie mislukt** (`missing_pack`, `truncated_pack`…): sleep de map opnieuw om te versturen wat ontbreekt, en klik daarna opnieuw op [Controleren]{.ui}.

### “De optie De server is grijs in Data-updates”

De hosting kan WebP niet lezen of schrijven, heeft geen NumPy (Python-server) of zlib, of beperkt het geheugen of de tijd te sterk. De tooltip geeft de reden. **Gebruik [Deze browser]{.ui}**: hij hangt niet af van wat de server kan.

Ook een **PHP**-hosting voert sinds **1.101.0** alle stappen uit. Zegt de tooltip “op deze server draait deze update in de browser”, dan is het platform onvolledig of oud: werk het bij (hoofdstuk 14).

### “Nog geen conversie op de achtergrond”

**Oorzaak:** er is sinds 20 minuten geen geplande taak langsgekomen op deze hosting. **Oplossing:** stel hem in (§5.11). Bestaat hij al, kijk dan wat het adres antwoordt in het logboek van de cron-dienst:

| Antwoord | Wat het betekent | Wat te doen |
|---|---|---|
| `"ok":true` | De ronde heeft plaatsgevonden (`"busy":true`: een andere ronde werkte al). | Niets: het vak zal het zeggen. |
| `403` · `bad_token` | Het adres is vervangen of vergeten, of verkeerd overgenomen. | Maak een nieuw adres aan. |
| `503` · `not_installed` | De update van het platform is onvolledig, of PHP houdt de oude code vast. | Start de update opnieuw, of zie §14.6. |
| `500` · `run_failed` | De ronde is afgebroken. `reason` zegt waarom; `fate` zegt of de dataset opnieuw wordt geprobeerd (`retry`) of opzij wordt gezet (`failed`). | Lees het vak van het tabblad (§5.11). |
| `500` · `internal_error` | Een fout vóór het werk. `reason` geeft de woorden van de server. | Geef `reason` door aan wie het platform onderhoudt. |

### “Conversie op de achtergrond gestopt”: een dataset die opzij is gezet

**Oorzaak:** een fout, of twee afbrekingen op rij door de hoster (geheugen, tijd). De andere datasets gaan door. **Oplossing:** lees de reden en klik op [Opnieuw op de achtergrond]{.ui}. Komt ze terug, converteer die dataset dan in [Deze browser]{.ui}: de al gedane eenheden blijven behouden. Voeg voor hulp de tekst van **Technische details** bij (§5.11).

### “Call to undefined function link()” (of een andere functie)

**Oorzaak:** sommige hosters schakelen PHP-functies uit (`link`, `chmod`, `set_time_limit`…). Vóór **1.101.3** stopte de conversie bij de laatste stap. **Oplossing:** werk het platform bij (hoofdstuk 14) en klik op [Opnieuw op de achtergrond]{.ui} of [Bijwerken]{.ui}: alleen de laatste stap wordt overgedaan.

### Data-integriteit zegt “v4”, maar bij de updates wordt niets voorgesteld

**Oorzaak:** meestal dateert het getoonde resultaat van vóór de conversie. **Oplossing:** ga terug naar het tabblad, de rij wordt vanzelf opnieuw gelezen (§7.3), of klik op [Opnieuw uitvoeren]{.ui}. Staat de dataset in **Te controleren** (§5.3), dan heeft hij een probleem: de reden staat ernaast.

### “Mijn adres is door de hoster geblokkeerd tijdens een data-update”

Laat **één enkel tabblad** open, herstart niet in een lus, wacht: de netwerkregelaar vertraagt vanzelf (maximaal 6 verzoeken tegelijk) en gaat weer door. Houdt de blokkade aan, neem dan contact op met de hoster.

### “Mijn adres is geblokkeerd bij het openen van de viewer”

**Oorzaak:** versie **1.87.0** van het platform stuurde bij het openen van de viewer een salvo verzoeken (247 voor een 3D-volume), dat een hoster die pieken blokkeert voor een aanval aanziet. **Oplossing:** werk het platform bij naar **1.87.1 of hoger** (hoofdstuk 14): de bestanden van de plug-ins worden dan een week door de browser bewaard, hoogstens zes tegelijk opgevraagd, en die van de Studio pas bij haar eerste opening. Een tweede bezoek vraagt geen enkel pluginbestand meer op. Is uw adres nog steeds geblokkeerd, vraag de hoster het vrij te geven.

### “De server draait oudere code dan zijn bestanden”

**Oorzaak:** na een update of een upload via SFTP houdt de server de oude code in het geheugen. Plug-ininstallaties worden geweigerd zolang dat duurt. **Oplossing:** volg de oplossing die de banner van het tabblad Updates toont (§14.6).

### “Een functie is uit de viewer verdwenen”

Kijk in het tabblad **Plug-ins**: de plug-in is waarschijnlijk uitgeschakeld, of na een wijziging van zijn bestanden **niet vertrouwd** geworden (§12.5). In het voorbeeld van Datasets ontbreken de plug-ins “alleen pagina”: dat is normaal (§12.7).

### “De weergave Geavanceerd verschijnt niet in de Studio”

**Mogelijke oorzaken:** de plug-in **Advanced Studio** is niet geïnstalleerd of is uitgeschakeld (tabblad Plug-ins); het platform is ouder dan **1.88.0** (de marketplace markeert hem als `niet compatibel`); de Studio is geopend op een **2D-foto**, in een paneel van *Vergelijken* of in het voorbeeld van Datasets, waar deze plug-in niet wordt geladen (§12.7). **Knop [Geavanceerd]{.ui} aanwezig maar grijs:** de figuur is geen doorsnede langs een as (schuin vlak), het is een figuur van *Vergelijken*, of het is een doorsnede van een gestabiliseerde reeks; een tooltip geeft de reden. **Oplossing:** installeer of activeer de plug-in, werk het platform bij, of open de figuur vanuit de viewer op de volledige pagina, met een XY-, XZ- of YZ-doorsnede of de z-stackbrowser.

### “Dit bestand kan niet worden geïmporteerd. Er is niets geschreven.” (Pagina's importeren / exporteren)

**Oorzaak:** het paginabestand komt van een **nieuwer** platform dan deze site, gebruikt een nieuwer bestandsformaat, of is onleesbaar. De controlelijst zegt welke van de drie (“… werk deze site eerst bij.”). **Oplossing:** werk deze site bij (hoofdstuk 14) en importeer dan opnieuw (§10.12). Zijn maar enkele pagina's geblokkeerd, dan kunnen de andere worden geïmporteerd.

### “Mijn als .zip verstuurde plug-in, of die van een andere marketplace, doet niets”

**Oorzaak:** hij wacht op uw goedkeuring: hij draagt het label **niet vertrouwd**. **Oplossing:** keur hem goed in het tabblad **Plug-ins** (§12.5) en herlaad dan de viewer.

### “Overstap in behandeling” in Updates

**Oorzaak:** de site heeft van bron gewisseld, maar de herinstallatie is niet afgerond. **Oplossing:** [Nu herinstalleren]{.ui}, of [Overstap annuleren]{.ui} als de knop wordt aangeboden (§14.7).

### “De Python-server is gestopt tijdens de update”

**Oorzaak:** op een **Python**-server die is blijven staan op een versie van 1.42.5 tot 1.98.1 kon de update met één klik niet slagen: de server stopte, of keerde terug naar de oude versie. **Oplossing:** start `dev_server.py` opnieuw en laat **eenmalig met de hand** de bestanden van een versie 1.98.2 of nieuwer installeren. Daarna verloopt elke update met één klik. PHP-hostings hebben er geen last van.

### “Een opslag mislukt zonder duidelijk bericht”

Probeer **Beveiliging › [Rechten herstellen]{.ui}** (§16.3): het is de meest voorkomende oorzaak bij gedeelde hostings.

### “De update is mislukt”

Zegt het bericht “automatisch teruggezet”, dan **hoeft u niets te doen**: de site is teruggekeerd naar zijn vorige versie. Probeer het later opnieuw, of meld het foutbericht.

### “De afbeelding is minder scherp dan verwacht”

**Oorzaak:** bij een dataset in formaat 6 staat het vakje [Snel laden]{.ui} standaard aan: het volume wordt dan in WebP-kwaliteit 30 getoond, wat lichter is. **Oplossing:** zet het vakje uit in de sectie Renderkwaliteit van het voorbeeld. De verliesvrije resoluties worden dan geladen (grotere downloads). Deze keuze geldt alleen voor deze browser.

### “Kwaliteit {quality} niet beschikbaar” of het vakje ontbreekt

**Oorzaak:** het vakje [Snel laden]{.ui} bestaat alleen voor een dataset in **formaat 6**; een dataset in formaat 5 toont de lijsten Resolutie en Kwaliteit. **Oplossing:** kies een andere resolutie in de lijst.

### “Het voorbeeld toont een lager niveau dan ik koos”

**Oorzaak:** de grafische kaart heeft niet genoeg geheugen voor het gekozen niveau. De viewer toont dan het eerstvolgende grovere niveau; de regel “Getoond op …” zegt welk niveau dat is. **Oplossing:** er is niets in te stellen: het geheugen van de kaart wordt automatisch vastgesteld (hoofdstuk 3, §3.3).

### “De browser heeft de pagina een 3D-context geweigerd (WebGL)”

**Oorzaak:** na een crash van het grafische stuurprogramma blokkeert de browser WebGL voor de site tot hij volledig opnieuw is gestart. **Oplossing:** sluit de browser helemaal af en open de pagina opnieuw. Blijft het zo, controleer dan of de hardwareversnelling aan staat.

### “In een ander tabblad” of “Gedeeld quotum”

**Oorzaak:** een ander tabblad van dezelfde browser werkt dezelfde dataset bij, of meerdere tabbladen werken tegelijk. **Oplossing:** niets te doen. Volg de update in het andere tabblad, of sluit dat tabblad als u niet wilt dat het meewerkt.

### “De update herstart steeds, maar houdt niet op”

**Oorzaak:** de hoster of het netwerk is onstabiel en de fouten blijven terugkomen. **Oplossing:** wacht. Na vijf herstarts zonder nieuwe eenheid stopt de update: klik op [Opnieuw proberen]{.ui}, of kies [Deze browser]{.ui} als de uitvoerder op de server faalt.

### “De server kan het journaalbestand van deze update niet vergrendelen”

Of “De server kon deze update niet vergrendelen…”. **Oorzaak:** de server kan het slot van de data-update niet aanmaken in `uploads/migrations/`, bij gebrek aan schrijfrechten of omdat een **map** de plaats van het bestand `<…>.lock` inneemt. Zonder slot start de update niet, uit veiligheid. **Oplossing:** verwijder die map als ze bestaat, of start **Beveiliging › [Rechten herstellen]{.ui}** (§16.3) en klik daarna op [Opnieuw proberen]{.ui} (§5.9).

### “HTTP 500” of “PHP stopped” bij Data-integriteit

**Oorzaak:** op een PHP-host heeft de controle de tijds- of geheugenlimiet overschreden, of PHP heeft een fatale fout gemeld. **Oplossing:** geef de melding door aan de persoon die de server beheert (het PHP-foutenlogboek bevat de details), en klik daarna op [Opnieuw controleren]{.ui}.

### De ruimte verandert niet in Opslag

**Oorzaak:** het resultaat wordt **tien minuten** bewaard. **Oplossing:** klik op [Opnieuw berekenen]{.ui}.

### “Het paneel is onleesbaar / de keuzemenu's zijn wit op wit”

Doe een **geforceerde herlaadbeurt**: <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>R</kbd> (Windows) of <kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>R</kbd> (Mac). De browser bewaart soms oude bestanden in het geheugen.

### “Dit tabblad kon niet worden geladen. Herlaad de pagina.”

**Oorzaak:** de code van het tabblad kon niet worden geladen of stopte bij het openen (bijvoorbeeld na een netwerkonderbreking). **Oplossing:** klik bovenaan het tabblad op [Opnieuw proberen]{.ui}; komt het bericht terug, doe dan een geforceerde herlaadbeurt (vorige vermelding).

### “Uw sessie is in een ander tabblad gewijzigd. Herlaad deze pagina en probeer het opnieuw.”

**Oorzaak:** u bent opnieuw ingelogd in een ander tabblad van de browser; dit tabblad houdt een verouderd beveiligingstoken en de automatische nieuwe poging was niet genoeg (§2.3). **Oplossing:** herlaad de pagina en doe de wijziging opnieuw.

# Bijlage C — Kleine woordenlijst

::: chapter-intro
- De technische woorden die in deze handleiding voorkomen, **elk in één regel**.
- Gerangschikt per thema: data, extensies, pagina's, beveiliging.
:::

### De data

| Term | Wat het hier betekent |
|---|---|
| **Kanaal** | Een fluorescente kleuring (DAPI, GFP, Pecam1…). Een dataset bevat er vaak meerdere, over elkaar heen gelegd. |
| **Voxel** | Het equivalent van een pixel in drie dimensies. Zijn werkelijke grootte wordt door de kalibratie gegeven (§3.6). |
| **Brick** | Een kleine volumekubus (64×64×64 voxels, of 66³ met rand in de formaten 4 tot 6). De site laadt ze op aanvraag om volumes van meerdere gigabytes te tonen zonder alles te downloaden. |
| **LOD** | *Level of Detail*: meerdere resoluties van hetzelfde volume. De site toont eerst een grove versie en verfijnt dan. |
| **Soort dataset** | Een van de drie categorieën: `3d` (vast volume), `2d` (gekalibreerde foto), `live` (4D-tijdreeks, eventueel met de tracking van zijn cellen). Dit zijn de mappen van de server; de naam die het publiek ziet, stelt u in bij **Soorten data** (hoofdstuk 6). |
| **Gegevensformaat** (`formatVersion`) | Het “inrichtingsniveau” van een gepubliceerde dataset, van 1 tot 6 (huidig: 6). Wordt op niveau gebracht in **Data-updates**. |
| **Vlakken** (`planes/`) | Formaat 2: een kopie van het native niveau **vlak voor vlak** (verliesloze PNG), voor snelle XY-sneden in de Studio. |
| **Laagprojecties** (`mips/`) | Formaat 3: de maximumprojectie van elke laag van 64 vlakken, voor snelle z-stackfiguren. |
| **Brick-piramide v3** | Formaat 4: bricks van 66³ met een rand van één voxel, ook in Z gehalveerde niveaus, `index.bin`. Brengt naadloze filtering tussen de bricks. |
| **Matrix (formaat 5)** | Formaat 5: hetzelfde volume op meerdere resoluties (alle coupes behouden) en in vijf kwaliteiten (Max, Extra, High, Medium, Low), plus kopieën voor snelle sneden. De bezoeker kiest zijn vakje in een tabel; exports blijven verliesvrij; metingen lezen het getoonde beeld. |
| **Eén weergavekwaliteit (formaat 6)** | Het huidige formaat: elk niveau twee keer, verliesvrij (voor exports en downloads) en in WebP Q30 (voor wat op het scherm staat). Nieuwe datasets krijgen dit formaat. |
| **WebP Q30** | Verliesgevende WebP met kwaliteit 30: wat de viewer toont. Metingen lezen het getoonde beeld (de Q30-kopie, tenzij Snel laden uit staat); exports zijn verliesvrij. |
| **Snel laden** | Het vakje onder de resoluties van een formaat-6-dataset. Aan: de Q30-bricks laden; uit: de verliesvrije bricks (grotere downloads). |
| **GPU-budget** | Het geheugen dat de viewer de grafische kaart toestaat: 60 % van het eigen geheugen van de kaart (zie hoofdstuk 3, §3.3). Wordt automatisch vastgesteld. |
| **Zijde van het monster** | Instelling die zegt of het bestand het monster van bovenaf (“rechtop”) of van onderaf (“ondersteboven”) toont. |
| **Standaardweergave** | De stand waarin een dataset opent, vastgelegd vanuit het voorbeeld. |
| **Zichtbaar tijdbereik** | Bij een Live-reeks: het eerste en het laatste tijdpunt dat de bezoeker op de tijdlijn van de viewer kan bereiken. Snijdt de data nooit af: downloads en exports behouden de hele reeks (§3.6). |

### De overdrachten en de data-updates

| Term | Wat het hier betekent |
|---|---|
| **Staging / wachtende import** | De privézone waar de bestanden van een import aankomen, nooit via URL geserveerd, vóór u op [Publiceren]{.ui} klikt. |
| **Uitvoerder** | Wie de berekening van een data-update doet: **deze browser** of **de server**. Elk heeft zijn wachtrij. |
| **Achtergrond** | De wachtrij van datasets die de server alleen omzet, met de pagina dicht (§5.11). |
| **Geplande taak (cron)** | Een vaste afspraak: de hoster, of een online dienst, start om de paar minuten een actie. |
| **Netwerkregelaar** | De beveiliging die het aantal naar de hoster gestuurde verzoeken beperkt (6 tegelijk, 4 tot 6 per seconde) om te voorkomen dat hij uw adres blokkeert. |
| **Journaal** | Het schrift dat de server bijhoudt van wat al is aangekomen of omgezet: het maakt het **hervatten** op de juiste plek mogelijk. |
| **Automatische herstart** | Een mislukte update die het paneel zelf opnieuw start, na 10 s tot 5 min (hoofdstuk 5). |
| **In een ander tabblad** | De melding van een dataset die al in een ander tabblad van dezelfde browser wordt bijgewerkt (hoofdstuk 5). |
| **Harde koppeling** | Een bestand dat op twee plaatsen in de mappen staat maar één keer op de schijf: het telt één keer (hoofdstuk 7, §7.2). |
| **Bevinding** | Een punt dat de integriteitscontrole meldt, met de manier om het op te lossen (hoofdstuk 7, §7.3). |

### De extensies, de pagina's, de beveiliging

| Term | Wat het hier betekent |
|---|---|
| **Plug-in** | Een module die een functie aan de viewer toevoegt (§12.1). |
| **Marketplace** | De plug-inwinkel, in het tabblad Plug-ins. De officiële is ondertekend; u kunt er andere toevoegen (hoofdstuk 13). |
| **Fork** | Een versie van het platform die door iemand anders is aangepast en gepubliceerd, en die de site kan volgen in plaats van de officiële repository (§14.7). |
| **Editie** | De familie van een versie of een plug-in: de officiële, of die van een fork (§14.7). |
| **Bevroren kern** | De onderdelen van het platform die een fork niet mag wijzigen: updates, handtekeningen, controle van plug-ins, beveiliging. |
| **Sandbox (zandbak)** | Een geïsoleerde uitvoeringsmodus: de plug-in werkt, maar heeft geen toegang tot de rest van de pagina. |
| **Studio-weergave** (plaats `studio`) | De vierde plaats voor plug-ins: een extra weergave in de figuurstudio. Op dit moment één, de weergave Geavanceerd van Advanced Studio (§12.8). |
| **Weergave Geavanceerd** | De weergave in de stijl van ImageJ / Fiji van de Studio, geleverd door Advanced Studio. Ze werkt op een kopie in de browser van de bezoeker. |
| **Grafieken** (plug-in Graphs) | Het gereedschap dat de getoonde data live uitzet (intensiteiten, colocalisatie, tracking), ook in *Vergelijken* (§12.8). |
| **Verouderde code** (banner) | De server draait nog de oude code terwijl zijn bestanden nieuwer zijn. Gemeld bovenaan het tabblad Updates (§14.6). |
| **Opcache** | De gecompileerde kopie die PHP van elk bestand bewaart om sneller te zijn; ze kan het in gebruik nemen van een update vertragen (§14.6). |
| **Vingerafdruk** | Een handtekening van de exacte inhoud van een bestand: verandert het bestand met één teken, dan verandert de vingerafdruk. |
| **Slug** | Het korte adres van een pagina (`protocollen` in `page.html?slug=protocollen`). |
| **Sectie / Kolom / Element** | De drie bouwniveaus van een pagina (§10.5). |
| **Concept** | Een opgeslagen versie die **nog niet zichtbaar** is voor het publiek. |
| **Paginaversie** | Een opgeslagen kopie van een pagina in haar geschiedenis (hoogstens 50 per pagina). U kunt haar activeren; eerst wordt een veiligheidskopie “Vóór activering” gemaakt (§10.10). |
| **Pagina's importeren / exporteren** | Het tabblad dat pagina's in een bestand bewaart en ze, op deze site of op een andere, na controle opnieuw importeert (§10.9). |
| **SEO** | De teksten die zoekmachines en sociale netwerken tonen. |

---

*Document geschreven voor versie **1.101.3** van het platform (pipeline 0.23.3, gegevensformaat 6). De schermafbeeldingen tonen een demodataset (synthetische embryo's); de kleuren kunnen afwijken als het thema is gewijzigd.*
