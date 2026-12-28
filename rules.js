import { queueCapacity, spectrumOutcomes } from "./intel.js?v=item-engine";

const jamPairs = ["Inverter", "Shield", "Repair Pack", "Unstable Battery"];
export function canChain(r, peek, action) {
  // Archived decision reviews can still explain the retired module.
  if (action === "Delay" && !r.includeRetired) return false;
  const used = r.used;
  if (used.length >= (r.itemLimit ?? 3) || used.includes(action)) return false;
  // Check the whole turn so an intervening item cannot bypass a restriction.
  if (used.includes("Jammer"))
    return used.length === 1 && jamPairs.includes(action);
  if (action === "Jammer")
    return (
      used.length === 0 || (used.length === 1 && jamPairs.includes(used[0]))
    );
  if (action === "Repair Pack" && used.includes("Unstable Battery"))
    return false;
  if (action === "Unstable Battery" && used.includes("Repair Pack"))
    return false;
  // Commit to the current pulse once it has been modified.
  if (["Discard", "Equilibrium", "Generator", "Delay"].includes(action))
    return !r.inverted && r.mult === 1;
  if (action === "Spectrum") return !r.inverted;
  if (action === "Spyglass") return !r.inverted && peek == null;
  if (action === "Amplifier") return r.mult === 1 && peek !== false;
  if (action === "Inverter") return r.mult === 1 && !r.inverted;
  return true;
}

export function itemChoices({
  hand,
  peek,
  hp,
  max,
  shield,
  total,
  surges,
  clues,
  rivalCount,
  ...turn
}) {
  return [...new Set(hand)].filter((name) =>
    allowsItem(
      turn,
      { peek, hp, max, shield, total, surges, clues, rivalCount },
      name,
    ),
  );
}

export function allowsItem(turn, grid, name) {
  if (!canChain(turn, grid.peek, name)) return false;
  if (name === "Repair Pack" || name === "Unstable Battery")
    return grid.hp < grid.max;
  if (name === "Shield") return !grid.shield;
  if (["Discard", "Equilibrium", "Delay"].includes(name)) return grid.total > 1;
  if (name === "Generator") return grid.total <= queueCapacity - 2;
  if (name === "Spectrum") return spectrumOutcomes(grid).length > 1;
  if (name === "Steal") return grid.rivalCount > 0;
  return true;
}
