#!/usr/bin/env python3
"""Generate the album's SVG, manifest and offline preview data with stdlib only."""

import argparse
import json
from pathlib import Path

from artwork import ART, BLUE, INK, PALETTES, WHITE, circle, group, path, rect, sparkle

ROOT = Path(__file__).resolve().parents[1]
PAGE_WIDTH, PAGE_HEIGHT = 720, 656
SLOT_SIZE = 122
SLOTS = [(x, y) for y, xs in (
    (186, (539, 350, 161)),
    (332, (575, 425, 275, 125)),
    (478, (539, 350, 161)),
) for x in xs]

THEMES = {
    "soccer": ("כדורגל", "soccer", 30, "ball"),
    "basketball": ("כדורסל", "streetSlam", 10, "ball"),
    "tennis": ("טניס", "tennis", 30, "racket"),
    "racing": ("מרוצים", "islandRacing", 30, "helmet"),
    "space": ("חלליות", "alienDefense", 30, "capsule"),
    "farm-city": ("חווה ועיר", None, None, "seedling"),
}
RARITIES = ("common", "common", "common", "common", "uncommon",
            "uncommon", "uncommon", "rare", "rare", "rare")

# The paper edges share a cut style and vary with the artwork's footprint.
CUTS = {
    "seal": "M60 7C68 3 75 6 81 12 90 10 98 14 101 23 110 27 114 35 112 43 118 50 118 58 114 65 118 74 114 83 107 89 106 98 100 104 92 106 88 114 80 117 72 114 64 120 55 118 49 114 39 118 31 114 26 107 17 107 11 101 10 92 3 86 2 78 6 70 1 63 2 55 7 48 4 40 7 32 14 27 15 18 23 13 32 13 39 6 48 4 56 8Z",
    "round": "M43 8q17-6 34 0 21 0 29 17 12 9 11 30 4 22-9 37-5 18-25 22-18 8-38 0-23-1-34-21-13-15-8-39-2-20 14-34Q27 8 43 8Z",
    "ticket": "M30 9 89 7q13 0 17 12l5 14q-5 9 3 18l1 41q0 14-14 18l-22 6-49-3q-17 0-21-14L5 79q8-9-1-19l3-29Q10 12 30 9Z",
    "shield": "M21 17 56 6q5-2 10 0l32 11q14 5 15 21l2 36q0 16-13 24l-30 17q-12 7-24 0L17 96Q5 88 5 73l2-36q0-15 14-20Z",
}
CUT_INSET = "translate(4 4) scale(.933333)"
SHAPES = ("seal", "round", "ticket", "shield", "round", "ticket", "round",
          "seal", "shield", "seal")

# Top and bottom scenic bands. They stay outside the sticker touch targets.
SCENES = {
    "soccer": (
        "M67 75h206l30-25h185l35 25h137M104 82l23 13h114l32-20m249 0 26 20h83M171 75l31-25m383 25-30-25",
        "M55 598 141 554h438l82 44M73 620h572m-215-66 30 66m-172-66-31 66m-53-40h312m-130-26q34 10 24 25t-50 13q-39-1-45-13t25-25",
        [(117, 64), (238, 58), (490, 83), (625, 62)],
    ),
    "basketball": (
        "M68 62h199l27 11h193l35-11h136M92 81h171l24 12h211l28-12h117M135 43h96m321 0h56m-480 5v42m456-42v42",
        "M56 572h606M56 587h606M56 603h606M56 620h606M77 572v15m53 0v16m53 0v17m61-48v15m72 0v16m62 0v17m60-48v15m72 0v16m61 0v17m44-48v15M307 572q53 46 106 0",
        [(102, 71), (249, 70), (501, 50), (629, 78)],
    ),
    "tennis": (
        "M66 87h210m220 0h165M82 87V54h184m236 0h139v33M99 69h168m231 0h124M121 50v35m395-35v35",
        "M54 623 124 555h474l63 68ZM78 606h563M96 588h529M160 555l-51 68m450-68 52 68M289 556l-21 67m161-67 24 67M139 579h439",
        [(105, 58), (241, 84), (515, 58), (635, 81)],
    ),
    "racing": (
        "M67 76h133q36 0 63-22h206q24 0 42 11t34 11h113M67 91h135q41 0 66-21h192q20 0 40 12t46 9h112M97 52h63m390 1h75",
        "M54 608h135q35 0 71-25t66-25h77q40 0 72 26t63 24h123M54 623h135q42 0 81-28t61-22h66q37 0 69 27t72 23h123M119 589h83m317 0h77",
        [(102, 69), (242, 60), (510, 58), (642, 65)],
    ),
    "space": (
        "M68 88q117-49 200-29m226 4q75-25 164 22M83 72q61-23 88-22m399 1q44 7 72 18",
        "M54 620q48-19 91-16 51 3 108-23 67-30 137-18 50 8 95 29 37 16 81 12 50-5 95 16M187 612q37-5 73-22m204-1q29 14 56 19",
        [(92, 57), (169, 80), (247, 57), (500, 80), (574, 57), (636, 81)],
    ),
    "farm-city": (
        "M67 87q42-19 89-16 29 0 49 16m317 0q36-21 75-18 30 2 62 18M82 74V56l19-12 21 12v14m13-1V53l14-9 16 9v16m409 1V52l14-11 18 11v17m10 2V57l17-10 14 10v20",
        "M54 620q60-42 138-54 89-14 170 14 79-33 161-14 69 17 138 54M66 628q70-38 139-49m-45 49q54-29 109-44m-32 44q49-29 74-34m49-13q77 15 112 47m-15-54q83 23 127 54m-19-51q39 12 70 32",
        [(102, 65), (240, 63), (501, 70), (647, 51)],
    ),
}


def field(*names):
    return list(names)


def predicate(op, source, **args):
    return {"op": op, "path": source, **args}


def stages(game, stars, count):
    return predicate("stageCount", field("minigameProgress", game, "stars"),
                     minimumStars=stars, minimum=count)


def league_finishes(count, place=12):
    return predicate("raceCount", field("islandRacingLeague", "history"),
                     maximumPlace=place, minimum=count)


def city_conditions():
    missions = field("completedMissions")
    city_goals = field("city", "claimedGoals")
    known = ["water", "school", "farm", "hospital", "tennis", "factory", "basketball",
             "pool", "athletics", "police", "prison", "harbor"]
    return [
        predicate("contains", missions, value="water"),
        predicate("contains", missions, value="school"),
        predicate("contains", missions, value="farm"),
        predicate("contains", city_goals, value="water"),
        predicate("contains", missions, value="factory"),
        predicate("contains", city_goals, value="production"),
        predicate("uniqueCount", missions, minimum=5, values=known),
        predicate("uniqueCount", missions, minimum=7, values=known),
        predicate("uniqueCount", missions, minimum=9, values=known),
        predicate("contains", missions, value="harbor"),
    ]


def conditions(theme, game):
    if theme == "farm-city":
        return city_conditions()
    if theme == "racing":
        league = [(1, 12), (2, 12), (1, 3), (3, 12), (1, 1),
                  (4, 12), (2, 3), (2, 1), (6, 12), (3, 3)]
        classic = [(1, 1), (1, 2), (2, 1), (1, 3), (3, 1),
                   (1, 4), (2, 2), (3, 2), (1, 6), (3, 3)]
        return [{"any": [league_finishes(n, place), stages(game, stars, count)]}
                for (n, place), (stars, count) in zip(league, classic, strict=True)]
    first_win = predicate("atLeast", field("minigameWins", game), minimum=1)
    milestones = [(1, 2), (2, 1), (1, 3), (3, 1), (1, 5),
                  (2, 3), (3, 2), (1, 7), (3, 4)]
    return [first_win] + [stages(game, stars, count) for stars, count in milestones]


def manifest():
    result = {
        "schemaVersion": 1,
        "save": {"key": "island.v1", "verifiedVersion": 19,
                 "optionalEarlyStarsKey": "island.openStages.v1"},
        "coordinateSystem": {"origin": "top-left", "unit": "svg-viewBox"},
        "pages": [],
        "stickers": [],
    }
    for theme, (label, game, stage_count, cover) in THEMES.items():
        page = {"id": theme, "labelHe": label, "asset": f"pages/{theme}.svg",
                "coverStickerId": f"{theme}.{cover}", "width": PAGE_WIDTH, "height": PAGE_HEIGHT}
        if game is not None:
            page.update(game=game, stageCount=stage_count)
        result["pages"].append(page)

        rows = zip(ART[theme], SLOTS, SHAPES, RARITIES, conditions(theme, game), strict=True)
        for slot, ((name, name_he, _), (x, y), cut, rarity, condition) in enumerate(rows, 1):
            result["stickers"].append({
                "id": f"{theme}.{name}", "labelHe": name_he,
                "asset": f"stickers/{theme}/{name}.svg", "rarity": rarity, "condition": condition,
                "page": theme, "position": {"slot": slot, "cx": x, "cy": y,
                                            "width": SLOT_SIZE, "height": SLOT_SIZE,
                                            "outline": cut},
            })
    return result


def svg(width, height, content):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" '
            f'width="{width}" height="{height}" fill="none">\n{content}\n</svg>\n')


def art_group(theme, art):
    accent, light, _, _ = PALETTES[theme]
    original = art.replace("$a", accent).replace("$l", light)
    return (
        f'<g stroke="{INK}" stroke-width="4.35" stroke-linecap="round" stroke-linejoin="round">'
        + group("translate(9 9) scale(1.02)", original) + "</g>"
    )


def sticker_svg(theme, cut, art):
    accent, light, paper, _ = PALETTES[theme]
    shape = CUTS[cut]
    body = (
        group(CUT_INSET,
              group("translate(0 1.6)", path(shape, accent, INK, 2.2))
              + path(shape, WHITE, INK, 2.1)
              + group("translate(7.2 7.2) scale(.88)", path(shape, paper)))
        + circle(93, 30, 2.6, light)
        + sparkle(25, 25, 5.6, accent)
        + circle(22, 34, 1.8, accent)
        + sparkle(95, 91, 4.6, accent)
        + art_group(theme, art)
    )
    return svg(120, 120, body)


def page_svg(theme, rows):
    accent, light, paper, page_ink = PALETTES[theme]
    upper, lower, flecks = SCENES[theme]
    shape_line = (
        f'<g stroke="{page_ink}" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.4" opacity=".52">'
        + path(upper) + path(lower) + "</g>"
    )
    binding = (
        path("M681 6h16q17 0 17 18v608q0 18-17 18h-16Z", light)
        + path("M681 6v644", stroke=page_ink, width=1.8)
        + "".join(circle(698, y, 4.5, page_ink) for y in (36, 92, 564, 620))
    )
    decorations = "".join(sparkle(x, y, 8.5, accent) for x, y in flecks)
    cover = next(art for name, _, art in ART[theme] if name == THEMES[theme][3])
    crest = (circle(350, 63, 40, WHITE, page_ink)
             + circle(350, 63, 32, light, "none")
             + group("translate(313.4 26.4) scale(.61)", art_group(theme, cover)))

    slots = []
    for row, (_, _, art) in zip(rows, ART[theme], strict=True):
        p = row["position"]
        cut = CUTS[p["outline"]]
        outline = (f'<path d="{cut}" fill="{WHITE}" fill-opacity=".77" stroke="{page_ink}" '
                   'stroke-width="2.1" stroke-dasharray="3.7 4.7" stroke-linecap="round"/>')
        ghost = '<g opacity=".18">' + group("translate(10 10) scale(.83333)", art_group(theme, art)) + "</g>"
        scale = p["width"] / 120
        slots.append(group(f'translate({p["cx"] - SLOT_SIZE / 2:g} {p["cy"] - SLOT_SIZE / 2:g}) scale({scale:g})',
                           group(CUT_INSET, outline) + ghost))
    body = (
        rect(5, 5, 710, 646, 21, paper)
        + rect(18, 19, 649, 618, 15, WHITE).replace("/>", ' opacity=".35"/>')
        + binding
        + f'<rect x="5" y="5" width="710" height="646" rx="21" fill="none" stroke="{INK}" stroke-width="2.3"/>'
        + shape_line + decorations + crest + "".join(slots)
    )
    return svg(PAGE_WIDTH, PAGE_HEIGHT, body)


def json_text(value):
    return json.dumps(value, ensure_ascii=False, indent=2) + "\n"


def outputs():
    data = manifest()
    yield "achievements.json", json_text(data)
    view = {"pages": data["pages"], "stickers": [
        {key: row[key] for key in ("id", "labelHe", "asset", "page", "position")}
        for row in data["stickers"]
    ]}
    yield "preview-data.js", "window.stickerAlbumPreview = " + json_text(view).rstrip() + ";\n"
    for theme in THEMES:
        rows = [row for row in data["stickers"] if row["page"] == theme]
        yield f"pages/{theme}.svg", page_svg(theme, rows)
        for row, (_, _, art) in zip(rows, ART[theme], strict=True):
            yield row["asset"], sticker_svg(theme, row["position"]["outline"], art)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="check byte-for-byte without writing")
    check = parser.parse_args().check
    mismatches = []
    for rel, content in outputs():
        target = ROOT / rel
        if check:
            if not target.is_file() or target.read_bytes() != content.encode("utf-8"):
                mismatches.append(rel)
        else:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(content, encoding="utf-8", newline="\n")
    if mismatches:
        parser.exit(1, "Stale or missing outputs: " + ", ".join(mismatches) + "\n")
    print("68 generated outputs" + (" match" if check else " written"))


if __name__ == "__main__":
    main()
