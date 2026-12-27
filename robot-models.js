import * as T from "./three/three.module.min.js";
import { opponents, opponentId } from "./opponents.js?v=robots1";

import { batchParts } from "./surfaces.js?v=graphics2";
import { fitRobot } from "./robot-fittings.js?v=graphics2";

const black = 0x171b1d,
  steel = 0x647076,
  dark = 0x28373d,
  oxide = 0x77493b,
  brass = 0xb38856;
const profile = {
  echo: {
    accent: 0xffec99,
    pitch: 0.04,
    turn: 0.21,
    roll: 0.17,
    response: 0.045,
  },
  bastion: {
    accent: 0xf1ba68,
    pitch: 0.034,
    turn: 0.1,
    roll: 0.027,
    response: 0.038,
  },
  flux: {
    accent: 0xff9b62,
    pitch: 0.068,
    turn: 0.2,
    roll: 0.12,
    response: 0.105,
  },
  cipher: {
    accent: 0xbfeaff,
    pitch: 0.021,
    turn: 0.22,
    roll: 0.021,
    response: 0.059,
  },
  apex: {
    accent: 0xc76054,
    pitch: 0.035,
    turn: 0.105,
    roll: 0.032,
    response: 0.049,
  },
};

function buildEcho({ box, round, orb, part, head, body, emitter }) {
  const d = (c, x, y, ...args) => part(head, c, x, y - 1.42, ...args);
  const b = (...args) => part(body, ...args);
  b(0x5e1213, 0, 0.16, 0, 1.75, 1.1, 0.64, orb);
  d(0x181619, 0, 1.45, 0, 0.91, 1.03, 0.85, orb);
  d(0x81291e, 0, 1.43, 0.43, 0.77, 0.87, 0.56, orb);
  const eyes = [];
  for (const side of [-1, 1]) {
    d(0x181619, side * 0.31, 1.6, 0.93, 0.24, 0.21, 0.12, orb);
    const trim = d(
      0xe3aa51,
      side * 0.31,
      1.6,
      1.013,
      1,
      1,
      1,
      new T.TorusGeometry(0.198, 0.022, 5, 14),
    );
    trim.scale.y = 0.9;
    eyes.push(d(emitter, side * 0.31, 1.61, 1.055, 0.072, 0.098, 0.03, orb));
    b(0x640f12, side * 1.42, 0.36, 0.54, 0.46, 0.49, 1.09, orb);
    b(0x181619, side * 1.37, 0.35, 1.26, 0.47, 0.31, 0.44, orb);
    for (let j = 0; j < 4; j++)
      b(0xe3aa51, side * (1.1 + j * 0.17), 0.33, 1.6, 0.06, 0.09, 0.18, orb);
  }
  d(0x181619, 0, 1.16, 0.91, 0.45, 0.21, 0.105, orb);
  for (let i = -4; i <= 4; i++)
    d(
      0xc59c67,
      i * 0.085,
      1.12 + 0.009 * i * i,
      1.01 - 0.005 * i * i,
      0.057,
      0.11,
      0.04,
      box,
    );
  d(0x181619, 0, 2.26, 0.06, 1.1, 0.1, 0.89, round);
  d(0x181619, 0, 2.56, 0, 0.78, 0.56, 0.74, round);
  d(0xe3aa51, 0, 2.4, 0, 0.79, 0.07, 0.76, round);
  const chest = body.children[0];
  for (const mesh of [chest, ...eyes]) mesh.userData.animated = true;
  return (breath, glance, tilt, blink) => {
    chest.scale.y = 1.1 + 0.045 * breath;
    eyes.forEach((eye, i) => {
      eye.position.x = (i ? 1 : -1) * 0.31 - 0.043 * glance + 0.023 * tilt;
      eye.scale.y = 0.098 * Math.max(0.015, 1 - blink);
    });
  };
}

function buildBastion({ box, round, oct, part, head, body, emitter }) {
  const b = (...args) => part(body, ...args),
    h = (...args) => part(head, ...args);
  b(dark, 0, 0.24, 0, 2.25, 0.62, 0.96, oct);
  b(0x655e52, 0, 0.53, 0.29, 2.45, 0.36, 0.86);
  b(black, 0, 0.42, 0.73, 1.29, 0.22, 0.078);
  for (let i = -2; i <= 2; i++)
    b(steel, i * 0.23, 0.43, 0.78, 0.074, 0.14, 0.02);
  b(steel, 0, 0.83, 0, 0.83, 0.36, 0.7, round);
  const shoulders = [];
  for (const s of [-1, 1]) {
    const shoulder = new T.Group();
    shoulder.position.set(s * 1.45, 0.46, 0.26);
    body.add(shoulder);
    shoulders.push(shoulder);
    part(shoulder, 0x74644d, 0, 0.12, 0, 0.94, 0.64, 0.66, oct);
    part(shoulder, steel, 0, 0.42, 0, 0.68, 0.075, 0.52);
    part(shoulder, brass, s * 0.29, 0.17, 0.36, 0.17, 0.25, 0.028);
    part(shoulder, black, 0, -0.035, 0.66, 0.46, 0.38, 1.03);
    part(shoulder, dark, 0, -0.024, 1.16, 0.59, 0.35, 0.46);
    for (let i = -1; i <= 1; i++)
      part(shoulder, steel, i * 0.16, -0.02, 1.4, 0.097, 0.13, 0.088);
  }
  h(dark, 0, 0.16, 0, 1.56, 1.02, 0.85);
  h(0x6b6252, 0, 0.74, -0.03, 1.48, 0.24, 0.91);
  h(steel, 0, 0.82, -0.04, 1.3, 0.08, 0.72);
  h(black, 0, 0.28, 0.452, 1.37, 0.28, 0.11);
  h(emitter, 0, 0.29, 0.516, 0.96, 0.062, 0.044);
  h(oxide, 0, -0.12, 0.45, 0.93, 0.12, 0.1);
  for (const s of [-1, 1]) {
    const bearing = h(steel, s * 0.83, 0.24, 0, 0.25, 0.2, 0.26, round);
    bearing.rotation.z = Math.PI / 2;
    h(brass, s * 0.64, 0.49, 0.496, 0.15, 0.07, 0.03);
    h(dark, s * 0.61, 0.03, 0.47, 0.24, 0.18, 0.11);
  }
  return (breath) =>
    shoulders.forEach((part, i) => {
      part.rotation.z = (i === 0 ? 1 : -1) * 0.023 * breath;
    });
}

function buildFlux({ round, oct, orb, part, head, body, emitter }) {
  const b = (...args) => part(body, ...args),
    h = (...args) => part(head, ...args);
  const forward = (part) => {
    part.rotation.x = Math.PI / 2;
    return part;
  };
  b(0x493531, 0.23, 0.3, 0, 1.54, 0.64, 0.88, oct);
  b(steel, -0.37, 0.5, 0.19, 0.68, 0.37, 0.56);
  b(oxide, 0.45, 0.5, 0.54, 0.94, 0.36, 0.31);
  const rotor = forward(b(black, -1.05, 0.58, 0.55, 0.46, 0.21, 0.46, round));
  forward(b(brass, -1.05, 0.58, 0.69, 0.36, 0.09, 0.36, round));
  for (const y of [0.32, 0.49]) {
    const pipe = new T.CatmullRomCurve3(
      [
        [-0.73, y, 0.63],
        [-0.57, y + 0.12, 0.77],
        [-0.34, y + 0.11, 0.77],
        [-0.17, y + 0.26, 0.49],
      ].map((point) => new T.Vector3(...point)),
    );
    b(brass, 0, 0, 0, 1, 1, 1, new T.TubeGeometry(pipe, 10, 0.034, 5));
  }
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const fin = part(
      rotor,
      steel,
      Math.cos(a) * 0.72,
      0.53,
      Math.sin(a) * 0.72,
      0.19,
      0.12,
      0.7,
    );
    fin.rotation.y = -a;
  }
  for (const [x, y, z, tilt] of [
    [-1.58, 0.32, 0.93, 0.23],
    [1.43, 0.55, 0.49, -0.36],
  ]) {
    const arm = b(x < 0 ? dark : oxide, x, y, z, 0.45, 0.31, 0.93, oct);
    arm.rotation.z = tilt;
    b(steel, x, 0.18, z + 0.63, 0.31, 0.19, 0.32);
  }
  h(0x353f45, 0.1, 0.25, -0.02, 1.22, 1.16, 0.83, oct);
  h(steel, -0.37, 0.67, 0.12, 0.54, 0.34, 0.59, oct);
  h(oxide, 0.52, 0.52, 0.12, 0.58, 0.38, 0.67, oct).rotation.z = -0.37;
  forward(h(black, -0.31, 0.37, 0.48, 0.33, 0.23, 0.33, round));
  forward(h(steel, -0.31, 0.37, 0.6, 0.245, 0.13, 0.245, round));
  forward(h(emitter, -0.31, 0.37, 0.68, 0.153, 0.035, 0.153, round));
  h(black, 0.31, 0.37, 0.47, 0.47, 0.25, 0.11);
  for (let i = 0; i < 3; i++)
    h(emitter, 0.14 + i * 0.14, 0.36, 0.537, 0.045, 0.078, 0.027);
  h(steel, 0.22, -0.11, 0.44, 0.57, 0.13, 0.16);
  const lead = h(0x65473f, -0.55, -0.11, 0.12, 0.42, 0.17, 0.17, orb);
  lead.rotation.z = 0.36;
  lead.userData.animated = true;
  h(black, 0.08, 0.97, -0.14, 0.08, 0.55, 0.08).rotation.z = -0.23;
  h(brass, 0.16, 1.2, -0.14, 0.08, 0.1, 0.09);
  return (_, glance, tilt, blink, t) => {
    rotor.rotation.y = t * 0.003;
    lead.rotation.z = 0.36 + 0.11 * tilt;
    head.rotation.z += 0.027 * Math.sin(t * 0.0051) * (glance + tilt);
  };
}

function buildCipher({ round, oct, orb, part, head, body, emitter }) {
  const b = (...args) => part(body, ...args),
    h = (...args) => part(head, ...args);
  b(black, 0, 0.29, 0, 0.86, 0.69, 0.52, oct);
  for (let i = 0; i < 4; i++)
    b(steel, 0, 0.27 + i * 0.115, 0.305, 0.76, 0.044, 0.098);
  b(dark, 0, 0.77, 0, 0.31, 0.55, 0.31, round);
  b(steel, 0, 0.91, 0, 0.45, 0.11, 0.41, round);
  for (const s of [-1, 1]) {
    b(0x4b636a, s * 0.69, 0.58, 0, 0.62, 0.22, 0.39, oct);
    const brace = b(steel, s * 0.93, 0.39, 0.39, 0.137, 0.19, 0.86);
    brace.rotation.z = -s * 0.3;
    b(dark, s * 1.03, 0.28, 0.96, 0.31, 0.24, 0.45, oct);
    b(steel, s * 1.04, 0.19, 1.27, 0.14, 0.09, 0.27);
    b(black, s * 0.45, 0.41, -0.09, 0.074, 0.65, 0.1);
  }
  h(dark, 0, 0.25, 0, 0.91, 1.05, 0.67, oct);
  h(0x87969a, 0, 0.6, 0.08, 0.91, 0.18, 0.69, oct);
  h(black, 0, 0.32, 0.36, 0.78, 0.38, 0.1);
  for (const s of [-1, 1]) {
    const optic = h(steel, s * 0.205, 0.36, 0.445, 0.16, 0.13, 0.16, round);
    optic.rotation.x = Math.PI / 2;
    const light = h(emitter, s * 0.205, 0.36, 0.53, 0.088, 0.038, 0.088, round);
    light.rotation.x = Math.PI / 2;
    h(steel, s * 0.47, 0.44, 0.04, 0.14, 0.5, 0.32);
    h(
      steel,
      s * 0.38,
      0.93,
      -0.14,
      0.055,
      s === 1 ? 0.75 : 0.6,
      0.06,
    ).rotation.z = -s * 0.12;
    h(emitter, s * 0.43, s === 1 ? 1.32 : 1.25, -0.14, 0.043, 0.049, 0.039);
  }
  const scan = h(emitter, 0, 0.13, 0.427, 0.29, 0.027, 0.026);
  scan.userData.animated = true;
  h(0x6b858d, 0, -0.078, 0.38, 0.39, 0.22, 0.16, orb);
  return (_, glance, tilt) => {
    scan.position.x = 0.2 * (glance - tilt);
  };
}

function buildApex({ oct, pyramid, part, head, body, emitter }) {
  const b = (...args) => part(body, ...args),
    h = (...args) => part(head, ...args);
  b(0x32383c, 0, 0.29, 0, 1.65, 0.69, 0.84, pyramid);
  b(0x576469, 0, 0.51, 0.39, 1.34, 0.23, 0.42, oct);
  b(black, 0, 0.29, 0.67, 0.48, 0.26, 0.11);
  b(emitter, 0, 0.31, 0.735, 0.28, 0.034, 0.021);
  b(steel, 0, 0.81, 0, 0.61, 0.15, 0.6, oct);
  const vanes = [];
  for (const s of [-1, 1]) {
    const wing = b(0x48575e, s * 1.29, 0.64, -0.04, 0.91, 0.46, 0.72, pyramid);
    wing.rotation.z = s * 0.39;
    b(black, s * 1.29, 0.32, 0.59, 0.38, 0.32, 0.97, oct);
    b(steel, s * 1.34, 0.33, 1.09, 0.46, 0.21, 0.5, oct);
    b(oxide, s * 1.35, 0.34, 1.34, 0.27, 0.06, 0.061);
    const vane = h(0x60686b, s * 0.51, 0.71, -0.12, 0.29, 0.55, 0.49, pyramid);
    vane.rotation.z = s * 0.28;
    vane.userData.animated = true;
    vanes.push(vane);
  }
  h(0x323e45, 0, 0.32, 0, 1.14, 1.03, 0.94, pyramid);
  h(0x5b6a6d, 0, 0.7, 0.01, 1.01, 0.22, 0.81, pyramid);
  h(black, 0, 0.36, 0.46, 0.86, 0.19, 0.18);
  h(emitter, 0, 0.387, 0.564, 0.67, 0.045, 0.022);
  h(0x768084, 0, 0.11, 0.44, 0.46, 0.26, 0.16, pyramid);
  h(black, 0, -0.035, 0.49, 0.39, 0.071, 0.12);
  return (_, glance) =>
    vanes.forEach((v, i) => {
      v.rotation.z = (i === 0 ? -1 : 1) * (0.28 + 0.11 * glance);
    });
}

const models = {
  echo: buildEcho,
  bastion: buildBastion,
  flux: buildFlux,
  cipher: buildCipher,
  apex: buildApex,
};

export function createRobot(identity, surfaces) {
  const id = opponentId(identity),
    mood = profile[id];
  const root = new T.Group(),
    body = new T.Group(),
    head = new T.Group();
  const echo = id === "echo";
  root.position.set(0, 0, -5.95);
  root.add(body, head);
  const geometries = new Set();
  const finishes = new Map();
  const emitter = new T.MeshBasicMaterial({ color: mood.accent });
  const box = new T.BoxGeometry();
  const round = new T.CylinderGeometry(1, 1, 1, 12);
  const oct = new T.CylinderGeometry(0.77, 1, 1, 8);
  const pyramid = new T.CylinderGeometry(0.66, 1, 1, 4);
  pyramid.rotateY(Math.PI / 4);
  const orb = new T.IcosahedronGeometry(1, 1);
  for (const geometry of [box, round, oct, pyramid, orb])
    geometries.add(geometry);
  function part(parent, color, x, y, z, w, h, d, geometry = box) {
    if (typeof color === "number" && !finishes.has(color)) {
      const rubber =
        color === black || color === 0x181619 || color === 0x151b1d;
      const finish = new T.MeshStandardMaterial({
        color,
        flatShading: true,
        roughness: rubber ? 0.82 : 0.57,
        metalness: rubber ? 0.06 : 0.43,
      });
      finishes.set(color, rubber ? finish : surfaces.metal(finish));
    }
    const mesh = new T.Mesh(
      geometry,
      typeof color === "number" ? finishes.get(color) : color,
    );
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.castShadow = Math.max(w, h, d) > 0.27;
    mesh.receiveShadow = true;
    geometries.add(geometry);
    parent.add(mesh);
    return mesh;
  }
  const animate = models[id]({
    box,
    round,
    oct,
    pyramid,
    orb,
    part,
    head,
    body,
    emitter,
  });
  const drive = fitRobot(id, { part, body, head, round, oct, emitter });
  const groups = [];
  root.traverse((object) => {
    if (object.children.length) groups.push(object);
  });
  for (const group of groups)
    batchParts(
      group,
      (object) =>
        object.isMesh &&
        !object.children.length &&
        !object.userData.animated &&
        !object.castShadow,
    );
  const baseColor = emitter.color.clone();
  const smooth = (x) => T.MathUtils.smoothstep(x, 0, 1);
  const reactionColors = {
    shield: 0x9ccfe9,
    round: 0x86baa9,
    win: 0xd6e6b6,
    lose: 0xb17666,
    hit: 0xe39161,
    recover: 0x9accac,
    item: 0xc8bda0,
  };
  const accent = new T.Color();
  let reaction = null,
    when = 0;
  return {
    root,
    react(kind, t = performance.now()) {
      if (!Object.hasOwn(reactionColors, kind)) return;
      reaction = kind;
      when = t;
      accent.setHex(reactionColors[kind]);
    },
    pose(t, still, low, round) {
      if (still) t = 0;
      const phase = (t % opponents[id].idleMs) / opponents[id].idleMs,
        b = Math.sin(phase * Math.PI * 2);
      const glance =
        smooth((phase - 0.13) / 0.08) - smooth((phase - 0.33) / 0.09);
      const tilt =
        smooth((phase - 0.53) / 0.11) - smooth((phase - 0.79) / 0.14);
      const blink = Math.max(
        0,
        1 - Math.abs(phase - 0.24) / 0.029,
        1 - Math.abs(phase - 0.82) / 0.024,
      );
      const age = Math.max(0, t - when);
      const gesture =
        !still && reaction && age < 760 ? Math.sin((age / 760) * Math.PI) : 0;
      const lean = reaction === "lose" ? -1 : reaction === "shield" ? 0.4 : 1;
      head.position.set(
        (echo ? 0.06 : 0.025) * b,
        1.42 + (echo ? 0.06 : 0.035) * b,
        0,
      );
      head.rotation.set(
        mood.pitch * b + lean * mood.response * gesture,
        -mood.turn * glance + 0.06 * tilt,
        mood.roll * (tilt - 0.35 * glance),
      );
      emitter.color.copy(baseColor).lerp(accent, 0.41 * gesture);
      if (round && !still) {
        const ready = round.inspection,
          time = round.t;
        switch (id) {
          case "echo":
            head.rotation.y += ready * Math.sin(time * 16) * 0.25;
            head.rotation.x += ready * 0.14;
            break;
          case "bastion":
            head.position.y -= ready * 0.14;
            head.rotation.x += ready * 0.11;
            break;
          case "flux":
            head.rotation.z += ready * Math.sin(time * 88) * 0.12;
            head.rotation.y += ready * Math.cos(time * 61) * 0.1;
            break;
          case "cipher":
            head.rotation.y += ready * Math.sin(time * 13) * 0.26;
            emitter.color.multiplyScalar(1 + 0.19 * ready);
            break;
          case "apex":
            head.rotation.x -= ready * 0.08;
            head.rotation.z += ready * 0.07 * (time < 0.82 ? 1 : -1);
            break;
        }
      }
      drive(head.position, gesture);
      animate(b, glance, tilt, blink, low ? Math.floor(t / 100) * 100 : t);
    },
    dispose() {
      root.removeFromParent();
      root.traverse((mesh) => {
        if (mesh.isInstancedMesh) mesh.dispose();
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of finishes.values()) {
        surfaces.release(material);
        material.dispose();
      }
      emitter.dispose();
    },
  };
}
