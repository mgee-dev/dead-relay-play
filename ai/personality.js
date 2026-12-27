export const personalities = {
  echo: { item: {}, shield: 0, selfRisk: 0, initiative: 0, noise: 1 },
  bastion: {
    item: { Shield: 0.24, "Repair Pack": 0.13 },
    shield: 0.18,
    selfRisk: 0.14,
    initiative: -0.02,
    noise: 0.95,
  },
  flux: {
    item: { Inverter: 0.11, "Unstable Battery": 0.07 },
    shield: 0,
    selfRisk: -0.035,
    initiative: 0.01,
    noise: 1.13,
  },
  cipher: {
    item: { Spyglass: 0.28, Discard: 0.2 },
    shield: 0,
    selfRisk: 0,
    initiative: 0,
    noise: 0.94,
  },
  apex: {
    item: { Amplifier: 0.21, Jammer: 0.12 },
    shield: 0,
    selfRisk: 0.02,
    initiative: 0.075,
    noise: 0.89,
  },
};
export const personalityConfig = (id) =>
  Object.hasOwn(personalities, id) ? personalities[id] : personalities.echo;
