import { itemOutcomes, legalActions, routes } from "./actions.js?v=item-engine";
import {
  afterPulse,
  pulseOutcomes,
  rawSurgeChance,
} from "./probability.js?v=item-engine";
import { difficultyConfig } from "./difficulty.js?v=ai2";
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
    refill: match.refill ?? 2,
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
  Delay: 0.12,
};
function board(state, policy, personality) {
  if (!state.hp) return -24 - state.max;
  if (!state.rivalHp) return 24 + state.max;
  const low = (n) => (n === 1 ? -0.39 : n === 2 ? -0.13 : 0);
  const guard = 0.51 + personality.shield + (state.hp === 1 ? 0.26 : 0);
  const stock =
    state.hand.reduce((sum, name) => sum + itemValue[name], 0) +
    (state.unknown ?? 0) * 0.31;
  return (
    state.hp -
    state.rivalHp +
    low(state.hp) -
    low(state.rivalHp) +
    (state.shield ? guard : 0) -
    (state.rivalShield ? 0.56 : 0) +
    policy.resources * (stock - state.rivalCount * 0.29)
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

function routeScore(state, target, policy, personality) {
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
    let value = board(next, policy, personality);
    if (next.hp && next.rivalHp) {
      const retained = state.skip || (self && !surge);
      const initiative = 0.26 + personality.initiative;
      value += retained ? initiative : -initiative;
      if (policy.lookAhead) {
        // The next grid chooses its best public route. No hidden modules or
        // next-round order are inferred. Extra space lets a grid accept refills.
        value +=
          (retained ? 1 : -1) *
          policy.lookAhead *
          nextRouteValue(next, retained, initiative);
        if (!next.total) {
          const fit = (count) => Math.min(next.refill, 4 - count);
          value +=
            policy.lookAhead *
            0.36 *
            (fit(next.hand.length + (next.unknown ?? 0)) -
              fit(next.rivalCount));
        }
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
  const personality = personalityConfig(view?.opponent);
  const available = legalActions(view, policy);
  if (!available.length) return { scores: [], nodes: 0 };
  const itemCount = available.length - routes.length;
  const allowance = Math.floor(policy.nodes / Math.max(1, itemCount));
  let nodes = 0;
  const routeValue = (s, target) => routeScore(s, target, policy, personality);
  const bestRoute = (s) =>
    !s.hp || !s.rivalHp
      ? board(s, policy, personality)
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
  const scores = available.map((action) => ({
    action,
    score:
      action.name === "Route"
        ? routeValue(view, action.target)
        : itemValueFor(view, action.name, policy.depth, { left: allowance }),
  }));
  return { scores, nodes };
}

export function decide(view, random) {
  const { scores } = evaluate(view);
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
