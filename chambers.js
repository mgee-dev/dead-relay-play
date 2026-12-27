import * as T from "./three/three.module.min.js";
import {
  buildChamber,
  labelTexture,
  softLightTexture,
} from "./room.js?v=chamber1";
import { batchParts, disposeGraphics } from "./surfaces.js?v=graphics2";

export const chamberLighting = {
  dr07: {
    fog: 0x25323a,
    density: 0.038,
    key: 0xffe1bf,
    rim: 0xff995f,
    edge: 0xa1ccda,
    mist: 0x4299a2,
    deck: 0xffffff,
  },
  reactor: {
    fog: 0x423026,
    density: 0.042,
    key: 0xffd2a0,
    rim: 0xff803b,
    edge: 0xc5b6a3,
    mist: 0xca963c,
    deck: 0xd8bda3,
  },
  orbital: {
    fog: 0x233345,
    density: 0.03,
    key: 0xe4eeff,
    rim: 0x88bfff,
    edge: 0xaed6ff,
    mist: 0x5287c2,
    deck: 0xdce8ff,
  },
  cryogenic: {
    fog: 0x536d77,
    density: 0.049,
    key: 0xe1f9ff,
    rim: 0x58c8f8,
    edge: 0x91e1e7,
    mist: 0xb1dbdd,
    deck: 0xc5e0e5,
  },
  abyssal: {
    fog: 0x183d3c,
    density: 0.045,
    key: 0xccedcb,
    rim: 0x4fc6a8,
    edge: 0x69c0b9,
    mist: 0x58aa94,
    deck: 0xc7e1d5,
  },
};

function seedNoise(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

function exterior(orbital) {
  const width = 1024,
    height = 512;
  const sky = labelTexture(width, height, (c) => {
    const wash = c.createLinearGradient(0, 0, 0, height);
    wash.addColorStop(0, orbital ? "#030b18" : "#133e42");
    wash.addColorStop(0.52, orbital ? "#13273b" : "#09272e");
    wash.addColorStop(1, orbital ? "#35455b" : "#030d14");
    c.fillStyle = wash;
    c.fillRect(0, 0, width, height);
    const random = seedNoise(orbital ? 114 : 373);
    for (let i = 0; i < (orbital ? 190 : 220); i++) {
      c.fillStyle = orbital ? (i % 11 ? "#94b5cf86" : "#e0f0f9") : "#8ab9ae22";
      const size = i % 13 ? 0.6 + random() * 1.5 : 2.8;
      c.fillRect(random() * width, random() * height, size, size);
    }
    if (orbital) {
      c.save();
      c.translate(287, 243);
      c.rotate(-0.23);
      c.strokeStyle = "#bfaf9970";
      c.lineWidth = 17;
      c.beginPath();
      c.ellipse(0, 0, 246, 58, 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
      c.save();
      c.beginPath();
      c.arc(287, 243, 142, 0, Math.PI * 2);
      c.clip();
      const body = c.createRadialGradient(230, 158, 21, 315, 275, 178);
      body.addColorStop(0, "#efcea2");
      body.addColorStop(0.49, "#ab827d");
      body.addColorStop(1, "#292a4a");
      c.fillStyle = body;
      c.fillRect(138, 95, 302, 305);
      for (let i = 0; i < 21; i++) {
        const y = 104 + i * 13;
        c.strokeStyle = ["#bd9d82a2", "#e7c2906e", "#4740636b"][i % 3];
        c.lineWidth = 3 + random() * 8;
        c.beginPath();
        c.moveTo(121, y + 28);
        c.bezierCurveTo(213, y + 11, 321, y + 17, 452, y - 25);
        c.stroke();
      }
      const shadow = c.createLinearGradient(190, 145, 430, 355);
      shadow.addColorStop(0.1, "#27263b00");
      shadow.addColorStop(1, "#0e173acc");
      c.fillStyle = shadow;
      c.fillRect(127, 88, 321, 318);
      c.restore();
      c.save();
      c.translate(287, 243);
      c.rotate(-0.23);
      c.strokeStyle = "#d5bfaaaf";
      c.lineWidth = 11;
      c.beginPath();
      c.ellipse(0, 0, 245, 58, 0, 0, Math.PI);
      c.stroke();
      c.restore();
      return;
    }
    for (let i = 0; i < 9; i++) {
      const y = 319 + i * 19;
      c.fillStyle = i % 2 ? "#13333758" : "#153b3e57";
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(320, y - 81, 670, y + 44, width, y - 27);
      c.lineTo(width, height);
      c.lineTo(0, height);
      c.fill();
    }
    for (let i = 0; i < 15; i++) {
      const x = 52 + i * 68,
        y = 69 + (i % 5) * 14;
      c.strokeStyle = i % 2 ? "#90ccba26" : "#65a8a52b";
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(x, y);
      c.bezierCurveTo(x + 22, y - 18, x + 38, y + 67, x + 56, y + 22);
      c.stroke();
    }
    const fish = (x, y, size) => {
      c.save();
      c.translate(x, y);
      c.scale(size, size);
      c.fillStyle = "#54878168";
      c.beginPath();
      c.ellipse(0, 0, 29, 7, 0, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.moveTo(20, 0);
      c.lineTo(39, -11);
      c.lineTo(36, 11);
      c.closePath();
      c.fill();
      c.restore();
    };
    for (const [x, y, s] of [
      [284, 192, 1.4],
      [329, 201, 0.58],
      [436, 215, 0.56],
      [714, 295, 0.92],
      [742, 270, 0.52],
      [112, 338, 0.68],
    ])
      fish(x, y, s);
    c.fillStyle = "#35727055";
    c.beginPath();
    c.moveTo(565, 224);
    c.bezierCurveTo(494, 193, 537, 179, 603, 196);
    c.bezierCurveTo(640, 183, 686, 197, 717, 216);
    c.bezierCurveTo(670, 214, 629, 250, 565, 224);
    c.fill();
  });
  return new T.MeshBasicMaterial({ map: sky, fog: false, toneMapped: false });
}

const build = { reactor, orbital, cryogenic, abyssal };

export function createEnvironment(scene, id, surfaces) {
  const root = new T.Group();
  const fine = new T.Group();
  root.add(fine);
  scene.add(root);
  let decoration = fine,
    move;
  if (id === "dr07") {
    decoration = buildChamber(root, surfaces);
    batchParts(decoration, () => true);
  } else {
    const kit = construction(root, fine, surfaces, id);
    move = build[id](kit);
    batchParts(
      root,
      (part) => part.geometry === kit.box || part.geometry === kit.cylinder,
      2,
    );
    batchParts(
      fine,
      (part) => part.geometry === kit.box || part.geometry === kit.cylinder,
      2,
    );
  }
  return {
    pose(t, quality, intro, still = false) {
      decoration.visible =
        id === "dr07" ? quality === "Ultra" : quality !== "Low";
      move?.(still ? 0 : t, quality, still ? null : intro);
    },
    dispose() {
      root.traverse((node) => {
        if (node.material) surfaces.release(node.material);
      });
      disposeGraphics(root);
      root.removeFromParent();
    },
  };
}

function construction(root, fine, surfaces, id) {
  const palettes = {
    reactor: [0x535456, 0x353536, 0x817063, 0x916547, 0xeba64c],
    orbital: [0x647480, 0x2f4555, 0xa1b0b1, 0x4f727a, 0x9adceb],
    cryogenic: [0x8a9e9f, 0x405966, 0xa6b9b8, 0x668b8f, 0xa8e6ee],
    abyssal: [0x36555a, 0x1d383e, 0x789b86, 0x4c7870, 0xa7dbad],
  };
  const [plate, frame, edge, copper, signal] = palettes[id];
  const coat = (color, roughness, metalness) =>
    surfaces.metal(new T.MeshStandardMaterial({ color, roughness, metalness }));
  const m = {
    plate: coat(plate, 0.79, 0.22),
    frame: coat(frame, 0.58, 0.43),
    edge: coat(edge, 0.44, 0.52),
    copper: coat(copper, 0.57, 0.46),
    recess: new T.MeshStandardMaterial({ color: 0x101a20, roughness: 0.9 }),
    signal: new T.MeshBasicMaterial({ color: signal }),
  };
  const box = new T.BoxGeometry(),
    cylinder = new T.CylinderGeometry(1, 1, 1, 12);
  function part(finish, x, y, z, w, h, d, geometry = box, parent = root) {
    const mesh = new T.Mesh(geometry, m[finish] ?? finish);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.receiveShadow = mesh.material.isMeshStandardMaterial;
    parent.add(mesh);
    return mesh;
  }
  function pipe(finish, x, y, z, radius, length, axis, parent) {
    const mesh = part(
      finish,
      x,
      y,
      z,
      radius,
      length,
      radius,
      cylinder,
      parent,
    );
    if (axis === "x") mesh.rotation.z = Math.PI / 2;
    if (axis === "z") mesh.rotation.x = Math.PI / 2;
    return mesh;
  }
  function label(text, sub, x, y, z, width = 2.8) {
    const map = labelTexture(512, 96, (c) => {
      c.fillStyle = "#122025";
      c.fillRect(0, 0, 512, 96);
      c.fillStyle = "#879c9a";
      c.fillRect(13, 11, 3, 74);
      c.fillStyle = "#d1ddd6";
      c.font = "bold 26px monospace";
      c.fillText(text, 30, 41);
      c.fillStyle = "#9eb6ad";
      c.font = "16px monospace";
      c.fillText(sub, 30, 68);
    });
    const label = new T.Mesh(
      new T.PlaneGeometry(width, width * 0.188),
      new T.MeshBasicMaterial({ map }),
    );
    label.position.set(x, y, z);
    root.add(label);
  }
  part("recess", 0, -1.34, -2, 15, 0.32, 18);
  part("plate", 0, 5.94, -2.7, 15, 0.32, 16);
  for (const side of [-1, 1]) {
    part("plate", side * 6.11, 2.29, -2.27, 0.38, 7.2, 16);
    part("frame", side * 5.31, -1.065, -1.8, 1.34, 0.14, 15);
    for (const z of [-7.9, -4.1, -0.4, 3.2]) {
      part("frame", side * 5.78, 1.72, z, 0.51, 5.66, 0.55);
      part("edge", side * 5.5, 1.87, z, 0.056, 4.54, 0.39);
      part("signal", side * 5.47, 2.94, z, 0.028, 0.32, 0.086);
      part("edge", side * 4.89, -0.979, z, 0.54, 0.036, 0.13, box, fine);
    }
  }
  return { root, fine, m, box, cylinder, part, pipe, label };
}

function reactor({ root, fine, box, part, pipe, label }) {
  part("plate", 0, 2.3, -9.53, 13.1, 7.9, 0.49);
  part("frame", 0, 4.84, -8.81, 12.6, 0.74, 0.74);
  pipe("copper", 0, 3.85, -8.66, 0.17, 11.5, "x");
  pipe("frame", 0, 4.21, -8.73, 0.27, 11.56, "x");
  const wheels = [];
  for (const side of [-1, 1]) {
    const x = side * 3.55;
    pipe("frame", x, 1.76, -7.88, 0.91, 4.78);
    pipe("plate", x, 1.87, -7.83, 0.86, 4.4);
    for (const y of [0, 1.04, 2.66, 4.05])
      pipe("edge", x, y, -7.83, 0.93, 0.15);
    pipe("copper", x + side * 1.22, 1.82, -7.77, 0.17, 4.72);
    part("recess", x, 0.96, -6.96, 1.53, 0.65, 0.22);
    for (let i = 0; i < 8; i++)
      part("edge", x - 0.61 + i * 0.173, 0.94, -6.82, 0.064, 0.47, 0.1);
    const wheel = new T.Group();
    wheel.position.set(x + side * 0.17, 2.58, -6.93);
    root.add(wheel);
    pipe("recess", 0, 0, 0, 0.59, 0.19, "z", wheel);
    pipe("edge", 0, 0, 0.105, 0.14, 0.13, "z", wheel);
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7;
      const blade = part(
        "copper",
        Math.cos(a) * 0.31,
        Math.sin(a) * 0.31,
        0.116,
        0.42,
        0.113,
        0.059,
        box,
        wheel,
      );
      blade.rotation.z = a + 0.37;
    }
    wheels.push(wheel);
    for (let i = 0; i < 5; i++)
      part("signal", x - 0.36 + i * 0.18, 1.55, -6.91, 0.095, 0.057, 0.035);
    for (let i = 0; i < 4; i++)
      pipe(
        "edge",
        x + side * 1.22,
        0.38 + i * 1.06,
        -7.77,
        0.25,
        0.12,
        undefined,
        fine,
      );
  }
  part("recess", 0, 2.08, -8.84, 4.1, 4.4, 0.29);
  for (let i = 0; i < 8; i++)
    part("frame", 0, 0.28 + i * 0.42, -8.64, 3.7, 0.3, 0.16);
  part("copper", 0, 3.83, -8.47, 2.91, 0.088, 0.1);
  label("REACTOR 09", "COOLANT MANIFOLD", 0, 4.17, -8.08);
  const steam = new T.Sprite(
    new T.SpriteMaterial({
      map: softLightTexture(),
      color: 0xc7b6a1,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    }),
  );
  steam.position.set(-4.6, 2.2, -6.9);
  steam.scale.set(0.85, 1.7, 1);
  root.add(steam);
  return (t, quality, intro) => {
    const amount = intro?.opening ? Math.max(0.07, intro.chamber) : 1;
    wheels.forEach((wheel, i) => {
      wheel.rotation.z = (i ? 1 : -1) * t * 0.00038 * amount;
    });
    steam.visible = quality !== "Low";
    steam.position.y = 2.1 + (t % 5400) / 5400;
    steam.material.opacity =
      (quality === "Ultra" ? 0.1 : 0.055) *
      Math.pow(Math.sin((t * Math.PI) / 5400), 4);
  };
}

function orbital({ root, fine, box, part, label }) {
  const view = part(
    exterior(true),
    0,
    2.22,
    -9.64,
    12.9,
    6.35,
    1,
    new T.PlaneGeometry(),
  );
  for (const y of [-0.83, 5.38]) {
    part("frame", 0, y, -8.99, 13, 0.57, 0.59);
    part("edge", 0, y + 0.26, -8.61, 12.4, 0.065, 0.117);
  }
  for (const x of [-5.02, -1.97, 1.97, 5.02]) {
    part("frame", x, 2.19, -8.99, 0.15, 6.0, 0.47).rotation.z =
      Math.sign(x) * 0.11;
    part("edge", x, 2.16, -8.71, 0.041, 5.5, 0.1).rotation.z =
      Math.sign(x) * 0.11;
  }
  for (const side of [-1, 1]) {
    const x = side * 4.66;
    part("frame", x, 0.05, -7.72, 1.61, 1.35, 0.77);
    part("edge", x, 0.76, -7.62, 1.53, 0.15, 0.64);
    part("recess", x, 0.79, -7.41, 1.25, 0.05, 0.39);
    for (let i = 0; i < 4; i++)
      part("signal", x - 0.42 + i * 0.28, 0.83, -7.4, 0.12, 0.035, 0.17);
    part("edge", x, 4.26, -8.49, 1.79, 0.19, 0.56).rotation.z = side * -0.2;
    for (let i = 0; i < 5; i++)
      part(
        "copper",
        x - 0.64 + i * 0.32,
        -0.11,
        -7.31,
        0.115,
        0.41,
        0.046,
        box,
        fine,
      );
  }
  // Keep moving panels out of the batches of fixed architecture.
  const shutterRig = new T.Group();
  shutterRig.name = "orbital-shutters";
  root.add(shutterRig);
  const shutters = [-1, 1].map((side) => {
    const panel = part(
      "frame",
      side * 5.13,
      2.78,
      -9.1,
      1.18,
      5.02,
      0.17,
      box,
      shutterRig,
    );
    panel.visible = false;
    return { side, panel };
  });
  label("ORBITAL STATION", "OBSERVATION RELAY", 0, 4.36, -8.42);
  return (t, quality, intro) => {
    view.position.x = Math.sin(t * 0.000047) * 0.14;
    for (const { side, panel } of shutters) {
      panel.visible =
        quality !== "Low" && !!intro?.opening && intro.chamber < 0.98;
      panel.position.x =
        side * (3.55 + 1.58 * (intro?.opening ? intro.chamber : 1));
    }
  };
}

function cryogenic({ root, fine, box, part, pipe, label }) {
  part("plate", 0, 2.45, -9.52, 13.2, 8, 0.41);
  for (const x of [-5, -2.04, 2.04, 5])
    part("frame", x, 2.26, -9.15, 0.13, 6.51, 0.14);
  for (const y of [0.12, 1.25, 2.39, 3.53, 4.69])
    part("frame", 0, y, -9.14, 12.63, 0.043, 0.095);
  const frost = new T.MeshBasicMaterial({
    map: labelTexture(256, 384, (c) => {
      const random = seedNoise(685);
      for (let i = 0; i < 2400; i++) {
        const x = random() * 256,
          y = random() * 384;
        if (x > 73 && x < 188 && y > 74 && y < 322 && random() > 0.12) continue;
        c.fillStyle = i % 3 ? "#ccfafa18" : "#def7f54d";
        const d = 0.7 + random() * 3.7;
        c.fillRect(x, y, d, d * (1 + random() * 2));
      }
    }),
    transparent: true,
    opacity: 0.69,
    depthWrite: false,
  });
  const frostPane = new T.PlaneGeometry();
  const insulation = new T.MeshStandardMaterial({
    color: 0xcccaca,
    roughness: 0.93,
    metalness: 0.13,
  });
  for (const side of [-1, 1]) {
    const x = side * 3.69;
    part("frame", x, 1.82, -8.49, 2.37, 4.46, 0.65);
    part("recess", x, 1.95, -8.06, 1.91, 3.64, 0.23);
    pipe("edge", x, 1.95, -7.77, 0.61, 3.53);
    pipe("signal", x, 2.04, -7.63, 0.37, 2.48);
    pipe("copper", x, 1.93, -7.53, 0.39, 2.6);
    part(frost, x, 1.93, -7.084, 0.91, 2.59, 1, frostPane);
    for (const y of [0.4, 0.72, 3.19, 3.53])
      pipe("frame", x, y, -7.75, 0.74, 0.19);
    for (const dx of [-0.67, 0.67])
      part("edge", x + dx, 1.98, -7.47, 0.075, 2.5, 0.13);
    for (const y of [0.97, 2.44, 2.76])
      part("signal", x + side * 0.68, y, -7.34, 0.063, 0.18, 0.024);
    pipe(insulation, x + side * 1.21, 1.65, -7.41, 0.16, 5.38);
    for (let i = 0; i < 5; i++)
      pipe(
        "copper",
        x + side * 1.21,
        0.24 + i * 0.88,
        -7.41,
        0.22,
        0.14,
        undefined,
        fine,
      );
  }
  part("frame", 0, 1.26, -8.96, 2.73, 3.7, 0.29);
  part("edge", 0, 1.37, -8.766, 2.47, 3.35, 0.13);
  part("plate", 0, 1.4, -8.68, 2.24, 3.1, 0.06);
  part("frame", 0, 1.38, -8.62, 0.036, 3.08, 0.06);
  pipe(insulation, 0, 4.41, -8.66, 0.13, 10.6, "x");
  pipe("copper", 0, 4.74, -8.69, 0.18, 11.3, "x");
  label("CRYOGENIC LABORATORY", "THERMAL CONTAINMENT", 0, 4.04, -8.41, 3.29);
  const mist = new T.Sprite(
    new T.SpriteMaterial({
      map: softLightTexture(),
      color: 0xd1ecdf,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
    }),
  );
  mist.scale.set(8.7, 1.35, 1);
  mist.position.set(0, -0.59, -7.07);
  root.add(mist);
  return (t, quality, intro) => {
    mist.visible = quality !== "Low";
    mist.position.x = 0.35 * Math.sin(t * 0.0004);
    mist.material.opacity =
      (quality === "Ultra" ? 0.14 : 0.06) * (intro?.chamber ?? 1);
  };
}

function abyssal({ root, fine, box, cylinder, part, pipe, label }) {
  part("plate", 0, 2.36, -9.52, 13.1, 7.9, 0.47);
  const ocean = exterior(false);
  for (const side of [-1, 1]) {
    const x = side * 3.16,
      y = 2.16;
    pipe("frame", x, y, -8.91, 2.18, 0.55, "z");
    pipe("edge", x, y, -8.58, 2.04, 0.22, "z");
    pipe("recess", x, y, -8.44, 1.86, 0.16, "z");
    part(ocean, x, y, -8.341, 1.72, 1.72, 1, new T.CircleGeometry(1, 40));
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) * Math.PI) / 6;
      pipe(
        "copper",
        x + 1.95 * Math.cos(a),
        y + 1.95 * Math.sin(a),
        -8.372,
        0.056,
        0.061,
        "z",
        fine,
      );
    }
    part("frame", x, 0.18, -7.83, 2.39, 0.48, 0.54);
    part("signal", x, 0.41, -7.54, 1.47, 0.035, 0.026);
    pipe("copper", x + side * 2.24, 1.32, -8.03, 0.17, 3.76);
  }
  part("frame", 0, 2.31, -8.72, 1.43, 6.27, 0.61);
  part("edge", 0, 2.3, -8.33, 0.82, 5.7, 0.137);
  part("frame", 0, 4.89, -8.61, 12.79, 0.51, 0.5);
  part("edge", 0, 4.62, -8.29, 12.34, 0.066, 0.088);
  label("ABYSSAL FACILITY", "PRESSURE MONITORING", 0, 4.28, -8.06);
  const random = seedNoise(49);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      Array.from({ length: 40 }, () => [
        (random() - 0.5) * 9.4,
        0.58 + random() * 3.65,
        -8.22 + random() * 0.08,
      ]).flat(),
      3,
    ),
  );
  const drift = new T.Points(
    geometry,
    new T.PointsMaterial({
      color: 0x9cc6ae,
      transparent: true,
      opacity: 0.23,
      size: 0.028,
      depthWrite: false,
    }),
  );
  root.add(drift);
  return (t, quality, intro) => {
    drift.visible = quality !== "Low";
    geometry.setDrawRange(0, quality === "Ultra" ? 40 : 19);
    drift.position.y = Math.sin(t * 0.00021) * 0.27;
    drift.position.x = Math.cos(t * 0.00024) * 0.16;
    drift.material.opacity = (intro?.opening ? intro.chamber : 1) * 0.23;
  };
}
