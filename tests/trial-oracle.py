"""Independent arithmetic and explicit scope rules for the 90 trial examples."""
import json
import re
from collections import Counter
from pathlib import Path


# These are manual scope decisions for this collection. We do not evaluate
# longer expressions, even if one equality in them happens to be true.
OUTSIDE = {
    "compound expression or signed count": r"[×÷±√²+−-]",
    "comparison chain": r"[≤<>]|=.*% *=",
    "fractional count": r"\d\.\d+/",
    "bad digit grouping": r"\d,\d{1,2},",
    "no counts": r"^(?!.*(?:/| of ))[^\d]*\d+(?:\.\d+)?%[^\d]*$",
}
COUNT = r"(\d{1,3}(?:,\d{3})+|\d+)"
RATIO = COUNT + r"(?:/| (?:out )?of )" + COUNT
PERCENT = r"(\d+(?:\.\d+)?)%"
DIRECT = RATIO + r" [=≈] " + PERCENT
PAREN = RATIO + r" *\( *(?:占 *)?" + PERCENT + r"\)"
REVERSE = PERCENT + r" *\(" + RATIO + r"\)"
SCALED = COUNT + r" ([a-z]+) / " + COUNT + r" ([a-z]+) \* 100% = " + PERCENT


def derive(text):
    text = text.translate(str.maketrans("（％）", "(%)"))
    for reason, pattern in OUTSIDE.items():
        if re.search(pattern, text):
            return "incomplete", reason

    # For this corpus the surrounding prose has no arithmetic tokens.
    expr = re.sub(r"^[^\d%/=≈()*]+|[^\d%/=≈()*]+$", "", text)
    if match := re.fullmatch(SCALED, expr):
        a, unit, b, other, shown = match.groups()
        if unit != other:
            return "incomplete", "unlike units"
    elif match := re.fullmatch(REVERSE, expr):
        shown, a, b = match.groups()
    elif match := re.fullmatch(DIRECT, expr) or re.fullmatch(PAREN, expr):
        a, b, shown = match.groups()
    else:
        raise ValueError(f"Unreviewed template {text!a}")

    n, d = (int(value.replace(",", "")) for value in (a, b))
    places = len(shown.partition(".")[2])
    if places > 6:
        return "incomplete", "excess precision"
    scale = 100 * 10**places
    claimed = int(shown.replace(".", ""))
    if not d or n > d or claimed > scale or max(n, d) >= 10**30:
        return "incomplete", "outside count or rate bounds"

    # One integer unit is the last displayed place. Round ties upward.
    units, remainder = divmod(n * scale, d)
    nearest = units + (2 * remainder >= d)
    return ("pass" if nearest == claimed else "fail"), "exact arithmetic"


def verify(rows):
    if len(rows) != 90 or len({r["input"] for r in rows}) != 90:
        raise ValueError("Expected 90 distinct inputs")
    counts = Counter()
    statuses = Counter()
    for row in rows:
        expected, basis = derive(row["input"])
        if row["checker"] != "scan" or expected != row["expected"]:
            raise AssertionError(f"{row['id']}: derived {expected} by {basis}")
        counts[basis] += 1
        statuses[expected] += 1
    return dict(statuses), dict(counts)


if __name__ == "__main__":
    plan = Path(__file__).resolve().parents[1] / "docs/trial/plan.json"
    result = verify(json.loads(plan.read_text(encoding="utf-8")))
    print("PASS 90 trial labels", result)
