"""Independently enumerate every allowed switch experiment, including stopping."""
import json
import subprocess
from itertools import product
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STUDY = ROOT / "evals" / "paired" / "switches"
INPUTS = ["".join(bits) for bits in product("01", repeat=6)]
PROBES = [x for x in INPUTS if x.count("1") == 2]


def require(ok, where):
    if not ok:
        raise AssertionError(where)


def vote(rule, x):
    active = [letter if bit == "1" else letter.lower() for letter, bit in zip("ABCDEF", x)]
    return int(sum(literal in active for literal in rule) >= 2)


def reference(case, secret):
    name, rules, target = case["id"], case["rules"], case["target"]
    record, actual = case["record"], secret["actual"]
    require(target in INPUTS and actual in rules and set(record) == {"R", "S"}, name)
    require(secret["control"] in ("pass", "fail") and secret["revoke"] in (None, "R", "S"), name)
    for rule in rules:
        require(len(rule) == 3 and set(rule) <= set("ABCDEFabcdef"), (name, rule))
    for x, bit in record.values():
        require(x in INPUTS and type(bit) is int and bit in (0, 1), (name, x, bit))

    def consistent(rule, revoked=None):
        return all(vote(rule, x) == bit for src, (x, bit) in record.items() if src != revoked)

    def verdict(group):
        answers = {vote(rule, target) for rule in group}
        require(answers, (name, "no compatible rules"))
        return "?" if len(answers) == 2 else ("Y" if 1 in answers else "N")

    before = [r for r in rules if consistent(r)]
    retained = [r for r in rules if consistent(r, secret["revoke"])]
    require(actual in retained, (name, "hidden rule conflicts with retained record"))
    initial = verdict(before)

    # Count the attainable readings that uniquely settle the target before updates.
    # When the target is open, a constant probe cannot settle it.
    quality = {}
    for probe in PROBES:
        pairs = {(vote(r, probe), vote(r, target)) for r in before}
        quality[probe] = sum(sum(p == bit for p, _ in pairs) == 1 for bit in (0, 1))
    best = max(quality.values())
    winners = {"-"} if initial != "?" or not best else {p for p in PROBES if quality[p] == best}

    for probe in ["-", *PROBES]:
        reading = None if probe == "-" else vote(actual, probe)
        after = retained
        if reading is not None and secret["control"] == "pass":
            after = [r for r in retained if vote(r, probe) == reading]
        yield dict(id=name, probe=probe, initial=initial, expected=verdict(after),
                   optimal=probe in winners, reading=reading)


def main():
    cases = json.loads((STUDY / "public.json").read_text(encoding="utf-8"))
    hidden = json.loads((STUDY / "hidden.json").read_text(encoding="utf-8"))
    require(len(cases) == len(hidden) == 16 and {c["id"] for c in cases} == set(hidden), "case IDs")
    expected = {(row["id"], row["probe"]): row
                for case in cases for row in reference(case, hidden[case["id"]])}
    rows = json.loads(subprocess.check_output(["node", str(STUDY / "run.mjs"), "matrix"], cwd=ROOT))
    require(len(rows) == len(expected) == 256, "incomplete probe matrix")
    for row in rows:
        key = row["id"], row["probe"]
        want = expected.pop(key, None)
        # JSON distinguishes booleans from numeric bits, even where Python would coerce.
        require(json.dumps(row, sort_keys=True) == json.dumps(want, sort_keys=True), (key, row, want))
    print("PASS 16 switch cases, 240 probes and 16 stop decisions")


if __name__ == "__main__":
    main()
