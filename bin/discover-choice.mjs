// Restrict experiments to accessible positions (e.g. keep future labels
// sealed). On a repeat check, optionally test farther from the fit.
export function chooseObservation(state, last, stress = false) {
  const choices = state.ranking.filter(r => r.index <= last);
  if (!state.remaining.length || !choices.length) return null;
  if (stress && state.confirmed > 0 && !choices[0].possible)
    return Math.max(...choices.map(r => r.index));
  return choices[0].index;
}
