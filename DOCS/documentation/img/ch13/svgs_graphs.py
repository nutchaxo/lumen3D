"""Schéma §13.11 : l'outil Graphiques sous le capot."""
from svglib import P, INK, INK2, LINE, Svg, tr

MONO = 'font-family="JetBrains Mono, monospace"'


def chaine():
    s = Svg("graphes-chaine.svg", 640)
    s.title(tr("Graphiques : de la donnée de la page au tracé", "Graphs: from the data of the page to the plot"))
    s.text(20, 66, tr("Sur une page (viewer, page 2D)", "On a page (viewer, 2D page)"), 14, 800, INK)
    cols = [
        ("blue", tr("1 · Une table", "1 · A table"),
         [("voxels", tr("sans perte, ≤ 6 M voxels", "lossless, ≤ 6 M voxels")),
          ("line", tr("le long des mesures", "along the measurements")),
          ("pixels", tr("photographie, ≤ 2 M", "photograph, ≤ 2 M")),
          ("cells · obs · msd", tr("suivi cellulaire", "cell tracking")),
          ("frames", tr("niveaux de signal", "signal levels"))]),
        ("violet", tr("2 · Une requête", "2 · A query"),
         [("X", tr("classes ou catégories", "bins (2 to 400) or categories")),
          ("Y", tr("une courbe par variable", "one curve per variable")),
          (tr("Afficher", "Show"), tr("moyenne, médiane…", "mean, median, count…")),
          (tr("Une courbe par", "One curve per"), tr("≤ 24 courbes", "≤ 24 curves")),
          (tr("Échelle", "Scale"), tr("max, somme, 1re val.", "max, sum, first value"))]),
        ("teal", tr("3 · Le worker", "3 · The worker"),
         [("engine-worker.js", tr("le même moteur que la page", "the same engine as the page")),
          (tr("table", "table"), tr("envoyée une fois par lecture", "sent once per read")),
          (tr("requête", "query"), tr("la plus récente remplace l'attente", "the newest replaces a waiting one")),
          (tr("repli", "fallback"), tr("la page calcule elle-même", "the page computes itself"))]),
        ("green", tr("4 · Le tracé", "4 · The plot"),
         [("Plotly", tr("chargé une fois, avec empreinte", "loaded once, with its hash")),
          ("PNG", "1600 × 900, × 2"),
          ("CSV", tr("format long, cellules neutralisées", "long format, cells neutralised"))]),
    ]
    x, w, gap = 20, 178, 16
    for i, (c, head, rows) in enumerate(cols):
        st, so = P[c]
        s.rect(x, 80, w, 268, "#fff", LINE, 14, 1.2)
        s.rect(x, 80, w, 34, so, so, 14)
        s.rect(x, 98, w, 16, so, so)
        s.text(x + w / 2, 103, head, 13, 800, st, "middle")
        y = 140
        for name, sub in rows:
            s.text(x + 12, y, name, 12, 800, st, "start", MONO if name.isascii() and name.islower() else "")
            y = s.para(x + 12, y + 16, sub, w - 24, 11, 400, INK2, lh=13) + 22
        if i < 3:
            s.arrow(x + w + 1, 214, x + w + gap - 1, 214, INK2, 2)
        x += w + gap
    # Comparer
    s.text(20, 384, tr("Dans Comparer : la même question à chaque panneau", "In Compare: the same question to every panel"), 14, 800, INK)
    s.rect(20, 398, 220, 178, P["amber"][1], P["amber"][0], 14, 1.6)
    s.text(130, 422, tr("Tiroir de l'hôte", "Host drawer"), 13.5, 800, P["amber"][0], "middle")
    s.para(34, 444, tr("Contexte compare : ctx.panels, ctx.ui.addDrawer. Réécrit la question avec les canaux communs (specForPanels).",
                       "Context compare: ctx.panels, ctx.ui.addDrawer. Rewrites the question with the shared channels (specForPanels)."),
           192, 11.5, 400, INK)
    s.para(34, 526, tr("Superpose : une couleur par jeu de données, tiret et marqueur par série.",
                       "Overlays: one colour per dataset, dash and marker per series."), 192, 11.5, 700, P["amber"][0])
    names = [tr("panneau 1", "panel 1"), tr("panneau 2", "panel 2"), tr("panneau 3", "panel 3")]
    for k, name in enumerate(names):
        y = 402 + k * 60
        s.rect(560, y, 220, 50, "#fff", P["blue"][0], 10, 1.4)
        s.text(670, y + 21, name, 12.5, 800, P["blue"][0], "middle")
        s.text(670, y + 39, tr("sa table, son moteur", "its own table and engine"), 11, 400, INK2, "middle")
        s.arrow(244, y + 17, 556, y + 17, P["amber"][0], 1.8)
        s.arrow(556, y + 33, 244, y + 33, P["blue"][0], 1.6, "4 3")
    s.rect(20, 590, 760, 34, P["grey"][1], LINE, 10, 1)
    s.text(36, 612, "REQUEST_GRAPH_DATA →", 11.5, 800, P["amber"][0], "start", MONO)
    s.text(232, 612, "← GRAPH_DATA", 11.5, 800, P["blue"][0], "start", MONO)
    s.text(350, 612, tr("describe 8 s · compute 180 s · key chaque seconde · release", "describe 8 s · compute 180 s · key every second · release"), 11.5, 700, INK)
    s.save()


def build():
    chaine()


if __name__ == "__main__":
    build()
