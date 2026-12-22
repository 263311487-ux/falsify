// Round the signed ratio to a percentage exactly once, ties away from zero.
// The caller validates that the denominator is positive.
export function percentUnits(numerator, denominator, places) {
  const magnitude = (numerator < 0n ? -numerator : numerator) * 100n * 10n ** BigInt(places);
  const rounded = (2n * magnitude + denominator) / (2n * denominator);
  return numerator < 0n ? -rounded : rounded;
}

export function decimal(value, places) {
  const digits = (value < 0n ? -value : value).toString().padStart(places + 1, '0');
  return (value < 0n ? '-' : '') +
    (places ? digits.slice(0, -places) + '.' + digits.slice(-places) : digits);
}
