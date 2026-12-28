import { start, act } from "./game.js?v=recovery-refills";
import { privateChance } from "./intel.js?v=item-engine";

export const isDrill = (exercise) => !!exercise.setup;
export function startLab(exercise, random) {
  const { setup } = exercise;
  const state = {
    mastery: true,
    max: 4,
    refill: 0,
    firstTurn: "one",
    environment: "dr07",
    itemLimit: setup.limit ?? 3,
    players: [
      { id: "one", name: "Operator" },
      { id: "two", name: "Training grid" },
    ],
  };
  start(state, {
    initial: {
      power: setup.power ?? [4, 4],
      hands: [setup.hand, setup.rival ?? []],
    },
    random,
  });
  state.pulses = [...setup.queue].reverse().map((type) => type === "S");
  const player = state.players[0];
  player.peek = setup.peek ?? null;
  player.clues = setup.clues?.map((pair) => [...pair]) ?? [];
  return { exercise, state, actions: [], result: null };
}

function observation(state) {
  const [you, rival] = state.players;
  const total = state.pulses.length,
    surges = state.pulses.filter(Boolean).length;
  const risk = privateChance({
    total,
    surges,
    peek: you.peek,
    clues: you.clues,
  });
  return {
    total,
    surges,
    risk: state.inverted ? 1 - risk : risk,
    hand: [...you.hand],
    power: you.hp,
    shield: you.shield,
    rivalPower: rival.hp,
    rivalShield: rival.shield,
    skip: state.skip,
    mult: state.mult,
  };
}

function verified(lab, before, after, target, goal) {
  const { actions, exercise } = lab;
  const setup = exercise.setup;
  const used = actions.slice(0, target ? -1 : undefined);
  if (goal.startsWith("save:")) return after.hand.includes(goal.slice(5));
  if (goal.startsWith("combo:")) {
    const [first, second] = goal.slice(6).split(">");
    return (
      used.includes(first) &&
      used.includes(second) &&
      used.indexOf(first) < used.indexOf(second)
    );
  }
  switch (goal) {
    case "scan":
      return used.includes("Spyglass");
    case "retain": {
      if (target === "one")
        return (
          before.risk === 0 ||
          (before.skip && (before.shield || before.power > before.mult))
        );
      return (
        target === "two" &&
        before.skip &&
        (before.risk === 0 ||
          before.rivalShield ||
          before.rivalPower > before.mult)
      );
    }
    case "hit":
      return target === "two" && before.risk === 1 && !before.rivalShield;
    case "double":
      return (
        target === "two" &&
        before.risk === 1 &&
        !before.rivalShield &&
        before.mult === 2
      );
    case "safe":
      return target === "two" || before.shield || before.risk === 0;
    case "guard":
      return before.shield;
    case "healed":
      return before.power > (setup.power?.[0] ?? 4);
    case "blocked":
      return target === "one" && before.risk === 1 && before.shield;
    case "discarded":
      return used.includes("Discard");
    case "added":
      return (
        after.total === setup.queue.length + 2 &&
        after.surges === setup.queue.split("S").length
      );
    case "balanced": {
      const view = target ? before : after;
      return Math.abs(view.total - 2 * view.surges) <= 1;
    }
    case "capacity":
      return after.total === 10;
    case "retained-count":
      return (target ? before : after).total === setup.queue.length;
    case "spectrum":
      return used.includes("Spectrum");
    case "battery":
      return used.includes("Unstable Battery");
    default:
      throw Error("Unknown mastery goal " + goal);
  }
}

export function labAction(lab, action, target, random) {
  if (lab.result || lab.state.turn !== "one") return false;
  const state = lab.state;
  const before = observation(state);
  if (!act(state, state.players[0], action, target ?? "two", random))
    return false;
  lab.actions.push(action);
  if (
    action === "Route" ||
    action === lab.exercise.setup.stop ||
    state.phase === "end"
  ) {
    // Never grade a routed pulse by its revealed type. A later random draw
    // cannot alter a route's score, including its conservation bonuses.
    const after = action === "Route" ? before : observation(state);
    const met = lab.exercise.score.map((goal) =>
      verified(lab, before, after, action === "Route" ? target : null, goal),
    );
    lab.result = { met, stars: met[0] ? met.filter(Boolean).length : 0 };
  }
  return true;
}

export function quizResult(exercise, answers) {
  const met = exercise.questions.map((_, i) => answers[i] === 0);
  return { met, stars: met[0] ? met.filter(Boolean).length : 0 };
}
