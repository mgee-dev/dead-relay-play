import {
  queueCapacity,
  spectrumMask,
  consumeClues,
} from "./intel.js?v=item-engine";
import { itemChoices } from "./rules.js?v=recovery-refills";
import { itemOutcomes } from "./ai/actions.js?v=recovery-refills";

const bitCounts = new Uint8Array(1 << queueCapacity);
for (let mask = 1; mask < bitCounts.length; mask++)
  bitCounts[mask] = bitCounts[mask >> 1] + (mask & 1);

const mass = (queues) => queues.reduce((sum, [, count]) => sum + count, 0);
const headMass = (queues) =>
  queues.reduce((sum, [mask, count]) => sum + (mask & 1) * count, 0);

function compatibleOrders({ total, surges, peek, clues }) {
  const queues = [];
  for (let mask = 0; mask < 1 << total; mask++) {
    if (
      bitCounts[mask] !== surges ||
      (peek != null && (mask & 1) !== Number(peek))
    )
      continue;
    if (
      (clues ?? []).every(([slots, count]) => bitCounts[mask & slots] === count)
    )
      queues.push([mask, 1]);
  }
  return queues;
}

// Keep displayed information separate from what a player could still infer.
// Displayed information governs eligibility; the posterior governs expected loss.
export const forecastStart = (view, evidence = view) => [
  { view, queues: compatibleOrders(evidence), weight: 1 },
];

export function forecastChoices(view) {
  return itemChoices({ ...view, itemLimit: view.itemLimit ?? Infinity, includeRetired: true });
}

function insertBit(mask, at, bit) {
  const lower = (1 << at) - 1;
  return (mask & lower) | ((mask & ~lower) << 1) | (bit << at);
}

function generatorOrders(queues, total) {
  const counts = new Map();
  for (let clear = 0; clear < total; clear++) {
    for (let surge = 0; surge < total; surge++) {
      if (surge === clear) continue;
      for (const [old, count] of queues) {
        const mask = insertBit(
          insertBit(old, clear - Number(surge < clear), 0),
          surge,
          1,
        );
        counts.set(mask, (counts.get(mask) ?? 0) + count);
      }
    }
  }
  return [...counts];
}

function observedBranches(queues, observe, update) {
  const groups = new Map();
  for (const [mask, count] of queues) {
    const key = observe(mask);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push([mask, count]);
  }
  const total = mass(queues);
  return [...groups].map(([key, group]) => ({
    ...update(key, group),
    weight: mass(group) / total,
  }));
}

function project({ view, queues }, item) {
  if (["Spyglass", "Spectrum", "Discard"].includes(item)) {
    const hand = [...view.hand];
    hand.splice(hand.indexOf(item), 1);
    const after = { ...view, hand, used: [...view.used, item] };
    if (item === "Spyglass")
      return observedBranches(
        queues,
        (mask) => mask & 1,
        (head, group) => ({
          view: { ...after, peek: Boolean(head) },
          queues: group,
        }),
      );
    if (item === "Spectrum")
      return observedBranches(
        queues,
        (mask) => bitCounts[mask & spectrumMask],
        (count, group) => ({
          view: {
            ...after,
            clues: [...(view.clues ?? []), [spectrumMask, count]],
          },
          queues: group,
        }),
      );
    return observedBranches(
      queues,
      (mask) => mask & 3,
      (pair, group) => ({
        view: {
          ...after,
          total: view.total - 1,
          surges: view.surges - (pair & 1),
          peek: Boolean(pair & 2),
          clues: consumeClues(view.clues, Boolean(pair & 1)),
        },
        queues: group.map(([mask, count]) => [mask >> 1, count]),
      }),
    );
  }

  return itemOutcomes(view, item).map(({ next, weight }) => {
    // Inverter changes how the head resolves, but leaves its raw type and
    // position unchanged. Amplifier changes damage only.
    let orders = queues;
    if (item === "Delay")
      orders = queues.map(([mask, count]) => [
        (mask >> 1) | ((mask & 1) << (view.total - 1)),
        count,
      ]);
    if (item === "Generator") orders = generatorOrders(queues, next.total);
    if (item === "Equilibrium") orders = compatibleOrders(next);
    return { view: next, queues: orders, weight };
  });
}

export function forecastStep(branches, item) {
  if (!branches.some(({ view }) => view.hp > 0 && view.rivalHp > 0))
    return null;
  if (
    branches.some(
      ({ view }) =>
        view.hp > 0 &&
        view.rivalHp > 0 &&
        !forecastChoices(view).includes(item),
    )
  )
    return null;
  // A terminal branch stops here. It contributes its item outcome but
  // cannot execute another module or route a pulse.
  return branches.flatMap((branch) =>
    !branch.view.hp || !branch.view.rivalHp
      ? [branch]
      : project(branch, item).map((outcome) => ({
          ...outcome,
          weight: outcome.weight * branch.weight,
        })),
  );
}

export function forecastResult(branches, initialHp) {
  let loss = 0,
    shutdown = 0,
    selfShutdown = 0,
    selfPowerChange = 0;
  for (const { view, queues, weight } of branches) {
    selfPowerChange += weight * (view.hp - initialHp);
    if (!view.hp) {
      selfShutdown += weight;
      continue;
    }
    if (!view.rivalHp || view.rivalShield) continue;
    const size = mass(queues),
      heads = headMass(queues);
    const risk = (view.inverted ? size - heads : heads) / size;
    const damage = Math.min(view.rivalHp, view.mult);
    loss += weight * risk * damage;
    if (damage === view.rivalHp) shutdown += weight * risk;
  }
  return { loss, shutdown, selfShutdown, selfPowerChange };
}

export function forecastSequence(view, items) {
  let branches = forecastStart(view);
  for (const item of items) {
    branches = forecastStep(branches, item);
    if (!branches) return null;
  }
  return forecastResult(branches, view.hp);
}
