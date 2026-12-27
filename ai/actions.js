import { itemChoices } from "../rules.js?v=ai2";
import {
  afterPulse,
  pulseOutcomes,
  rawSurgeChance,
} from "./probability.js?v=ai2";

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
        const next = { ...after, ...afterPulse(view, removed.surge) };
        return pulseOutcomes(rawSurgeChance(next)).map(({ surge, weight }) => ({
          next: { ...next, peek: surge },
          weight: removed.weight * weight,
        }));
      });
    case "Amplifier":
      return one({ mult: 2 });
    case "Inverter":
      return one({ inverted: true, peek: null });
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
