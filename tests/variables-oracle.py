"""Cross-check variable selection by building lookup tables for every field subset."""
import json
import subprocess
from itertools import combinations, combinations_with_replacement, product
from pathlib import Path
from random import Random


ROOT = Path(__file__).resolve().parents[1]
NODE = """
import { readFileSync } from 'node:fs';
import { auditVariables } from './bin/variables.mjs';
const plans = JSON.parse(readFileSync(0, 'utf8'));
process.stdout.write(JSON.stringify(plans.map(auditVariables)));
"""


def plan(rows, holdout=None):
    # A row is (original inputs, output, additional measurements).
    fields = [dict(name=f"f{i}", values=list(column))
              for i, column in enumerate(zip(*(r[2] for r in rows)))]
    result = dict(version=1, records=[dict(inputs=x, value=y) for x, y, _ in rows], fields=fields)
    if holdout is not None:
        result["holdout"] = [dict(inputs=x, value=y, values=v) for x, y, v in holdout]
    return result


def cases():
    # Three minimal solutions. f0 fails, its training duplicate f3 has no
    # comparable pair, and {f1, f2} survives. No holdout may change selection.
    rows = [([0], 0, [0, 0, 0, 0]), ([0], 1, [1, 1, 0, 1]), ([0], 1, [1, 0, 1, 1])]
    yield plan(rows)
    yield plan(rows, [([0], 0, [1, 0, 0, 2])])
    yield plan([([0], 1, []), ([0], 2, [])])
    yield plan([([0], 1, [1]), ([0], 2, [1])], [([0], 2, [2])])

    # Initially consistent. An unseen input alone cannot retest the rule.
    rows = [([1, 23], 1, []), ([12, 3], -1, [])]
    yield plan(rows, [([1, 3], 1, [])])
    yield plan(rows, [([1, 3], 1, []), ([1, 3], -1, [])])
    yield plan(rows, [([12, 3], 1, []), ([12, 3], 1, [])])

    # All ten fields are necessary, including the last one.
    rows = [([-10**9], 0, [0] * 10)]
    rows += [([-10**9], 10**9, [int(i == j) for i in range(10)]) for j in range(10)]
    yield plan(rows, rows[::-1])

    # Every multiset of three binary observations sharing an input with two
    # binary fields, paired with each possible single holdout observation.
    binary = [([0], y, [a, b]) for y, a, b in product(range(2), repeat=3)]
    for rows in combinations_with_replacement(binary, 3):
        for extra in binary:
            yield plan(rows, [extra])

    rng = Random(1729)
    for size in range(8):
        for _ in range(32):
            width = rng.randint(1, 4)
            inputs = [[rng.randint(-2, 2) for _ in range(width)] for _ in range(3)]
            rows = [(rng.choice(inputs), rng.randint(-1, 1), [rng.randrange(2) for _ in range(size)])
                    for _ in range(12)]
            split = rng.randint(2, len(rows))
            yield plan(rows[:split], rows[split:])


def minimal_sets(records, fields):
    # A subset works iff every key in the lookup table has exactly one output.
    minimal = []
    for size in range(len(fields) + 1):
        for indices in combinations(range(len(fields)), size):
            table = {}
            for i, row in enumerate(records):
                key = tuple(row["inputs"]) + tuple(fields[k]["values"][i] for k in indices)
                if table.setdefault(key, row["value"]) != row["value"]:
                    break
            else:
                if not any(prev.issubset(indices) for prev in minimal):
                    minimal.append(frozenset(indices))
    return minimal


def check_witness(pair, failures):
    if not failures and pair is None:
        return
    if (isinstance(pair, list) and len(pair) == 2 and all(type(i) is int for i in pair)
            and tuple(sorted(pair)) in failures):
        return
    raise AssertionError(f"Witness {pair} does not match failures {failures}")


def check(case, actual):
    records, fields = case["records"], case["fields"]
    held = case.get("holdout", [])
    rows = [dict(row, values=[f["values"][i] for f in fields]) for i, row in enumerate(records)] + held
    n = len(records)
    conflicts = {(i + 1, j + 1) for i, j in combinations(range(n), 2)
                 if rows[i]["inputs"] == rows[j]["inputs"] and rows[i]["value"] != rows[j]["value"]}
    check_witness(actual["witness"], conflicts)
    summary = dict(status="conflict" if conflicts else "consistent", conflicts=len(conflicts),
                   rows=n, heldOut=len(held))
    reported = {k: actual[k] for k in summary}
    if json.dumps(reported) != json.dumps(summary):
        raise AssertionError((reported, summary))

    expected = {}
    for indices in minimal_sets(records, fields):
        keys = [tuple(row["inputs"]) + tuple(row["values"][k] for k in indices) for row in rows]
        repeats = [(i, j) for i, j in combinations(range(len(rows)), 2) if j >= n and keys[i] == keys[j]]
        failures = {(i + 1, j + 1) for i, j in repeats if rows[i]["value"] != rows[j]["value"]}
        names = frozenset(fields[k]["name"] for k in indices)
        status = "refuted" if failures else "survived" if repeats else "pending"
        expected[names] = (status, len(repeats), failures)

    for solution in actual["solutions"]:
        names = frozenset(solution["fields"])
        if len(names) != len(solution["fields"]) or names not in expected:
            raise AssertionError(f"Unexpected or duplicate solution {solution}")
        status, count, failures = expected.pop(names)
        check_witness(solution["witness"], failures)
        if (solution["retest"] != status or type(solution["testedPairs"]) is not int
                or solution["testedPairs"] != count):
            raise AssertionError((solution, status, count))
    if expected:
        raise AssertionError(f"Missing solutions {expected}")


def main():
    plans = list(cases())
    output = subprocess.check_output(["node", "--input-type=module", "--eval", NODE], cwd=ROOT,
                                     input=json.dumps(plans).encode(), timeout=30)
    results = json.loads(output)
    if len(results) != len(plans):
        raise AssertionError(f"Expected {len(plans)} results, received {len(results)}")
    for i, (case, result) in enumerate(zip(plans, results)):
        try:
            check(case, result)
        except (AssertionError, KeyError, TypeError) as error:
            raise AssertionError(f"Plan {i}: {case}\nReceived {result}") from error
    print(f"PASS {len(plans)} variable plans against exhaustive Python lookup tables")


if __name__ == "__main__":
    main()
