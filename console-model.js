import * as T from "./three/three.module.min.js";
import { labelTexture } from "./room.js?v=graphics2";
import { batchParts } from "./surfaces.js?v=graphics2";

export function fitConsole(hub, surfaces) {
  const control = new T.Group();
  hub.add(control);
  const box = new T.BoxGeometry(),
    bolt = new T.CylinderGeometry(1, 1, 1, 8);
  const metal = (color, roughness, metalness) =>
    surfaces.metal(new T.MeshStandardMaterial({ color, roughness, metalness }));
  const iron = metal(0x35434a, 0.53, 0.42),
    machined = metal(0x92998e, 0.38, 0.59);
  const copper = metal(0x9b6643, 0.45, 0.56);
  const recess = new T.MeshStandardMaterial({
    color: 0x141a1b,
    roughness: 0.89,
  });
  const status = new T.MeshBasicMaterial({ color: 0x77b8a6 });
  const orange = new T.MeshBasicMaterial({ color: 0xb07e4a });
  function part(material, x, y, z, w, h, d, geometry = box, parent = control) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  // Exposed coil supports and a clear insulator carry the optical core.
  const bank = new T.Group();
  control.add(bank);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const x = 0.944 * Math.sin(a),
      z = 0.944 * Math.cos(a);
    part(recess, x, 0.24, z, 0.27, 0.26, 0.165, box, bank).rotation.y = a;
    part(
      copper,
      x * 1.042,
      0.262,
      z * 1.042,
      0.145,
      0.117,
      0.126,
      box,
      bank,
    ).rotation.y = a;
  }
  batchParts(bank, () => true);
  const insulator = new T.Mesh(
    new T.CylinderGeometry(0.275, 0.314, 0.38, 8, 1, true),
    new T.MeshPhysicalMaterial({
      color: 0x8ed2be,
      metalness: 0.26,
      roughness: 0.29,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: T.FrontSide,
      clearcoat: 0.55,
    }),
  );
  insulator.position.y = 0.67;
  control.add(insulator);
  for (const x of [-0.24, 0.24]) {
    part(machined, x, 0.648, -0.31, 0.043, 0.36, 0.041).rotation.z = x * 0.19;
    part(copper, x * 1.19, 0.602, -0.18, 0.082, 0.074, 0.072, bolt);
  }
  const socket = part(recess, 0, 0.473, 0, 0.41, 0.123, 0.41, bolt);
  socket.receiveShadow = false;
  part(machined, 0, 0.534, 0, 0.384, 0.049, 0.384, bolt);
  part(copper, 0, 0.559, 0, 0.315, 0.016, 0.315, bolt);
  const yoke = new T.Group();
  yoke.position.y = 0.421;
  control.add(yoke);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    part(
      i % 3 === 0 ? machined : copper,
      0.66 * Math.sin(a),
      0,
      0.66 * Math.cos(a),
      0.106,
      0.07,
      0.235,
      box,
      yoke,
    ).rotation.y = a;
  }
  batchParts(yoke, () => true);

  for (const side of [-1, 1]) {
    part(iron, 1.12 * side, 0.224, 0.31, 0.45, 0.27, 0.51);
    part(recess, 1.11 * side, 0.37, 0.38, 0.34, 0.028, 0.34);
    part(machined, 1.11 * side, 0.384, 0.271, 0.27, 0.033, 0.046);
    part(iron, 1.1 * side, 0.425, 0.39, 0.11, 0.1, 0.14).rotation.z =
      side * 0.17;
    for (const z of [-0.34, 0.48]) {
      part(machined, 1.3 * side, 0.381, z, 0.038, 0.025, 0.038, bolt);
    }
    part(recess, 1.31 * side, 0.17, 0.041, 0.107, 0.11, 0.54);
    for (let i = 0; i < 6; i++)
      part(iron, 1.372 * side, 0.17, -0.178 + i * 0.08, 0.047, 0.106, 0.027);
    part(orange, 1.1 * side, 0.405, 0.494, 0.161, 0.015, 0.021);
  }
  // The tilted diagnostics panel faces the local operator without blocking the coil.
  const readout = new T.Group();
  readout.position.set(0, 0.372, 1.107);
  readout.rotation.x = 0.28;
  control.add(readout);
  part(iron, 0, 0, 0, 1.02, 0.105, 0.4, box, readout);
  part(recess, 0, 0.056, 0, 0.88, 0.015, 0.31, box, readout);
  for (const x of [-0.44, 0.44])
    part(machined, x, 0.063, 0.154, 0.031, 0.02, 0.031, bolt, readout);
  const label = labelTexture(352, 104, (ctx) => {
    ctx.fillStyle = "#111e20";
    ctx.fillRect(0, 0, 352, 104);
    ctx.fillStyle = "#587c73";
    ctx.font = "bold 18px monospace";
    ctx.fillText("RELAY / 07", 18, 27);
    ctx.fillStyle = "#203c3b";
    for (let x = 18; x < 335; x += 20) ctx.fillRect(x, 41, 1, 47);
    for (let y = 45; y < 87; y += 14) ctx.fillRect(18, y, 313, 1);
    ctx.strokeStyle = "#8bcbb5";
    ctx.lineWidth = 3;
    ctx.beginPath();
    [
      [20, 74],
      [87, 74],
      [106, 67],
      [129, 67],
      [149, 52],
      [179, 84],
      [214, 61],
      [232, 70],
      [330, 70],
    ].forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.stroke();
  });
  const screen = new T.Mesh(
    new T.PlaneGeometry(0.76, 0.25),
    new T.MeshBasicMaterial({ map: label }),
  );
  screen.rotation.x = -Math.PI / 2;
  screen.position.set(0, 0.066, 0);
  readout.add(screen);
  const indicators = new T.Group();
  indicators.position.set(0, 0.417, 1.18);
  for (let i = 0; i < 5; i++)
    part(status, 0.286 + i * 0.047, 0, 0, 0.025, 0.023, 0.045, box, indicators);
  control.add(indicators);
  batchParts(control, (o) => o.isMesh);
  batchParts(indicators, () => true);
  return {
    pose(t, strength, tint, low) {
      insulator.visible = !low;
      yoke.rotation.y = -t * 0.00019 - strength * 0.3;
      status.color.setHex(0x77b8a6);
      if (tint) status.color.lerp(tint, Math.min(1, strength));
    },
  };
}
