"""Seeded puzzle models. Geometry is represented without palette information."""
from collections import Counter, deque
import json
from random import Random

from config import AGES, KINDS

EXPLANATIONS = {
    "maze": "אפשר להגיע רק לסימון הזה בלי לעבור דרך קיר.",
    "shadow": "רק הצל הזה זהה למתאר של הצורה.",
    "symmetry": "במראה כל משבצת נשארת באותה שורה ובאותו מרחק מהציר.",
}


def parent_explanation(kind, model, answer):
    if kind == "sequence":
        period = len({value for value in model["row"] if value is not None})
        return f"הרצף חוזר כל {period} צורות."
    if kind == "pattern":
        cells = model["cells"]
        size = model["size"]
        moves_left = all(value is None or value == cells[(i + i // size) % size]
                         for i, value in enumerate(cells))
        direction = "שמאלה" if moves_left else "ימינה"
        return f"בכל שורה הצורות זזות משבצת אחת {direction}."
    if kind == "odd":
        features = ("קו המתאר", "הסימן הפנימי", "מספר הנקודות מתחת לצורה")
        for feature, value, col in zip(features, answer, zip(*model["items"])):
            if Counter(col)[value] == 1:
                return f"רק בפריט הזה {feature} שונה מכל האחרים."
    if kind == "count":
        return f"יש {answer} צורות זהות לצורת הדוגמה."
    if kind == "order":
        names = ("השמאלי", "האמצעי", "הימני")
        source, destination = model["arrows"][-1]
        return f"החלק העליון עובר מהעמוד {names[source]} לעמוד {names[destination]}."
    return EXPLANATIONS[kind]


def token_choices(correct, rng, motif, age):
    visible = [value for value in motif if value != correct]
    rng.shuffle(visible)
    near = [value for value in range(8 if age < 9 else 32) if value != correct and value not in motif]
    rng.shuffle(near)
    if age >= 9:
        near.sort(key=lambda value: value % 8 != correct % 8)
    return (visible[:2] + near)[:3]


def sequence(age, rng):
    period = 2 + (age - 7) // 2
    if age < 9:
        motif = rng.sample(range(8), period)
    else:
        shapes = rng.sample(range(8), 2)
        motif = rng.sample([shape + mark * 8 for shape in shapes for mark in range(4)], period)
    row = [motif[i % period] for i in range(period * 2 + 1 + (age == 12))]
    blank = len(row) - 1 if age < 10 else rng.randrange(period, len(row) - 1)
    correct, row[blank] = row[blank], None
    return {"row": row}, correct, token_choices(correct, rng, motif, age)


def pattern(age, rng):
    size = 3 + (age - 7) // 2
    pool = range(8) if age <= 8 else range(32)
    if age >= 11:
        shapes = rng.sample(range(8), 3)
        pool = [s + m * 8 for s in shapes for m in range(4)]
    first = rng.sample(list(pool), size)
    step = rng.choice([-1, 1]) if age >= 9 else 1
    cells = [first[(x + step * y) % size] for y in range(size) for x in range(size)]
    blank = rng.randrange(size, len(cells)) if age >= 8 else len(cells) - 1
    correct, cells[blank] = cells[blank], None
    return {"size": size, "cells": cells}, correct, token_choices(correct, rng, first, age)


def odd(age, rng):
    size = 4 + (age - 7) // 2
    dimension = 0 if age == 7 else rng.randrange(2 if age < 10 else 3)
    singles = [rng.sample(range(limit), 2) for limit in (8, 4, 4)]
    while True:
        columns = []
        for i, values in enumerate(singles):
            if i == dimension:
                columns.append([values[1]] + [values[0]] * (size - 1))
            else:
                sequence = [values[0]] * (size // 2) + [values[1]] * (size - size // 2)
                rng.shuffle(sequence)
                columns.append(sequence)
        items = [list(row) for row in zip(*columns)]
        correct = items[0]
        others = [list(value) for value in sorted(set(map(tuple, items[1:])))]
        if len(others) >= 3:
            rng.shuffle(items)
            return {"items": items}, correct, rng.sample(others, 3)


def neighbors(cell, cols, rows):
    x, y = cell % cols, cell // cols
    if x:
        yield cell - 1
    if x < cols - 1:
        yield cell + 1
    if y:
        yield cell - cols
    if y < rows - 1:
        yield cell + cols


def maze(age, rng):
    cols, rows = 5 + (age - 7) // 2, 4 + (age - 6) // 2
    while True:
        start = rng.randrange(cols)
        terminals = rng.sample(range(cols * (rows - 1), cols * rows), 4)
        correct = rng.randrange(4)
        # Keep endpoints at the ends of corridors by adding them as leaves.
        visited, stack, edges = {start}, [start], []
        parent = {}
        while stack:
            cell = stack[-1]
            destinations = [n for n in neighbors(cell, cols, rows)
                            if n not in visited and n not in terminals]
            if not destinations:
                stack.pop()
                continue
            nxt = rng.choice(destinations)
            visited.add(nxt)
            stack.append(nxt)
            parent[nxt] = cell
            edges.append((cell, nxt))
        for end in terminals:
            parent[end] = end - cols
            edges.append((end - cols, end))
        trunk, cell = set(), terminals[correct]
        while cell != start:
            trunk.add(cell)
            cell = parent[cell]
        distance = len(trunk)
        if not 5 + 2 * (age - 7) <= distance <= 14 + 3 * (age - 7):
            continue

        # Break each wrong route outside the goal route. Every endpoint
        # keeps its entry corridor, including the three unreachable endpoints.
        cuts = set()
        for index, end in enumerate(terminals):
            if index == correct:
                continue
            upstream = parent[end]
            branch = []
            while upstream != start and upstream not in trunk:
                branch.append(upstream)
                upstream = parent[upstream]
            if not branch:
                break
            cuts.add(rng.choice(branch[:1 + (age - 7) // 2]))
        else:
            links = [sorted([a, b]) for a, b in edges if b not in cuts]
            return {"cols": cols, "rows": rows, "start": start, "terminals": terminals,
                    "marks": rng.sample(range(8), 4), "links": sorted(links)}, correct, [
                        i for i in range(4) if i != correct
                    ]


def shift(cells):
    left = min(x for x, _ in cells)
    top = min(y for _, y in cells)
    return tuple(sorted((x - left, y - top) for x, y in cells))


def rim(cells):
    return {(x + dx, y + dy) for x, y in cells
            for dx, dy in ((1, 0), (0, 1), (-1, 0), (0, -1))} - set(cells)


def connected(cells):
    todo = deque([min(cells)])
    seen = set(todo)
    while todo:
        a = todo.popleft()
        for b in rim([a]) & cells - seen:
            seen.add(b)
            todo.append(b)
    return seen == cells


def bounds(cells):
    return max(x for x, _ in cells), max(y for _, y in cells)


def shadow(age, rng):
    while True:
        count = age - 3 + rng.randrange(2)
        cells = {(0, 0)}
        while len(cells) < count:
            cells.add(rng.choice(sorted(rim(cells))))
        actual = shift(cells)
        width, height = bounds(actual)
        if min(width, height) == 0 or max(width, height) > 5:
            continue
        choices = set()
        for remove in sorted(cells):
            partial = cells - {remove}
            for add in rim(partial) - cells:
                candidate = partial | {add}
                if connected(candidate):
                    choices.add(shift(candidate))
        choices.discard(actual)
        choices = [value for value in sorted(choices) if max(bounds(value)) <= 5]
        if age >= 10:
            choices = [value for value in choices if bounds(value) == (width, height)]
        if len(choices) >= 3:
            actual = [list(point) for point in actual]
            distractors = [[list(point) for point in shape] for shape in rng.sample(choices, 3)]
            return {"cells": actual}, actual, distractors


def count(age, rng):
    target = rng.randrange(8 if age < 10 else 32)
    distractors = [s for s in range(8) if s != target % 8]
    if age >= 10:
        distractors = [target % 8 + m * 8 for m in range(4) if target % 8 + m * 8 != target]
    number = rng.randrange(3 + age - 7, 7 + age - 7)
    clutter = rng.randrange(3 + age - 7, 6 + age - 7)
    group = [target] * number + [rng.choice(distractors) for _ in range(clutter)]
    indices = rng.sample(range(24), len(group))
    field = [None] * 24
    for index, value in zip(indices, group):
        field[index] = value
    steps = [-1, 1, -2] if age >= 10 else rng.sample([-2, -1, 1, 2, 3], 3)
    return {"target": target, "field": field}, number, [number + step for step in steps]


def symmetry(age, rng):
    cols, rows = 2 + (age - 7) // 2, 3 + (age - 6) // 2 + rng.randrange(2)
    tiles = rng.sample(range(rows * cols), 3 + age - 7)
    correct = sorted(index // cols * cols + cols - 1 - index % cols for index in tiles)
    candidates = []
    # Each wrong option swaps one occupied and one empty cell. The
    # hardest tasks preserve row counts, so counting tiles cannot solve them.
    for gone in correct:
        for added in range(rows * cols):
            if added not in correct and (age < 11 or gone // cols == added // cols):
                candidates.append(sorted((set(correct) - {gone}) | {added}))
    if len(candidates) < 3:
        return symmetry(age, rng)
    model = {"cols": cols, "rows": rows, "tiles": sorted(tiles), "token": rng.randrange(8)}
    return model, correct, rng.sample(candidates, 3)


def transfer(board, move):
    source, destination = move
    result = [peg.copy() for peg in board]
    result[destination].append(result[source].pop())
    return result


def moves(board):
    return [(i, j) for i, peg in enumerate(board) if peg
            for j in range(len(board)) if i != j and len(board[j]) < 4]


def order(age, rng):
    while True:
        board = [[], [], []]
        tokens = rng.sample(range(8 if age < 10 else 32), 4 + (age - 6) // 2)
        for token in tokens:
            rng.choice([peg for peg in board if len(peg) < 3]).append(token)
        frames, arrows = [board], []
        for _ in range(2):
            move = rng.choice(moves(board))
            board = transfer(board, move)
            frames.append(board)
            arrows.append(list(move))
        next_moves = moves(board)
        if len(next_moves) < 4:
            continue
        final = rng.choice(next_moves)
        other_moves = [move for move in next_moves if move != final]
        rng.shuffle(other_moves)
        if age >= 10:
            other_moves.sort(key=lambda move: move[0] != final[0] and move[1] != final[1])
        return {"frames": frames, "arrows": [*arrows, list(final)]}, transfer(board, final), [
            transfer(board, move) for move in other_moves[:3]
        ]


GENERATORS = dict(zip(KINDS, (sequence, pattern, odd, maze, shadow, count, symmetry, order)))


def prompt_key(kind, model):
    """Canonical visual prompt, excluding decorative choices that could hide duplicates."""
    if kind == "odd":
        return kind, sorted(model["items"])
    if kind == "shadow":
        shape = model["cells"]
        if len(shape) < 6:
            return kind, shape
        rotations = [shift({(sx * x, sy * y) if not transpose else (sx * y, sy * x)
                            for x, y in shape})
                     for transpose in (False, True) for sx in (-1, 1) for sy in (-1, 1)]
        return kind, min(rotations)
    if kind == "symmetry":
        return kind, {key: model[key] for key in ("cols", "rows", "tiles")}
    return kind, model


def make_bank(seed, per_age):
    seen = set()
    bank = []
    seeds = Random(seed)
    for age in AGES:
        answer_positions = {}
        for i in range(per_age):
            kind = KINDS[i % len(KINDS)]
            answer_positions.setdefault(kind, []).append((i // len(KINDS) + i + age) % 4)
        for slots in answer_positions.values():
            seeds.shuffle(slots)
        for i in range(per_age):
            kind = KINDS[i % len(KINDS)]
            rng = Random(seeds.getrandbits(64))
            for _ in range(10_000):
                model, answer, wrong = GENERATORS[kind](age, rng)
                key = json.dumps(prompt_key(kind, model), sort_keys=True)
                if key not in seen:
                    seen.add(key)
                    break
            else:
                raise ValueError(f"Ran out of distinct {kind} prompts at age {age}")
            rng.shuffle(wrong)
            slot = answer_positions[kind].pop()
            wrong.insert(slot, answer)
            identity = f"lp-{age:02d}-{i + 1:03d}"
            bank.append({
                "id": identity, "age": age, "difficulty": 1 + (age - 7) // 2, "type": kind,
                "svg": f"{identity}.svg",
                "options": [{"id": name, "value": value} for name, value in zip("abcd", wrong)],
                "answer": "abcd"[slot], "parentExplanation": parent_explanation(kind, model, answer), "model": model,
            })
    return bank
