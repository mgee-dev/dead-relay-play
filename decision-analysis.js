import { privateChance } from "./intel.js?v=item-engine";
import {
  forecastChoices,
  forecastStart,
  forecastStep,
  forecastResult,
} from "./decision-forecast.js?v=recovery-refills";
import { itemOutcomes } from "./ai/actions.js?v=recovery-refills";

export const surgeRisk = (view) => {
  const raw = privateChance(view);
  return view.inverted ? 1 - raw : raw;
};

export function routeMetrics(view, self, risk = surgeRisk(view)) {
  const shield = self ? view.shield : view.rivalShield;
  const power = self ? view.hp : view.rivalHp;
  const loss = shield ? 0 : Math.min(power, view.mult);
  const stops = loss === power ? risk : 0;
  return {
    risk,
    loss: risk * loss,
    shutdown: stops,
    // Jammer retains after either outcome unless the match ends.
    retain: view.skip ? 1 - stops : self ? 1 - risk : 0,
    block: shield ? risk : 0,
  };
}

const weighted = (outcomes, value) =>
  outcomes.reduce((sum, { next, weight }) => sum + weight * value(next), 0);

// Alternatives are fixed sequences that end with a route to the rival if
// play continues. Compare immediate pressure without assigning strategy scores.
function pressureAlternatives(view, legal, evidence, baseline) {
  if (!legal.length) return [];
  const start = forecastStart(view, evidence);
  const options = [];
  for (const name of legal) {
    const branches = forecastStep(start, name);
    const immediate = forecastResult(branches, view.hp).loss;
    if (immediate > baseline + 0.000001)
      options.push({ items: [name], gain: immediate - baseline });
    for (const follow of new Set(view.hand)) {
      if (follow === name) continue;
      const sequence = forecastStep(branches, follow);
      if (!sequence) continue;
      const combined = forecastResult(sequence, view.hp).loss;
      if (combined > Math.max(immediate, baseline) + 0.000001)
        options.push({ items: [name, follow], gain: combined - baseline });
    }
  }
  return options
    .sort((a, b) => b.gain - a.gain || a.items.length - b.items.length)
    .slice(0, 2);
}

// Carry a recorded pre-inversion scan over later actions in the same
// turn. Missing evidence or an intervening queue change ends that inference.
export function inverterObservation(events, notes, index) {
  const event = events[index],
    note = notes[index];
  if (!event || !note?.inverted) return null;
  for (let i = index - 1; i >= 0; i--) {
    const before = events[i];
    if (
      before.actor !== event.actor ||
      before.round !== event.round ||
      before.turn !== event.turn ||
      before.kind !== "item"
    )
      return null;
    if (before.item === "Inverter") {
      const origin = notes[i];
      return origin &&
        !origin.inverted &&
        origin.total === note.total &&
        origin.surges === note.surges &&
        (origin.peek != null || origin.clues.length)
        ? origin
        : null;
    }
    if (["Delay", "Discard", "Generator", "Equilibrium"].includes(before.item))
      return null;
  }
  return null;
}

export function analyzeDecision(note, event, remembered) {
  if (!note || !["item", "pulse"].includes(event?.kind)) return null;
  const evidence = remembered
    ? { ...note, peek: remembered.peek, clues: remembered.clues }
    : note;
  const risk = surgeRisk(evidence);
  const local = routeMetrics(note, true, risk);
  const rival = routeMetrics(note, false, risk);
  const legal = forecastChoices(note);
  const observations = [];
  if (event.kind === "pulse") {
    const self = event.target === event.actor;
    if (self && local.shutdown === 1)
      observations.push(
        "The local route guaranteed immediate shutdown. Routing to the rival avoided that immediate loss.",
      );
    else if (
      !self &&
      local.retain === 1 &&
      local.loss === 0 &&
      rival.loss === 0 &&
      rival.retain === 0
    )
      observations.push(
        "A local route would have kept control with no immediate power loss. The rival route passed control.",
      );
    else if (self && local.risk > 0 && !note.shield)
      observations.push(
        "The local route traded a chance to keep initiative for power risk. A rival route would put that risk on the opposing grid.",
      );
    else if (!self && rival.block)
      observations.push(
        "An incoming Surge could spend the rival Shield. Amplification would not increase damage through it.",
      );
  } else {
    if (!legal.includes(event.item)) return null;
    switch (event.item) {
      case "Repair Pack":
      case "Unstable Battery": {
        const outcomes = itemOutcomes(note, event.item);
        const change = weighted(outcomes, (next) => next.hp - note.hp);
        const danger = weighted(outcomes, (next) => Number(next.hp === 0));
        observations.push(
          "Expected recovery before the roll: " +
            compact(change) +
            " power." +
            (danger
              ? " Immediate shutdown chance: " + percent(danger) + "."
              : ""),
        );
        break;
      }
      case "Shield":
        if (risk === 0)
          observations.push(
            "Shield could not affect this confirmed Clear. Its value was protection on a later route.",
          );
        else
          observations.push(
            "Shield can absorb an entire Surge. Its value depends on where the pulse is routed.",
          );
        break;
      case "Amplifier":
        if (note.rivalShield)
          observations.push(
            "The rival Shield would absorb a whole Surge. Amplification cannot pierce it.",
          );
        else if (note.rivalHp === 1)
          observations.push(
            "One unblocked Surge already shuts down the rival grid. Amplification adds no immediate benefit to that route.",
          );
        break;
      case "Delay":
        if (note.peek == null && !note.clues.length)
          observations.push(
            "With no recorded scan, rotation leaves the public mix and this observation’s next-pulse estimate unchanged.",
          );
        break;
      case "Jammer":
        if (risk === 0 && !note.skip)
          observations.push(
            "A local Clear would already retain control. Jammer buys retention when routing elsewhere.",
          );
        break;
      case "Spyglass":
      case "Spectrum":
      case "Discard":
        observations.push(
          "The information helps only if it changes a useful choice. An exact head read and a window count answer different questions.",
        );
        break;
      default:
        observations.push(
          "Compare the next-pulse estimate with the opportunity cost of spending the module. Effects after this turn are outside the immediate comparison.",
        );
    }
  }
  const alternatives = pressureAlternatives(
    note,
    legal,
    evidence,
    rival.loss,
  ).filter(
    ({ items }) =>
      event.kind !== "item" || items.length > 1 || items[0] !== event.item,
  );
  return { risk, local, rival, observations, alternatives };
}

export const compact = (value) => Number(value.toFixed(2)).toString();
export const percent = (value) => Number((value * 100).toFixed(1)) + "%";
export function publicRisk(frame) {
  if (!frame?.total) return null;
  const share = frame.surges / frame.total;
  return frame.inverted ? 1 - share : share;
}

export function turningPoints(frames) {
  const points = new Map();
  for (let i = 1; i < frames.length; i++) {
    const { event } = frames[i];
    const before = frames[i - 1];
    const labels = [];
    if (
      event?.kind === "pulse" &&
      (event.blocked || event.loss >= 2 || !event.power[event.target])
    )
      labels.push(
        event.blocked
          ? "Shield block"
          : !event.power[event.target]
            ? "Grid offline"
            : "Heavy Surge",
      );
    if (event?.kind === "item" && frames[i].combo.length === 2)
      labels.push("Combination");
    if (event?.kind === "item" && event.change)
      labels.push(event.change > 0 ? "Power restored" : "Power lost");
    const p = publicRisk(before),
      q = publicRisk(frames[i]);
    if (p != null && q != null && Math.abs(p - q) >= 0.24999)
      labels.push("Queue odds changed");
    if (event?.kind === "end") labels.push("Match outcome");
    if (labels.length) points.set(i, labels.join(" · "));
  }
  return points;
}
