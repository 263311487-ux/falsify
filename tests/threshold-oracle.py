"""Cross-check common-share rates and two-channel breakpoints using exact fractions."""
import json
import subprocess
from fractions import Fraction
from itertools import product
from pathlib import Path
from random import Random


ROOT = Path(__file__).resolve().parents[1]
NODE = """
import { readFileSync } from 'node:fs';
import { analyzeCohorts } from './bin/cohorts.mjs';
import { formalize } from './bin/lean-rate.mjs';
const inputs = JSON.parse(readFileSync(0, 'utf8'));
const pick = (obj, keys) => obj && Object.fromEntries(keys.map(key => [key, obj[key]]));
const results = inputs.map(text => {
  const { weighting, share, comparison, threshold, counterexample } = analyzeCohorts(text);
  if (weighting === 'all') {
    const { candidate } = formalize(text);
    return { weighting, candidate, counterexample };
  }
  return { weighting, share: pick(share, ['label', 'value']),
    comparison: pick(comparison, ['old', 'new', 'trend']),
    threshold: pick(threshold, ['label', 'cut', 'below', 'at', 'above', 'constant']) };
});
console.log(JSON.stringify(results));
"""


def ratio(x):
    return f"{x.numerator}/{x.denominator}"


def trend(delta):
    return "up" if delta > 0 else "down" if delta < 0 else "equal"


def rates(rows, x):
    (a, b, c, d), (e, f, g, h) = rows
    return (x * Fraction(a, b) + (1 - x) * Fraction(e, f),
            x * Fraction(c, d) + (1 - x) * Fraction(g, h))


def threshold(rows):
    def change(x):
        old, new = rates(rows, x)
        return new - old

    left, right = change(0), change(1)
    if trend(left) == trend(right):
        return dict(cut=None, below=None, at=None, above=None, constant=trend(left))
    # Interpolate the crossing, then evaluate a point in each nonempty interval.
    cut = -left / (right - left)
    if not 0 <= cut <= 1 or change(cut) != 0:
        raise AssertionError(f"Invalid crossing {cut} for {rows}")
    return dict(cut=ratio(cut), below=trend(change(cut / 2)) if cut > 0 else None,
                at="equal", above=trend(change((1 + cut) / 2)) if cut < 1 else None,
                constant=None)


def tables():
    # Each row gives old conversions, old visits, new conversions, new visits.
    rise, fall, flat = (1, 4, 3, 4), (2, 4, 1, 4), (2, 4, 1, 2)
    yield from product([rise, fall, flat], repeat=2)
    yield (81, 90, 10, 10), (1, 10, 18, 90)
    yield (0, 1, 1, 1), (1, 1, 0, 1)
    m = 10**30 - 1
    near = (m - 2, m - 1, m - 1, m)
    yield near, fall
    yield rise, (m - 1, m, m - 2, m - 1)
    rng = Random(1729)
    for limit in (10, 1000, 2**53 + 100, m):
        for _ in range(4):
            b, d, f, h = (rng.randint(1, limit) for _ in range(4))
            yield ((rng.randint(0, b), b, rng.randint(0, d), d),
                   (rng.randint(0, f), f, rng.randint(0, h), h))


def points(boundary):
    yield Fraction(0)
    yield Fraction(1)
    yield Fraction(2, 7)
    if boundary["cut"] is not None:
        x = Fraction(boundary["cut"])
        if 0 < x < 1:
            yield x
            yield x / 2
            yield (1 + x) / 2
        if x == Fraction(1, 3):
            # One numerator unit either side, with a 400-digit denominator.
            scale = 10**399
            yield Fraction(scale - 1, 3 * scale)
            yield Fraction(scale + 1, 3 * scale)


def cases():
    for i, rows in enumerate(tables()):
        boundary = threshold(rows)
        for x in points(boundary):
            old, new = rates(rows, x)
            comparison = dict(old=ratio(old), new=ratio(new), trend=trend(new - old))
            # Reordering the channels changes the threshold's coordinate system.
            # Naming the other channel changes the supplied share to its complement.
            for step, named in product((1, -1), (0, 1)):
                ordered = threshold(rows[::step])
                share = x if named == 0 else 1 - x
                value = "4/14" if share == Fraction(2, 7) else ratio(share)
                for labels in (("搜索", "推荐"), ("Search", "Feed")):
                    label = labels[named]
                    if labels[0] == "搜索":
                        parts = [f"{name}渠道旧版转化率为{a}/{b}，新版为{c}/{d}。"
                                 for name, (a, b, c, d) in zip(labels, rows)]
                        word = ("更低", "更高", "不变")[i % 3]
                        end = f"假设两版{label}渠道占比均为{value}，新版总体转化率{word}。"
                    else:
                        parts = [f"{name}: old {a}/{b}, new {c}/{d}. "
                                 for name, (a, b, c, d) in zip(labels, rows)]
                        word = ("lower", "higher", "unchanged")[i % 3]
                        end = (f"At a common {label} share of {value}, "
                               f"overall conversion was {word} in the new version.")
                    yield "".join(parts[::step]) + end, dict(
                        weighting="custom", share=dict(label=label, value=ratio(share)),
                        comparison=comparison, threshold=dict(ordered, label=labels[::step][0]))


def universal_cases():
    # For a linear difference on [0,1], testing both endpoints suffices.
    for rows in tables():
        extremes = [rates(rows, Fraction(i)) for i in (0, 1)]
        for claim, zh, en in [("up", "更高", "higher"), ("down", "更低", "lower"),
                              ("equal", "不变", "unchanged")]:
            holds = all(trend(new - old) == claim for old, new in extremes)
            for labels in (("搜索", "推荐"), ("Search", "Feed")):
                if labels[0] == "搜索":
                    parts = [f"{name}渠道旧版转化率为{a}/{b}，新版为{c}/{d}。"
                             for name, (a, b, c, d) in zip(labels, rows)]
                    end = f"无论两版采用哪种相同的渠道占比，新版总体转化率都{zh}。"
                else:
                    parts = [f"{name}: old {a}/{b}, new {c}/{d}. "
                             for name, (a, b, c, d) in zip(labels, rows)]
                    end = f"At every common traffic mix, overall conversion was {en} in the new version."
                yield "".join(parts) + end, (rows, labels[0], claim, holds)


def check_universal(text, want, got):
    rows, label, claim, holds = want
    candidate = "proved" if holds else "refuted"
    if got.get("weighting") != "all" or got.get("candidate") != candidate:
        raise AssertionError(f"Unexpected universal candidate for {text!a}: {got!a}")
    if holds:
        if "counterexample" in got:
            raise AssertionError(f"Spurious counterexample for {text!a}")
        return
    witness = got["counterexample"]
    share = Fraction(witness["share"]["value"])
    if not 0 <= share <= 1 or witness["share"]["label"] != label:
        raise AssertionError(f"Invalid reference share for {text!a}")
    old, new = rates(rows, share)
    expected = dict(old=ratio(old), new=ratio(new), trend=trend(new - old))
    if witness["comparison"] != expected or expected["trend"] == claim:
        raise AssertionError(f"Invalid counterexample for {text!a}: {got!a}")


def main():
    given, universal = list(cases()), list(universal_cases())
    inputs, expected = zip(*(given + universal))
    result = subprocess.run(
        ["node", "--input-type=module", "--eval", NODE], cwd=ROOT,
        input=json.dumps(inputs), encoding="utf-8", stdout=subprocess.PIPE, check=True, timeout=30,
    )
    actual = json.loads(result.stdout)
    if len(actual) != len(inputs):
        raise AssertionError(f"Expected {len(inputs)} results, got {len(actual)}")
    for i, (text, want, got) in enumerate(zip(inputs, expected, actual)):
        if i >= len(given):
            check_universal(text, want, got)
        elif got != want:
            raise AssertionError(f"{text!a}\nExpected {want!a}\nReceived {got!a}")
    print(f"PASS {len(given)} share and threshold checks and {len(universal)} universal candidates "
          "against Python fractions.Fraction")


if __name__ == "__main__":
    main()
