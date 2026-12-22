"""Independently derive audit labels for the fixed synthetic templates only."""
import json
import re
import subprocess
from fractions import Fraction
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def fields(pattern, text):
    match = re.fullmatch(pattern, text, re.ASCII)
    if not match:
        raise AssertionError(f"Outside audit oracle templates: {text!a}")
    return match.groups()


def verdict(correct):
    return ("pass" if correct else "fail"), None


def derive(checker, text, evidence=None):
    # These controls use whole percentages with exact answers. The six
    # abstentions test scope rules, including three unsupported inferences.
    if checker == "check" and evidence is None:
        a, b, op, c, d = fields(r"(\d+)/(\d+) ([=<>]) (\d+)/(\d+)", text)
        if not int(b) or not int(d):
            return "incomplete", "zero-denominator"
        left, right = Fraction(int(a), int(b)), Fraction(int(c), int(d))
        return verdict({"=": left == right, "<": left < right, ">": left > right}[op])

    if checker == "scan":
        # A superscript continues the expression beyond a standalone percentage.
        if evidence is None and re.fullmatch(r"\d+/\d+ = \d+%\u00b2", text):
            return "incomplete", "ambiguous"
        count, total, shown = map(int, fields(r"rate: (\d+)/(\d+) \((\d+)%\)", text))
        correct = Fraction(count, total) == Fraction(shown, 100)
        if evidence is not None:
            if re.fullmatch(r"metric,count,total\nrate,\d+,", evidence):
                return "incomplete", "missing-total"
            source = tuple(map(int, fields(r"rate (\d+)/(\d+)", evidence)))
            # Equal reduced fractions can still describe different observations.
            correct = correct and (count, total) == source
        return verdict(correct)

    if checker == "review" and evidence is None:
        a, b, c, d, subject, shown, inference = fields(
            r"Last week (\d+) of (\d+) requests failed\. "
            r"This week (\d+) of (\d+) requests failed\. "
            r"(Failures|The failure rate) fell by (\d+)%\."
            r"( This proves product quality improved\.)?", text)
        old, new = Fraction(a), Fraction(c)
        if subject == "The failure rate":
            old, new = old / int(b), new / int(d)
        correct = (old - new) / old == Fraction(int(shown), 100)
        if inference:
            # Even a true count change cannot establish product quality.
            return "incomplete", "inference"
        return verdict(correct)

    raise AssertionError(f"Unsupported audit control: {checker!a}, {text!a}, {evidence!a}")


def verify(name, rows, size, abstentions):
    skipped = 0
    for row in rows:
        result = derive(row["checker"], row["input"], row.get("evidence"))
        label = row["expected"], row.get("expectedReason")
        if result != label:
            raise AssertionError(f"{name} {row['id']}: derived {result}, labeled {label}\n{row!a}")
        skipped += result[0] == "incomplete"
    if (len(rows), skipped) != (size, abstentions):
        raise AssertionError(f"{name}: found {len(rows)} controls and {skipped} abstentions")


def main():
    report = subprocess.check_output(
        ["node", "bin/falsify-skill.mjs", "--audit", "--json"], cwd=ROOT,
        stdin=subprocess.DEVNULL, timeout=30)
    contrast = (ROOT / "docs/audit/contrast.json").read_text(encoding="utf-8")
    verify("built-in", json.loads(report)["controls"], 48, 6)
    verify("contrast", json.loads(contrast), 12, 0)
    print("PASS 48 built-in and 12 contrast labels (54 exact checks, 6 abstentions with reasons)")


if __name__ == "__main__":
    main()
