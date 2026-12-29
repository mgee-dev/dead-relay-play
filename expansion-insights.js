import {
  activeItems,
  integer,
  readExpansion,
  validName,
  variants,
} from "./expansion-rules.js?v=expansion1";
import { opponents } from "./opponents.js?v=robots1";
import { analyzeHistory, validHistory } from "./match-history.js?v=expansion1";
import { scenarioKeyFor } from "./expansion-content.js?v=expansion1";

export const progressionKey = "dead-relay.progression.expansion.v1";
const levels = ["Easy", "Medium", "Hard", "Expert"];
const matchId = (value) =>
  typeof value === "string" && /^[0-9a-f]{32}$/.test(value);
const stat = (n) => (integer(n, 0) ? n : 0);
const blank = () => ({
  v: 1,
  seen: [],
  streak: 0,
  longest: 0,
  bestSeries: 0,
  competitive: 0,
  comebackRecovery: false,
  modes: [],
  workshop: [],
  accent: "amber",
  robots: Object.fromEntries(
    Object.keys(opponents).map((id) => [
      id,
      {
        matches: 0,
        quickest: null,
        recent: [],
        wins: Object.fromEntries(levels.map((level) => [level, 0])),
      },
    ]),
  ),
});
function readSteps(value) {
  if (!Array.isArray(value) || value.length > 40) return [];
  return value.flatMap((row) =>
    row &&
    typeof row.label === "string" &&
    row.label.length < 48 &&
    typeof row.detail === "string" &&
    row.detail.length < 48 &&
    Array.isArray(row.power) &&
    row.power.length === 2 &&
    row.power.every((hp) => integer(hp, 0, 12)) &&
    integer(row.remaining, 0, 10) &&
    integer(row.surges, 0, row.remaining) &&
    Array.isArray(row.hand) &&
    row.hand.length <= 4 &&
    row.hand.every((item) => activeItems.includes(item))
      ? [
          {
            label: row.label,
            detail: row.detail,
            power: row.power,
            remaining: row.remaining,
            surges: row.surges,
            hand: row.hand,
          },
        ]
      : [],
  );
}
function restore(input) {
  const state = blank();
  if (input?.v !== 1) return state;
  for (const key of ["streak", "longest", "bestSeries", "competitive"])
    state[key] = stat(input[key]);
  state.comebackRecovery = input.comebackRecovery === true;
  if (Array.isArray(input.seen))
    state.seen = [...new Set(input.seen.filter(matchId))].slice(-512);
  if (Array.isArray(input.modes))
    state.modes = [
      ...new Set(input.modes.filter((name) => Object.hasOwn(variants, name))),
    ];
  if (["amber", "oxide", "copper"].includes(input.accent))
    state.accent = input.accent;
  if (Array.isArray(input.workshop))
    state.workshop = input.workshop
      .slice(0, 32)
      .filter(
        (row) =>
          row &&
          typeof row.key === "string" &&
          row.key.length < 1600 &&
          integer(row.score, 0, 1256) &&
          integer(row.actions, 0, 16) &&
          integer(row.duration, 0) &&
          ["shutdown", "target", "verified", "survive"].includes(row.goal),
      )
      .map((row) => ({
        key: row.key,
        score: row.score,
        actions: row.actions,
        duration: row.duration,
        goal: row.goal,
        name: validName(row.name) ? row.name : "Workshop challenge",
        steps: readSteps(row.steps),
      }));
  for (const [id, robot] of Object.entries(state.robots)) {
    const source = input.robots?.[id];
    robot.matches = stat(source?.matches);
    robot.quickest = integer(source?.quickest, 1) ? source.quickest : null;
    if (Array.isArray(source?.recent))
      robot.recent = source.recent
        .filter((won) => typeof won === "boolean")
        .slice(-12);
    for (const level of levels) robot.wins[level] = stat(source?.wins?.[level]);
  }
  return state;
}

export function progressionStore(storage) {
  let state;
  try {
    state = restore(JSON.parse(storage?.getItem(progressionKey) ?? "null"));
  } catch {
    state = blank();
  }
  function save() {
    try {
      storage?.setItem(progressionKey, JSON.stringify(state));
    } catch {}
  }
  function consume(record) {
    if (
      !record ||
      record.campaign ||
      state.seen.includes(record.id) ||
      !validHistory(record)
    )
      return false;
    state.seen.push(record.id);
    if (state.seen.length > 512) state.seen.shift();
    const variant = record.settings.expansion?.variant;
    if (variant && variant !== "classic" && !state.modes.includes(variant))
      state.modes.push(variant);
    const player = record.perspective;
    const victory = player === record.winner;
    if (player !== null) {
      state.streak = victory ? state.streak + 1 : 0;
      state.longest = Math.max(state.longest, state.streak);
      if (victory) {
        const summary = analyzeHistory(record).players[player];
        state.comebackRecovery ||=
          summary.restored >= 2 &&
          record.events.some(
            ({ power }) => power[1 - player] - power[player] >= 2,
          );
      }
    }
    if (record.mode === "online" || record.mode === "shared")
      state.competitive++;
    const robot = state.robots[record.opponent];
    if (record.mode === "solo" && robot && levels.includes(record.difficulty)) {
      robot.matches++;
      robot.recent = [...robot.recent, victory].slice(-12);
      if (victory) {
        robot.wins[record.difficulty]++;
        const turns = record.events.at(-1).turn;
        robot.quickest = Math.min(turns, robot.quickest ?? turns);
      }
    }
    return true;
  }
  function ingest(records) {
    let changed = false;
    for (const match of [...records].sort((a, b) => a.endedAt - b.endedAt))
      changed = consume(match) || changed;
    const completed = groupedSeries(records).filter(
      (series) =>
        series.winner !== null &&
        series.winner === series.perspective &&
        series.format > 1,
    );
    const best = Math.max(
      state.bestSeries,
      ...completed.map((series) => series.format),
    );
    if (best !== state.bestSeries) {
      state.bestSeries = best;
      changed = true;
    }
    if (changed) save();
  }
  return {
    read: () => structuredClone(state),
    get accent() {
      return state.accent;
    },
    ingest,
    solution(scenario) {
      const result = state.workshop.find(
        (row) => row.key === scenarioKeyFor(scenario),
      );
      return result?.steps?.length ? structuredClone(result) : null;
    },
    workshop(attempt) {
      if (!attempt?.result?.success) return false;
      const key = scenarioKeyFor(attempt.scenario);
      const old = state.workshop.find((row) => row.key === key);
      const { score, actions, duration } = attempt.result;
      const best = {
        key,
        score: Math.max(score, old?.score ?? 0),
        actions: Math.min(actions, old?.actions ?? actions),
        duration: Math.min(duration, old?.duration ?? duration),
        goal: attempt.scenario.goal.kind,
        name: attempt.scenario.name,
        steps:
          old && old.score > score && old.steps.length
            ? old.steps
            : readSteps(attempt.steps),
      };
      state.workshop = [
        best,
        ...state.workshop.filter((row) => row.key !== key),
      ].slice(0, 32);
      save();
      return true;
    },
    selectAccent(accent, marks) {
      if (
        !["amber", "oxide", "copper"].includes(accent) ||
        (accent === "oxide" &&
          !marks.some((mark) => mark.id === "carrier" && mark.earned)) ||
        (accent === "copper" &&
          !marks.some(
            (mark) => ["series", "campaign"].includes(mark.id) && mark.earned,
          ))
      )
        return false;
      state.accent = accent;
      save();
      return true;
    },
  };
}

export function achievements(state, official) {
  const rows = [
    [
      "carrier",
      "Carrier literacy",
      "Earn six official Mastery stars or finish a verified-signal Workshop challenge.",
      official.stars >= 6 ||
        state.workshop.some((result) => result.goal === "verified"),
    ],
    [
      "versatile",
      "Versatile operator",
      "Complete two different competitive variants.",
      state.modes.length >= 2,
    ],
    [
      "series",
      "Series operator",
      "Win a complete best-of-three or longer online series.",
      state.bestSeries >= 3,
    ],
    [
      "campaign",
      "Relay restored",
      "Complete the official Campaign.",
      official.campaignComplete,
    ],
    [
      "recovery",
      "Return to power",
      "Win after trailing by two while restoring at least two power.",
      state.comebackRecovery,
    ],
    [
      "contacts",
      "Five contacts",
      "Defeat all five robots in completed matches.",
      Object.values(state.robots).every((robot) =>
        Object.values(robot.wins).some(Boolean),
      ),
    ],
    [
      "expert",
      "Expert clearance",
      "Win an Expert match.",
      Object.values(state.robots).some((robot) => robot.wins.Expert),
    ],
    [
      "streak",
      "Steady hands",
      "Win three personal competitive matches in a row.",
      state.longest >= 3,
    ],
  ];
  return rows.map(([id, name, criterion, earned]) => ({
    id,
    name,
    criterion,
    earned: !!earned,
  }));
}

export function groupedSeries(records) {
  const groups = new Map();
  for (const r of records) {
    const c = r.competition;
    if (!c || c.format === 1) continue;
    const group = groups.get(c.series) ?? {
      room: c.room,
      id: c.series,
      format: c.format,
      perspective: r.perspective,
      legs: new Map(),
      wins: [0, 0],
    };
    if (
      group.room !== c.room ||
      group.format !== c.format ||
      group.perspective !== r.perspective ||
      group.legs.has(c.leg)
    )
      continue;
    group.legs.set(c.leg, r.id);
    group.wins[r.winner]++;
    groups.set(c.series, group);
  }
  return [...groups.values()].map((group) => {
    const candidate = group.wins.findIndex(
      (wins) => wins >= Math.floor(group.format / 2) + 1,
    );
    const sequential = Array.from(
      { length: group.legs.size },
      (_, i) => i + 1,
    ).every((leg) => group.legs.has(leg));
    return {
      ...group,
      winner: candidate < 0 || !sequential ? null : candidate,
    };
  });
}

export function variantOf(record) {
  return record.settings.expansion?.variant ?? "classic";
}
function rulesKey(record) {
  const { firstTurn, alternating, expansion, ...settings } = record.settings;
  return JSON.stringify({
    ...settings,
    starter: alternating ? "alternate" : firstTurn,
    expansion: expansion ? readExpansion(expansion) : null,
  });
}
const rulesLabel = (record) => {
  const s = record.settings;
  const name = s.expansion?.name ?? variants[variantOf(record)].name;
  return (
    name +
    " · " +
    s.max +
    " power · " +
    s.startItems +
    " opening · " +
    (s.refill ?? "auto") +
    " refill · " +
    (s.roundSize ?? "auto") +
    " pulses · " +
    s.distribution +
    " · " +
    (s.itemLimit ?? "unlimited") +
    " per turn · " +
    (s.expansion?.capacity ?? 4) +
    " slots"
  );
};
const tally = (map, key, label, record) => {
  const row = map.get(key) ?? {
    label,
    played: 0,
    personal: 0,
    wins: 0,
    first: 0,
  };
  row.played++;
  row.first += Number(record.events[0].actor === record.winner);
  if (record.perspective !== null) {
    row.personal++;
    row.wins += Number(record.perspective === record.winner);
  }
  map.set(key, row);
};
export function analytics(records, { mode = "", variant = "" } = {}) {
  const rows = [
    ...new Map(records.map((record) => [record.id, record])).values(),
  ].filter(
    (record) =>
      !record.campaign &&
      (!mode || record.mode === mode) &&
      (!variant || variantOf(record) === variant),
  );
  const modes = new Map(),
    settings = new Map(),
    rooms = new Map();
  const items = Object.fromEntries(
    activeItems.map((item) => [
      item,
      { used: 0, dealt: 0, gain: 0, routes: 0, routeSwing: 0 },
    ]),
  );
  const durations = [0, 0, 0, 0];
  let comebacks = 0,
    restored = 0,
    slots = 0,
    occupied = 0,
    tracked = 0;
  for (const record of rows) {
    tally(
      modes,
      record.mode,
      { solo: "Singleplayer", online: "Online", shared: "Pass & Play" }[
        record.mode
      ],
      record,
    );
    tally(settings, rulesKey(record), rulesLabel(record), record);
    if (record.competition)
      tally(
        rooms,
        record.competition.room,
        "Room " + record.competition.room.slice(-6).toUpperCase(),
        record,
      );
    const seconds = (record.endedAt - record.startedAt) / 1000;
    durations[seconds < 60 ? 0 : seconds < 180 ? 1 : seconds < 360 ? 2 : 3]++;
    if (
      record.events.some(
        ({ power }) => power[1 - record.winner] - power[record.winner] >= 2,
      )
    )
      comebacks++;
    restored += analyzeHistory(record).players.reduce(
      (sum, row) => sum + row.restored,
      0,
    );
    if (record.dealt) {
      tracked++;
      activeItems.forEach((item, index) => {
        items[item].dealt += record.dealt[index];
      });
    }
    let previous = record.initialPower,
      turn = 0;
    const pending = [];
    for (const event of record.events) {
      if (event.turn !== turn) {
        pending.length = 0;
        turn = event.turn;
      }
      if (event.kind === "item" && items[event.item]) {
        items[event.item].used++;
        items[event.item].gain +=
          event.power[event.actor] - previous[event.actor];
        pending.push(event.item);
      } else if (event.kind === "pulse") {
        for (const item of pending) {
          items[item].routes++;
          items[item].routeSwing +=
            (event.target === event.actor ? -1 : 1) * event.loss;
        }
        pending.length = 0;
      }
      if (event.kind === "round" && event.held) {
        occupied += event.held[0] + event.held[1];
        slots += 2 * (record.settings.expansion?.capacity ?? 4);
      }
      previous = event.power;
    }
  }
  let wins = 0;
  const latest = [...rows]
    .filter((record) => record.perspective !== null)
    .sort((a, b) => a.endedAt - b.endedAt)
    .slice(-16)
    .map((r, index) => {
      const won = r.perspective === r.winner;
      wins += Number(won);
      return {
        mark: index + 1,
        won,
        date: r.endedAt,
        rate: (wins * 100) / (index + 1),
      };
    });
  return {
    count: rows.length,
    modes: [...modes.values()],
    rules: [...settings.values()],
    rooms: [...rooms.values()],
    items,
    durations,
    comebacks,
    restored,
    slots,
    occupied,
    tracked,
    latest,
    series: groupedSeries(rows).filter((row) => row.winner !== null),
  };
}
