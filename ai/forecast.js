// Static grid endurance estimate for equiprobable future losses to either grid.
// Turns still use the exact known queue composition and current scan.
const race = Array.from({ length: 14 }, () => Array(14).fill(0));
for (let own = 1; own <= 13; own++) {
  race[own][0] = 1;
  for (let rival = 1; rival <= 13; rival++)
    race[own][rival] = (race[own - 1][rival] + race[own][rival - 1]) / 2;
}
export const raceValue = (own, rival, shield, rivalShield) =>
  2.3 * (2 * race[own + Number(!!shield)][rival + Number(!!rivalShield)] - 1);

// Future routes use only public counts. Active private scans are evaluated in
// the current turn and expire before this search begins.
export function publicForecast(max, initiative, depth) {
  const cache = new Map();
  const powerValue = (hp) => hp - (hp === 1 ? 0.39 : hp === 2 ? 0.13 : 0);
  function position(own, rival, shield, rivalShield) {
    if (!own) return -24 - max;
    if (!rival) return 24 + max;
    return (
      powerValue(own) -
      powerValue(rival) +
      raceValue(own, rival, shield, rivalShield) +
      (shield ? (own === 1 ? 0.77 : 0.51) : 0) -
      (rivalShield ? (rival === 1 ? 0.77 : 0.51) : 0)
    );
  }

  function search(total, surges, own, rival, shield, rivalShield, left) {
    const value = position(own, rival, shield, rivalShield);
    if (!own || !rival) return value;
    if (!total || !left) return value + initiative;
    // Fixed field sizes follow the maximum queue and grid power.
    const key =
      (((total * 11 + surges) * 13 + own) * 13 + rival) * 16 +
      Number(shield) * 8 +
      Number(rivalShield) * 4 +
      left;
    if (cache.has(key)) return cache.get(key);
    const risk = surges / total;
    function after(raw, self) {
      const hit = raw && self;
      const sent = raw && !self;
      const a = hit && !shield ? own - 1 : own;
      const b = sent && !rivalShield ? rival - 1 : rival;
      const aShield = shield && !hit;
      const bShield = rivalShield && !sent;
      const immediate = position(a, b, aShield, bShield);
      if (!a || !b) return immediate;
      const remaining = total - 1;
      const bad = surges - Number(raw);
      const future =
        self && !raw
          ? search(remaining, bad, a, b, aShield, bShield, left - 1)
          : -search(remaining, bad, b, a, bShield, aShield, left - 1);
      return immediate + 0.78 * (future - immediate);
    }
    const route = (self) =>
      (risk ? risk * after(true, self) : 0) +
      (risk < 1 ? (1 - risk) * after(false, self) : 0);
    const best = Math.max(route(true), route(false));
    cache.set(key, best);
    return best;
  }
  return (state, retained) => {
    const { total, surges, hp, rivalHp, shield, rivalShield } = state;
    const present = position(hp, rivalHp, shield, rivalShield);
    return retained
      ? search(total, surges, hp, rivalHp, shield, rivalShield, depth) - present
      : -search(total, surges, rivalHp, hp, rivalShield, shield, depth) -
          present;
  };
}
