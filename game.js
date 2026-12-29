import { standardRefillWeights } from "./expansion-rules.js?v=expansion1";
import { advancedRefill, consumeSupply, customOpening, gridCondition, setupSupply } from "./expansion-variants.js?v=expansion1";
import { consumeClues, privateChance, spectrumMask } from "./intel.js?v=item-engine";
import { allowsItem, canChain } from "./rules.js?v=recovery-refills";
import { decide, observe } from "./ai/evaluate.js?v=expansion1";
import { captureAction, historyItems } from "./match-history.js?v=competitive3";
function rand(n) {
  const bound = 2 ** 32 - (2 ** 32 % n);
  const v = new Uint32Array(1);
  do {
    crypto.getRandomValues(v);
  } while (v[0] >= bound);
  return v[0] % n;
}
const tools = historyItems.filter((item) => item !== "Unstable Battery");
// Base refill shares sum to 95; the separate battery roll supplies the other 5%.
const classicWeights = {
  Spyglass: 14,
  Discard: 12,
  Jammer: 11,
  Inverter: 12,
  Steal: 12,
  Shield: 9,
  Amplifier: 12,
  "Repair Pack": 13,
};
export const refillWeights = standardRefillWeights;
export const batteryRefillEvery = 20;
export function recoveryRefill(round) {
  const base = refillWeights["Repair Pack"];
  if (round >= 5) return { repairWeight: 2 * base, batteryEvery: 10 };
  if (round >= 3) return { repairWeight: 1.5 * base, batteryEvery: 15 };
  return { repairWeight: base, batteryEvery: batteryRefillEvery };
}
function drawItem(
  random = rand,
  held = [],
  recent = [],
  added = [],
  max = Infinity,
  weights = refillWeights,
  round = 2,
) {
  const battery = "Unstable Battery";
  const recovery = weights === refillWeights ? recoveryRefill(round) : null;
  if (
    max > 1 &&
    !held.includes(battery) &&
    random(recovery?.batteryEvery ?? batteryRefillEvery) === 0
  )
    return battery;
  // Each refill is distinct. A carried item can still get a second copy.
  const choices = Object.entries(weights).flatMap(([item, share]) => {
    if (
      added.includes(item) ||
      held.filter((x) => x === item).length >= 2 ||
      (max === 1 && item === "Repair Pack")
    )
      return [];
    const weight = held.includes(item) ? 1 : recent.includes(item) ? 2 : 3;
    const tickets =
      item === "Repair Pack" && recovery ? recovery.repairWeight : share;
    return Array(weight * tickets).fill(item);
  });
  return choices[random(choices.length)];
}

// Compare whole sets, so reordering the same items never counts as a new deal.
// Reserve Steal for refills so the opening player cannot dismantle a fresh hand.
const starters = Object.keys(classicWeights).filter(
  (item) => item !== "Repair Pack" && item !== "Steal",
);
const historyKey = "dead-relay.openings.v2";
let openings = {};
try {
  const saved = JSON.parse(localStorage.getItem(historyKey));
  if (saved && typeof saved === "object" && !Array.isArray(saved))
    openings = saved;
} catch {
  /* Keep in-memory history if storage is unavailable. */
}

function openingHand(count, seat, dealt, recentOpenings, random) {
  if (!count) return [];
  const key = seat + "-" + count;
  const recent = Array.isArray(recentOpenings[key])
    ? recentOpenings[key]
        .filter((x) => typeof x === "string")
        .slice(0, count === 1 ? 2 : 4)
    : [];
  const previous = recent[0]?.split("|") ?? [];
  const choices = [];
  function collect(from, hand) {
    if (hand.length === count) {
      // Avoid spending both Classic slots on scans.
      if (count === 2 && hand.includes("Spyglass") && hand.includes("Discard"))
        return;
      const id = [...hand].sort().join("|");
      if (recent.includes(id) || dealt.has(id)) return;
      choices.push({
        hand,
        id,
        overlap: hand.filter((x) => previous.includes(x)).length,
      });
      return;
    }
    for (let i = from; i < starters.length; i++)
      collect(i + 1, [...hand, starters[i]]);
  }
  collect(0, []);
  const min = Math.min(...choices.map((c) => c.overlap));
  const best = choices.filter((c) => c.overlap === min);
  const { hand, id } = best[random(best.length)];
  recentOpenings[key] = [id, ...recent].slice(0, count === 1 ? 2 : 4);
  dealt.add(id);
  return hand;
}
function openingDeal(count, players, recent, random, smooth) {
  // Keep the ordinary deal unless a single extra draw narrows the gap in
  // access to direct protection or amplified damage, regardless of initiative.
  function sample() {
    const next = { ...recent };
    const dealt = new Set();
    const hands = players.map((player) =>
      openingHand(count, player.id, dealt, next, random),
    );
    const powerTools = hands.map(
      (hand) => Number(hand.includes("Shield") || hand.includes("Amplifier")),
    );
    return { hands, recent: next, gap: Math.abs(powerTools[0] - powerTools[1]) };
  }
  let pick = sample();
  if (smooth && count >= 2 && pick.gap) {
    const retry = sample();
    if (retry.gap < pick.gap) pick = retry;
  }
  Object.assign(recent, pick.recent);
  return pick.hands;
}
const living = (r) => r.players.filter((p) => p.hp > 0);
function note(r, msg) {
  r.log = [msg, ...r.log].slice(0, 6);
}
// Prefer compositions nearest one-third, one-half and two-thirds.
// A count nearest half takes priority over counts nearest one- and two-thirds.
export function surgeCount(
  n,
  distribution = "balanced",
  random = rand,
  campaign = false,
) {
  if (distribution !== "variable" || n <= 1) return Math.ceil(n / 2);
  const choices = [];
  for (let k = 1; k < n; k++) {
    const middle = Math.abs(2 * k - n) <= 1;
    const shoulder = Math.abs(3 * k - n) <= 1 || Math.abs(3 * k - 2 * n) <= 1;
    const tickets = middle ? (campaign ? 4 : 5) : shoulder ? 4 : 1;
    for (let i = 0; i < tickets; i++) choices.push(k);
  }
  return choices[random(choices.length)];
}
function shuffle(pulses, random) {
  for (let i = pulses.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [pulses[i], pulses[j]] = [pulses[j], pulses[i]];
  }
}
function deal(r, random = rand, recentOpenings = openings, hands) {
  r.round++;
  const n = r.roundSize ?? Math.min(8, r.round + 3);
  const surges = surgeCount(n, r.pulseDistribution, random, !!r.campaign);
  r.pulses = Array.from({ length: n }, (_, i) => i < surges);
  shuffle(r.pulses, random);
  if (r.round === 1 && hands) {
    for (const [index, player] of r.players.entries()) {
      player.hand = [...hands[index]];
      player.recent = [...player.hand];
      for (const name of player.hand) {
        consumeSupply(r, name);
        r.stats[name].dealt++;
      }
    }
  } else if (r.round === 1) {
    const players = living(r);
    const count = r.startItems ?? 2;
    let kits;
    if (r.expansion?.weights) {
      kits = players.map(() => customOpening({ ...r, startItems: count }, random));
    } else if (r.expansion?.variant === "mirror") {
      kits = [openingHand(count, "mirror", new Set(), recentOpenings, random)];
    } else {
      kits = openingDeal(count, players, recentOpenings, random, !r.campaign && r.max > 1);
    }
    if (r.expansion?.variant === "mirror") kits = players.map(() => [...kits[0]]);
    for (const [index, p] of players.entries()) {
      p.hand = kits[index];
      p.recent = [...p.hand];
      for (const name of p.hand) {
        consumeSupply(r, name);
        r.stats[name].dealt++;
      }
    }
    try {
      if (recentOpenings === openings)
        localStorage.setItem(historyKey, JSON.stringify(openings));
    } catch {
      /* Session only. */
    }
  } else if (r.expansion && (r.expansion.weights || ["stock", "adaptive"].includes(r.expansion.variant))) {
    advancedRefill(r, living(r), random, recoveryRefill(r.round));
  } else {
    for (const p of living(r)) {
      const count = r.refill ?? 2;
      const added = [];
      for (let i = 0; i < count && p.hand.length < (r.expansion?.capacity ?? 4); i++) {
        const item = drawItem(
          random,
          p.hand,
          p.recent,
          added,
          r.max,
          r.campaign ? classicWeights : refillWeights,
          r.round,
        );
        p.hand.push(item);
        added.push(item);
        r.stats[item].dealt++;
      }
      if (added.length) p.recent = added;
    }
  }
  note(r, "Round " + r.round + " · " + n + " new pulses" +
    (r.expansion?.variant === "adaptive" ? " · " + gridCondition(r.round) : ""));
}
function start(
  r,
  { random = rand, recentOpenings = openings, matchId, initial } = {},
) {
  const alternating = r.firstTurn === "alternate" && (r.shared || r.online);
  const completed = r.phase === "end";
  const previousStarter = r.players.find(({ id }) => id === r.startingSeat)?.id;
  Object.assign(r, {
    phase: "play",
    history: null,
    matchId:
      matchId ??
      Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
        n.toString(16).padStart(8, "0"),
      ).join(""),
    round: 0,
    log: [],
    stats: Object.fromEntries(
      [...tools, "Unstable Battery"].map((name) => [
        name,
        { dealt: 0, used: [0, 0] },
      ]),
    ),
    inverted: false,
    item: null,
    effect: null,
    used: [],
    mult: 1,
    skip: false,
    last: null,
  });
  for (const [index, p] of r.players.entries())
    Object.assign(p, {
      hp: initial?.power[index] ?? r.max,
      hand: [],
      shield: false,
      peek: null,
      clues: [],
    });
  const humans = r.players.filter((p) => !p.ai);
  const firstTurn = r.firstTurn === "alternate" ? "random" : r.firstTurn;
  if (alternating && previousStarter) {
    r.turn = completed ? next(r, previousStarter) : previousStarter;
  } else if (firstTurn === "random" || (!firstTurn && humans.length !== 1)) {
    r.turn = r.players[random(r.players.length)].id;
  } else {
    r.turn = firstTurn ?? humans[0].id;
  }
  r.startingSeat = r.turn;
  if (r.expansion) setupSupply(r);
  deal(r, random, recentOpenings, initial?.hands);
}
function next(r, id) {
  let i = r.players.findIndex((p) => p.id === id);
  do {
    i = (i + 1) % r.players.length;
  } while (!r.players[i].hp);
  return r.players[i].id;
}
function act(r, p, action, target, random = rand) {
  return captureAction(r, p, action, target, () =>
    applyAction(r, p, action, target, random),
  );
}
function applyAction(r, p, action, target, random) {
  if (r.phase !== "play" || p.id !== r.turn || !p.hp) return false;
  const q = living(r).find((x) => x.id === target);
  if (action !== "Route") {
    const i = p.hand.indexOf(action);
    if (
      i < 0 ||
      !allowsItem(
        r,
        {
          peek: p.peek,
          hp: p.hp,
          max: r.max,
          shield: p.shield,
          total: r.pulses.length,
          clues: p.clues,
          surges:
            action === "Spectrum" ? r.pulses.filter(Boolean).length : undefined,
          rivalCount: q !== p ? (q?.hand.length ?? 0) : 0,
        },
        action,
      )
    )
      return false;
    const item = { name: action, actor: p.name };
    switch (action) {
      case "Repair Pack":
      case "Unstable Battery": {
        const delta = action === "Repair Pack" ? 1 : random(3) ? 2 : -1;
        const before = p.hp;
        p.hp = Math.min(r.max, p.hp + delta);
        r.item = { ...item, change: p.hp - before };
        p.hand.splice(i, 1);
        r.used.push(action);
        r.stats[action].used[r.players.indexOf(p)]++;
        note(
          r,
          p.name +
            " used " +
            action +
            " · " +
            (delta > 0 ? "+" : "") +
            (p.hp - before) +
            " power" +
            (p.hp ? "" : " / OFFLINE"),
        );
        if (!p.hp) finishTurn(r, p, false, random);
        return true;
      }
      case "Spyglass":
        p.peek = r.pulses.at(-1);
        break;
      case "Spectrum":
        p.clues = [
          ...(p.clues ?? []),
          [spectrumMask, r.pulses.slice(-3).filter(Boolean).length],
        ];
        break;
      case "Equilibrium": {
        const total = r.pulses.length;
        const surges = Math.floor(total / 2) + (total % 2 ? random(2) : 0);
        r.pulses = Array.from({ length: total }, (_, i) => i < surges);
        shuffle(r.pulses, random);
        clearIntel(r);
        break;
      }
      case "Generator": {
        // Choose two distinct slots in the final queue, without disturbing its old order.
        const size = r.pulses.length + 2;
        const clear = random(size);
        const other = random(size - 1);
        const surge = other >= clear ? other + 1 : other;
        let index = 0;
        r.pulses = Array.from({ length: size }, (_, slot) =>
          slot === clear ? false : slot === surge ? true : r.pulses[index++],
        );
        clearIntel(r);
        break;
      }
      case "Discard":
        break;
      case "Jammer":
        r.skip = true;
        break;
      case "Inverter":
        // Apply the flip on consumption so public counts never reveal its direction.
        r.inverted = true;
        const belief = r.difficulty === "Expert" ? privateChance({
          total: r.pulses.length, surges: r.pulses.filter(Boolean).length, peek: p.peek, clues: p.clues,
        }) : null;
        clearIntel(r);
        if (belief !== null) p.carrierRisk = belief;
        break;
      case "Shield":
        p.shield = true;
        break;
      case "Amplifier":
        r.mult = 2;
        break;
      case "Steal":
        p.hand.push(...q.hand.splice(random(q.hand.length), 1));
        break;
      default:
        return false;
    }
    r.item = item;
    p.hand.splice(i, 1);
    r.used.push(action);
    r.stats[action].used[r.players.indexOf(p)]++;
    note(
      r,
      p.name + " used " + action + (action === "Steal" ? " on " + q.name : ""),
    );
    if (action !== "Discard") return true;
  } else if (!q) return false;
  const bad = r.pulses.pop() !== r.inverted;
  const clues = p.clues;
  clearIntel(r);
  r.last = bad ? "Surge" : "Clear";
  if (action === "Discard") {
    note(r, "Discarded " + r.last);
    p.peek = r.pulses.at(-1);
    p.clues = consumeClues(clues, bad);
    return true;
  } else {
    const before = q.hp;
    if (bad && q.shield) q.shield = false;
    else if (bad) q.hp = Math.max(0, q.hp - r.mult);
    r.effect = {
      grid: q.id,
      surge: bad,
      amplified: r.mult === 2,
      loss: before - q.hp,
    };
    note(
      r,
      p.name +
        " → grid " +
        q.name +
        " / " +
        r.last +
        " " +
        (q.hp < before
          ? q.hp - before + " power"
          : bad
            ? "blocked"
            : q === p
              ? "· go again"
              : "· stable") +
        (q.hp ? "" : " / OFFLINE"),
    );
  }
  finishTurn(r, p, !bad && q === p, random);
  return true;
}
function clearIntel(r) {
  for (const player of r.players) {
    player.peek = null;
    player.clues = [];
    if (player.carrierRisk != null) delete player.carrierRisk;
  }
}
function finishTurn(r, p, repeat, random) {
  clearIntel(r);
  r.used = [];
  r.inverted = false;
  r.mult = 1;
  if (living(r).length === 1) {
    r.skip = false;
    r.phase = "end";
    r.turn = living(r)[0].id;
    r.winner = living(r)[0].name;
    return true;
  }
  r.turn = repeat ? p.id : next(r, p.id);
  if (r.skip && r.turn !== p.id) {
    r.turn = next(r, r.turn);
    r.skip = false;
  }
  r.skip = false;
  if (!r.pulses.length) deal(r, random);
  return true;
}
function bot(r, p, random = rand) {
  const action = decide(observe(r, p), random);
  if (!action) return false;
  const target =
    action.target === "self"
      ? p.id
      : r.players.find((x) => x !== p && x.hp > 0)?.id;
  return act(r, p, action.name, target, random);
}
export { start, act, bot, tools, note, drawItem, canChain };
