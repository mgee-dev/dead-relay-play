import { privateChance } from "../intel.js?v=item-engine";

export function rawSurgeChance(state) {
  return state.carrierRisk ?? (state.total ? privateChance(state) : state.refillRisk);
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
    clues: [],
    ...(state.carrierRisk == null ? {} : { carrierRisk: null }),
  };
}
