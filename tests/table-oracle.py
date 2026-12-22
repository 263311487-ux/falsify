"""Check optional table refinements against independent exact rounding intervals."""
import json
import subprocess
from collections import Counter
from fractions import Fraction
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
UNITS = {"": 1, "thousand": 10**3, "million": 10**6, "billion": 10**9}
INVALID_CELLS = ("", "0", "-3", "1,2", "3e9", "$1200181")
REVIEW = """
import { readFileSync } from 'node:fs';
import { financeReview, refineFinance } from './bin/finance-review.mjs';
const results = JSON.parse(readFileSync(0,'utf8')).map(([text, a, b, power]) => {
  const { finance } = financeReview(text);
  const original = JSON.stringify(finance);
  const table = refineFinance(finance, a, b, power);
  if (JSON.stringify(finance) !== original) throw Error('Changed original review');
  return table;
});
console.log(JSON.stringify(results));
"""


def examples():
    # Earlier and later amounts from the sentence, signed claim, two table
    # cells and the decimal exponent of their common display unit.
    sales = ("1.2 billion", "1.4 billion", "15.2")
    yield (*sales, "1,200,181", "1,382,818", 3)
    yield (*sales, "1,382,818", "1,200,181", 3)
    yield (*sales, "1,200,181", "1,382,818", 0)
    yield (*sales, "1.21", "1.4", 9)
    yield (*sales, "1.21", "1.39", 9)
    yield (*sales, "1.2", "1.38", 9)
    yield (*sales, "1200.181", "1382.818", 6)
    yield (*sales, "1.200181", "1.400000", 9)
    for bad in INVALID_CELLS:
        yield (*sales, bad, "1382818", 3)

    # With every table unit, test values on both sides of both rounding
    # boundaries. A center on the boundary spills outside by half a step.
    for power in (0, 3, 4, 6, 8, 9):
        def cell(n, extra=0):
            point = max(0, power-6) + extra
            digits = str(n * 10**(6+point-power)).zfill(point + 1)
            return digits[:-point] + "." + digits[-point:] if point else digits
        for offset in (-50, -49, 0, 49, 50):
            yield (*sales, cell(1200 + offset), cell(1380), power)
            yield (*sales, cell(1200), cell(1400 + offset), power)
        yield "1400 million", "1.2 billion", "-14.29", cell(1400, 3), cell(1200, 3), power

    # One endpoint of the finer interval is exactly +/-12.5%. Test both
    # rounding bins, with different precisions on the two table columns.
    for new in ("1125.563", "1124.437", "875.438", "874.562"):
        sign = "-" if new.startswith("8") else ""
        for claim in ("12", "13"):
            yield "1.0 thousand", ("0.9" if sign else "1.1") + " thousand", sign + claim, "1000", new, 0
    # Two table units on either side of the midpoint between 0.000001%
    # and 0.000002% would disappear in a binary floating-point conversion.
    base = 2 * 10**28
    for step in (-2, 2):
        yield ("20000000000000000000 billion", "20000000300000000000 billion",
               "0.000002", str(base), str(base + 3 * 10**20 + step), 0)
    # Preserve direction when the rounded magnitude is zero.
    for claim in ("0", "-0"):
        for new in range(998, 1003):
            yield "1 thousand", "1 thousand", claim, "1000", str(new), 0


def level(number, factor):
    value = Fraction(number.replace(",", "")) * factor
    step = Fraction(factor, 10**len(number.partition(".")[2]))
    return value, step


def percent(value, places):
    units = int(abs(value) * 10**places + Fraction(1, 2))
    digits = str(units).zfill(places + 1)
    number = digits[:-places] + "." + digits[-places:] if places else digits
    return ("-" if value < 0 and units else "") + number + "%"


def expected(before, after, claim, a, b, power):
    if a in INVALID_CELLS:
        return {"status": "skipped", "reason": "amount-format"}
    pairs = [level(cell, 10**power) for cell in (a, b)]
    for text, (value, step) in zip((before, after), pairs):
        number, _, unit = text.partition(" ")
        center, width = level(number, UNITS[unit])
        if step >= width:
            return {"status": "skipped", "reason": "not-finer"}
        if abs(value - center) + step / 2 > width / 2:
            return {"status": "skipped", "reason": "outside"}

    (old, dx), (new, dy) = pairs
    direction = -1 if claim.startswith("-") else 1
    places = len(claim.partition(".")[2])
    corners = [direction * 100 * (y / x - 1)
               for x in (old - dx / 2, old + dx / 2)
               for y in (new - dy / 2, new + dy / 2)]
    # Positive directional changes in [left, right) round to the claim.
    target = abs(Fraction(claim))
    radius = Fraction(1, 2 * 10**places)
    left, right = target - radius, target + radius
    if min(corners) > 0 and min(corners) >= left and max(corners) < right:
        status = "pass"
    elif max(corners) <= 0 or max(corners) < left or min(corners) >= right:
        status = "fail"
    else:
        status = "skipped"
    return {"status": status, "reason": "precision" if status == "skipped" else None,
            "direction": direction, "claimed": percent(Fraction(claim), places),
            "expected": percent(100 * (new / old - 1), places)}


def main():
    requests, targets = [], []
    for before, after, claim, a, b, power in examples():
        verb = "decreased" if claim.startswith("-") else "increased"
        sentence = (f"Sales {verb} by {claim.lstrip('-')}% from "
                    f"${before} in 2018 to ${after} in 2019.")
        requests.append([sentence, a, b, power])
        targets.append(expected(before, after, claim, a, b, power))
    result = subprocess.run(
        ["node", "--input-type=module", "-e", REVIEW],
        cwd=ROOT, input=json.dumps(requests), encoding="utf-8", capture_output=True, timeout=30,
    )
    if result.returncode:
        raise AssertionError(result.stderr)
    rows = json.loads(result.stdout)
    if len(rows) != len(requests):
        raise AssertionError("Missing table results")
    counts = Counter()
    for request, target, row in zip(requests, targets, rows):
        if any(row.get(key) != value for key, value in target.items()):
            raise AssertionError(f"{request!a}\nExpected {target!a}\nReceived {row!a}")
        if "expected" in target:
            for key, cell in zip(("old", "now"), request[1:3]):
                found = Fraction(row[key]["value"]), Fraction(row[key]["step"])
                if found != level(cell, 10**request[3]) or row[key]["quote"] != cell:
                    raise AssertionError(f"{request!a}\nWrong scale for {key}: {row[key]!a}")
        counts[row.get("reason", row["status"])] += 1
    print(f"PASS {len(rows)} table cross-checks against Python fractions {dict(counts)}")


if __name__ == "__main__":
    main()
