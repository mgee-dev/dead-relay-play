import { historyItems } from "./match-history.js?v=experience1";
import { readRules, seriesFormats } from "./expansion-rules.js?v=expansion1";
import { createDraft, draftAvailability, draftHands, draftTurn, pickDraft, readDraft } from "./expansion-variants.js?v=expansion1";

export const formats = seriesFormats;
export const formatName = (format) =>
  format === 1 ? "Single match" : "Best of " + format;
export const pacing = ["Cinematic", "Standard", "Rapid"];
export const reactions = [
  "Well played",
  "Nice move",
  "Close one",
  "Good game",
  "Rematch?",
];
export const reactionCooldown = 4000;
const items = historyItems.filter((name) => name !== "Delay");
const id = (value) => typeof value === "string" && /^[0-9a-f]{32}$/.test(value);
const integer = (n, low = 0, high = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(n) && n >= low && n <= high;
const pair = (value, valid) =>
  Array.isArray(value) && value.length === 2 && value.every(valid);
const seat = (value) => value === 0 || value === 1;
export const roomRules = readRules;

const emptyStats = () => ({
  played: 0,
  wins: [0, 0],
  streak: [0, 0],
  best: [0, 0],
  restored: [0, 0],
  starts: [0, 0],
  startingWins: [0, 0],
  used: [0, 0],
  items: items.map(() => [0, 0]),
  turns: 0,
  duration: 0,
  comebacks: 0,
  last: null,
});

export function createExperience(
  settings,
  roomId = crypto.randomUUID().replaceAll("-", ""),
) {
  settings = roomRules(settings);
  if (!settings || !id(roomId)) throw Error("Invalid multiplayer settings");
  return {
    id: roomId,
    epoch: 0,
    phase: "lobby",
    settings,
    ready: [false, false],
    results: [],
    current: null,
    previousStarter: null,
    session: emptyStats(),
  };
}

export const winsNeeded = (state) => Math.floor(state.settings.format / 2) + 1;
export const seriesScore = (state) =>
  state.results.reduce(
    (wins, result) => {
      wins[result.winner]++;
      return wins;
    },
    [0, 0],
  );
export const seriesWinner = (state) => {
  const winner = seriesScore(state).findIndex(
    (wins) => wins >= winsNeeded(state),
  );
  return winner >= 0 ? winner : null;
};
export const rulesLocked = (state) =>
  state.results.length > 0 && seriesWinner(state) === null;

export function setRules(state, settings) {
  const next = roomRules(settings);
  if (
    !state ||
    state.phase !== "lobby" ||
    rulesLocked(state) ||
    !next ||
    JSON.stringify(state.settings) === JSON.stringify(next)
  )
    return false;
  Object.assign(state, {
    settings: next,
    previousStarter: null,
    results: [],
    ready: [false, false],
  });
  state.epoch++;
  return true;
}
export function setReady(state, player, ready, epoch) {
  if (
    state?.phase !== "lobby" ||
    !seat(player) ||
    typeof ready !== "boolean" ||
    epoch !== state.epoch ||
    seriesWinner(state) !== null ||
    state.ready[player] === ready
  )
    return false;
  state.ready[player] = ready;
  return true;
}
export function beginExperienceMatch(state, matchId, draftStarter = 0) {
  if (
    state?.phase !== "lobby" ||
    !state.ready.every(Boolean) ||
    !id(matchId) ||
    seriesWinner(state) !== null ||
    matchId === state.session.last ||
    state.results.some(({ id }) => id === matchId)
  )
    return false;
  const draft = state.settings.expansion?.variant === "draft";
  if (draft && !seat(draftStarter)) return false;
  Object.assign(state, { phase: draft ? "draft" : "match", current: matchId, ready: [false, false] });
  if (draft) state.draft = createDraft(state.settings, draftStarter);
  return true;
}
export function applyDraftPick(state, who, command) {
  return state?.phase === "draft" && command?.matchId === state.current &&
    command.epoch === state.epoch && pickDraft(state.draft, who, command.item, command.step);
}
export function finishDraft(state) {
  if (state?.phase !== "draft" || draftTurn(state.draft) !== null) return null;
  const kits = draftHands(state.draft);
  state.phase = "match";
  delete state.draft;
  return kits;
}
export function returnToRoom(state) {
  if (state?.phase !== "result") return false;
  if (seriesWinner(state) !== null && state.settings.format === 1)
    state.results = [];
  Object.assign(state, {
    phase: "lobby",
    current: null,
    ready: [false, false],
  });
  state.epoch++;
  return true;
}
export function resetSeries(state) {
  if (state?.phase !== "lobby" || !state.results.length) return false;
  state.results = [];
  state.previousStarter = null;
  state.ready = [false, false];
  state.epoch++;
  return true;
}

export function summarizeMatch(record) {
  const { id, winner, initialPower, startedAt, endedAt, events } = record;
  const restored = [0, 0],
    counts = items.map(() => [0, 0]);
  const behind = [false, false];
  let previous = initialPower,
    swing = null,
    largest = 0,
    turns = 0;
  for (const event of events) {
    const gap = event.power[0] - event.power[1];
    if (event.power.every((power) => power > 0)) {
      behind[0] ||= gap <= -2;
      behind[1] ||= gap >= 2;
    }
    if (event.kind === "pulse") turns++;
    const index = items.indexOf(event.item);
    if (event.kind === "item" && index !== -1) counts[index][event.actor]++;
    for (const i of [0, 1])
      restored[i] += Math.max(0, event.power[i] - previous[i]);
    const change = Math.abs(gap - (previous[0] - previous[1]));
    if (change > largest && ["pulse", "item"].includes(event.kind)) {
      largest = change;
      swing = { round: event.round, turn: event.turn, power: [...event.power] };
    }
    previous = event.power;
  }
  return {
    id,
    winner,
    starter: events[0].actor,
    restored,
    items: counts,
    turns,
    duration: endedAt - startedAt,
    comeback: behind[winner],
    swing,
  };
}

export function finishExperienceMatch(state, result) {
  result = readResult(result);
  if (
    state?.phase !== "match" ||
    !result ||
    result.id !== state.current ||
    state.session.last === result.id
  )
    return false;
  state.phase = "result";
  state.results.push(result);
  state.previousStarter = result.starter;
  const {
    winner,
    starter,
    restored,
    items: used,
    turns,
    duration,
    comeback,
  } = result;
  const stats = state.session;
  stats.played++;
  stats.last = result.id;
  stats.wins[winner]++;
  stats.starts[starter]++;
  stats.startingWins[starter] += Number(winner === starter);
  stats.turns += turns;
  stats.duration += duration;
  stats.comebacks += Number(comeback);
  for (const i of [0, 1]) {
    stats.streak[i] = i === winner ? stats.streak[i] + 1 : 0;
    stats.best[i] = Math.max(stats.best[i], stats.streak[i]);
    stats.restored[i] += restored[i];
    for (const [index, count] of used.entries()) {
      stats.items[index][i] += count[i];
      stats.used[i] += count[i];
    }
  }
  return true;
}

function numericRows(value) {
  return Array.isArray(value) &&
    value.length === items.length &&
    value.every((row) => pair(row, integerCount))
    ? value.map((row) => [...row])
    : null;
}
const integerCount = (n) => integer(n);
function readResult(input) {
  if (
    !id(input?.id) ||
    !seat(input.winner) ||
    !seat(input.starter) ||
    !pair(input.restored, integerCount) ||
    !integer(input.turns) ||
    !integer(input.duration) ||
    typeof input.comeback !== "boolean"
  )
    return null;
  const counts = numericRows(input.items);
  const swing = input.swing;
  if (
    !counts ||
    (swing !== null &&
      (!integer(swing?.round, 1) ||
        !integer(swing.turn, 1) ||
        !pair(swing.power, (n) => integer(n, 0, 12))))
  )
    return null;
  return {
    id: input.id,
    winner: input.winner,
    starter: input.starter,
    restored: [...input.restored],
    items: counts,
    turns: input.turns,
    duration: input.duration,
    comeback: input.comeback,
    swing: swing && {
      round: swing.round,
      turn: swing.turn,
      power: [...swing.power],
    },
  };
}

function readSession(input) {
  const output = emptyStats();
  for (const key of Object.keys(output)) {
    const value = input?.[key];
    if (key === "last") {
      if (value !== null && !id(value)) return null;
      output[key] = value;
    } else if (key === "items") {
      output[key] = numericRows(value);
      if (!output[key]) return null;
    } else if (Array.isArray(output[key])) {
      if (!pair(value, integerCount)) return null;
      output[key] = [...value];
    } else {
      if (!integer(value)) return null;
      output[key] = value;
    }
  }
  if (
    output.wins[0] + output.wins[1] !== output.played ||
    output.starts[0] + output.starts[1] !== output.played ||
    output.comebacks > output.played ||
    !!output.played !== !!output.last ||
    [0, 1].some(
      (i) =>
        output.streak[i] > output.best[i] ||
        output.best[i] > output.wins[i] ||
        output.startingWins[i] > Math.min(output.starts[i], output.wins[i]),
    )
  )
    return null;
  return output;
}

export function readExperience(input) {
  if (
    !id(input?.id) ||
    !integer(input.epoch) ||
    !["lobby", "draft", "match", "result"].includes(input.phase) ||
    !pair(input.ready, (ready) => typeof ready === "boolean") ||
    (input.previousStarter !== null && !seat(input.previousStarter)) ||
    (input.phase === "lobby" ? input.current !== null : !id(input.current))
  )
    return null;
  const settings = roomRules(input.settings),
    session = readSession(input.session);
  if (
    !settings ||
    !session ||
    !Array.isArray(input.results) ||
    input.results.length > settings.format
  )
    return null;
  const results = input.results.map(readResult);
  if (
    results.includes(null) ||
    new Set(results.map((result) => result.id)).size !== results.length ||
    (input.phase === "result" && results.at(-1)?.id !== input.current) ||
    (input.phase === "match" && results.some(({ id }) => id === input.current))
  )
    return null;
  const draft = input.phase === "draft" && settings.expansion?.variant === "draft" ? readDraft(input.draft, settings) : null;
  if (input.phase === "draft" && (!draft || draftTurn(draft) === null)) return null;
  const state = {
    id: input.id,
    epoch: input.epoch,
    phase: input.phase,
    settings,
    ready: [...input.ready],
    current: input.current,
    previousStarter: input.previousStarter,
    results,
    session,
    ...(draft ? { draft } : {}),
  };
  if (["match", "draft"].includes(input.phase) && seriesWinner(state) !== null) return null;
  return state;
}

export function roomCommand(input, room) {
  if (!input || !room || input.epoch !== room.epoch) return null;
  if (
    room.phase === "lobby" &&
    input.type === "room-ready" &&
    typeof input.ready === "boolean" &&
    input.ready !== room.ready[1]
  )
    return { type: input.type, epoch: input.epoch, ready: input.ready };
  if (room.phase === "draft" && input.type === "draft-pick" && input.matchId === room.current &&
      input.step === room.draft.picks.length && draftTurn(room.draft) === 1 &&
      draftAvailability(room.draft, input.item) > 0 &&
      !room.draft.picks.some(({ seat, item }) => seat === 1 && item === input.item))
    return { type: input.type, epoch: input.epoch, matchId: input.matchId, step: input.step, item: input.item };
  if (
    room.phase === "result" &&
    input.type === "room-return" &&
    input.matchId === room.current
  )
    return { type: input.type, epoch: input.epoch, matchId: input.matchId };
  return null;
}

export function reactionGate(now = Date.now) {
  let last = -Infinity;
  return (value) => {
    if (!reactions.includes(value)) return false;
    const stamp = now();
    if (stamp - last < reactionCooldown) return false;
    last = stamp;
    return true;
  };
}
