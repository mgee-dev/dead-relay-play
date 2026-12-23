function rand(n) {
  const bound = 2 ** 32 - (2 ** 32 % n);
  const v = new Uint32Array(1);
  do {
    crypto.getRandomValues(v);
  } while (v[0] >= bound);
  return v[0] % n;
}
const tools = [
  "Spyglass",
  "Discard",
  "Jammer",
  "Inverter",
  "Steal",
  "Shield",
  "Amplifier",
  "Repair Pack",
];
function drawItem(random = rand, held = [], recent = []) {
  const battery = "Unstable Battery";
  if (random(held.includes(battery) ? 60 : 20) === 0) return battery;
  // One chance for a duplicate, two for a recent item, three for a fresh one.
  const choices = tools.flatMap((item) => {
    const weight = held.includes(item) ? 1 : recent.includes(item) ? 2 : 3;
    return Array(weight).fill(item);
  });
  return choices[random(choices.length)];
}

// Compare whole sets, so reordering the same items never counts as a new deal.
const starters = tools.filter((item) => item !== "Repair Pack");
const historyKey = "dead-relay.openings.v2";
let openings = {};
try {
  const saved = JSON.parse(localStorage.getItem(historyKey));
  if (saved && typeof saved === "object" && !Array.isArray(saved))
    openings = saved;
} catch {
  /* Keep in-memory history if storage is unavailable. */
}

function openingHand(count, seat, dealt) {
  if (!count) return [];
  const key = seat + "-" + count;
  const recent = Array.isArray(openings[key])
    ? openings[key].filter((x) => typeof x === "string").slice(0, 4)
    : [];
  const previous = recent[0]?.split("|") ?? [];
  const choices = [];
  function collect(from, hand) {
    if (hand.length === count) {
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
  const { hand, id } = best[rand(best.length)];
  openings[key] = [id, ...recent].slice(0, 4);
  dealt.add(id);
  return hand;
}
const living = (r) => r.players.filter((p) => p.hp > 0);
function note(r, msg) {
  r.log = [msg, ...r.log].slice(0, 6);
}
function deal(r) {
  r.round++;
  const n = r.roundSize ?? Math.min(8, r.round + 3);
  r.pulses = Array.from({ length: n }, (_, i) => i < Math.ceil(n / 2));
  for (let i = n - 1; i; i--) {
    const j = rand(i + 1);
    [r.pulses[i], r.pulses[j]] = [r.pulses[j], r.pulses[i]];
  }
  if (r.round === 1) {
    const dealt = new Set();
    for (const p of living(r)) {
      p.hand = openingHand(r.startItems ?? 2, p.id, dealt);
      p.recent = [...p.hand];
    }
    try {
      localStorage.setItem(historyKey, JSON.stringify(openings));
    } catch {
      /* Session only. */
    }
  } else {
    for (const p of living(r)) {
      const count = r.refill ?? Math.min(3, r.round);
      const added = [];
      for (let i = 0; i < count && p.hand.length < 4; i++) {
        const item = drawItem(rand, p.hand, p.recent);
        p.hand.push(item);
        added.push(item);
      }
      if (added.length) p.recent = added;
    }
  }
  note(r, "Round " + r.round + " · " + n + " new pulses");
}
function start(r) {
  Object.assign(r, {
    phase: "play",
    round: 0,
    log: [],
    inverted: false,
    item: null,
    effect: null,
    used: [],
    mult: 1,
    skip: false,
    last: null,
  });
  for (const p of r.players)
    Object.assign(p, { hp: r.max, hand: [], shield: false, peek: null });
  const humans = r.players.filter((p) => !p.ai);
  r.turn =
    r.firstTurn === "random"
      ? r.players[rand(r.players.length)].id
      : (r.firstTurn ??
        (humans.length === 1
          ? humans[0].id
          : r.players[rand(r.players.length)].id));
  deal(r);
}
function next(r, id) {
  let i = r.players.findIndex((p) => p.id === id);
  do {
    i = (i + 1) % r.players.length;
  } while (!r.players[i].hp);
  return r.players[i].id;
}
export function canChain(r, peek, action) {
  const used = r.used;
  if (used.length >= (r.itemLimit ?? 3) || used.includes(action)) return false;
  // Check the whole turn so an intervening item cannot bypass a restriction.
  if (used.includes("Jammer"))
    return used.length === 1 && action === "Inverter";
  if (action === "Jammer") return used.length === 0;
  if (action === "Repair Pack" && used.includes("Unstable Battery"))
    return false;
  if (action === "Unstable Battery" && used.includes("Repair Pack"))
    return false;
  // Commit to the current pulse once it has been modified.
  if (action === "Discard") return !r.inverted && r.mult === 1;
  if (action === "Spyglass") return !r.inverted;
  if (action === "Amplifier") return r.mult === 1 && peek !== false;
  if (action === "Inverter") return r.mult === 1 && !r.inverted;
  return true;
}
function act(r, p, action, target, random = rand) {
  if (r.phase !== "play" || p.id !== r.turn || !p.hp) return false;
  const q = living(r).find((x) => x.id === target);
  if (action !== "Route") {
    const i = p.hand.indexOf(action);
    if (i < 0 || !canChain(r, p.peek, action)) return false;
    const item = { name: action, actor: p.name };
    switch (action) {
      case "Repair Pack":
      case "Unstable Battery": {
        if (p.hp >= r.max) return false;
        const delta = action === "Repair Pack" ? 1 : random(2) ? 2 : -1;
        const before = p.hp;
        p.hp = Math.min(r.max, p.hp + delta);
        r.item = { ...item, change: p.hp - before };
        p.hand.splice(i, 1);
        r.used.push(action);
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
        if (!p.hp) finishTurn(r, p, false);
        return true;
      }
      case "Spyglass":
        p.peek = r.pulses.at(-1);
        break;
      case "Discard":
        if (r.pulses.length === 1) return false;
        break;
      case "Jammer":
        r.skip = true;
        break;
      case "Inverter":
        // Apply the flip on consumption so public counts never reveal its direction.
        r.inverted = true;
        p.peek = null;
        break;
      case "Shield":
        if (p.shield) return false;
        p.shield = true;
        break;
      case "Amplifier":
        r.mult = 2;
        break;
      case "Steal":
        if (!q || q === p || !q.hand.length) return false;
        p.hand.push(...q.hand.splice(rand(q.hand.length), 1));
        break;
      default:
        return false;
    }
    r.item = item;
    p.hand.splice(i, 1);
    r.used.push(action);
    note(
      r,
      p.name + " used " + action + (action === "Steal" ? " on " + q.name : ""),
    );
    if (action !== "Discard") return true;
  } else if (!q) return false;
  const bad = r.pulses.pop() !== r.inverted;
  for (const x of r.players) x.peek = null;
  r.last = bad ? "Surge" : "Clear";
  if (action === "Discard") {
    note(r, "Discarded " + r.last);
    if (r.pulses.length) return true;
  } else {
    const before = q.hp;
    if (bad && q.shield) q.shield = false;
    else if (bad) q.hp = Math.max(0, q.hp - r.mult);
    r.effect = {
      grid: q.id,
      surge: bad,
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
  finishTurn(r, p, !bad && q === p);
  return true;
}
function finishTurn(r, p, repeat) {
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
  if (!r.pulses.length) deal(r);
  return true;
}
function bot(r, p, random = rand) {
  const foes = living(r)
    .filter((x) => x !== p)
    .sort((a, b) => a.hp - b.hp);
  const foe = foes[0];
  const use = (item) => act(r, p, item, foe.id);
  // Count public totals without inspecting the order of the queue.
  const total = r.pulses.length;
  const danger = r.pulses.filter(Boolean).length;
  const risk =
    p.peek == null
      ? (r.inverted ? total - danger : danger) / total
      : Number(p.peek);
  const route = (send) => act(r, p, "Route", send ? foe.id : p.id);
  if (r.difficulty === "Easy") {
    if (!r.used.length && random(2) === 0) {
      for (const item of ["Repair Pack", "Shield", "Spyglass"])
        if (use(item)) return;
    }
    const guess = risk > 0 && risk < 1 && random(3) === 0;
    return route(guess ? random(2) === 1 : risk >= 0.5);
  }
  if (r.difficulty === "Hard") {
    const uncertain = risk > 0 && risk < 1;
    if (uncertain && use("Spyglass")) return;
    if (risk === 1 && !foe.shield) {
      if (foe.hp <= r.mult) return route(true);
      if (foe.hp === 2 && use("Amplifier")) return;
    }
    if (use("Repair Pack")) return;
    if (risk === 0) return route(false);
    if (use("Steal")) return;
    if (p.hp <= 2 && use("Shield")) return;
    if (p.hp > 1 && r.max - p.hp >= 2 && use("Unstable Battery")) return;
    if (risk >= 0.5) {
      if (use("Jammer")) return;
      if (!foe.shield && use("Amplifier")) return;
      if (!r.skip && use("Shield")) return;
      return route(true);
    }
    if (use("Shield")) return;
    if (use("Inverter")) return;
    if (!p.shield && p.hp === 1) {
      if (use("Discard")) return;
      return route(true);
    }
    return route(false);
  }
  if (
    r.used.length &&
    p.peek === true &&
    r.mult === 1 &&
    act(r, p, "Amplifier", foes[0].id)
  )
    return;
  if (!r.used.length)
    for (const a of [
      "Repair Pack",
      ...(p.hp > 1 && r.max - p.hp >= 2 ? ["Unstable Battery"] : []),
      "Spyglass",
      "Shield",
      "Jammer",
      "Amplifier",
      "Steal",
      "Inverter",
    ])
      if (act(r, p, a, foes[0].id)) return;
  route(risk >= 0.5);
}
export { start, act, bot, tools, note, drawItem };
