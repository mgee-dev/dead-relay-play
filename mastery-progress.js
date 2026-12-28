import { challengeById, tutorialById } from "./mastery-data.js?v=recovery-refills";

export const masteryKey = "dead-relay.mastery.v1";
const empty = () => ({ version: 1, best: {}, lessons: [] });

export function validateMastery(value) {
  if (
    value?.version !== 1 ||
    !value.best ||
    typeof value.best !== "object" ||
    Array.isArray(value.best) ||
    !Array.isArray(value.lessons) ||
    value.lessons.length > tutorialById.size ||
    Object.keys(value.best).length > challengeById.size
  )
    return null;
  const best = {};
  for (const [id, stars] of Object.entries(value.best)) {
    if (!challengeById.has(id) || ![1, 2, 3].includes(stars)) return null;
    best[id] = stars;
  }
  if (value.lessons.some((id) => !tutorialById.has(id))) return null;
  return { version: 1, best, lessons: [...new Set(value.lessons)] };
}

export const milestones = [
  ["Probability", ["carrier-odds", "expected-amplification"]],
  ["Information management", ["window-odds", "shifted-window"]],
  ["Item combinations", ["flip-boost", "reshape-then-read"]],
  ["Queue manipulation", ["open-the-capacity", "inherit-the-window"]],
  ["Resource management", ["battery-at-one", "refill-space"]],
  ["Advanced strategy", ["one-shot-window", "synthesis"]],
];
export const earnedMilestones = (data) =>
  milestones.filter(([, ids]) => ids.every((id) => data.best[id] === 3));

export function masteryStore(storage) {
  let progress = empty(),
    saved = !!storage;
  try {
    progress =
      validateMastery(JSON.parse(storage?.getItem(masteryKey) ?? "null")) ??
      empty();
  } catch {
    saved = false;
  }
  function save() {
    try {
      if (!storage) return (saved = false);
      storage.setItem(masteryKey, JSON.stringify(progress));
      return (saved = true);
    } catch {
      return (saved = false);
    }
  }
  return {
    get progress() {
      return progress;
    },
    get saved() {
      return saved;
    },
    finish(exercise, stars) {
      if (![1, 2, 3].includes(stars)) return false;
      if (exercise.tutorial) {
        if (
          !tutorialById.has(exercise.id) ||
          progress.lessons.includes(exercise.id)
        )
          return false;
        progress.lessons.push(exercise.id);
      } else {
        if (
          !challengeById.has(exercise.id) ||
          (progress.best[exercise.id] ?? 0) >= stars
        )
          return false;
        progress.best[exercise.id] = stars;
      }
      save();
      return true;
    },
    export() {
      return JSON.stringify(progress, null, 2);
    },
    import(value) {
      const valid = validateMastery(value);
      if (!valid) return false;
      progress = valid;
      save();
      return true;
    },
    reset() {
      progress = empty();
      save();
    },
  };
}
