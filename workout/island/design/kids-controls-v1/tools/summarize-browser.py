"""Reduce the Chromium traces and check the paired touch regression."""
import json
from math import atan2, degrees, hypot
from pathlib import Path
from statistics import median
import sys


def first(rows, kind):
    return next(row for row in rows if row["type"] == kind)


def events(rows, kind):
    return [row for row in rows if row["type"] == kind]


def frame_at(rows, n):
    return next(row for row in events(rows, "frame") if row["render"] == n)


def move(row):
    vector = row.get("move") or {}
    return hypot(vector.get("x") or 0, vector.get("z") or 0)


def shot_kind(game):
    return "game:release" if game == "hoops" else "game:shot"


def delay(start, end, frame):
    return {"ms": round(end["time"] - start["time"], 2), "frames": frame - start["render"]}


def latency(rows, game):
    down, up = first(rows, "pointerdown"), first(rows, "pointerup")
    sampled = next(row for row in events(rows, "sample") if row["charge"])
    start = first(rows, "game:shotStart") if game == "hoops" else next(row for row in events(rows, "frame") if row["charge"])
    end = first(rows, shot_kind(game))
    add = int(game == "hoops")
    return {
        "downToSample": delay(down, sampled, sampled["render"] + 1),
        "downToAction": delay(down, start, start["render"] + add),
        "upToLaunch": delay(up, end, end["render"] + add),
    }


def spread(data):
    def compact(values):
        return [min(values), median(values), max(values)]
    return {key: {metric: compact([row[key][metric] for row in data]) for metric in ("ms", "frames")}
            for key in data[0]}


def is_drag(rows, game):
    return any(row.get("aim") and (game == "hoops" or row["aim"].get("manual"))
               for row in events(rows, "sample"))


def steering(rows, game):
    if game == "hoops":
        drive = first(rows, "drive")
        sample = next(row for row in events(rows, "sample") if row["runtime"] == drive["runtime"])
        a, b = sample["move"], drive
        offset = atan2(a["x"] * b["z"] - a["z"] * b["x"], a["x"] * b["x"] + a["z"] * b["z"])
        return round(degrees(offset), 2)
    shot = first(rows, "game:shot")
    ball = frame_at(rows, shot["render"])["ball"]
    return round(degrees(atan2(ball["vz"], ball["vx"])), 2)


def check_run(label, evidence):
    game, age = label.split("/")
    assisted = age == "7"
    geometry, trials = evidence["geometry"], evidence["trials"]
    assert not evidence["errors"], label
    assert geometry["viewport"] == [844, 390] and geometry["touch"] == 5, label
    assert geometry["wasm"] == "undefined" and geometry["drawCalls"] > 0 and geometry["models"] > 0, label
    assert geometry["visibleText"] == 0, label
    assert (geometry["cue"]["content"] == '""' and geometry["cue"]["pointerEvents"] == "none") == assisted, label
    for key in ["primary", "secondary", "sprint", "trick"]:
        assert geometry["hits"][key], (label, key)
    def assert_touch(rows):
        for row in rows:
            if row["type"].startswith("pointer"):
                assert row["trusted"] and row["device"] == "touch", (label, row)
    delays = {}
    for clock in ("fixed", "real"):
        for rows in trials[clock]:
            assert_touch(rows)
            assert len(events(rows, shot_kind(game))) == 1, (label, clock)
        delays[clock] = spread([latency(rows, game) for rows in trials[clock]])
    fixed = delays["fixed"]
    assert fixed["downToAction"]["frames"] == [1, 1, 1], (label, fixed)
    assert fixed["upToLaunch"]["frames"] == [1, 1, 1], (label, fixed)
    regular = trials["movement"]["movement"]
    pm = first(regular, "pointermove")
    sample = next(row for row in events(regular, "sample") if move(row) > 0.05)
    assert sample["time"] >= pm["time"], label
    moved = next(row for row in events(regular, "frame")
                 if row["time"] >= pm["time"] and hypot(row["player"]["vx"], row["player"]["vz"]) > 0.01)
    limits = {
        "movementSample": delay(pm, sample, sample["render"] + 1),
        "movementStarts": delay(pm, moved, moved["render"]),
        "edgeMove": round(max(map(move, events(trials["movement"]["edge"], "sample"))), 4),
        "thumbRest": max(map(move, events(trials["movement"]["thumb_rest"], "sample"))) > .05,
    }
    assert (limits["edgeMove"] == 0) == assisted, (label, limits)
    assert limits["thumbRest"] == (game == "soccer" or assisted), (label, limits)
    cross = {}
    for scenario, rows in trials["multi"].items():
        assert_touch(rows)
        downs = events(rows, "pointerdown")
        assert len(downs) == 2 and downs[0]["pointer"] != downs[1]["pointer"], label
        action = len(events(rows, shot_kind(game)))
        assert action == int(scenario in ("two_fingers", "stick_first")), (label, scenario, action)
        first_end = first(rows, "pointercancel" if scenario == "platform_cancel" else "pointerup")
        assert first_end["pointer"] == downs[int(scenario not in ("stick_first", "platform_cancel"))]["pointer"], (label, scenario)
        marker = events(rows, "pointermove")[-1] if scenario == "outside" else first_end
        next_samples = [row for row in events(rows, "sample") if row["time"] > marker["time"]]
        still_moving = any(move(row) > .05 for row in next_samples)
        expected = scenario == "two_fingers" or scenario == "outside" and (game == "hoops" or assisted)
        assert still_moving == expected, (label, scenario, still_moving)
        cross[scenario] = {"shots": action, "retainsStick": still_moving}
    options = [int(px) for px, rows in trials["drag"].items() if is_drag(rows, game)]
    min_drag = min(options)
    assert min_drag == (16 if assisted else 24), (label, min_drag)
    buffer_kind = "game:passStart" if game == "hoops" else "game:shot"
    buffered = [int(steps) for steps, rows in trials["buffer"].items() if events(rows, buffer_kind)]
    expected = ([6, 11] if assisted else [6]) if game == "hoops" else ([10, 16] if assisted else [10])
    assert buffered == expected, (label, buffered)
    extra = bool(events(trials["extra"], shot_kind(game)))
    assert extra == assisted, (label, extra)
    aim = [steering(rows, game) for rows in trials["aim"]]
    return {"latency": delays, "movement": limits, "multi": cross, "drag": min_drag,
            "buffer": buffered, "extra": extra, "aim": aim}


def main():
    source = json.loads(Path(sys.argv[1]).read_text())
    assert not any(source["transport"][key] for key in ("denied", "missing", "errors")), source["transport"]
    results = {label: check_run(label, run) for label, run in source["runs"].items()}
    for game in ("hoops", "soccer"):
        base, aided, old = [results[f"{game}/{age}"] for age in ("base", "7", "12")]
        for key in ("movement", "multi", "drag", "buffer", "extra", "aim"):
            assert base[key] == old[key], (game, key)
        assert base["latency"]["fixed"] == old["latency"]["fixed"], game
        if game == "hoops":
            assert base["aim"] == [0, 0] and 5 <= abs(aided["aim"][0]) <= 8.01 and aided["aim"][1] == 0, aided
        else:
            assert 0 < aided["aim"][0] < base["aim"][0] and base["aim"][0] - aided["aim"][0] <= 13.01, aided
            assert base["aim"][1] == aided["aim"][1], aided
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
