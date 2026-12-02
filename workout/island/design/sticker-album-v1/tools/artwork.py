"""Original vector motifs, on a 100 × 100 drawing grid."""

INK = "#14243b"
WHITE = "#fffaf0"
BLUE = "#d8efff"

# Each palette contains the accent, light fill, paper tint and page ink.
PALETTES = {
    "soccer": ("#30ad81", "#b4efcf", "#e6f5e8", "#487c71"),
    "basketball": ("#ef774d", "#ffd09b", "#fff0e0", "#996650"),
    "tennis": ("#87b73f", "#e2f191", "#f4f5dc", "#737d4f"),
    "racing": ("#ed594c", "#ffc594", "#fcecdf", "#986654"),
    "space": ("#806dda", "#d0c5ff", "#efedfd", "#6c6395"),
    "farm-city": ("#3ea99a", "#b4e8bd", "#e9f5ee", "#507b72"),
}


def path(d, fill="none", stroke=None, width=None):
    style = f' stroke="{stroke}"' if stroke else ""
    if width:
        style += f' stroke-width="{width}"'
    return f'<path d="{d}" fill="{fill}"{style}/>'


def circle(x, y, r, fill, stroke=None):
    style = f' stroke="{stroke}"' if stroke else ""
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}"{style}/>'


def ellipse(x, y, rx, ry, fill):
    return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{fill}"/>'


def rect(x, y, w, h, radius, fill):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{fill}"/>'


def group(transform, content):
    return f'<g transform="{transform}">{content}</g>'


def glint(d):
    return path(d, stroke=WHITE, width=3)


def sparkle(x, y, size, fill=WHITE):
    return group(f"translate({x} {y}) scale({size / 10})",
                 path("M0-10Q2-2 10 0Q2 2 0 10Q-2 2-10 0Q-2-2 0-10Z", fill, "none"))


def soccer_ball():
    return (
        circle(50, 50, 33, WHITE)
        + path("M49 35 63 45 58 61 41 62 35 46Z", INK)
        + path("M49 35 51 18M63 45 80 41M58 61 70 75M41 62 32 77M35 46 19 41")
        + path("M40 19 51 22 60 19M19 51 25 42 24 30M79 54 75 43 76 31M40 80 33 72 25 71M60 81 68 72 75 69")
        + glint("M28 46Q29 34 37 29")
    )


def hoops_ball():
    return (
        circle(50, 50, 32, "$a")
        + path("M19 48Q51 36 81 51M49 19Q39 44 53 81M32 23Q43 49 22 64M67 24Q52 50 77 67")
        + glint("M28 44Q31 31 42 27")
    )


def tennis_ball():
    return (
        circle(50, 50, 31, "$l")
        + path("M28 29Q51 29 48 49Q45 70 72 71", stroke=INK, width=9)
        + path("M28 29Q51 29 48 49Q45 70 72 71", stroke=WHITE, width=5)
        + glint("M54 26Q67 28 73 38")
    )


def tennis_racket():
    return (
        path("M45 58 43 67 36 76M56 60 49 67 42 78", stroke=INK)
        + ellipse(63, 36, 21, 28, "$a")
        + ellipse(63, 36, 15, 22, WHITE)
        + path("M55 18V54M63 14V58M71 18V54M50 25H76M48 34H78M49 43H77M53 52H73",
               stroke="#75976d", width=1.8)
        + path("M41 69 47 74 34 92Q31 95 27 92L24 89Q21 87 24 83L35 69Q37 66 41 69Z", "#49548a")
        + path("M32 75l8 6m-12 0 8 6", stroke=WHITE, width=2)
        + glint("M55 11Q64 7 72 12")
    )


def net_lines(d):
    return path(d, stroke="#597085", width=2.5)


def trophy(bowl):
    return (
        path("M32 26H18v10q0 16 19 16m31-26h14v10q0 16-19 16", stroke=INK, width=10)
        + path("M32 26H18v10q0 16 19 16m31-26h14v10q0 16-19 16", stroke="$a", width=5)
        + path("M45 55h10v18l13 5v7H32v-7l13-5Z", "$l")
        + path(bowl, "#ffc85e")
        + rect(31, 80, 38, 9, 3, "$a")
        + glint("M38 27v10q0 5 3 7")
        + sparkle(53, 38, 8)
    )


ART = {
    "soccer": [
        ("ball", "כדור כדורגל", soccer_ball()),
        ("boot", "נעל פקקים", (
            path("M20 66Q30 60 33 44l3-15q2-4 6-2l18 7-1 15 15 10q11 2 16 11l-2 10H18q-8-3-4-9Z", "$a")
            + path("M14 70q11 5 22 3h54l-2 8H17l-3-3Z", WHITE)
            + path("M20 81v6m17-6v6m30-6v6m14-6v6M48 42l13 3m-16 4 14 3m-19 4 13 2")
            + path("M30 59q4 8 11 14m27-13-6 13", stroke=WHITE, width=3)
        )),
        ("goal", "שער ורשת", (
            path("M24 78V31h61v38H34l-10 9m0-47 10-10h62v39L85 69", "$l")
            + net_lines("M38 33v34m11-34v34m11-34v34m11-34v34m-45-24h57m-57 11h57M35 26h55m-2 4 7-7m-7 22 6-5m-6 21 6-5")
            + path("M13 80V34h66v46m-66-46 11-12h71v42", stroke=INK, width=5)
            + glint("M20 39h52")
            + group("translate(32 45) scale(.53)", soccer_ball())
        )),
        ("glove", "כפפת שוער", (
            path("M25 54 19 40q-4-8 2-11 5-3 10 4l9 13-2-26q0-7 6-7 5 0 6 6l4 17 1-22q1-6 6-5 5 0 5 6l2 21 3-15q2-6 7-4 4 2 3 8l-2 20 4-7q4-6 8-2 3 3 0 10l-9 23-9 8H42Q30 69 25 54Z", WHITE)
            + path("M30 53q14 2 20-12 8 7 22 7l7 10-11 17H44Z", "$l")
            + rect(40, 72, 34, 15, 4, "$a")
            + path("M47 79h18")
        )),
        ("corner-flag", "דגל קרן", (
            path("M14 83h72", stroke="$a", width=5)
            + path("M23 83Q46 60 76 78", stroke="#80c9a0")
            + path("M48 81V16", stroke=INK, width=5)
            + path("M48 18q16-9 37 4l-20 12 7 7q-15-4-24 2Z", "#ffbe62")
            + glint("M55 20q10-3 20 1")
            + group("translate(5 51) scale(.35)", soccer_ball())
        )),
        ("pitch", "מגרש כדורגל", (
            rect(10, 25, 80, 53, 7, "$a")
            + path("M19 31h62v40H19ZM50 31v40M19 42h13v18H19m62-18H68v18h13", stroke=WHITE, width=3)
            + circle(50, 51, 8, "none", WHITE)
            + rect(10, 42, 7, 18, 2, WHITE) + rect(83, 42, 7, 18, 2, WHITE)
        )),
        ("cones", "קונוסים לאימון", (
            path("M21 54 30 24q3-6 7 0l10 30 6 4v8H15v-8Z", "#ff9d59")
            + path("M25 39h17l3 10H22Z", WHITE)
            + path("M53 72 64 35q3-7 8 0l12 37 8 5v9H45v-9Z", "#ffb266")
            + path("M59 52h19l4 12H55Z", WHITE)
            + path("M47 78h43M16 59h36", stroke=INK, width=3)
        )),
        ("whistle", "משרוקית", (
            path("M20 67q-7 14 5 20 11 5 15-5m-17-16 7-8", stroke="$a", width=6)
            + path("M37 29h42l12 10v13L65 57Q58 76 38 76 15 76 15 53q0-23 22-24Z", "#b4d7f2")
            + circle(40, 53, 12, "$a")
            + path("M55 39h26m-7 12 13-3", stroke=INK, width=3)
            + glint("M24 44q6-11 17-10m18 0h13")
        )),
        ("armband", "סרט קפטן", (
            path("M16 35q0-14 34-14t34 14v30q0 13-34 13T16 65Z", "$a")
            + ellipse(50, 35, 34, 14, "$l")
            + path("M25 36q5-7 25-7t25 7", stroke=INK, width=2.5)
            + path("M17 56q12 11 33 11t33-11", stroke=WHITE, width=5)
            + path("M44 54 50 46l6 8-6 8Z", "#ffcb66")
        )),
        ("cup", "גביע כדורגל", trophy("M28 20h44v14q0 23-22 29-22-6-22-29Z")),
    ],
    "basketball": [
        ("ball", "כדור כדורסל", hoops_ball()),
        ("hoop", "סל כדורסל", (
            rect(20, 16, 60, 42, 7, BLUE)
            + rect(38, 28, 24, 21, 2, WHITE)
            + path("M31 54 38 82q13 7 24 0l7-28Z", WHITE)
            + net_lines("m35 57 26 23m4-24L39 81m3-23 15 25m1-25L44 83")
            + ellipse(50, 54, 22, 7, "$a")
            + ellipse(50, 54, 16, 3, "#6b4050")
        )),
        ("high-top", "נעל כדורסל", (
            path("M22 72q10-7 14-26l4-22h24l2 30 17 7q7 2 10 10v10H15v-6Z", "$a")
            + path("M40 24h24l1 12-28-3Z", "$l")
            + path("M14 73q25 6 49-2h30v9q-2 4-7 4H20q-7 0-6-11Z", WHITE)
            + path("M43 43h20m-23 8h22m-25 8h19", stroke=WHITE, width=4)
            + path("M69 72q5-8 15-10M24 79h16", stroke=INK, width=2.5)
        )),
        ("shot-arc", "קשת קליעה", (
            group("translate(6 30) scale(.52)", hoops_ball())
            + path("M26 39Q48 8 77 27M75 19l4 10-11-1", stroke="$a", width=4)
            + path("M62 54h26l-5 26H67Z", WHITE)
            + net_lines("m65 57 17 20m3-20L68 77m5-20 6 22")
            + path("M61 53h28", stroke=INK, width=5)
        )),
        ("court", "מגרש כדורסל", (
            rect(10, 23, 80, 55, 7, "#f5ba77")
            + path("M17 30h66v41H17ZM50 30v41M17 43h12v15H17m66-15H71v15h12M24 39q20 12 0 23m52-23q-20 12 0 23", stroke=WHITE, width=2.8)
            + circle(50, 50, 8, "none", WHITE)
            + path("M22 46v8m56-8v8", stroke=INK, width=2.8)
        )),
        ("jersey", "גופיית כדורסל", (
            path("m22 20 15-6q2 12 13 13 11-1 13-13l15 6q-4 20 9 28l-4 32q-32 8-66 0l-4-32q13-8 9-28Z", "$a")
            + path("M34 17q4 15 16 15t16-15M23 22q3 19-8 28m62-28q-3 19 8 28", stroke=WHITE, width=3)
            + path("M22 75h56", stroke="#ffdbab", width=4)
            + path("m50 42 11 10-11 10-11-10Z", "$l")
        )),
        ("bottle", "בקבוק ספורט", (
            path("M39 35 35 47v32q0 8 8 8h14q8 0 8-8V47l-4-12Z", BLUE)
            + rect(37, 22, 26, 15, 5, "$a")
            + rect(45, 13, 10, 9, 3, "$l")
            + path("M35 56h30v16H35Z", "$l")
            + glint("M42 44v7m0 26v3")
            + path("M48 60h7m-8 5h8", stroke=INK, width=2)
        )),
        ("rebound", "ריבאונד", (
            group("translate(26 3) scale(.68)", hoops_ball())
            + path("M54 88 55 64q0-5 5-7 5-2 5 3l-1 7 9-12q3-3 6 0l-6 12 10-7q4-2 6 2l-9 12 6-3q5-1 5 3l-11 10-2 7Z", "$l")
            + path("M17 74V48m-7 8 7-8 8 8M35 82V61m-6 6 6-6 6 6", stroke="$a", width=4)
        )),
        ("pennant", "דגלון הקבוצה", (
            path("M23 20v63M18 83h19", stroke=INK, width=5)
            + circle(23, 18, 5, "$l")
            + path("M25 23q26-9 64 20-27 6-64 21Z", "$a")
            + path("M31 32q18-3 45 9M31 55l11-4", stroke=WHITE, width=3)
            + group("translate(29 27) scale(.32)", hoops_ball())
        )),
        ("cup", "גביע כדורסל", (
            path("M39 63h22v14l15 7H24l15-7Z", "$a")
            + rect(23, 82, 54, 8, 3, "#974f64")
            + path("M26 56q0 15 24 17 24-2 24-17Z", "#ffc85e")
            + group("translate(12 4) scale(.76)", hoops_ball())
            + sparkle(20, 34, 7, "$a") + sparkle(82, 29, 6, "$a")
        )),
    ],
    "tennis": [
        ("ball", "כדור טניס", tennis_ball()),
        ("racket", "מחבט טניס", tennis_racket()),
        ("net", "רשת טניס", (
            path("M17 35q33 11 66 0v31q-33 10-66 0Z", BLUE)
            + net_lines("M25 40v28m9-26v27m8-25v26m8-25v26m8-26v25m8-26v25m8-27v26M17 46q30 12 66 0M17 56q28 12 66 0")
            + path("M17 35q33 11 66 0M17 32v44m66-44v44", stroke=INK, width=5)
            + group("translate(32 -1) scale(.35)", tennis_ball())
        )),
        ("visor", "מצחייה", (
            path("M19 50q0-18 19-25 22-10 41 6 9 7 8 21L73 62 30 63Z", "$a")
            + path("M24 46q26 8 57-8v8q-18 17-56 10Z", WHITE)
            + path("M17 66q18-19 53-14 12 3 10 13-13 18-52 14Q8 78 17 66Z", "$l")
            + glint("M25 68q12-10 34-11")
        )),
        ("ball-can", "גליל כדורי טניס", (
            path("M30 26h40v55q0 8-20 8t-20-8Z", BLUE)
            + ellipse(50, 25, 20, 8, "$a")
            + path("M30 39h40v33q-18 6-40 0Z", "$a")
            + group("translate(27 31) scale(.46)", tennis_ball())
            + glint("M36 35v7m0 33v5m1-55q10-4 21-1")
        )),
        ("court", "מגרש טניס", (
            rect(10, 22, 80, 56, 6, "$a")
            + path("M18 30h64v40H18ZM18 38h64M18 62h64M32 38v24m36-24v24M32 50h36", stroke=WHITE, width=2.5)
            + path("M50 26v48", stroke=INK, width=3)
            + circle(64, 53, 3, "$l")
        )),
        ("towel", "מגבת ומגן זיעה", (
            path("M25 24h35l17 20-10 37H26l-12-13Z", "$l")
            + path("M60 24 53 66H15m38 0 14 15m-41-4 36 1", stroke=INK, width=3)
            + path("M23 53h31m-33 6h31", stroke=WHITE, width=3)
            + path("M59 62v13q0 8 16 8t16-8V62Z", "$a")
            + ellipse(75, 62, 16, 6, WHITE)
            + path("M63 73q12 6 24 0", stroke=WHITE, width=3)
        )),
        ("ball-cart", "עגלת כדורים", (
            path("M20 38h61l-9 41H33Z", BLUE)
            + net_lines("M33 44l7 31m4-31 4 31m6-31v31m10-31-4 31m14-31-6 31M24 50h54M27 60h49M30 70h44")
            + path("M23 38 15 25H9m21 55h43", stroke=INK, width=4)
            + circle(37, 84, 5, INK) + circle(68, 84, 5, INK)
            + circle(38, 31, 8, "$l") + circle(54, 28, 10, "$l") + circle(69, 32, 7, "$l")
            + path("M20 39h61", stroke=INK, width=5)
        )),
        ("doubles", "זוג מחבטים", (
            group("translate(86 13) scale(-.72 .72)", tennis_racket())
            + group("translate(17 3) scale(.79)", tennis_racket())
            + group("translate(32 50) scale(.33)", tennis_ball())
        )),
        ("cup", "גביע טניס", (
            trophy("M26 31q24-8 48 0v7q-2 19-24 25-22-6-24-25Z")
            + group("translate(24 -7) scale(.52)", tennis_ball())
        )),
    ],
    "racing": [
        ("tire", "צמיג מרוצים", (
            ellipse(45, 50, 30, 34, "#344662") + ellipse(57, 50, 29, 34, "#4c637f")
            + ellipse(60, 50, 17, 22, BLUE) + ellipse(60, 50, 7, 9, "$a")
            + path("M56 42 52 32m14 11 5-8m-3 18 8 1m-12 4 3 9m-13-9-6 8m4-15-8-2", stroke=INK, width=2.5)
            + path("M25 27l9 3m-14 9 9 3m-11 9 10 3m-9 9 11 4m-5 8 10 2", stroke="#aec0d3", width=2.5)
        )),
        ("helmet", "קסדת נהיגה", (
            path("M13 56q0-33 32-37 31-4 42 22l4 27-23 13H32Q14 76 13 56Z", "$a")
            + path("M49 43q21-11 37-4l4 19-31 7q-10-4-10-22Z", "#263753")
            + path("M59 47q12-5 20-4", stroke=BLUE, width=3)
            + path("M19 56q0-20 15-28", stroke=WHITE, width=4)
            + path("m34 73 8-9 7 8m21 2 12-6", stroke=INK, width=2.5)
        )),
        ("finish-flag", "דגל משובץ", (
            path("M23 85V19", stroke=INK, width=5)
            + circle(23, 15, 4, "$a")
            + path("M25 21q14-8 31 0 16 9 32-1v42q-16 9-32 0-17-8-31 0Z", WHITE)
            + path("M26 22q7-4 15-2v14q-8-1-15 3Zm15 12q8 0 15 4v14q-8-4-15-4Zm15-13q7 4 15 4v14q-8 0-15-4Zm15 18q8 0 16-4v14q-8 4-16 4Zm-45 12q7-4 15-3v14q-8-1-15 1Zm30 1q7 4 15 4v10q-8 0-15-4Z", INK, "none")
            + path("M11 86h25", stroke="$a", width=5)
        )),
        ("kart", "קארט", (
            rect(18, 60, 19, 22, 6, INK) + rect(69, 59, 18, 22, 6, INK)
            + path("M11 61 34 54l8-18h15l4 15 13 7 15 2v12H12Z", "$a")
            + path("m42 37 5-12 6 3 2 9M62 51l7-12m-5-3 11 5", stroke=INK, width=4)
            + path("M33 54q8-6 25-4l10 12H40Z", "$l") + rect(12, 65, 76, 7, 3, WHITE)
            + glint("M75 63h8")
        )),
        ("circuit", "מסלול מפותל", (
            path("M25 19h48q12 0 12 12 0 10-11 13l-19 4q-7 2-6 9 2 6 10 4l14-3q12-1 12 11 0 12-15 12H27q-12 0-12-12V52q0-9 9-11l10-3q5-1 5-6 0-5-14-5Z", "$a", "none")
            + path("M23 22h50q10 0 10 10 0 8-10 10l-19 4q-10 2-8 12 2 9 12 7l16-3q10-1 10 8 0 8-14 8H28q-9 0-9-9V53q0-8 8-10l9-3q8-2 8-9 0-9-21-9Z", stroke=INK, width=13)
            + '<path d="M23 22h50q10 0 10 10 0 8-10 10l-19 4q-10 2-8 12 2 9 12 7l16-3q10-1 10 8 0 8-14 8H28q-9 0-9-9V53q0-8 8-10l9-3q8-2 8-9 0-9-21-9Z" fill="none" stroke="#ffdbac" stroke-width="2" stroke-dasharray="4 5"/>'
        )),
        ("pit-jack", "מגבה רחבת הטיפולים", (
            path("M22 66 51 53l14 9 9 12H13Z", "$a")
            + path("M53 57 79 22m-5-4 12 9", stroke=INK, width=5)
            + path("M35 61 27 45h18l8 12", "$l")
            + rect(20, 39, 27, 7, 2, "#c5def0") + rect(12, 71, 67, 7, 3, WHITE)
            + circle(23, 81, 6, "#456077") + circle(68, 81, 6, "#456077")
        )),
        ("dial", "מד מחוג", (
            path("M17 72v-7q0-34 33-39 33 5 33 39v7Z", "#456078")
            + path("M25 65q0-24 25-30 25 6 25 30Z", WHITE)
            + path("M29 60l5 1m4-14 4 4m8-11v6m12 1-4 4m13 9-5 1", stroke=INK, width=2.6)
            + path("m50 64 13-15", stroke="$a", width=4)
            + circle(50, 64, 4, "$a")
            + rect(20, 71, 60, 10, 4, "$l")
        )),
        ("start-lights", "אורות זינוק", (
            path("M16 83V23h68v60M10 83h14m52 0h14", stroke=INK, width=5)
            + rect(23, 29, 54, 38, 7, "#465775")
            + circle(35, 45, 6, "#ff8477") + circle(50, 45, 6, "#ffd06c") + circle(65, 45, 6, "#b8ecc0")
            + path("M33 58h34", stroke=WHITE, width=2.5)
        )),
        ("rally-car", "מכונית מרוץ", (
            path("M11 63l9-15 17-3 10-16h24l12 17 6 12v16H11Z", "$a")
            + path("M44 46l8-11h16l8 11Z", BLUE)
            + path("M21 51h14l-7 8H16m64-8 6 8H75l-4-8", WHITE)
            + path("M35 46h39l-6 20H36Z", "$l")
            + path("M51 47l-3 18m12-18-3 18", stroke=WHITE, width=3)
            + rect(13, 67, 74, 7, 3, "#536681")
            + circle(27, 75, 9, INK) + circle(73, 75, 9, INK)
            + circle(27, 75, 3, WHITE, "none") + circle(73, 75, 3, WHITE, "none")
        )),
        ("podium", "דוכן מנצחים", (
            rect(12, 59, 25, 25, 4, "$l") + rect(63, 64, 25, 20, 4, BLUE)
            + rect(35, 49, 30, 36, 4, "$a")
            + path("M45 39q-8-5-8-16h26q0 11-8 16l2 8H43Z", "#ffce69")
            + path("M37 27h-7q0 9 11 9m22-9h7q0 9-11 9", stroke=INK, width=3)
            + sparkle(50, 68, 8)
        )),
    ],
    "space": [
        ("capsule", "חללית קטנה", (
            path("M36 58Q23 62 18 79l18-5m28-16q13 4 18 21l-18-5", "$a")
            + path("M36 74Q29 38 50 16q21 22 14 58Z", BLUE)
            + path("M38 36q4-13 12-20 8 7 12 20Z", "$a")
            + circle(50, 48, 9, "$l")
            + path("M43 75v8l7 8 7-8v-8", "#ffba67")
            + glint("M45 45q1-2 4-3")
        )),
        ("ring-planet", "כוכב לכת עם טבעת", (
            ellipse(50, 50, 40, 13, "$a")
            + circle(50, 48, 26, "$l")
            + path("M30 36q11-5 23 1m-12 7q12 6 27 1", stroke="#8b7abb", width=3)
            + path("M17 47q17 4 35 4 23-1 33-7-6 13-33 17-27 3-35-14Z", "$a")
            + glint("M33 35q6-6 14-7")
            + sparkle(78, 20, 7, "$a")
        )),
        ("satellite", "לוויין", (
            group("rotate(-25 50 50)", (
                rect(8, 37, 25, 25, 3, "#87c6f6") + rect(67, 37, 25, 25, 3, "#87c6f6")
                + net_lines("M13 46h15m-15 7h15m-8-12v17M72 46h15m-15 7h15m-8-12v17")
                + path("M33 50h34", stroke=INK, width=5)
                + rect(39, 32, 22, 35, 4, "$a")
                + path("M39 36q11 12 22 0", "$l")
                + path("M50 32V22", stroke=INK, width=3)
                + circle(50, 20, 4, "#ffcf7c")
                + glint("M46 46v11")
            ))
        )),
        ("meteor", "מטאור", (
            path("M22 53Q28 39 47 35L84 15 69 38 87 33 72 53 79 56 61 76Z", "#ffbe69")
            + path("M26 76Q14 64 22 49 27 38 43 40l13 4 9 11-2 18-14 11-15-2Z", "$a")
            + circle(34, 54, 5, "$l") + circle(49, 63, 7, "$l") + circle(33, 73, 3, "$l")
            + glint("M56 34l18-10")
        )),
        ("helmet", "קסדת חלל", (
            path("M21 56q0-32 29-35 29 3 29 35l-4 19q-23 10-50 0Z", WHITE)
            + rect(14, 48, 11, 18, 4, "$a") + rect(75, 48, 11, 18, 4, "$a")
            + path("M29 48q9-13 21-13t21 13v12q-1 9-21 9T29 60Z", "#3e476a")
            + path("M36 48q7-7 18-6m-20 13h6", stroke=BLUE, width=3)
            + rect(24, 75, 52, 8, 3, "$a")
        )),
        ("dish", "צלחת תקשורת", (
            path("M43 57 48 74h-9l-8 9h41l-5-9H55l-5-22", "$a")
            + path("M21 35q18 24 48 1-1 25-25 32Q24 64 21 35Z", "$l")
            + path("M30 44 49 25m5 4-10 22", stroke=INK, width=3)
            + circle(49, 25, 5, "#ffca71")
            + path("M59 22q9 3 11 10m-9-19q14 2 19 14", stroke="$a", width=3)
        )),
        ("rover", "רכב ירח", (
            path("M25 65h53l7-13v-9H58l-9 13H24Z", "$a")
            + path("M54 48V29l14-5 8 12-12 9m-32 14V46l9-8", BLUE)
            + path("M23 73h56", stroke=INK, width=5)
            + circle(26, 75, 9, "#52617d") + circle(51, 75, 9, "#52617d") + circle(76, 75, 9, "#52617d")
            + circle(26, 75, 3, "$l", "none") + circle(51, 75, 3, "$l", "none") + circle(76, 75, 3, "$l", "none")
            + glint("M63 49h13")
        )),
        ("galaxy", "גלקסיה", (
            path("M18 57q-7-16 14-26 14-7 30-4 23 4 21 21-1 13-17 21-20 9-39 4-12-5-9-16Z", "$l")
            + path("M20 63q15 7 33-4 9-6 7-11-2-7-14-5-10 1-12 5m46-8q-17-8-32-1", stroke="$a", width=4)
            + sparkle(72, 24, 10, "#ffce80") + sparkle(28, 75, 7, "#ffce80")
            + circle(52, 52, 4, WHITE)
        )),
        ("lander", "נחתת ירח", (
            path("M23 81h17m20 0h17M29 80l11-21m31 21L60 59", stroke=INK, width=5)
            + path("M35 42 44 24h12l9 18 5 20H30Z", "$a")
            + path("M43 29h14l6 14H37Z", BLUE)
            + path("M30 54h40v8H30Z", "#ffcf77")
            + path("M50 24V16m-5 0h10m-12 47v7h14v-7", stroke=INK, width=3)
        )),
        ("station", "תחנת חלל", (
            path("M15 50h70m-35-26v53", stroke=INK, width=5)
            + rect(13, 31, 20, 38, 4, "#87c6f6") + rect(67, 31, 20, 38, 4, "#87c6f6")
            + net_lines("M18 42h10m-10 8h10m-10 8h10m-5-23v29M72 42h10m-10 8h10m-10 8h10m-5-23v29")
            + rect(38, 32, 24, 37, 5, "$a")
            + circle(50, 49, 7, WHITE)
            + path("M43 27h14m-14 48h14", stroke="$a", width=4)
            + sparkle(36, 19, 6, "#ffcf7d") + sparkle(64, 79, 6, "#ffcf7d")
        )),
    ],
    "farm-city": [
        ("water-tower", "מגדל מים", (
            path("M31 83l8-43m30 43-8-43M37 62l28 15m-30 0 28-15M23 83h54", stroke=INK, width=4)
            + path("M27 32q0-11 23-11t23 11v13q0 11-23 11T27 45Z", BLUE)
            + ellipse(50, 32, 23, 11, "$a")
            + path("M50 38q-12 11-4 15 4 2 8 0 8-4-4-15Z", WHITE, "none")
            + glint("M35 30q6-4 14-4")
        )),
        ("schoolhouse", "בית ספר קטן", (
            rect(17, 47, 66, 32, 4, "$l")
            + path("M13 48 50 23 87 48Z", "#ed8f68")
            + path("M50 23V13h19l-5 6H50", "$a")
            + rect(42, 54, 16, 25, 4, "$a")
            + rect(25, 56, 10, 11, 2, WHITE) + rect(65, 56, 10, 11, 2, WHITE)
            + glint("M27 46 49 31")
        )),
        ("seedling", "שתיל", (
            path("M50 62 48 37", stroke=INK, width=4)
            + path("M48 43q-24 1-28-20 21-8 28 20Z", "$a")
            + path("M49 41q2-26 29-23-1 26-29 23Z", "$l")
            + path("M27 26q10 4 17 12m11-1q7-9 15-13", stroke=INK, width=2.6)
            + path("M29 62h42l-6 21H35Z", "#ec9677")
            + rect(25, 55, 50, 10, 3, "#ffc6a1")
            + glint("M35 70l2 7")
        )),
        ("first-home", "בית ראשון", (
            path("M24 49 50 27l26 22v30H24Z", "$l")
            + path("M18 47 50 18l32 29-7 7-25-22-25 22Z", "#ee917d")
            + rect(31, 54, 12, 12, 2, BLUE) + rect(53, 54, 14, 24, 3, "$a")
            + path("M13 79h74M33 60h8m-4-4v8", stroke=INK, width=3)
            + path("M22 78q-12-11-2-15 8 0 8 10m52 5q-3-11 4-13 9 1 3 13", "$a")
        )),
        ("windmill", "טחנת רוח", (
            path("M38 42h22l9 41H31Z", WHITE)
            + rect(45, 64, 11, 19, 2, "#e7956f")
            + group("rotate(28 50 43)", (
                path("M50 43 43 14h13l-3 29 25-7v13l-25-3 4 28H44l4-28-26 6V39Z", "$a")
                + circle(50, 43, 5, "#ffcf6d")
            ))
            + path("M24 83h53", stroke=INK, width=4)
        )),
        ("harvest-basket", "סל ירקות", (
            path("M35 59V43q0-16 15-16t15 16v16", stroke="#a97255", width=6)
            + path("M31 40q8-7 15 4l3 22q-6 7-16-7Z", "#fda758")
            + path("M33 40q-14-7-11-14 7 0 11 8l3-12q7 3 3 15Z", "$a")
            + circle(59, 52, 12, "#ee8f76")
            + path("M57 42q0-6 6-9 4 6-3 11", "$a")
            + path("M21 57h58l-7 22q-2 5-8 5H36q-6 0-8-5Z", "#ffd488")
            + path("M31 66h38m-35 8h32m-27-15 4 23m8-23v23m10-23-5 23", stroke="#a97255", width=2.6)
        )),
        ("wheelbarrow", "מריצה", (
            path("M13 49h15l10 9h51L69 72H46L29 59H13", "#e6a976")
            + path("M30 49h54q-2 15-15 17H42Z", "$a")
            + path("M43 70 38 83m14-12-3 10m19-9 13 9", stroke=INK, width=4)
            + circle(78, 79, 10, "#536984") + circle(78, 79, 4, WHITE)
            + glint("M39 54h32")
        )),
        ("orchard", "עץ תפוחים", (
            path("M39 82h22l-4-8-2-31H45l-2 31Z", "#d39c74")
            + path("M31 62Q17 62 18 49q-5-13 10-18 1-14 18-15 15-5 24 10 14 0 16 15 5 20-16 21Z", "$a")
            + circle(34, 42, 6, "#ffa485") + circle(64, 36, 6, "#ffa485") + circle(58, 53, 6, "#ffa485")
            + glint("M28 38q3-8 12-9")
            + path("M24 83h53", stroke=INK, width=4)
        )),
        ("delivery-truck", "משאית תוצרת", (
            rect(12, 32, 46, 36, 5, "$l")
            + path("M58 44h15l13 13v14H58Z", "$a")
            + path("M64 49h7l9 9H64Z", BLUE)
            + path("M13 62h45v10H13Z", WHITE)
            + path("M33 51q1-12 14-12-1 12-14 12Zm0 0q-9 2-12-8 9-3 12 8Z", "$a")
            + circle(28, 72, 8, "#536984") + circle(72, 72, 8, "#536984")
            + circle(28, 72, 3, WHITE, "none") + circle(72, 72, 3, WHITE, "none")
        )),
        ("harbor-market", "דוכן בנמל", (
            path("M14 84q6-4 12 0t12 0 12 0 12 0 12 0 12 0", stroke="#5297b7", width=3)
            + rect(23, 39, 54, 36, 4, "$l")
            + path("M20 28h60l8 18q-3 8-13 5-6 5-12 0-7 5-13 0-7 5-13 0-6 5-12 0-10 3-13-5Z", "#f5b18c")
            + path("M33 29 27 46m17-17-2 17m14-17 2 17m9-17 6 17", stroke=WHITE, width=4)
            + rect(31, 55, 38, 12, 3, "#f7d185")
            + path("M19 74h62M32 75v6m36-6v6", stroke=INK, width=4)
        )),
    ],
}
