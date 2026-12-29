import { activeItems, readExpansion, seriesFormats } from "./expansion-rules.js?v=expansion1";
import { publicVariant, readDraft, validPublicVariant } from "./expansion-variants.js?v=expansion1";
import { queueCapacity } from "./intel.js?v=item-engine";
import { missionById } from "./campaign-data.js?v=campaign1";
import { validEnvironment } from "./environments.js?v=env1";
import { opponentId, validOpponent } from "./opponents.js?v=robots1";
// Detailed history excludes live hands and scans. Campaign starting kits are public in the briefing.
export const historyKey = "dead-relay.matches.v1";
export const historyLimit = 50;
const storageBudget = 1_000_000; // UTF-16 code units, approximately 2 MiB in localStorage.
export const transferBudget = 3_000_000; // JSON characters, split below the relay packet limit.
const chunkSize = 2200;
export const historyItems = [
  "Spyglass",
  "Discard",
  "Jammer",
  "Inverter",
  "Steal",
  "Shield",
  "Amplifier",
  "Repair Pack",
  "Unstable Battery",
  "Equilibrium",
  "Generator",
  "Spectrum",
  "Delay",
];
const difficulties = ["Easy", "Medium", "Hard", "Expert"];
const modes = ["solo", "online", "shared"];
const seat = (id) => (id === "two" ? 1 : 0);
const int = (x, min, max = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(x) && x >= min && x <= max;
const validSeat = (x) => x === 0 || x === 1;
const validId = (x) => typeof x === "string" && /^[0-9a-f]{32}$/.test(x);
const powers = (r) => r.players.map((p) => p.hp);
const address = (r) => ({
  round: r.round,
  turn: r.history.events.at(-1)?.turn ?? 1,
});

function roundEvent(r, turn) {
  return {
    kind: "round",
    round: r.round,
    turn,
    actor: seat(r.turn),
    total: r.pulses.length,
    surges: r.pulses.filter(Boolean).length,
    power: powers(r),
    ...(r.expansion ? { variantState: publicVariant(r) } : {}),
    ...(r.analyticsEnabled ? { held: r.players.map((p) => p.hand.length) } : {}),
  };
}

export function beginHistory(r, now = Date.now()) {
  const mode = r.shared ? "shared" : r.online ? "online" : "solo";
  const alternating = mode !== "solo" && r.firstTurn === "alternate";
  r.history = {
    id: r.matchId,
    mode,
    ...(r.competition ? { competition: r.competition } : {}),
    ...(r.draftLog ? { draft: r.draftLog } : {}),
    ...(r.campaign
      ? {
          campaign: {
            ...r.campaign,
            startingKits: r.players.map((player) => [...player.hand]),
          },
        }
      : {}),
    ...(validEnvironment(r.environment) ? { environment: r.environment } : {}),
    perspective: mode === "shared" ? null : 0,
    difficulty: mode === "solo" ? r.difficulty : null,
    ...(mode === "solo" ? { opponent: opponentId(r.opponent) } : {}),
    players: r.players.map((p) => p.name),
    startedAt: now,
    endedAt: null,
    winner: null,
    settings: {
      max: r.max,
      startItems: r.startItems ?? 2,
      refill: r.refill ?? null,
      roundSize: r.roundSize ?? null,
      itemLimit: Number.isFinite(r.itemLimit ?? 3) ? (r.itemLimit ?? 3) : null,
      firstTurn: alternating ? r.startingSeat : (r.firstTurn ?? "one"),
      ...(alternating ? { alternating: true } : {}),
      distribution: r.pulseDistribution ?? "balanced",
      ...(r.expansion ? { expansion: r.expansion } : {}),
    },
    initialPower: powers(r),
    events: [roundEvent(r, 1)],
  };
}

export function captureAction(r, actor, action, target, apply, now = Date.now) {
  if (!r.history) return apply();
  const { round, turn } = address(r);
  const before = powers(r);
  const accepted = apply();
  if (!accepted) return false;
  const history = r.history;
  const power = powers(r);
  const row = { round, turn, actor: seat(actor.id), power };
  if (action === "Route") {
    const { grid, surge, amplified, loss } = r.effect;
    Object.assign(row, {
      kind: "pulse",
      target: seat(grid),
      surge,
      amplified,
      loss,
      blocked: surge && !loss,
    });
  } else {
    Object.assign(row, { kind: "item", item: action });
    if (action === "Discard") row.discarded = r.last === "Surge";
    if (action === "Steal") row.target = seat(target);
    if (action === "Generator" || action === "Equilibrium") {
      row.total = r.pulses.length;
      row.surges = r.pulses.filter(Boolean).length;
    }
  }
  const endsTurn = action === "Route" || r.phase === "end";
  if (endsTurn && r.phase === "play") row.next = seat(r.turn);
  if (power.some((hp, i) => hp !== before[i]) && action !== "Route")
    row.change = power[row.actor] - before[row.actor];
  history.events.push(row);
  if (r.phase === "end") {
    history.winner = seat(r.turn);
    if (r.analyticsEnabled) history.dealt = activeItems.map((item) => r.stats[item].dealt);
    history.endedAt = Math.max(history.startedAt, now());
    history.events.push({
      kind: "end",
      round,
      turn,
      actor: history.winner,
      power,
    });
  } else if (endsTurn) {
    if (r.round !== round) history.events.push(roundEvent(r, turn + 1));
    else
      history.events.push({
        kind: "turn",
        round,
        turn: turn + 1,
        actor: seat(r.turn),
        power,
      });
  }
  return true;
}

// Decode both persisted and online records before any display or statistics use.
export function validHistory(record) {
  if (record?.campaign !== undefined) {
    const mission = missionById.get(record.campaign?.mission);
    if (
      record.mode !== "solo" ||
      !mission ||
      record.campaign.chapter !== mission.chapter
    )
      return false;
    const kits = record.campaign.startingKits;
    if (
      kits !== undefined &&
      (!Array.isArray(kits) ||
        kits.length !== 2 ||
        kits.some(
          (hand) =>
            !Array.isArray(hand) ||
            hand.length > 4 ||
            !hand.every((item) => historyItems.includes(item)),
        ))
    )
      return false;
  }
  if (
    record?.environment !== undefined &&
    !validEnvironment(record.environment)
  )
    return false;
  if (
    record?.opponent !== undefined &&
    (record.mode !== "solo" || !validOpponent(record.opponent))
  )
    return false;
  if (
    !record ||
    !validId(record.id) ||
    !modes.includes(record.mode) ||
    (record.mode === "shared"
      ? record.perspective !== null
      : !validSeat(record.perspective)) ||
    (record.mode === "solo"
      ? !difficulties.includes(record.difficulty)
      : record.difficulty !== null) ||
    !validSeat(record.winner) ||
    !int(record.startedAt, 0, 8.64e15) ||
    !int(record.endedAt, record.startedAt, 8.64e15) ||
    !Array.isArray(record.players) ||
    record.players.length !== 2 ||
    !record.players.every(
      (n) => typeof n === "string" && /^[-a-zA-Z0-9_ ]{1,16}$/.test(n),
    )
  )
    return false;
  const s = record.settings;
  const rules = s?.expansion === undefined ? null : readExpansion(s.expansion);
  if (s?.expansion !== undefined && !rules) return false;
  if (record.competition !== undefined) {
    const c = record.competition;
    if (!c || !validId(c.room) || !validId(c.series) || !seriesFormats.includes(c.format) ||
        !int(c.leg, 1, c.format) || record.mode === "solo") return false;
  }
  if (record.draft !== undefined && (rules?.variant !== "draft" ||
      !readDraft(record.draft, { max: s.max, startItems: s.startItems, expansion: rules }) ||
      record.draft.picks.length !== s.startItems * 2)) return false;
  if (record.dealt !== undefined && (!Array.isArray(record.dealt) ||
      record.dealt.length !== activeItems.length || !record.dealt.every((n) => int(n, 0)))) return false;
  if (
    !s ||
    !int(s.max, 1, 12) ||
    !int(s.startItems, 0, 4) ||
    !(s.refill === null || int(s.refill, 0, 4)) ||
    !(s.roundSize === null || int(s.roundSize, 2, 8)) ||
    !(s.itemLimit === null || int(s.itemLimit, 1, 3)) ||
    !["random", "one", "two"].includes(s.firstTurn) ||
    (s.alternating !== undefined &&
      (s.alternating !== true ||
        record.mode === "solo" ||
        s.firstTurn === "random")) ||
    !["balanced", "variable"].includes(s.distribution)
  )
    return false;
  const pair = (value) =>
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((x) => int(x, 0, s.max));
  const events = record.events;
  if (
    !pair(record.initialPower) ||
    !Array.isArray(events) ||
    events.length < 3 ||
    events[0]?.kind !== "round" ||
    events.at(-1)?.kind !== "end" ||
    events.at(-1).actor !== record.winner
  )
    return false;
  for (const event of events) {
    if (event?.held !== undefined && (!Array.isArray(event.held) || event.held.length !== 2 ||
        !event.held.every((value) => int(value, 0, rules?.capacity ?? 4)))) return false;
    if (event?.kind === "round" && ["stock", "adaptive"].includes(rules?.variant) &&
        !validPublicVariant(event.variantState, rules.variant, event.round)) return false;
  }
  let turn = 1,
    round = 1,
    actor = events[0].actor,
    power = record.initialPower,
    advance = false;
  for (const [index, e] of events.entries()) {
    if (!e || !validSeat(e.actor) || !pair(e.power)) return false;
    if (index && (e.kind === "turn" || e.kind === "round")) {
      if (!advance || e.actor !== actor) return false;
      turn++;
      if (e.kind === "round") round++;
      advance = false;
    } else if (advance || (e.kind !== "end" && e.actor !== actor)) return false;
    if (e.turn !== turn || e.round !== round) return false;
    if (e.kind === "round") {
      if (!int(e.total, 2, 8) || !int(e.surges, 1, e.total - 1)) return false;
    } else if (e.kind === "item") {
      if (
        !historyItems.includes(e.item) ||
        ((e.item === "Generator" || e.item === "Equilibrium") &&
          (!int(e.total, 2, queueCapacity) || !int(e.surges, 1, e.total - 1))) ||
        (e.item === "Discard" && typeof e.discarded !== "boolean") ||
        (e.item === "Steal" &&
          (!validSeat(e.target) || e.target === e.actor)) ||
        e.power[1 - e.actor] !== power[1 - e.actor] ||
        (e.change ?? 0) !== e.power[e.actor] - power[e.actor]
      )
        return false;
    } else if (e.kind === "pulse") {
      if (
        !validSeat(e.target) ||
        typeof e.surge !== "boolean" ||
        typeof e.amplified !== "boolean" ||
        typeof e.blocked !== "boolean" ||
        e.loss !== power[e.target] - e.power[e.target] ||
        (e.blocked && !e.surge) ||
        e.power[1 - e.target] !== power[1 - e.target] ||
        e.power[e.target] !==
          Math.max(
            0,
            power[e.target] -
              (e.surge && !e.blocked ? (e.amplified ? 2 : 1) : 0),
          )
      )
        return false;
    } else if (e.kind === "end") {
      if (
        index !== events.length - 1 ||
        !e.power[e.actor] ||
        e.power[1 - e.actor] !== 0
      )
        return false;
    } else if (e.kind !== "turn") return false;
    if (
      ["end", "turn", "round"].includes(e.kind) &&
      e.power.some((hp, i) => hp !== power[i])
    )
      return false;
    if (e.next !== undefined) {
      if (e.kind !== "pulse" || !validSeat(e.next)) return false;
      actor = e.next;
      advance = true;
    }
    power = e.power;
  }
  return true;
}

export function outcome(record) {
  return record.perspective === null
    ? record.winner === 0
      ? "first"
      : "second"
    : record.winner === record.perspective
      ? "victory"
      : "defeat";
}

export function analyzeHistory(record) {
  const players = record.players.map(() => ({
    items: {},
    clear: 0,
    surge: 0,
    restored: 0,
    lost: 0,
    blocks: 0,
    turns: 0,
    combos: {},
  }));
  const progression = [record.initialPower];
  let turnItems = [],
    lastTurn = 1,
    owner = record.events[0].actor;
  players[owner].turns++;
  let power = record.initialPower;
  const combo = () => {
    if (turnItems.length > 1) {
      const key = turnItems.join(" → ");
      players[owner].combos[key] = (players[owner].combos[key] ?? 0) + 1;
    }
  };
  for (const e of record.events) {
    if (e.turn !== lastTurn) {
      combo();
      lastTurn = e.turn;
      owner = e.actor;
      players[owner].turns++;
      turnItems = [];
    }
    if (e.kind === "item") {
      const row = players[e.actor].items;
      row[e.item] = (row[e.item] ?? 0) + 1;
      turnItems.push(e.item);
    }
    if (e.kind === "pulse") {
      const row = players[e.target];
      row[e.surge ? "surge" : "clear"]++;
      if (e.blocked) row.blocks++;
    }
    e.power.forEach((hp, i) => {
      const delta = hp - power[i];
      if (delta > 0) players[i].restored += delta;
      if (delta < 0) players[i].lost -= delta;
    });
    power = e.power;
    if (e.kind === "pulse" || e.kind === "item") progression.push(power);
  }
  combo();
  const last = record.events.at(-1);
  return {
    players,
    progression,
    turns: last.turn,
    rounds: last.round,
    final: power,
    duration: record.endedAt - record.startedAt,
  };
}

export function detailedStats(records) {
  records = records.filter((record) => !record.campaign);
  const ordered = [...records].sort((a, b) => a.endedAt - b.endedAt);
  const rows = ordered.filter((r) => r.perspective !== null);
  let wins = 0,
    streak = 0,
    losses = 0,
    longestWin = 0,
    longestLoss = 0;
  const rates = [];
  for (const r of rows) {
    const win = outcome(r) === "victory";
    wins += Number(win);
    streak = win ? Math.max(0, streak) + 1 : Math.min(0, streak) - 1;
    longestWin = Math.max(longestWin, streak);
    losses = Math.max(0, -streak);
    longestLoss = Math.max(longestLoss, losses);
    rates.push(Math.round((100 * wins) / (rates.length + 1)));
  }
  return {
    count: ordered.length,
    personal: rows.length,
    streak,
    longestWin,
    longestLoss,
    rates,
    recent: ordered.slice(-8).reverse(),
    byDifficulty: difficulties.filter((name) => name !== "Expert" || rows.some((r) => r.difficulty === name)).map((name) => {
      const group = rows.filter((r) => r.difficulty === name);
      const count = group.length;
      return {
        name,
        count,
        duration: count
          ? group.reduce((sum, r) => sum + r.endedAt - r.startedAt, 0) / count
          : null,
        rounds: count
          ? group.reduce((sum, r) => sum + r.events.at(-1).round, 0) / count
          : null,
      };
    }),
    duration: ordered.length
      ? ordered.reduce((sum, r) => sum + r.endedAt - r.startedAt, 0) /
        ordered.length
      : 0,
    rounds: ordered.length
      ? ordered.reduce((sum, r) => sum + r.events.at(-1).round, 0) /
        ordered.length
      : 0,
  };
}

export function filterHistory(
  records,
  {
    mode = "",
    difficulty = "",
    opponent = "",
    result = "",
    date = "newest",
  } = {},
) {
  return records
    .filter(
      (r) =>
        (!mode || (r.campaign ? "campaign" : r.mode) === mode) &&
        (!difficulty || r.difficulty === difficulty) &&
        (!opponent ||
          (r.mode === "solo" && opponentId(r.opponent) === opponent)) &&
        (!result || outcome(r) === result),
    )
    .sort((a, b) =>
      date === "oldest" ? a.endedAt - b.endedAt : b.endedAt - a.endedAt,
    );
}

export function filterEvents(record, filter, perspective) {
  return record.events.filter((e) => {
    switch (filter) {
      case "yours":
        return ["item", "pulse"].includes(e.kind) && e.actor === perspective;
      case "rivals":
        return ["item", "pulse"].includes(e.kind) && e.actor !== perspective;
      case "items":
        return e.kind === "item";
      case "pulses":
        return (
          e.kind === "pulse" || (e.kind === "item" && e.item === "Discard")
        );
      default:
        return true;
    }
  });
}

const newest = (a, b) => b.endedAt - a.endedAt;
export function historyStore(storage) {
  const temporary = new Map();
  function load() {
    try {
      const value = JSON.parse(storage?.getItem(historyKey) ?? "null");
      return value?.version === 1 && Array.isArray(value.matches)
        ? [
            ...new Map(
              value.matches
                .slice(0, historyLimit)
                .filter(validHistory)
                .map((r) => [r.id, r]),
            ).values(),
          ]
        : [];
    } catch {
      return [];
    }
  }
  function commit(records) {
    if (!storage) return false;
    try {
      storage.setItem(
        historyKey,
        JSON.stringify({ version: 1, matches: records }),
      );
      return true;
    } catch {
      return false;
    }
  }
  return {
    list() {
      return [
        ...new Map(
          [...load(), ...temporary.values()].map((r) => [r.id, r]),
        ).values(),
      ].sort(newest);
    },
    temporary(id) {
      return id ? temporary.has(id) : temporary.size > 0;
    },
    add(record) {
      if (!validHistory(record)) return false;
      if (temporary.has(record.id)) return false;
      const saved = load();
      if (saved.some((r) => r.id === record.id)) return true;
      const serialized = JSON.stringify(record);
      const rows = [record, ...saved].sort(newest).slice(0, historyLimit);
      while (
        rows.length &&
        JSON.stringify({ version: 1, matches: rows }).length > storageBudget
      )
        rows.pop();
      if (
        serialized.length < storageBudget &&
        rows.includes(record) &&
        commit(rows)
      )
        return true;
      temporary.set(record.id, record);
      // Session fallback is also bounded by record count. Oversized individual
      // matches can still be reviewed and exported before the tab closes.
      if (temporary.size > historyLimit)
        temporary.delete(temporary.keys().next().value);
      return false;
    },
    remove(id) {
      const saved = load();
      if (
        saved.some((r) => r.id === id) &&
        !commit(saved.filter((r) => r.id !== id))
      )
        return false;
      temporary.delete(id);
      return true;
    },
    clear() {
      try {
        storage?.removeItem(historyKey);
      } catch {
        return false;
      }
      temporary.clear();
      return true;
    },
  };
}

// Only a completed host record should be passed here. Receivers must first
// receive the matching end-state and then accept consecutive parts for that ID.
export function historyPackets(record) {
  if (
    record?.endedAt == null ||
    record.mode !== "online" ||
    !validId(record.id) ||
    !validSeat(record.winner)
  )
    return [];
  const json = JSON.stringify(record);
  if (json.length > transferBudget) return [];
  const packets = [];
  for (let i = 0; i < json.length; i += chunkSize)
    packets.push({
      type: "match-history",
      id: record.id,
      part: packets.length,
      data: json.slice(i, i + chunkSize),
    });
  return packets;
}

export function historyReceiver() {
  let transfer = null;
  return {
    expect(finalState, count) {
      if (
        finalState.phase !== "end" ||
        !validId(finalState.matchId) ||
        !int(count, 1, Math.ceil(transferBudget / chunkSize))
      ) {
        transfer = null;
      } else if (transfer?.id !== finalState.matchId) {
        transfer = {
          id: finalState.matchId,
          count,
          parts: [],
          winner: seat(finalState.turn),
          power: powers(finalState),
          total: 0,
        };
      }
    },
    accept(packet) {
      if (
        !transfer ||
        !packet ||
        packet.id !== transfer.id ||
        packet.part !== transfer.parts.length ||
        packet.part >= transfer.count ||
        typeof packet.data !== "string" ||
        !packet.data.length ||
        packet.data.length > chunkSize
      )
        return null;
      transfer.total += packet.data.length;
      if (transfer.total > transferBudget) {
        transfer = null;
        return null;
      }
      transfer.parts.push(packet.data);
      if (transfer.parts.length !== transfer.count) return null;
      try {
        const value = JSON.parse(transfer.parts.join(""));
        if (
          !validHistory(value) ||
          value.id !== transfer.id ||
          value.mode !== "online" ||
          value.winner !== transfer.winner ||
          !value.events.at(-1).power.every((hp, i) => hp === transfer.power[i])
        )
          return null;
        return { ...value, perspective: 1 };
      } catch {
        return null;
      } finally {
        transfer = null;
      }
    },
  };
}
