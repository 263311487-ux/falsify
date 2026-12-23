"""Cross-check the structure search with direct enumeration and integer arithmetic."""
from collections import Counter
from functools import lru_cache
from itertools import combinations, product
import json
from pathlib import Path
import re
import subprocess


ROOT = Path(__file__).resolve().parents[1]
DRIVER = """
import {readFileSync} from 'node:fs';
import {predictStructure, structureMeasurement} from './bin/structure.mjs';

const {models, traces, cases, invalid} = JSON.parse(readFileSync(0, 'utf8'));
const predictions = models.map(m => traces.map(t => predictStructure(m, t)));
const reports = cases.map(({plan, excluded}) => structureMeasurement(plan, excluded));
const rejected = invalid.map(plan => {
  try { structureMeasurement(plan); return false; }
  catch { return true; }
});
process.stdout.write(JSON.stringify({predictions, reports, rejected}));
"""


@lru_cache(None)
def words(alphabet, lo, hi):
    return tuple("".join(xs) for n in range(lo, hi+1) for xs in product(alphabet, repeat=n))


def features(alphabet):
    for t in words(alphabet, 2, 6):
        yield "local", "window", t
    for t in words(alphabet, 2, 4):
        yield "position", "prefix", t
        yield "position", "suffix", t
    for left, right in product(words(alphabet, 1, 2), repeat=2):
        yield "position", "ends", left + "|" + right
    for kind in ("minimum", "product"):
        yield "global", kind, ""
    for x in alphabet:
        for kind in ("pairs", "halves", "ordered"):
            yield "global", kind, x
        yield "state", "toggle", x


def rules(alphabet, extra):
    yield "additive", "base", "", 0
    terms = [*features(alphabet), *(("local", "window", t) for t in extra)]
    for term in terms:
        for magnitude in range(1, 5):
            for k in (magnitude, -magnitude):
                yield (*term, k)


def amount(alphabet, kind, p, t):
    if kind == "base":
        return 0
    if kind == "window":
        return len(re.findall("(?=" + p + ")", t))  # overlapping occurrences
    if kind == "prefix":
        return int(t[:len(p)] == p)
    if kind == "suffix":
        return int(t[-len(p):] == p)
    if kind == "ends":
        return int(re.fullmatch(".*".join(p.split("|")), t) is not None)
    if kind == "minimum":
        return min(map(t.count, alphabet))
    if kind == "product":
        return sum(a != b for a, b in combinations(t, 2))
    if kind == "pairs":
        return sum(a == b == p for a, b in combinations(t, 2))
    if kind == "halves":
        return len(t.split(p)[2::2])  # one segment after every second occurrence
    if kind == "ordered":
        return sum(a != b and b == p for a, b in combinations(t, 2))
    if kind == "toggle":
        # Only runs between the first and second switches, third and fourth, etc.
        switch = alphabet.replace(p, "")
        return sum(map(len, t.split(switch)[1::2]))
    raise AssertionError(kind)


@lru_cache(maxsize=65536)
def measured(alphabet, kind, pattern, trace):
    return amount(alphabet, kind, pattern, trace)


def predict(alphabet, base, rule, trace):
    _, kind, pattern, k = rule
    return additive(alphabet, *base, trace) + k * amount(alphabet, kind, pattern, trace)


@lru_cache(None)
def additive(alphabet, x, y, t):
    return t.count(alphabet[0])*x + t.count(alphabet[1])*y


def model(alphabet, base, rule):
    family, kind, pattern, weight = rule
    return dict(alphabet=alphabet, base=base, family=family, kind=kind, pattern=pattern, weight=weight)


def label(alphabet, base, rule):
    _, kind, p, k = rule
    terms = [*zip(base, alphabet), (k, f"{kind}({p or alphabet})")]
    return "".join(f"{v:+d}*{name}" if abs(v) > 1 else ("+" if v > 0 else "-") + name
                   for v, name in terms if v) or "0"


def supplemental(alphabet, base, known):
    # Add the distinct long substrings of the shortest residual witness.
    plain = ("additive", "base", "", 0)
    misses = [t for t, y in known.items() if predict(alphabet, base, plain, t) != y]
    t = min(misses, key=len, default="")
    return list(dict.fromkeys(t[i:i+n] for n in range(7, 11) for i in range(len(t)-n+1)))


@lru_cache(None)
def column(alphabet, kind, pattern):
    return tuple(amount(alphabet, kind, pattern, t) for t in words(alphabet, 1, 10))


def select(alphabet, base, fits, seen, retests):
    traces = words(alphabet, 1, 10)
    if len(fits) == 1:
        _, kind, pattern, _ = fits[0]
        sign = -1 if retests % 2 else 1
        available = (t for t in traces if t not in seen)
        trial = max(available, key=lambda t: (sign * amount(alphabet, kind, pattern, t), len(t)))
    else:
        # Evaluate all possible probes. The score uses the sizes of whole
        # prediction groups, with no pruning or bounded bucket indices.
        columns = [[k * x for x in column(alphabet, kind, pattern)] for _, kind, pattern, k in fits]

        def score(item):
            sizes = Counter(item[1]).values()
            return max(sizes), sum(n*n for n in sizes)

        available = ((t, row) for t, row in zip(traces, zip(*columns)) if t not in seen)
        trial, row = min(available, key=score)
        if len(set(row)) == 1:
            return None
    groups = {}
    for rule in fits:
        y = predict(alphabet, base, rule, trial)
        groups.setdefault(y, []).append(rule)
    forecasts = [dict(value=y, count=len(rs), example=label(alphabet, base, rs[0]))
                 for y, rs in sorted(groups.items())]
    return dict(trace=trial, purpose="retest" if len(fits) == 1 else "distinguish",
                worst=max(map(len, groups.values())), predictions=forecasts)


def check_memory(known, memory):
    # Accept any sound witness. Enumerate all pairs of measured prefixes
    # to detect a missing witness, without relying on the JS traversal order.
    suffixes = {p: {w[len(p):] for w in known if w != p and w.startswith(p)} for p in known}
    for p, q in combinations(known, 2):
        for s in suffixes[p] & suffixes[q]:
            readings = [[known[u], known[u+s]] for u in (p, q)]
            deltas = [y-x for x, y in readings]
            if deltas[0] == deltas[1]:
                continue
            if memory is None:
                raise AssertionError(("missing state separation", p, q, s, readings))
            if memory in (dict(prefixes=[p, q], suffix=s, readings=readings, deltas=deltas),
                          dict(prefixes=[q, p], suffix=s, readings=readings[::-1], deltas=deltas[::-1])):
                return
    if memory is not None:
        raise AssertionError(("invalid state separation", memory))


def case(alphabet, rows, target=None, steps=(), excluded=()):
    records = [dict(trace=t, value=y) for t, y in rows]
    plan = dict(version=1, alphabet=alphabet, records=records, events=[])
    conflict = next(([i+1, j+1] for j, (t, y) in enumerate(rows)
                     for i, (u, x) in enumerate(rows[:j]) if t == u and y != x), None)
    known = dict(rows)
    seen = set(known).union(excluded)
    history = []
    retests = 0
    extra = None
    base, fits = [], []
    for i in range(len(steps)+1):
        missing = [x for x in alphabet if x not in known]
        probe = None
        if conflict:
            status = "same-trace-conflict"
        elif missing:
            symbol = next((x for x in missing if x not in seen), None)
            if symbol:
                probe = dict(trace=symbol, purpose="calibrate", predictions=[])
            status = "calibrating" if probe else "blocked"
        else:
            base = [known[x] for x in alphabet]
            if extra is None:
                extra = supplemental(alphabet, base, known)
            # Refit from scratch to all accepted readings at every step.
            residuals = [(t, y-additive(alphabet, *base, t)) for t, y in known.items()]
            fits = [r for r in rules(alphabet, extra)
                    if all(r[3] * measured(alphabet, r[1], r[2], t) == delta for t, delta in residuals)]
            if fits and i < 40:
                probe = select(alphabet, base, fits, seen, retests)
            if not fits:
                status = "out-of-family"
            elif retests >= 2:
                status = "survived"
            elif probe:
                status = "pending" if len(fits) == 1 else "open"
            else:
                status = "exhausted" if i == 40 else "indistinguishable"
        if history:
            history[-1]["remaining"] = None if missing else len(fits)
        if i == len(steps):
            break
        if not probe:
            raise AssertionError(("no test available", plan, status))
        t = probe["trace"]
        seen.add(t)
        control = steps[i]
        used = control == "pass"
        if used:
            y = target(t)
            known[t] = y
            retests = retests+1 if len(fits) == 1 and predict(alphabet, base, fits[0], t) == y else 0
        else:
            y = None if control == "unknown" else (-10**12 if len(t) == 1 else -10**14)
        event = dict(trace=t, value=y, control=control)
        history.append(dict(probe, **event, used=used))
        plan["events"].append(event)

    families = dict.fromkeys(("additive", "local", "position", "global", "state"), 0)
    examples = {}
    for r in fits:
        families[r[0]] += 1
        examples.setdefault(r[0], model(alphabet, base, r))
    expected = dict(phase="structure", status=status, next=probe, missing=missing, conflict=conflict,
                    history=history, count=len(fits), families=families, examples=examples,
                    model=model(alphabet, base, fits[0]) if len(fits) == 1 else None,
                    retests=retests, added=extra or [])
    return dict(plan=plan, excluded=excluded), expected, {} if conflict else known


def experiments():
    # With only two calibrated letters every coefficient is possible.
    yield case("AB", [("A", 1), ("B", 0)])
    yield case("AB", [("A", 1), ("B", 0), ("A", 1), ("A", 2)])
    yield case("AB", [("A", -10**12), ("B", 10**12), ("AA", 10**14)])
    yield case("AB", [("A", -10**12), ("B", 10**12), ("AA", -10**14)])
    yield case("AB", [("A", 0), ("B", 0), ("AA", 5)])  # outside the weight range
    yield case("AB", [("AB", 0), ("BA", 0)], excluded=["A", "B"])
    sparse = [("AB", 0), ("BA", -4)]
    yield case("AB", sparse, steps=["fail", "unknown"])
    yield case("AB", sparse, lambda t: 0, ["pass", "fail"])
    yield case("AB", sparse, lambda t: 0, ["pass", "pass", "unknown", "fail"])

    # AAAB and AAAAB have the same worst group (2). The sums of squared
    # group sizes are 10 and 8, so the second probe wins despite its length.
    tied = [("A", 0), ("B", 0), ("AA", 1)]
    yield case("AB", tied)
    yield case("AB", tied, excluded=["AAAAB"])
    for limit in (10**14, -10**14):
        yield case("AB", tied, lambda t: limit, ["pass"])
    yield case("AB", [("A", 1), ("AB", 10**14)], lambda t: 0, ["pass"])

    # State can agree when final totals differ. Equal final totals
    # can also mask a difference in increments.
    yield case("AB", [("B", 0), ("BA", 1), ("BAA", 2)], excluded=["A"])
    yield case("AB", [("A", 1), ("B", 0), ("AA", 2), ("BA", 2)])
    yield case("AB", [("BA", 1), ("BAB", 1), ("BAA", 2), ("BABA", 1)])
    yield case("AB", [("ABB", 1), ("BAB", 1), ("ABBAA", 4), ("BABAA", 3)])
    yield case("AB", [("A", 1), ("B", 0), ("AA", 2), ("BA", 2), ("BA", 1)])

    # Ten-letter features can only fire on themselves within the probe budget.
    # Cover all shorter slices and block the two remaining separating probes.
    t = "AABBAABBABA"
    shorter = list(dict.fromkeys(t[i:i+n] for n in range(1, 10) for i in range(len(t)-n+1)))
    rows = [(s, 0) for s in shorter] + [(t, -3)]
    yield case("AB", rows)
    blocked = case("AB", rows, excluded=[t[:10], t[1:]])
    if blocked[1]["status"] != "indistinguishable" or blocked[1]["count"] != 2:
        raise AssertionError(blocked[1])
    yield blocked

    # Collisions with multi-letter local corrections of widths seven to ten.
    for n in range(7, 11):
        p = "ABABABABAB"[:n]
        read = lambda s: s.count("A") - 2*amount("AB", "window", p, s)
        yield case("AB", [(s, read(s)) for s in ("A", "B", p+p[:4], p)], read, ["pass"]*3)

    # All traces up through six letters uniquely select the additive rule.
    # It survives two fresh tests, then fails on a delayed ten-letter bonus.
    # A failed control on the third probe leaves the survivor unchanged.
    dense = [(t, t.count("A")) for t in words("AB", 1, 6)]

    def delayed(t):
        return t.count("A") + int(t == "AAAAAAAABA")

    for steps, state in [([], "pending"), (["pass"]*2, "survived"),
                         (["pass"]*3, "out-of-family"), (["pass", "pass", "fail"], "survived")]:
        trial = case("AB", dense, delayed, steps)
        if trial[1]["status"] != state:
            raise AssertionError((steps, trial[1]))
        yield trial

    # Include a non-lexical alphabet and totals far beyond the per-letter bound.
    alphabet = "ZA"
    base = [10**12, -10**12]
    for rule in [("global", "pairs", "Z", 4), ("global", "halves", "A", -3),
                 ("global", "minimum", "", 2), ("global", "product", "", -4),
                 ("global", "ordered", "Z", 3), ("state", "toggle", "A", -2),
                 ("position", "prefix", "ZZA", 1), ("position", "suffix", "ZA", 4),
                 ("position", "ends", "ZA|AA", 1), ("local", "window", "ZZ", -1)]:
        read = lambda t: predict(alphabet, base, rule, t)
        data = [(t, read(t)) for t in words(alphabet, 1, 4)]
        replay = case(alphabet, data, read, ["pass", "fail", "unknown", "pass", "pass", "pass"])
        if replay[1]["status"] != "survived":
            raise AssertionError((rule, replay[1]))
        yield replay
        if rule[1] == "window":
            yield case(alphabet, data, read, ["fail"]*40)
            yield case(alphabet, [(t, read(t)) for t in ("ZZ", "AA", "ZA")], read, ["pass"]*5)


def invalid_plans(cases):
    inp, expected, _ = next(c for c in cases if c[1]["status"] == "pending")
    baseline = inp["plan"]
    chosen = expected["next"]["trace"]
    uncalibrated = dict(baseline, records=[dict(trace=t, value=0) for t in ("AB", "BA")])
    for trace, limit, plan in [("A", 10**12, uncalibrated), (chosen, 10**14, baseline)]:
        for y in (-limit-1, limit+1, 0.5):
            yield dict(plan, records=plan["records"] + [dict(trace=trace, value=y)])
            for control in ("pass", "fail", "unknown"):
                yield dict(plan, events=[dict(trace=trace, control=control, value=y)])
    for event in [dict(trace=chosen, control="pass", value=None),
                  dict(trace="B", control="pass", value=0),
                  dict(trace=chosen, control="other", value=1)]:
        yield dict(baseline, events=[event])


def main():
    alphabet = "AB"
    base = [-7, 11]
    extra = ["ABABABABAB"[:n] for n in range(7, 11)]
    all_rules = list(rules(alphabet, extra))
    models = [model(alphabet, base, r) for r in all_rules]
    traces = ["", *words(alphabet, 1, 6), "A"*16, "B"*16, "AB"*8, "BA"*8, "AABABBAABAA"]
    cases = list(experiments())
    invalid = list(invalid_plans(cases))
    payload = dict(models=models, traces=traces, cases=[c[0] for c in cases], invalid=invalid)
    result = json.loads(subprocess.check_output(
        ["node", "--input-type=module", "--eval", DRIVER], input=json.dumps(payload).encode(),
        cwd=ROOT, timeout=30))
    if len(result["predictions"]) != len(models) or len(result["reports"]) != len(cases):
        raise AssertionError("Missing model or report")
    for r, ys in zip(all_rules, result["predictions"]):
        expected = [predict(alphabet, base, r, t) for t in traces]
        if ys != expected:
            raise AssertionError((r, ys, expected))
    for i, ((_, expected, known), actual) in enumerate(zip(cases, result["reports"])):
        check_memory(known, actual["memory"])
        for key, value in expected.items():
            if json.dumps(value, sort_keys=True) != json.dumps(actual[key], sort_keys=True):
                raise AssertionError((i, key, value, actual[key]))
    if result["rejected"] != [True]*len(invalid):
        raise AssertionError([p for p, bad in zip(invalid, result["rejected"]) if not bad])
    print(f"PASS structure on {len(models)*len(traces)} forecasts, "
          f"{len(cases)} searches and {len(invalid)} invalid plans")


if __name__ == "__main__":
    main()
