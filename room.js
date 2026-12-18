// Painted steel bulkhead behind the table. One texture keeps the draw cost low.
export function bulkhead() {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 1024;
  const c = canvas.getContext("2d");
  c.translate(1024, 512);
  const rect = (color, x, y, w, h) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  const disc = (color, x, y, r) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };
  const halo = (x, y, r, color) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "transparent");
    rect(g, x - r, y - r, 2 * r, 2 * r);
  };
  rect("#090e10", -1024, -512, 2048, 1024);
  for (let x = -960; x < 1024; x += 128) {
    rect("#192326", x, -512, 124, 1024);
    rect("#2b3436", x, -512, 3, 1024);
    for (let y = -480; y < 512; y += 120)
      for (const dx of [9, 113]) {
        disc("#070908", x + dx, y, 4);
        disc("#4b504c", x + dx, y - 2, 2);
      }
  }
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    for (let i = 0; i < 3; i++) {
      const x = 400 + i * 39;
      rect("#070b0b", x, -512, 32, 1024);
      rect("#374040", x + 2, -512, 18, 1024);
      rect("#69716a", x + 6, -512, 4, 1024);
      for (let y = -390; y < 512; y += 180) rect("#111517", x - 3, y, 36, 13);
    }
    rect("#090e10", 160, -250, 178, 314);
    for (let y = -240; y < 60; y += 16) {
      rect("#263435", 168, y, 162, 7);
      rect("#465552", 168, y, 162, 2);
    }
    rect("#0b0b09", 344, -286, 46, 408);
    halo(367, -80, 282, "#32aca889");
    rect("#458b87", 356, -245, 22, 309);
    rect("#9ce8d5", 360, -245, 14, 309);
    for (let y = -253; y < 80; y += 76) rect("#161a18", 343, y, 48, 12);
    for (let i = 0; i < 4; i++) {
      c.strokeStyle = "#070a0a";
      c.lineWidth = 5 + 2 * i;
      c.beginPath();
      c.moveTo(40 + i * 76, -512);
      c.bezierCurveTo(
        90 + i * 90,
        -170 + i * 63,
        440 + i * 53,
        -153 + i * 64,
        590,
        -480,
      );
      c.stroke();
    }
    rect("#0a0c0b", 0, 95, 1024, 350);
    for (let x = 4; x < 1024; x += 46) {
      c.fillStyle = "#805024";
      c.beginPath();
      c.moveTo(x, 104);
      c.lineTo(x + 22, 104);
      c.lineTo(x + 7, 128);
      c.lineTo(x - 15, 128);
      c.fill();
    }
    c.restore();
  }
  for (const [r, color] of [
    [201, "#090d0e"],
    [193, "#474341"],
    [187, "#161b1c"],
    [169, "#06090a"],
  ])
    disc(color, 0, -75, r);
  for (let i = 0; i < 24; i++) {
    c.save();
    c.translate(0, -75);
    c.rotate((i * Math.PI) / 12);
    disc("#716054", 0, -180, 4);
    if (i % 3 === 0) {
      c.fillStyle = "#303737";
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(-86, -106, 0, -160);
      c.lineTo(65, -143);
      c.fill();
    }
    c.restore();
  }
  halo(0, -50, 270, "#d44a1d88");
  rect("#080909", -94, -292, 188, 32);
  rect("#ed7d3c", -82, -282, 164, 9);
  halo(0, -277, 170, "#ff691754");
  c.fillStyle = "#a07c59";
  c.font = "bold 36px monospace";
  c.fillText("07", 195, 54);
  let seed = 17;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 44000; i++)
    rect(
      random() > 0.65 ? "#d9c7a214" : "#0000003d",
      random() * 2048 - 1024,
      random() * 1024 - 512,
      1 + random() * 3,
      random() * 9,
    );
  const shade = c.createRadialGradient(0, -100, 140, 0, -100, 685);
  shade.addColorStop(0, "#00000033");
  shade.addColorStop(0.65, "#00000077");
  shade.addColorStop(1, "#000000f5");
  rect(shade, -1024, -512, 2048, 1024);
  return canvas;
}
