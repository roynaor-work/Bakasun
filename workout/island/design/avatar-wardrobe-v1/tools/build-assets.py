#!/usr/bin/env python3
"""Generate the original transparent wardrobe SVGs and canonical catalog."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
INK = "#19233c"
WHITE = "#fff4d8"


def path(d, fill, stroke=INK, width=4):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>'


def detail(d, color=WHITE, width=7):
    return path(d, "none", color, width)


def disk(x, y, r, fill, width=0):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{INK}" stroke-width="{width}"/>'


def svg(content, box=(0, 0, 100, 100)):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{box[2]}" height="{box[3]}" viewBox="{" ".join(map(str, box))}">{content}</svg>\n'


# Head pieces share the same forehead datum in the middle of the bottom edge.
HEAD = [
    ("side-sweep", "שביל צד", 80, "קשת אלכסונית", path("M5 85Q6 43 27 34Q56 20 86 38Q99 48 96 83L80 94L67 70Q38 90 14 91Z", "#542e25") + detail("M21 61Q47 41 78 43", "#d89a50")),
    ("curl-cloud", "ענן תלתלים", 100, "פסגה מעוגלת בגלים", path("M8 92Q-1 74 10 62Q6 45 25 40Q29 20 47 31Q63 18 75 35Q93 31 94 54Q103 58 95 77L95 95L76 87Q58 100 43 86Q29 98 8 92Z", "#412739") + detail("M22 63q10-12 18 0m10-14q10-10 18 2m5 16q9-9 13 1", "#df9f64", 6)),
    ("braid-pair", "שתי צמות", 140, "צמד צמות משתלשלות", path("M20 61Q33 39 50 43Q74 39 84 63L95 74L98 95L84 122L71 128L67 115L76 96L74 76L50 68L26 76L24 96L33 115L29 128L16 122L2 95L5 74Z", "#442c2b") + detail("M9 86l14 7m-6 10 11 4m63-21-14 7m6 10-11 4", "#e7a858", 6) + detail("M19 117l9 3m53-3-9 3", "#ffdf81", 7)),
    ("top-knot", "פקעת גבוהה", 120, "פקעת אחת מעל הראש", path("M29 40Q18 30 25 16Q32 1 50 7Q67 1 75 16Q82 30 71 40Q92 50 95 87L84 94L65 79L50 85L35 79L16 94L5 87Q8 50 29 40Z", "#46271e") + detail("M35 39q15 7 30 0", "#ffe49b", 8) + detail("M35 22q14-11 27-1", "#c78856", 6)),
    ("twin-puffs", "שתי פקעות", 140, "שתי פקעות בצידי הראש", path("M30 56Q20 51 20 42Q2 45 3 27Q-2 8 15 8Q27-2 39 10Q51 19 42 43L50 48L58 43Q49 19 61 10Q73-2 85 8Q102 8 97 27Q98 45 80 42Q80 51 70 56Q93 66 94 89L84 96L50 77L16 96L6 89Q7 66 30 56Z", "#4d3046") + detail("M12 24q9-10 18 0m40 0q9-10 18 0", "#f3b366") + detail("M19 44l12 8m50-8-12 8", "#feebae", 6)),
    ("ridge", "רכס קופצני", 100, "שלושה קצוות זקופים", path("M7 90Q8 66 23 58L29 38L43 48L57 15L67 45L84 33L87 62Q97 72 95 89L76 96L52 82L22 96Z", "#56283c") + detail("M30 75L57 42L56 66", "#efa364", 8)),
    ("bob", "קארה עגול", 100, "מסגרת ישרה משני הצדדים", path("M5 103L7 75Q8 36 34 35Q63 26 83 47Q96 58 96 86L98 103L80 112L74 73Q52 82 30 68L24 110Z", "#693e2b") + detail("M19 73Q20 48 45 47", "#edaf6d")),
    ("sun-cap", "מצחייה", 80, "מצחייה בולטת לימין", path("M5 80L10 63Q15 42 43 39Q66 39 78 54L85 69L99 76L96 87L70 98L19 95L4 88Z", "#257da4") + path("M6 81Q44 83 82 69L99 76L96 87L70 98L19 95L4 88Z", "#f6cc68") + detail("M29 63l18-8")),
    ("rib-beanie", "כובע סרוג", 120, "כובע עם פונפון וקפל", disk(51, 23, 15, "#ffe38e", 4) + path("M7 83Q6 49 24 39Q48 24 73 39Q92 48 93 83L86 95L15 95Z", "#9353a0") + path("M7 76Q42 82 93 76L93 91Q50 102 7 91Z", "#ffe38e") + detail("M32 53l-6 12m23-16v15m17-11 6 12", "#f8b7e0", 6)),
    ("trail-bucket", "כובע טיולים", 120, "שוליים רחבים משני הצדדים", path("M22 70L29 46Q50 35 72 45L80 70L98 81L96 94Q51 103 4 94L2 81Z", "#47774a") + path("M4 82Q51 72 96 82L96 94Q51 103 4 94Z", "#f2cf87") + detail("M23 68Q49 59 77 68", "#cbefab", 7)),
    ("open-visor", "מצחייה פתוחה", 100, "פתח מעל הרצועה", path("M6 75Q10 60 19 57L27 62Q24 69 22 74Q62 74 84 64L94 71L98 82Q72 95 32 95L8 91Z", "#f38054") + detail("M25 85L67 82", "#fff1bc", 8)),
    ("earflap", "כובע אוזניים", 160, "כנפיים משני צידי הפנים", path("M7 98L9 71Q11 48 26 41Q52 29 75 42Q94 51 93 73L95 98L82 110L71 95L71 75Q51 70 29 75L30 95L17 110Z", "#294970") + path("M18 67Q50 55 82 67L81 82Q51 72 20 82Z", "#ffda82") + detail("M15 86v11m71-11v11", "#ffd585", 7)),
]

# Each file is one shoe. The other foot uses the same artwork mirrored.
SOLE = "M6 76Q34 82 95 70L97 82Q91 93 62 91L12 91Q4 89 6 76Z"
LOW = "M7 78L10 48Q16 44 26 50L39 61L66 62Q85 59 93 66L96 76Q80 87 18 85Z"
HI = "M7 78L9 29Q21 25 37 33L44 50L56 60L78 61Q91 61 96 74L95 81Q49 90 14 86Z"
RUN = "M6 78L14 44L26 42L42 58L65 66L84 63L97 74L94 83L21 88Z"
SHOES = [
    ("court-low", "נעלי מגרש נמוכות", 80, "שלושה חריצי שרוך", LOW, "#2d4e78", WHITE, detail("M30 58l-5 17m19-14-5 17m19-17-4 16", WHITE, 9)),
    ("high-top", "נעליים גבוהות", 140, "צווארון גבוה ושתי רצועות", HI, "#3e2b5a", "#f1c573", detail("M12 40l26 6m-25 13 30 6", "#f4cae7", 11)),
    ("split-toe", "נעליים עם חרטום בהיר", 100, "חרטום בהיר מעל סוליה כהה", LOW, "#27585b", "#33324a", path("M59 67Q87 60 92 68L96 76Q78 88 57 83Z", "#ffda8a")),
    ("trail-lug", "נעלי שטח משוננות", 120, "ארבע שיניים בסוליה", RUN, "#7c513b", "#ebaa70", detail("M17 89v6m18-5v6m17-5v4m18-6v4", INK, 7) + detail("M33 63l13 7l12-2")),
    ("strap", "נעליים עם אבזם", 100, "רצועה בודדת עם אבזם", LOW, "#f6ce7d", "#62333d", path("M25 54l20 3 10 27-27-1Z", "#693443") + path("M31 63h18v13H31Z", "#fff3d2", INK, 3)),
    ("heel-tab", "נעלי לשונית", 100, "לולאה מרובעת מאחורי העקב", LOW, "#346c88", "#ece9ce", path("M7 59L6 25L22 27L26 54L18 60L15 36L12 36L15 57Z", "#ecbc65")),
    ("wave-sole", "נעלי גל", 120, "גל בהיר לאורך הדופן", RUN, "#b7d2e6", "#4b4377", detail("M12 76Q26 49 40 72T73 72L88 69", "#46345b", 11)),
    ("zig-tread", "נעלי שיניים", 140, "פס משונן כהה לרוחב", HI, "#f2bf65", "#694537", detail("M13 64l13 7 9-9 11 12 9-6 12 11 12-5", INK, 9)),
    ("dot-pair", "נעלי שתי נקודות", 100, "שתי נקודות גדולות בצד", LOW, "#4c496c", "#edd394", disk(30, 65, 10, "#f9f2d9") + disk(59, 73, 9, "#f9f2d9")),
    ("ankle-wrap", "נעלי כריכה", 160, "רצועות מצטלבות בקרסול", HI, "#286765", "#f3d896", detail("M14 37L49 74M34 37L14 72", "#e5f5cc", 10)),
]

BAND = "M4 30Q47 40 96 28L96 63Q50 78 4 62Z"
WRIST = "M15 26Q49 13 85 26L94 65Q57 84 6 66Z"
ACCESSORIES = [
    ("wrist-wide", "צמיד בד רחב", "wrist", 60, "גוש בהיר רציף", path(WRIST, "#f3c980") + detail("M12 55Q51 65 89 53", "#693343", 5)),
    ("wrist-double", "צמיד שני פסים", "wrist", 80, "שני פסים מקבילים", path("M6 20Q52 33 94 20L98 74Q52 90 3 74Z", "#272240") + detail("M17 34Q52 43 83 34M15 60Q52 72 86 60", "#fff0be", 10)),
    ("wrist-beads", "צמיד חרוזים", "wrist", 100, "שלוש בליטות עגולות", path("M5 47Q49 75 95 44L95 64Q50 91 5 64Z", "#614578") + disk(18, 49, 16, "#fff7dc", 5) + disk(50, 61, 23, "#413450", 5) + disk(83, 49, 16, "#fff7dc", 5)),
    ("wrist-notch", "צמיד מחודד", "wrist", 110, "לוחית מרכז עם חוד", path("M1 51L49 18L100 51L49 91Z", "#503454") + path("M41 47L50 36L60 48L51 61Z", "#ffdd8d", "none", 0)),
    ("band-stripe", "סרט ראש עם פס", "headband", 60, "פס אורכי במרכז", path(BAND, "#263458") + detail("M10 47Q50 58 90 44", WHITE, 15)),
    ("band-knotted", "סרט ראש עם קשר", "headband", 100, "קשר מרכזי עם שתי כנפיים", path(BAND, "#943c66") + path("M50 41Q32 17 22 25L26 54L48 51L69 58L78 26Q64 20 50 41Z", "#f6cc85") + disk(50, 44, 10, "#fff2ca", 4)),
    ("band-blocks", "סרט ראש משובץ", "headband", 100, "שלושה ריבועים", path(BAND, "#fff2ca") + path("M12 35l20 3-1 27-20-4Zm28 4h20v31H40Zm31-1 20-4v27l-20 4Z", "#26374c", "none", 0)),
    ("band-tail", "סרט ראש עם קצוות", "headband", 110, "שני קצוות לצד הראש", path("M5 25Q49 38 98 24L98 57L90 64L100 90L82 82L75 98L65 68Q34 72 5 58Z", "#574683") + detail("M12 42Q52 52 91 39", "#f8df9d", 10)),
]

SOCCER = detail("M50 44L50 8M50 44L90 28M50 44L76 83M50 44L21 83M50 44L9 29", INK, 3)
HOOPS = detail("M50 6Q60 49 50 94M6 50Q51 42 94 50M20 18Q43 43 21 82M80 18Q56 49 79 82", INK, 4.5)
BALLS = [
    ("pitch-panels", "כדורגל מחומשים", "soccer", 80, "מחומש מרכזי כהה", "#fff2ce", SOCCER + path("M50 25L71 41L63 64L37 64L29 41Z", "#29344d")),
    ("pitch-cross", "כדורגל קשת מצטלבת", "soccer", 100, "רצועות כהות מצטלבות", "#f7c35f", detail("M9 11Q57 38 93 83M12 88Q46 50 88 13", "#2d4371", 13) + disk(50, 49, 8, "#fff2d2")),
    ("pitch-half", "כדורגל חצי ירח", "soccer", 120, "שדה כהה על חצי הכדור", "#f7e9b7", path("M0 9Q51 8 63 49T100 95H0Z", "#375375", "none", 0) + detail("M15 20L52 35M10 56L63 72", "#f6df9d", 5)),
    ("pitch-rings", "כדורגל טבעות", "soccer", 140, "טבעת מרכזית ושתי נקודות", "#62977c", disk(50, 50, 27, "#f6dfac") + disk(50, 50, 15, "#2c4659") + disk(13, 50, 7, "#fff3cd") + disk(87, 50, 7, "#fff3cd")),
    ("court-classic", "כדורסל כתום", "basketball", 80, "ארבעה תפרים כהים", "#ea8a58", HOOPS),
    ("court-bisect", "כדורסל שני גוונים", "basketball", 100, "חלוקה חדה לבהיר וכהה", "#f3b35d", path("M0 0H100V42Q44 65 0 99Z", "#fff1c7", "none", 0) + HOOPS),
    ("court-dark", "כדורסל תפרים בהירים", "basketball", 120, "ארבעה תפרים בהירים", "#433351", HOOPS.replace(INK, "#ffe6ad").replace('width="4.5"', 'width="6"')),
    ("court-belt", "כדורסל עם חגורה", "basketball", 140, "רצועה רחבה ותפרים", "#df8453", detail("M4 48Q51 36 96 48", "#f9e4a9", 22) + HOOPS),
]


def main():
    items = []

    def add(item_id, name, slot, coins, cue, illustration, box=(0, 0, 100, 100), **properties):
        folder = ROOT / "assets" / slot
        folder.mkdir(parents=True, exist_ok=True)
        asset = folder / f"{item_id}.svg"
        asset.write_text(svg(illustration, box), encoding="utf-8")
        items.append(dict(id=item_id, nameHe=name, slot=slot, priceCoins=coins,
                          shapeCueHe=cue, svg=asset.relative_to(ROOT).as_posix(), **properties))

    for i, (item_id, name, coins, cue, art) in enumerate(HEAD):
        add(item_id, name, "head", coins, cue, art, (-4, -2, 108, 132),
            kind="hair" if i < 7 else "hat")
    for item_id, name, coins, cue, upper, body, sole, art in SHOES:
        add(item_id, name, "shoes", coins, cue, path(upper, body) + path(SOLE, sole) + art,
            (-3, 15, 106, 84))
    for item_id, name, anchor, coins, cue, art in ACCESSORIES:
        add(item_id, name, "accessory", coins, cue, art, (0, 12, 103, 89), kind=anchor)
    for item_id, name, sport, coins, cue, fill, art in BALLS:
        body = ('<defs><clipPath id="edge"><circle cx="50" cy="50" r="45"/></clipPath></defs>'
                f'<g clip-path="url(#edge)">{disk(50, 50, 46, fill)}{art}</g>'
                f'{disk(50, 50, 45, "none", 5)}'
                + detail("M24 29Q30 20 40 17", "#fff3da", 4))
        add(item_id, name, "ball", coins, cue, body, sport=sport)
    (ROOT / "wardrobe.json").write_text(json.dumps({
        "schemaVersion": 1, "currency": "money", "priceUnitHe": "מטבעות האי",
        "items": items
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
