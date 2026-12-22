"""Derive mutation, wording and holdout labels for the fixed audit templates."""
import json
import re
import subprocess
from fractions import Fraction
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
GENERATE = """
import { candidatePair } from './bin/mutate.mjs';
const rows = [];
for (const family of ['float', 'ties', 'source', 'points', 'fifth'])
  for (let step = 1; step <= 32; step++) rows.push(...candidatePair(family, step));
console.log(JSON.stringify(rows));
"""


def fields(pattern, text):
    match = re.fullmatch(pattern, text, re.ASCII)
    if not match:
        raise AssertionError(f"Unexpected template: {text!a}")
    return match.groups()


def rounded_percent(value):
    # Round nonnegative magnitudes to the nearest whole display unit, ties up.
    return (value * 100 + Fraction(1, 2)) // 1


def review(text):
    if text.startswith("上周"):
        b, a, d, c, subject, approx, direction, change, amount = fields(
            r"上周(\d+)次请求，失败(\d+)次。本周(\d+)次请求，失败(\d+)次。"
            r"(请求总数|失败次数|失败率)(大约)?(下降|上升)(了|至上周的)(.+)。", text)
        if approx or change == "至上周的":
            return None
    else:
        a, b, c, d, subject, direction, change, amount = fields(
            r"Last week (\d+) of (\d+) requests failed\. This week (\d+) of (\d+) requests failed\. "
            r"(Requests|Failures|The failure rate) (fell|rose) (by about|by|to) (.+)\.", text)
        if change != "by":
            return None
    # Select the quantity before computing a signed change.
    if subject in ("请求总数", "Requests"):
        old, new = Fraction(b), Fraction(d)
    elif subject in ("失败次数", "Failures"):
        old, new = Fraction(a), Fraction(c)
    else:
        old, new = Fraction(int(a), int(b)), Fraction(int(c), int(d))
    delta = new - old if direction in ("上升", "rose") else old - new
    if subject in ("The failure rate", "失败率") and "percentage point" in amount:
        points, = fields(r"(\d+) percentage points?", amount)
        return delta >= 0 and rounded_percent(delta) == int(points)
    if not old:
        return None
    # Word fractions are exact, even when a rounded percentage would agree.
    unit = re.sub(r"^(?:one[ -]|a )", "", amount)
    denominator = {"half": 2, "quarter": 4, "fifth": 5, "一半": 2, "四分之一": 4, "五分之一": 5}
    return delta / old == Fraction(1, denominator[unit])


def derive(checker, text, evidence=None):
    if checker == "check" and evidence is None:
        left, op, right = fields(r"(\d+/\d+) ([=<]) (\d+/\d+)", text)
        x, y = Fraction(left), Fraction(right)
        return x == y if op == "=" else x < y
    if checker == "review" and evidence is None:
        return review(text)
    if checker == "scan":
        if ": " in text:
            name, a, b, shown = fields(r"(sample|rate): (\d+)/(\d+) \((\d+)%\)", text)
            if evidence is not None:
                # A proportional substitution preserves the ratio but changes the record.
                metric, x, y = fields(r"(sample|rate) (\d+)/(\d+)", evidence)
                if (name, int(a), int(b)) != (metric, int(x), int(y)):
                    return False
        else:
            if evidence is not None:
                raise AssertionError("Unexpected evidence for inline percentage")
            a, b, shown = fields(r"(\d+)/(\d+) = (\d+)%", text)
        return rounded_percent(Fraction(int(a), int(b))) == int(shown)
    raise AssertionError(f"Unsupported control: {checker!a}, {text!a}, {evidence!a}")


def verify(name, rows, size):
    if len(rows) != size:
        raise AssertionError(f"{name}: expected {size} controls, got {len(rows)}")
    for row in rows:
        result = derive(row["checker"], row["input"], row.get("evidence"))
        label = {True: "pass", False: "fail", None: "incomplete"}[result]
        if row["expected"] != label:
            raise AssertionError(f"{name}: derived {label} for {row!a}")


def main():
    generated = subprocess.check_output(
        ["node", "--input-type=module", "-e", GENERATE], cwd=ROOT, timeout=30)
    verify("mutation", json.loads(generated), 320)
    for name, size in [("words", 18), ("holdout", 10)]:
        data = (ROOT / "docs/audit" / f"{name}.json").read_text(encoding="utf-8")
        verify(name, json.loads(data), size)
    print("PASS 320 generated mutation labels, 18 wording labels and 10 holdout labels")


if __name__ == "__main__":
    main()
