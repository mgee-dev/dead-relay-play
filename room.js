import * as T from "./three/three.module.min.js";

const finishes = {
  void: [0x11191e, 0.94, 0.12],
  panel: [0x36464c, 0.61, 0.3],
  frame: [0x24343b, 0.48, 0.33],
  edge: [0x697579, 0.38, 0.4],
  cable: [0x141b20, 0.85, 0.06],
  copper: [0x98633b, 0.49, 0.32],
  paint: [0x9c703b, 0.8, 0.06],
};
const basic = {
  glass: 0x164248,
  strip: 0x82c6c0,
  amber: 0xe5a45a,
};

// The fixed architecture uses one instance batch per finish, including the
// louvers, conduit clamps and floor seams. Only the relay and grid lamps move.
export function buildChamber(scene, surfaces) {
  const room = new T.Group(),
    fine = new T.Group();
  scene.add(room);
  room.add(fine);
  const batches = new Map();
  const cube = new T.BoxGeometry();
  const matrix = new T.Matrix4();
  const stamp = new T.Object3D();
  const materials = {};
  for (const [key, [color, roughness, metalness]] of Object.entries(finishes))
    materials[key] = new T.MeshStandardMaterial({
      color,
      roughness,
      metalness,
    });
  for (const key of ["panel", "frame", "edge", "copper", "paint"])
    surfaces.metal(materials[key]);
  for (const [key, color] of Object.entries(basic))
    materials[key] = new T.MeshBasicMaterial({ color });

  function plate(finish, x, y, z, w, h, d, rz = 0) {
    stamp.position.set(x, y, z);
    stamp.scale.set(w, h, d);
    stamp.rotation.z = rz;
    stamp.updateMatrix();
    if (!batches.has(finish)) batches.set(finish, []);
    batches.get(finish).push(stamp.matrix.clone());
  }

  plate("void", 0, -1.35, -2, 14, 0.34, 18);
  plate("panel", 0, 2.8, -9.4, 13, 8, 0.4);
  plate("void", 0, 6.1, -2.6, 14, 0.45, 15);
  plate("frame", 0, 4.8, -8.72, 12.8, 0.7, 0.75);
  plate("edge", 0, 4.48, -8.3, 12.8, 0.09, 0.11);
  plate("void", 0, -1.1, -8.89, 13, 0.43, 0.43);
  for (const side of [-1, 1]) {
    plate("panel", 6.22 * side, 2.3, -1.6, 0.38, 7.4, 15);
    plate("void", 4.62 * side, 1.18, -8.86, 2.62, 3.93, 0.28);
    plate("panel", 4.62 * side, 1.4, -8.56, 2.39, 3.31, 0.44);
    plate("void", 4.62 * side, 1.63, -8.315, 2.13, 1.62, 0.08);
    for (let i = 0; i < 10; i++) {
      plate("frame", 4.62 * side, 0.94 + i * 0.151, -8.2, 1.98, 0.085, 0.19);
      plate("edge", 4.62 * side, 0.982 + i * 0.151, -8.09, 1.98, 0.012, 0.08);
    }
    // Each service bay has a removable louvre stack and a lower pump cabinet.
    plate("void", 4.63 * side, 0.15, -8.27, 1.81, 0.56, 0.2);
    plate("panel", 4.63 * side, 0.15, -8.12, 1.71, 0.47, 0.13);
    for (const dx of [-0.46, 0.46]) {
      plate("edge", 4.63 * side + dx, 0.23, -8.037, 0.23, 0.047, 0.055);
      plate("copper", 4.63 * side + dx, 0.1, -8.038, 0.26, 0.075, 0.021);
    }
    plate("void", 5.12 * side, 3.46, -8.4, 2.37, 0.49, 0.49);
    plate("frame", 5.12 * side, 3.44, -8.114, 2.19, 0.31, 0.12);
    for (let i = 0; i < 5; i++) {
      const clip = new T.Mesh(cube, materials.edge);
      clip.position.set(side * (4.47 + i * 0.28), 3.45, -8.025);
      clip.scale.set(0.068, 0.28, 0.082);
      fine.add(clip);
    }
    for (const z of [-7.75, -5.75, -3.75, -1.75, 0.25, 2.25, 4.25]) {
      plate("edge", 4.34 * side, -1.049, z, 0.46, 0.019, 0.036);
      plate("paint", 4.2 * side, -1.046, z + 0.34, 0.13, 0.018, 0.46);
    }

    // Service ribs form a series of frames that recede behind the table.
    for (const z of [-7.9, -4.5, -1.1, 2.5, 5.9]) {
      plate("frame", 5.64 * side, 1.5, z, 0.53, 5.9, 0.62);
      plate("edge", 5.355 * side, 1.62, z, 0.074, 4.42, 0.44);
      plate("panel", 5.14 * side, 4.29, z, 0.42, 1.59, 0.62, -side * 0.69);
      plate("void", 5.33 * side, -0.81, z, 0.85, 0.73, 0.87);
      plate("copper", 5.18 * side, -0.68, z, 0.05, 0.08, 0.91);
    }
    plate("frame", 5.87 * side, 2.3, -1.7, 0.32, 0.25, 13.1);
    plate("edge", 5.69 * side, 2.42, -1.7, 0.06, 0.047, 13.1);
    plate("void", 5.05 * side, -1.16, -1.1, 1.21, 0.12, 14.3);
    for (let i = 0; i < 12; i++)
      plate("frame", 4.65 * side, -1.084, -7 + i * 1.11, 1.48, 0.026, 1.055);

    plate("void", 3.09 * side, 2.03, -7.91, 0.31, 3.92, 0.47);
    plate("copper", 3.09 * side, 2.03, -7.666, 0.16, 3.25, 0.054);
    plate("strip", 3.09 * side, 2.03, -7.626, 0.067, 2.87, 0.023);
    plate("amber", 4.63 * side, 0.5, -8.322, 1.55, 0.055, 0.017);

    for (const y of [0.01, 0.27, 0.53]) {
      const vertices = [
        [5.89 * side, y, -7.8],
        [5.34 * side, y, -7.75],
        [4.94 * side, y, -7.39],
        [4.91 * side, y, -6.4],
        [5.04 * side, y, -5.3],
        [5.07 * side, y, 4.5],
      ];
      const path = new T.CatmullRomCurve3(
        vertices.map((p) => new T.Vector3(...p)),
      );
      const conduit = new T.Mesh(
        new T.TubeGeometry(path, 28, 0.061, 6, false),
        materials[y === 0.27 ? "copper" : "cable"],
      );
      room.add(conduit);
    }
    for (const z of [-6.4, -4, -1.4, 1, 3.5])
      plate("panel", 5.07 * side, 0.27, z, 0.27, 0.75, 0.14);
  }

  for (const y of [4.66, 4.94, 5.23]) {
    plate("frame", 0, y, -8.037, 6.22, 0.12, 0.12);
    for (const x of [-2.92, -1.25, 1.25, 2.92])
      plate("edge", x, y, -7.94, 0.094, 0.18, 0.16);
  }

  // Octagonal pressure door and its locking ring are real geometry, set back
  // behind the operator. The edge steps catch the warm task light.
  const octagon = new T.CylinderGeometry(1, 1, 1, 8);
  for (const [radius, depth, z, finish] of [
    [2.64, 0.38, -8.86, "void"],
    [2.51, 0.29, -8.61, "edge"],
    [2.37, 0.33, -8.41, "frame"],
    [2.12, 0.23, -8.19, "void"],
    [1.91, 0.16, -8.08, "panel"],
  ]) {
    const door = new T.Mesh(octagon, materials[finish]);
    door.rotation.x = Math.PI / 2;
    door.position.set(0, 1.91, z);
    door.scale.set(radius, depth, radius);
    room.add(door);
  }
  plate("void", 0, 1.87, -7.97, 0.052, 3.42, 0.04);
  plate("frame", 0, 1.08, -7.9, 3.36, 0.35, 0.16);
  plate("edge", 0, 1.26, -7.818, 3.36, 0.027, 0.05);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    plate(
      "edge",
      Math.cos(a) * 2.21,
      1.91 + Math.sin(a) * 2.21,
      -7.98,
      0.22,
      0.24,
      0.22,
      a,
    );
  }
  plate("void", 0, 4.04, -7.98, 2.85, 0.46, 0.32);
  plate("amber", 0, 3.8, -7.793, 1.38, 0.04, 0.018);
  const nameplate = new T.Mesh(
    new T.PlaneGeometry(2.61, 0.34),
    new T.MeshBasicMaterial({
      map: labelTexture(512, 72, (c) => {
        c.fillStyle = "#1e2b2d";
        c.fillRect(0, 0, 512, 72);
        c.font = "bold 30px monospace";
        c.fillStyle = "#c3cec2";
        c.fillText("RELAY EXCHANGE", 81, 46);
        c.fillStyle = "#b47039";
        c.fillRect(16, 16, 48, 40);
        c.font = "bold 23px monospace";
        c.fillStyle = "#201612";
        c.fillText("07", 25, 44);
        c.fillStyle = "#50716b";
        for (let i = 0; i < 4; i++) c.fillRect(437 + i * 13, 30, 8, 12);
      }),
    }),
  );
  nameplate.position.set(0, 4.04, -7.796);
  room.add(nameplate);
  for (const [key, matrices] of batches) {
    const mesh = new T.InstancedMesh(cube, materials[key], matrices.length);
    for (let i = 0; i < matrices.length; i++) mesh.setMatrixAt(i, matrices[i]);
    mesh.receiveShadow = !basic[key];
    room.add(mesh);
  }
  return fine;
}

export function labelTexture(width, height, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"));
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

export function deckTexture() {
  return labelTexture(768, 1024, (c) => {
    c.fillStyle = "#243234";
    c.fillRect(0, 0, 768, 1024);
    const shade = c.createLinearGradient(0, 0, 768, 0);
    shade.addColorStop(0, "#131b1e");
    shade.addColorStop(0.19, "#3b4a4a");
    shade.addColorStop(0.46, "#2d3e3d");
    shade.addColorStop(0.61, "#293536");
    shade.addColorStop(0.84, "#3b4a4a");
    shade.addColorStop(1, "#151f20");
    c.fillStyle = shade;
    c.fillRect(0, 0, 768, 1024);
    let seed = 47;
    const random = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    for (let i = 0; i < 30000; i++) {
      c.fillStyle = i % 3 ? "#c0cac315" : "#080c0e48";
      c.fillRect(random() * 768, random() * 1024, 1 + random() * 4, 1);
    }
    c.strokeStyle = "#131c1e";
    c.lineWidth = 4;
    c.strokeRect(40, 38, 688, 948);
    c.strokeStyle = "#77928a70";
    c.lineWidth = 1;
    c.strokeRect(44, 42, 680, 940);
    for (const edge of [56, 712]) {
      c.fillStyle = "#755d4180";
      c.fillRect(edge - 2, 75, 4, 874);
      for (let y = 88; y < 960; y += 53) {
        c.fillStyle = "#9c946070";
        c.fillRect(edge - 5, y, 10, 3);
      }
    }
    for (const x of [114, 504])
      for (const y of [348, 526]) {
        c.fillStyle = "#16252553";
        c.fillRect(x, y, 150, 144);
        c.strokeStyle = "#7b969075";
        for (const side of [0, 1])
          for (const end of [0, 1]) {
            const dx = side ? -1 : 1,
              dy = end ? -1 : 1;
            const a = x + side * 150,
              b = y + end * 144;
            c.beginPath();
            c.moveTo(a + dx * 22, b);
            c.lineTo(a, b);
            c.lineTo(a, b + dy * 22);
            c.stroke();
          }
      }
    for (const y of [83, 917]) {
      c.fillStyle = "#141d20";
      c.fillRect(251, y, 266, 22);
      c.fillStyle = "#a47845";
      for (let i = 0; i < 12; i++) {
        c.beginPath();
        c.moveTo(259 + i * 21, y + 4);
        c.lineTo(268 + i * 21, y + 4);
        c.lineTo(257 + i * 21, y + 18);
        c.lineTo(248 + i * 21, y + 18);
        c.fill();
      }
    }
    // Access panels span the work surface. Faint abrasion follows their edges.
    for (const [x, y, w, h] of [
      [57, 149, 654, 146],
      [57, 696, 654, 151],
      [278, 309, 212, 385],
    ]) {
      c.fillStyle = "#bec8b109";
      c.fillRect(x, y, w, h);
      c.strokeStyle = "#1018199d";
      c.lineWidth = 3;
      c.strokeRect(x, y, w, h);
      c.strokeStyle = "#aeb5a939";
      c.lineWidth = 1;
      c.strokeRect(x + 4, y + 4, w - 8, h - 8);
      c.fillStyle = "#9b8f7158";
      c.font = "13px monospace";
      c.fillText("LIFT AT SEAM", x + 12, y + h - 13);
      for (const ox of [11, w - 11])
        for (const oy of [11, h - 11]) {
          c.fillStyle = "#101618";
          c.fillRect(x + ox - 3, y + oy - 3, 6, 6);
          c.fillStyle = "#7e8882";
          c.fillRect(x + ox - 2, y + oy - 2, 4, 1);
        }
    }
    for (let i = 0; i < 270; i++) {
      const x = 90 + random() * 580,
        y = 135 + random() * 745;
      c.fillStyle = i % 4 ? "#cad2bd16" : "#8c6c4c32";
      c.fillRect(x, y, 0.75 + random() * 24, 0.6);
    }
    for (const x of [34, 734])
      for (let y = 50; y < 990; y += 108) {
        c.fillStyle = "#111a1e";
        c.fillRect(x - 4, y - 4, 8, 8);
        c.fillStyle = "#6c7b77";
        c.fillRect(x - 4, y - 4, 6, 2);
      }
  });
}

export function softLightTexture() {
  return labelTexture(64, 64, (c) => {
    const glow = c.createRadialGradient(32, 32, 2, 32, 32, 32);
    glow.addColorStop(0, "#fff");
    glow.addColorStop(0.28, "#ffffff91");
    glow.addColorStop(0.68, "#ffffff25");
    glow.addColorStop(1, "#ffffff00");
    c.fillStyle = glow;
    c.fillRect(0, 0, 64, 64);
  });
}
