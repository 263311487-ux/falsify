"""Cross-check analyzeCohorts offline with exact Python fractions."""
import json
import subprocess
from fractions import Fraction
from itertools import product
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
NODE = """
import { readFileSync } from 'node:fs';
import { analyzeCohorts } from './bin/cohorts.mjs';
const inputs = JSON.parse(readFileSync(0, 'utf8'));
const results = inputs.map(text => analyzeCohorts(text));
console.log(JSON.stringify(results,
  ['groups', 'pooled', 'claim', 'reversal', 'label', 'old', 'new', 'trend']));
"""
LABELS = {
    "zh": ["搜索", "推荐", "广告", "自然", "直播", "邮件"],
    "en": ["Search", "Feed", "Ads", "Organic", "Live", "Email"],
}
CLAIMS = {
    "zh": {"up": "更高", "down": "更低", "equal": "不变"},
    "en": {"up": "higher", "down": "lower", "equal": "unchanged"},
}


def samples():
    # Each row holds old conversions, old visits, new conversions, new visits.
    high, low = (81, 90, 10, 10), (1, 10, 18, 90)
    for size in range(2, 7):
        yield [high, low] + [(1, 3, 2, 3)] * (size - 2)
    yield [high, low, (1, 3, 2, 6)]  # A tie rules out strict reversal.
    yield [high, low, (2, 3, 1, 3)]  # A dissenting last group does too.
    yield [(4, 5, 1, 1), (0, 1, 3, 5)]  # Both rise, pooled rate ties.
    yield [(9, 10, 0, 1), (1, 1, 0, 10)]  # New total is zero conversions.
    # Adjacent fractions differ by 1 / (m * (m - 1)). Pooled counts can be 31 digits.
    m = 10**30 - 1
    near = (m - 2, m - 1, m - 1, m)
    yield [near, near]
    yield [near, (0, 1, 1, 100)]
    # Exercise every pair of group trends, including unchanged rates with new weights.
    yield from product([(0, 2, 1, 2), (2, 3, 1, 4), (1, 2, 2, 4), (1, 1, 3, 3)], repeat=2)


def compare(a, b, c, d):
    delta = Fraction(c, d) - Fraction(a, b)
    trend = "up" if delta > 0 else "down" if delta < 0 else "equal"
    return {"old": f"{a}/{b}", "new": f"{c}/{d}", "trend": trend}


def cases():
    for rows in samples():
        for lang, labels in LABELS.items():
            for swap, reverse in product([False, True], repeat=2):
                groups = []
                for label, (a, b, c, d) in zip(labels, rows):
                    rate = compare(c, d, a, b) if swap else compare(a, b, c, d)
                    groups.append({"label": label, **rate})
                if reverse:
                    groups.reverse()
                # Pool the raw counts before reducing either fraction.
                a, b, c, d = map(sum, zip(*rows))
                pooled = compare(c, d, a, b) if swap else compare(a, b, c, d)
                trends = {group["trend"] for group in groups}
                reversal = (trends == {"up"} and pooled["trend"] == "down" or
                            trends == {"down"} and pooled["trend"] == "up")
                for claim, word in CLAIMS[lang].items():
                    if lang == "zh":
                        text = "".join("{label}渠道旧版转化率为{old}，新版为{new}。".format(**g)
                                       for g in groups) + f"新版总体转化率{word}。"
                    else:
                        text = "".join("{label}: old {old}, new {new}. ".format(**g)
                                       for g in groups) + f"Overall conversion was {word} in the new version."
                    yield text, dict(groups=groups, pooled=pooled, reversal=reversal, claim=claim)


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
        if got != want or got["reversal"] is not want["reversal"]:
            raise AssertionError(f"{text!a}\nExpected {want!a}\nReceived {got!a}")
    print(f"PASS {len(inputs)} bilingual cohort checks against Python fractions.Fraction")


if __name__ == "__main__":
    main()
