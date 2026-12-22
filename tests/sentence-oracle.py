"""Check both sales sentence orders against independent exact rounding intervals."""
import json
import subprocess
from collections import Counter
from fractions import Fraction
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
MULTIPLIER = {"": 1, "million": 10**6, "billion": 10**9}

# Earlier amount, later amount, signed percentage. A leading minus selects
# "decreased", including when a small decrease is displayed as zero.
CASES = [
    ("207.0 million", "328.8 million", "59"),
    ("207.0 million", "328.8 million", "58"),
    ("207.0 million", "328.8 million", "58.8"),
    ("207.0 million", "328.8 million", "-59"),
    ("1250.0 million", "1.5000 billion", "20.0"),
    ("1.2500 billion", "1132.50 million", "-9.4"),
    ("1.25 billion", "1132.5 million", "-9.4"),
    ("1.2500 billion", "1132.50 million", "-9.5"),
    ("32000.00", "36200.00", "13.13"),
    ("32000.00", "27800.00", "-13.13"),
    ("100000.00", "156780.00", "56.780"),
    ("4500000.00", "4050000.00", "-10.000000"),
    # With an integer base and three decimal places on the new amount,
    # one endpoint is exactly +12.5% or -12.5%. A singleton intersection
    # with the claimed rounding interval still prevents a definite failure.
    ("1000", "1125.563", "13"),
    ("1000", "1125.563", "12"),
    ("1000", "1124.437", "13"),
    ("1000", "875.438", "-13"),
    ("1000", "874.562", "-13"),
    ("1000", "874.562", "-12"),
    # Both endpoints round to zero. Test direction even at exact equality.
    ("1000", "1000", "0"),
    ("1000", "1001", "0"),
    ("1000", "999", "0"),
    ("1000", "998", "-0"),
    # A wide interval can contain the claim despite neither endpoint matching.
    ("1 million", "2 million", "90"),
    ("1 million", "2 million", "-1"),
    ("0.0 million", "2.0 million", "100"),
]


def amount(text):
    number, _, unit = text.partition(" ")
    factor = MULTIPLIER[unit]
    radius = Fraction(factor, 2 * 10**len(number.partition(".")[2]))
    return Fraction(number) * factor, radius


def percent(value, places):
    units = int(abs(value) * 10**places + Fraction(1, 2))
    digits = str(units).zfill(places + 1)
    number = digits[:-places] + "." + digits[-places:] if places else digits
    return ("-" if value < 0 and units else "") + number + "%"


def expected_finance(before, after, claim):
    old, dx = amount(before)
    new, dy = amount(after)
    if not old:
        return None
    low = 100 * ((new - dy) / (old + dx) - 1)
    high = 100 * ((new + dy) / (old - dx) - 1)
    # Measure change in the direction of the verb. A valid magnitude is
    # strictly positive and in [claim - half a unit, claim + half a unit).
    if claim.startswith("-"):
        low, high = -high, -low
    value = Fraction(claim)
    places = len(claim.partition(".")[2])
    half = Fraction(1, 2 * 10**places)
    left, right = abs(value) - half, abs(value) + half
    if low > 0 and low >= left and high < right:
        status = "pass"
    elif high <= 0 or high < left or low >= right:
        status = "fail"
    else:
        status = "skipped"
    direct = 100 * (new / old - 1)
    return status, percent(value, places), percent(direct, places)


def sentences(before, after, claim):
    verb = "decreased" if claim.startswith("-") else "increased"
    magnitude = claim.lstrip("-")
    old, new = f"${before} in 2018", f"${after} in 2019"
    yield f"Sales {verb} {magnitude}% to {new} compared to {old}."
    yield f"Sales {verb} by {magnitude}% from {old} to {new}."


def main():
    counts = Counter()
    for case in CASES:
        wanted = expected_finance(*case)
        status = wanted[0] if wanted and wanted[0] != "skipped" else "incomplete"
        for text in sentences(*case):
            result = subprocess.run(
                ["node", "bin/falsify-skill.mjs", "--review", "--json"],
                cwd=ROOT, input=text, encoding="utf-8", capture_output=True, timeout=30,
            )
            if result.returncode != {"pass": 0, "fail": 1, "incomplete": 2}[status]:
                raise AssertionError(f"{text} expected {status}, exit {result.returncode}\n"
                                     f"{result.stderr!a}\n{result.stdout[:1000]!a}")
            data = json.loads(result.stdout)
            row = data.get("finance") or {}
            found = (row.get("status"), row.get("claimed"), row.get("expected"))
            if data["status"] != status or (wanted is not None and found != wanted):
                raise AssertionError(f"{text}\nExpected {status} {wanted!a}\n"
                                     f"Received {data['status']} {found!a}")
            counts[status] += 1
    print(f"PASS {sum(counts.values())} sales sentences ({counts['pass']} pass, "
          f"{counts['fail']} fail, {counts['incomplete']} incomplete) against Python fractions")


if __name__ == "__main__":
    main()
