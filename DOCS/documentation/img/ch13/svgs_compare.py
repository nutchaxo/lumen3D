"""Schémas §13.3 : Comparer sous le capot."""
from svglib import P, INK, INK2, LINE, Svg, tr, measure, wrap


def architecture():
    s = Svg("compare-architecture.svg", 448)
    s.title(tr("Comparer : un hôte et jusqu'à quatre vraies pages", "Compare: one host and up to four real pages"))
    # hôte
    s.rect(20, 56, 760, 152, "#fff", P["blue"][0], 14, 1.8)
    s.text(36, 80, tr("Hôte : compare.html + compare.js (CompareApp)", "Host: compare.html + compare.js (CompareApp)"), 14, 800, P["blue"][0])
    mods = [("CompareQuality", tr("budget mémoire commun", "shared memory budget"), "green"),
            ("CompareTimeSync", tr("temps sans écho", "time without echo"), "amber"),
            ("ComparePanelRpc", tr("demandes / réponses", "requests / answers"), "violet"),
            (tr("file de chargement", "load queue"), tr("≤ 2 panneaux à la fois", "≤ 2 panels at a time"), "teal")]
    x = 36
    for name, sub, c in mods:
        st, so = P[c]
        s.rect(x, 96, 172, 66, so, st, 10, 1.3)
        s.text(x + 86, 120, name, 12.5, 800, st, "middle")
        s.text(x + 86, 142, sub, 11.5, 400, INK, "middle")
        x += 182
    # panneaux
    pans = [("viewer.html", tr("volume 3D", "3D volume"), "blue"), ("viewer.html", tr("série live", "live series"), "green"),
            ("viewer.html", tr("volume 3D", "3D volume"), "blue"), ("2d.html", tr("photographie", "photograph"), "amber")]
    x = 20
    for i, (page, sub, c) in enumerate(pans):
        st, so = P[c]
        s.rect(x, 262, 178, 104, "#fff", st, 12, 1.6)
        s.rect(x, 262, 178, 30, so, so, 12)
        s.rect(x, 278, 178, 14, so, so)
        s.text(x + 89, 282, tr(f"panneau {i + 1} (iframe)", f"panel {i + 1} (iframe)"), 12, 800, st, "middle")
        s.text(x + 89, 316, page, 12.5, 800, INK, "middle", 'font-family="JetBrains Mono, monospace"')
        s.text(x + 89, 334, f"hideHeader=true · panelIndex={i}", 10.5, 600, INK2, "middle")
        s.text(x + 89, 350, sub, 11, 400, INK2, "middle")
        s.arrow(x + 89, 210, x + 89, 258, st, 2, both=True)
        x += 194
    s.rect(170, 172, 460, 26, P["grey"][1], LINE, 13, 1)
    s.text(400, 190, "postMessage : " + tr("même origine · jamais « * » · event.source = la fenêtre de l'iframe", "same origin · never “*” · event.source = the iframe's window"), 11.5, 700, INK, "middle")
    s.rect(20, 384, 760, 46, P["red"][1], P["red"][0], 10, 1.2)
    s.para(34, 404, tr("L'hôte ne lit jamais le document d'un panneau (pas de contentDocument). Il demande, la page répond. Seule exception sanctionnée : les appels synchrones win.ViewerApp / win.App2D (capture, Studio, espace de travail).",
                       "The host never reads a panel's document (no contentDocument). It asks, the page answers. The one sanctioned exception: the synchronous win.ViewerApp / win.App2D calls (capture, Studio, workspace)."),
           732, 11.5, 400, INK)
    s.save()


def sequence():
    s = Svg("compare-sequence.svg", 640)
    s.title(tr("Ce qui se dit quand on ajoute un panneau", "What is said when a panel is added"))
    hx, px = 160, 640
    s.rect(hx - 70, 52, 140, 30, P["blue"][1], P["blue"][0], 8, 1.4)
    s.text(hx, 72, tr("Hôte (Comparer)", "Host (Compare)"), 13, 800, P["blue"][0], "middle")
    s.rect(px - 70, 52, 140, 30, P["green"][1], P["green"][0], 8, 1.4)
    s.text(px, 72, tr("Panneau (la page)", "Panel (the page)"), 13, 800, P["green"][0], "middle")
    s.line(hx, 84, hx, 628, LINE, 1.4, "4 4")
    s.line(px, 84, px, 628, LINE, 1.4, "4 4")
    steps = [
        ("h", tr("iframe.src = viewer.html?id=…&hideHeader=true&panelIndex=i&quality=512x512", "iframe.src = viewer.html?id=…&hideHeader=true&panelIndex=i&quality=512x512"), None),
        ("h", "APPLY_WORKSPACE_STATE", tr("(restauration seulement : avant le premier cadrage)", "(restore only: before the first framing)")),
        ("p", "PANEL_READY", tr("barre d'outils décrite · fonctions · coût de chaque qualité · budget graphique", "toolbar described · features · cost of each quality · graphics budget")),
        ("h", "SET_TOOL", tr("l'outil commun du moment", "the current shared tool")),
        ("h", "TOGGLE_ZSTACK · SET_CHANNEL_ACTIVE", tr("si une restauration ou « Décomposer » l'a réservé", "if a restore or “Decompose” reserved it")),
        ("h", "SYNC_CAMERA · SYNC_TIME · SYNC_CHANNELS …", tr("rattrapage : la dernière vue des autres (_replayLastSync)", "catch-up: the others' last view (_replayLastSync)")),
        ("h", "PANEL_RESOURCES · SET_QUALITY", tr("la part du budget, puis un panneau à la fois selon le plan", "share of the budget, then one panel at a time by the plan")),
        ("p", "QUALITY_STATUS", tr("ready · error (la qualité demandée ou celle obtenue)", "ready · error (the quality asked for or obtained)")),
        ("h", "REQUEST_CAPTURE | REQUEST_STUDIO_SLICE | …", tr("plus tard : demande + requestId (délai 10 s ou 90 s)", "later: request + requestId (10 s or 90 s timeout)")),
        ("p", "CAPTURE | STUDIO_SLICE | …", tr("réponse avec le même requestId (image transférée, pas copiée)", "answer with the same requestId (image transferred, not copied)")),
    ]
    y = 112
    for who, name, sub in steps:
        c = P["blue"][0] if who == "h" else P["green"][0]
        if who == "h":
            s.arrow(hx + 2, y, px - 2, y, c, 2)
        else:
            s.arrow(px - 2, y, hx + 2, y, c, 2)
        w = measure(name, 12, 800)
        s.rect(400 - w / 2 - 8, y - 20, w + 16, 19, "#fff", c, 6, 1)
        s.text(400, y - 6, name, 12, 800, c, "middle")
        if sub:
            s.text(400, y + 16, sub, 11, 400, INK2, "middle")
        y += 52
    s.save()


def qualite():
    s = Svg("compare-qualite.svg", 672)
    s.title(tr("Partager le budget graphique de la machine entre les panneaux", "Sharing the machine's graphics budget between the panels"))
    s.text(400, 56, tr("Valeurs d'exemple, en Mio. Les règles et les constantes sont celles de panel-resources.js et compare-policy.js.",
                       "Example values, in MiB. The rules and constants are those of panel-resources.js and compare-policy.js."),
           12, 600, INK2, "middle")
    # ── la chaîne du budget ──
    chain = [
        ("blue", tr("① Chaque panneau annonce", "① Each panel reports"),
         tr("le budget qu'il prendrait seul : 2 560 · 3 072 · 4 096", "the budget it would take alone: 2,560 · 3,072 · 4,096")),
        ("violet", tr("② Total = 70 % du plus petit", "② Total = 70 % of the smallest"),
         tr("2 560 × 0,7 = 1 792 ; borné 192 Mio – 6 Gio ; plan fixé à 1,5 Gio (non divisé) si aucune annonce", "2,560 × 0.7 = 1,792; kept 192 MiB – 6 GiB; plan fixed at 1.5 GiB (not divided) if none reports")),
        ("green", tr("③ Budget du plan = total / 1,15", "③ Plan budget = total / 1.15"),
         tr("1 792 / 1,15 = 1 558 : la marge de chaque page reste hors du plan", "1,792 / 1.15 = 1,558: each page's margin stays out of the plan")),
    ]
    x = 20
    for i, (c, head, body) in enumerate(chain):
        s.card(x, 72, 236, 92, c, head, body, body_size=11.5, head_size=12.5, pad=12)
        if i < 2:
            s.arrow(x + 238, 118, x + 258, 118, INK2, 2)
        x += 262
    # ── le plan en trois temps ──
    s.text(20, 192, tr("④ Le plan des qualités (CompareQuality.plan)", "④ The quality plan (CompareQuality.plan)"), 13.5, 800, INK)
    scale = 0.22  # px / Mio
    x0 = 200
    rows = [
        (tr("départ : tous à 1024", "start: all at 1024"), [("A", 620, "blue"), ("B", 900, "amber"), ("C", 330, "green")], tr("1 850 > 1 558 : trop", "1,850 > 1,558: too much"), "red"),
        (tr("on abaisse le plus gros", "lower the biggest"), [("A", 620, "blue"), ("B", 240, "amber"), ("C", 330, "green")], tr("B passe à 512 : 1 190", "B drops to 512: 1,190"), "green"),
        (tr("on tente de remonter", "try to raise"), [("A", 620, "blue"), ("B", 240, "amber"), ("C", 330, "green")], tr("B → 1024 : +660, refusé", "B → 1024: +660, refused"), "green"),
    ]
    y = 212
    for head, segs, note, nc in rows:
        s.text(20, y + 26, head, 12.5, 700, INK)
        x = x0
        for name, v, c in segs:
            st, so = P[c]
            w = v * scale
            s.rect(x, y + 6, w, 32, so, st, 4, 1.6)
            s.text(x + w / 2, y + 27, f"{name} · {v}", 12, 800, st, "middle")
            x += w
        s.text(max(x, x0 + 1558 * scale) + 10, y + 27, note, 12, 700, P[nc][0])
        y += 48
    bx = x0 + 1558 * scale
    s.line(bx, 206, bx, 360, P["red"][0], 2, "6 4")
    s.text(bx, 374, tr("budget du plan 1 558", "plan budget 1,558"), 12, 800, P["red"][0], "middle")
    # ── les parts de chaque panneau ──
    s.text(20, 406, tr("⑤ La part de chaque panneau (PANEL_RESOURCES) : atlas × 1,15 + une part égale du reste, ≥ 128 Mio",
                       "⑤ Each panel's share (PANEL_RESOURCES): atlas × 1.15 + an equal part of the rest, ≥ 128 MiB"), 13, 800, INK)
    shares = [("A", 620, "blue"), ("B", 240, "amber"), ("C", 330, "green")]
    total = 1792
    need = sum(v * 1.15 for _, v, _ in shares)
    extra = (total - need) / len(shares)
    y = 420
    sc2 = 0.22
    for name, v, c in shares:
        st, so = P[c]
        own = v * 1.15
        s.text(20, y + 22, tr(f"panneau {name} (atlas {v})", f"panel {name} (atlas {v})"), 12, 700, INK)
        s.rect(x0, y + 4, own * sc2, 26, so, st, 4, 1.4)
        s.rect(x0 + own * sc2, y + 4, extra * sc2, 26, "#fff", st, 4, 1.4, 'stroke-dasharray="4 3"')
        lab = f"{int(own + extra)}"
        s.text(x0 + (own + extra) * sc2 + 8, y + 22, tr(f"{lab} Mio", f"{lab} MiB"), 12, 800, st)
        y += 36
    s.text(x0, y + 12, tr(f"plein : atlas × 1,15 · pointillé : part égale du reste ({int(extra)} chacun) · somme = 1 792",
                          f"solid: atlas × 1.15 · dashed: equal part of the rest ({int(extra)} each) · sum = 1,792"), 11.5, 600, INK2)
    # ── processeur et réseau ──
    s.rect(20, 562, 760, 96, P["grey"][1], LINE, 12, 1)
    s.text(36, 586, tr("Processeur et réseau : divisés par N, le nombre de panneaux volume", "Processor and network: divided by N, the number of volume panels"), 13, 800, INK)
    items = [
        tr("workers de décodage (processeurs − 1) / N (1 à 8) · chargements simultanés 24 / N (au moins 6)", "decoding workers (processors − 1) / N (1 to 8) · simultaneous loads 24 / N (at least 6)"),
        tr("téléchargements de paquets 4 / N (au moins 1) · caches compressés 192 / N Mio (au moins 48) · arrondis vers le bas", "pack downloads 4 / N (at least 1) · compressed caches 192 / N MiB (at least 48) · all rounded down"),
    ]
    yy = 612
    for it in items:
        s.circle(40, yy - 4, 3.5, P["blue"][0], P["blue"][0], 1)
        yy = s.para(52, yy, it, 712, 12, 400, INK) + 18
    s.save()


def temps():
    s = Svg("compare-temps.svg", 522)
    s.title(tr("Aligner deux séries : la fraction de chaque fenêtre visible", "Aligning two series: the fraction of each visible window"))
    X0, X1 = 210, 760
    # série A : 100 images, fenêtre 20 → 79
    nA, a0, a1 = 100, 20, 79
    xa = lambda f: X0 + (f + 0.5) * (X1 - X0) / nA
    s.text(20, 82, tr("Série A : 100 images", "Series A: 100 frames"), 13, 800, P["blue"][0])
    s.text(20, 100, tr("fenêtre 20 → 79 (60 images)", "window 20 → 79 (60 frames)"), 11.5, 600, INK2)
    s.rect(X0, 70, X1 - X0, 22, "#fff", LINE, 6, 1.2)
    s.rect(xa(a0) - 2.75, 70, xa(a1) - xa(a0) + 5.5, 22, P["blue"][1], P["blue"][0], 4, 1.4)
    for f in (0, a0, a1, 99):
        s.text(xa(f), 108, str(f), 10.5, 600, P["blue"][0] if f in (a0, a1) else INK2, "middle")
    fa = 50
    frac = (fa - a0) / (a1 - a0)
    s.line(xa(fa), 62, xa(fa), 96, P["red"][0], 2, "5 3")
    s.circle(xa(fa), 81, 6, P["red"][0], "#fff", 1.4)
    s.text(xa(fa) + 10, 58, tr("A montre l'image 50 → fraction (50 − 20) / 59 = 0,508", "A shows frame 50 → fraction (50 − 20) / 59 = 0.508"), 12, 800, P["red"][0], "middle")
    # série B : 10 images, fenêtre 2 → 7
    nB, b0, b1 = 10, 2, 7
    xb = lambda f: X0 + (f + 0.5) * (X1 - X0) / nB
    s.text(20, 160, tr("Série B : 10 images", "Series B: 10 frames"), 13, 800, P["green"][0])
    s.text(20, 178, tr("fenêtre 2 → 7 (6 images)", "window 2 → 7 (6 frames)"), 11.5, 600, INK2)
    s.rect(X0, 148, X1 - X0, 22, "#fff", LINE, 6, 1.2)
    s.rect(xb(b0) - 22, 148, xb(b1) - xb(b0) + 44, 22, P["green"][1], P["green"][0], 4, 1.4)
    for k in range(nB):
        s.line(xb(k), 170, xb(k), 178, P["green"][0] if b0 <= k <= b1 else LINE, 1.2)
        s.text(xb(k), 192, str(k), 10.5, 600, P["green"][0] if b0 <= k <= b1 else INK2, "middle")
    fb = b0 + round(frac * (b1 - b0))
    s.arrow(xa(fa), 98, xb(fb), 150, P["red"][0], 1.6, "4 3")
    s.circle(xb(fb), 159, 6, P["red"][0], "#fff", 1.4)
    s.text(400, 218, tr("B tombe sur 2 + arrondi(0,508 × 5) = 2 + 3 = image 5", "B lands on 2 + round(0.508 × 5) = 2 + 3 = frame 5"), 12.5, 800, P["red"][0], "middle")
    # la règle
    s.rect(20, 236, 760, 104, P["grey"][1], LINE, 12, 1)
    s.text(36, 260, tr("La règle (viewer.js à la réception, CompareTimeSync.frameFor dans l'hôte) :", "The rule (viewer.js on receipt, CompareTimeSync.frameFor in the host):"), 12.5, 800, INK)
    s.text(36, 284, tr("par fraction si les nombres d'images diffèrent ou si l'un des deux a une fenêtre :", "by fraction if the frame counts differ or either side has a window:"), 12, 400, INK)
    s.text(60, 304, tr("image = start + arrondi( fraction × (effectif − 1) )", "frame = start + round( fraction × (count − 1) )"), 12.5, 700, P["violet"][0], "start", 'font-family="JetBrains Mono, monospace"')
    s.text(36, 326, tr("sinon (même longueur, pas de fenêtre) : image pour image, ramenée dans la fenêtre.", "otherwise (same length, no window): frame for frame, kept inside the window."), 12, 400, INK)
    # l'écho
    s.text(20, 368, tr("Le piège : l'écho", "The trap: the echo"), 14, 800, INK)
    s.card(20, 380, 370, 126, "red", tr("Sans protection", "Without protection"),
           tr("Si B signalait l'image 5 qu'on vient de lui demander, l'hôte la relaierait à A, qui sauterait à une autre image et la signalerait à son tour : les deux séries se renverraient la balle.",
              "If B reported frame 5, which it was just asked to show, the host would relay it to A, which would jump to another frame and report it in turn: the two series would bounce it back and forth."), body_size=12)
    s.card(410, 380, 370, 126, "green", tr("Avec CompareTimeSync", "With CompareTimeSync"),
           tr("Une page ne signale pas une image chargée sur ordre, et l'hôte note « image 5 demandée à B » (6 s, 16 ordres au plus) : cette réponse n'est pas relayée. Toute autre image signalée est un geste de l'opérateur : relayée aussitôt.",
              "A page does not report a frame loaded on order, and the host notes “I asked B for frame 5” (6 s, at most 16 orders): that answer is not relayed. Any other frame reported is an operator gesture: relayed at once."), body_size=12)
    s.save()


def camera():
    s = Svg("compare-camera.svg", 360)
    s.title(tr("Synchroniser la caméra de deux embryons calibrés différemment", "Syncing the camera of two differently calibrated embryos"))
    s.card(20, 56, 230, 150, "blue", tr("Panneau A", "Panel A"),
           tr("Pose du cube Q_A. Calibration Q_baseA (axes du fichier → anatomie).", "Cube pose Q_A. Calibration Q_baseA (file axes → anatomy)."),
           body_size=12)
    s.text(34, 168, "Q_anat = Q_A · Q_baseA⁻¹", 13, 800, P["blue"][0], "start", 'font-family="JetBrains Mono, monospace"')
    s.arrow(254, 130, 308, 130, INK2, 2.4)
    s.card(312, 56, 168, 150, "violet", tr("L'hôte", "The host"),
           tr("Relaie SYNC_CAMERA sans le toucher, et garde le dernier message pour un panneau tardif.", "Relays SYNC_CAMERA untouched, and keeps the last message for a late panel."), body_size=12)
    s.arrow(484, 130, 538, 130, INK2, 2.4)
    s.card(542, 56, 238, 150, "green", tr("Panneau B", "Panel B"),
           tr("Reçoit Q_anat et pose son cube selon sa propre calibration :", "Receives Q_anat and poses its cube with its own calibration:"), body_size=12)
    s.text(556, 168, "Q_B = Q_anat · Q_baseB", 13, 800, P["green"][0], "start", 'font-family="JetBrains Mono, monospace"')
    s.rect(20, 226, 760, 120, P["grey"][1], LINE, 12, 1)
    s.para(36, 250, tr("Q_anat est une pose de l'anatomie (« face ventrale vers moi, antérieur en haut »), pas des axes de fichier. Deux embryons orientés différemment dans leur fichier regardent donc dans la même direction anatomique. Sans calibration, Q_base = identité.",
                       "Q_anat is a pose of the anatomy (“ventral face towards me, anterior up”), not file axes. Two embryos oriented differently in their files therefore look in the same anatomical direction. Without calibration, Q_base = identity."),
           728, 12.5, 400, INK)
    s.para(36, 308, tr("Les canaux, eux, se synchronisent par nom (« Pecam1 » à « Pecam1 ») ; la coupe Z-stack et le plan oblique par position normalisée ; une photographie par vue physique (µm par pixel d'écran).",
                       "Channels sync by name (“Pecam1” to “Pecam1”); the Z-stack slice and the oblique plane by normalised position; a photograph by physical view (µm per screen pixel)."),
           728, 12.5, 400, INK2)
    s.save()


def build():
    architecture()
    sequence()
    qualite()
    temps()
    camera()


if __name__ == "__main__":
    build()
