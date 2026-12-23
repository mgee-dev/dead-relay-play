import { start, bot } from "./game.js";
import { mock } from "node:test";
// Fixed sequence for offline experiments only. Each match gets its own seed.
let seed;
function random(n) {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
  return Math.floor((((x ^ (x >>> 14)) >>> 0) / 2 ** 32) * n);
}
const rolls = mock.method(crypto, "getRandomValues", (a) => {
  a[0] = random(2 ** 32);
  return a;
});
const N = 4000;
function sim(a, b, opts = {}, detail = false) {
  let first = 0,
    wins = 0,
    routes = 0,
    actions = 0,
    behind = 0,
    recovered = 0,
    duplicates = 0,
    hands = 0;
  const items = {};
  for (let i = 0; i < N; i++) {
    rolls.mock.resetCalls();
    seed = Math.imul(i + 1, 2654435761);
    const r = {
      firstTurn: "one",
      max: 6,
      itemLimit: 3,
      players: [
        { id: "one", name: "A" },
        { id: "two", name: "B" },
      ],
      ...opts,
    };
    start(r);
    // Alternate which difficulty goes first. The first seat always opens.
    const opening = r.players.map((p) => p.hand.slice());
    let trailer,
      round = 0;
    for (let j = 0; r.phase === "play"; j++) {
      if (j >= 500) throw Error("stalled game");
      if (round !== r.round) {
        round = r.round;
        for (const p of r.players) {
          hands++;
          if (new Set(p.hand).size < p.hand.length) duplicates++;
        }
      }
      const seat = Number(r.turn === "two"),
        p = r.players[seat];
      r.difficulty = seat ^ (i % 2) ? b : a;
      r.item = r.effect = null;
      bot(r, p, random);
      actions++;
      if (r.effect) routes++;
      if (r.item) {
        const m = (items[r.item.name] ??= { deals: 0, wins: 0, uses: 0 });
        m.uses++;
      }
      // Track only the first two-power deficit in a live game.
      if (
        !trailer &&
        r.phase === "play" &&
        Math.abs(r.players[0].hp - r.players[1].hp) >= 2
      )
        trailer = r.players.find(
          (x) => x.hp < Math.max(...r.players.map((y) => y.hp)),
        );
    }
    first += r.turn === "one";
    wins += (i % 2 === 0) === (r.turn === "one");
    if (trailer) {
      behind++;
      recovered += trailer.id === r.turn;
    }
    opening.forEach((hand, k) =>
      hand.forEach((name) => {
        const m = (items[name] ??= { deals: 0, wins: 0, uses: 0 });
        m.deals++;
        m.wins += r.players[k].id === r.turn;
      }),
    );
  }
  const avg = (n, d = N) => (n / d).toFixed(1);
  console.log(
    opts.max || 6,
    "power",
    a,
    b,
    "first%",
    avg(first * 100),
    "A%",
    avg(wins * 100),
    "routes",
    avg(routes),
    "actions",
    avg(actions),
    "recover%",
    avg(recovered * 100, behind),
    "dup%",
    avg(duplicates * 100, hands),
  );
  if (detail) console.log("Item · opening win % · uses per 100 matches");
  if (detail)
    for (const [k, m] of Object.entries(items).sort())
      console.log(
        k,
        m.deals ? avg(m.wins * 100, m.deals) : "refill",
        avg(m.uses * 100),
      );
}
sim("Hard", "Hard", {}, true);
sim("Medium", "Medium");
sim("Hard", "Medium");
sim("Medium", "Easy");
sim("Hard", "Hard", { max: 3, startItems: 1, refill: 1, roundSize: 4 });
sim("Hard", "Hard", { max: 8, startItems: 4, refill: 4, roundSize: 8 });
mock.restoreAll();
