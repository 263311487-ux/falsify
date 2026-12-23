"""Independent revision search using signed strings and sets of windows."""
from collections import Counter
from functools import lru_cache
from itertools import combinations, product
import json
from pathlib import Path
import subprocess
from urllib.parse import unquote


ROOT = Path(__file__).resolve().parents[1]
DRIVER = """
import {readFileSync} from 'node:fs';
import {deepStrictEqual} from 'node:assert';
import {reviseMeasurement, reopenMeasurement, forecastRule} from './bin/revise.mjs';
import {designMeasurement} from './bin/measure.mjs';

function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

const {plans, reopen, invalid, forecasts} = freeze(JSON.parse(readFileSync(0, 'utf8')));
for (const [name, trace, value] of forecasts) {
  deepStrictEqual(forecastRule(name, trace), value, name);
}
const results = plans.map(p => reviseMeasurement(p));
for (const input of reopen) {
  const {revision, ...plan} = input;
  const {prior, ...result} = reopenMeasurement(input);
  deepStrictEqual(prior, designMeasurement(plan));
  results.push(result);
}
for (const input of invalid) {
  try {
    if ('revision' in input) reopenMeasurement(input);
    else reviseMeasurement(input);
  } catch (error) {
    if (error.constructor === Error) continue;
    throw error;
  }
  throw Error('Unexpectedly accepted ' + JSON.stringify(input));
}
process.stdout.write(JSON.stringify(results));
"""


@lru_cache(None)
def words(alphabet, limit):
    return tuple("".join(t) for n in range(1, limit + 1) for t in product(alphabet, repeat=n))


@lru_cache(None)
def rules(alphabet):
    # A three-term expression can use only the original singletons and pairs.
    order = {s + p: i for i, (p, s) in enumerate(product(words(alphabet, 4), "+-"))}
    formulas = [tuple(s + p for s, p in zip(signs, parts))
                for n in (1, 2, 3)
                for parts in combinations(words(alphabet, 2 if n == 3 else 4), n)
                for signs in product("+-", repeat=n)]
    return tuple(sorted(formulas, key=lambda r: (len(r), tuple(order[t] for t in r))))


@lru_cache(None)
def counts(t):
    return Counter(t[i:i+n] for n in range(1, 5) for i in range(len(t) - n + 1))


@lru_cache(None)
def contexts(t):
    return frozenset(t[i:i+5] for i in range(len(t) - 4))


def predict(rule, t):
    c = counts(t)
    return sum(c[term[1:]] * (1 if term[0] == "+" else -1) for term in rule)


def proposal(alphabet, fits, seen, covered):
    pool = [t for t in words(alphabet, 8) if t not in seen]
    if len(fits) == 1:
        def score(t):
            active = sum(counts(t)[term[1:]] for term in fits[0])
            return len(contexts(t) - covered), active

        trial = max(pool, key=score)
        fresh, active = score(trial)
        boundary = None
        if fresh:
            unseen = contexts(trial) - covered
            added = next(p for p in words(alphabet, 5) if p in unseen)
            extra = sum(trial.startswith(added, i) for i in range(len(trial)))
            boundary = dict(added=added, rival="".join(fits[0]) + "+" + added,
                            prediction=predict(fits[0], trial) + extra)
        objective = dict(purpose="retest", newContexts=fresh, active=active, worst=1, boundary=boundary)
    else:
        def cost(t):
            groups = Counter(predict(rule, t) for rule in fits)
            return max(groups.values()), sum(size**2 for size in groups.values())

        trial = min(pool, key=cost)
        worst, squares = cost(trial)
        if worst == len(fits):
            return None
        objective = dict(purpose="distinguish", worst=worst, squares=squares)
    groups = {}
    for rule in fits:
        groups.setdefault(predict(rule, trial), []).append("".join(rule))
    predictions = [dict(value=y, count=len(group), example=group[0]) for y, group in sorted(groups.items())]
    return dict(trace=trial, predictions=predictions, **objective)


def plan(alphabet, rows):
    return dict(version=1, alphabet=alphabet, records=[dict(trace=t, value=y) for t, y in rows], events=[])


def report(fits, probe, history, conflict=None):
    matched = sum(e["used"] and e["purpose"] == "retest" for e in history) if fits else 0
    if conflict:
        status = "same-trace-conflict"
    elif not fits:
        status = "out-of-family"
    elif not probe:
        status = "exhausted" if len(history) == 12 else "indistinguishable"
    elif len(fits) > 1:
        status = "open"
    else:
        status = "survived" if matched >= 2 else "pending"
    return dict(status=status, conflict=conflict, count=len(fits),
                originalFits=sum(all(len(term) <= 3 for term in rule) for rule in fits),
                candidates=["".join(r) for r in fits[:12]], rule="".join(fits[0]) if len(fits) == 1 else None,
                retests=matched, history=history, next=probe)


def identified():
    # Evaluating on every word of size <= 4 identifies every signed coefficient.
    # Verify injectivity of these response vectors independently of the JS list.
    basis = words("AB", 4)
    signatures = {tuple(predict(rule, t) for t in basis): rule for rule in rules("AB")}
    if len(signatures) != 1960 or len(rules("AB")) != 1960:
        raise AssertionError("Expected 1960 distinct predictors")
    for values, rule in signatures.items():
        probe = proposal("AB", [rule], set(basis), set())
        yield plan("AB", zip(basis, values)), report([rule], probe, [])


def replay(case, target, controls, excluded=()):
    alphabet, rows = case["alphabet"], case["records"]
    conflict = next(([i+1, j+1] for j, b in enumerate(rows) for i, a in enumerate(rows[:j])
                     if a["trace"] == b["trace"] and a["value"] != b["value"]), None)
    history = []
    for i in range(len(controls) + 1):
        all_rows = rows + case["events"]
        accepted = [r for r in all_rows if r.get("control", "pass") == "pass"]
        seen = set(excluded).union(r["trace"] for r in all_rows)
        covered = set().union(*(contexts(r["trace"]) for r in accepted))
        fits = [rule for rule in rules(alphabet)
                if all(predict(rule, r["trace"]) == r["value"] for r in accepted)]
        probe = proposal(alphabet, fits, seen, covered) if fits and i < 12 else None
        yield case, report(fits, probe, history, conflict)
        if i == len(controls):
            return
        t = probe["trace"]
        control = controls[i]
        value = predict(target, t) if target else 10**9
        if control != "pass":
            value = None if control == "unknown" else -10**9
        event = dict(trace=t, control=control, value=value)
        remaining = sum(predict(r, t) == value for r in fits) if control == "pass" else len(fits)
        entry = dict(probe, control=control, value=value, used=control == "pass",
                     count=len(fits), remaining=remaining, eliminated=len(fits)-remaining)
        history = history + [entry]
        case = dict(case, events=case["events"] + [event])


def cases():
    yield from identified()
    # AAABABBA and AAABBBAA both leave at most 29. The latter has the lower
    # sum of squared group sizes (2633 instead of 2865), despite sorting later.
    yield from replay(plan("AB", [("AB", 1), ("BA", 1)]), ("+A",), ["pass"] * 5)
    yield from replay(plan("AB", [("AB", 0), ("BA", 0)]), ("+BB", "+BBB"), ["pass"] * 7)
    for alphabet, target, traces in [
        ("ZA", ("-A", "+AA", "-ZA"), ["ZA", "AZ", "A"*16, "AZAZAZA"]),
        ("CB", ("+CB", "-CBCB"), ["CB", "CC", "CB"*8, "BC"*7]),
        ("AB", ("-B", "-BBBB"), ["B"*16, "BB", "BA"]),
        ("AB", ("+A", "+AAAA"), ["AAABBABB", "AABAABBB", "AAAAAABBAABB"]),
    ]:
        case = plan(alphabet, [(t, predict(target, t)) for t in traces])
        yield from replay(case, target, ["unknown", "pass", "fail"] + ["pass"] * 9)
    # Deliberately repeated traces, contradictory labels and out-of-family outcomes.
    for rows in [
        [("A", 1), ("A", 1), ("B", 1), ("A", 2), ("B", -1)],
        [("ABB", -10**9), ("A", 1)],
    ]:
        yield from replay(plan("AB", rows), None, [])
    lengths = plan("AB", [(t, len(t)) for t in words("AB", 4)])
    yield from replay(lengths, None, ["pass"])
    yield from replay(lengths, ("+A", "+B"), ["pass", "unknown", "pass"] + ["fail"] * 9)


def reopened():
    source = json.loads((ROOT / "docs/measure-challenge.json").read_text(encoding="utf8"))
    for control in ["pass", "fail", "unknown"]:
        challenge = [dict(trace="AAABBABB", control="pass", value=2),
                     dict(trace="AABAABBB", control=control, value=3)]
        previous = source["events"] + challenge
        rows = source["records"] + [dict(trace=e["trace"], value=e["value"])
                                   for e in previous if e["control"] == "pass"]
        excluded = [e["trace"] for e in previous if e["control"] != "pass"]
        start = dict(version=1, alphabet=source["alphabet"], records=rows, events=[])
        for case, result in replay(start, ("+BB", "+BBB"), ["pass"] * 5, excluded):
            yield (dict(source, challenge=challenge, revision=case["events"]),
                   dict(result, phase="revision", development=len(rows), excluded=len(excluded)))

    # +AB and +BA coincide when the endpoints agree. Losing both length-two
    # probes to bad controls must force the reopened search to try AAB first.
    closed = plan("AB", [(t, t.count("AB")) for t in words("AB", 5) if t[0] == t[-1]])
    lost = [dict(trace="AB", control="fail", value=-4), dict(trace="BA", control="unknown", value=None)]
    for case, result in replay(closed, ("+AB",), ["pass"] * 3, ["AB", "BA"]):
        yield (dict(closed, events=lost, revision=case["events"]),
               dict(result, phase="revision", development=32, excluded=2))


def rejected():
    source = json.loads((ROOT / "docs/measure-challenge.json").read_text(encoding="utf8"))
    yield dict(source, revision=[])
    yield dict(source, challenge=[dict(trace="AAABBABB", control="pass", value=2)], revision=[])
    base = plan("AB", [("A", 1), ("B", 1)])
    for alphabet in ["AA", "ABC", "A", "Ab"]:
        yield dict(base, alphabet=alphabet)
    for trace, y in [("A"*17, 1), ("", 0), ("Z", 0), ("A", 3.5), ("A", 10**9 + 1)]:
        yield plan("AB", [("A", 1), (trace, y)])
    final, _ = list(replay(base, ("+A", "+B"), ["pass", "pass"]))[-1]
    first, second = final["events"]
    for events in [[second, first], [first, first], [dict(first, value=None)],
                   [dict(first, control="maybe")], [first]*13]:
        yield dict(base, events=events)


def check_decoder():
    # Compare the learned rules against Python's independent decoder, beyond
    # the JS example's reserved length-nine predictions as well as inside it.
    report = json.loads(subprocess.check_output(
        ["node", "bin/falsify-skill.mjs", "--measure", "decode", "--json"], cwd=ROOT, timeout=30))
    traces = words("AB", 10)
    for key, symbol in [("letter", "D"), ("percent", "%")]:
        trial = report[key]
        rule = next(r for r in rules("AB") if "".join(r) == trial["report"]["rule"])
        for t in traces:
            text = unquote(t.replace("A", "%").replace("B", "4"))
            if predict(rule, t) != text.count(symbol):
                raise AssertionError((symbol, rule, t, text))
        if trial["status"] != "matched" or trial["check"]["matched"] != 512:
            raise AssertionError(trial)
    print(f"PASS both learned counts against Python unquote on {len(traces)} traces")


def main():
    check_decoder()
    plans, wanted = zip(*cases())
    reopen, extra = zip(*reopened())
    invalid = list(rejected())
    forecasts = [("".join(r), t, predict(r, t)) for r in rules("AB")
                 for t in ("AAAAAAAABBBBBBBB", "AABABBABAABAABBA")]
    payload = json.dumps(dict(plans=plans, reopen=reopen, invalid=invalid, forecasts=forecasts)).encode()
    results = json.loads(subprocess.check_output(["node", "--input-type=module", "--eval", DRIVER],
                                                cwd=ROOT, input=payload, timeout=30))
    if len(results) != len(plans) + len(reopen):
        raise AssertionError("Incorrect number of revision reports")
    for case, expected, result in zip(plans + reopen, wanted + extra, results):
        if json.dumps(expected, sort_keys=True) != json.dumps(result, sort_keys=True):
            raise AssertionError((case, expected, result))
    print(f"PASS {len(plans)} revision plans including 1960 unique rules, "
          f"{len(reopen)} reopened plans, {len(invalid)} rejected inputs, {len(forecasts)} forecasts")


if __name__ == "__main__":
    main()
