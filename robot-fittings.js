import * as T from "./three/three.module.min.js";

// Individual attachments sit on the existing body and head pivots.
export function fitRobot(id, { part, head, body, round, oct, emitter }) {
  const alloy = 0x929894,
    ceramic = 0x222e33,
    seal = 0x151b1d,
    brass = 0xa07550,
    red = 0x944737;
  const b = (...args) => part(body, ...args);
  const h = (...args) => part(head, ...args);
  const tube = (parent, color, points, r) =>
    part(
      parent,
      color,
      0,
      0,
      0,
      1,
      1,
      1,
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
        12,
        r,
        6,
      ),
    );
  const cap = (parent, color, x, y, z, r, depth, kind = round) => {
    const cylinder = part(parent, color, x, y, z, r, depth, r, kind);
    cylinder.rotation.x = Math.PI / 2;
    return cylinder;
  };
  const sensor = (x, y, z, r) => {
    cap(head, seal, x, y, z, r, 0.062, oct);
    cap(head, alloy, x, y, z + 0.044, r * 0.84, 0.038);
    cap(head, ceramic, x, y, z + 0.071, r * 0.6, 0.017);
    cap(head, emitter, x - 0.014, y + 0.012, z + 0.084, r * 0.29, 0.011);
  };

  if (id === "echo") {
    for (const side of [-1, 1]) {
      cap(body, ceramic, side * 1.43, 0.42, 0.91, 0.22, 0.24, oct);
      cap(body, brass, side * 1.43, 0.42, 1.052, 0.148, 0.06, oct);
      cap(body, seal, side * 1.43, 0.42, 1.092, 0.093, 0.055);
      h(alloy, side * 0.55, -0.03, 0.647, 0.092, 0.19, 0.062).rotation.z =
        side * 0.17;
      tube(
        head,
        ceramic,
        [
          [side * 0.51, -0.025, 0.52],
          [side * 0.67, -0.28, 0.43],
          [side * 0.47, -0.55, 0.31],
        ],
        0.035,
      );
      for (let i = 0; i < 4; i++)
        b(alloy, side * (1.1 + i * 0.17), 0.39, 1.5, 0.054, 0.026, 0.125);
    }
    b(red, 0, 0.3, 0.576, 0.86, 0.22, 0.085);
    for (const x of [-0.29, 0.29])
      cap(body, brass, x, 0.315, 0.63, 0.031, 0.025, oct);
    h(brass, 0, 0.895, 0.537, 0.36, 0.035, 0.039);
  } else if (id === "bastion") {
    for (const side of [-1, 1]) {
      cap(body, seal, side * 0.91, 0.46, 0.782, 0.18, 0.092, oct);
      cap(body, alloy, side * 0.91, 0.46, 0.851, 0.123, 0.071, oct);
      cap(body, ceramic, side * 0.91, 0.46, 0.896, 0.066, 0.036);
      h(brass, side * 0.58, 0.22, 0.512, 0.118, 0.035, 0.024);
      for (const y of [0.43, 0.58, 0.73])
        h(alloy, side * 0.69, y, 0.463, 0.052, 0.038, 0.044);
      tube(
        body,
        seal,
        [
          [side * 0.64, 0.77, 0.414],
          [side * 0.842, 0.65, 0.48],
          [side * 1.13, 0.45, 0.51],
        ],
        0.059,
      );
    }
    h(ceramic, 0, 0.46, 0.466, 1.27, 0.076, 0.14);
    for (let i = -2; i <= 2; i++)
      h(emitter, i * 0.17, 0.283, 0.552, 0.083, 0.043, 0.016);
  } else if (id === "flux") {
    sensor(-0.31, 0.37, 0.722, 0.121);
    for (const y of [0.32, 0.47])
      tube(
        body,
        y === 0.32 ? red : ceramic,
        [
          [0.41, y, 0.68],
          [0.73, y + 0.09, 0.76],
          [1.03, y - 0.15, 0.72],
        ],
        0.043,
      );
    cap(body, seal, -1.05, 0.58, 0.77, 0.235, 0.05, oct);
    for (let i = 0; i < 5; i++)
      cap(
        body,
        alloy,
        -1.05 + 0.137 * Math.sin(i * 1.257),
        0.58 + 0.137 * Math.cos(i * 1.257),
        0.814,
        0.021,
        0.028,
      );
    for (let i = 0; i < 3; i++)
      h(brass, 0.18 + i * 0.119, 0.184, 0.509, 0.054, 0.044, 0.029);
  } else if (id === "cipher") {
    for (const side of [-1, 1]) {
      sensor(side * 0.205, 0.36, 0.555, 0.111);
      cap(body, alloy, 0.72 * side, 0.53, 0.223, 0.081, 0.053);
      tube(
        head,
        ceramic,
        [
          [side * 0.38, 0.6, 0.073],
          [side * 0.45, 0.27, 0.164],
          [side * 0.29, -0.08, 0.286],
        ],
        0.036,
      );
      h(brass, side * 0.42, 0.74, -0.061, 0.105, 0.129, 0.118);
    }
    for (let i = -1; i <= 1; i++)
      b(brass, i * 0.117, 0.355, 0.356, 0.067, 0.029, 0.022);
  } else {
    h(seal, 0, 0.405, 0.532, 0.8, 0.079, 0.041);
    for (let i = -3; i <= 3; i++)
      h(emitter, i * 0.088, 0.418, 0.561, 0.045, 0.024, 0.022);
    for (const side of [-1, 1]) {
      cap(head, ceramic, side * 0.43, 0.308, 0.449, 0.133, 0.057, oct);
      cap(head, alloy, side * 0.43, 0.308, 0.489, 0.087, 0.044, oct);
      h(red, side * 0.304, 0.582, 0.413, 0.17, 0.057, 0.035).rotation.z =
        side * 0.14;
      tube(
        body,
        seal,
        [
          [side * 0.62, 0.49, 0.55],
          [side * 0.83, 0.34, 0.71],
          [side * 1.19, 0.32, 0.79],
        ],
        0.047,
      );
      cap(body, brass, side * 1.29, 0.41, 1.127, 0.085, 0.045, oct);
    }
  }

  const pair = [-1, 1].map((side) => {
    const hinge = b(
      ceramic,
      side * 0.355,
      0.7,
      0.222,
      0.137,
      0.201,
      0.137,
      oct,
    );
    const rod = b(alloy, side * 0.355, 0.94, 0.23, 0.074, 0.35, 0.074, round);
    hinge.userData.animated = rod.userData.animated = true;
    return { side, hinge, rod };
  });
  const from = new T.Vector3(),
    to = new T.Vector3(),
    axis = new T.Vector3(),
    up = new T.Vector3(0, 1, 0);
  return (pose, signal) => {
    for (const { side, hinge, rod } of pair) {
      from.set(side * 0.355, 0.77, 0.24);
      to.set(side * 0.249, pose.y - 0.38 + signal * 0.038, 0.255);
      axis.subVectors(to, from);
      rod.position.copy(from).lerp(to, 0.5);
      rod.scale.y = axis.length() + 0.11;
      rod.quaternion.setFromUnitVectors(up, axis.normalize());
      hinge.rotation.z = side * (-0.08 - signal * 0.1);
    }
  };
}
