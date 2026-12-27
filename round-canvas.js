import { itemIcon } from "./item-canvas.js?v=item-engine";
import {
  backdropSlot,
  deliveryProgress,
  roundBeats,
} from "./round-cues.js?v=rounds1";

export function roundCanvas(layer, scene, cue, quality) {
  const canvas = document.createElement("canvas");
  canvas.className = "round-canvas";
  canvas.setAttribute("aria-hidden", "true");
  const context = canvas.getContext("2d");
  if (!context) return () => {};
  const path = scene?.pulsePath?.(true),
    far = scene?.pulsePath?.(false)?.[1];
  const stage = document
    .querySelector("#scene canvas")
    ?.getBoundingClientRect();
  const valid =
    path && far && stage && path[1].y <= innerHeight - 16 && far.y > 52;
  const width = Math.min(innerWidth, valid ? stage.width : 390);
  const height = Math.min(innerHeight * 0.81, valid ? stage.height : 310);
  const center = valid ? path[0].x : innerWidth * 0.5;
  const left = Math.max(0, Math.min(innerWidth - width, center - width * 0.5));
  const top = valid ? Math.max(0, stage.top) : innerHeight * 0.13;
  const dpr = quality === "Low" ? 1 : Math.min(1.5, devicePixelRatio);
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  Object.assign(canvas.style, {
    top: top + "px",
    left: left + "px",
    width: width + "px",
    height: height + "px",
  });
  layer.append(canvas);
  context.scale(dpr, dpr);
  const origin = valid
    ? [path[0].x - left, path[0].y - top]
    : [width * 0.5, height * 0.49];
  const grid = [
    valid ? path[1].y - top : height * 0.77,
    valid ? far.y - top : height * 0.28,
  ];
  const images = new Map();
  for (const { name } of cue.deliveries)
    if (name && !images.has(name)) {
      const image = new Image();
      image.src = itemIcon(name);
      images.set(name, image);
    }
  return (frame) => {
    if (!frame) {
      canvas.remove();
      return;
    }
    context.clearRect(0, 0, width, height);
    if (!valid) {
      context.fillStyle = "#162226ee";
      context.fillRect(
        width * 0.11,
        height * 0.13,
        width * 0.78,
        height * 0.73,
      );
      context.strokeStyle = "#52716d";
      context.strokeRect(
        width * 0.11,
        height * 0.13,
        width * 0.78,
        height * 0.73,
      );
    }
    context.fillStyle =
      "rgba(6,15,18," + (0.44 * frame.reset + 0.36 * (1 - frame.chamber)) + ")";
    context.fillRect(0, 0, width, height);
    const unit = Math.max(30, Math.min(105, width * 0.16));
    if (frame.charge > 0.03) {
      context.strokeStyle = "rgba(145,219,200," + frame.charge * 0.83 + ")";
      context.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = frame.t * 9 + (i * Math.PI) / 2;
        context.beginPath();
        context.ellipse(...origin, unit * 0.55, unit * 0.2, 0, a, a + 0.58);
        context.stroke();
      }
    }
    grid.forEach((y) => {
      context.strokeStyle = "rgba(150,218,196," + frame.ready * 0.7 + ")";
      for (const x of [-0.4, 0.4])
        context.strokeRect(origin[0] + unit * x - 4, y - 7, 8, 14);
    });
    for (const [index, cargo] of cue.deliveries.entries()) {
      const p = deliveryProgress(frame, index, cue.deliveries.length);
      if (!p || frame.t >= roundBeats.arrive) continue;
      const [x, y] = backdropSlot(cargo.slot);
      const gx = origin[0] + (x > 50 ? 1 : -1) * unit * 1.63;
      const endX =
        cargo.name && valid
          ? (width * x) / 100
          : origin[0] + (x > 50 ? 1 : -1) * unit * 0.84;
      const endY =
        cargo.name && valid ? (height * y) / 100 : grid[cargo.near ? 0 : 1];
      const fromY =
        grid[cargo.near ? 0 : 1] + (cargo.near ? -1 : 1) * unit * 0.25;
      const px = gx + (endX - gx) * p,
        py = fromY + (endY - fromY) * p - Math.sin(p * Math.PI) * unit * 0.2;
      context.fillStyle = "#243940";
      context.fillRect(
        gx - unit * 0.25,
        fromY - unit * 0.13,
        unit * 0.5,
        unit * 0.26,
      );
      context.fillStyle = "#7a9d92";
      context.fillRect(
        gx - unit * 0.19,
        fromY + unit * 0.097,
        unit * 0.38 * frame.hatch,
        2,
      );
      const image = images.get(cargo.name),
        size = unit * 0.54;
      if (image?.naturalWidth)
        context.drawImage(image, px - size / 2, py - size / 2, size, size);
      else {
        context.fillStyle = "#334750";
        context.fillRect(
          px - size * 0.44,
          py - size * 0.29,
          size * 0.88,
          size * 0.58,
        );
        context.strokeStyle = "#799795";
        context.strokeRect(
          px - size * 0.44,
          py - size * 0.29,
          size * 0.88,
          size * 0.58,
        );
        context.fillStyle = "#9ac8b9";
        context.fillRect(px - size * 0.18, py - 1, size * 0.36, 2);
      }
    }
  };
}
