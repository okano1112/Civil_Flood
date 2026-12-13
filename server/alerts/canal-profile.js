import { buildWaterProfile, getCanalBank, layoutWaterProfileLabels } from "../../src/lib/waterProfile.js";
import { waterUnit } from "./messages.js";

const PLOT_TOP = 51;
const PLOT_BOTTOM = 172;
const LINES = {
  water: { label: "ระดับน้ำ", color: "#91E9FF" },
  critical: { label: "วิกฤต", color: "#FFA9BE" },
  warning: { label: "เฝ้าระวัง", color: "#FFCB8F" },
  bank: { label: "ตลิ่ง", color: "#C3DECD" },
  bed: { label: "ท้องคลอง", color: "#B0CDD7" },
};

function chartBox(offsetStart, top, extra) {
  return {
    type: "box", layout: "vertical", position: "absolute", offsetStart, offsetTop: `${top}px`, contents: [], ...extra,
  };
}

function rectangle(color, left, top, width, height) {
  return chartBox(left, top, { backgroundColor: color, width, height: `${height}px` });
}

function channelFill(bankY, bedY, waterY) {
  if (bankY === null || bedY === null || bankY >= bedY) return [];
  // Use narrow horizontal bands to suggest the slope without baking any readings into an image.
  const bands = [];
  for (let index = 0; index < 7; index++) {
    const top = Math.round(bankY + (bedY - bankY) * index / 7);
    const bottom = Math.round(bankY + (bedY - bankY) * (index + 1) / 7);
    if (bottom <= top) continue;
    const left = `${8 + index}%`;
    const width = `${36 - index * 2}%`;
    bands.push(rectangle("#193F53", left, top, width, bottom - top));
    const wetTop = Math.max(top, waterY);
    if (wetTop < bottom) bands.push(rectangle("#277C9B", left, wetTop, width, bottom - wetTop));
  }
  if (waterY < bankY) bands.push(rectangle("#277C9B", "8%", waterY, "36%", bankY - waterY));
  return [rectangle("#385653", "5%", bankY, "42%", PLOT_BOTTOM + 3 - bankY), ...bands];
}

export function buildCanalProfile({ waterLevel, warningLevel, criticalLevel, verticalDatum, context }) {
  const { bank, bankLabel } = getCanalBank(context ?? undefined);
  const bed = context?.bedLevel;
  const profile = buildWaterProfile({ waterLevel, bank, bed, warning: warningLevel, critical: criticalLevel });
  if (!profile) return null;

  const { min, max } = profile.scale;
  const yAt = (value) => Math.round(PLOT_BOTTOM - (PLOT_BOTTOM - PLOT_TOP) * ((value / 2 - min / 2) / (max / 2 - min / 2)));
  const markers = new Map(profile.references.map(({ value, kinds }) => [value, kinds]));
  markers.set(waterLevel, ["water", ...(markers.get(waterLevel) ?? [])]);
  const start = [...markers].map(([value, kinds]) => ({ value, kinds, y: yAt(value) }));
  const labels = layoutWaterProfileLabels(start, { top: PLOT_TOP, bottom: PLOT_BOTTOM, gap: 28 });
  const lines = [];
  const callouts = [];

  for (const [index, { value, kinds, y, labelY }] of labels.entries()) {
    const rowY = Math.round(labelY);
    const line = Object.keys(LINES).find((kind) => kinds.includes(kind));
    const { color } = LINES[line];
    const label = kinds.map((kind) => kind === "bank" ? bankLabel : LINES[kind].label).join(" · ");
    const rail = 48 - index;
    lines.push(rectangle(color, "5%", y, `${rail - 5}%`, line === "water" ? 2 : 1));
    if (rowY !== y) lines.push(rectangle(color, `${rail}%`, Math.min(y, rowY), "1px", Math.abs(rowY - y) + 1));
    lines.push(rectangle(color, `${rail}%`, rowY, `${51 - rail}%`, 1));
    callouts.push(chartBox("53%", rowY - 13, {
      layout: "horizontal", alignItems: "center", spacing: "sm", height: "26px", width: "42%",
      contents: [
        { type: "text", text: label, size: "11px", color, wrap: true, flex: 2 },
        { type: "text", text: value.toFixed(2), size: "13px", color: "#FFFFFF", align: "end", weight: "bold", flex: 1 },
      ],
    }));
  }

  return {
    type: "box", layout: "vertical", backgroundColor: "#102B40", height: "195px",
    contents: [
      chartBox("5%", 11, {
        layout: "horizontal", width: "90%", alignItems: "center",
        contents: [
          { type: "text", text: "หน้าตัดคลองบางบัว", size: "md", weight: "bold", color: "#EEFAFF", flex: 3 },
          { type: "text", text: waterUnit(verticalDatum), size: "xs", color: "#C3DEE8", align: "end", flex: 1 },
        ],
      }),
      rectangle("#1C3F55", "5%", 36, "42%", 139),
      ...channelFill(Number.isFinite(bank) ? yAt(bank) : null, Number.isFinite(bed) ? yAt(bed) : null, yAt(waterLevel)),
      ...lines,
      ...callouts,
    ],
  };
}
