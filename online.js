import { variantId } from "./expansion-rules.js?v=expansion1";
import { publicVariant, validPublicVariant } from "./expansion-variants.js?v=expansion1";
import { parseClues, queueCapacity } from "./intel.js?v=item-engine";
import { environmentId, validEnvironment } from "./environments.js?v=env1";
import { relayRoom } from "./relay.js?v=expansion1";
import { historyItems as items } from "./match-history.js?v=item-engine";

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const token = (n) =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(n)),
    (v) => alphabet[v % 32],
  ).join("");
const names = ["Host", "Guest"];
const ids = ["one", "two"];
export const validCode = (s) =>
  s.length === 12 && [...s].every((c) => alphabet.includes(c));

// Send only the guest's view. Never send pulse order or the host's hand or peek.
export function guestView(r) {
  const me = r.players[1];
  return {
    phase: r.phase,
    ...(r.expansion ? { variant: r.expansion.variant, capacity: r.expansion.capacity, variantState: publicVariant(r) } : {}),
    ...(validEnvironment(r.environment) ? { environment: r.environment } : {}),
    matchId: r.matchId ?? null,
    round: r.round,
    pulseDistribution: r.pulseDistribution === "variable" ? "variable" : "balanced",
    turn: r.turn,
    max: r.max,
    players: r.players.map((p) => ({
      hp: p.hp,
      shield: p.shield,
      count: p.hand.length,
    })),
    used: r.used,
    hand: me.hand,
    peek: r.turn === me.id && r.phase === "play" ? me.peek : null,
    ...(r.turn === me.id && r.phase === "play" && me.clues?.length ? { clues: me.clues } : {}),
    log: r.log,
    total: r.pulses.length,
    bad: r.pulses.filter(Boolean).length,
    last: r.last,
    mult: r.mult,
    inverted: r.inverted,
    skip: r.skip,
    itemLimit: Number.isFinite(r.itemLimit) ? r.itemLimit : 0,
    item: r.item || null,
    effect: r.effect || null,
    stats: r.phase === "end" ? r.stats ?? null : null,
  };
}
function check(ok) {
  if (!ok) throw Error("Invalid game message");
}
function number(n, max) {
  check(Number.isInteger(n) && n >= 0 && n <= max);
  return n;
}
function list(arr) {
  check(
    Array.isArray(arr) &&
      arr.length <= items.length &&
      arr.every((x) => x !== "Delay" && items.includes(x)),
  );
  return arr;
}
export function readView(v) {
  check(
    v &&
      typeof v === "object" &&
      (v.phase === "end" || v.total >= 1) &&
      v.bad <= v.total &&
      v.max >= 1 &&
      v.hand?.length <= (v.capacity ?? 4),
  );
  check(v.environment === undefined || validEnvironment(v.environment));
  check(ids.includes(v.turn) && ["play", "end"].includes(v.phase));
  check(Array.isArray(v.players) && v.players.length === 2);
  check(
    Array.isArray(v.log) &&
      v.log.length <= 6 &&
      v.log.every(
        (s) => typeof s === "string" && s.length <= 180 && !/[<>&]/.test(s),
      ),
  );
  const capacity = v.capacity === undefined ? 4 : number(v.capacity, 6);
  check(capacity >= 1 && (v.variant === undefined ? v.capacity === undefined : variantId(v.variant) && v.variant !== "puzzle"));
  const variantState = validPublicVariant(v.variantState, v.variant, v.round);
  check(!["stock", "adaptive"].includes(v.variant) || variantState);
  const players = v.players.map((p, i) => ({
    id: ids[i],
    name: names[i],
    hp: number(p.hp, 12),
    shield: !!p.shield,
    count: number(p.count, capacity),
  }));
  const item = v.item,
    e = v.effect;
  // The summary is optional for older clients and never exposes an active hand.
  const stats = v.phase === "end" && v.stats != null
    ? Object.fromEntries(items.map((name) => {
        const entry = v.stats[name];
        if (items.indexOf(name) >= 9 && entry === undefined) return [name, { dealt: 0, used: [0, 0] }];
        check(entry && Array.isArray(entry.used) && entry.used.length === 2);
        return [name, {
          dealt: number(entry.dealt, Number.MAX_SAFE_INTEGER),
          used: entry.used.map((n) => number(n, Number.MAX_SAFE_INTEGER)),
        }];
      }))
    : null;
  if (e) check(ids.includes(e.grid) && typeof e.surge === "boolean");
  if (item) check(item.name !== "Delay" && items.includes(item.name) && names.includes(item.actor));
  const total = number(v.total, queueCapacity);
  const bad = number(v.bad, total);
  const ownTurn = v.phase === "play" && v.turn === "two";
  const peek = ownTurn && !v.inverted && typeof v.peek === "boolean" ? v.peek : null;
  const clues = ownTurn && !v.inverted ? parseClues(v.clues, { total, surges: bad, peek }) : [];
  return {
    online: true,
    ...(v.variant ? { variant: v.variant, capacity, variantState } : {}),
    environment: environmentId(v.environment),
    shared: false,
    matchId: typeof v.matchId === "string" && /^[0-9a-f]{32}$/.test(v.matchId) ? v.matchId : null,
    stats,
    you: "two",
    turn: v.turn,
    phase: v.phase,
    winner: players.find((p) => p.id === v.turn).name,
    round: number(v.round, 100000),
    pulseDistribution: v.pulseDistribution === "variable" ? "variable" : "balanced",
    max: number(v.max, 12),
    hand: list(v.hand),
    used: list(v.used),
    players,
    log: v.log,
    peek,
    clues,
    total,
    bad,
    mult: v.mult === 2 ? 2 : 1,
    skip: !!v.skip,
    inverted: !!v.inverted,
    last: ["Clear", "Surge"].includes(v.last) ? v.last : null,
    itemLimit: number(v.itemLimit, 3) || Infinity,
    item: item
      ? {
          name: item.name,
          actor: item.actor,
          change: Number.isInteger(item.change) ? item.change : null,
        }
      : null,
    effect: e
      ? {
          grid: e.grid,
          surge: e.surge,
          amplified: e.amplified === true || e.loss === 2,
          loss: number(e.loss, 2),
        }
      : null,
  };
}

export function room(code, callbacks, resume) {
  if (code && !validCode(code)) throw Error("Invalid relay code");
  return relayRoom(resume ? null : code || token(12), resume?.host ?? !code, callbacks, { resume });
}
