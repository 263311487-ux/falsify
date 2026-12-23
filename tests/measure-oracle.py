"""Independent finite search, matched-pair follow-up and line break checks."""
from collections import Counter
from functools import lru_cache
from itertools import combinations, combinations_with_replacement, product
import json
from pathlib import Path
import re
import subprocess


ROOT = Path(__file__).resolve().parents[1]
DRIVER = """
import {readFileSync} from 'node:fs';
import {designMeasurement} from './bin/measure.mjs';
const plans = JSON.parse(readFileSync(0, 'utf8'));
const reports = plans.map(designMeasurement);
process.stdout.write(JSON.stringify(reports));
"""


def words(alphabet, limit):
    for n in range(1, limit + 1):
        for letters in product(alphabet, repeat=n):
            yield "".join(letters)


@lru_cache(None)
def formulas(alphabet):
    # A pattern occurs at most once in a rule, with either sign.
    symbols = list(words(alphabet, 2))
    return [tuple(sorted(s + p for s, p in zip(signs, parts)))
            for n in (1, 2, 3)
            for parts in combinations(symbols, n)
            for signs in product("+-", repeat=n)]


@lru_cache(None)
def counts(trace):
    # Count overlapping windows. The stress generators also use lengths 3 and 4.
    histogram = Counter(trace)
    for n in range(2, 5):
        histogram.update(trace[i:i+n] for i in range(len(trace) - n + 1))
    return {sign + p: k * n for p, n in histogram.items() for sign, k in (("+", 1), ("-", -1))}


def predict(rule, trace):
    table = counts(trace)
    return sum(table.get(term, 0) for term in rule)


def expected(plan):
    observations = plan["records"] + [e for e in plan["events"] if e["control"] == "pass"]
    seen = {r["trace"] for r in plan["records"] + plan["events"]}
    alphabet = plan["alphabet"]
    fits = [rule for rule in formulas(alphabet)
            if all(predict(rule, row["trace"]) == row["value"] for row in observations)]
    size = min(map(len, fits), default=None)
    best = [rule for rule in fits if len(rule) == size]
    available = [t for t in words(alphabet, 4) if t not in seen]

    def worst(trace, pool):
        return max(Counter(predict(rule, trace) for rule in pool).values())

    probe = None
    if best and available and len(plan["events"]) < 12:
        pool = fits if len(best) == 1 else best
        trace = min(available, key=lambda t: worst(t, pool))
        survivors = worst(trace, best)
        if len(best) == 1 or survivors < len(best):
            purpose = "retest" if len(best) == 1 else "distinguish"
            probe = dict(trace=trace, purpose=purpose, worst=survivors, allWorst=worst(trace, fits))
    status = None
    if not fits:
        inputs = {row["trace"] for row in observations}
        pairs = {(row["trace"], row["value"]) for row in observations}
        status = "same-trace-conflict" if len(inputs) < len(pairs) else "out-of-family"
    elif not probe:
        status = "exhausted" if not available or len(plan["events"]) == 12 else "indistinguishable"
    elif len(best) > 1:
        status = "open"
    return dict(count=len(best), terms=size, total=len(fits), next=probe, status=status), set(best)


def line_breaks(trace):
    # A final ordinary character keeps the last logical line even after CR or LF.
    raw = trace.translate(str.maketrans("CLX", "\r\nx"))
    return len((raw + "x").splitlines()) - 1


def plan(alphabet, rows):
    records = [dict(trace=t, value=v) for t, v in rows]
    return dict(version=1, alphabet=alphabet, records=records, events=[])


def replay(case, controls, read):
    for control in controls:
        proposal = expected(case)[0]["next"]
        if proposal is None:
            raise AssertionError(case)
        t = proposal["trace"]
        value = read(t) if control == "pass" else (None if control == "unknown" else -100)
        event = dict(trace=t, control=control, value=value)
        case = dict(case, events=case["events"] + [event])
        yield case


def cases():
    # Every two-row multiset, including duplicate and contradictory traces.
    binary = product(words("ZB", 3), range(-1, 3))
    for rows in combinations_with_replacement(binary, 2):
        yield plan("ZB", rows)

    yield plan("BA", [("A" * 16, 15), ("AB", 0), ("BA", 0)])
    yield plan("BA", [(t, t.count("A")) for t in words("BA", 4)])
    yield plan("DABC", [("AABC", 2), ("BCAD", 1), ("DDBA", -1), ("CBAA", 0)])
    yield plan("DABC", [("AB", 0), ("BA", 0)])
    # Only +/-AA have minimal size here. Failed controls consume every AA probe.
    case = plan("AB", [("AB", 0), ("BA", 0), ("BB", 0)])
    yield from replay(case, ["fail"] * 12, lambda t: 0)
    # Exhaust the event budget with many traces still untested.
    yield list(replay(case, ["fail"] * 11 + ["pass"], lambda t: 1))[-1]
    # Both rules agree on 20 traces. Hide one of those and lose the 10 informative
    # probes to failed controls. B is still available but cannot split the tie.
    a, b = ("+A", "+B", "-AA"), ("+AB", "+B", "+BA")
    case = plan("AB", [(t, predict(a, t)) for t in words("AB", 4)
                       if t != "B" and predict(a, t) == predict(b, t)])
    yield case
    yield from replay(case, ["fail"] * 10, lambda t: 0)
    case = plan("CLX", [("CL", 1), ("LC", 2)])
    yield case
    yield from replay(case, ["unknown", "fail"] + ["pass"] * 8, line_breaks)
    yield from replay(case, ["pass"] * 8, line_breaks)
    yield from replay(case, ["pass"], lambda t: 10**9)


def parse(text, rules):
    if not re.fullmatch(r"(?:[+-][A-Z]{1,2}){1,3}", text):
        raise AssertionError(("invalid candidate", text))
    rule = tuple(sorted(re.findall(r"[+-][A-Z]+", text)))
    if rule not in rules:
        raise AssertionError(("non-minimal or invalid rule", text))
    return rule


def same(actual, target, case):
    if json.dumps(target, sort_keys=True) != json.dumps(actual, sort_keys=True):
        raise AssertionError((case, target, actual))


def check(case, result):
    summary, rules = expected(case)
    rows = case["records"]
    summary["witness"] = next(([i + 1, j + 1] for j, b in enumerate(rows)
                               for i, a in enumerate(rows[:j])
                               if a["value"] != b["value"] and sorted(a["trace"]) == sorted(b["trace"])), None)
    candidates = result["candidates"]
    if len(candidates) != min(len(rules), 12) or len({parse(c, rules) for c in candidates}) != len(candidates):
        raise AssertionError(("missing or repeated candidates", case, candidates))
    # Only a previously unique leader can accrue a successful retest.
    retests = 0
    same(len(result["history"]), len(case["events"]), case)
    for i, (event, logged) in enumerate(zip(case["events"], result["history"])):
        before, leaders = expected(dict(case, events=case["events"][:i]))
        after, _ = expected(dict(case, events=case["events"][:i+1]))
        used = event["control"] == "pass"
        excluded = sum(predict(rule, event["trace"]) != event["value"] for rule in leaders) if used else 0
        if used:
            retests = retests + 1 if len(leaders) == 1 and not excluded else 0
        receipt = dict(before["next"], **event, used=used, eliminated=excluded, count=len(leaders),
                       terms=before["terms"], revised=excluded == len(leaders), remaining=after["total"])
        same({k: logged[k] for k in receipt}, receipt, case)
    summary["retests"] = retests
    summary["status"] = summary["status"] or ("survived" if retests else "pending")
    if summary["next"]:
        trace = summary["next"]["trace"]
        groups = Counter(predict(rule, trace) for rule in rules)
        summary["next"]["predictions"] = [dict(value=v, count=n) for v, n in sorted(groups.items())]
        for prediction in result["next"]["predictions"]:
            rule = parse(prediction.pop("example"), rules)
            same(prediction["value"], predict(rule, trace), case)
    same({k: result[k] for k in summary}, summary, case)


def fixed_words(alphabet, n):
    return ["".join(letters) for letters in product(alphabet, repeat=n)]


@lru_cache(None)
def matched_pair(alphabet, seen=()):
    # Compare every unordered pair, breaking ties by the binary subalphabet
    # then by the later word and the earlier word in enumeration order.
    best = (None, [])
    for symbols in combinations(alphabet, 2):
        rows = [t for t in fixed_words(symbols, 8) if t not in seen]
        triples = fixed_words(symbols, 3)
        features = {t: tuple(counts(t).get("+" + p) for p in words(symbols, 2)) for t in rows}
        for j, second in enumerate(rows):
            for first in rows[:j]:
                if features[first] != features[second]:
                    continue
                changed = [p for p in triples if counts(first).get("+" + p) != counts(second).get("+" + p)]
                if len(changed) > len(best[1]):
                    best = ([first, second], changed)
    return best


def challenges():
    sample = json.loads((ROOT / "docs/measure-challenge.json").read_text(encoding="utf8"))
    traces, _ = matched_pair("AB")
    value = predict(("+BB",), traces[0])
    options = [("pass", value), ("pass", value - 1), ("pass", value + 1),
               ("unknown", None), ("fail", value), ("fail", value + 1)]
    for n in range(3):
        for readings in product(options, repeat=n):
            events = [dict(trace=t, control=c, value=v) for t, (c, v) in zip(traces, readings)]
            yield dict(sample, challenge=events)

    # Force the tie breaker to move on, including to another subalphabet.
    for alphabet in ("AB", "ZAC", "YXBA"):
        seen = []
        for _ in range(5):
            seen.append(matched_pair(alphabet, tuple(seen))[0][0])
            rows = [(t, t.count(alphabet[0])) for t in [*alphabet, *seen]]
            yield dict(plan(alphabet, rows), challenge=[])


def check_challenge(case, actual):
    check(case, actual["prior"])
    seen = tuple(row["trace"] for row in case["records"] if len(row["trace"]) == 8)
    traces, changed = matched_pair(case["alphabet"], seen)
    rule, = expected(case)[1]
    prediction = predict(rule, traces[0])
    observations = [dict(e, used=e["control"] == "pass") for e in case["challenge"]]
    trusted = {o["value"] for o in observations if o["used"]}
    split = len(trusted) == 2
    n = len(observations)
    if split:
        status = "family-refuted"
    elif trusted - {prediction}:
        status = "rule-refuted"
    elif n < 2:
        status = "challenge-pending"
    elif all(o["used"] for o in observations):
        status = "challenge-matched"
    else:
        status = "inconclusive"
    proposal = dict(traces=traces, changed=changed, prediction=prediction, observations=observations,
                    split=split, nextTrace=traces[n] if n < 2 else None)
    same(actual["next"], None, case)
    same(actual["status"], status, case)
    same(actual["challenge"], proposal, case)


def targets(n):
    if n == 0:
        return set(formulas("AB"))
    additions = [()] + [(sign + p,) for p in words("AB", 2) for sign in "+-"]
    return {tuple(sorted((sign + p,) + rest))
            for p in fixed_words("AB", n) for sign in "+-" for rest in additions}


@lru_cache(None)
def fit_rows(rows):
    return expected(plan("AB", rows))


def follow(target):
    # Replay discovery before inspecting either the validation or scoring rows.
    rows = [(t, predict(target, t)) for t in ("AB", "BA")]
    for _ in range(3):
        probe = fit_rows(tuple(rows))[0]["next"]
        t = probe["trace"] if probe else next(t for t in words("AB", 4) if t not in dict(rows))
        rows.append((t, predict(target, t)))
    rules = fit_rows(tuple(rows))[1]
    defer = dict(before="defer", fixed="defer", matched="defer")
    if len(rules) != 1:
        return defer
    rule, = rules
    if predict(rule, "ABBAAB") != predict(target, "ABBAAB"):
        return defer
    grid = [t for n in (5, 6) for t in fixed_words("AB", n) if t != "ABBAAB"]
    before = "correct" if all(predict(rule, t) == predict(target, t) for t in grid) else "wrong"

    def trial(pair):
        return [dict(trace=t, prediction=predict(rule, t), value=predict(target, t)) for t in pair]

    def score(receipts):
        return before if all(r["prediction"] == r["value"] for r in receipts) else "defer"

    fixed = trial(fixed_words("AB", 8)[:2])
    matched = trial(matched_pair("AB")[0])
    split = matched[0]["value"] != matched[1]["value"]
    return dict(before=before, fixed=score(fixed), matched=score(matched), rule=rule,
                split=split, trials=[fixed, matched])


def check_study():
    payload = subprocess.check_output(["node", "evals/discovery/blind-pairs.mjs", "--json"],
                                      cwd=ROOT, timeout=30)
    study = json.loads(payload)
    summary = {}
    size = 0
    for key, n in [("family", 0), ("triples", 3), ("quadruples", 4)]:
        rows = study["cases"][key]
        wanted = targets(n)
        totals = Counter()
        for row in rows:
            label = row.pop("target")
            target = tuple(sorted(re.findall(r"[+-][AB]+", label)))
            if target not in wanted or not re.fullmatch(r"(?:[+-][AB]{1,4}){1,3}", label):
                raise AssertionError((key, label))
            wanted.remove(target)
            receipt = follow(target)
            if "rule" in row:
                row["rule"] = parse(row["rule"], {receipt["rule"]})
            same(row, receipt, label)
            totals.update((k, receipt[k]) for k in ("before", "fixed", "matched"))
            totals["split"] += receipt.get("split", False)
        if wanted:
            raise AssertionError(("missing targets", wanted))
        size += len(rows)
        summary[key] = {k: [totals[k, outcome] for outcome in ("correct", "wrong", "defer")]
                        for k in ("before", "fixed", "matched")}
        summary[key]["split"] = totals["split"]
    same(study["summary"], summary, "matched-pair study")
    print(f"PASS {size} study targets, retained rules, fixed and matched readings, splits and scores")


def main():
    plans = list(cases())
    pairs = list(challenges())
    payload = subprocess.check_output(["node", "--input-type=module", "--eval", DRIVER],
                                      cwd=ROOT, input=json.dumps(plans + pairs).encode(), timeout=30)
    actual = json.loads(payload)
    if len(plans) + len(pairs) != len(actual):
        raise AssertionError("Incorrect number of reports")
    for case, result in zip(plans, actual):
        check(case, result)
    print(f"PASS {len(plans)} measurement plans against exhaustive Python search and probe ranking")

    for case, result in zip(pairs, actual[len(plans):]):
        check_challenge(case, result)
    print(f"PASS {len(pairs)} matched-pair challenges including prior traces and failed controls")
    check_study()

    n = 0
    for trace in words("CLX", 7):
        if predict(("+C", "+L", "-CL"), trace) != line_breaks(trace):
            raise AssertionError(trace)
        n += 1
    print(f"PASS {n} CR/LF/text traces of lengths 1 through 7 against Python splitlines")


if __name__ == "__main__":
    main()
