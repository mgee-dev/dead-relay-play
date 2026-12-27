import { blend } from "./item-cues.js?v=item-engine";
import { itemPose, itemSignals } from "./item-kinetics.js?v=item-engine";

export const itemIcon = (name) =>
  "./assets/" + name.toLowerCase().replaceAll(" ", "-") + ".png";
const tint = (color) => "#" + color.toString(16).padStart(6, "0");

export function itemCanvas(layer, scene, cue, tier) {
  const near = scene?.pulsePath?.(true),
    far = scene?.pulsePath?.(false);
  const staged =
    near &&
    far &&
    [...near, ...far].every((p) => p.y >= 48 && p.y < innerHeight - 18);
  const anchors = staged
    ? [far[1], near[0], near[1]]
    : [
        { x: innerWidth / 2, y: innerHeight * 0.29 - 57 },
        { x: innerWidth / 2, y: innerHeight * 0.29 },
        { x: innerWidth / 2, y: innerHeight * 0.29 + 111 },
      ];
  const local =
    cue.near && cue.name !== "Steal" && staged
      ? scene?.pickup?.(cue.name)
      : null;
  local?.hide();
  const scale = tier === "Low" ? 1 : Math.min(1.5, devicePixelRatio);
  const board = document.querySelector("#scene").getBoundingClientRect();
  const margin = Math.min(180, (staged ? board.width : 330) * 0.47);
  const left = Math.max(0, anchors[1].x - margin),
    right = Math.min(innerWidth, anchors[1].x + margin);
  const top = Math.max(0, anchors[0].y - 110),
    bottom = Math.min(innerHeight, anchors[2].y + 65);
  const canvas = document.createElement("canvas");
  canvas.className = "item-effects-canvas";
  canvas.setAttribute("aria-hidden", "true");
  const width = Math.ceil(right - left),
    height = Math.ceil(bottom - top);
  canvas.width = width * scale;
  canvas.height = height * scale;
  Object.assign(canvas.style, {
    left: left + "px",
    top: top + "px",
    width: width + "px",
    height: height + "px",
  });
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  layer.append(canvas);
  ctx.scale(scale, scale);
  ctx.translate(-left, -top);

  function project([x, y, z]) {
    const edge = anchors[z < 0 ? 0 : 2],
      hub = anchors[1],
      p = Math.abs(z) / 2.95;
    const c = blend([hub.x, hub.y], [edge.x, edge.y], p);
    const unit =
      Math.max(18, (anchors[2].y - anchors[0].y) * 0.22) *
      (z < 0 ? 0.91 : 1.13);
    return [c[0] + x * unit, c[1] + (0.78 * (1 - p) + 0.28 * p - y) * unit];
  }
  const source = [1.42, 0.02, cue.near ? 1.77 : -1.72];
  const start = project(source);
  const images = new Map();
  function image(name) {
    if (!images.has(name)) {
      const img = new Image();
      img.src = itemIcon(name);
      images.set(name, img);
    }
    return images.get(name);
  }
  if (cue.name !== "Steal") image(cue.name);
  return (frame) => {
    if (!frame) {
      canvas.remove();
      return;
    }
    ctx.clearRect(left, top, width, height);
    const pose = itemPose(frame, source, tier === "Low");
    if (!staged) {
      ctx.fillStyle = "#10191df3";
      ctx.fillRect(left + 7, top + 8, width - 14, height - 16);
      for (const [i, p] of anchors.entries()) {
        ctx.fillStyle = i === 1 ? "#788682" : "#425553";
        ctx.fillRect(p.x - 22, p.y - 3, 44, 6);
      }
    }
    itemSignals(frame, pose, tier, (a, b, opacity, color) => {
      ctx.globalAlpha = opacity;
      ctx.strokeStyle = tint(color);
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(...project(a));
      ctx.lineTo(...project(b));
      ctx.stroke();
    });
    const point = project(pose.position);
    const settle = local ? Math.max(0, 1 - frame.t / 0.29) ** 2 : 0;
    if (local) {
      point[0] += (local.x - start[0]) * settle;
      point[1] += (local.y - start[1]) * settle;
    }
    ctx.save();
    ctx.globalAlpha = pose.alpha;
    ctx.translate(...point);
    ctx.rotate(pose.yaw * 0.28);
    const size = Math.min(73, Math.max(38, margin * 0.4));
    const name = cue.name === "Steal" ? frame.outcome?.stolen : cue.name;
    const graphic = name && image(name);
    if (graphic?.naturalWidth)
      ctx.drawImage(graphic, -size / 2, -size / 2, size, size);
    else {
      ctx.fillStyle = "#2a4147";
      ctx.fillRect(-size * 0.29, -size * 0.21, size * 0.58, size * 0.42);
      ctx.strokeStyle = "#9bb6b5";
      ctx.strokeRect(-size * 0.29, -size * 0.21, size * 0.58, size * 0.42);
      ctx.fillStyle = "#778c87";
      ctx.fillRect(-size * 0.15, -2, size * 0.3, 4);
    }
    if (cue.name === "Spyglass" && pose.open) {
      ctx.strokeStyle = "#b3d9e7";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(
        -size * 0.1,
        -size * 0.28 - pose.open * 10,
        size * 0.15,
        6,
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }
    if (cue.name === "Repair Pack" && pose.open) {
      ctx.fillStyle = "#344349";
      ctx.fillRect(-13, -pose.open * 23, 26, 6);
      ctx.fillStyle = "#9addb3";
      ctx.fillRect(-9, -8, 18, 5);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  };
}
