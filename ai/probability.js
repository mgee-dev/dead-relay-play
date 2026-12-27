export function rawSurgeChance(state) {
  if (state.peek != null) return Number(state.peek);
  return state.total ? state.surges / state.total : state.refillRisk;
}

export function pulseOutcomes(chance) {
  const out = [];
  if (chance < 1) out.push({ surge: false, weight: 1 - chance });
  if (chance > 0) out.push({ surge: true, weight: chance });
  return out;
}

export function afterPulse(state, rawSurge) {
  return {
    total: state.total - 1,
    surges: state.surges - Number(rawSurge),
    peek: null,
  };
}
