import {
  activeItems,
  integer,
  validName,
} from "./expansion-rules.js?v=expansion1";
import { validEnvironment } from "./environments.js?v=env1";
import { privateChance } from "./intel.js?v=item-engine";
import { itemChoices } from "./rules.js?v=recovery-refills";
import { start, act } from "./game.js?v=expansion1";

export const scenarioKey = "dead-relay.workshop.v1";
export const goalNames = {
  shutdown: "Take the rival grid offline",
  target: "Reduce the rival to the target power",
  verified: "Send a confirmed Surge to the rival",
  survive: "Survive the starting queue",
};
export const exampleScenario = {
  v: 1,
  name: "Verified signal",
  description:
    "Confirm the carrier, amplify it and take the training grid offline.",
  collection: "Training",
  max: 4,
  power: [4, 2],
  hands: [["Spyglass", "Amplifier"], []],
  queue: "SCC",
  queueMode: "authored",
  seed: 275,
  first: "one",
  environment: "dr07",
  modifiers: { shields: [false, false], amp: false, invert: false, jam: false },
  goal: { kind: "shutdown", actions: 3, keep: 2, target: 0 },
};
const isPair = (value, valid) =>
  Array.isArray(value) && value.length === 2 && value.every(valid);
const bool = (n) => typeof n === "boolean";
export const scenarioGoals = Object.keys(goalNames);

export function readScenario(input) {
  if (
    input?.v !== 1 ||
    !validName(input.name) ||
    !validName(input.collection) ||
    typeof input.description !== "string" ||
    input.description.length > 300 ||
    !integer(input.max, 1, 12) ||
    !isPair(input.power, (n) => integer(n, 1, input.max)) ||
    !isPair(
      input.hands,
      (hand) =>
        Array.isArray(hand) &&
        hand.length <= 4 &&
        hand.every((item) => activeItems.includes(item)),
    ) ||
    typeof input.queue !== "string" ||
    !/^[CS]{2,8}$/.test(input.queue) ||
    !["authored", "seeded"].includes(input.queueMode) ||
    !integer(input.seed, 0, 0xffffffff) ||
    !["one", "two"].includes(input.first) ||
    !validEnvironment(input.environment)
  )
    return null;
  const { modifiers: m, goal } = input;
  if (
    !m ||
    !isPair(m.shields, bool) ||
    !["amp", "invert", "jam"].every((key) => bool(m[key])) ||
    (m.amp && m.jam) ||
    !goal ||
    !Object.hasOwn(goalNames, goal.kind) ||
    !integer(goal.actions, 1, 16) ||
    !integer(goal.keep, 1, input.max) ||
    !integer(goal.target, 0, input.max) ||
    (goal.kind === "target" && goal.target >= input.power[1])
  )
    return null;
  const knownDamage =
    input.queue.includes("S") ||
    m.invert ||
    [...input.hands[0], ...input.hands[1]].some((item) =>
      ["Inverter", "Generator", "Equilibrium"].includes(item),
    );
  if (!knownDamage && ["shutdown", "target", "verified"].includes(goal.kind))
    return null;
  if (
    goal.keep > input.power[0] &&
    ![...input.hands[0], ...input.hands[1]].some((item) =>
      ["Repair Pack", "Unstable Battery"].includes(item),
    )
  )
    return null;
  const {
    v,
    name,
    description,
    collection,
    max,
    power,
    hands,
    queue,
    queueMode,
    seed,
    first,
    environment,
  } = input;
  return {
    v,
    name,
    description,
    collection,
    max,
    power: [...power],
    hands: hands.map((hand) => [...hand]),
    queue,
    queueMode,
    seed,
    first,
    environment,
    modifiers: {
      shields: [...m.shields],
      amp: m.amp,
      invert: m.invert,
      jam: m.jam,
    },
    goal: {
      kind: goal.kind,
      actions: goal.actions,
      keep: goal.keep,
      target: goal.target,
    },
  };
}

export function seededRandom(seed) {
  return (n) => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return Math.floor((((x ^ (x >>> 14)) >>> 0) / 2 ** 32) * n);
  };
}
function snapshot(attempt, label, detail) {
  const { match } = attempt;
  const [player, rival] = match.players;
  return {
    label,
    detail,
    power: [player.hp, rival.hp],
    remaining: match.round === 1 ? match.pulses.length : 0,
    surges: match.round === 1 ? match.pulses.filter(Boolean).length : 0,
    hand: [...player.hand],
  };
}
function clearVisual(match) {
  match.item = match.effect = null;
}

export function startScenario(config, now = () => performance.now()) {
  const scenario = readScenario(config);
  if (!scenario) return null;
  const random = seededRandom(scenario.seed);
  const match = {
    max: scenario.max,
    refill: 0,
    itemLimit: 3,
    firstTurn: scenario.first,
    environment: scenario.environment,
    players: [
      { id: "one", name: "Operator" },
      { id: "two", name: "Training grid" },
    ],
  };
  start(match, {
    random,
    initial: { power: scenario.power, hands: scenario.hands },
    recentOpenings: {},
    matchId: "0".repeat(32),
  });
  const queue = [...scenario.queue].map((symbol) => symbol === "S");
  if (scenario.queueMode === "seeded") {
    for (let i = queue.length - 1; i > 0; i--) {
      const j = random(i + 1);
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
  }
  match.pulses = queue.reverse();
  const m = scenario.modifiers;
  match.used = [
    m.invert ? "Inverter" : null,
    m.amp ? "Amplifier" : null,
    m.jam ? "Jammer" : null,
  ].filter(Boolean);
  match.inverted = m.invert;
  match.mult = m.amp ? 2 : 1;
  match.skip = m.jam;
  match.players.forEach((player, i) => {
    player.shield = m.shields[i];
  });
  const attempt = {
    scenario,
    match,
    random,
    now,
    began: now(),
    actions: 0,
    verified: false,
    result: null,
    steps: [],
  };
  attempt.steps.push(snapshot(attempt, "Opening", ""));
  advance(attempt);
  return attempt;
}

export function scenarioView(attempt) {
  const { match, result } = attempt;
  const [player, rival] = match.players;
  const total = match.pulses.length,
    surges = match.pulses.filter(Boolean).length;
  const view = {
    ...match,
    hand: [...player.hand],
    total,
    surges,
    peek: player.peek,
    clues: player.clues,
    rivalCount: rival.hand.length,
    hp: player.hp,
    shield: player.shield,
  };
  const chance = privateChance(view);
  return {
    items: result ? [] : itemChoices(view),
    risk: match.inverted ? 1 - chance : chance,
    total,
    surges,
    player,
    rival,
  };
}

function evaluate(attempt) {
  const {
    scenario: { goal },
    match,
    actions,
    verified,
  } = attempt;
  const [player, rival] = match.players;
  const correct =
    goal.kind === "shutdown"
      ? rival.hp === 0
      : goal.kind === "target"
        ? rival.hp <= goal.target
        : goal.kind === "verified"
          ? verified
          : match.round !== 1 || rival.hp === 0;
  const success = player.hp >= goal.keep && correct;
  const done =
    success ||
    match.phase === "end" ||
    match.round !== 1 ||
    actions >= goal.actions;
  if (done)
    attempt.result = {
      success,
      actions,
      power: player.hp,
      score: success ? 1000 + 20 * player.hp + goal.actions - actions : 0,
      duration: Math.max(0, Math.floor(attempt.now() - attempt.began)),
    };
}

function advance(attempt) {
  const { match, random } = attempt;
  evaluate(attempt);
  for (let i = 0; !attempt.result && match.turn === "two" && i < 4; i++) {
    act(match, match.players[1], "Route", "one", random);
    attempt.steps.push(snapshot(attempt, "Training grid routed", match.last));
    clearVisual(match);
    evaluate(attempt);
  }
}

export function actScenario(attempt, action, target = "two") {
  if (!attempt || attempt.result || attempt.match.turn !== "one") return false;
  const { match, random } = attempt;
  const view = scenarioView(attempt);
  if (action !== "Route" && !view.items.includes(action)) return false;
  if (!act(match, match.players[0], action, target, random)) return false;
  attempt.actions++;
  if (
    action === "Route" &&
    target === "two" &&
    view.risk === 1 &&
    match.effect?.surge
  )
    attempt.verified = true;
  const label =
    action === "Route"
      ? target === "two"
        ? "Routed to rival"
        : "Routed locally"
      : action;
  attempt.steps.push(
    snapshot(
      attempt,
      label,
      action === "Route" || action === "Discard" ? match.last : "",
    ),
  );
  clearVisual(match);
  advance(attempt);
  return true;
}
