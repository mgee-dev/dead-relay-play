import * as T from "./three/three.module.min.js";
import { blend } from "./item-cues.js?v=items2";
import {
  deliveryProgress,
  roundBeats,
  tableSlot,
} from "./round-cues.js?v=rounds1";

export function createRoundScene(scene, models) {
  const group = new T.Group();
  group.visible = false;
  scene.add(group);
  const box = new T.BoxGeometry();
  const steel = new T.MeshStandardMaterial({
    color: 0x47545a,
    roughness: 0.57,
    metalness: 0.4,
  });
  const liner = new T.MeshStandardMaterial({
    color: 0x142027,
    roughness: 0.88,
  });
  const beam = new T.MeshBasicMaterial({ color: 0x83c2bc });
  function piece(material, xyz, scale, parent = group) {
    const part = new T.Mesh(box, material);
    part.position.set(...xyz);
    part.scale.set(...scale);
    parent.add(part);
    return part;
  }
  const ports = [true, false].map((near) => {
    const port = new T.Group(),
      z = near ? 2.15 : -2.15;
    group.add(port);
    piece(liner, [2.86, 0.059, z], [0.72, 0.11, 0.92], port);
    piece(beam, [2.86, 0.125, z - 0.46], [0.42, 0.022, 0.035], port);
    const lid = piece(steel, [2.86, 0.142, z], [0.68, 0.06, 0.82], port);
    return { port, lid, z };
  });
  const positions = new T.BufferAttribute(new Float32Array(48 * 6), 3).setUsage(
    T.DynamicDrawUsage,
  );
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", positions);
  const material = new T.LineBasicMaterial({
    color: 0x8ecac2,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const lines = new T.LineSegments(geometry, material);
  lines.frustumCulled = false;
  group.add(lines);
  const sealed = Array.from({ length: 8 }, () => {
    const crate = new T.Group();
    crate.visible = false;
    group.add(crate);
    piece(steel, [0, 0.115, 0], [0.49, 0.23, 0.59], crate);
    piece(liner, [0, 0.24, 0], [0.41, 0.042, 0.51], crate);
    piece(beam, [0, 0.27, 0], [0.19, 0.016, 0.038], crate);
    return crate;
  });
  const cache = new Map();
  let assignment = [],
    activeCue;
  function park(mesh) {
    mesh.visible = false;
    mesh.position.set(0, 0, 0);
    mesh.rotation.set(0, 0, 0);
    mesh.scale.setScalar(1);
  }
  function prepare(cue) {
    activeCue = cue;
    assignment = cue.deliveries.slice(0, sealed.length).map((info, i) => {
      let mesh = sealed[i];
      if (info.name && models[info.name]) {
        if (!cache.has(info.name)) {
          const copy = models[info.name].clone();
          copy.traverse((part) => {
            part.castShadow = false;
          });
          cache.set(info.name, copy);
          group.add(copy);
          park(copy);
        }
        mesh = cache.get(info.name);
      }
      return {
        mesh,
        info,
        end: info.name
          ? tableSlot(info.slot)
          : [
              info.slot % 2 ? -1.21 : 1.21,
              0,
              (info.near ? 1 : -1) * (2.15 + Math.floor(info.slot / 2) * 0.46),
            ],
      };
    });
  }
  function draw(frame, cue, quality) {
    if (!frame) {
      if (!activeCue) return false;
      for (const { mesh } of assignment) park(mesh);
      group.visible = false;
      lines.visible = false;
      activeCue = undefined;
      assignment = [];
      for (const { lid, z } of ports) lid.position.z = z;
      return true;
    }
    if (activeCue !== cue) {
      draw(null);
      prepare(cue);
    }
    group.visible = true;
    for (const [i, { port, lid, z }] of ports.entries()) {
      port.visible =
        frame.hatch > 0 &&
        assignment.some(({ info }) => info.near === (i === 0));
      lid.position.z = z + (i === 0 ? 1 : -1) * frame.hatch * 0.69;
    }
    for (const [index, { mesh, info, end }] of assignment.entries()) {
      const p = deliveryProgress(frame, index, assignment.length),
        side = info.near ? 1 : -1;
      mesh.visible = p > 0 && frame.t < roundBeats.arrive;
      if (!mesh.visible) continue;
      mesh.position.set(...blend([2.86, 0.13, side * 2.15], end, p));
      mesh.position.y +=
        Math.sin(p * Math.PI) * (quality === "Low" ? 0.16 : 0.32);
      mesh.rotation.set(
        0,
        (info.slot % 2 ? -0.36 : 0.36) * p,
        Math.sin(p * Math.PI) * side * 0.13,
      );
      mesh.scale.setScalar(info.name ? 1 : 0.91);
    }
    const count = quality === "Low" ? 10 : quality === "Ultra" ? 36 : 22;
    lines.visible = frame.charge > 0.04;
    material.opacity = frame.charge * (quality === "Low" ? 0.62 : 0.86);
    if (lines.visible) {
      for (let i = 0; i < count; i++) {
        const a = (i * 6.283) / count + frame.t * 6,
          radius = 0.84 - frame.charge * 0.37;
        positions.setXYZ(
          i * 2,
          Math.cos(a) * radius,
          0.47,
          0.28 + Math.sin(a) * radius,
        );
        positions.setXYZ(
          i * 2 + 1,
          Math.cos(a + 0.14) * (radius - 0.087),
          0.48 + (i % 3) * 0.022,
          0.28 + Math.sin(a + 0.14) * (radius - 0.087),
        );
      }
      positions.needsUpdate = true;
      geometry.setDrawRange(0, count * 2);
    }
    return true;
  }
  return { draw };
}
