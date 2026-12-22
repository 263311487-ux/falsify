"""Cross-check the public --change CLI against Python Decimal, without network access."""
import json
import subprocess
from decimal import Decimal, ROUND_HALF_UP, localcontext
from pathlib import Path
from random import Random


ROOT = Path(__file__).resolve().parents[1]


def examples():
    yield "28000", "11000", 2, ""
    yield "3.75", "4.00", 2, "%"
    yield "3.70", "3.40", 2, "%"
    yield "8", "17", 1, ""
    yield "3", "1", 12, ""
    yield "7.00", "7", 3, "%"
    yield "0.1", "0.3", 0, ""
    yield "0.25", "0", 2, "%"
    yield "9" * 30, "1", 0, ""
    yield "0.000000000001", "9" * 30 + "." + "9" * 12, 12, ""

    rng = Random(1729)
    for places in range(13):
        # At this base an offset of step changes the result by half a
        # displayed unit. Probe both sides of each tie, one count away.
        base = 2 * 10**29
        step = 10**(27 - places)
        for multiple in (-3, -1, 1, 3):
            for offset in (-1, 0, 1):
                yield str(base), str(base + multiple * step + offset), places, ""
        for i in range(18):
            old = Decimal(rng.randrange(1, 10**30)).scaleb(-rng.randrange(13))
            new = Decimal(rng.randrange(10**30)).scaleb(-rng.randrange(13))
            yield f"{old:f}", f"{new:f}", places, "%" if i % 2 else ""


def rows(correct):
    for old, new, places, unit in examples():
        step = Decimal(1).scaleb(-places)
        change = (Decimal(new) - Decimal(old)) * 100 / Decimal(old)
        rounded = change.quantize(step, rounding=ROUND_HALF_UP)
        if rounded.is_zero():
            rounded = abs(rounded)
        # Test the exact correction, then a claim one displayed unit away.
        shown = rounded if correct else rounded + step
        sign = "+" if shown > 0 and unit else ""
        claim = f"{old}{unit} -> {new}{unit} = {sign}{shown:.{places}f}%"
        yield claim, f"{rounded:.{places}f}%"


def run(lines, status):
    result = subprocess.run(
        ["node", "bin/falsify-skill.mjs", "--change", "--json"], cwd=ROOT,
        input="\n".join(lines) + "\n", encoding="utf-8", capture_output=True, timeout=30,
    )
    if result.returncode != {"pass": 0, "fail": 1, "incomplete": 2}[status]:
        raise AssertionError(f"Expected {status}, exit {result.returncode}\n"
                             f"{result.stderr}\n{result.stdout[:800]}")
    report = json.loads(result.stdout)
    if report["status"] != status:
        raise AssertionError(f"Expected {status}, got {report['status']}")
    return report["results"]


def main():
    count = 0
    with localcontext() as ctx:
        # Up to 44 integer digits. Non-ties with denominator < 10**42
        # are at least 1 / (2 * 10**54) from a 12-place rounding boundary.
        ctx.prec = 120
        for correct, status in ((True, "pass"), (False, "fail")):
            cases = list(rows(correct))
            for start in range(0, len(cases), 100):
                lines, expected = zip(*cases[start:start + 100])
                results = run(lines, status)
                if len(results) != len(lines):
                    raise AssertionError(f"Expected {len(lines)} rows, got {len(results)}")
                for line, wanted, row in zip(lines, expected, results):
                    if row["status"] != status or row["expected"] != wanted:
                        raise AssertionError(f"{line} expected {status} and {wanted}, got {row!a}")
                count += len(lines)
    run(["1 -> 2 = 100%", "0 -> 1 = 100%"], "incomplete")
    run(["1 -> 2 = 100%"] * 101, "incomplete")
    print(f"PASS {count} relative changes against Python Decimal and 2 incomplete reports")


if __name__ == "__main__":
    main()
