"""Independent checks by interval summation, triangular inversion and sets of words."""
from functools import lru_cache
from itertools import product
import json
from pathlib import Path
from random import Random
import subprocess


ROOT = Path(__file__).resolve().parents[1]
DRIVER = """
import {readFileSync} from 'node:fs';
import {expandMeasurement, predictExpansion} from './bin/expand.mjs';

const tests = JSON.parse(readFileSync(0, 'utf8'));
const results = tests.map(({plan, excluded, probes}) => {
  const report = expandMeasurement(plan, excluded);
  return {report, values: probes.map(t => predictExpansion(report.terms, t))};
});
process.stdout.write(JSON.stringify(results));
"""


@lru_cache(None)
def words(alphabet, size):
    return tuple("".join(p) for p in product(alphabet, repeat=size))


def predict(weights, trace):
    # Each interval contributes separately, even for repeated or overlapping words.
    return sum(weights.get(trace[i:j], 0) for i in range(len(trace)) for j in range(i+1, len(trace)+1))


def invert(table):
    # Subtract the contributions of all proper intervals in increasing length order.
    # No end-trimming formula is needed for the inversion.
    weights = {}
    for word in sorted(table, key=len):
        weights[word] = table[word] - predict(weights, word)
    return {t: v for t, v in weights.items() if v}


def derive(readings):
    terms = []
    for t, value in readings.items():
        if not t or not all(p in readings for p in (t[:-1], t[1:], t[1:-1])):
            continue
        a, b, c = readings[t[:-1]], readings[t[1:]], readings[t[1:-1]]
        weight = value - a - b + c
        if weight:
            terms.append(dict(pattern=t, weight=weight, readings=[value, a, b, c]))
    return terms


@lru_cache(None)
def windows(word, size):
    return frozenset(word[i:i+size] for i in range(len(word)-size+1))


def schedule(alphabet, readings, unavailable):
    # max keeps the first tied trace in the declared alphabet order.
    widths = (5, 6, 7)
    covered = [set().union(*(windows(t, n) for t in readings)) for n in widths]

    def priority(t):
        return tuple(len(windows(t, n) - seen) for n, seen in zip(widths, covered))

    trial = max((t for t in words(alphabet, 10) if t not in unavailable), key=priority)
    return trial, tuple(map(len, covered))


def test(alphabet, data, probes=(), excluded=(), count=0, target=None, controls=None):
    records = [dict(trace=t, value=y) for t, y in data.items()]
    plan = dict(version=1, alphabet=alphabet, records=records, events=[])
    readings = {"": 0, **data}
    unavailable = set(data).union(excluded)
    hidden = next(t for t in words(alphabet, 11) if all(t not in w for w in data))
    retests, history, states = 0, [], []
    for i in range(count+1):
        derivations = derive(readings)
        weights = {r["pattern"]: r["weight"] for r in derivations}
        focus = min((t for t, y in readings.items() if predict(weights, t) != y), key=len, default=None)
        trace, coverage = schedule(alphabet, readings, unavailable)
        blocked = []
        if i == 64:
            trace = None
            status = "survived" if not focus and retests >= 2 else "exhausted"
        elif focus:
            trims = (focus[1:-1], focus[:-1], focus[1:])
            missing = dict.fromkeys(t for t in trims if t not in readings)
            blocked = [t for t in missing if len(t) > 10 or t in unavailable]
            trace = next((t for t in missing if t not in blocked), None)
            status, purpose = ("open" if trace else "blocked"), "isolate"
        else:
            status = "survived" if retests >= 2 else "pending"
            purpose = "retest" if coverage[0] == 32 else "survey"
        states.append(status)
        suggestion = dict(trace=trace, purpose=purpose, prediction=predict(weights, trace)) if trace else None
        if i == count:
            break
        if not trace:
            raise AssertionError((plan, i, status))
        control = (controls or {}).get(i, "pass")
        used = control == "pass"
        value = predict(target, trace) if used else None if control == "unknown" else -(10**9)
        event = dict(trace=trace, control=control, value=value)
        unavailable.add(trace)
        plan["events"].append(event)
        history.append(dict(**suggestion, control=control, value=value, used=used))
        if used:
            readings[trace] = value
            retests = retests+1 if purpose == "retest" and value == suggestion["prediction"] else 0

    y = predict(weights, hidden)
    expected = dict(phase="expansion", status=status, conflict=None, focus=focus, blocked=blocked,
                    derivations=derivations, history=history, retests=retests,
                    next=suggestion, terms=[dict(pattern=t, weight=w) for t, w in weights.items()],
                    coverage=dict(five=coverage[0], six=coverage[1]),
                    boundary=None if focus else dict(pattern=hidden, prediction=y, rival=y+1))
    return (dict(plan=plan, probes=probes, excluded=excluded), expected,
            [predict(weights, t) for t in probes], states, coverage)


def tables():
    rng = Random(1746)
    for alphabet in ("AB", "ZA"):
        basis = [t for n in range(1, 6) for t in words(alphabet, n)]
        entries = []
        if alphabet == "AB":
            # Indicator tables span every exact table on the 62 words through width five.
            entries.extend({t: int(t == q) for t in basis} for q in basis)
        entries.extend({t: rng.randint(-999, 999) for t in basis} for _ in range(12))
        entries.append({t: (-1)**len(t)*10**9 for t in basis})
        entries.append(dict.fromkeys(basis, 0))
        x, y = alphabet
        signed = {x: -2, x*2: 5, y*3: -3, x+y+x: 7, y*5: 13}
        entries.append({t: predict(signed, t) for t in basis})
        for table in entries:
            rng.shuffle(basis)
            probes = [x*16, y*16, (x+y)*8] + rng.sample(words(alphabet, 10), 16)
            if table is entries[-1]:
                probes.extend(words(alphabet, 10))
            case = test(alphabet, {t: table[t] for t in basis}, probes)
            coefficients = {r["pattern"]: r["weight"] for r in case[1]["terms"]}
            if invert(table) != coefficients or (table is entries[-1] and coefficients != signed):
                raise AssertionError("Four readings disagreed with direct interval inversion")
            yield case


def paths():
    # Cover all five-, six- and seven-symbol contexts. A failed control consumes
    # the proposed trace without letting it contribute any windows or retests.
    sparse = {"Z": 1, "A": -1}
    failed = {0: "fail", 4: "unknown", 9: "fail", 12: "unknown", 57: "fail"}
    for count in (1, 9, 10, 13, 63, 64):
        case = test("ZA", sparse, count=count, target=sparse, controls=failed)
        if count == 63 and case[-1] != (32, 64, 128):
            raise AssertionError(case[-1])
        yield case
    yield test("ZA", sparse, count=64, controls=dict.fromkeys(range(64), "fail"))
    # A failure after just one fresh match must preserve the one accepted retest.
    case = test("AB", {"A": 1, "B": 0}, count=8, target={"A": 1}, controls={7: "unknown"})
    if case[1]["retests"] != 1:
        raise AssertionError(case[1])
    yield case
    # The first model passes two retests, then an unseen word refutes it.
    for count in (9, 11, 24):
        case = test("AB", {"AB": 1, "BA": 1}, words("AB", 9), count=count,
                    target={"A": 1, "AAAAAA": 2})
        if case[3][-1] != {9: "survived", 11: "open", 24: "survived"}[count]:
            raise AssertionError(case[3])
        yield case
    yield test("AB", {"AB": 1, "BA": 1}, excluded=["A", "B"])
    yield test("AB", {"AB": 1, "BA": 1}, count=2, controls={0: "fail", 1: "unknown"})
    yield test("AB", {"A"*16: 15, "A": 1})
    yield test("AB", {"A"*16: 16, "A": 1}, count=12, target={"A": 1})
    rng = Random(510)
    for alphabet in ("ZA", "AB"):
        for k in (2, 8, 32, 64):
            traces = rng.sample(words(alphabet, 16), k)
            yield test(alphabet, dict.fromkeys(traces, 0), count=8, target={})
    yield test("AB", {"A": 1, "B": 0}, count=12, target={"A": 1},
               excluded=["AAAAABAAAA", "AAABBAABAB"])


def main():
    complete = list(tables())
    replays = list(paths())
    cases = complete + replays
    payload = json.dumps([c[0] for c in cases]).encode()
    observed = json.loads(subprocess.check_output(
        ["node", "--input-type=module", "--eval", DRIVER], cwd=ROOT, input=payload, timeout=30))
    if len(observed) != len(cases):
        raise AssertionError("Incorrect number of reports")
    for i, ((_, expected, forecasts, _, _), result) in enumerate(zip(cases, observed)):
        for key, value in expected.items():
            actual = result["report"][key]
            if value != actual:
                raise AssertionError((i, key, value, actual))
        if result["values"] != forecasts:
            raise AssertionError(("Interval prediction mismatch", i))
    print(f"PASS expansion on {len(complete)} complete tables, {len(replays)} paths "
          f"and {sum(len(c[2]) for c in cases)} interval forecasts")


if __name__ == "__main__":
    main()
