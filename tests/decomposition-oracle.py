"""Check the symmetric Kitagawa decomposition with independent exact arithmetic."""
import json
import subprocess
from fractions import Fraction
from pathlib import Path
from random import Random


ROOT = Path(__file__).resolve().parents[1]
NODE = """
import { readFileSync } from 'node:fs';
import { analyzeCohorts } from './bin/cohorts.mjs';
const inputs = JSON.parse(readFileSync(0, 'utf8'));
const results = inputs.map(text => {
  const { decomposition, weighting, comparison, sensitivity } = analyzeCohorts(text);
  return { decomposition, weighting, comparison, sensitivity };
});
console.log(JSON.stringify(results));
"""


def decompose(rows):
    old_events, old_visits, new_events, new_visits = map(sum, zip(*rows))
    total = Fraction(new_events, new_visits) - Fraction(old_events, old_visits)
    within = mix = new_at_old = old_at_new = Fraction(0)
    for a, b, c, d in rows:
        old_rate, new_rate = Fraction(a, b), Fraction(c, d)
        old_share, new_share = Fraction(b, old_visits), Fraction(d, new_visits)
        within += (old_share + new_share) / 2 * (new_rate - old_rate)
        mix += (old_rate + new_rate) / 2 * (new_share - old_share)
        new_at_old += old_share * new_rate
        old_at_new += new_share * old_rate
    if within + mix != total:
        raise AssertionError(f"Components do not sum to the pooled change for {rows}")
    values = dict(within=within, mix=mix, total=total,
                  newAtOldShares=new_at_old, oldAtNewShares=old_at_new)
    return {key: f"{x.numerator}/{x.denominator}" for key, x in values.items()}


def tables():
    # Raw counts per channel: old conversions and visits, then new conversions and visits.
    high, low = (81, 90, 10, 10), (1, 10, 18, 90)
    yield [high, low]
    yield [high, low, (1, 2, 2, 2)]  # One share stays fixed.
    yield [high, (1, 10, 9, 90)]
    yield [high, (1, 10, 0, 90)]
    yield [(1, 3, 3, 8), (5, 8, 2, 3)]  # Counterexample found by the checker.
    yield [(2, 3, 1, 1), (0, 1, 1, 3)]  # Components cancel exactly.
    yield [(5, 10, 11, 20), (1, 5, 4, 10)]  # Same shares, twice the traffic.
    yield [(1, 3, 2, 6), (9, 12, 3, 4)]  # Only traffic shares change.
    yield [(0, 2, 9, 9), (0, 7, 1, 1)]  # Exact integer changes.
    yield [(1, 4, 1, 4), (4, 5, 4, 5)]
    m = 10**30 - 1
    near = (m - 2, m - 1, m - 1, m)
    yield [near] * 6
    yield [near, (0, 1, 1, 100)]
    rng = Random(1729)
    for size in range(2, 7):
        for limit in (7, 1000, 2**53 + 100, m):
            for _ in range(3):
                rows = []
                for _ in range(size):
                    b, d = rng.randint(1, limit), rng.randint(1, limit)
                    rows.append((rng.randint(0, b), b, rng.randint(0, d), d))
                yield rows


def expected_for(rows, split, weighting):
    a, b, c, d = map(sum, zip(*rows))
    old, new = f"{a}/{b}", f"{c}/{d}"

    def trend(before, after):
        delta = Fraction(after) - Fraction(before)
        return "up" if delta > 0 else "down" if delta < 0 else "equal"

    at_old = trend(old, split["newAtOldShares"])
    at_new = trend(split["oldAtNewShares"], new)
    sensitivity = dict(atOldShares=at_old, atNewShares=at_new, differs=at_old != at_new)
    if weighting == "old":
        new = split["newAtOldShares"]
    if weighting == "new":
        old = split["oldAtNewShares"]
    comparison = dict(old=old, new=new, trend=trend(old, new))
    return dict(decomposition=split, weighting=weighting, comparison=comparison, sensitivity=sensitivity)


def cases():
    for i, original in enumerate(tables()):
        for rows in (original, [(c, d, a, b) for a, b, c, d in original]):
            expected = decompose(rows)
            zh, en = [], []
            for j, (a, b, c, d) in enumerate(rows):
                label = ("搜索", "推荐", "广告", "自然", "直播", "邮件")[j]
                zh.append(f"{label}渠道旧版转化率为{a}/{b}，新版为{c}/{d}。")
                en.append(f"{'ABCDEF'[j]}: old {a}/{b}, new {c}/{d}. ")
            # Reorder complete clauses so labels remain attached to the same counts.
            for step in (1, -1):
                claim = ("更高", "更低", "不变")[i % 3]
                word = ("higher", "lower", "unchanged")[i % 3]
                for basis, prefix in [("actual", ""), ("old", "按旧版渠道占比重算，"), ("new", "按新版渠道占比重算，")]:
                    want = expected_for(rows, expected, basis)
                    start = "Overall" if basis == "actual" else f"At {basis} traffic shares, overall"
                    yield "".join(zh[::step]) + prefix + f"新版总体转化率{claim}。", want
                    yield "".join(en[::step]) + f"{start} conversion was {word} in the new version.", want


def main():
    inputs, expected = zip(*cases())
    result = subprocess.run(
        ["node", "--input-type=module", "--eval", NODE], cwd=ROOT,
        input=json.dumps(inputs), encoding="utf-8", stdout=subprocess.PIPE, check=True, timeout=30,
    )
    actual = json.loads(result.stdout)
    if len(actual) != len(inputs):
        raise AssertionError(f"Expected {len(inputs)} results, got {len(actual)}")
    for text, want, got in zip(inputs, expected, actual):
        if got != want:
            raise AssertionError(f"{text!a}\nExpected {want!a}\nReceived {got!a}")
    print(f"PASS {len(inputs)} decomposition and weighting checks against Python fractions.Fraction")


if __name__ == "__main__":
    main()
