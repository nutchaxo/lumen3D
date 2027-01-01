#!/usr/bin/env python3
"""Figures of chapter 20 (Annexes).

    FIG_LANG=fr IMG_DIR=DOCS/documentation/img/ch20    python3 make_figures.py
    FIG_LANG=en IMG_DIR=DOCS/documentation/img-en/ch20 python3 make_figures.py

Writes carte-modules.svg, memoires.svg, limites.svg and chronologie.svg.
Facts as of web platform 1.101.3, pipeline 0.23.3.
"""
import os
from xml.sax.saxutils import escape

LANG = os.environ.get("FIG_LANG", "fr")
OUT = os.environ.get("IMG_DIR", os.path.dirname(os.path.abspath(__file__)))
os.makedirs(OUT, exist_ok=True)

INK, SUB, LINE, BG = "#1c2333", "#4a5468", "#c5cbd8", "#f8f9fd"
PAL = {
    "blue": ("#3b5bdb", "#e8edff"), "green": ("#2b8a3e", "#ebfbee"),
    "amber": ("#e67700", "#fff4e6"), "violet": ("#7048e8", "#f3f0ff"),
    "teal": ("#0c8599", "#e3fafc"), "red": ("#c92a2a", "#fff0f0"),
}

TX = {
    "fr": {
        "m_title": "Carte des modules : qui s'appuie sur qui ?",
        "m_pages": ("Pages", "js/pages/", "Le chef d'orchestre de chaque page"),
        "m_pages_f": "viewer · explorer · compare · 2d · landing · admpan (+ 38 modules d'admin)",
        "m_comp": ("Composants", "js/components/", "Les morceaux d'interface réutilisables"),
        "m_comp_f": "panneau des canaux · frise · Studio · galerie · décomposition",
        "m_view": ("Viewers", "js/viewers/", "Ceux qui dessinent"),
        "m_view_f": "volume-viewer · volume-slicer · volume-grid · tracking-overlay · 2d-viewer",
        "m_core": ("Noyau", "js/core/", "Les services partagés par toutes les pages"),
        "m_core_f": "brick-loader · svr-manager · plugin-registry · time-range · panel-resources · …",
        "m_work": ("Workers", "js/workers/", "Les calculs lourds, en arrière-plan"),
        "m_work_l": ["décodage des briques", "envoi des fichiers", "conversion des données", "flou gaussien", "plans, suivi, 2D"],
        "m_plug": ("Plugins", "js/modules/", ""),
        "m_plug_l": ["tools/ · channels/", "shaders/ · studio/", "dont graphs et advanced-studio"],
        "m_srv": ("Serveur", "dev_server.py · api/*.php", "pages, administration, et :"),
        "m_srv_l": ["page-versions : l'historique des pages", "tiff-index : la table d'un TIFF d'origine", "_bootstrap : réponse JSON en cas de panne"],
        "m_foot": "Une flèche = « s'appuie sur ». Les pages ne dessinent rien elles-mêmes : elles confient le rendu aux viewers.",
        "b_title": "Où vit chaque mémoire ? Six endroits",
        "b": [
            ("Ce navigateur", "localStorage", ["thème, langue, daltonisme", "espaces de travail, échelle Z", "réglages du Studio avancé"], "reste après fermeture", "blue"),
            ("Cet onglet", "sessionStorage", ["visite et vue déjà comptées", "presse-papiers de widget", "taille de bloc d'import réduite"], "s'efface à la fermeture", "teal"),
            ("L'adresse", "URL", ["?id=  ?quality=  ?add=", "?perf=1  ?renderScale=", "#state= : la vue complète"], "se copie, se partage", "violet"),
            ("Base du navigateur", "IndexedDB", ["travail du Studio avancé", "dossiers accordés aux macros", "macros installées, valeurs #@"], "reste après fermeture", "green"),
            ("Fichiers privés", "système de fichiers privé", ["/tmp/ des macros", "résultats Firefox / Safari", "ZIP à télécharger"], "invisible, local", "amber"),
            ("Le serveur", "cookie + fichiers", ["cookie de session (8 h)", "config/, api/stats.json", "DATA_WEB/, uploads/"], "commun à tous", "red"),
        ],
        "b_foot": "Cinq restent sur votre ordinateur. Un visiteur n'écrit sur le serveur que trois compteurs.",
        "l_title": "Ce que Lumen3D ne fait pas",
        "l_legend_no": "une limite partout",
        "l_legend_adv": "dans le viewer ; la vue Avancée le fait sur une copie",
        "l_items": [
            ("📏", "Intensités relatives", "dans le viewer", "TIFF d'origine", True),
            ("🎨", "4 canaux affichés", "au maximum", "", False),
            ("🔬", "Pas de déconvolution", "ni de champ plat", "", False),
            ("🧩", "Pas de segmentation", "dans le viewer", "Analyser les particules", True),
            ("✏️", "Vos données", "jamais modifiées", "édite une copie", True),
            ("🌓", "Pas de compensation", "du photoblanchiment", "Correction du photoblanchiment", True),
            ("👥", "Un seul compte", "administrateur", "", False),
            ("🖥️", "WebGL2 obligatoire", "dans le navigateur", "", False),
        ],
        "l_foot": "Les données publiées ne changent jamais : la vue Avancée travaille sur une copie, dans votre navigateur.",
        "t_title": "Les grandes étapes de la plateforme et du pipeline",
        "t_web1": "Plateforme web : les fondations",
        "t_web2": "Plateforme web : formats, analyse, Studio avancé",
        "t_pipe": "Pipeline de préparation",
        "t_w1": [
            ("1.5", "mise à jour sûre,\n1re version publique"),
            ("1.7", "versions signées\n(Ed25519)"),
            ("1.12", "marque blanche,\ncatalogue de plugins"),
            ("1.31", "le suivi cellulaire\nest dessiné"),
            ("1.43", "import dans\nle navigateur"),
            ("1.47", "photographies 2D"),
            ("1.51", "types 3d · 2d · live"),
            ("1.57", "budget mémoire,\nstreaming réécrit"),
            ("1.58", "mises à jour\ndes données"),
            ("1.59", "formats 3 et 4"),
        ],
        "t_w2": [
            ("1.65", "format 5\npartout"),
            ("1.70", "format 6\n(WebP Q30)"),
            ("1.80", "Graphiques"),
            ("1.83", "Studio avancé\n(ImageJ)"),
            ("1.87", "versions\ndes pages"),
            ("1.88", "piles C × Z × T"),
            ("1.89–1.91", "macros ImageJ"),
            ("1.92", "plage temporelle\nvisible"),
            ("1.95", "commandes\nFiji, filtres 3D"),
            ("1.96", "stabilité du\nStudio avancé"),
            ("1.97", "un onglet Plugins,\nmarketplaces"),
            ("1.98", "source de mise\nà jour (forks)"),
            ("1.101", "PHP convertit,\nen arrière-plan"),
        ],
        "t_p": [
            ("0.12", "fond par percentile\ndes coins"),
            ("0.15", "séries 4D"),
            ("0.16", "suivi cellulaire\nautomatique"),
            ("0.17", "importeur de\nphotographies"),
            ("0.19", "publication\ntout ou rien"),
            ("0.20", "plans XY (format 2)"),
            ("0.21", "format 4\ndirectement"),
            ("0.22", "format 5\nsur demande"),
            ("0.23", "format 6\npar défaut"),
        ],
        "t_now": "aujourd'hui : web 1.101.3 · pipeline 0.23.3 · format de données 6",
    },
    "en": {
        "m_title": "Module map: who relies on whom?",
        "m_pages": ("Pages", "js/pages/", "The conductor of each page"),
        "m_pages_f": "viewer · explorer · compare · 2d · landing · admpan (+ 38 admin modules)",
        "m_comp": ("Components", "js/components/", "Reusable interface pieces"),
        "m_comp_f": "channel panel · timeline · Studio · gallery · decomposition",
        "m_view": ("Viewers", "js/viewers/", "The ones that draw"),
        "m_view_f": "volume-viewer · volume-slicer · volume-grid · tracking-overlay · 2d-viewer",
        "m_core": ("Core", "js/core/", "Services shared by every page"),
        "m_core_f": "brick-loader · svr-manager · plugin-registry · time-range · panel-resources · …",
        "m_work": ("Workers", "js/workers/", "Heavy computing, in the background"),
        "m_work_l": ["brick decoding", "file upload", "data conversion", "gaussian blur", "planes, tracking, 2D"],
        "m_plug": ("Plugins", "js/modules/", ""),
        "m_plug_l": ["tools/ · channels/", "shaders/ · studio/", "e.g. graphs, advanced-studio"],
        "m_srv": ("Server", "dev_server.py · api/*.php", "pages, administration, and:"),
        "m_srv_l": ["page-versions: the history of each page", "tiff-index: the table of an original TIFF", "_bootstrap: a JSON answer on a failure"],
        "m_foot": "An arrow means 'relies on'. Pages draw nothing themselves: they hand rendering to the viewers.",
        "b_title": "Where does each memory live? Six places",
        "b": [
            ("This browser", "localStorage", ["theme, language, filters", "workspaces, Z scale", "Advanced Studio settings"], "stays after closing", "blue"),
            ("This tab", "sessionStorage", ["visit and view counted", "widget clipboard", "reduced import block size"], "cleared on close", "teal"),
            ("The address", "URL", ["?id=  ?quality=  ?add=", "?perf=1  ?renderScale=", "#state= : the whole view"], "copy it, share it", "violet"),
            ("Browser database", "IndexedDB", ["Advanced Studio work", "folders granted to macros", "installed macros, #@ values"], "stays after closing", "green"),
            ("Private files", "private file system", ["the macros' /tmp/", "Firefox / Safari results", "ZIP waiting to download"], "hidden, local", "amber"),
            ("The server", "cookie + files", ["session cookie (8 h)", "config/, api/stats.json", "DATA_WEB/, uploads/"], "common to everyone", "red"),
        ],
        "b_foot": "Five stay on your computer. A visitor writes nothing on the server but three counters.",
        "l_title": "What Lumen3D does not do",
        "l_legend_no": "a limit everywhere",
        "l_legend_adv": "in the viewer; the Advanced view does it on a copy",
        "l_items": [
            ("📏", "Relative intensities", "in the viewer", "original TIFF", True),
            ("🎨", "4 channels shown", "at most", "", False),
            ("🔬", "No deconvolution", "nor flat-field correction", "", False),
            ("🧩", "No segmentation", "in the viewer", "Analyze Particles", True),
            ("✏️", "Your data", "is never modified", "edits a copy", True),
            ("🌓", "No photobleaching", "compensation", "Bleach Correction", True),
            ("👥", "A single", "administrator account", "", False),
            ("🖥️", "WebGL2 required", "in the browser", "", False),
        ],
        "l_foot": "Published data never changes: the Advanced view works on a copy, in your browser.",
        "t_title": "The platform and pipeline milestones",
        "t_web1": "Web platform: the foundations",
        "t_web2": "Web platform: formats, analysis, Advanced Studio",
        "t_pipe": "Preprocessing pipeline",
        "t_w1": [
            ("1.5", "safe update,\nfirst public release"),
            ("1.7", "signed releases\n(Ed25519)"),
            ("1.12", "white label,\nplugin catalogue"),
            ("1.31", "cell tracking\nis drawn"),
            ("1.43", "import in\nthe browser"),
            ("1.47", "2D photographs"),
            ("1.51", "types 3d · 2d · live"),
            ("1.57", "memory budget,\nstreaming rewritten"),
            ("1.58", "data updates"),
            ("1.59", "formats 3 and 4"),
        ],
        "t_w2": [
            ("1.65", "format 5\neverywhere"),
            ("1.70", "format 6\n(WebP Q30)"),
            ("1.80", "Graphs"),
            ("1.83", "Advanced Studio\n(ImageJ)"),
            ("1.87", "page versions"),
            ("1.88", "C × Z × T stacks"),
            ("1.89–1.91", "ImageJ macros"),
            ("1.92", "visible time\nrange"),
            ("1.95", "Fiji commands,\n3D filters"),
            ("1.96", "Advanced Studio\nstability"),
            ("1.97", "one Plugins tab,\nmarketplaces"),
            ("1.98", "update source\n(forks)"),
            ("1.101", "PHP converts,\nbackground"),
        ],
        "t_p": [
            ("0.12", "background from\ncorner percentile"),
            ("0.15", "4D series"),
            ("0.16", "automatic cell\ntracking"),
            ("0.17", "photograph\nimporter"),
            ("0.19", "all-or-nothing\npublish"),
            ("0.20", "XY planes (format 2)"),
            ("0.21", "format 4\ndirectly"),
            ("0.22", "format 5\non request"),
            ("0.23", "format 6\nby default"),
        ],
        "t_now": "today: web 1.101.3 · pipeline 0.23.3 · data format 6",
    },
}[LANG]


def head(h):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 {h}" font-family="Inter, sans-serif">\n'
            '<defs>'
            f'<marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="{SUB}"/></marker>'
            f'</defs>\n<rect width="800" height="{h}" rx="16" fill="{BG}"/>\n')


def title(s):
    return f'<text x="400" y="32" text-anchor="middle" font-size="18" font-weight="800" fill="{INK}">{escape(s)}</text>\n'


def arrow(x1, y1, x2, y2):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{SUB}" stroke-width="2.2" marker-end="url(#arr)"/>\n'


def foot(h, s, size=12.5):
    return f'<text x="400" y="{h - 14}" text-anchor="middle" font-size="{size}" font-weight="700" fill="{INK}">{escape(s)}</text>\n'


def fig_modules():
    h = 546
    s = head(h) + title(TX["m_title"])
    layers = [("m_pages", "m_pages_f", "violet", 52), ("m_comp", "m_comp_f", "teal", 138),
              ("m_view", "m_view_f", "blue", 224), ("m_core", "m_core_f", "green", 310)]
    for k, kf, c, y in layers:
        st, so = PAL[c]
        name, path, role = TX[k]
        s += f'<rect x="24" y="{y}" width="548" height="74" rx="12" fill="{so}" stroke="{st}" stroke-width="1.6"/>\n'
        s += f'<text x="40" y="{y + 25}" font-size="15" font-weight="800" fill="{st}">{escape(name)}</text>\n'
        s += f'<text x="{40 + 9 * len(name) + 22}" y="{y + 25}" font-size="12" fill="{SUB}" font-family="monospace">{escape(path)}</text>\n'
        s += f'<text x="40" y="{y + 46}" font-size="12.5" fill="{INK}">{escape(role)}</text>\n'
        s += f'<text x="40" y="{y + 64}" font-size="11" fill="{SUB}">{escape(TX[kf])}</text>\n'
    for y in (126, 212, 298):
        s += arrow(298, y - 0, 298, y + 12)
    # workers + plugins column
    st, so = PAL["amber"]
    name, path, role = TX["m_work"]
    s += f'<rect x="596" y="52" width="180" height="214" rx="12" fill="{so}" stroke="{st}" stroke-width="1.6"/>\n'
    s += f'<text x="686" y="78" text-anchor="middle" font-size="15" font-weight="800" fill="{st}">{escape(name)}</text>\n'
    s += f'<text x="686" y="96" text-anchor="middle" font-size="12" fill="{SUB}" font-family="monospace">{escape(path)}</text>\n'
    s += f'<text x="686" y="118" text-anchor="middle" font-size="10.5" fill="{INK}">{escape(role)}</text>\n'
    for i, t in enumerate(TX["m_work_l"]):
        s += f'<text x="686" y="{146 + i * 22}" text-anchor="middle" font-size="12.5" fill="{INK}">• {escape(t)}</text>\n'
    st, so = PAL["red"]
    name, path, role = TX["m_plug"]
    s += f'<rect x="596" y="282" width="180" height="112" rx="12" fill="{so}" stroke="{st}" stroke-width="1.6"/>\n'
    s += f'<text x="686" y="306" text-anchor="middle" font-size="15" font-weight="800" fill="{st}">{escape(name)}</text>\n'
    s += f'<text x="686" y="323" text-anchor="middle" font-size="12" fill="{SUB}" font-family="monospace">{escape(path)}</text>\n'
    for i, t in enumerate(TX["m_plug_l"]):
        last = i == len(TX["m_plug_l"]) - 1
        fam = "Inter, sans-serif" if last else "monospace"
        s += f'<text x="686" y="{344 + i * 16}" text-anchor="middle" font-size="{10.5 if last else 11.5}" fill="{SUB if last else INK}" font-family="{fam}">{escape(t)}</text>\n'
    s += arrow(572, 347, 594, 347) + arrow(572, 160, 594, 160)
    # server band
    st, so = PAL["blue"]
    name, path, role = TX["m_srv"]
    s += f'<rect x="24" y="410" width="752" height="96" rx="12" fill="#fff" stroke="{st}" stroke-width="1.6" stroke-dasharray="6 4"/>\n'
    s += f'<text x="40" y="436" font-size="15" font-weight="800" fill="{st}">{escape(name)}</text>\n'
    s += f'<text x="40" y="456" font-size="11.5" fill="{SUB}" font-family="monospace">{escape(path)}</text>\n'
    s += f'<text x="40" y="478" font-size="12.5" fill="{INK}">{escape(role)}</text>\n'
    for i, t in enumerate(TX["m_srv_l"]):
        s += f'<text x="330" y="{438 + i * 22}" font-size="12.5" fill="{INK}">• {escape(t)}</text>\n'
    s += arrow(298, 384, 298, 408)
    s += foot(h, TX["m_foot"], 12)
    return s + "</svg>\n"


def fig_memories():
    h = 470
    s = head(h) + title(TX["b_title"])
    for i, (name, kind, items, note, c) in enumerate(TX["b"]):
        col, row = i % 3, i // 3
        x, y = 24 + col * 254, 52 + row * 196
        st, so = PAL[c]
        s += f'<rect x="{x}" y="{y}" width="244" height="184" rx="12" fill="{so}" stroke="{st}" stroke-width="1.6"/>\n'
        s += f'<text x="{x + 122}" y="{y + 28}" text-anchor="middle" font-size="15" font-weight="800" fill="{st}">{escape(name)}</text>\n'
        s += f'<text x="{x + 122}" y="{y + 47}" text-anchor="middle" font-size="12" fill="{SUB}" font-family="monospace">{escape(kind)}</text>\n'
        for j, t in enumerate(items):
            s += f'<text x="{x + 16}" y="{y + 78 + j * 24}" font-size="12.5" fill="{INK}">• {escape(t)}</text>\n'
        s += f'<rect x="{x + 42}" y="{y + 148}" width="160" height="24" rx="12" fill="#fff" stroke="{st}"/>\n'
        s += f'<text x="{x + 122}" y="{y + 165}" text-anchor="middle" font-size="11.5" font-weight="700" fill="{st}">{escape(note)}</text>\n'
    s += foot(h - 4, TX["b_foot"], 12)
    return s + "</svg>\n"


def fig_limits():
    h = 440
    s = head(h) + title(TX["l_title"])
    # legend
    rs, rso = PAL["red"]
    ts, tso = PAL["teal"]
    s += f'<rect x="130" y="48" width="14" height="14" rx="3" fill="{rso}" stroke="{rs}"/>\n'
    s += f'<text x="150" y="60" font-size="12" fill="{INK}">{escape(TX["l_legend_no"])}</text>\n'
    s += f'<rect x="320" y="48" width="14" height="14" rx="3" fill="{tso}" stroke="{ts}"/>\n'
    s += f'<text x="340" y="60" font-size="12" fill="{INK}">{escape(TX["l_legend_adv"])}</text>\n'
    for i, (ico, a, b, adv, partial) in enumerate(TX["l_items"]):
        col, row = i % 4, i // 4
        x, y = 24 + col * 190, 76 + row * 160
        st, so = PAL["teal"] if partial else PAL["red"]
        s += f'<rect x="{x}" y="{y}" width="178" height="146" rx="12" fill="{so}" stroke="{st}" stroke-width="1.6"/>\n'
        s += f'<text x="{x + 89}" y="{y + 42}" text-anchor="middle" font-size="30">{ico}</text>\n'
        s += f'<text x="{x + 89}" y="{y + 70}" text-anchor="middle" font-size="12.5" font-weight="800" fill="{st}">{escape(a)}</text>\n'
        s += f'<text x="{x + 89}" y="{y + 90}" text-anchor="middle" font-size="12" fill="{INK}">{escape(b)}</text>\n'
        if adv:
            fit = ' textLength="146" lengthAdjust="spacingAndGlyphs"' if len(adv) > 24 else ''
            s += f'<rect x="{x + 8}" y="{y + 108}" width="162" height="26" rx="13" fill="#fff" stroke="{st}"/>\n'
            s += f'<text x="{x + 89}" y="{y + 125}" text-anchor="middle" font-size="11.5" font-weight="700" fill="{st}"{fit}>{escape(adv)}</text>\n'
    s += foot(h, TX["l_foot"], 12.5)
    return s + "</svg>\n"


def _track(y, items, color, above_first=True):
    st, so = PAL[color]
    n = len(items)
    x0, x1 = 70, 730
    out = f'<line x1="{x0 - 30}" y1="{y}" x2="{x1 + 30}" y2="{y}" stroke="{st}" stroke-width="3"/>\n'
    for i, (ver, cap) in enumerate(items):
        x = x0 + (x1 - x0) * i / (n - 1)
        up = (i % 2 == 0) == above_first
        out += f'<circle cx="{x}" cy="{y}" r="7" fill="{st}"/>\n'
        out += f'<text x="{x}" y="{y + (-15 if up else 27)}" text-anchor="middle" font-size="13" font-weight="800" fill="{st}">{escape(ver)}</text>\n'
        lines = cap.split("\n")
        for j, ln in enumerate(lines):
            yy = (y - 30 - (len(lines) - 1 - j) * 13) if up else (y + 42 + j * 13)
            out += f'<text x="{x}" y="{yy}" text-anchor="middle" font-size="11" fill="{INK}">{escape(ln)}</text>\n'
    return out


def fig_timeline():
    h = 620
    s = head(h) + title(TX["t_title"])
    s += f'<text x="30" y="62" font-size="13" font-weight="800" fill="{PAL["blue"][0]}">{escape(TX["t_web1"])}</text>\n'
    s += _track(132, TX["t_w1"], "blue", above_first=True)
    s += f'<text x="30" y="242" font-size="13" font-weight="800" fill="{PAL["violet"][0]}">{escape(TX["t_web2"])}</text>\n'
    s += _track(312, TX["t_w2"], "violet", above_first=True)
    s += f'<text x="30" y="422" font-size="13" font-weight="800" fill="{PAL["green"][0]}">{escape(TX["t_pipe"])}</text>\n'
    s += _track(492, TX["t_p"], "green", above_first=True)
    s += foot(h, TX["t_now"], 12.5)
    return s + "</svg>\n"


for name, fn in (("carte-modules", fig_modules), ("memoires", fig_memories), ("limites", fig_limits), ("chronologie", fig_timeline)):
    with open(os.path.join(OUT, name + ".svg"), "w", encoding="utf-8") as f:
        f.write(fn())
    print("wrote", os.path.join(OUT, name + ".svg"))
