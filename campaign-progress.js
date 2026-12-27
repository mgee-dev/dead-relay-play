import {
  chapters,
  missions,
  missionById,
} from "./campaign-data.js?v=campaign1";

export const campaignKey = "dead-relay.campaign.v1";
export const emptyCampaign = () => ({
  version: 1,
  selected: missions[0].id,
  results: {},
});
const whole = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
const open = (entry) => entry?.best?.stars > 0;

export function unlocked(progress, id) {
  const index = missions.findIndex((mission) => mission.id === id);
  return (
    index >= 0 &&
    (index === 0 || open(progress.results[missions[index - 1].id]))
  );
}
export function nextMission(progress) {
  return (
    missions.find((mission) => !open(progress.results[mission.id])) ??
    missions.at(-1)
  );
}
export function campaignSummary(progress) {
  const completed = missions.filter((mission) =>
    open(progress.results[mission.id]),
  );
  return {
    completed: completed.length,
    stars: completed.reduce(
      (sum, mission) => sum + progress.results[mission.id].best.stars,
      0,
    ),
    attempts: Object.values(progress.results).reduce(
      (sum, row) => sum + row.attempts,
      0,
    ),
    records: chapters.filter((chapter) =>
      open(progress.results[chapter.missions.at(-1).id]),
    ),
  };
}
export function validateCampaign(value) {
  if (
    value?.version !== 1 ||
    !missionById.has(value.selected) ||
    !value.results ||
    typeof value.results !== "object" ||
    Array.isArray(value.results)
  )
    return null;
  const results = {};
  for (const [id, row] of Object.entries(value.results)) {
    const mission = missionById.get(id);
    if (!mission || !whole(row?.attempts, 1, 1_000_000)) return null;
    let best = null;
    if (row.best !== null) {
      const { stars, power, rounds, routes } = row.best ?? {};
      if (
        !whole(stars, 1, 3) ||
        !whole(power, 1, mission.config.max) ||
        !whole(rounds, 1, Number.MAX_SAFE_INTEGER) ||
        !whole(routes, 0, Number.MAX_SAFE_INTEGER)
      )
        return null;
      best = { stars, power, rounds, routes };
    }
    results[id] = { attempts: row.attempts, best };
  }
  const progress = { version: 1, selected: value.selected, results };
  return unlocked(progress, value.selected) &&
    Object.keys(results).every((id) => unlocked(progress, id))
    ? progress
    : null;
}

export function campaignStore(storage) {
  let progress = emptyCampaign(),
    status = "";
  try {
    const raw = storage?.getItem(campaignKey);
    if (raw != null) {
      progress = validateCampaign(JSON.parse(raw));
      if (!progress) throw new Error("Invalid save");
    }
    if (!storage) status = "Campaign progress is available for this tab.";
  } catch {
    progress = emptyCampaign();
    status =
      "Saved campaign progress could not be read. A new campaign is available.";
  }

  function write(next) {
    progress = next;
    try {
      if (!storage) throw new Error("No storage");
      storage.setItem(campaignKey, JSON.stringify(progress));
      status = "";
    } catch {
      status =
        "Campaign progress is available for this tab. Export it to keep a copy.";
    }
  }
  return {
    get progress() {
      return progress;
    },
    get status() {
      return status;
    },
    select(id) {
      if (!unlocked(progress, id)) return false;
      if (progress.selected !== id) write({ ...progress, selected: id });
      return true;
    },
    attempt(id) {
      if (!unlocked(progress, id)) return false;
      const row = progress.results[id];
      write({
        ...progress,
        selected: id,
        results: {
          ...progress.results,
          [id]: {
            attempts: Math.min(1_000_000, (row?.attempts ?? 0) + 1),
            best: row?.best ?? null,
          },
        },
      });
      return true;
    },
    finish(id, result) {
      const row = progress.results[id];
      if (!row || !result.stars) return;
      const best = row.best;
      if (
        best &&
        (best.stars > result.stars ||
          (best.stars === result.stars &&
            (best.power > result.power ||
              (best.power === result.power && best.rounds <= result.rounds))))
      )
        return;
      const { stars, power, rounds, routes } = result;
      write({
        ...progress,
        results: {
          ...progress.results,
          [id]: { ...row, best: { stars, power, rounds, routes } },
        },
      });
    },
    import(value) {
      const decoded = validateCampaign(value);
      if (!decoded) return false;
      write(decoded);
      return true;
    },
    reset() {
      write(emptyCampaign());
    },
  };
}

export function evaluateMission(mission, record) {
  const events = record.events;
  const local = events.filter((event) => event.actor === 0);
  const items = local.filter((event) => event.kind === "item");
  const routes = local.filter((event) => event.kind === "pulse");
  const final = events.at(-1);
  const met = mission.objectives.map((objective) => {
    switch (objective.kind) {
      case "use":
        return items.some((event) => event.item === objective.item);
      case "route":
        return (
          routes.filter((event) => event.target === objective.target).length >=
          objective.count
        );
      case "power":
        return final.power[0] >= objective.min;
      case "limit":
        return items.length <= objective.max;
      case "variety":
        return new Set(items.map((event) => event.item)).size >= objective.min;
      case "pair":
        return items.some(
          (event) =>
            event.item === objective.items[0] &&
            items.some(
              (other) =>
                other.item === objective.items[1] &&
                other.turn === event.turn &&
                other.round === event.round,
            ),
        );
      default:
        return false;
    }
  });
  return {
    stars: record.winner === 0 ? 1 + met.filter(Boolean).length : 0,
    met,
    power: final.power[0],
    rounds: final.round,
    routes: routes.length,
  };
}
