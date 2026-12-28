import { privateChance } from "./intel.js?v=item-engine";
import { itemChoices } from "./rules.js?v=item-engine";
import { itemOutcomes } from "./ai/actions.js?v=item-engine";

export const surgeRisk = (view) => {
  const raw = privateChance(view);
  return view.inverted ? 1 - raw : raw;
};

export function routeMetrics(view, self) {
  const risk = surgeRisk(view);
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

const modules = (view) =>
  itemChoices({ ...view, itemLimit: view.itemLimit ?? Infinity });
const pressure = (view) => routeMetrics(view, false).loss;
const weighted = (outcomes, value) =>
  outcomes.reduce((sum, { next, weight }) => sum + weight * value(next), 0);

// These comparisons assume routing to the rival after the listed modules.
// They measure immediate expected power and deliberately omit future play.
function pressureAlternatives(view, legal) {
  const baseline = pressure(view);
  const options = [];
  for (const name of legal) {
    const branches = itemOutcomes(view, name);
    const immediate = weighted(branches, pressure);
    if (immediate > baseline + 0.000001)
      options.push({ items: [name], gain: immediate - baseline });
    for (const follow of new Set(view.hand)) {
      if (
        follow === name ||
        !branches.every(
          ({ next }) => next.hp > 0 && modules(next).includes(follow),
        )
      )
        continue;
      const combined = weighted(branches, (next) =>
        weighted(itemOutcomes(next, follow), pressure),
      );
      // Count a pair only when the second item improves the first. Sorting
      // never treats it as an overall ranking of full-turn strategies.
      if (combined > Math.max(immediate, baseline) + 0.000001)
        options.push({ items: [name, follow], gain: combined - baseline });
    }
  }
  return options
    .sort((a, b) => b.gain - a.gain || a.items.length - b.items.length)
    .slice(0, 2);
}

export function analyzeDecision(note, event) {
  if (!note || !["item", "pulse"].includes(event?.kind)) return null;
  const risk = surgeRisk(note);
  const local = routeMetrics(note, true);
  const rival = routeMetrics(note, false);
  const legal = modules(note);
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
            "With no recorded scan, rotation leaves the public mix and next-pulse odds unchanged.",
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
  const alternatives = pressureAlternatives(note, legal).filter(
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
