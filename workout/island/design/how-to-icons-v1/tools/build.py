"""Build the standalone SVG clips, stage manifest and offline preview."""
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = "6806a715a5507a62b6e07193e89c91b2519187be"
SECONDS = 4.5
INK = "#101b2c"
LIGHT = "#f6f9ff"
GOLD = "#ffca64"
MINT = "#7af1bf"
BLUE = "#81dfff"
RED = "#ff846a"
PEACH = "#ffd8b4"

PALETTES = {
    "soccer": ("#164d44", "#28725b", MINT),
    "streetSlam": ("#563b38", "#775041", GOLD),
    "tennis": ("#183e5f", "#2e6683", BLUE),
    "islandRacing": ("#334663", "#25515c", "#ffa382"),
    "alpineRush": ("#294a69", "#487e9c", "#a6ecff"),
    "fireRescue": ("#4f3d54", "#704754", "#ffa598"),
    "alienDefense": ("#241f4c", "#342d61", "#c1acff"),
    "navalDuel": ("#244f66", "#286983", BLUE),
    "boarDefense": ("#524437", "#746041", GOLD),
}
NAMES = {
    "soccer": "כדורגל", "streetSlam": "כדורסל", "tennis": "טניס",
    "islandRacing": "מרוץ מכוניות", "alpineRush": "סקי", "fireRescue": "כבאות והצלה",
    "alienDefense": "הגנת חלל", "navalDuel": "קרב ספינות", "boarDefense": "הגנת החוף",
}


def path(d, fill="none", stroke=INK, width=2.5, **attrs):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{width}"{attributes(attrs)}/>'


def attributes(attrs):
    return "".join(f' {key.replace("_", "-")}="{value}"' for key, value in attrs.items())


def circle(x, y, radius, fill, stroke="none", width=2):
    return f'<circle cx="{x}" cy="{y}" r="{radius}" fill="{fill}" stroke="{stroke}" stroke-width="{width}"/>'


def rect(x, y, w, h, fill, radius=0, stroke="none", width=2):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{fill}" stroke="{stroke}" stroke-width="{width}"/>'


def oval(x, y, rx, ry, fill):
    return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{fill}"/>'


def track(kind, values, name, transform=None):
    times = ";".join(f"{time / SECONDS:.6f}" for time, _ in values)
    points = ";".join(str(value) for _, value in values)
    extra = attributes({"type": transform}) if transform else ""
    return (
        f'<{kind} attributeName="{name}"{extra} dur="{SECONDS}s" repeatCount="indefinite" '
        f'calcMode="linear" keyTimes="{times}" values="{points}"/>'
    )


def motion(art, *positions, element_id=None):
    # The wrapper starts at the first keyframe even when SMIL is unavailable.
    frames = [(time, f"{x} {y}") for time, x, y in positions]
    anim = track("animateTransform", frames, "transform", "translate")
    attrs = attributes({"id": element_id}) if element_id else ""
    return f'<g{attrs} transform="translate({frames[0][1]})">{anim}{art}</g>'


def at(art, x, y, scale=1):
    return f'<g transform="translate({x} {y}) scale({scale})">{art}</g>'


def fade(art, *frames, element_id=None):
    attrs = attributes({"id": element_id}) if element_id else ""
    animation = track("animate", frames, "opacity")
    return f'<g opacity="{frames[0][1]}"{attrs}>{animation}{art}</g>'


def show(art, start, end=4.3, element_id=None):
    return fade(art, (0, 0), (start, 0), (start + .12, 1), (end, 1), (min(end+.15, SECONDS), 0), (SECONDS, 0),
                element_id=element_id)


def one_motion(art, start, end, waypoints, element_id="action"):
    x0, y0 = waypoints[0]
    xe, ye = waypoints[-1]
    positions = [(0, x0, y0), (start, x0, y0)]
    positions.extend((start + (end - start) * i / (len(waypoints) - 1), x, y)
                     for i, (x, y) in enumerate(waypoints[1:], 1))
    positions += [(4.32, xe, ye), (SECONDS, x0, y0)]
    return motion(art, *positions, element_id=element_id)


# The index fingertip is at local (0, 0). The palm trails down and right.
HAND = path("M-5 6Q-8 2-5-2Q-2-7 3-3L11 7Q14 5 17 9Q21 7 24 12Q28 11 31 16"
            "L37 25Q43 35 35 42Q29 48 20 42L5 31Q0 27 4 23Q7 21 12 24L14 25Z",
            PEACH, INK, 3)
HAND += path("M1 0L10 12M9 25L19 33", stroke="#cc845a", width=1.6)


def hand(*positions):
    return motion(at(HAND, 0, 0, .82), *positions, element_id="hand")


def drag_hand(x, y, dx, dy, press=.68, release=1.88):
    return hand((0, x+16, y+7), (.28, x+16, y+7), (press, x, y),
                (press+.14, x, y), (release-.23, x+dx, y+dy),
                (release, x+dx, y+dy), (release+.38, x+dx+16, y+dy+7),
                (4.3, x+dx+16, y+dy+7), (SECONDS, x+16, y+7))


def tap_hand(x, y, start=.72, release=1.75):
    return hand((0, x+16, y+7), (.28, x+16, y+7), (start, x, y),
                (release, x, y), (release+.38, x+16, y+7), (SECONDS, x+16, y+7))


def contact(x, y, start=.68, end=1.88):
    ring = circle(0, 0, 13, "none", LIGHT, 2) + circle(0, 0, 8, "none", GOLD, 2)
    return at(show(ring, start-.1, end-.16), x, y)


def spark(x, y, start=2.72):
    art = path("M0 -15V-9M0 9V15M-15 0H-9M9 0H15M-10-10l4 4M6 6l4 4M10-10l-4 4M-6 6l-4 4",
               stroke=GOLD, width=2.6)
    return at(show(art, start, min(start+.38, 4.19)), x, y)


def check(x, y, start=2.7):
    badge = circle(0, 0, 11, MINT, INK) + path("M-4 0l3 3 5-6", stroke=INK, width=2.5)
    return at(show(badge, start), x, y)


def arrow(d, color=LIGHT, width=2.5, dashed=False):
    return path(d, stroke=color, width=width, marker_end="url(#arrow)",
                **({"stroke_dasharray": "4 6"} if dashed else {}))


GLYPHS = {
    "soccer": "M-10 0a10 10 0 1 0 20 0 10 10 0 1 0-20 0ZM0-5l5 4-2 5h-6l-2-5ZM0-5v-5m5 9 4-3M3 4l4 3M-3 4l-4 3m2-8-4-3",
    "basket": "M-10 0a10 10 0 1 0 20 0 10 10 0 1 0-20 0ZM-10 0H10M0-10v20M-6-8q6 8 0 16M6-8q-6 8 0 16",
    "pass": "M-10 4L9-5M3-7l6 2-2 6M-9-5h4",
    "block": "M0 9V-9M-6-3l6-6 6 6M-9 9h18",
    "steal": "M-9 2h18M-9 2l5-5m-5 5 5 5M3-8h5M5.5-10.5v5",
    "slide": "M-10 6h20M-10 0h5M-1 3l9-8M3-5h5v5",
    "racket": "M-9 9l8-8M-2 2a6 5-45 1 1 8-8 6 5-45 0 1-8 8M1-4l5 5",
    "lob": "M-10 7Q0-17 10 7M5 3l5 4 2-6",
    "drop": "M-8-5q7-5 13 2l3 9m-5-3 5 3 3-5M-6 7h2",
    "serve": "M-4 8V-8M-8-4l4-4 4 4M5 4v-13M2-6l3-3 3 3",
    "drift": "M-10 5q4-9 9-5t9-4M-10 10q4-9 9-5t9-4",
    "boost": "M2-11l-9 13h6l-1 10L8-2H2Z",
    "brake": "M-4-8H6l3 12-3 4H-7l-2-4 5-12ZM-4 0H5m-9 4h5",
    "spin": "M9 0a9 7 0 1 0-6 7m4-11 2 4 3-3M2 3l1 4-5 2",
    "water": "M0-11Q3-4 7 1a7 7 0 1 1-14 0Q-3-4 0-11Z",
    "hydrant": "M-7 8h14m-11 0V-4h8V8M-4-4v-4h8v4M-9-1h5m8 0h5",
    "ladder": "M-6-10v20M6-10v20m-12-15h12m-12 5h12m-12 5h12",
    "pump": "M-9 8h18M-5 8V-4H5V8M0-4V-9m-6 0H6",
    "fire": "M0 9V-8M-5-3l5-5 5 5M-7 8h.1M7 8h.1",
    "vulcan": "M-6 8v-7m6 9V-7m6 15V1m-12-6v-2m6-3v-1m6 6v-2",
    "nova": "M0-10v20m-10-10h20m-17-7L7 7m0-14L-7 7",
    "spread": "M0 9V-8m0 13-9-12m9 12 9-12",
    "cannon": "M-9 7l5-7 12-7 2 4-12 7-4 3Zm-1 3h18",
    "torpedo": "M-10 0l3-3H4l6 3-6 3H-7Z",
    "rocket": "M-7 4 3-7l7-3-3 7L-4 7M-4 5l-4 4M-2 0-8 1",
    "mine": "M-10 6h20M-6 6a6 7 0 1 1 12 0M0-4v-4m-7 6-3-3m17 3 3-3",
    "repair": "M-3-9h6v6h6v6H3v6h-6V3h-6v-6h6Z",
    "coin": "M-6-7h12l4 7-4 7H-6l-4-7Z",
    "shield": "M-9-7 0-11l9 4v7q0 6-9 10-9-4-9-10Z",
    "wrench": "M2-3q-2-6 4-8L4-6l3 2 4-4q1 6-5 7L-3 9a3 3 0 1 1-4-4Z",
}


def button(x, y, glyph, start=.68, end=1.88, radius=17, color="#263850"):
    base = circle(0, 0, radius, color, "#8098b5", 2)
    lit = circle(0, 0, radius, GOLD, LIGHT, 2)
    icon = path(GLYPHS[glyph], stroke=LIGHT, width=2)
    lit_icon = path(GLYPHS[glyph], stroke=INK, width=2)
    return at(base + icon + show(lit+lit_icon, start-.11, end-.2), x, y)


def stick(x, y, dx, dy, slider=False):
    base = (rect(-33, -10, 66, 20, "#253a51", 10, "#819ab3")
            if slider else circle(0, 0, 23, "#253a51", "#819ab3", 2))
    ticks = path("M-17 0h34", stroke="#7792aa", width=1.5, stroke_dasharray="2 4")
    knob = motion(circle(0, 0, 8, BLUE, INK), (0, 0, 0), (.82, 0, 0),
                  (1.65, dx, dy), (1.88, dx, dy), (2.04, 0, 0), (SECONDS, 0, 0))
    return at(base + ticks + knob, x, y)


def meter(x, y, width, frames, green=True, fill=BLUE):
    zones = rect(0, 0, width, 10, "#142538", 5, LIGHT, 1.2)
    if green:
        zones += rect(2, 2, width*.46, 6, RED, 3)
        zones += rect(width*.48, 2, width*.21, 6, GOLD, 2)
        zones += rect(width*.69, 2, width*.28, 6, MINT, 3)
        dots = [(time, width*frac, 0) for time, frac in frames]
        zones += motion(rect(-1.5, -3, 3, 16, LIGHT, 1, INK, 1), *dots)
    else:
        measure = [(time, f"{width * frac:.2f}") for time, frac in frames]
        zones += (f'<rect x="2" y="2" width="{measure[0][1]}" height="6" rx="3" fill="{fill}">'
                  + track("animate", measure, "width") + "</rect>")
    return at(zones, x, y)


def ball(kind):
    if kind == "basket":
        return circle(0, 0, 8, "#ff9d4d", INK) + path("M-8 0H8M0-8V8M-5-6Q0 0-5 6M5-6Q0 0 5 6", stroke=INK, width=1.15)
    if kind == "tennis":
        return circle(0, 0, 6, "#def874", INK) + path("M-5-3Q2-3 4 4", stroke=LIGHT, width=1.5)
    return circle(0, 0, 8, LIGHT, INK) + path("M0-4l4 3-2 5h-4l-2-5ZM0-4V-8M4-1l3-1m-9 6-2 3m6-3 2 3", INK, INK, 1.2)


def athlete(color, pose="ready"):
    legs = {
        "ready": "M0 2l-6 14-6 1M1 2l5 14 6 2",
        "run": "M0 2l-9 9-6-3M0 2l9 8 5 1",
        "kick": "M-1 2l-5 14-5 1M1 2l12 4 5-3",
        "jump": "M-1 2l-8 9 3 7M1 2l7 8 7-2",
        "slide": "M0 3l6 14 13 1M0 3l14 7 10-1",
    }[pose]
    arms = "M-5-7l-6 6-5-3M4-7l7 4 5-8"
    if pose == "jump":
        arms = "M-5-7l-6-9-1-7M5-7l7-10 1-7"
    body = path(legs, stroke=INK, width=6) + path(legs, stroke=LIGHT, width=3)
    body += path(arms, stroke=INK, width=6) + path(arms, stroke=PEACH, width=3)
    body += path("M-6-9Q0-12 6-9L7 3Q0 7-7 3Z", color, INK, 2)
    body += circle(0, -16, 7, PEACH, INK, 2) + path("M-6-17q3-8 10-4l2 4q-6-3-12 0", INK, INK, 1.2)
    return body


def racket():
    art = oval(3, -8, 8, 10, LIGHT) + oval(3, -8, 5, 7, "#5a8aa3")
    return art + path("M3 1v9M0-12h6M0-8h6M0-4h6M2-14v11M5-13v10", stroke=INK, width=1.5)


def goal():
    return (path("M-38 23v-35h69l11 11v24z", "#286454", "#bddfc7", 2)
            + path("M-25-11V23M-12-11V23M1-11V23M14-11V23M27-11V23M-37-2h77M-37 7h78M-37 15h78",
                   stroke="#8cc4a9", width=1)
            + path("M-39 24v-37h73v37", stroke=LIGHT, width=4))


def hoop():
    return (path("M31 17v35M17 51h27", stroke="#b0a7ad", width=4)
            + rect(8, -17, 38, 33, LIGHT, 4, INK)
            + rect(14, -9, 20, 17, "#d8eafa", 1, "#60829c", 1.5)
            + path("M-12 11l6 17h15l7-17M-5 13l5 15 6-15M12 13 5 28M-9 19h22M-8 23h19",
                   stroke=LIGHT, width=1.3)
            + path("M-14 11h31", stroke="#ff7355", width=4))


def court(kind):
    if kind == "soccer":
        grass = "".join(rect(x, 0, 28, 123, "#256250") for x in range(0, 320, 56))
        return grass + path("M17 14H303V111H17ZM160 14v97M303 29h-63v68h63",
                            stroke="#89b7a5", width=1.6) + circle(160, 63, 24, "none", "#89b7a5", 1.5)
    if kind == "tennis":
        return (path("M86 17H228L292 115H28Z", "#247c78", "#a5e2df", 2)
                + path("M104 17 63 115M209 17l48 98M77 33h163M45 93h230M158 33v60", stroke="#b8e8e2", width=1.5)
                + path("M58 55h202v18H58Z", "#20394f", "#b0dce5", 1.6)
                + path("M72 57v15m15-15v15m15-15v15m15-15v15m15-15v15m15-15v15m15-15v15m15-15v15m15-15v15m15-15v15m15-15v15m15-15v15m15-15v15M58 64h202",
                       stroke="#779eaa", width=1))
    panels = "".join(path(f"M0 {y}H320", stroke="#886253", width=1) for y in range(18, 124, 16))
    return panels + path("M20 14H302V112H20ZM302 33h-59v57h59M243 33a29 29 0 1 0 0 57",
                         stroke="#d4ad91", width=1.8)


def deck():
    return rect(0, 123, 320, 57, "#172437") + rect(0, 123, 320, 1.5, "#7d93ab")


def glyph_action(glyph, x=260, y=146, start=.68, end=1.88, color="#263850"):
    return button(x, y, glyph, start, end, color=color) + contact(x, y, start, end) + tap_hand(x, y, start, end)


def tap_sequence(*taps):
    # Each (x, y, down, up) marks a distinct touch and lift.
    x, y, _, _ = taps[0]
    frames = [(0, x+16, y+7)]
    touches = []
    for x, y, down, up in taps:
        frames.extend([(down-.19, x+16, y+7), (down, x, y),
                       (up, x, y), (up+.14, x+16, y+7)])
        touches.append(contact(x, y, down, up+.19))
    x0, y0, *_ = taps[0]
    frames.extend([(4.3, x+16, y+7), (SECONDS, x0+16, y0+7)])
    return "".join(touches) + hand(*frames)


def two_taps(first, second, times):
    return tap_sequence((*first, *times[:2]), (*second, *times[2:]))


def active_player(x, y):
    return oval(x, y, 19, 5, "#172638") + path(f"M{x-5} {y-55}h10l-5 5z", GOLD, INK, 1.5)


def soccer_scene(mode):
    scene = court("soccer")
    if mode == "move":
        art = active_player(0, 20) + athlete(BLUE, "run")
        scene += at(goal(), 264, 62)
        scene += at(ball("soccer"), 180, 83)
        scene += show(arrow("M103 74h38", GOLD), .87, 1.73)
        scene += one_motion(art, .84, 1.85, [(78, 78), (108, 78), (155, 78)])
        return scene + deck() + stick(63, 149, 18, 0) + drag_hand(63, 149, 18, 0)
    if mode == "slide":
        scene += at(athlete(RED, "run"), 151, 68)
        ready = fade(athlete(BLUE, "run"), (0, 1), (.67, 1), (.79, 0), (4.29, 0), (SECONDS, 1))
        scene += at(ready, 84, 77)
        slide = one_motion(slant(athlete(BLUE, "slide"), -35), .77, 1.35, [(84, 80), (117, 85)])
        scene += show(slide, .67)
        scene += show(path("M75 102h28m-16 5h9", stroke=LIGHT, width=2.2), .8, 1.28)
        scene += one_motion(ball("soccer"), 1.15, 2.06, [(136, 87), (165, 94), (211, 101)], "ball")
        return scene + spark(136, 85, 1.18) + deck() + glyph_action("slide", end=1.02)
    if mode == "pass":
        scene += at(athlete(BLUE, "kick"), 96, 79) + at(athlete(BLUE), 226, 57)
        scene += at(athlete(RED), 173, 82, .85)
        scene += show(arrow("M123 87l80-13", GOLD, dashed=True), .75, 1.42)
        scene += one_motion(ball("soccer"), 1.04, 2.12, [(116, 94), (157, 86), (217, 78)], "ball")
        return scene + check(244, 51, 2.2) + deck() + glyph_action("pass", x=220, end=1.02)
    scene += at(goal(), 258, 53) + at(athlete(RED), 235, 60, .72)
    scene += at(active_player(83, 105) + at(athlete(BLUE, "kick"), 83, 84), 0, 0)
    scene += show(arrow("M111 96Q180 35 258 53", GOLD, dashed=True), .84, 2.1)
    scene += one_motion(ball("soccer"), 1.89, 2.91, [(105, 98), (153, 71), (207, 50), (265, 59)], "ball")
    return (scene + spark(270, 57, 2.83) + check(288, 38, 2.9) + deck()
            + button(258, 149, "soccer") + contact(258, 149) + drag_hand(258, 149, 24, -23))


def hoops_scene(mode):
    scene = court("hoops") + at(hoop(), 243, 36)
    if mode == "block":
        scene += at(athlete(RED), 97, 77)
        ready = fade(at(athlete(BLUE), 175, 84), (0, 1), (.71, 1), (.81, 0),
                     (1.87, 0), (2.0, 1), (SECONDS, 1))
        player = ready + show(one_motion(athlete(BLUE, "jump"), .78, 1.99,
                            [(175, 84), (179, 51), (180, 51), (175, 84)]), .71, 1.87)
        flying = one_motion(ball("basket"), .6, 2.46, [(109, 50), (177, 29), (161, 60), (123, 104)], "ball")
        return scene + player + flying + spark(178, 28, 1.15) + deck() + glyph_action("block", end=1.03)
    if mode == "pass":
        scene += at(active_player(82, 105) + at(athlete(BLUE), 82, 83), 0, 0)
        scene += at(athlete(BLUE), 202, 83)
        scene += at(athlete(RED), 151, 100, .78)
        scene += one_motion(ball("basket"), 1.03, 1.95, [(101, 77), (152, 64), (186, 76)], "ball")
        return scene + check(213, 63, 1.99) + deck() + glyph_action("pass", x=214, end=1.02)
    scene += active_player(96, 107)
    ready = fade(athlete(BLUE), (0, 1), (1.61, 1), (1.75, 0), (2.52, 0),
                 (2.65, 1), (SECONDS, 1))
    scene += at(ready, 96, 85)
    jump = one_motion(athlete(BLUE, "jump"), 1.66, 2.61, [(96, 85), (96, 72), (96, 85)], "player")
    scene += show(jump, 1.61, 2.51)
    scene += show(meter(58, 19, 82, [(0, .05), (.72, .05), (1.87, .81), (SECONDS, .81)]), .49, 2.15)
    scene += show(arrow("M114 61Q173-13 246 43", GOLD, dashed=True), 1.65, 2.86)
    scene += one_motion(ball("basket"), 1.91, 3.37, [(114, 62), (151, 31), (188, 15), (226, 21),
                                                      (244, 43), (244, 67), (245, 94)], "ball")
    scene += spark(244, 48, 2.93) + check(278, 78, 3.04)
    return scene + deck() + glyph_action("basket")


def tennis_scene(mode):
    scene = court("tennis")
    scene += at(athlete(RED, "run"), 151 if mode == "lob" else 177, 36, .75)
    scene += at(athlete(BLUE), 119, 92)
    swung = one_motion(racket(), 1.69, 2.1, [(138, 82), (143, 68), (147, 79)], "racket")
    if mode == "serve":
        scene += show(meter(215, 102, 78, [(0, .04), (.93, .04), (1.83, .8), (SECONDS, .8)]), .84, 2.2)
        scene += motion(ball("tennis"), (0, 137, 82), (.87, 137, 82), (1.45, 140, 36), (1.82, 142, 58),
                        (2.41, 188, 20), (2.9, 223, 43), (3.15, 230, 32), (4.32, 230, 32),
                        (SECONDS, 137, 82), element_id="ball")
        return (scene + swung + spark(142, 57, 1.84) + check(234, 38, 2.93) + deck()
                + button(260, 146, "serve", .65, .94) + at(show(circle(0, 0, 17, GOLD, LIGHT)
                + path(GLYPHS["serve"], stroke=INK, width=2), 1.72, 2.04), 260, 146)
                + two_taps((260, 146), (260, 146), (.65, .88, 1.82, 2.09)))
    if mode == "lob":
        incoming = [(206, 39), (179, 61), (142, 80)]
        outgoing = [(149, 56), (175, 16), (205, 7), (233, 19), (246, 44)]
        glyph, target, trace = "lob", (246, 44), "M143 74Q196-40 246 44"
    elif mode == "drop":
        incoming = [(204, 38), (176, 63), (142, 80)]
        outgoing = [(147, 70), (158, 45), (171, 37), (184, 46), (188, 53)]
        glyph, target, trace = "drop", (188, 53), "M142 79Q162 23 184 43l4 10"
    else:
        incoming = [(198, 40), (171, 60), (142, 80)]
        outgoing = [(152, 64), (177, 39), (204, 29), (232, 37), (245, 47)]
        glyph, target, trace = "racket", (245, 47), "M143 78Q197 9 245 47"
        scene += show(meter(214, 102, 78, [(0, .06), (.75, .06), (1.69, .81), (SECONDS, .81)]), .86, 2.0)
    frames = [(0, *incoming[0]), (.44, *incoming[0]), (1.11, *incoming[1]), (1.72, *incoming[2])]
    frames += [(1.88+i*.24, x, y) for i, (x, y) in enumerate(outgoing)]
    frames += [(3.08, target[0]+6, target[1]-10), (4.32, target[0]+6, target[1]-10),
               (SECONDS, *incoming[0])]
    scene += show(arrow(trace, GOLD, dashed=True), 1.83, 3.17)
    scene += swung + motion(ball("tennis"), *frames, element_id="ball")
    scene += spark(145, 70, 1.72) + check(target[0]+12, target[1]+4, 2.9)
    return scene + deck() + glyph_action(glyph, start=1.70, end=2.0)


def car():
    artwork = rect(-15, -17, 30, 40, "#f69167", 7, INK, 3)
    artwork += rect(-10, -10, 20, 13, "#b2edff", 3, INK, 2)
    artwork += rect(-10, 7, 20, 8, "#385775", 2, INK, 2)
    for x in (-15, 15):
        artwork += rect(x-3, -13, 6, 8, INK, 2) + rect(x-3, 12, 6, 8, INK, 2)
    return artwork + rect(-11, -17, 6, 3, LIGHT, 1) + rect(5, -17, 6, 3, LIGHT, 1)


def road(curved):
    if curved:
        road_line = "M100 128Q103 56 248 34"
        art = path(road_line, stroke="#c5d5db", width=77) + path(road_line, stroke="#273649", width=71)
    else:
        road_line = "M160 130V0"
        art = path(road_line, stroke="#c5d5db", width=94) + path(road_line, stroke="#273649", width=88)
    return art + path(road_line, stroke="#9caac1", width=1.8, stroke_dasharray="12 10")


def slant(art, degrees, origin_x=0, origin_y=0):
    return f'<g transform="rotate({degrees} {origin_x} {origin_y})">{art}</g>'


def racing_scene(mode):
    scene = path("M0 104Q27 36 89 38Q115 65 122 123H0ZM224 123q11-39 96-46v46Z", "#397a72", "none")
    scene += road(mode != "nitro")
    if mode == "steer":
        scene += show(arrow("M105 94Q129 58 186 47", GOLD, dashed=True), .76, 1.96)
        scene += one_motion(slant(car(), 34), .83, 2.85, [(92, 99), (116, 78), (156, 55), (215, 40)])
        scene += check(244, 36, 2.82)
        return scene + deck() + stick(70, 148, 24, 0, slider=True) + drag_hand(70, 148, 24, 0)
    if mode == "pit":
        # The v25.2 stop proceeds automatically. The hand lifts off steering before entry.
        scene += rect(170, 47, 111, 53, "#586a7d", 10, "#e1e9ea", 2)
        scene += path("M182 58h81M182 89h81", stroke="#dbeefb", width=2, stroke_dasharray="4 5")
        scene += one_motion(slant(car(), 77), 1.12, 3.88, [(90, 99), (153, 77), (205, 74),
                                                              (205, 74), (258, 68)])
        tire = circle(0, 0, 12, "#101b2c", LIGHT, 2) + circle(0, 0, 5, "#8ea7bb")
        scene += at(show(tire, 2.25, 3.28), 207, 34) + check(237, 36, 3.15)
        scene += show(arrow("M117 81Q146 65 175 73", BLUE, dashed=True), 1.12, 2.08)
        return (scene + deck() + stick(70, 148, 0, 0, slider=True)
                + show(tap_hand(70, 148, .62, 1.07), .01, 1.12))
    if mode == "brake":
        scene += show(path("M92 98h16M91 104h18", stroke=RED, width=4), .73, 1.88)
        scene += motion(slant(car(), 24), (0, 90, 100), (.69, 104, 91), (1.86, 120, 78),
                        (2.3, 142, 64), (2.9, 198, 42), (4.32, 198, 42), (SECONDS, 90, 100),
                        element_id="action")
        return (scene + meter(203, 103, 78, [(0, .93), (.7, .93), (1.73, .31),
                (2.3, .31), (3.5, .76), (SECONDS, .93)], False) + deck() + glyph_action("brake"))
    scene += meter(216, 103, 75, [(0, .84), (.72, .84), (2.76, .25), (SECONDS, .84)], False)
    streaks = path("M131 0l-3 24M192 4l3 25M125 43l-4 25M194 50l4 20", stroke=BLUE, width=3)
    scene += show(streaks, .81, 2.66)
    scene += motion(car(), (0, 160, 96), (.72, 160, 92), (1.25, 160, 76),
                    (2.3, 160, 27), (3, 160, 24), (4.32, 160, 24), (SECONDS, 160, 96), element_id="action")
    return scene + deck() + glyph_action("boost", end=1.02)


def skier():
    return (path("M-18 11l30-3q8-1 11-6M-18 16l30-3q9-1 13-6", stroke=LIGHT, width=3.4)
            + path("M-6-2l10 3-7 8M2-1l10 1-2 7", stroke=INK, width=5)
            + path("M-10 4q-3-11 7-17l13 7-7 9z", RED, INK, 2)
            + circle(10, -12, 7, "#ffbd64", INK)
            + path("M11-14h6l-2 4h-5m-15 5 10 5 5-5", stroke=INK, width=2)
            + path("M-7 1l-9 11M11-2l-3 15", stroke="#bcd6ea", width=1.6))


def alpine_scene(mode):
    scene = path("M0 57l63-43 30 19 49-28 49 33 42-25 87 44v66H0Z", "#81b4c5", "none")
    scene += path("M0 85Q48 55 82 62L144 50l73 15q49-4 103 22v36H0Z", "#c7e7ee", "none")
    scene += path("M0 109q49-6 83-17 41-12 90-8t147 24v15H0Z", "#e0f4f5", "none")
    scene += path("M0 120q68-5 118-19t202 17", stroke="#70a6bb", width=2)
    if mode == "steer":
        scene += path("M151 92V52m78 39V51", stroke="#344961", width=3)
        scene += path("M152 55h76v17h-76Z", "#ff987a", "#8d514f", 1.5, opacity=".78")
        scene += show(arrow("M99 111q33 1 66-14", "#2e6683", dashed=True), .78, 2.12)
        scene += one_motion(skier(), .84, 2.7, [(77, 99), (122, 98), (178, 87), (205, 80)])
        return scene + check(243, 64, 2.53) + deck() + stick(63, 148, 19, 0) + drag_hand(63, 148, 19, 0)
    if mode == "boost":
        scene += path("M94 103l30-13 56 1-34 16z", "#62ceda", "#27768b", 1.5)
        scene += show(path("M85 86l33-4m-44 14 28-4m-39 15 22-4", stroke="#3e8aa4", width=3.7), .75, 2.17)
        scene += one_motion(skier(), .76, 2.29, [(79, 95), (111, 94), (164, 89), (239, 83)])
        scene += meter(221, 104, 69, [(0, .84), (.67, .84), (2.37, .25), (SECONDS, .84)], False)
        return scene + deck() + glyph_action("boost", end=1.02)
    scene += path("M57 108q28-8 59-31v24z", "#62a8c0", "#33738c", 2)
    scene += show(arrow("M126 58q43-41 96-8", "#2d7799", dashed=True), 1.0, 2.55)
    rotation = track("animateTransform", [(0, 0), (1.54, 0), (2.55, 360), (SECONDS, 360)],
                     "transform", "rotate")
    scene += motion(f"<g>{rotation}{skier()}</g>", (0, 74, 93), (.8, 103, 79),
                    (1.45, 138, 45), (2.0, 175, 35), (2.55, 216, 50), (2.99, 242, 89),
                    (4.32, 263, 90), (SECONDS, 74, 93), element_id="action")
    return scene + spark(245, 94, 2.97) + check(277, 70, 3.02) + deck() + glyph_action("spin", start=1.46, end=1.74)


def alpine_runner(mode):
    scene = path("M0 51L61 16l33 17 48-25 49 28 45-21 84 36v129H0Z", "#ace2ec", "none")
    scene += path("M0 124L102 42h110l108 80v58H0Z", "#d8eff1", "#9acbd9", 2)
    scene += path("M138 46l-34 106m79-106 35 106", stroke="#72a8c3", stroke_dasharray="5 5")
    if mode == "lane":
        scene += path("M136 69l13-13 10 5 11-9 16 20Z", "#536885", "#2a4260", 2)
        coin = circle(0, 0, 7, GOLD, INK) + circle(0, 0, 3, "none", LIGHT, 1.5)
        scene += at(fade(coin, (0, 1), (1.94, 1), (2.18, 0), (4.32, 0), (SECONDS, 1)), 234, 69)
        scene += one_motion(skier(), .82, 2.17, [(155, 99), (195, 91), (232, 74)])
        scene += check(258, 56, 2.1)
        hint = arrow("M135 145h59", "#21617e", width=3.5)
        gesture = drag_hand(139, 151, 48, 0)
    else:
        vault = mode == "jump"
        top = 81 if vault else 59
        posts = path(f"M126 101V{top}m68 {101-top}V{top}", stroke="#344961", width=3)
        barrier = posts + rect(126, top, 68, 10, RED, 2, INK)
        if vault:
            scene += barrier + one_motion(skier(), .81, 2.66, [(155, 110), (158, 45), (163, 57), (166, 52)])
            scene += show(arrow("M113 106Q91 61 136 47", "#317491", dashed=True), .9, 2.3)
        else:
            upright = fade(skier(), (0, 1), (.74, 1), (.93, 0), (2.25, 0),
                           (2.46, 1), (SECONDS, 1))
            tucked = path("M-22 10h34q9 0 13-5M-22 15h36q8-1 13-6", stroke=LIGHT, width=3.4)
            tucked += path("M-16 3q5-13 21-8l4 7-15 5z", RED, INK, 2.3)
            tucked += circle(13, 0, 7, GOLD, INK) + path("M13-2h7", stroke=INK, width=2)
            moving = upright + show(tucked, .75, 2.27)
            scene += motion(moving, (0, 155, 111), (.8, 155, 111), (1.67, 155, 83),
                            (2.02, 157, 78), (2.46, 166, 48), (4.32, 166, 48),
                            (SECONDS, 155, 111), element_id="action")
            scene += barrier
            scene += show(arrow("M103 62v25", "#317491"), .9, 2.2)
        scene += check(221, 63, 2.55)
        hint = arrow("M155 157v-26" if vault else "M155 126v28", "#21617e", width=3.5)
        gesture = drag_hand(174, 155 if vault else 129, 0, -25 if vault else 26)
    return scene + hint + gesture


def fire_engine():
    return (oval(0, 12, 31, 4, "#202136") + rect(-30, -13, 61, 24, "#ef655e", 5, INK, 2.5)
            + path("M12-13v-11h11l12 13v21H12Z", "#ff8b78", INK, 2.5)
            + path("M17-20h5l8 10H17Z", "#bceeff", INK, 1.4)
            + rect(-24, -8, 30, 11, "#f8c7a3", 2, INK, 1.5)
            + circle(-18, 11, 6, "#273a4b", INK) + circle(22, 11, 6, "#273a4b", INK)
            + circle(-18, 11, 2, LIGHT) + circle(22, 11, 2, LIGHT)
            + path("M-21-15h31l9-4", stroke=LIGHT, width=2.6)
            + rect(16, -29, 8, 5, BLUE, 2, INK, 1.5))


def flame():
    return (path("M-19 12Q-27 0-13-14Q-11-4-7-5Q-10-18 2-28Q1-17 14-10Q24-2 17 13Q4 28-19 12Z",
                 "#ff8064", "#843d49", 2.7)
            + path("M-10 10Q-13 1-5-3Q-1 5 0-10Q15-1 10 10Q0 19-10 10Z", GOLD, "none"))


def city():
    return (rect(0, 88, 320, 35, "#454457") + path("M0 112h320", stroke="#b5a4b3", stroke_dasharray="12 8")
            + rect(174, 29, 104, 62, "#c16967", 3, INK)
            + path("M167 31l57-22 62 22Z", "#8e5162", INK, 2.7)
            + rect(212, 55, 24, 36, "#58394f", 2, INK)
            + rect(184, 40, 18, 19, "#afd8e5", 2, INK)
            + rect(247, 40, 18, 19, "#afd8e5", 2, INK))


def fire_scene(mode):
    scene = city()
    truck = fire_engine()
    if mode == "refill":
        hydrant = rect(-9, -16, 18, 29, "#f26967", 6, INK, 2.5)
        hydrant += rect(-11, -16, 22, 7, "#ffb57d", 4, INK)
        hydrant += rect(-14, -5, 28, 8, "#ff8872", 3, INK)
        hydrant += circle(0, -1, 5, "#ffc28c", INK, 1.6) + rect(-12, 10, 24, 5, "#bd5962", 2, INK)
        scene += at(hydrant, 157, 85)
        scene += at(path(GLYPHS["water"], BLUE, INK, 1.5), 153, 31, .72)
        scene += one_motion(truck, .98, 2.12, [(54, 98), (77, 98), (112, 98)])
        scene += meter(36, 22, 86, [(0, .18), (1.99, .18), (3.4, .94), (SECONDS, .18)], False)
        scene += show(arrow("M76 71Q99 61 137 72", BLUE, dashed=True), .94, 2.1)
        scene += check(140, 31, 3.22)
        return scene + deck() + contact(157, 84, .63, 1.14) + tap_hand(157, 84, .63, .92)
    if mode in {"ladder", "moving", "sequence", "wind"}:
        scene += at(truck, 135, 98)
        person = circle(0, -5, 6, PEACH, INK) + path("M-7 7q7-10 14 0Z", GOLD, INK, 1.5)
        # An open gap between the rails makes the rungs readable at 144 px.
        ladder = path("M0-4h120m-120 8h120M3-4v8m13-8v8m13-8v8m13-8v8m13-8v8m13-8v8m13-8v8m13-8v8m13-8v8m13-8v8",
                      stroke=GOLD, width=2.8, vector_effect="non-scaling-stroke")

        def raise_ladder(angle, reach, rise, full, lower, lowered, sway=False):
            scale = track("animateTransform", [(0, ".05 1"), (rise, ".05 1"), (full, f"{reach} 1"),
                (lower, f"{reach} 1"), (lowered, ".05 1"), (SECONDS, ".05 1")], "transform", "scale")
            if sway:
                rotation = track("animateTransform", [(0, angle), (full, angle-5),
                        (full+.25, angle+3), (full+.49, angle-1), (lower, angle),
                        (SECONDS, angle)], "transform", "rotate")
                return at(f"<g>{rotation}<g>{scale}{ladder}</g></g>", 142, 89)
            return at(slant(f"<g>{scale}{ladder}</g>", angle), 142, 89)

        if mode == "sequence":
            scene += raise_ladder(-20, 1, .58, .96, 1.53, 1.92)
            scene += raise_ladder(-41, .55, 2.43, 2.79, 3.65, 4.1)
            scene += one_motion(person, 1.0, 1.68, [(255, 48), (208, 64), (145, 98)])
            scene += one_motion(person, 2.82, 3.77, [(192, 48), (174, 65), (132, 100)], "second-person")
            scene += at(show(reticle(MINT, 12), .08, .55), 255, 48) + check(275, 63, 1.61)
            scene += at(show(reticle(GOLD, 12), 1.84, 2.48), 192, 48) + check(180, 68, 3.66)
            sequence = tap_sequence((260, 146, .52, .72), (192, 48, 1.91, 2.12),
                                    (260, 146, 2.48, 2.71))
            second_press = at(show(circle(0, 0, 17, GOLD, LIGHT) + path(GLYPHS["ladder"], stroke=INK),
                                   2.38, 2.62), 260, 146)
            return scene + deck() + button(260, 146, "ladder", .52, .76) + second_press + sequence

        moving = mode == "moving"
        if moving:
            scene += rect(247, 19, 18, 18, "#afd8e5", 2, INK)
            scene += motion(person, (0, 255, 27), (.53, 255, 27), (.97, 255, 48), (1.95, 255, 48),
                            (2.66, 208, 65), (3.48, 144, 102), (4.32, 144, 102),
                            (SECONDS, 255, 27), element_id="action")
        else:
            scene += one_motion(person, 1.95, 3.48, [(255, 48), (198, 70), (144, 102)])
        if mode == "wind":
            wind = path("M49 37h71q13 0 8-6m-68 16h72q13 0 9-6", stroke="#d1c1e7", width=2.5)
            scene += motion(wind, (0, 0, 0), (1.26, 16, 0), (2.42, 0, 0), (3.59, 16, 0), (SECONDS, 0, 0))
        scene += raise_ladder(-20, 1, 1.52, 1.95, 3.43, 4.19, mode == "wind")
        scene += check(273, 68, 3.37)
        return (scene + deck() + button(260, 146, "ladder", 1.54, 1.87)
                + two_taps((255, 48), (260, 146), (1.0, 1.21, 1.58, 1.79)))
    if mode == "approach":
        scene += at(flame(), 242, 78)
        scene += show(arrow("M67 66Q125 58 187 74", GOLD, dashed=True), .78, 2.23)
        scene += one_motion(truck, .97, 2.42, [(52, 96), (91, 96), (129, 96), (177, 96)])
        scene += check(198, 87, 2.43)
        return scene + deck() + contact(242, 75, .65, 1.12) + tap_hand(242, 75, .65, .91)
    # Hold the spray control continuously while the flame and its heat meter shrink.
    scene += at(truck, 112, 95)
    shrinking = track("animateTransform", [(0, 1), (.84, 1), (1.65, .76), (2.45, .48),
                                            (3.14, 0), (4.31, 0), (SECONDS, 1)], "transform", "scale")
    scene += at("<g>"+shrinking+at(flame(), 0, -11)+"</g>", 239, 91)
    spray = path("M137 73Q169 41 232 75M137 75Q169 64 231 77",
                 stroke=BLUE, width=4, stroke_dasharray="9 5")
    scene += show(spray, .8, 3.03)
    scene += meter(203, 22, 70, [(0, .94), (.85, .94), (3.15, 0), (4.32, 0), (SECONDS, .94)], False)
    return scene + check(267, 72, 3.1) + deck() + glyph_action("water", end=3.12)


def spacecraft(color):
    return (path("M-23 15-13-3l6 3L0-20 7 0l6-3 10 18-16-3-7 6-7-6Z", color, INK, 2.8)
            + path("M-4-5q4-11 8 0v9q-4 4-8 0Z", LIGHT, INK, 1.8)
            + path("M-4 15l4 10 4-10", GOLD, INK, 1.8))


def ufo(color):
    return (oval(0, 3, 21, 9, INK) + oval(0, 1, 19, 7, color)
            + path("M-11-2q2-12 11-12T11-2Z", "#d7f6ff", INK, 2)
            + "".join(circle(x, 3, 1.8, LIGHT) for x in (-12, 0, 12)))


def starfield():
    return "".join(circle(x, y, radius, "#a69bc6") for x, y, radius in [
        (15, 25, 1), (31, 91, 1.5), (58, 42, 1.5), (72, 70, 1), (91, 15, 1.4),
        (112, 102, 1.5), (174, 69, 1), (200, 22, 1), (211, 105, 1.7), (243, 63, 1.6),
        (268, 33, 1.2), (294, 89, 1.3), (297, 16, 1.5), (305, 62, 1)])


def bolt(x, y, fx, fy, start, hit, color=GOLD):
    pulse = rect(-2.5, -6, 5, 12, color, 2)
    laser = one_motion(pulse, start, hit, [(x, y), (fx, fy)], "action" if start == 1 else None)
    return show(laser, start-.12, hit-.04)


def reticle(stroke=GOLD, radius=16):
    return (circle(0, 0, radius, "none", stroke, 2)
            + path(f"M{-radius-4} 0h8m{2*radius-8} 0h8M0 {-radius-4}v8m0 {2*radius-8}v8",
                   stroke=stroke, width=2))


def alien_scene(mode):
    scene = starfield()
    if mode == "move":
        scene += at(ufo("#ca9aff"), 151, 32) + at(ufo("#ca9aff"), 217, 32)
        scene += bolt(151, 45, 151, 113, 1, 2.16, RED)
        scene += show(arrow("M174 96h34", GOLD), .82, 1.85)
        scene += one_motion(spacecraft(BLUE), .85, 1.93, [(151, 92), (182, 92), (216, 92)], "player")
        return scene + deck() + stick(62, 149, 18, 0) + drag_hand(62, 149, 18, 0)
    special = mode in {"missile", "boss"}
    boss = mode == "boss"
    vulcan = mode == "vulcan"
    scene += at(spacecraft(BLUE), 160, 94)
    if boss:
        scene += fade(at(ufo("#ffae68"), 160, 37, 2.0), (0, 1), (2.38, 1), (2.88, 0), (4.34, 0), (SECONDS, 1))
        scene += meter(118, 10, 84, [(0, .33), (2.15, .33), (2.87, 0), (4.3, 0), (SECONDS, .33)], False)
    else:
        for x in ((115, 160, 205) if special else (91, 160, 229)):
            visible = at(ufo("#c1a0ff"), x, 36)
            fade_at = 2.1 if special else 1.93
            scene += (fade(visible, (0, 1), (fade_at, 1), (fade_at+.2, 0), (4.33, 0), (SECONDS, 1))
                      if x == 160 or special else visible)
    if special:
        zone = ('<ellipse cx="160" cy="38" rx="66" ry="22" fill="none" stroke="#7af1bf" '
                'stroke-width="2.5" stroke-dasharray="5 4"/>')
        scene += show(zone, .37, 2.38)
        scene += at(show(reticle(MINT, 15), .37, 2.17), 160, 38)
        scene += bolt(160, 76, 160, 38, 1, 2.17, BLUE)
        for x in ((160,) if boss else (115, 160, 205)):
            scene += spark(x, 38, 2.12)
        return scene + check(203, 57, 2.57) + deck() + glyph_action("nova", end=1.06)
    for i in range(5 if vulcan else 3):
        t = 1 + i*(.17 if vulcan else .36)
        scene += bolt(160, 73, 160, 36, t, t+.45, GOLD if vulcan else BLUE)
    result = scene + spark(160, 37, 1.89) + check(187, 34, 2.28)
    if not vulcan:
        return result + deck() + glyph_action("boost", end=2.58)
    heat = meter(205, 98, 76, [(0, .06), (.75, .06), (2.50, .94), (3.22, .94),
                              (4.15, .11), (SECONDS, .06)], False, fill=GOLD)
    hot_fill = meter(205, 98, 76, [(0, .94), (3.22, .94), (4.15, .11), (SECONDS, .06)], False, fill=RED)
    hot_button = circle(0, 0, 17, "#894153", RED, 2.5) + path("M-5-5L5 5M5-5-5 5", stroke=LIGHT, width=3)
    return (result + heat + show(hot_fill, 2.49, 4.13) + deck()
            + button(260, 146, "vulcan", .68, 2.55)
            + at(show(hot_button, 2.5, 3.82), 260, 146)
            + contact(260, 146, .68, 2.70) + tap_hand(260, 146, .68, 2.70))


def sea(surface=72):
    return (rect(0, surface, 320, 123-surface, "#28758d")
            + path(f"M0 {surface}q20-5 40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0",
                   stroke="#a6dfe8", width=2)
            + path(f"M17 {surface+22}h25m13 13h39m35-17h28m32 15h28m15-15h32m18 14h26",
                   stroke="#8bc3ce", width=1.7))


def ship(color):
    return (path("M-41 1h82l-11 15h-60Z", color, INK, 2.8)
            + path("M-26 0v-10h16v-13h24v13h15V0Z", "#c0dbe4", INK, 2)
            + rect(-4, -21, 14, 6, "#4a7287", 2, INK)
            + path("M4-23v-8h13m-50 36h63", stroke=LIGHT, width=2)
            + oval(0, 17, 31, 2, "#8bc3ce"))


def naval_scene(mode):
    scene = sea(70 if mode != "torpedo" else 59)
    friendly, enemy = ship(BLUE), ship(RED)
    if mode == "steer":
        scene += at(enemy, 258, 67, .79)
        scene += show(arrow("M106 98h45", GOLD), .84, 1.88)
        scene += one_motion(friendly, .83, 2.33, [(58, 88), (105, 88), (158, 87)])
        return scene + deck() + stick(64, 149, 19, 0) + drag_hand(64, 149, 19, 0)
    if mode == "torpedo":
        sub = (path("M-28 4q5-11 21-11h27l13 7-13 9H-17Z", "#46667a", "#19374e", 2)
               + rect(0, -15, 13, 9, "#46667a", 2, "#19374e")
               + path("M6-16v-15h7", stroke=LIGHT, width=2.2))
        scene += at(friendly, 60, 60) + at(sub, 243, 87)
        trace = show(arrow("M91 80q50 12 112 7", BLUE, dashed=True), .82, 2.49)
        weapon = path("M-15 0-9-5H7l8 5-8 5H-9Z", "#c8f8ff", INK, 1.8)
        scene += trace + show(one_motion(weapon, .89, 2.44, [(91, 77), (148, 87), (225, 88)]), .74, 2.47)
        return scene + spark(243, 87, 2.41) + check(270, 70, 2.56) + deck() + glyph_action("torpedo", end=1.08)
    if mode == "air":
        plane = path("M-30 0l20-5 7-13h8L4-5l17 1 4-4 6 1-3 8-20 3 2 8H3L-5 5h-20Z", RED, INK, 2)
        scene += at(friendly, 69, 88)
        scene += fade(one_motion(plane, .48, 2.99, [(276, 28), (216, 30), (150, 42)]),
                      (0, 1), (2.39, 1), (2.68, 0), (4.31, 0), (SECONDS, 1))
        scene += show(path("M80 69l58-27m-41 31 75-37m-65 42 79-43", stroke=GOLD, width=3, stroke_dasharray="5 7"),
                      .79, 2.67)
        return scene + spark(165, 43, 2.37) + deck() + glyph_action("vulcan", end=2.68)
    if mode == "base":
        fort = (rect(-28, -22, 57, 34, "#b78461", 2, INK)
                + path("M-32-20v-12h9v6h7v-6h9v12m15 0v-12h9v6h7v-6h9v12M-8 10V-6Q0-14 8-6v16",
                       stroke=INK, width=3))
        scene += path("M193 79q16-15 27-13l20-8 40 4 26 9 14 4v8h-69z", "#779072", "#a2b59c", 2)
        scene += at(fort, 244, 63)
    else:
        scene += at(enemy, 244, 68)
    scene += at(friendly, 67, 88)
    if mode == "lock":
        ring = (f'<circle r="25" fill="none" stroke="{GOLD}" stroke-width="3">'
                + track("animate", [(0, "0 157"), (.76, "0 157"), (2.23, "157 0"),
                    (SECONDS, "157 0")], "stroke-dasharray") + "</circle>")
        scene += at(show(slant(ring, -90), .69, 2.28), 245, 60)
        scene += at(show(reticle(MINT, 25), 2.14, 2.86), 245, 60)
        scene += show(arrow("M87 74Q167 12 228 62", MINT, dashed=True), 2.14, 2.75)
        scene += show(one_motion(circle(0, 0, 5, GOLD, INK), 2.73, 3.39,
                                 [(75, 68), (149, 23), (205, 33), (240, 62)]), 2.63, 3.4)
        return (scene + spark(244, 62, 3.32) + check(279, 48, 3.4) + deck()
                + button(256, 148, "cannon", 2.57, 2.87)
                + two_taps((244, 60), (256, 148), (.66, .92, 2.62, 2.85)))
    scene += show(arrow("M83 69Q148 0 239 61", GOLD, dashed=True), .89, 2.03)
    scene += show(one_motion(circle(0, 0, 5, GOLD, INK), 1.87, 2.96,
                             [(75, 67), (130, 28), (182, 25), (238, 59)]), 1.77, 2.96)
    scene += spark(244, 61, 2.9) + check(278, 40, 2.99)
    return scene + deck() + button(255, 149, "cannon") + contact(255, 149) + drag_hand(255, 149, 22, -26)


def boar(color):
    body = path("M-30 2q-3-15 13-21 20-8 31 6l8 3 11 4-1 14-14 1-3 9H7L5 9h-18l-2 9h-7l-1-11z",
                color, INK, 2.7)
    return (body + path("M10-12l4-11 8 14M27 8l-2 4-4-4", PEACH, INK, 1.8)
            + circle(17, -4, 2.2, INK) + circle(29, 1, 1.8, INK)
            + path("M-29-5l-7-6 2-3M-16-16l6 7m2-10 6 7", stroke=INK, width=1.9))


def boar_scene(mode):
    scene = rect(0, 0, 320, 72, "#478a96")
    scene += path("M0 69q56-17 117-3t107 2 96-4v58H0Z", "#c89563", INK, 2)
    scene += path("M16 17h39m54 10h36m39-9h25m36 21h41M0 59q60-17 117-3t106 2 97-4",
                  stroke="#92d2d8", width=2)
    scene += path("M0 112h103l7-10h94l8 10h108v11H0Z", "#6d5a54", INK, 2)
    if mode == "garage":
        tiles = rect(50, 16, 220, 96, "#27354c", 12, "#b0a48d", 2)
        tiles += at(path(GLYPHS["wrench"], stroke="#becde0", width=2), 76, 41, 1.2)
        tiles += rect(152, 29, 65, 52, "#465471", 8, "#899bb2", 2)
        tiles += at(path(GLYPHS["spread"], stroke=LIGHT, width=2.5), 184, 56, 1.52)
        tiles += rect(163, 80, 44, 19, "#364761", 7, GOLD)
        coin = path(GLYPHS["coin"], GOLD, INK, 2)
        tiles += at(coin, 186, 90, .65)
        spent = show(one_motion(coin, 1.03, 1.83, [(108, 64), (138, 53), (187, 57)]), .05, 1.71)
        owned = rect(152, 29, 65, 70, "#426159", 8, MINT, 3)
        owned += at(path(GLYPHS["spread"], stroke=MINT, width=2.5), 184, 56, 1.52)
        tiles += show(owned, 1.75) + spent
        later = button(236, 148, "spread", 0.4, .62, color="#446863")
        return (scene + tiles + check(218, 44, 1.78) + deck() + show(later, 2.0)
                + contact(185, 88, .72, 1.18) + tap_hand(185, 88, .72, .98))
    boss = mode == "boss"
    target = (220, 63)
    animal = at(boar("#9a759c" if boss else "#966d66"), *target, 1.36 if boss else 1.0)
    if mode == "aim":
        cursor = one_motion(reticle(), .82, 1.88, [(115, 65), (162, 64), target])
        return (scene + animal + cursor + at(show(reticle(MINT), 1.9), *target)
                + deck() + stick(62, 149, 18, 0) + drag_hand(62, 149, 18, 0))
    scene += fade(animal, (0, 1), (2.41, 1), (2.8, 0), (4.33, 0), (SECONDS, 1))
    scene += fade(at(reticle(), *target), (0, 1), (2.42, 1), (2.82, 0), (4.33, 0), (SECONDS, 1))
    if boss:
        scene += meter(168, 13, 104, [(0, .58), (.78, .58), (2.84, 0), (4.3, 0), (SECONDS, .58)], False)
    beams = path("M149 110l59-36m-53 36 60-43m-54 43 62-41", stroke=GOLD, width=2.8, stroke_dasharray="4 7")
    scene += show(beams, .77, 2.57) + spark(*target, 2.31)
    return scene + check(258, 55, 2.76) + deck() + glyph_action("fire", end=2.65, color="#9b4f36")


# Each clip has an entry-stage or a first-use trigger. A trigger absent from the
# game is a handoff to the integrator, not an assertion that it is wired in.
GAMES = {
    "soccer": {
        "draw": soccer_scene, "prefix": "soccer",
        "clips": {"shoot": "גרירה, שחרור ובעיטה לשער", "move": "ריצה אל הכדור",
                  "pass": "מסירה לחבר לקבוצה", "slide": "גלישה בהגנה"},
        "beforeStage": {1: ["move", "shoot"]},
        "beforeMechanic": {"firstPass": "pass", "firstDefending": "slide"},
    },
    "streetSlam": {
        "draw": hoops_scene, "prefix": "hoops",
        "clips": {"shoot": "שחרור בירוק וקליעה לסל", "pass": "מסירה קצרה",
                  "block": "קפיצה לחסימה"},
        "beforeStage": {1: ["shoot"]},
        "beforeMechanic": {"firstPass": "pass", "firstDefending": "block"},
    },
    "tennis": {
        "draw": tennis_scene, "prefix": "tennis",
        "clips": {"hit": "חבטה כשהמחט בירוק", "serve": "הגשה בשתי הקשות",
                  "lob": "הגבהה מעל היריב", "drop": "כדור קצר מעבר לרשת"},
        "beforeStage": {1: ["hit", "serve"], 3: ["lob"], 4: ["drop"]},
        "beforeMechanic": {"firstServe": "serve", "firstLob": "lob", "firstDrop": "drop"},
    },
    "islandRacing": {
        "draw": racing_scene, "prefix": "racing",
        "clips": {"steer": "היגוי עם המחוון", "brake": "בלימה לפני סיבוב",
                  "nitro": "ניטרו בישורת", "pit": "עצירה אוטומטית להחלפת צמיגים"},
        "beforeStage": {1: ["steer", "brake"]},
        "beforeMechanic": {"firstFullNitro": "nitro", "firstAutomaticPit": "pit"},
    },
    "alpineRush": {
        "draw": alpine_runner, "prefix": "ski",
        "clips": {"lane": "החלקה ימינה למעבר נתיב", "jump": "החלקה למעלה מעל גדר",
                  "duck": "החלקה למטה מתחת לקורה"},
        "beforeStage": {1: ["lane", "jump", "duck"]},
        "beforeMechanic": {"firstLowFence": "jump", "firstOverheadBar": "duck"},
        "variants": {
            "league": {
                "draw": alpine_scene, "prefix": "ski-league",
                "clips": {"steer": "היגוי בג׳ויסטיק דרך שער", "boost": "האצה בכפתור הברק",
                          "trick": "סיבוב באוויר ונחיתה"},
                "beforeStage": {1: ["steer"]},
                "beforeMechanic": {"firstBoostAvailable": "boost", "firstRamp": "trick"},
            }
        },
    },
    "fireRescue": {
        "draw": fire_scene, "prefix": "fire",
        "clips": {"approach": "נגיעה באש ונסיעה אליה", "spray": "החזקת ריסוס עד כיבוי",
                  "refill": "נגיעה בברז ומילוי מים", "ladder": "נגיעה בחלון והקשה על סולם",
                  "moving": "חילוץ מחלון משתנה", "sequence": "חילוץ לפי סדר החלונות",
                  "wind": "הפעלת סולם שמתאזן ברוח"},
        "beforeStage": {1: ["approach", "spray"], 3: ["ladder"], 4: ["moving"], 5: ["spray", "ladder"],
                        6: ["sequence"], 7: ["wind"]},
        "beforeMechanic": {"firstLowWater": "refill"},
    },
    "alienDefense": {
        "draw": alien_scene, "prefix": "alien",
        "clips": {"move": "הזזת החללית לצד כדי להתחמק", "fire": "החזקת ירי רגיל",
                  "vulcan": "ירי מהיר עד התחממות", "missile": "טיל מיוחד לאזור מסומן",
                  "boss": "טיל מול ספינת בוס"},
        "beforeStage": {1: ["move", "fire"], 5: ["boss"]},
        "beforeMechanic": {"firstVulcan": "vulcan", "firstMissile": "missile"},
    },
    "navalDuel": {
        "draw": naval_scene, "prefix": "naval",
        "clips": {"aim": "גרירה ושחרור של כפתור האש", "steer": "השטה בג׳ויסטיק",
                  "lock": "נגיעה בספינה וירי אחרי נעילה", "air": "ירי וולקן במטרה אווירית",
                  "base": "גרירה ושחרור נגד מבנה חוף", "torpedo": "כפתור טורפדו מול צוללת"},
        "beforeStage": {1: ["steer", "aim"], 3: ["air"], 5: ["base"], 11: ["torpedo"]},
        "beforeMechanic": {"firstRadarTarget": "lock"},
    },
    "boarDefense": {
        "draw": boar_scene, "prefix": "boar",
        "clips": {"aim": "הזזת הכוונת עם הג׳ויסטיק", "fire": "החזקת כפתור הירי הימני",
                  "garage": "בחירת ציוד במוסך", "boss": "ירי מול בוס ומד החיים שלו"},
        "beforeStage": {1: ["aim", "fire"], 5: ["boss"]},
        "beforeMechanic": {"firstAffordableGear": "garage"},
    },
}


def svg(game, scene):
    top, bottom, accent = PALETTES[game]
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" width="320" height="180">
  <defs>
    <linearGradient id="sky" x2="0" y2="1">
      <stop stop-color="{top}"/><stop offset="1" stop-color="{bottom}"/>
    </linearGradient>
    <clipPath id="frame"><rect width="320" height="180" rx="13"/></clipPath>
    <marker id="arrow" viewBox="0 0 9 9" refX="7" refY="4.5" markerWidth="4" markerHeight="4" orient="auto">
      <path d="M1 1L8 4.5 1 8" fill="none" stroke="context-stroke" stroke-width="1.8"
        stroke-linecap="round" stroke-linejoin="round"/>
    </marker>
  </defs>
  <g clip-path="url(#frame)" stroke-linecap="round" stroke-linejoin="round">
    <rect width="320" height="180" fill="url(#sky)"/>
    <g>{track("animate", [(0, 1), (4.14, 1), (4.28, 0), (4.39, 0), (SECONDS, 1)], "opacity")}
      {scene}
    </g>
  </g>
  <rect x="1" y="1" width="318" height="178" rx="12" fill="none" stroke="{accent}" stroke-opacity=".72" stroke-width="2"/>
</svg>
"""


def build_manifest():
    demos = {}
    games = {}

    def compile_group(game, group):
        prefix = group["prefix"]
        def key(mode):
            return f"{prefix}-{mode}"

        for mode, label in group["clips"].items():
            clip = key(mode)
            path_name = f"demos/{clip}.svg"
            (ROOT / path_name).write_text(svg(game, group["draw"](mode)), encoding="utf-8")
            demos[clip] = {"file": path_name, "label": label, "durationSeconds": SECONDS}
        return {
            "beforeStage": {str(stage): [key(clip) for clip in modes]
                            for stage, modes in group["beforeStage"].items()},
            "beforeMechanic": {event: key(clip) for event, clip in group["beforeMechanic"].items()},
        }

    for game, group in GAMES.items():
        games[game] = {"label": NAMES[game], **compile_group(game, group)}
        if "variants" in group:
            games[game]["variants"] = {mode: compile_group(game, variant)
                                       for mode, variant in group["variants"].items()}
    return {"schemaVersion": 1, "baseCommit": BASE, "games": games, "demos": demos}


def preview_cards(manifest):
    demos = manifest["demos"]
    sections = []
    for game, group in manifest["games"].items():
        cards = []
        groups = [(None, group), *group.get("variants", {}).items()]
        for variant, mapping in groups:
            before_stage = mapping["beforeStage"]
            order = dict.fromkeys([clip for ids in before_stage.values() for clip in ids]
                                  + list(mapping["beforeMechanic"].values()))
            for clip in order:
                demo = demos[clip]
                stages = [stage for stage, ids in before_stage.items() if clip in ids]
                when = "לפני שלב " + ", ".join(stages) if stages else "לפני שימוש ראשון"
                if variant == "league":
                    when = "ליגה · " + when
                label = html.escape(demo["label"])
                cards.append(f"""
    <article class="clip" data-clip="{clip}">
      <div class="caption"><h3>{label}</h3><p>{when}</p></div>
      <div class="frames">
        <figure><img src="{demo['file']}" alt="{label}" width="288" height="162"><figcaption>288 × 162</figcaption></figure>
        <figure><img src="{demo['file']}" alt="" width="144" height="81"><figcaption>144 × 81</figcaption></figure>
      </div>
    </article>""")
        sections.append(f"""
  <section id="{game}" aria-labelledby="{game}-title">
    <h2 id="{game}-title">{group['label']}</h2>
    <div class="clips">{"".join(cards)}
    </div>
  </section>""")
    return "".join(sections)


def build():
    manifest = build_manifest()
    (ROOT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    template = (ROOT / "tools" / "preview-template.html").read_text(encoding="utf-8")
    nav = "".join(f'<a href="#{game}">{group["label"]}</a>' for game, group in manifest["games"].items())
    page = template.replace("{{games}}", nav).replace("{{cards}}", preview_cards(manifest))
    (ROOT / "preview.html").write_text(page, encoding="utf-8")


if __name__ == "__main__":
    build()
