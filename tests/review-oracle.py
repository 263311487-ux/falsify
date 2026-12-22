"""Check Chinese refund reports against exact fractions using the public CLI."""
import json
import subprocess
from collections import Counter
from fractions import Fraction
from pathlib import Path
from random import Random


ROOT = Path(__file__).resolve().parents[1]


def examples():
    # Old refunds, old orders, new refunds, new orders, decimal places
    # (rate, count, points, total), and optional deliberately incorrect claims.
    yield 10, 1000, 8, 800, (0, 0, 2, 0), {"rate": -20, "points": -20}
    # Zero prior refunds leave the change in total orders fully defined.
    yield 0, 240, 3, 300, (2, 1, 2, 0), {}
    yield 0, 240, 3, 300, (2, 1, 2, 0), {"total": "reverse"}
    yield 9, 300, 0, 240, (6, 0, 2, 6), {}
    yield 10, 1000, 8, 400, (1, 2, 3, 1), {}
    # A 20% decrease describes refunds, not orders (down 60%).
    yield 10, 1000, 8, 400, (1, 2, 3, 0), {"total": -20}
    yield 8, 400, 10, 1000, (2, 1, 0, 2), {"count": "reverse"}
    # Both rates display as 1.00% at two places. Use the unrounded rates.
    yield 1004, 100000, 996, 100000, (5, 3, 1, 0), {"points": -1}
    yield 996, 100000, 1004, 100000, (4, 4, 3, 0), {"rate": "offset"}

    rng = Random(1729)
    for places in range(7):
        # Exactly +/- 1.5 last-place units in relative change and +/- 0.5
        # in percentage points. Binary floats can move ties to either side.
        old = 2 * 10**29
        for sign in (-1, 1):
            new = old + sign * 3 * 10**(27 - places)
            yield old, old * 3, new, old * 3, (places,) * 4, {}
            # Vary the denominator alone, first by half a last-place unit,
            # then by a single order. Both signs round to zero in the latter.
            yield 7, old, 7, old + sign * 10**(27 - places), (places,) * 4, {}
            yield 7, old, 7, old + sign, (places,) * 4, {}
            yield 7, old, 7, old + sign, (places,) * 4, {"total": "reverse"}
        for kind in ("rate", "points", "total"):
            total, other = (rng.randint(1000, 1000000) for _ in range(2))
            a, b = rng.randint(1, total), rng.randint(1, other)
            digits = places, (places + 2) % 7, (places + 4) % 7, places
            # A deliberately wrong direction, or a one-unit discrepancy.
            yield a, total, b, other, digits, {kind: "reverse" if places % 2 else "offset"}


def fixed(units, places):
    # units is an integer number of last-place steps.
    digits = str(abs(units)).zfill(places + 1)
    value = digits[:-places] + "." + digits[-places:] if places else digits
    return ("-" if units < 0 else "") + value


def report(a, total, b, other, digits, wrong):
    old, new = Fraction(a, total), Fraction(b, other)
    changes = [
        ("rate", (new / old - 1) * 100 if old else None),
        ("count", (Fraction(b, a) - 1) * 100 if a else None),
        ("points", (new - old) * 100),
        ("total", (Fraction(other, total) - 1) * 100),
    ]
    text = f"上周处理了 {total} 笔订单，退款 {a} 笔。本周处理了 {other} 笔订单，退款 {b} 笔。"
    claims, expected = [], []
    for (kind, value), places in zip(changes, digits):
        label = {"count": "退款量", "total": "订单量"}.get(kind, "退款率")
        suffix = " 个百分点" if kind == "points" else "%"
        if value == 0 and kind not in wrong:
            claims.append(label + "持平")
            expected.append((kind, "pass", None))
            continue
        if value is None:
            shown = 10**places
            down = False
            expected.append((kind, "skipped", None))
        else:
            units = int(abs(value) * 10**places + Fraction(1, 2))
            if value < 0:
                units = -units
            shown = wrong.get(kind, units)
            # A signed integer cannot distinguish an increase rounded to
            # zero from a decrease rounded to zero. Preserve the verb too.
            down = value < 0
            if shown == "reverse":
                shown = -units
                down = not down
            elif shown == "offset":
                shown = units + (-1 if down else 1)
            elif shown:
                down = shown < 0
            status = "pass" if shown == units and value and down == (value < 0) else "fail"
            number = fixed(units, places) + ("" if kind == "points" else "%")
            expected.append((kind, status, number))
        verb = "下降了" if down else "上升了"
        claims.append(f"{label}{verb} {fixed(abs(shown), places)}{suffix}")
    return text + "，".join(claims) + "。", expected


def main():
    counts = Counter()
    for case in examples():
        text, expected = report(*case)
        states = {status for _, status, _ in expected}
        status = "incomplete" if "skipped" in states else "fail" if "fail" in states else "pass"
        result = subprocess.run(
            ["node", "bin/falsify-skill.mjs", "--review", "--json"],
            cwd=ROOT, input=text, encoding="utf-8", capture_output=True, timeout=30,
        )
        if result.returncode != {"pass": 0, "fail": 1, "incomplete": 2}[status]:
            raise AssertionError(f"{text!a} expected {status}, exit {result.returncode}\n"
                                 f"{result.stderr!a}\n{result.stdout[:1000]!a}")
        data = json.loads(result.stdout)
        checks = [(row["kind"], row["status"], row.get("expected")) for row in data["checks"]]
        if data["status"] != status or checks != expected:
            raise AssertionError(f"{text!a}\nExpected {status} {expected!a}\n"
                                 f"Received {data['status']} {checks!a}")
        counts[status] += 1
    print(f"PASS {sum(counts.values())} reports ({counts['pass']} pass, {counts['fail']} fail, "
          f"{counts['incomplete']} incomplete) against Python fractions")


if __name__ == "__main__":
    main()
