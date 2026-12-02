"""Generate the standalone HTML preview. Uses only the Python standard library."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIRECTIONS = {
    "arena": ("לוח הזירה", "תוצאה גדולה במרכז ומד צמוד לאשכול הפעולות"),
    "line": ("קו המגרש", "לוח רחב ונמוך ומד אופקי בתחתית המגרש"),
    "pulse": ("טבעות קצב", "לוח צר ומד מעגלי לצד כפתור הפעולה"),
}
SCENES = {
    "hoops-live": {
        "sport": "hoops", "title": "כדורסל · הגנה", "score": (18, 21),
        "clock": "02:34", "shot_clock": "16", "period": (2, 4), "energy": 76,
        "possession": 1, "fouls": (1, 2), "special": 35,
        "controls": (("block", "חסימה"), ("steal", "חטיפה"), ("switch", "החלפת שחקן")),
    },
    "hoops-shot": {
        "sport": "hoops", "title": "כדורסל · תזמון זריקה", "score": (24, 23),
        "clock": "00:41", "shot_clock": "04", "period": (4, 4), "energy": 28,
        "possession": 0, "fouls": (3, 2), "special": 100, "held": True, "locked": False,
        "power": 76, "good": (60, 92), "ideal": (71, 82), "angle": 46,
        "controls": (("hoop", "זריקה"), ("pass", "מסירה"), ("spin", "הצלבה או סיבוב"), ("fake", "הטעיה")),
    },
    "soccer-live": {
        "sport": "soccer", "title": "כדורגל · הגנה", "score": (1, 0),
        "clock": "01:24", "period": (1, 2), "energy": 83, "stage": (3, 1, 2),
        "controls": (("slide", "גלישה"), ("steal", "חטיפה"), ("switch", "החלפת שחקן")),
    },
    "soccer-shot": {
        "sport": "soccer", "title": "כדורגל · בעיטה חופשית", "score": (2, 2),
        "clock": "02:54", "period": (2, 2), "energy": 0, "stage": (3, 1, 2),
        "held": True, "locked": True, "power": 68, "angle": -54,
        "controls": (("boot", "בעיטה"), ("pass", "מסירה"), ("loft", "הגבהה")),
    },
}


def icon(name, cls="sh-icon"):
    return f'<svg class="{cls}" aria-hidden="true" focusable="false"><use href="#sh-{name}"/></svg>'


def button(slot, glyph, label, *, held=False, locked=False):
    attributes = (' data-held="true"' if held else '') + (' aria-disabled="true"' if locked else '')
    return (f'<button type="button" class="sh-button sh-{slot}" data-hit="{slot}" '
            f'aria-label="{label}"{attributes}>{icon(glyph)}</button>')


def scoreboard(scene):
    sport = scene["sport"]
    current, total = scene["period"]
    pips = ''.join(f'<i data-step="{"done" if n < current else "current" if n == current else "next"}"></i>'
                   for n in range(1, total + 1))
    periods = f'רבע {current} מתוך {total}' if sport == "hoops" else f'מחצית {current} מתוך {total}'
    shot_clock = ''
    if (seconds := scene.get("shot_clock")) is not None:
        low = int(seconds) <= 5
        glyph = 'alert' if low else 'shotclock'
        shot_clock = (f'<span class="sh-shotclock" data-low="{str(low).lower()}" role="group" '
                      f'aria-label="שעון זריקה, {int(seconds)} שניות">'
                      f'{icon(glyph)}<bdi dir="ltr">{seconds}</bdi></span>')

    def team(index, side, name):
        score = scene["score"][index]
        details = ''
        if sport == "hoops":
            fouls = scene["fouls"][index]
            poss = scene["possession"] == index
            ticks = ''.join(f'<i data-used="{str(n < fouls).lower()}"></i>' for n in range(5))
            details = (f'<span class="sh-team-state" aria-hidden="true"><i class="sh-possession" '
                       f'data-active="{str(poss).lower()}"></i>{ticks}</span>')
            name += f', {fouls} עבירות' + (', מחזיקה בכדור' if poss else '')
        return (f'<span class="sh-team sh-{side}" role="group" aria-label="{name}">'
                f'<i class="sh-team-mark" aria-hidden="true"></i><bdi class="sh-score" dir="ltr">{score}</bdi>'
                f'{details}</span>')

    return f'''<div class="sh-board" data-box="board" role="group" aria-label="לוח תוצאות">
  {team(0, 'home', 'הקבוצה שלי')}
  <div class="sh-period" role="img" aria-label="{periods}">{pips}</div>
  <div class="sh-clockline">
    <span class="sh-clock" role="group" aria-label="שעון משחק">{icon('clock')}<bdi dir="ltr">{scene["clock"]}</bdi></span>
    {shot_clock}
  </div>
  {team(1, 'away', 'הקבוצה היריבה')}
</div>'''


def status(scene):
    energy = scene["energy"]
    locked = scene.get("locked", False)
    energy_label = "סיבולת ספרינט, ספרינט נעול" if locked else "סיבולת ספרינט"
    if "special" in scene:
        special = scene["special"]
        extra = (f'<span class="sh-special-status" role="meter" aria-label="מהלך מיוחד" '
                 f'aria-valuemin="0" aria-valuemax="100" aria-valuenow="{special}" '
                 f'data-ready="{str(special == 100).lower()}">{icon("spark")}'
                 f'<span class="sh-status-track"><i style="--sh-value:{special}%"></i></span></span>')
    else:
        extra = ''
    return f'''<div class="sh-status" data-box="status">
  <span class="sh-energy" role="meter" aria-label="{energy_label}" aria-valuemin="0" aria-valuemax="100"
        aria-valuenow="{energy}" data-locked="{str(locked).lower()}">{icon('lock' if locked else 'bolt')}
    <span class="sh-status-track"><i style="--sh-value:{energy}%"></i></span>
  </span>
  {extra}
</div>'''


def gauge(scene):
    if "power" not in scene:
        return ''
    power = scene["power"]
    timing = scene["sport"] == "hoops"
    good = scene.get("good", (0, 0))
    ideal = scene.get("ideal", (0, 0))
    label = "תזמון שחרור הזריקה" if timing else "עוצמת בעיטה"
    angle = scene["angle"]
    aim_label = "כיוון אל הסל" if timing else "כיוון הבעיטה"
    aim_label += ", באלכסון ימינה למעלה" if angle > 0 else ", באלכסון שמאלה למעלה"
    zones = ''
    arcs = ''
    if timing:
        for name, endpoints in (("good", good), ("ideal", ideal)):
            start, end = endpoints
            zones += f'<i class="sh-zone sh-zone-{name}" style="--sh-start:{start}%;--sh-span:{end - start}%"></i>'
            segments = [(tick, min(tick + 1.5, end)) for tick in range(start, end, 4)] if name == "good" else [(start, end)]
            for low, high in segments:
                arcs += (f'<circle class="sh-arc-{name}" cx="30" cy="30" r="21" pathLength="100" '
                         f'style="--sh-arc-length:{high - low};--sh-arc-start:{-low}"/>')
    value_text = ' aria-valuetext="בתוך חלון השחרור המדויק"' if timing else ''
    return f'''<div class="sh-gauge" data-box="gauge" data-kind="{'timing' if timing else 'power'}">
  <span class="sh-aim" role="img" aria-label="{aim_label}" style="--sh-angle:{angle}deg">
    {icon('aim', 'sh-icon sh-reticle')}{icon('vector', 'sh-icon sh-vector')}
  </span>
  <span class="sh-gauge-meter" role="meter" aria-label="{label}" aria-valuemin="0" aria-valuemax="100"
        aria-valuenow="{power}"{value_text} style="--sh-value:{power}%">
    <span class="sh-linear" aria-hidden="true"><i class="sh-track"></i>{zones}<i class="sh-marker"></i></span>
    <svg class="sh-ring" viewBox="0 0 60 60" aria-hidden="true" focusable="false">
      <circle class="sh-arc-edge" cx="30" cy="30" r="21"/>
      <circle class="sh-arc-track" cx="30" cy="30" r="21"/>
      <circle class="sh-arc-fill" cx="30" cy="30" r="21" pathLength="100" style="--sh-arc-length:{power}"/>
      {arcs}
      <path class="sh-arc-marker" d="m30 4 5 5-5 5-5-5z" style="--sh-ring-angle:{power * 3.6:.1f}deg"/>
    </svg>
  </span>
</div>'''


def stage(direction, state, scene):
    sport = scene["sport"]
    auxiliary = ''
    if sport == "hoops":
        auxiliary = button("timeout", "timeout", "פסק זמן")
    elif stage_state := scene.get("stage"):
        level, progress, target = stage_state
        auxiliary = (f'<div class="sh-objective" data-box="objective" role="group" '
                     f'aria-label="שלב {level}, יעד {progress} מתוך {target}">'
                     f'{icon("flag")}<bdi dir="ltr">{level}</bdi><span aria-hidden="true"></span>'
                     f'{icon("aim")}<bdi dir="ltr">{progress}/{target}</bdi></div>')
    controls = scene["controls"]
    primary, secondary, utility = controls[:3]
    actions = [
        button("primary", *primary, held=scene.get("held", False)),
        button("secondary", *secondary),
        button("sprint", "lock" if scene.get("locked") else "bolt",
               "ספרינט לא זמין" if scene.get("locked") else "ספרינט", locked=scene.get("locked", False)),
        button("utility", *utility),
    ]
    if len(controls) == 4:
        actions.append(button("extra", *controls[3]))
    return f'''<div class="sh-scene" data-scene="{state}">
  <div class="sh-hud" data-sport="{sport}" data-direction="{direction}" dir="rtl"
       role="group" aria-label="{scene["title"]}">
    {button("pause", "pause", "השהיה")}
    {scoreboard(scene)}
    {auxiliary}
    {status(scene)}
    {gauge(scene)}
    {button("joystick", "stick", "תנועה, ג׳ויסטיק")}
    <div class="sh-actions" role="group" aria-label="פעולות">{''.join(actions)}</div>
  </div>
</div>'''


def render():
    sprite = (ROOT / "art/icons.svg").read_text()
    sprite = sprite.replace('<svg xmlns=', '<svg width="0" height="0" class="gallery-sprite" aria-hidden="true" xmlns=', 1)
    choices = '\n'.join(f'<label><input type="radio" id="{key}" name="scene" value="{key}"'
                        f'{" checked" if i == 0 else ""}><span>{icon(scene["sport"])}{scene["title"]}</span></label>'
                        for i, (key, scene) in enumerate(SCENES.items()))
    cards = []
    for key, (name, description) in DIRECTIONS.items():
        badge = '<span class="direction-choice">מומלץ</span>' if key == "arena" else ''
        demos = '\n'.join(stage(key, state, scene) for state, scene in SCENES.items())
        cards.append(f'''<article class="direction" aria-labelledby="direction-{key}">
  <div class="direction-head">
    <div><h2 id="direction-{key}">{name}</h2><p>{description}</p></div>{badge}
  </div>
  {demos}
</article>''')
    template = (ROOT / "tools/preview-template.html").read_text()
    filled = (template.replace("{{SPRITE}}", sprite).replace("{{CHOICES}}", choices)
              .replace("{{DIRECTIONS}}", '\n'.join(cards)))
    return '\n'.join(line.rstrip() for line in filled.splitlines()) + '\n'


if __name__ == "__main__":
    import sys

    target = ROOT / "preview.html"
    output = render()
    if "--check" in sys.argv:
        if target.read_text() != output:
            raise SystemExit("preview.html differs from generated output")
    else:
        target.write_text(output)
