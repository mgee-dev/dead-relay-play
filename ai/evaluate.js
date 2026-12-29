import { refillLimit } from "../expansion-variants.js?v=expansion1";
import { publicForecast, raceValue } from "./forecast.js?v=item-review";
import { itemOutcomes, legalActions, routes } from "./actions.js?v=expansion1";
import {
  afterPulse,
  pulseOutcomes,
  rawSurgeChance,
} from "./probability.js?v=expansion1";
import { difficultyConfig } from "./difficulty.js?v=expansion1";
import { personalityConfig } from "./personality.js?v=ai2";

// The game owns this adapter. Planning receives only a copy of the available
// information, with no references to the queue, opponent's hand or scan.
export function observe(match, player) {
  if (match.phase !== "play" || match.turn !== player.id || !player.hp)
    return null;
  const rival = match.players.find((p) => p.id !== player.id && p.hp > 0);
  if (!rival) return null;
  const futureSize = match.roundSize ?? Math.min(8, match.round + 4);
  return {
    ...(match.campaign ? { campaign: true } : {}),
    total: match.pulses.length,
    surges: match.pulses.filter(Boolean).length,
    peek: player.peek,
    ...(player.clues?.length
      ? { clues: player.clues.map((clue) => [...clue]) }
      : {}),
    hp: player.hp,
    max: match.max,
    rivalHp: rival.hp,
    shield: player.shield,
    rivalShield: rival.shield,
    hand: [...player.hand],
    rivalCount: rival.hand.length,
    used: [...match.used],
    itemLimit: match.itemLimit ?? 3,
    inverted: match.inverted,
    mult: match.mult,
    skip: match.skip,
    refillRisk:
      match.pulseDistribution === "variable"
        ? 0.5
        : Math.ceil(futureSize / 2) / futureSize,
    refill: match.expansion
      ? Math.min(refillLimit(match, match.round + 1), Math.ceil((match.reserve ?? 20) / 2))
      : match.refill ?? 2,
    ...(match.expansion ? { capacity: match.expansion.capacity } : {}),
    ...(match.difficulty === "Expert" && match.inverted && player.carrierRisk != null
      ? { carrierRisk: player.carrierRisk } : {}),
    difficulty: match.difficulty,
    opponent: match.opponent,
  };
}

const itemValue = {
  Spyglass: 0.23,
  Discard: 0.27,
  Jammer: 0.32,
  Inverter: 0.22,
  Steal: 0.29,
  Shield: 0.39,
  Amplifier: 0.31,
  "Repair Pack": 0.47,
  "Unstable Battery": 0.34,
  Equilibrium: 0.21,
  Generator: 0.17,
  Spectrum: 0.16,
};
function board(state, policy, personality, strategic = false) {
  if (!state.hp) return -24 - state.max;
  if (!state.rivalHp) return 24 + state.max;
  const low = (n) => (n === 1 ? -0.39 : n === 2 ? -0.13 : 0);
  const guard = 0.51 + personality.shield + (state.hp === 1 ? 0.26 : 0);
  const count = state.hand.length + (state.unknown ?? 0);
  const stock =
    state.hand.reduce(
      (sum, name, index) =>
        sum +
        (itemValue[name] ?? 0) *
          (strategic && state.hand.indexOf(name) !== index ? 0.58 : 1),
      0,
    ) +
    (state.unknown ?? 0) * 0.31;
  // Evaluate room for replenishment even when the current route does not end a round.
  const room = (held) => Math.min((state.capacity ?? 4) - held, state.refill);
  const refill = strategic
    ? (0.29 * (room(count) - room(state.rivalCount))) / (1 + state.total * 1.5)
    : 0;
  return (
    state.hp -
    state.rivalHp +
    low(state.hp) -
    low(state.rivalHp) +
    (state.shield ? guard : 0) -
    (state.rivalShield ? 0.56 : 0) +
    (strategic
      ? raceValue(state.hp, state.rivalHp, state.shield, state.rivalShield)
      : 0) +
    policy.resources * (stock - state.rivalCount * 0.29 + refill)
  );
}

function nextRouteValue(state, retained, initiative) {
  const risk = rawSurgeChance(state);
  const power = retained ? state.hp : state.rivalHp;
  const exposed = retained ? state.rivalHp : state.hp;
  const protectedGrid = retained ? state.shield : state.rivalShield;
  const protectedTarget = retained ? state.rivalShield : state.shield;
  const cost = (shield, hp) =>
    shield ? 0.44 : hp === 1 ? 3.2 : hp === 2 ? 1.3 : 1;
  const retain =
    (1 - 2 * risk) * initiative - risk * cost(protectedGrid, power);
  const send = risk * cost(protectedTarget, exposed) - initiative;
  return Math.max(retain, send);
}

function routeScore(
  state,
  target,
  policy,
  personality,
  strategic,
  forecast,
  opportunities,
  confidence,
) {
  let score = 0;
  const self = target === "self";
  for (const { surge: raw, weight } of pulseOutcomes(rawSurgeChance(state))) {
    const surge = raw !== state.inverted;
    const next = { ...state, ...afterPulse(state, raw) };
    if (surge) {
      if (self) {
        if (next.shield) next.shield = false;
        else next.hp = Math.max(0, next.hp - state.mult);
      } else {
        if (next.rivalShield) next.rivalShield = false;
        else next.rivalHp = Math.max(0, next.rivalHp - state.mult);
      }
    }
    let value = board(next, policy, personality, strategic);
    if (next.hp && next.rivalHp) {
      const retained = state.skip || (self && !surge);
      const initiative = 0.26 + personality.initiative;
      if (forecast && next.total) {
        value += policy.lookAhead * confidence * forecast(next, retained);
        if (opportunities) value += opportunities(next, retained);
      } else {
        value += retained ? initiative : -initiative;
        if (policy.lookAhead)
          value +=
            (retained ? 1 : -1) *
            policy.lookAhead *
            nextRouteValue(next, retained, initiative);
      }
      if (!strategic && policy.lookAhead && !next.total) {
        const fit = (count) => Math.min(next.refill, (next.capacity ?? 4) - count);
        value +=
          policy.lookAhead *
          0.36 *
          (fit(next.hand.length + (next.unknown ?? 0)) - fit(next.rivalCount));
      }
      if (self && surge && !state.shield) value -= personality.selfRisk;
    }
    score += weight * value;
  }
  return score;
}

// The per-root allowance keeps sibling candidates independent of enumeration
// order. Every expanded item outcome spends one node; routes are the leaf.
export function evaluate(view) {
  const policy = difficultyConfig(view?.difficulty);
  const identity = personalityConfig(view?.opponent);
  const expert = view?.difficulty === "Expert";
  const personality = expert ? {
    ...identity,
    item: Object.fromEntries(Object.entries(identity.item).map(([name, value]) => [name, 1.18 * value])),
  } : identity;
  // Story missions keep their established forecasts and difficulty. Easy also
  // keeps its original one-module policy.
  const strategic = !view?.campaign && policy.depth > 1;
  const forecast =
    strategic && policy.depth >= 3
      ? publicForecast(view.max, 0.26 + personality.initiative, expert ? 3 : 2)
      : null;
  function choices(state) {
    const actions = legalActions(state, policy);
    if (!strategic) return actions;
    return actions.filter(({ name }) => {
      if (state.peek != null || state.clues?.length) return true;
      if (name === "Equilibrium")
        return state.total % 2 !== 0 || state.surges * 2 !== state.total;
      return true;
    });
  }
  const available = choices(view);
  if (!available.length) return { scores: [], nodes: 0 };
  const itemCount = available.length - routes.length;
  const allowance = Math.floor(
    (strategic ? policy.planningNodes : policy.nodes) / Math.max(1, itemCount),
  );
  let nodes = 0;
  const basicRoute = (s, target) =>
    routeScore(s, target, policy, personality, strategic);
  const optionMemo = new Map();
  function options(next, retained) {
    // Passing control gives the rival an opportunity to use their inventory.
    // Count is public. Treat it as uncertainty, never as particular items.
    if (!retained) {
      const risk = next.surges / next.total;
      const scanValue = 0.32 * risk * (1 - risk);
      const ampValue = next.shield ? 0 : risk * (next.hp === 2 ? 0.58 : 0.2);
      return -(1 - 0.82 ** next.rivalCount) * (scanValue + ampValue);
    }
    if (!next.hand.length) return 0;
    const key = JSON.stringify([
      next.total,
      next.surges,
      next.hp,
      next.rivalHp,
      next.shield,
      next.rivalShield,
      next.hand,
      next.rivalCount,
      next.unknown,
    ]);
    if (optionMemo.has(key)) return optionMemo.get(key);
    const upcoming = {
      ...next,
      used: [],
      inverted: false,
      mult: 1,
      skip: false,
    };
    const best = (view) =>
      view.hp
        ? Math.max(basicRoute(view, "self"), basicRoute(view, "rival"))
        : board(view, policy, personality, strategic);
    const ordinary = best(upcoming);
    let bestUse = ordinary;
    for (const { name } of choices(upcoming).slice(routes.length)) {
      const value = itemOutcomes(upcoming, name).reduce(
        (sum, { next, weight }) => sum + weight * best(next),
        (personality.item[name] ?? 0) - 0.055,
      );
      bestUse = Math.max(bestUse, value);
    }
    const gain = 0.4 * (bestUse - ordinary);
    optionMemo.set(key, gain);
    return gain;
  }
  // Discount public-only routes when the opponent can intervene with modules.
  // Keep this constant across the root so spending a card cannot change it.
  const confidence = 1 / (1 + (view?.rivalCount ?? 0) * 0.09);
  const routeValue = (s, target) =>
    routeScore(
      s,
      target,
      policy,
      personality,
      strategic,
      forecast,
      forecast ? options : null,
      confidence,
    );
  const bestRoute = (s) =>
    !s.hp || !s.rivalHp
      ? board(s, policy, personality, strategic)
      : Math.max(routeValue(s, "self"), routeValue(s, "rival"));
  function itemValueFor(state, name, remaining, budget) {
    let score = 0;
    const outcomes = itemOutcomes(state, name);
    budget.left -= outcomes.length;
    nodes += outcomes.length;
    for (const { next, weight } of outcomes) {
      let value = bestRoute(next);
      if (next.hp && remaining > 1 && budget.left > 0) {
        for (const candidate of legalActions(next, policy).slice(
          routes.length,
        )) {
          if (budget.left < 4) break;
          value = Math.max(
            value,
            itemValueFor(next, candidate.name, remaining - 1, budget),
          );
        }
      }
      score += weight * value;
    }
    return score + (personality.item[name] ?? 0) - 0.055;
  }
  // Check that a complete follow-up layer fits before deepening any branch.
  // Each candidate gets the same allowance across all possible observations.
  function plan(state, name, depth, budget) {
    const outcomes = itemOutcomes(state, name);
    nodes += outcomes.length;
    const branches = outcomes.map(({ next, weight }) => ({
      next,
      weight,
      value: bestRoute(next),
      choices: depth > 1 ? choices(next).slice(routes.length) : [],
    }));
    const followUps = branches.reduce(
      (sum, branch) => sum + branch.choices.length,
      0,
    );
    // Every supported module has at most four distinct outcomes.
    const estimate = 4 * followUps;
    const spare = budget - outcomes.length;
    if (estimate && estimate <= spare) {
      const allowance = Math.floor(spare / followUps);
      for (const branch of branches) {
        for (const { name } of branch.choices)
          branch.value = Math.max(
            branch.value,
            plan(branch.next, name, depth - 1, allowance),
          );
      }
    }
    return (
      branches.reduce((sum, branch) => sum + branch.weight * branch.value, 0) +
      (personality.item[name] ?? 0) -
      0.055
    );
  }
  const scores = available.map((action) => ({
    action,
    score:
      action.name === "Route"
        ? routeValue(view, action.target)
        : strategic
          ? plan(view, action.name, policy.depth, allowance)
          : itemValueFor(view, action.name, policy.depth, { left: allowance }),
  }));
  return { scores, nodes };
}

export function decide(view, random, inspect) {
  const { scores } = evaluate(view);
  inspect?.(scores);
  if (!scores.length) return null;
  const variation =
    difficultyConfig(view.difficulty).noise *
    personalityConfig(view.opponent).noise;
  let best,
    highest = -Infinity;
  for (const { action, score } of scores) {
    const rank = score + variation * (random(1024) / 512 - 1);
    if (rank > highest) {
      best = action;
      highest = rank;
    }
  }
  return best;
}
