"""Render complete SVG cards for the bank and the offline preview."""

WIDTH, HEIGHT = 640, 400
INK, PAPER, GROUND, EDGE, GUIDE = "#182b3a", "#ffffff", "#f6f4ef", "#829199", "#5d6e75"
ACCENTS = ("#ffd478", "#b2ded7", "#d9cff6", "#ffceb8")
MONO = "#d2d2d2"
OPTION_X = (10, 167, 324, 481)
OPTION_Y, OPTION_W, OPTION_H = 276, 149, 114

# Each token keeps its outline and an inset mark when all hues are merged.
SILHOUETTES = (
    ("circle", 'r="0.89"'), ("rect", 'x="-.77" y="-.77" width="1.54" height="1.54" rx=".12"'),
    ("path", 'd="M0 -.96 .87 .66Q.92 .8 .76 .8H-.76Q-.92 .8 -.87 .66Z"'),
    ("path", 'd="M0 -.99 .86 0 0 .99 -.86 0Z"'),
    ("path", 'd="M-.49 -.79H.49L.94 0 .49 .79H-.49L-.94 0Z"'),
    ("path", 'd="M0 -.88 .27 -.48 .72 -.61 .62 -.13 .95 .2 .53 .4 .46 .88 0 .66 -.46 .88 -.53 .4 -.95 .2 -.62 -.13 -.72 -.61 -.27 -.48Z"'),
    ("path", 'd="M0 .87C-.13 .77 -.88 .26 -.88 -.25A.47 .47 0 0 1 0 -.51 .47 .47 0 0 1 .88 -.25C.88 .26 .13 .77 0 .87Z"'),
    ("path", 'd="M-.89 0Q-.42 -.86 0 -.86T.89 0Q.42 .86 0 .86T-.89 0Z"'),
)


def group(body, **attrs):
    attributes = "".join(f' {key.replace("_", "-")}="{value}"' for key, value in attrs.items())
    return f"<g{attributes}>{body}</g>"


def rect(x, y, w, h, fill=PAPER, stroke=EDGE, radius=0, sw=2):
    outline = f' stroke-width="{sw}"' if stroke != "none" else ""
    return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}"'
            f' fill="{fill}" stroke="{stroke}"{outline}/>')


def path(d, stroke=INK, sw=3, fill="none", dash=None):
    extra = f' stroke-dasharray="{dash}"' if dash else ""
    return (f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"'
            f' stroke-linecap="round" stroke-linejoin="round"{extra}/>')


def circle(x, y, r, fill, stroke="none", sw=2):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>'


def mark(index):
    return (
        circle(0, 0, 0.16, INK),
        path("M-.30 0H.30", sw=".16"),
        path("M-.24 -.23 .24 .23M.24 -.23 -.24 .23", sw=".14"),
        path("M-.22 -.19 .22 -.19M-.22 .19 .22 .19", sw=".13"),
    )[index]


def token_art(value, pigment, inset):
    kind, attributes = SILHOUETTES[value % 8]
    body = (f'<{kind} {attributes} fill="{pigment}" stroke="{INK}" stroke-width=".10"'
            ' stroke-linejoin="round"/>')
    if inset:
        body += mark(value // 8)
    return body


def slot(x, y, width, height):
    return (f'<rect x="{x}" y="{y}" width="{width}" height="{height}" rx="8" fill="{PAPER}"'
            f' stroke="{GUIDE}" stroke-width="2.5" stroke-dasharray="6 5"/>')


def arrow(x, y, end, ink=GUIDE):
    head = 7 if end > x else -7
    return path(f"M{x} {y}H{end}m{-head} -5 {head} 5 {-head} 5", ink, 2.7)


def sequence_art(model, hue, token, solved):
    row = model["row"]
    gap = min(66, 554 // len(row))
    start = 320 - gap * (len(row) - 1) / 2
    parts = []
    for i, value in enumerate(row):
        x = start + i * gap
        r = min(26, gap * .38)
        if value is None:
            parts.append(slot(x - r, 130 - r, r * 2, r * 2))
            if solved is not None:
                parts.append(token(solved, x, 130, r * .84, hue(solved)))
        else:
            parts.append(token(value, x, 130, r, hue(value)))
    return arrow(start - 21, 190, start + gap * (len(row) - 1) + 21) + "".join(parts)


def pattern_art(model, hue, token, solved):
    size, cells = model["size"], model["cells"]
    pitch = min(61, 210 // size)
    left, top = (640 - size * pitch) / 2, 125 - size * pitch / 2
    parts = []
    for index, value in enumerate(cells):
        x, y = left + index % size * pitch, top + index // size * pitch
        if value is None:
            parts.append(slot(x + 3, y + 3, pitch - 6, pitch - 6))
            if solved is not None:
                parts.append(token(solved, x + pitch / 2, y + pitch / 2, pitch * .32, hue(solved)))
        else:
            fill = hue(value)
            parts.append(f'<use href="#tile" x="{x:g}" y="{y:g}"/>')
            parts.append(token(value, x + pitch / 2, y + pitch / 2, pitch * .32, fill))
    return "".join(parts)


def badge(value, x, y, r, pigment, token):
    shape, interior, ticks = value
    dots = "".join(circle(x + (i - ticks / 2) * r * .37, y + r * 1.2, r * .075, INK)
                   for i in range(ticks + 1))
    return token(shape + 8 * interior, x, y, r, pigment) + dots


def odd_art(model, pigment, token, solved):
    items = model["items"]
    pitch = min(105, 550 // len(items))
    left = 320 - (len(items) - 1) * pitch / 2
    cards = []
    for i, value in enumerate(items):
        x = left + pitch * i
        active = value == solved
        cards.append(rect(x - pitch * .43, 69, pitch * .86, 109, PAPER,
                          INK if active else "#b2bdc0", 12, 3 if active else 1.6)
                     + badge(value, x, 117, 25, pigment, token))
    return "".join(cards)


def maze_art(model, pigment, token, solved):
    cols, rows = model["cols"], model["rows"]
    step = min(43, 200 // rows)
    ox, oy = 320 - cols * step / 2, 125 - rows * step / 2
    positional = lambda cell: (ox + (cell % cols + .5) * step, oy + (cell // cols + .5) * step)
    walls = set()
    for cell in range(cols * rows):
        if cell % cols != cols - 1:
            walls.add((cell, cell + 1))
        if cell // cols != rows - 1:
            walls.add((cell, cell + cols))
    walls.difference_update(map(tuple, model["links"]))
    segments = []
    for a, b in sorted(walls):
        x, y = positional(a)
        if b == a + 1:
            segments.append(f"M{x + step / 2} {y - step / 2}v{step}")
        else:
            segments.append(f"M{x - step / 2} {y + step / 2}h{step}")
    body = rect(ox, oy, cols * step, rows * step, PAPER, INK, 2, 3)
    body += path("".join(segments), sw=2.6)
    if solved is not None:
        route = maze_route(model, model["terminals"][solved])
        trace = "L".join(f"{x:g} {y:g}" for x, y in map(positional, route))
        body += path("M" + trace, INK, 2.5, dash="3 5")
    sx, sy = positional(model["start"])
    body += circle(sx, sy, step * .29, pigment, INK, 2.2) + circle(sx, sy, step * .10, INK)
    for cell, icon in zip(model["terminals"], model["marks"]):
        body += token(icon, *positional(cell), step * .35, pigment, inset=False)
    return body


def maze_route(model, end):
    links = {tuple(edge) for edge in model["links"]}
    start = model["start"]
    routes = {start: [start]}
    queue = [start]
    for cell in queue:
        for a, b in links:
            nxt = b if a == cell else a if b == cell else None
            if nxt is not None and nxt not in routes:
                routes[nxt] = routes[cell] + [nxt]
                queue.append(nxt)
    return routes[end]


def polyomino(cells, center_x, center_y, scale, fill, source=False):
    w = max(x for x, _ in cells) + 1
    h = max(y for _, y in cells) + 1
    ox, oy = center_x - w * scale / 2, center_y - h * scale / 2
    coords = set(map(tuple, cells))
    filled, borders, rivets = [], [], []
    for x, y in cells:
        px, py = ox + x * scale, oy + y * scale
        filled.append(f"M{px} {py}h{scale}v{scale}h{-scale}Z")
        for neighbor, edge in (
            ((x, y - 1), f"M{px} {py}h{scale}"),
            ((x + 1, y), f"M{px + scale} {py}v{scale}"),
            ((x, y + 1), f"M{px} {py + scale}h{scale}"),
            ((x - 1, y), f"M{px} {py}v{scale}"),
        ):
            if neighbor not in coords:
                borders.append(edge)
        if source:
            rivets.append(circle(px + scale / 2, py + scale / 2, scale * .085, INK))
    return path("".join(filled), "none", 0, fill) + path("".join(borders), sw=2.2) + "".join(rivets)


def count_art(model, pigment, token, solved):
    body = rect(40, 81, 88, 88, PAPER, INK, 13, 2.5)
    body += token(model["target"], 84, 125, 32, pigment)
    body += path("M155 37V213", EDGE, 2, dash="5 7")
    for i, value in enumerate(model["field"]):
        if value is not None:
            x, y = 207 + 69 * (i % 6), 51 + 49 * (i // 6)
            body += token(value, x, y, 18, pigment)
            if solved is not None and value == model["target"]:
                body += path(f"M{x - 11} {y + 23}h22", sw=2.3)
    return body


def pips(number, x, y):
    return "".join(circle(x + ((i % 5) - 2) * 16, y + (i // 5 - 1) * 19, 6.4, INK)
                   for i in range(number))


def tile_grid(cols, rows, tiles, ox, oy, step, value, token):
    body = rect(ox, oy, cols * step, rows * step, PAPER, EDGE, 3, 1.8)
    grid = "".join(f"M{ox + x * step} {oy}v{rows * step}" for x in range(1, cols))
    grid += "".join(f"M{ox} {oy + y * step}h{cols * step}" for y in range(1, rows))
    body += path(grid, "#a0adaf", 1.3)
    for cell in tiles:
        x, y = ox + (cell % cols + .5) * step, oy + (cell // cols + .5) * step
        body += token(value, x, y, step * .36, INK, inset=False)
    return body


def symmetry_art(model, token, solved):
    cols, rows, value = model["cols"], model["rows"], model["token"]
    step = min(52, 185 // rows)
    oy = 125 - rows * step / 2
    body = tile_grid(cols, rows, model["tiles"], 316 - cols * step, oy, step, value, token)
    body += (slot(324, oy, cols * step, rows * step) if solved is None else
             tile_grid(cols, rows, solved, 324, oy, step, value, token))
    body += path("M320 20V230", INK, 2.6, dash="4 5")
    return body


def peg_art(stack, bead):
    return "".join(bead(value, 21 - j * 16) for j, value in enumerate(stack))


def pegs(board, x, y, scale, peg):
    body = '<use href="#stand"/>'
    body += "".join(peg(stack, (i - 1) * 31) for i, stack in enumerate(board))
    return group(body, transform=f"translate({x} {y}) scale({scale})")


def move_arrow(move, x, y):
    a, b = (x + (i - 1) * 40.3 for i in move)
    ends = 7 if b > a else -7
    return (path(f"M{a} {y}C{a} {y - 26} {b} {y - 26} {b} {y}", INK, 2.4) +
            path(f"M{b - ends} {y - 6} {b} {y} {b + ends} {y - 6}", INK, 2.4))


def order_art(model, peg, solved):
    parts = []
    for x, board, move in zip((75, 237, 399), model["frames"], model["arrows"]):
        parts.append(move_arrow(move, x, 94) + pegs(board, x, 150, 1.3, peg) +
                     arrow(x + 65, 149, x + 93))
    finish = slot(507, 96, 108, 99)
    if solved is not None:
        finish += pegs(solved, 561, 150, 1.08, peg)
    return "".join(parts) + finish


def render(puzzle, mono=False, demo=False):
    kind, model = puzzle["type"], puzzle["model"]
    age, ordinal = map(int, puzzle["id"].split("-")[1:])
    base = (age + ordinal) % len(ACCENTS)
    palette = (MONO,) * len(ACCENTS) if mono else ACCENTS
    pigment = palette[base]
    symbols, stacks, beads = {}, {}, {}
    solution = next(option["value"] for option in puzzle["options"]
                    if option["id"] == puzzle["answer"])
    solved = solution if demo else None

    def token(value, x, y, radius, color, inset=True):
        key = value, color, inset
        if key not in symbols:
            symbols[key] = f"t{len(symbols)}"
        ref = symbols[key]
        return f'<use href="#{ref}" transform="translate({x:g} {y:g}) scale({radius:g})"/>'

    def bead(value, y):
        if value not in beads:
            beads[value] = f"b{len(beads)}"
        return f'<use href="#{beads[value]}" y="{y}"/>'

    def peg(stack, x):
        key = tuple(stack)
        if key not in stacks:
            stacks[key] = f"p{len(stacks)}"
        return f'<use href="#{stacks[key]}" x="{x}"/>'

    # Repeat each prompt hue with a visible shape. Every candidate is painted
    # in the missing slot's hue, including the three incorrect candidates.
    if kind in ("sequence", "pattern"):
        observed = model["row"] if kind == "sequence" else model["cells"]
        hues = {value: palette[(base + i) % len(palette)] for i, value in enumerate(
            dict.fromkeys(value for value in observed if value is not None)
        )}
        art = (sequence_art if kind == "sequence" else pattern_art)(
            model, hues.__getitem__, token, solved
        )
        draw = lambda v, x, y: token(v, x, y, 33, hues[solution])
    elif kind == "odd":
        art = odd_art(model, pigment, token, solved)
        draw = lambda v, x, y: badge(v, x, y - 8, 28, pigment, token)
    elif kind == "maze":
        art = maze_art(model, pigment, token, solved)
        draw = lambda v, x, y: token(model["marks"][v], x, y, 31, pigment, inset=False)
    elif kind == "shadow":
        scale = 14
        art = polyomino(model["cells"], 320, 125, 30, pigment, True)
        draw = lambda v, x, y: polyomino(v, x, y, scale, INK)
    elif kind == "count":
        art = count_art(model, pigment, token, solved)
        draw = lambda v, x, y: pips(v, x, y)
    elif kind == "symmetry":
        art = symmetry_art(model, token, solved)
        cols, rows, value = model["cols"], model["rows"], model["token"]
        step = min(26, 96 // rows)
        draw = lambda v, x, y: tile_grid(cols, rows, v, x - cols * step / 2,
                                         y - rows * step / 2, step, value, token)
    elif kind == "order":
        art = order_art(model, peg, solved)
        draw = lambda v, x, y: pegs(v, x, y, 1.26, peg)
    else:
        raise ValueError(f"Unknown puzzle type: {kind}")

    options = []
    for x, option in zip(OPTION_X, puzzle["options"]):
        options.append(group(
            rect(0, 0, OPTION_W, OPTION_H, PAPER, GUIDE, 12, 2.4) +
            draw(option["value"], OPTION_W / 2, OPTION_H / 2),
            id=option["id"], transform=f"translate({x} {OPTION_Y})",
        ))
    definitions = "".join(group(token_art(*key), id=ref) for key, ref in symbols.items())
    if kind == "pattern":
        pitch = min(61, 210 // model["size"])
        definitions += group(rect(2, 2, pitch - 4, pitch - 4, PAPER, "#b2bdc0", 7, 1.3), id="tile")
    if stacks:
        stand = rect(-47, 30, 94, 8, INK, "none", 3) + path("M-31 29V-37M0 29V-37M31 29V-37", EDGE, 2.5)
        peg_defs = "".join(group(peg_art(key, bead), id=ref) for key, ref in stacks.items())
        definitions += group(stand, id="stand")
        definitions += "".join(group(token_art(key, pigment, True), transform="scale(8.1)", id=ref)
                               for key, ref in beads.items())
        definitions += peg_defs
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {WIDTH} {HEIGHT}">'
            + (f"<defs>{definitions}</defs>" if definitions else "")
            + rect(7, 7, 626, 240, GROUND, "none", 17)
            + group(art, id="prompt") + "".join(options) + "</svg>\n")
