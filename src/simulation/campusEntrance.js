import { POND } from "./campusPlan.js";

// Frontage is parallel to Phahonyothin Road. Local y points out to the street.
const frontage = 27.8 * Math.PI / 180;
const tau = 2 * Math.PI;

function polygon(ctx, points, fill) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, tau);
  ctx.fillStyle = fill;
  ctx.fill();
}

// The centre jet is much taller than the six surrounding clusters in SPU's
// campus photos. In plan view only the water rings and foam are visible.
function jet(ctx, x, y, height, lift, random) {
  ctx.save();
  ctx.translate(x, y);
  const size = height / 46;
  for (let i = 0; i < 4; i++) {
    const r = (5 + i * 3) * size;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.88, 0, i * 1.4, i * 1.4 + 5.2);
    ctx.strokeStyle = "rgba(218,255,247," + (0.63 - i * 0.13) + ")";
    ctx.lineWidth = 0.65;
    ctx.stroke();
  }
  const froth = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 12);
  froth.addColorStop(0, "#ffffff");
  froth.addColorStop(0.36, "#c6f9fff2");
  froth.addColorStop(1, "#8ff4ff00");
  ellipse(ctx, 0, 0, size * 13, size * 10, froth);

  const h = height * lift;
  if (h > 0) {
    // Thin up-jets and an outer fall of dispersed droplets.
    const mist = ctx.createLinearGradient(0, -h, 0, 0);
    mist.addColorStop(0, "#faffff42");
    mist.addColorStop(0.22, "#f6ffffaa");
    mist.addColorStop(1, "#c4f6ff22");
    for (let i = -4; i <= 4; i++) {
      const dx = size * i;
      ctx.beginPath();
      ctx.moveTo(dx * 0.25, 0);
      ctx.bezierCurveTo(dx * 0.1, -1.25 * h, dx * 1.28, -1.32 * h, dx * 2.3, 0);
      ctx.lineWidth = size * 1.55;
      ctx.strokeStyle = mist;
      ctx.stroke();
    }
    ctx.strokeStyle = "#ffffffdb";
    ctx.lineWidth = size * 1.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -h * 0.93);
    ctx.stroke();
    ctx.fillStyle = "#e9ffffad";
    for (let i = 0; i < height * 3; i++) {
      const t = random();
      const offset = (random() - 0.5) * size * (5 + 12 * t);
      ctx.fillRect(offset, -h * (1 - t) + random() * 1.2, size * 0.78, 1.2);
    }
  }
  ctx.restore();
}

function drawPond(ctx, lift) {
  // Fixed seed keeps reflected highlights still as the map is redrawn.
  let seed = 2410;
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  ctx.save();
  polygon(ctx, POND, "#294f50");
  for (const [width, color] of [[8, "#a49b8b"], [6.3, "#f7f1de"], [3.3, "#c4b9a3"]]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  ctx.clip();
  const water = ctx.createLinearGradient(1445, 912, 1514, 1120);
  water.addColorStop(0, "#215a54");
  water.addColorStop(0.28, "#39877d");
  water.addColorStop(0.61, "#4f9e95");
  water.addColorStop(1, "#1e625b");
  ctx.fillStyle = water;
  ctx.fillRect(1380, 910, 224, 230);
  // Stone coping, shadow and glints along the inside edge.
  for (const [width, color] of [[10, "#163e3940"], [4.6, "#123d40aa"], [1.7, "#f8f1d6"]]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  ctx.translate(1478, 1003);
  ctx.rotate(frontage);
  // Broken shadows of the two palm rows sit just inside the basin edge.
  for (const side of [-1, 1]) {
    for (let y = -42; y < 66; y += 20) {
      const x = side * 114 + y * 0.52 + 14;
      for (let i = 0; i < 9; i++) {
        ellipse(ctx, x + random() * 12 - 6, y + random() * 14 - 7, 5 + random() * 10, 3, "#0a3c382e");
      }
    }
  }
  for (let i = 0; i < 680; i++) {
    const x = random() * 290 - 131;
    const y = random() * 126 - 58;
    ctx.fillStyle = i % 3 ? "#dcfef82e" : "#0d464334";
    ctx.fillRect(x, y, 1.5 + random() * 7, 0.26 + random() * 0.7);
  }
  ctx.restore();

  ctx.save();
  ctx.translate(1478, 1003);
  ctx.rotate(frontage);
  // Small seats on the shaded promenade along the street-facing bank.
  for (const x of [-45, 0, 45, 90]) {
    ctx.fillStyle = "#39443355";
    ctx.fillRect(x + 1, 74, 13, 4);
    ctx.fillStyle = "#695145";
    ctx.fillRect(x, 73, 12, 3.5);
    ctx.fillStyle = "#b08964";
    ctx.fillRect(x, 73, 12, 1.2);
  }
  jet(ctx, -21, -25, 28, lift, random);
  jet(ctx, 21, -25, 27, lift, random);
  jet(ctx, -42, 0, 30, lift, random);
  jet(ctx, 42, 0, 30, lift, random);
  jet(ctx, 0, 0, 65, lift, random);
  jet(ctx, -21, 25, 27, lift, random);
  jet(ctx, 21, 25, 28, lift, random);
  ctx.restore();
}

function monument(ctx, lift) {
  // Slightly enlarged bilingual lettering for the zoomed gate view.
  ctx.save();
  ctx.translate(1552, 934);
  ctx.rotate(frontage);
  const y = -19 * lift;
  polygon(ctx, [[-40, y + 13], [40, y + 13], [53, y + 18], [-26, y + 18]], "#273c4244");
  polygon(ctx, [[40, y - 9], [44, y - 13], [46, y + 10], [40, y + 13]], "#8b9a9f");
  polygon(ctx, [[-40, y - 9], [-36, y - 13], [44, y - 13], [40, y - 9]], "#ffffff");
  const stone = ctx.createLinearGradient(-40, y, 40, 3);
  stone.addColorStop(0, "#e3e7e6");
  stone.addColorStop(0.5, "#ffffff");
  stone.addColorStop(1, "#f1f3ef");
  ctx.fillStyle = stone;
  ctx.fillRect(-40, y - 9, 80, 22);
  ctx.fillStyle = "#adbabb";
  ctx.fillRect(-40, y + 12, 80, 1.3);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#1a2430";
  ctx.font = '750 8.8px "Noto Sans Thai Variable", sans-serif';
  ctx.fillText("มหาวิทยาลัยศรีปทุม", 0, y + 1, 74);
  ctx.font = "bold 5.7px sans-serif";
  ctx.fillText("SRIPATUM UNIVERSITY", 0, y + 9, 72);
  ctx.restore();
}

function gate(ctx, lift) {
  ctx.save();
  ctx.translate(1316, 1000);
  ctx.rotate(frontage);
  // Keep the carriageway open between the two pedestrian entrances.
  const h = lift * 13;
  for (const [start, end] of [[-99, -44], [52, 68]]) {
    ctx.fillStyle = "#526165";
    ctx.fillRect(start, 17, end - start, 1.6);
    for (let x = start; x < end; x += 2.2) ctx.fillRect(x, 17 - h * 0.66, 0.75, h * 0.66);
    ctx.fillStyle = "#35434d";
    ctx.fillRect(start, 17 - h * 0.66, end - start, 1.1);
  }
  for (const x of [-44, -33, 40, 52]) {
    ctx.fillStyle = "#31464745";
    ctx.fillRect(x - 2, 17, 7, 3);
    ctx.fillStyle = "#c9c9c1";
    ctx.fillRect(x - 2, 17 - h, 4.4, h + 2);
    ctx.fillStyle = "#687475";
    ctx.fillRect(x + 1, 17 - h, 1.4, h + 2);
    ctx.fillStyle = "#f8f3e9";
    ctx.fillRect(x - 2.5, 15 - h, 5.3, 4.5);
  }
  // Guard booth on the building 2 side of the entrance.
  ctx.translate(-74, 5);
  ctx.fillStyle = "#22333244";
  ctx.fillRect(-6, -9, 19, 26);
  ctx.fillStyle = "#e7e7de";
  ctx.fillRect(-7, 10 - h, 14, h + 2);
  ctx.fillStyle = "#356072";
  ctx.fillRect(-6, 11 - h, 12, h * 0.63);
  ctx.fillStyle = "#fefbf6";
  ctx.fillRect(-0.5, 10 - h, 1, h);
  ctx.fillStyle = "#5a636a";
  ctx.fillRect(-8.5, -12 - h, 17, 24);
  ctx.fillStyle = "#eceee9";
  ctx.fillRect(-8.5, -13 - h, 17, 23.5);
  polygon(ctx, [[-8, -12 - h], [0, -7 - h], [0, 5 - h], [-8, 10 - h]], "#d7dcda");
  polygon(ctx, [[8, -12 - h], [0, -7 - h], [0, 5 - h], [8, 10 - h]], "#a3b0b5");
  ctx.restore();
}

export function drawEntrance(ctx, lift) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  drawPond(ctx, lift);
  monument(ctx, lift);
  gate(ctx, lift);
  ctx.beginPath();
  ctx.restore();
}
