import {
  batteryRefillEvery,
  recoveryRefill,
  refillWeights,
} from "./game.js?v=recovery-refills";
import { help, itemRarity } from "./turn.js?v=recovery-refills";
import { canChain } from "./rules.js?v=recovery-refills";

const notes = {
  Spyglass: [
    "No existing exact head scan. Scan before Inverter.",
    "Best when the next type changes your route.",
    "With a mixed queue and no clue, scan before choosing a grid.",
  ],
  Discard: [
    "At least two pulses. Use before Inverter or Amplifier.",
    "Trades a public removal for a private exact replacement read.",
    "Discard a known unwanted Surge, then route based on the new scan.",
  ],
  Jammer: [
    "At most one eligible partner, in either order.",
    "Useful when routing would pass control. A certain local Clear already retains it.",
    "Send a known Surge to the rival and keep the next turn.",
  ],
  Inverter: [
    "Before Amplifier. Clears scans and commits the next pulse.",
    "Turns a known or likely Clear into attack potential. Its committed result remains hidden until routing.",
    "On an all-Clear queue, flip then amplify the head.",
  ],
  Steal: [
    "The rival must hold an item.",
    "Meaningful against a stocked rival. The item is chosen randomly.",
    "With exactly one rival item remaining, steal it to prevent its use.",
  ],
  Shield: [
    "The grid must not already have a Shield.",
    "Absorbs an entire Surge, including an amplified one. Clears never consume it.",
    "Protect a one-power grid before offering the rival control.",
  ],
  Amplifier: [
    "Before routing, after any eligible Inverter. A confirmed Clear blocks it.",
    "Doubles Surge loss, but does not pierce Shield.",
    "A known Surge can take an exposed two-power opponent offline.",
  ],
  "Repair Pack": [
    "Below maximum power. Cannot pair with Unstable Battery.",
    "Guaranteed one-power recovery, capped at maximum.",
    "At one power, use it to reach two without a shutdown risk.",
  ],
  "Unstable Battery": [
    "Below maximum power. Cannot pair with Repair Pack.",
    "Two-in-three chance to gain up to two power, one-in-three chance to lose one.",
    "At two power the losing roll remains survivable. At one power it ends the match.",
  ],
  Equilibrium: [
    "At least two pulses. Before Inverter or Amplifier. Clears scans.",
    "Flattens a skewed queue and randomises the head.",
    "Six Surges in eight become four Surges in eight after the shuffle.",
  ],
  Generator: [
    "Needs two free queue slots. Before Inverter or Amplifier. Clears scans.",
    "Extends the round while keeping the relative order of old pulses. Does not refill stock.",
    "Add a Clear and a Surge to an eight-pulse queue to reach capacity.",
  ],
  Spectrum: [
    "At least three pulses with more than one possible window count. Before Inverter.",
    "Reveals composition in the window. Spyglass can refine the head.",
    "Two Surges in the next three give that window a two-in-three head estimate.",
  ],
};

const after = (first) => ({
  used: [first],
  inverted: first === "Inverter",
  mult: first === "Amplifier" ? 2 : 1,
});
export const itemReference = Object.keys(help).map((name) => {
  const [requirements, tradeoff, example] = notes[name];
  const items = Object.keys(help).filter((other) => other !== name);
  return {
    name,
    effect: help[name],
    rarity: itemRarity[name] ?? "Common",
    chance:
      name === "Unstable Battery"
        ? 100 / batteryRefillEvery
        : refillWeights[name],
    requirements,
    tradeoff,
    example,
    after: items.filter((other) =>
      canChain(after(name), name === "Discard" ? true : null, other),
    ),
    before: items.filter((other) =>
      canChain(after(other), other === "Discard" ? true : null, name),
    ),
  };
});
const healingOdds = (round) => {
  const { repairWeight, batteryEvery } = recoveryRefill(round);
  const baseTotal = Object.values(refillWeights).reduce((sum, n) => sum + n, 0);
  const total = baseTotal - refillWeights["Repair Pack"] + repairWeight;
  const pack = ((100 * (1 - 1 / batteryEvery) * repairWeight) / total).toFixed(1);
  return pack + "% Repair Pack and " + (100 / batteryEvery).toFixed(1) + "% Battery";
};
export const refillExplanation =
  "These rates describe a refill where every item is eligible and inventory weights are equal. " +
  "Eligible Battery rolls independently at 1 in " +
  batteryRefillEvery +
  ". Other items use the remaining weighted pool. " +
  "An eligible held item gets one share of its base weight, a recently dealt absent item gets two, and other items get three. " +
  "A refill avoids repeats within the draw and a third copy in hand. Battery cannot be drawn while held, and one-power grids skip both repair modules. " +
  "In ordinary matches, rounds 3–4 start from " +
  healingOdds(3) +
  ", and rounds 5+ from " +
  healingOdds(5) +
  " before inventory adjustments. Opening hands and authored campaign kits use their own pools.";
