"""Enumerate tiny discovery problems independently. Run with python -B tests/discover-oracle.py."""

import collections
from fractions import Fraction
from functools import lru_cache
from itertools import product
import json
from pathlib import Path
import subprocess


ROOT = Path(__file__).resolve().parents[1]
DRIVER = """
import {readFileSync} from 'node:fs';
import {discover} from './bin/discover.mjs';
for (const plan of JSON.parse(readFileSync(0, 'utf8'))) {
  console.log(JSON.stringify(discover(plan)));
}
"""


@lru_cache(maxsize=None)
def weights(size, target):
    """Lagrange basis at target for observations at indices 1..size."""
    result = []
    for i in range(1, size + 1):
        coefficient = Fraction(1)
        for j in range(1, size + 1):
            if i != j:
                coefficient *= Fraction(target - j, i - j)
        result.append(coefficient)
    return result


def interpolate(values, target):
    y = sum(x * w for x, w in zip(values, weights(len(values), target)))
    if y.denominator != 1:
        raise AssertionError((values, target, y))
    return int(y)


def enumerate_rules(values, end, wide):
    """Yield every matching rule. Several may give the same future."""
    n = len(values)
    future = range(n + 1, end + 1)

    def linear(a, b, lag):
        # A constant offset exists iff all residuals coincide.
        offsets = {values[i] - a * values[i-1] - (b * values[i-2] if b else 0) for i in range(lag, n)}
        if len(offsets) == 1:
            offset = offsets.pop()
            seq = list(values)
            for _ in future:
                seq.append(a * seq[-1] + b * seq[-2] + offset)
            yield tuple(seq[n:]), 'affine' if lag == 1 else 'recurrence'

    for a in (range(-6, 7) if wide else range(-3, 4)):
        yield from linear(a, 0, 1)

    points = values[:8 if wide else 5]
    if all(interpolate(points, i) == values[i-1] for i in range(len(points) + 1, n + 1)):
        yield tuple(interpolate(points, i) for i in future), 'polynomial'

    for p in range(1, n if wide else n // 2 + 1):
        if all(x == values[i % p] for i, x in enumerate(values)):
            yield tuple(values[(i-1) % p] for i in future), 'periodic'

    if n >= 4:
        for a, b in product(range(-4, 5) if wide else range(-2, 3), repeat=2):
            if b:
                yield from linear(a, b, 2)

    if wide and min(values) >= 0 and sorted(values) != list(values):
        for modulus in range(max(2, max(values) + 1), 65):
            for step in range(1, modulus):
                if all((values[0] + i * step) % modulus == x for i, x in enumerate(values)):
                    yield tuple((values[0] + (i-1) * step) % modulus for i in future), 'modular'


def forecasts(values, end, wide=False):
    groups = collections.defaultdict(list)
    for vector, family in enumerate_rules(values, end, wide):
        groups[vector].append(family)
    return dict(groups)


def check(plan, actual, reasons, dependencies):
    def same(label, observed, expected):
        if observed != expected:
            raise AssertionError((plan, label, observed, expected))

    events = plan['events']
    same('history', [r['reason'] for r in actual['history']], reasons)
    same('used', [r['used'] for r in actual['history']], [r == 'used' for r in reasons])
    observations = [e for e, r in zip(events, reasons) if r == 'used']
    same('sources', sorted(actual['sources']), sorted({e['source'] for e in observations}))
    same('dependencies', sorted(actual['dependencies']), sorted(dependencies))

    prefix = list(plan['prefix'])
    end = len(prefix) + plan['horizon']
    available = sorted(set(range(len(prefix) + 1, end + 1)) - {e.get('index') for e in events})
    known = {e['index']: int(e['value']) for e in observations}
    wide = 'expanded' in reasons
    cut = reasons.index('expanded') + 1 if wide else 0
    train = {e.get('index') for e in events[:cut]}
    while len(prefix) + 1 in train and len(prefix) + 1 in known:
        prefix.append(known[len(prefix) + 1])
    n = len(prefix)
    same('fitThrough', actual['fitThrough'], n)
    same('expanded', actual['expanded'], wide)
    consulted = {e['source'] for e, r in zip(events[:cut], reasons[:cut]) if r == 'used'}
    same('refit sources', sorted(actual['refitSources']), sorted(consulted))

    groups = forecasts(prefix, end, wide)
    same('groups', len(actual['candidates']), len(groups))
    ids = {}
    for h in actual['candidates']:
        series = tuple(int(h['predictions'][str(i)]) for i in range(n + 1, end + 1))
        ids[series] = h['id']
        families = groups[series]
        same('representative', h['family'], families[0])
        same('alias count', len(h['aliases']), len(families) - 1)
    same('forecasts', set(ids), set(groups))
    same('distinct ids', len(set(ids.values())), len(groups))

    live = [v for v in groups if all(v[i-n-1] == x for i, x in known.items() if i > n)]
    same('remaining', sorted(actual['remaining']), sorted(ids[v] for v in live))
    same('confirmed', actual['confirmed'], reasons[cut:].count('used') if live else 0)

    # Direct pairwise disagreements, one vote per distinct forecast.
    ranking = []
    for i in available:
        losses = [sum(v[i-n-1] != w[i-n-1] for w in live) for v in live] or [0]
        ranking.append((min(losses), max(losses), -i))
    ranking.sort(reverse=True)
    same('ranking', [(r['guaranteed'], r['possible'], -r['index']) for r in actual['ranking']], ranking)
    nxt = -ranking[0][2] if live and available else None
    purpose = ('distinguish' if ranking[0][1] else 'retest') if nxt else None
    same('next', (actual['next'], actual['purpose']), (nxt, purpose))
    if not live:
        status = 'conflict' if groups else 'unsupported'
    elif len(live) == 1:
        status = 'narrowed'
    else:
        status = 'open' if purpose == 'distinguish' else 'indistinguishable'
    same('status', actual['status'], status)

    contiguous = list(plan['prefix'])
    while len(contiguous) + 1 in known:
        contiguous.append(known[len(contiguous) + 1])
    can_fit = len(contiguous) <= 16 and max(map(abs, contiguous)) <= 10**9
    same('canExpand', actual['canExpand'],
         not live and bool(available) and can_fit and not any('expand' in e for e in events))

    # Interpolate again over the completed grid, including any later observation.
    target = nxt or min(available, default=end + 1)
    points = dict(enumerate(plan['prefix'], 1))
    points.update(known)
    through = max(target - 1, max(points))
    first = interpolate([points.get(i, 0) for i in range(1, through + 1)], target)
    same('witness', actual['witness'],
         dict(index=target, first=str(first), alternative=str(first + 1)))


def main():
    cases = []

    def add(prefix, events=(), reasons=(), dependencies=(), horizon=4):
        plan = dict(version=1, prefix=prefix, events=events, horizon=horizon)
        cases.append((plan, list(reasons), dependencies))

    # Deliberately wrong rule: a fitting prefix determines a unique future.
    stats = collections.Counter()
    expand = {'expand': True}
    for n in range(3, 7):
        for xs in product((-1, 0, 1), repeat=n):
            groups = forecasts(xs, n + 4)
            add(xs)
            if not groups:
                stats['unsupported'] += 1
                add(xs, [expand], ['expanded'])
            elif len(groups) == 1:
                stats['one'] += 1
            else:
                stats['many'] += 1
                if len({v[0] for v in groups}) < len(groups):
                    stats['delayed'] += 1
                    add(xs, horizon=1)
    if stats != dict(unsupported=640, one=246, many=194, delayed=24):
        raise AssertionError(stats)

    # Wider slope, recurrence, wraparound (including a periodic alias), upper bound.
    for xs in ([1, 6, 36, 216, 1296, 7776], [1, 0, 3, 12, 57, 264],
               [1, 4, 2, 0, 3, 1], [62, 1, 4, 7, 10, 13], [63, 1, 4, 7, 10, 13]):
        add(xs, [expand], ['expanded'], horizon=8)

    def row(i, x, source='A', control='pass', independent=True):
        return dict(index=i, value=x, source=source, control=control, independent=independent)

    xs = [1, 2, 4, 8, 16]
    withdraw = {'withdraw': 'A'}
    add(xs, [row(6, '31')], ['used'], ['A'])
    add(xs, [row(6, 32), row(8, 128, 'B')], ['used', 'used'])
    add(xs, [row(6, 32), row(7, 57, 'B')], ['used', 'used'], ['A', 'B'])
    add(xs, [row(6, 32), withdraw], ['invalid-source', 'withdrawn'])
    add(xs, [row(6, 32), row(7, 64, control='fail'), row(8, 128)],
        ['invalid-source', 'failed-control', 'invalid-source'])
    add(xs, [row(6, 32, independent=False), row(7, 64, 'B', 'unknown'), row(8, None, 'C')],
        ['shared-source', 'unknown-control', 'missing'])
    add(xs, [row(6, 32, independent=False)], ['shared-source'], horizon=1)
    add(xs, [row(6, '-' + '9'*60)], ['used'], ['A'])
    add(xs, [row(6, 33), expand], ['used', 'expanded'], ['A'])
    add(xs, [row(6, 33), expand, row(7, 69, 'B')], ['used', 'expanded', 'used'], ['A'])
    add(xs, [row(6, 33), expand, withdraw], ['invalid-source', 'invalid-expansion', 'withdrawn'])
    add(xs, [row(6, 33), expand, row(7, 69, control='fail')],
        ['invalid-source', 'invalid-expansion', 'failed-control'])

    # A gap prevents refitting through index 8. Its value still constrains the rules.
    add(xs, [row(8, 141, 'B'), row(6, 33), expand], ['used', 'used', 'expanded'], ['A'])
    add(xs, [row(8, 275, 'B'), row(6, 33), expand], ['used', 'used', 'expanded'], ['A', 'B'])
    add(xs, [row(8, 275, 'B'), row(6, 33), expand, withdraw],
        ['used', 'invalid-source', 'invalid-expansion', 'withdrawn'], ['B'])
    add(xs, [row(6, 33)], ['used'], ['A'])
    add(xs, [row(6, 33)], ['used'], ['A'], horizon=1)
    add([0]*16, [row(17, 1)], ['used'], ['A'])
    add([1, 2, 4, 8, 16, 33, 69, 141, 276], [expand], ['expanded'])
    add([-1, -1, 0, 1], [row(6, None)], ['missing'], horizon=2)
    add([-1, -1, 0, 1], [row(5, 1), row(6, None)], ['used', 'missing'], ['A'], horizon=2)

    for start in range(0, len(cases), 256):
        batch = cases[start:start + 256]
        results = subprocess.run(
            ['node', '--input-type=module', '-e', DRIVER], cwd=ROOT,
            input=json.dumps([p for p, _, _ in batch]), stdout=subprocess.PIPE,
            encoding='utf-8', check=True, timeout=60,
        ).stdout.splitlines()
        if len(results) != len(batch):
            raise AssertionError('Missing discovery result')
        for (plan, reasons, dependencies), line in zip(batch, results):
            check(plan, json.loads(line), reasons, dependencies)
    print(f"Discovery oracle: {len(cases)} plans, 1080 signed prefixes, "
          f"{stats['many']}/440 fitted prefixes refute uniqueness, "
          f"{stats['delayed']} hide differences at the first step.")


if __name__ == '__main__':
    main()
