import { opponents, opponentId } from "./opponents.js?v=robots1";
import { historyItems as items } from "./match-history.js?v=item-engine";

export const lifetimeKey = "dead-relay.lifetime.v1";
const modes = ["Easy", "Medium", "Hard", "Expert", "Online", "Pass & Play"];
const count = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : 0);
const validId = (id) => typeof id === "string" && /^[0-9a-f]{32}$/.test(id);

export function emptyLifetime() {
  return {
    version: 1,
    opponents: Object.fromEntries(
      Object.keys(opponents).map((id) => [
        id,
        { played: 0, wins: 0, losses: 0 },
      ]),
    ),
    modes: Object.fromEntries(
      modes.map((name) => [name, { played: 0, wins: 0, losses: 0 }]),
    ),
    items: Object.fromEntries(
      items.map((name) => [name, { dealt: 0, used: 0 }]),
    ),
    seen: [],
  };
}

export function loadLifetime(storage) {
  const data = emptyLifetime();
  try {
    const raw = JSON.parse(storage?.getItem(lifetimeKey) ?? "null");
    if (raw?.version !== 1) return data;
    for (const name of modes) {
      const row = raw.modes?.[name];
      const played = count(row?.played);
      const wins =
        name === "Pass & Play" ? 0 : Math.min(played, count(row?.wins));
      data.modes[name] = {
        played,
        wins,
        losses: name === "Pass & Play" ? 0 : played - wins,
      };
    }
    // Earlier releases used the Echo model and baseline AI for every solo match.
    if (raw.opponents === undefined) {
      for (const name of ["Easy", "Medium", "Hard", "Expert"])
        for (const key of ["played", "wins", "losses"])
          data.opponents.echo[key] += data.modes[name][key];
    } else
      for (const id of Object.keys(opponents)) {
        const row = raw.opponents?.[id];
        const played = count(row?.played),
          wins = Math.min(played, count(row?.wins));
        data.opponents[id] = { played, wins, losses: played - wins };
      }
    for (const name of items) {
      const row = raw.items?.[name];
      const dealt = count(row?.dealt);
      data.items[name] = { dealt, used: Math.min(dealt, count(row?.used)) };
    }
    data.seen = Array.isArray(raw.seen)
      ? [...new Set(raw.seen.filter(validId))]
      : [];
  } catch {
    // Invalid or unavailable storage must never prevent a match.
  }
  return data;
}

export function saveLifetime(storage, data) {
  try {
    if (!storage) return false;
    storage.setItem(lifetimeKey, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

// Return the original object for incomplete or previously counted matches.
export function recordLifetime(data, match, seat) {
  if (match?.campaign) return data;
  if (
    match?.phase !== "end" ||
    !validId(match.matchId) ||
    data.seen.includes(match.matchId) ||
    !match.stats ||
    !["one", "two"].includes(match.turn) ||
    !["one", "two"].includes(seat)
  )
    return data;
  const mode = match.shared
    ? "Pass & Play"
    : match.online
      ? "Online"
      : match.difficulty;
  if (!modes.includes(mode)) return data;
  const itemTotals = {};
  for (const name of items) {
    const entry = match.stats[name];
    if (
      !entry ||
      !Number.isSafeInteger(entry.dealt) ||
      entry.dealt < 0 ||
      !Array.isArray(entry.used) ||
      entry.used.length !== 2 ||
      entry.used.some((n) => !Number.isSafeInteger(n) || n < 0)
    )
      return data;
    const used = entry.used[0] + entry.used[1];
    if (!Number.isSafeInteger(used) || used > entry.dealt) return data;
    itemTotals[name] = {
      dealt: data.items[name].dealt + entry.dealt,
      used: data.items[name].used + used,
    };
  }
  const row = data.modes[mode];
  const personal = mode !== "Pass & Play";
  const byOpponent = { ...data.opponents };
  if (!match.online && !match.shared) {
    const id = opponentId(match.opponent);
    const previous = byOpponent[id] ?? { played: 0, wins: 0, losses: 0 };
    const won = Number(match.turn === seat);
    byOpponent[id] = {
      played: previous.played + 1,
      wins: previous.wins + won,
      losses: previous.losses + 1 - won,
    };
  }
  return {
    version: 1,
    opponents: byOpponent,
    modes: {
      ...data.modes,
      [mode]: {
        played: row.played + 1,
        wins: row.wins + Number(personal && match.turn === seat),
        losses: row.losses + Number(personal && match.turn !== seat),
      },
    },
    items: itemTotals,
    seen: [...data.seen, match.matchId],
  };
}

export function lifetimeReport(data) {
  const { seen, ...summary } = data;
  const totals = Object.values(data.modes).reduce(
    (sum, row) => ({
      played: sum.played + row.played,
      wins: sum.wins + row.wins,
      losses: sum.losses + row.losses,
    }),
    { played: 0, wins: 0, losses: 0 },
  );
  return { ...summary, totals };
}
