import {
  activeItems,
  effectiveTickets,
  integer,
  openingPool,
  variants,
} from "./expansion-rules.js?v=expansion1";

export function weightedPick(weights, random) {
  const tickets = Object.values(weights).reduce((sum, n) => sum + n, 0);
  if (!tickets) return undefined;
  let pick = random(tickets);
  for (const [item, count] of Object.entries(weights)) {
    pick -= count;
    if (pick < 0) return item;
  }
}
export function customOpening(rules, random) {
  const weights = effectiveTickets(rules);
  const eligible = Object.fromEntries(
    openingPool(rules).map((item) => [item, weights[item]]),
  );
  return Array.from({ length: rules.startItems }, () => {
    const item = weightedPick(eligible, random);
    delete eligible[item];
    return item;
  });
}

const reserveCopies = (weight) => (weight ? 1 + Math.ceil(weight / 18) : 0);

export function setupSupply(match) {
  if (variants[match.expansion?.variant]?.supply !== "finite") return;
  match.supply = Object.fromEntries(
    Object.entries(effectiveTickets(match)).map(([name, weight]) => [
      name,
      reserveCopies(weight),
    ]),
  );
  match.reserve = Object.values(match.supply).reduce((sum, n) => sum + n, 0);
}

export function consumeSupply(match, item) {
  if (!match.supply) return;
  if (--match.supply[item] < 0) throw Error("Reserved module exhausted");
  match.reserve--;
}

const cycle = ["Stable supply", "Lean supply", "Surplus supply"];
export const gridCondition = (round) => cycle[(round - 1) % cycle.length];
export function refillLimit(match, round = match.round) {
  const base = match.refill ?? 2;
  if (match.expansion?.variant !== "adaptive") return base;
  return Math.max(0, base + [0, -1, 1][(round - 1) % cycle.length]);
}

function advancedDraw(match, player, added, random, recovery) {
  const weights = effectiveTickets(match);
  const custom = match.expansion.weights !== null;
  const battery = "Unstable Battery";
  const tickets = Object.fromEntries(
    Object.entries(weights).map(([item, weight]) => {
      const copies = player.hand.filter((name) => name === item).length;
      if (
        !weight ||
        (match.supply && !match.supply[item]) ||
        added.includes(item) ||
        copies >= (item === battery ? 1 : 2)
      )
        return [item, 0];
      const scarcity = copies ? 1 : player.recent.includes(item) ? 2 : 3;
      return [
        item,
        (item === "Repair Pack" && !custom ? recovery.repairWeight : weight) *
          scarcity,
      ];
    }),
  );
  if (custom) return weightedPick(tickets, random);
  const available = tickets[battery] > 0;
  delete tickets[battery];
  if (available && random(recovery.batteryEvery) === 0) return battery;
  return weightedPick(tickets, random) ?? (available ? battery : undefined);
}

export function advancedRefill(match, players, random, recovery) {
  const count = refillLimit(match);
  const additions = players.map(() => []);
  const order = match.supply && match.round % 2 === 1 ? [1, 0] : [0, 1];
  const capacity = match.expansion.capacity;
  for (let i = 0; i < count; i++) {
    for (const seat of order) {
      const player = players[seat];
      if (!player || player.hand.length >= capacity) continue;
      const item = advancedDraw(
        match,
        player,
        additions[seat],
        random,
        recovery,
      );
      if (!item) continue;
      consumeSupply(match, item);
      player.hand.push(item);
      additions[seat].push(item);
      match.stats[item].dealt++;
    }
  }
  players.forEach((player, seat) => {
    if (additions[seat].length) player.recent = additions[seat];
  });
}

export function publicVariant(match) {
  const id = match.expansion?.variant;
  if (id === "stock") return { reserve: match.reserve };
  if (id === "adaptive")
    return {
      condition: gridCondition(match.round),
      nextCondition: gridCondition(match.round + 1),
      refill: refillLimit(match),
      nextRefill: refillLimit(match, match.round + 1),
    };
  return null;
}

export function validPublicVariant(value, id, round) {
  if (!integer(round, 1, 100000)) return null;
  if (id === "stock")
    return integer(value?.reserve, 0, 160) ? { reserve: value.reserve } : null;
  if (
    id === "adaptive" &&
    value?.condition === gridCondition(round) &&
    value.nextCondition === gridCondition(round + 1) &&
    integer(value.refill, 0, 5) &&
    integer(value.nextRefill, 0, 5)
  )
    return {
      condition: value.condition,
      nextCondition: value.nextCondition,
      refill: value.refill,
      nextRefill: value.nextRefill,
    };
  return null;
}

const seat = (n) => n === 0 || n === 1;
export function createDraft(settings, first) {
  return {
    first,
    slots: settings.startItems,
    market: openingPool(settings, true),
    picks: [],
  };
}
export function draftTurn(draft) {
  if (draft.picks.length >= draft.slots * 2) return null;
  const step = draft.picks.length % 4;
  return step === 0 || step === 3 ? draft.first : 1 - draft.first;
}
export function draftHands(draft) {
  return [0, 1].map((side) =>
    draft.picks.filter(({ seat }) => seat === side).map(({ item }) => item),
  );
}
export function draftAvailability(draft, item) {
  if (!draft.market.includes(item)) return 0;
  const copies = draft.market.length >= draft.slots * 2 ? 1 : 2;
  return copies - draft.picks.filter((pick) => pick.item === item).length;
}
export function pickDraft(draft, who, item, step) {
  if (
    step !== draft.picks.length ||
    !seat(who) ||
    who !== draftTurn(draft) ||
    !draftAvailability(draft, item) ||
    draft.picks.some((pick) => pick.seat === who && pick.item === item)
  )
    return false;
  draft.picks.push({ seat: who, item });
  return true;
}
export function readDraft(input, settings) {
  if (
    !seat(input?.first) ||
    !Array.isArray(input.picks) ||
    input.picks.length > settings.startItems * 2
  )
    return null;
  const draft = createDraft(settings, input.first);
  if (
    input.slots !== draft.slots ||
    !Array.isArray(input.market) ||
    JSON.stringify(input.market) !== JSON.stringify(draft.market)
  )
    return null;
  for (const pick of input.picks)
    if (!pick || !pickDraft(draft, pick.seat, pick.item, draft.picks.length))
      return null;
  return draft;
}

export function validSupply(match) {
  if (match.expansion?.variant !== "stock") return match.supply === undefined;
  const pool = effectiveTickets(match);
  const stock = match.supply;
  return (
    !!stock &&
    activeItems.every((item) =>
      integer(stock[item], 0, reserveCopies(pool[item])),
    ) &&
    activeItems.reduce((sum, item) => sum + stock[item], 0) === match.reserve
  );
}
