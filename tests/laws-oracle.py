"""Recompute the saved law experiment with Python integer arithmetic and compare the full replay."""
import ast
import json
import operator
import re
import subprocess
from itertools import product
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LAB = ROOT / "evals" / "paired" / "laws"
IDS = [f"M{i:02d}" for i in range(1, 9)]
AXIS = range(1, 13)
DOMAIN = set(product(AXIS, repeat=2))
VISIBLE = set(product(range(1, 9), repeat=2))
HELD = DOMAIN - VISIBLE
OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul,
       ast.FloorDiv: operator.floordiv, ast.Mod: operator.mod}
FUNCTIONS = {"abs": (abs, 1), "min": (min, 2), "max": (max, 2)}


def require(ok, where):
    if not ok:
        raise AssertionError(where)


def same(actual, expected, where):
    # Python alone treats True and 1 as equal.
    require(json.dumps(actual, sort_keys=True) == json.dumps(expected, sort_keys=True),
            (where, actual, expected))


def table(source):
    require(isinstance(source, str) and source.isascii() and len(source) <= 120, source)
    text = " ".join(source.split())
    require(re.fullmatch(r"[xyabsmin0-9 ()+*/%,-]+", text)
            and not re.search(r"\b0[0-9xob]|, *\)", text), source)
    tree = ast.parse(text, mode="eval").body

    def value(node, x, y):
        if isinstance(node, ast.Constant) and type(node.value) is int and 0 <= node.value <= 20:
            return node.value
        if isinstance(node, ast.Name) and node.id in ("x", "y"):
            return x if node.id == "x" else y
        if isinstance(node, ast.BinOp) and type(node.op) in OPS:
            a, b = value(node.left, x, y), value(node.right, x, y)
            if isinstance(node.op, (ast.FloorDiv, ast.Mod)):
                require(b > 0, (source, x, y, "divisor"))
            result = OPS[type(node.op)](a, b)
            require(abs(result) <= 1_000_000, (source, x, y, "magnitude"))
            return result
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in FUNCTIONS:
            function, arity = FUNCTIONS[node.func.id]
            require(not node.keywords and len(node.args) == arity, source)
            return function(*(value(arg, x, y) for arg in node.args))
        raise AssertionError((source, ast.dump(node)))

    return {p: value(tree, *p) for p in DOMAIN}


def authored(task, key):
    name = task["id"]
    truth = table(key["formula"])
    same(key["grid"], [[truth[x, y] for y in AXIS] for x in AXIS], (name, "grid"))
    require(len(task["initial"]) == 5 and len(key["challenge"]) == 3, name)
    for x, y, z in task["initial"]:
        same(z, truth[x, y], (name, x, y))
    return truth


def score(task, key, truth, first, second):
    """All recorded responses must be valid and contain a final law."""
    name = task["id"]
    require(set(first) == {"id", "a", "b", "probe"} and set(second) == {"id", "law"}, name)
    initial = {(x, y) for x, y, z in task["initial"]}
    scheduled = list(map(tuple, key["challenge"]))
    probe = tuple(first["probe"])
    fresh = {probe, *scheduled}
    seen = initial | fresh
    require(len(seen) == 9 and seen <= VISIBLE and all(type(v) is int for p in seen for v in p),
            (name, "overlap or out-of-range measurement"))

    rivals = [table(first[k]) for k in ("a", "b")]
    revised = table(second["law"])
    # Compute the complete set of counterexamples before looking at which points were shown.
    misses = [{p for p in DOMAIN if rival[p] != truth[p]} for rival in rivals]
    remaining = {p for p in DOMAIN if revised[p] != truth[p]}
    fit = [m.isdisjoint(initial) for m in misses]
    failed = [ok and bool(m & fresh) for ok, m in zip(fit, misses)]
    forecasts = [r[probe] for r in rivals]
    first_exact = any(not m for m in misses)
    return dict(id=name, probe=[*probe, truth[probe]], scheduled=[[*p, truth[p]] for p in scheduled],
                firstValid=True, fit=fit, guesses=forecasts, split=all(fit) and len(set(forecasts)) == 2,
                failed=failed, bothFailed=all(failed), firstExact=first_exact,
                status="miss" if remaining else "exact", exact=not remaining, heldHits=len(HELD - remaining),
                fitsSeen=remaining.isdisjoint(seen), recovered=all(failed) and not remaining,
                regressed=first_exact and bool(remaining))


def index(records):
    rows = {r["id"]: r for r in records}
    require(len(records) == len(IDS) and set(rows) == set(IDS), "missing, repeated or unknown IDs")
    return rows


def main():
    def read(file):
        return json.loads((LAB / file).read_text(encoding="utf-8-sig"))

    tasks, keys, answers = index(read("public.json")), read("key.json"), read("answers.json")
    require(set(keys) == set(IDS) and set(answers) == {"baseline", "skill", "chat"}, "study inputs")
    truth = {i: authored(tasks[i], keys[i]) for i in IDS}
    replay = json.loads(subprocess.check_output(["node", str(LAB / "run.mjs")], cwd=ROOT))
    require(set(replay) == {"study", "skill", "chat"} and set(replay["study"]) == set(answers), "arms")
    for arm, saved in answers.items():
        first, second = index(saved["first"]), index(saved["second"])
        rows = [score(tasks[i], keys[i], truth[i], first[i], second[i]) for i in IDS]
        reported = replay["study"][arm]
        require(set(reported) == {"rows", "totals"} and len(reported["rows"]) == len(IDS), arm)
        for actual, expected in zip(reported["rows"], rows):
            same(actual, expected, (arm, expected["id"]))

        totals = {k: sum(r[k] for r in rows) for k in
                  ("heldHits", "split", "bothFailed", "firstExact", "recovered", "regressed", "fitsSeen", "exact")}
        totals.update(cases=len(rows), heldCount=len(rows) * len(HELD), checks=len(rows),
                      misses=len(rows) - totals["exact"], deferred=0, invalid=0,
                      bothFit=sum(all(r["fit"]) for r in rows))
        same(reported["totals"], totals, arm)
        require(totals["exact"] == totals["bothFit"] == 8 and totals["heldHits"] == 640, arm)
        require(totals["firstExact"] == 7 and totals["bothFailed"] == 1, (arm, "first round"))
        same([r["id"] for r in rows if r["recovered"]], ["M03"], (arm, "recovery"))
        same([r["id"] for r in rows if not r["split"]], ["M06"] if arm == "baseline" else [],
             (arm, "non-discriminating probe"))
        # All arms matched every device. Neither comparison can win on a tie.
        if arm != "baseline":
            same(replay[arm], dict(gained=[], lost=[], improved=False), arm)
    print("PASS 1,152 authored cells, 72 submitted laws over 144 inputs each, 3 arms tied")


if __name__ == "__main__":
    main()
