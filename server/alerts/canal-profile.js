import { BANG_BUA_ART } from "../../src/config.js";
import { buildWaterProfile, getCanalBank, layoutWaterProfileLabels } from "../../src/lib/waterProfile.js";
import { waterUnit } from "./messages.js";

// The sky is a responsive 3:1 image. Measure every overlay from the bottom
// of the hero so the concrete lip stays flush with the walkway at any width.
const HEIGHT = 173;
const BANK_Y = 57;
const LINES = {
  water: { label: "ระดับน้ำ", color: "#85F4FF" },
  critical: { label: "วิกฤต", color: "#FFA9B5" },
  warning: { label: "เฝ้าระวัง", color: "#FFD18B" },
  bank: { label: "ตลิ่ง", color: "#FFEBC0" },
  bed: { label: "ท้องคลอง", color: "#DAD9C8" },
};

function layer(left, y, width, height, fill, radius) {
  return {
    type: "box", layout: "vertical", position: "absolute",
    offsetStart: left, offsetBottom: `${HEIGHT - y - height}px`, width, height: `${height}px`,
    ...(typeof fill === "string" ? { backgroundColor: fill } : { background: fill }),
    ...(radius && { cornerRadius: `${radius}px` }),
    contents: [],
  };
}

function gradient(startColor, endColor, centerColor) {
  return {
    type: "linearGradient", angle: "180deg", startColor, endColor,
    ...(centerColor && { centerColor, centerPosition: "35%" }),
  };
}

function skyline(origin) {
  if (origin) {
    const { panorama, logo, sign } = BANG_BUA_ART;
    // Scope offsets to the photo, independent of caption height and the water column.
    return [{
      type: "box", layout: "vertical", flex: 0,
      contents: [
        { type: "image", url: origin + panorama, size: "full", aspectRatio: "3:1", aspectMode: "cover", flex: 0 },
        {
          type: "box", layout: "vertical", position: "absolute", backgroundColor: "#FFFDF8", paddingAll: "2px",
          offsetStart: `${sign.left * 100}%`, offsetTop: `${sign.top * 100}%`, width: `${sign.width * 100}%`,
          contents: [{ type: "image", url: origin + logo, size: "full", aspectRatio: "371:222", aspectMode: "fit", flex: 0 }],
        },
      ],
    }];
  }
  // A self-contained alternative for installations without an HTTPS asset host.
  return [
    { type: "box", layout: "vertical", contents: [], height: "72px", background: gradient("#83CBE3", "#F4F0CF") },
    layer("5%", 5, "21%", 52, "#F8F4E3"),
    ...[10, 18, 26, 34].map((y) => layer("6%", y, "19%", 5, "#487D93")),
    layer("5%", 4, "21%", 3, "#B34064"),
    layer("53%", 28, "35%", 29, "#FAE0B3"),
    layer("51%", 26, "39%", 5, "#BC6842"),
    layer("58%", 34, "7%", 10, "#476E76"),
    layer("74%", 34, "7%", 10, "#476E76"),
    ...[["0%", 30], ["24%", 18], ["33%", 27], ["83%", 12]].map(([x, y]) =>
      layer(x, y, "17%", 59 - y, gradient("#90BE57", "#206557"), 20)),
    layer("0%", 47, "100%", 2, "#2D6666"),
    ...[4, 19, 34, 49, 64, 79, 94].map((x) => layer(`${x}%`, 47, "2px", 10, "#285450")),
  ];
}

// Overlap a short square strip with a rounded Flex box for a flat surface and rounded base.
function basin(left, width, top, height, radius, fill) {
  if (height <= 0) return [];
  const curve = Math.min(radius, Math.floor(height / 2));
  return [
    ...(curve ? [layer(left, top, width, curve, fill.startColor)] : []),
    layer(left, top, width, height, fill, curve),
  ];
}

function embankment(waterY, bedY) {
  const depth = bedY - BANK_Y;
  const surface = Math.max(BANK_Y, waterY);
  // Keep both retaining walls visible to the left of the level labels.
  const layers = [
    layer("0%", BANK_Y, "100%", HEIGHT - BANK_Y, gradient("#836242", "#504139", "#AF8764")),
    layer("0%", BANK_Y, "100%", 9, "#425E48"),
    layer("0%", bedY, "100%", HEIGHT - bedY, "#382B2638"),
    ...basin("4%", "37%", BANK_Y, depth + 8, 22, gradient("#636355", "#3B4245")),
    ...basin("4.5%", "36%", BANK_Y, depth + 6, 20, gradient("#DBD5BA", "#9D9784")),
    ...basin("6%", "33%", BANK_Y, depth + 2, 17, gradient("#FBF1D8", "#DAD4BA")),
    ...basin("7%", "31%", BANK_Y, depth, 14, gradient("#779691", "#395762")),
    ...basin("7%", "31%", surface, bedY - surface, 14, gradient("#45CEC9", "#0A3A5B", "#168CA4")),
    layer("0%", BANK_Y, "8%", 4, "#FAE9C4", 1),
    layer("37%", BANK_Y, "63%", 4, "#FAE9C4", 1),
  ];
  if (waterY < BANK_Y) {
    layers.push(layer("0%", waterY, "100%", BANK_Y - waterY, "#31BBCCE0"));
  }
  for (const [x, dy, width] of [[10, 5, 9], [22, 6, 3], [29, 11, 7], [16, 18, 10], [11, 29, 4], [27, 38, 6], [17, 54, 6]]) {
    if (surface + dy < bedY - 4) layers.push(layer(`${x}%`, surface + dy, `${width}%`, 1, "#CBFAFF96"));
  }
  return layers;
}

function markerLayers(labels, bankLabel) {
  const lines = [];
  const tags = [];
  for (const [index, { value, kinds, y, labelY }] of labels.entries()) {
    const row = Math.round(labelY);
    const kind = Object.keys(LINES).find((key) => kinds.includes(key));
    const { color } = LINES[kind];
    const name = kinds.map((key) => key === "bank" ? bankLabel : LINES[key].label).join(" · ");
    const rail = 43 - index;
    const height = kinds.length > 2 ? 36 : 28;
    lines.push(
      layer("0%", y - 1, `${rail}%`, 3, "#0B2E456B"),
      layer("0%", y, `${rail}%`, kind === "water" ? 2 : 1, color),
      layer(`${rail}%`, row, `${45 - rail}%`, 1, color),
    );
    if (row !== y) lines.push(layer(`${rail}%`, Math.min(y, row), "1px", Math.abs(row - y) + 1, color));
    tags.push({
      ...layer("45%", row - height / 2, "53%", height, kind === "water" ? "#07586C" : "#102D3FEF", 6),
      layout: "horizontal", alignItems: "center", paddingStart: "7px", paddingEnd: "7px",
      contents: [
        { type: "text", text: name, size: kinds.length > 1 ? "11px" : "12px", color, wrap: true, flex: 1 },
        { type: "text", text: value.toFixed(2), size: "14px", color: "#FFFFFF", align: "end", weight: "bold", flex: 0 },
      ],
    });
  }
  return [...lines, ...tags];
}

export function buildCanalProfile({ waterLevel, warningLevel, criticalLevel, verticalDatum, context, origin, requireChannel = false }) {
  const { bank, bankLabel } = getCanalBank(context ?? undefined);
  const bed = context?.bedLevel;
  const profile = buildWaterProfile({ waterLevel, bank, bed, warning: warningLevel, critical: criticalLevel });
  if (!profile) return null;

  const markers = new Map(profile.references.map(({ value, kinds }) => [value, kinds]));
  markers.set(waterLevel, ["water", ...(markers.get(waterLevel) ?? [])]);
  const channel = Number.isFinite(bank) && Number.isFinite(bed) && bank > bed;
  if (requireChannel && !channel) return null;
  const { min, max } = profile.scale;
  const fraction = (v) => (v / 2 - min / 2) / (max / 2 - min / 2);
  const values = [...markers.keys()];
  const anchor = channel ? fraction(bank) : 0;
  const above = fraction(Math.max(...values)) - anchor;
  const below = anchor - fraction(Math.min(...values));
  // Use one linear scale, leaving room above the bank for a spill and below for the bed.
  const pixels = Math.min(42 / Math.max(above, Number.EPSILON), 94 / Math.max(below, Number.EPSILON));
  const yAt = (v) => Math.round(channel ? BANK_Y + (anchor - fraction(v)) * pixels : 149 - fraction(v) * 129);
  const labels = layoutWaterProfileLabels(values.map((value) => ({ value, kinds: markers.get(value), y: yAt(value) })),
    { top: 18, bottom: 155, gap: 34 });
  return {
    type: "box", layout: "vertical", backgroundColor: "#12354A",
    contents: [
      {
        type: "box", layout: "horizontal", alignItems: "center", paddingTop: "7px", paddingBottom: "7px",
        paddingStart: "14px", paddingEnd: "14px", backgroundColor: "#10374A",
        contents: [
          { type: "text", text: "หน้าตัดคลองบางบัว", size: "sm", weight: "bold", color: "#FFFFFF", flex: 1 },
          { type: "text", text: waterUnit(verticalDatum), size: "xs", color: "#C9E8E8", align: "end", flex: 0 },
        ],
      },
      ...(channel ? skyline(origin) : []),
      { type: "box", layout: "vertical", height: `${channel ? HEIGHT - BANK_Y : HEIGHT}px`, contents: [] },
      ...(channel ? embankment(yAt(waterLevel), yAt(bed)) : []),
      ...markerLayers(labels, bankLabel),
    ],
  };
}
