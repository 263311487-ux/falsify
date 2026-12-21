"""Exhaust small rational grids to check all-mix claims and their witnesses."""
import json
import subprocess
from fractions import Fraction
from pathlib import Path
from random import Random


ROOT = Path(__file__).resolve().parents[1]
NODE = """
import { readFileSync } from 'node:fs';
import { formalize } from './bin/lean-rate.mjs';
const results = JSON.parse(readFileSync(0, 'utf8')).map(text => {
  const { candidate, evidence, reason } = formalize(text);
  return { candidate, bounds: evidence?.bounds, counterexample: evidence?.counterexample, reason };
});
console.log(JSON.stringify(results));
"""


def ratio(x):
    return f"{x.numerator}/{x.denominator}"


def trend(delta):
    return "up" if delta > 0 else "down" if delta < 0 else "equal"


def grid(size, units, lower):
    if size == 1:
        yield (units,)
        return
    for n in range(lower, units - (size - 1) * lower + 1):
        for rest in grid(size - 1, units - n, lower):
            yield (n, *rest)


def extrema(rows, floor):
    # A multiple of the floor denominator includes every vertex. A linear
    # change reaches both extrema on this grid, even with ties or zero shares.
    scale = max(1, 6 // floor.denominator)
    units, lower = scale * floor.denominator, scale * floor.numerator
    differences = [Fraction(c, d) - Fraction(a, b) for a, b, c, d in rows]
    values = [sum(n * delta for n, delta in zip(point, differences)) / units
              for point in grid(len(rows), units, lower)]
    return min(values), max(values)


def tables():
    # Raw counts per channel: old conversions, old visits, new conversions, new visits.
    rise, fall, flat = (1, 4, 3, 4), (3, 6, 1, 6), (1, 2, 3, 6)
    yield [rise, fall]  # A 2/5 floor puts the minimum exactly at zero.
    yield [rise, rise, flat]
    yield [fall, flat, fall]
    yield [rise, (0, 2, 1, 2), fall, (2, 3, 1, 3)]  # Ties with different rates.
    yield [flat, (0, 1, 0, 7), (3, 3, 2, 2)]
    yield [(1, 2, 1, 1), (1, 2, 0, 1), flat, flat, flat]
    yield [(0, 1, 1, 1)] * 6
    yield [(4, 4, 0, 1)] * 3
    m = 10**30 - 1
    near = (m - 2, m - 1, m - 1, m)
    yield [near, flat, near, (m - 1, m, m - 2, m - 1), near, flat]
    rng = Random(1729)
    for size in range(2, 7):
        for limit in (19, m):
            rows = []
            for _ in range(size):
                b, d = rng.randint(1, limit), rng.randint(1, limit)
                rows.append((rng.randint(0, b), b, rng.randint(0, d), d))
            yield rows


def cases():
    for rows in tables():
        size = len(rows)
        floors = ["0/1", "2/20", f"2/{2*size+1}", f"1/{size}"]
        if size > 2:
            floors.append(None)  # Original unrestricted common-mix wording.
        for raw in floors:
            floor = Fraction(raw or "0/1")
            limits = extrema(rows, floor)
            for step in (1, -1):
                ordered = rows[::step]
                for zh in (True, False):
                    names = ("搜索", "推荐", "广告", "自然", "直播", "邮件") if zh else tuple("ABCDEF")
                    labels = names[:size][::step]
                    if zh:
                        prefix = "".join(f"{name}渠道旧版转化率为{a}/{b}，新版为{c}/{d}。"
                                         for name, (a, b, c, d) in zip(labels, ordered))
                        prefix += (f"两版采用相同的渠道占比且每个渠道占比至少为{raw}时，" if raw
                                   else "无论两版采用哪种相同的渠道占比，")
                    else:
                        prefix = "".join(f"{name}: old {a}/{b}, new {c}/{d}. "
                                         for name, (a, b, c, d) in zip(labels, ordered))
                        prefix += "At every common traffic mix"
                        if raw:
                            prefix += f" with each channel share at least {raw}"
                    for claim, cn, en in (("up", "更高", "higher"), ("down", "更低", "lower"),
                                          ("equal", "不变", "unchanged")):
                        end = (f"新版总体转化率都{cn}。" if zh else
                               f", overall conversion was {en} in the new version.")
                        yield prefix + end, (ordered, labels, floor, limits, claim)


def check_point(point, rows, labels, floor):
    weights = point["weights"]
    if tuple(w["label"] for w in weights) != labels:
        raise AssertionError("Wrong channel labels or order")
    shares = [Fraction(w["value"]) for w in weights]
    if min(shares) < floor or sum(shares) != 1:
        raise AssertionError("Shares below the floor or not summing to one")
    if [ratio(x) for x in shares] != [w["value"] for w in weights]:
        raise AssertionError("Weights must use reduced n/d form")
    old = sum(w * Fraction(a, b) for w, (a, b, _, _) in zip(shares, rows))
    new = sum(w * Fraction(c, d) for w, (_, _, c, d) in zip(shares, rows))
    comparison = point["comparison"]
    if (comparison["old"], comparison["new"], comparison["trend"], point["change"]) != (
            ratio(old), ratio(new), trend(new - old), ratio(new - old)):
        raise AssertionError("Rates or change disagree with the reported weights")
    return new - old


def check(result, rows, labels, floor, limits, claim):
    bounds = result["bounds"]
    if bounds["floor"] != ratio(floor):
        raise AssertionError("Incorrect floor")
    for key, target in zip(("minimum", "maximum"), limits):
        if check_point(bounds[key], rows, labels, floor) != target:
            raise AssertionError(f"Expected {key} change {ratio(target)}")
    holds = all(trend(value) == claim for value in limits)
    if result["candidate"] != ("proved" if holds else "refuted"):
        raise AssertionError("Wrong universal verdict")
    if holds:
        if result.get("counterexample") is not None:
            raise AssertionError("Unexpected counterexample")
    else:
        delta = check_point(result["counterexample"], rows, labels, floor)
        if delta not in limits or trend(delta) == claim:
            raise AssertionError("Expected a refuting extremum")


def main():
    inputs, expected = zip(*cases())
    result = subprocess.run(
        ["node", "--input-type=module", "--eval", NODE], cwd=ROOT,
        input=json.dumps(inputs), encoding="utf-8", stdout=subprocess.PIPE, check=True, timeout=30,
    )
    actual = json.loads(result.stdout)
    if len(actual) != len(inputs):
        raise AssertionError(f"Expected {len(inputs)} results, got {len(actual)}")
    for text, args, got in zip(inputs, expected, actual):
        try:
            check(got, *args)
        except (AssertionError, KeyError, TypeError, ValueError, ZeroDivisionError) as exc:
            raise AssertionError(f"{text!a}\n{exc!a}\nReceived {got!a}") from exc
    print(f"PASS {len(inputs)} common-mix claims and witnesses against exact rational grids")


if __name__ == "__main__":
    main()
