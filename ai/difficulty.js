export const difficulties = {
  Easy: {
    items: 1,
    depth: 1,
    nodes: 16,
    lookAhead: 0,
    resources: 0.62,
    noise: 0.96,
  },
  Medium: {
    items: 2,
    depth: 2,
    nodes: 24,
    planningNodes: 96,
    lookAhead: 0.38,
    resources: 0.84,
    noise: 0.52,
  },
  Hard: {
    items: Infinity,
    depth: 3,
    nodes: 64,
    planningNodes: 288,
    lookAhead: 0.86,
    resources: 1,
    noise: 0.064,
  },
  Expert: {
    items: Infinity, depth: 4, nodes: 112, planningNodes: 420, lookAhead: 0.87,
    resources: 1.08, noise: 0.025,
  },
};
export const difficultyConfig = (level) =>
  Object.hasOwn(difficulties, level)
    ? difficulties[level]
    : difficulties.Medium;
