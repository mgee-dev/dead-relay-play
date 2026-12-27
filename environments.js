export const originalEnvironment = "dr07";
export const environments = Object.freeze({
  dr07: {
    name: "DR / 07",
    description:
      "The original relay chamber, built around a sealed pressure door.",
  },
  reactor: {
    name: "Reactor 09",
    description:
      "Twin coolant towers, pressure valves and amber service lights.",
  },
  orbital: {
    name: "Orbital Station",
    description: "A cold-lit observation deck above a ringed planet.",
  },
  cryogenic: {
    name: "Cryogenic Laboratory",
    description: "Frosted containment pods and insulated coolant manifolds.",
  },
  abyssal: {
    name: "Abyssal Facility",
    description: "A submerged research bay behind reinforced pressure glass.",
  },
});
const ids = Object.keys(environments);
export const validEnvironment = (id) =>
  typeof id === "string" && Object.hasOwn(environments, id);
export const environmentId = (id) =>
  validEnvironment(id) ? id : originalEnvironment;
export const validEnvironmentChoice = (choice) =>
  choice === "random" || validEnvironment(choice);

function chooseIndex(n) {
  const limit = 2 ** 32 - (2 ** 32 % n);
  const value = new Uint32Array(1);
  do {
    crypto.getRandomValues(value);
  } while (value[0] >= limit);
  return value[0] % n;
}
export function selectEnvironment(choice, random = chooseIndex) {
  return choice === "random" ? ids[random(ids.length)] : environmentId(choice);
}
export function rerollEnvironment(match, random) {
  match.environment = selectEnvironment(
    match.environmentChoice ?? "random",
    random,
  );
  return match.environment;
}
