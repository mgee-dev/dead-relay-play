import { environmentId } from "./environments.js?v=env1";
import { ease, clamp } from "./item-cues.js?v=items2";

export const roundDurations = { opening: 2440, refill: 1460 };
export const roundBeats = { counts: 0.49, delivery: 0.54, arrive: 0.86 };

export const tableSlot = (i) => [i % 2 ? -2.1 : 2.1, 0, i < 2 ? 0.96 : -0.99];
export const backdropSlot = (i) => [i % 2 ? 24 : 76, i < 2 ? 65 : 53];

export function roundCue(previous, view) {
  const prior = previous?.matchId === view.matchId ? previous : null;
  const previousHand =
    prior && prior.you === view.you && !prior.covered ? prior.hand : [];
  const hand = view.covered ? [] : view.hand;
  const carried = [
    ...new Set(hand.filter((name) => previousHand.includes(name))),
  ];
  const additions = hand.slice();
  for (const name of previousHand) {
    const index = additions.indexOf(name);
    if (index >= 0) additions.splice(index, 1);
  }
  const slots = [...new Set(hand)];
  const visible = [...new Set(additions)]
    .filter((name) => !carried.includes(name))
    .map((name) => ({ name, slot: slots.indexOf(name), near: true }));
  for (const player of view.players) {
    const near = player.id === view.you;
    const before =
      prior?.players.find((candidate) => candidate.id === player.id)?.count ??
      0;
    const concealed = Math.max(
      0,
      player.count - before - (near ? visible.length : 0),
    );
    for (let i = 0; i < concealed; i++) visible.push({ near, slot: i });
  }
  return {
    round: view.round,
    ...(view.environment
      ? { environment: environmentId(view.environment) }
      : {}),
    opening: view.round === 1 && !prior,
    clear: view.total - view.bad,
    surge: view.bad,
    carried,
    deliveries: visible,
  };
}

// Version-one history records only the public pulse composition of a round.
export function replayRound(event, environment) {
  return {
    round: event.round,
    ...(environment ? { environment: environmentId(environment) } : {}),
    opening: event.round === 1,
    clear: event.total - event.surges,
    surge: event.surges,
    carried: [],
    deliveries: [],
  };
}

export function roundFrame(t, opening) {
  t = clamp(t);
  const reset = ease(t / 0.11) * (1 - ease((t - 0.18) / 0.19));
  const charge = ease((t - 0.17) / 0.31) * (1 - ease((t - 0.51) / 0.17));
  const hatch = ease((t - 0.49) / 0.1) * (1 - ease((t - 0.85) / 0.13));
  const ready = ease((t - 0.83) / 0.14);
  return {
    t,
    opening,
    reset,
    charge,
    hatch,
    ready,
    chamber: opening ? 0.42 + 0.58 * ease((t - 0.04) / 0.51) : 1,
    inspection: ease((t - 0.68) / 0.1) * (1 - ease((t - 0.87) / 0.13)),
  };
}
export function deliveryProgress(frame, index, count) {
  const stagger = (index * 0.095) / Math.max(1, count - 1);
  return ease((frame.t - roundBeats.delivery - stagger) / (0.31 - stagger));
}
