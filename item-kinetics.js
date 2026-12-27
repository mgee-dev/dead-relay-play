import { blend, clamp, ease, terminal } from "./item-cues.js?v=item-engine";

export function itemPose(frame, source, low) {
  const { name, near, t, progress } = frame;
  const side = near ? 1 : -1;
  if (name === "Steal") {
    const carry = ease((t - 0.12) / 0.62);
    const position = blend(
      [0.66, 0.22, -side * 2.76],
      [0.66, 0.22, side * 2.76],
      carry,
    );
    position[1] += (low ? 0.22 : 0.48) * Math.sin(carry * Math.PI);
    position[0] += 0.29 * Math.sin(carry * Math.PI);
    return {
      position,
      yaw: side * 0.2,
      pitch: -0.12 * Math.sin(carry * Math.PI),
      open: 0,
      alpha: 1 - ease((t - 0.92) / 0.08),
      rotor: 0,
    };
  }
  const raised = ease(t / 0.29);
  const optical = name === "Spyglass" || name === "Spectrum";
  const dock = blend(
    source,
    [name === "Discard" ? -0.73 : 0.76, optical ? 0.53 : 0.13, side * 0.57],
    raised,
  );
  dock[1] += Math.sin(Math.PI * raised) * (low ? 0.13 : 0.27);
  const open = ease((t - 0.24) / 0.22);
  const rotor =
    name === "Amplifier"
      ? 2.6 * ease((t - 0.25) / 0.48)
      : name === "Discard"
        ? 1.7 * ease((t - 0.31) / 0.25)
        : name === "Delay"
          ? Math.PI * 1.5 * ease((t - 0.28) / 0.43)
          : 0;
  return {
    position: dock,
    yaw: side * (optical ? -0.72 : 0.27) * raised,
    pitch: optical ? open * 0.21 : 0,
    open,
    alpha: 1 - ease((progress - 0.6) / 0.4),
    rotor,
  };
}

// Shared spatial choreography. Each call is bounded by preset. Segments are drawn in the two
// renderers without passing colour or timing information about a concealed scan.
export function itemSignals(frame, pose, tier, line) {
  const { name, t, near, progress, color } = frame;
  const count = tier === "Low" ? 6 : tier === "Ultra" ? 22 : 14;
  const src = [pose.position[0], pose.position[1] + 0.34, pose.position[2]];
  const core = [0, 0.68, 0],
    grid = terminal(near),
    rival = terminal(!near);
  const ink = (a, b, strength = 1, tint = color) => line(a, b, strength, tint);
  const gate = (on, off) =>
    ease((t - on) / 0.09) * (1 - ease((t - off) / 0.13));
  const beam = (a, b, u, weight, raised = 0) => {
    const point = (p) => {
      const v = blend(a, b, p);
      v[1] += Math.sin(p * Math.PI) * raised;
      return v;
    };
    for (let i = 0; i < 8; i++) {
      const tail = clamp(u - i * 0.047),
        tip = clamp(u - (i - 1) * 0.047);
      if (tail < tip) ink(point(tail), point(tip), weight * (1 - i / 9));
    }
  };
  const arc = (center, width, depth, height, angle, strength, tint = color) => {
    for (let i = 0; i < count; i++) {
      const a = angle + (i * 6.2831853) / count,
        b = angle + ((i + 1) * 6.2831853) / count;
      ink(
        [
          center[0] + Math.cos(a) * width,
          center[1] + height,
          center[2] + Math.sin(a) * depth,
        ],
        [
          center[0] + Math.cos(b) * width,
          center[1] + height,
          center[2] + Math.sin(b) * depth,
        ],
        strength,
        tint,
      );
    }
  };
  const scan = (on, off) => {
    const strength = gate(on, off);
    if (!strength) return;
    const sweep = -0.48 + clamp((t - on) / 0.26) * 0.96;
    const a = [-0.43, 0.73, sweep],
      b = [0.43, 0.73, sweep];
    ink(a, b, strength);
    ink([a[0], 0.55, sweep], a, strength * 0.58);
    ink([b[0], 0.55, sweep], b, strength * 0.58);
    ink(src, [0, 0.73, sweep], strength * 0.72);
  };
  const burst = (center, u, weight) => {
    for (let i = 0; i < count; i++) {
      const a = i * 2.399,
        dist = (0.14 + (i % 6) * 0.065) * u;
      const x = Math.cos(a) * dist,
        z = Math.sin(a) * dist;
      const y = (0.06 + (i % 4) * 0.03) * Math.sin(u * 2.2);
      ink(
        [center[0] + x, center[1] + y, center[2] + z],
        [center[0] + x * 1.24, center[1] + y + 0.055, center[2] + z * 1.24],
        weight * (1 - u * 0.69),
      );
    }
  };
  if (name === "Equilibrium") {
    for (const side of [-1, 1]) {
      const end = [side * 0.43, 0.68, 0];
      beam(
        [src[0] + side * 0.34, src[1], src[2]],
        end,
        ease((t - 0.34) / 0.28),
        gate(0.36, 0.83),
        0.14,
      );
      const rise = frame.committed
        ? 0.27 * (1 - progress)
        : 0.12 + side * 0.08 * Math.sin(t * 23);
      ink(end, [end[0], end[1] + rise, end[2]], gate(0.38, 0.86));
    }
    return;
  }
  if (name === "Generator") {
    for (const side of [-1, 1]) {
      const end = [side * 0.22, 0.64, 0];
      const tint = side < 0 ? 0x75c5aa : 0xe8a65a;
      const u = ease((t - 0.48) / 0.22);
      beam(
        [src[0] + side * 0.15, src[1] + 0.13, src[2]],
        end,
        u,
        gate(0.43, 0.81),
        0.24,
      );
      if (frame.committed) {
        const radius = 0.05 + 0.11 * Math.sin(progress * Math.PI);
        arc(end, radius, radius, 0.04, 0, gate(0.65, 0.85), tint);
      }
    }
    return;
  }
  if (name === "Spectrum") {
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.27;
      const on = 0.34 + i * 0.085;
      beam(
        [src[0] + x, src[1], src[2]],
        [x, 0.72, 0],
        ease((t - on) / 0.18),
        gate(on, 0.8),
        0.1,
      );
      ink([x, 0.74, -0.19], [x, 0.74, 0.19], gate(on + 0.12, 0.83));
    }
    return;
  }
  if (name === "Delay") {
    const direction = near ? 1 : -1;
    const u = ease((t - 0.35) / 0.46);
    const point = (value) => {
      const angle = Math.PI * 1.45 * (value - 0.16);
      return [
        0.59 * Math.cos(angle),
        0.67 + 0.13 * Math.sin(value * Math.PI),
        direction * 0.64 * Math.sin(angle),
      ];
    };
    for (let i = 0; i < count; i++) {
      const a = clamp(u - i * 0.04);
      const b = clamp(u - (i + 1) * 0.04);
      ink(point(a), point(b), gate(0.37, 0.84) * (1 - i / count));
    }
    return;
  }
  if (name === "Spyglass") {
    scan(0.38, 0.7);
    return;
  }
  if (name === "Discard") {
    beam(src, core, ease((t - 0.27) / 0.23), gate(0.28, 0.52));
    if (t > 0.48 && t < 0.7)
      burst(core, clamp((t - 0.48) / 0.22), gate(0.48, 0.62));
    scan(0.66, 0.86);
    return;
  }
  if (name === "Shield") {
    beam(src, grid, ease((t - 0.34) / 0.29), gate(0.32, 0.68), 0.25);
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 0.28,
        rise = 0.54 * ease((t - 0.49) / 0.24),
        alpha = gate(0.48, 0.87);
      if (alpha)
        ink(
          [x, 0.3, grid[2]],
          [x * 0.77, 0.3 + rise, grid[2] - 0.15],
          alpha * (i % 2 ? 0.66 : 0.9),
        );
    }
    if (t > 0.49)
      arc(
        grid,
        0.87,
        0.34,
        0.03 + ease((t - 0.49) / 0.24) * 0.22,
        0,
        gate(0.5, 0.86),
      );
    return;
  }
  if (name === "Amplifier") {
    for (const offset of [-0.17, 0, 0.17]) {
      beam(
        [src[0] + offset, src[1], src[2]],
        core,
        ease((t - 0.31 - offset * 0.25) / 0.31),
        gate(0.32, 0.8),
        0.29,
      );
    }
    if (t > 0.48) arc(core, 0.62, 0.58, -0.13, t * 2, gate(0.51, 0.83) * 0.55);
    return;
  }
  if (name === "Inverter") {
    if (t < 0.24) return;
    for (let j = 0; j < 2; j++) {
      const speed = (j ? 1 : -1) * t * 11;
      const tint = j ? 0xbea5ef : 0x7dbfc5;
      for (let i = 0; i < count; i++) {
        const point = (k) => {
          const a = speed + j * Math.PI + k * 0.095;
          return [
            0.61 * Math.cos(a),
            0.66 + 0.19 * Math.sin(a * 0.93),
            0.58 * Math.sin(a),
          ];
        };
        ink(
          point(i),
          point(i + 1),
          gate(0.3, 0.83) * (1 - i / (count + 1)),
          tint,
        );
      }
    }
    return;
  }
  if (name === "Jammer") {
    const u = ease((t - 0.33) / 0.4);
    for (let row = 0; row < 3; row++) {
      const p = clamp(u - row * 0.19),
        center = blend(core, rival, p);
      const width = 0.27 + 0.7 * p;
      for (let i = 0; i < 8; i++) {
        const point = (k) => [
          center[0] + width * (k / 4 - 1),
          0.34 + (k % 2 ? 0.055 : 0),
          center[2] - Math.sin((k / 8) * Math.PI) * 0.2,
        ];
        ink(point(i), point(i + 1), gate(0.31, 0.82) * (1 - row * 0.23));
      }
    }
    return;
  }
  if (name === "Repair Pack" || name === "Unstable Battery") {
    if (name === "Unstable Battery" && !frame.committed && t > 0.27) {
      const jump = Math.abs(Math.sin(t * 63)) * 0.45 + 0.26;
      burst(src, jump, gate(0.27, 0.62));
      return;
    }
    if (name === "Unstable Battery" && frame.outcome?.change < 0) {
      burst(src, progress * 0.86, (1 - progress) * 0.88);
      const drop = blend(src, [src[0], 0.035, src[2]], ease(progress * 2));
      ink(src, drop, 1 - progress);
      return;
    }
    // Pre-impact motion stays local for the battery. Branches begin at commit.
    const flight =
      name === "Repair Pack" ? ease((t - 0.4) / 0.31) : ease(progress * 2.5);
    if (flight > 0)
      beam(src, grid, flight, 1 - ease((progress - 0.65) / 0.35), 0.22);
    if (progress > 0.27)
      arc(
        grid,
        0.5 + progress * 0.35,
        0.21 + progress * 0.14,
        0.04,
        0,
        (1 - progress) * 0.64,
      );
    return;
  }
  if (name === "Steal") {
    const z = pose.position[2],
      x = pose.position[0],
      y = pose.position[1] + 0.18;
    for (const side of [-1, 1]) {
      ink(
        [x + side * 0.31, y + 0.11, z - 0.16],
        [x + side * 0.24, y, z],
        gate(0.13, 0.83),
      );
      ink(
        [x + side * 0.24, y, z],
        [x + side * 0.31, y + 0.11, z + 0.16],
        gate(0.13, 0.83),
      );
    }
  }
}
