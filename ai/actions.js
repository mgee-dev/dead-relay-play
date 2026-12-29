import {
  consumeClues,
  rotateClues,
  spectrumMask,
  spectrumOutcomes,
} from "../intel.js?v=item-engine";
import { itemChoices } from "../rules.js?v=recovery-refills";
import {
  afterPulse,
  pulseOutcomes,
  rawSurgeChance,
} from "./probability.js?v=expansion1";

export const routes = [
  Object.freeze({ name: "Route", target: "self" }),
  Object.freeze({ name: "Route", target: "rival" }),
];

export function legalActions(view, settings) {
  if (!view || view.hp <= 0 || view.rivalHp <= 0 || view.total <= 0) return [];
  const items = view.used.length >= settings.items ? [] : itemChoices(view);
  return [
    ...routes,
    ...items.map((name) => ({
      name,
      target: name === "Steal" ? "rival" : null,
    })),
  ];
}

export function itemOutcomes(view, name) {
  const hand = [...view.hand];
  hand.splice(hand.indexOf(name), 1);
  const after = { ...view, hand, used: [...view.used, name] };
  const one = (patch) => [{ next: { ...after, ...patch }, weight: 1 }];
  switch (name) {
    case "Spyglass":
      return pulseOutcomes(rawSurgeChance(view)).map(({ surge, weight }) => ({
        next: { ...after, peek: surge },
        weight,
      }));
    case "Discard":
      return pulseOutcomes(rawSurgeChance(view)).flatMap((removed) => {
        const next = {
          ...after,
          ...afterPulse(view, removed.surge),
          clues: consumeClues(view.clues, removed.surge),
        };
        return pulseOutcomes(rawSurgeChance(next)).map(({ surge, weight }) => ({
          next: { ...next, peek: surge },
          weight: removed.weight * weight,
        }));
      });
    case "Spectrum":
      return spectrumOutcomes(view).map(({ surges, weight }) => ({
        next: {
          ...after,
          clues: [...(view.clues ?? []), [spectrumMask, surges]],
        },
        weight,
      }));
    case "Delay":
      return one({ peek: null, clues: rotateClues(view) });
    case "Generator":
      return one({
        total: view.total + 2,
        surges: view.surges + 1,
        peek: null,
        clues: [],
      });
    case "Equilibrium": {
      const balanced = Math.floor(view.total / 2);
      return view.total % 2
        ? [balanced, balanced + 1].map((surges) => ({
            next: { ...after, surges, peek: null, clues: [] },
            weight: 0.5,
          }))
        : one({ surges: balanced, peek: null, clues: [] });
    }
    case "Amplifier":
      return one({ mult: 2 });
    case "Inverter":
      return one({ inverted: true, peek: null, clues: [],
        ...(view.difficulty === "Expert" ? { carrierRisk: rawSurgeChance(view) } : {}),
      });
    case "Jammer":
      return one({ skip: true });
    case "Shield":
      return one({ shield: true });
    case "Repair Pack":
      return one({ hp: view.hp + 1 });
    case "Unstable Battery":
      return [
        {
          next: { ...after, hp: Math.min(view.max, view.hp + 2) },
          weight: 2 / 3,
        },
        { next: { ...after, hp: view.hp - 1 }, weight: 1 / 3 },
      ];
    case "Steal":
      // The actual item is unknown until the legal action resolves.
      return one({
        rivalCount: view.rivalCount - 1,
        unknown: (view.unknown ?? 0) + 1,
      });
    default:
      throw new Error("Invalid planning item");
  }
}
