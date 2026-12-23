"""Check exploration on small finite grids by direct set enumeration."""
import json
import subprocess
from itertools import combinations, combinations_with_replacement, product
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
RUN = """
import { explore } from './bin/explore.mjs';
let input = '';
process.stdin.setEncoding('utf8');
for await (const chunk of process.stdin) input += chunk;
process.stdout.write(JSON.stringify(JSON.parse(input).map(explore)));
"""
INTERVALS = list(combinations_with_replacement([-1, 0, 1], 2))
CATEGORIES = [s for n in (1, 2, 3) for s in combinations("abc", n)]


def outcomes(prediction):
    # Doubling the integer coordinates gives one witness inside every gap,
    # independently of which endpoints appear in the engine's input.
    if isinstance(prediction, str) or isinstance(prediction[0], str):
        return set(prediction)
    lo, hi = prediction
    return set(range(2 * lo, 2 * hi + 1))


def test(name, source, predictions, cost=1, independent=True):
    return dict(id=name, label=name, source=source, cost=cost, independent=independent,
                predictions=dict(zip("ABCD", map(list, predictions))))


def plan(tests, observations):
    return dict(version=1, question="Which rivals fit?", tests=tests, observations=observations,
                hypotheses=[dict(id=h, label=h) for h in tests[0]["predictions"]])


def grids(predictions, readings):
    for size in (2, 3, 4):
        # A second test always splits the first rival from the others.
        rival = test("split", "meter", ["a"] + ["b"] * (size - 1), cost=2)
        for values in product(predictions, repeat=size):
            probe = test("probe", "sensor", values)
            yield plan([probe, rival], [])
            if size == 3:
                for value in readings:
                    yield plan([probe, rival], [dict(test="probe", value=value, control="pass")])


def channels():
    # Identical readings can be redundant backups or share a single failure.
    readings = [(v, "pass") for v in ("a", "b", "c", "d", None)]
    readings += [("a", "fail"), ("b", "unknown")]
    for source in ("one", "two"):
        tests = [
            test("first", "one", ["a", "b", "c"]),
            test("copy", source, ["a", "b", "c"]),
            test("third", "three", ["ab", "ac", "bc"]),
            test("reuse", "one", ["a", "b", "c"]),
            test("outside", "four", ["ab", "c", "b"]),
            test("echo", "shared", ["a", "b", "c"], independent=False),
            test("echoAgain", "shared", ["a", "b", "c"], independent=False),
        ]
        for readings3 in product(readings, repeat=3):
            observations = [dict(test=t["id"], value=v, control=c)
                            for t, (v, c) in zip(tests, readings3)]
            observations.append(dict(test="echo", value="a", control="pass"))
            yield plan(tests, observations)


def targets():
    # The second meter may share a channel with the first. A later auxiliary
    # observation on that channel checks withdrawal both backward and forward.
    layouts = [[(-1, 0), (0, 1), (-1, 1)], [(-1, -1), (0, 0), (1, 1)]]
    readings = [(v, "pass") for v in INTERVALS + [(2, 2), None]]
    readings += [((1, 1), "fail"), ((-1, -1), "unknown")]
    for predictions, source, auxiliary in product(layouts, ("one", "two"), (False, True)):
        tests = [
            test("first", "one", predictions),
            test("second", source, predictions),
            test("reuse", "one", predictions),
            test("filter", "one", ["x", "y", "x"]),
            test("outside", "other", ["a", "b", "b"], cost=2),
        ]
        direct = ["first", "second", "reuse"]
        if auxiliary:
            tests.append(test("backup", "fresh", predictions, cost=3))
            direct.append("backup")
        for first, second, withdraw, threshold in product(readings, readings, (False, True), (0, 0.5)):
            events = [dict(test=t["id"], value=v, control=c)
                      for t, (v, c) in zip(tests, [first, second])]
            if withdraw:
                if first[1] == "fail" or (source == "one" and second[1] == "fail"):
                    continue
                events.append(dict(withdraw="one"))
            if auxiliary:
                events.append(dict(test="filter", value="x", control="pass"))
            yield dict(plan(tests, events), target=dict(tests=direct, atLeast=threshold))


def worlds(case, tests):
    # Enumerate possible (hypothesis, physical value) pairs. Direct readings
    # eliminate values; the auxiliary observation eliminates hypotheses.
    direct = case["target"]["tests"]
    predictions = tests[direct[0]]["predictions"]
    initial = {(h, x) for h, p in predictions.items() for x in outcomes(p)}
    events = case["observations"]
    invalid = {o["withdraw"] for o in events if "withdraw" in o}
    invalid.update(tests[o["test"]]["source"] for o in events if o.get("control") == "fail")
    history, exclusions, readings = [], {}, {}
    alive = list(predictions)
    for obs in events:
        if "withdraw" in obs:
            history.append(dict(test=None, source=obs["withdraw"], reason="withdrawn",
                                remaining=alive, excluded=[], used=False))
            continue
        t = tests[obs["test"]]
        s = t["source"]
        before = alive
        if obs["control"] == "fail":
            reason = "failed-control"
        elif s in invalid:
            reason = "invalid-source"
        elif obs["control"] == "unknown":
            reason = "unknown-control"
        elif obs["value"] is None:
            reason = "missing"
        else:
            reason = "used"
            if t["id"] in direct:
                points = outcomes(obs["value"])
                readings.setdefault(s, []).append(points)
                reject = {(h, x) for h, x in initial if x not in points}
            else:
                reject = {(h, x) for h, x in initial if obs["value"] not in t["predictions"][h]}
            exclusions.setdefault(s, set()).update(reject)
            possible = initial.difference(*exclusions.values())
            alive = [h for h in predictions if any(k == h for k, x in possible)]
        history.append(dict(test=t["id"], reason=reason, used=reason == "used", remaining=alive,
                            excluded=[h for h in before if h not in alive]))

    dependencies = []
    for omitted in exclusions:
        restored = initial.difference(*(r for s, r in exclusions.items() if s != omitted))
        if any(h not in alive for h, x in restored):
            dependencies.append(omitted)

    # The decision uses only direct evidence, including values outside all
    # forecasts. Include witnesses on both sides of the threshold with no data.
    def decide(omitted=None):
        allowed = [p for s, rows in readings.items() if s != omitted for p in rows]
        points = set(range(-6, 7)).intersection(*allowed)
        sides = {x >= 2 * case["target"]["atLeast"] for x in points}
        if not sides:
            return "inconsistent"
        if len(sides) == 2:
            return "unknown"
        return "reached" if True in sides else "below"

    decision = decide()
    target = dict(decision=decision, dependencies=[s for s in readings if decide(s) != decision])
    possible = initial.difference(*exclusions.values())
    conditioned = {h: {x for k, x in possible if h == k} for h in alive}
    return alive, history, dependencies, invalid, target, conditioned


def evidence(case, tests):
    observations = case["observations"]
    invalid = {tests[o["test"]]["source"] for o in observations if o["control"] == "fail"}
    ids = [h["id"] for h in case["hypotheses"]]
    alive, history, excluded = ids, [], {}
    for obs in observations:
        t = tests[obs["test"]]
        source = t["source"]
        before = alive
        if not t["independent"]:
            reason = "shared-source"
        elif source in invalid:
            reason = "failed-control" if obs["control"] == "fail" else "invalid-source"
        elif obs["control"] == "unknown":
            reason = "unknown-control"
        elif obs["value"] is None:
            reason = "missing"
        else:
            reason = "used"
            measured = outcomes(obs["value"])
            # Collect all exclusions independently, even for rivals already gone.
            rejected = {h for h in ids if measured.isdisjoint(outcomes(t["predictions"][h]))}
            excluded.setdefault(source, set()).update(rejected)
            alive = [h for h in before if h not in rejected]
        history.append(dict(test=t["id"], reason=reason, used=reason == "used", remaining=alive,
                            excluded=[h for h in before if h not in alive]))
    # A channel matters exactly when at least one rival is rejected only by it.
    dependencies = [s for s, rejects in excluded.items()
                    if rejects.difference(*(r for k, r in excluded.items() if k != s))]
    return alive, history, dependencies, invalid


def score(t, alive, endpoints_only, conditioned=None):
    predictions = [t["predictions"][h] for h in alive]
    sets = list(conditioned.values()) if conditioned else [outcomes(p) for p in predictions]
    points = set.union(*sets)
    if endpoints_only and isinstance(predictions[0][0], int):
        points = {2 * x for p in predictions for x in p}
    excluded = [sum(x not in s for s in sets) for x in points]
    return min(excluded), max(excluded)


def expected(case, endpoints_only=False):
    tests = {t["id"]: t for t in case["tests"]}
    direct = case.get("target", {}).get("tests", [])
    if direct:
        alive, history, dependencies, invalid, target, conditioned = worlds(case, tests)
    else:
        alive, history, dependencies, invalid = evidence(case, tests)
    observed = {o.get("test") for o in case["observations"]}
    ranking = []
    for name, t in tests.items():
        if name in observed:
            continue
        low = high = 0
        if not t["independent"]:
            reason = "shared-source"
        elif t["source"] in invalid:
            reason = "invalid-source"
        else:
            if alive:
                low, high = score(t, alive, endpoints_only, conditioned if name in direct else None)
            reason = "separates" if low else "partial" if high else "no-contrast"
        ranking.append(dict(id=name, guaranteed=low, possible=high, eligible=high > 0,
                            reason=reason, cost=t["cost"]))
    ranking.sort(key=lambda t: (-t["guaranteed"], -t["possible"], t["cost"]))
    choice = next((t["id"] for t in ranking if t["eligible"]), None)
    status = {0: "conflict", 1: "narrowed"}.get(len(alive), "open" if choice else "indistinguishable")
    result = dict(remaining=alive, history=history, dependencies=dependencies,
                  ranking=ranking, next=choice, status=status)
    if direct:
        # A measurement can decide the threshold even with no model contrast.
        options = [r["id"] for r in ranking if r["id"] in direct and r["reason"] != "invalid-source"]
        target["next"] = options[0] if options and target["decision"] == "unknown" else None
        result["target"] = target
    return result


def verify(cases):
    output = subprocess.check_output(["node", "--input-type=module", "-e", RUN],
                                     input=json.dumps(cases).encode(), cwd=ROOT, timeout=30)
    reports = json.loads(output)
    if len(reports) != len(cases):
        raise AssertionError("Missing exploration results")
    for case, actual in zip(cases, reports):
        target = expected(case)
        if target != actual:
            raise AssertionError(f"{case!a}\nExpected {target!a}\nReceived {actual!a}")
    return len(cases)


def main():
    numeric = list(grids(INTERVALS, INTERVALS + [(2, 2)]))
    # A deliberately broken rule that checks only endpoints misses the interior
    # of [-1,1] flanked by two point predictions, changing the recommended test.
    changes = sum(expected(case)["next"] != expected(case, endpoints_only=True)["next"]
                  for case in numeric if not case["observations"])
    if not changes:
        raise AssertionError("Grid failed to expose the endpoint-only ranking rule")
    counts = verify(numeric), verify(list(grids(CATEGORIES, "abcd"))), verify(list(channels()))
    if counts != (3060, 4165, 686):
        raise AssertionError(f"Unexpected exploration grid sizes: {counts}")
    shared = verify(list(targets()))
    if shared != 2968:
        raise AssertionError(f"Unexpected target grid size: {shared}")
    print(f"PASS {counts[0]} numeric, {counts[1]} categorical, {counts[2]} source, {shared} target plans; "
          f"endpoint-only rule changed {changes} recommendations")


if __name__ == "__main__":
    main()
