import { APP_NAME } from "../../src/config.js";
import { buildCanalProfile } from "./canal-profile.js";
import { formatAlertReason, formatAlertTime, formatMetreDistance, waterSourceCredit, waterUnit } from "./messages.js";

const THEMES = {
  daily: { title: "รายงานระดับน้ำและฝนประจำวัน", accent: "#174560", background: "#E8F4FA" },
  outage: { title: "ข้อมูลระดับน้ำขาดช่วง", accent: "#423D58", background: "#F0EDF6" },
};
const LEVEL_THEMES = {
  normal: {
    title: "รายงานระดับน้ำล่าสุด", badge: "ต่ำกว่าเกณฑ์เตือน", accent: "#165E46", background: "#E7F5EE",
    advice: "ค่าที่วัดได้อยู่ต่ำกว่าเกณฑ์เฝ้าระวังของสถานีคลองบางบัว",
  },
  warning: {
    title: "แจ้งเตือนระดับน้ำสูง", badge: "เฝ้าระวัง", accent: "#A84E00", background: "#FCE8D8",
    advice: "ควรติดตามระดับน้ำอย่างต่อเนื่อง",
  },
  critical: {
    title: "แจ้งเตือนสถานะวิกฤต", badge: "วิกฤต", accent: "#9F2535", background: "#FDE9E9",
    advice: "ติดตามประกาศทางการและหลีกเลี่ยงพื้นที่เสี่ยงหากมีน้ำท่วม",
  },
  recovery: {
    title: "ระดับน้ำลดต่ำกว่าเกณฑ์เตือน", badge: "น้ำลด", accent: "#165E46", background: "#E7F5EE",
    advice: "ติดตามระดับน้ำล่าสุดและประกาศในพื้นที่",
  },
};
const SIMULATION_LABEL = "[ทดสอบจำลอง]";

function publicHttpsUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return null;
    return url;
  } catch {
    return null;
  }
}

function flexHero({ simulation, simulationImageUrl, origin, levelTheme, profile, kind }) {
  const customImage = simulation ? publicHttpsUrl(simulationImageUrl) : null;
  if (customImage) {
    return { type: "image", url: customImage.href, size: "full", aspectRatio: "1024:539", aspectMode: "fit" };
  }
  if (levelTheme || simulation) return buildCanalProfile({ ...profile, origin });
  if (kind === "daily") {
    const chart = buildCanalProfile({ ...profile, origin, requireChannel: true });
    if (chart) return chart;
  }
  if (!origin) return null;
  return {
    type: "image", url: `${origin}/line/water-wave.png`, size: "full", aspectRatio: "3:1", aspectMode: "fit", animated: true,
  };
}

function thresholdGauge(waterLevel, warningLevel, criticalLevel) {
  if (![waterLevel, warningLevel, criticalLevel].every(Number.isFinite)) return null;
  const interval = criticalLevel - warningLevel;
  if (!Number.isFinite(interval) || interval <= 0) return null;

  // Use the distance between the two thresholds as one interval on either end of the scale.
  const position = ((waterLevel - warningLevel) / interval + 1) * (100 / 3);
  const marker = `${Math.round(Math.max(2, Math.min(97, position)))}%`;
  return {
    type: "box", layout: "vertical", spacing: "sm",
    contents: [
      { type: "text", text: "ระดับน้ำเทียบเกณฑ์สถานี", size: "sm", weight: "bold", color: "#20394A", wrap: true },
      {
        type: "box", layout: "horizontal", height: "8px", cornerRadius: "4px",
        contents: [
          { type: "box", layout: "vertical", height: "8px", flex: 1, backgroundColor: "#9FD6BE", contents: [] },
          { type: "box", layout: "vertical", height: "8px", flex: 1, backgroundColor: "#F5C66D", contents: [] },
          { type: "box", layout: "vertical", height: "8px", flex: 1, backgroundColor: "#E2989B", contents: [] },
          {
            type: "box", layout: "vertical", position: "absolute", offsetStart: marker, offsetTop: "0px",
            width: "4px", height: "8px", backgroundColor: "#192E40", contents: [],
          },
        ],
      },
      {
        type: "box", layout: "horizontal", spacing: "sm",
        contents: [
          { type: "text", text: `เตือน ${warningLevel.toFixed(2)}`, size: "xs", color: "#536576", wrap: true },
          { type: "text", text: `วิกฤต ${criticalLevel.toFixed(2)}`, size: "xs", color: "#536576", align: "end", wrap: true },
        ],
      },
    ],
  };
}

function criticalMetrics(waterLevel, criticalLevel, unit) {
  if (!Number.isFinite(criticalLevel)) return [];
  const difference = waterLevel - criticalLevel;
  let label = "แตะเกณฑ์วิกฤต";
  if (difference < 0) label = "ต่ำกว่าเกณฑ์วิกฤต";
  if (difference > 0) label = "สูงกว่าเกณฑ์วิกฤต";
  const rows = [["เกณฑ์วิกฤต", `${criticalLevel.toFixed(2)} ${unit}`], [label, formatMetreDistance(difference)]];
  return [
    { type: "separator", color: "#D9E1E8" },
    ...rows.map(([label, value]) => ({
      type: "box", layout: "horizontal", spacing: "sm", alignItems: "center",
      contents: [
        { type: "text", text: label, size: "sm", color: "#475569", wrap: true, flex: 3 },
        { type: "text", text: value, size: "md", color: "#172434", weight: "bold", align: "end", wrap: true, flex: 2 },
      ],
    })),
  ];
}

function levelBody({ theme, waterLevel, criticalLevel, verticalDatum, alertContext, details, simulation, illustrationNote }) {
  const unit = waterUnit(verticalDatum);
  const body = [{ type: "text", text: "สถานีตรวจวัดคลองบางบัว", size: "md", color: "#475569", wrap: true }];
  if (Number.isFinite(waterLevel)) {
    body.push({
      type: "box", layout: "horizontal", alignItems: "center", spacing: "sm",
      contents: [
        { type: "text", text: `${waterLevel.toFixed(2)} ${unit}`, size: "3xl", weight: "bold", color: theme.accent, wrap: true, flex: 1 },
        {
          type: "box", layout: "vertical", flex: 0, cornerRadius: "16px", backgroundColor: theme.background,
          paddingTop: "4px", paddingBottom: "4px", paddingStart: "10px", paddingEnd: "10px",
          contents: [{ type: "text", text: theme.badge, size: "xs", weight: "bold", color: theme.accent, align: "center" }],
        },
      ],
    }, ...criticalMetrics(waterLevel, criticalLevel, unit));
  }
  body.push({
    type: "box", layout: "vertical", paddingAll: "10px", cornerRadius: "10px", backgroundColor: "#EDF2F7",
    contents: [{ type: "text", text: theme.advice, size: "sm", color: "#334155", wrap: true }],
  });

  const notes = [];
  if (illustrationNote) notes.push(illustrationNote);
  if (alertContext && Number.isFinite(alertContext.measuredAt)) {
    notes.push(formatAlertTime(alertContext.measuredAt));
    const reason = formatAlertReason(alertContext);
    if (reason) notes.push(reason);
    notes.push(simulation ? "ที่มา: ข้อมูลจำลองสำหรับทดสอบ" : waterSourceCredit(alertContext.source));
  } else if (details) {
    notes.push(details);
  }
  if (notes.length) body.push({ type: "text", text: notes.join("\n"), size: "xs", color: "#475569", wrap: true });
  return body;
}

export function buildLineFlex({
  message, kind, publicBaseUrl, simulation = false, simulationStageCm, simulationImageUrl,
  waterLevel, warningLevel, criticalLevel, verticalDatum, alertContext,
}) {
  const levelTheme = Object.hasOwn(LEVEL_THEMES, kind) ? LEVEL_THEMES[kind] : null;
  const theme = levelTheme ?? (Object.hasOwn(THEMES, kind) ? THEMES[kind] : THEMES.daily);
  const details = message.trim();
  const summary = details.replace(/\s+/g, " ");
  const prefix = simulation && !summary.startsWith(SIMULATION_LABEL) ? `${SIMULATION_LABEL} ` : "";
  const altText = Array.from(prefix + (summary || `${APP_NAME} · ${theme.title}`)).slice(0, 400).join("");

  const headerColor = levelTheme ? "#FFFFFF" : theme.accent;
  const brand = levelTheme ? APP_NAME : `${APP_NAME} · คลองบางบัว`;
  const header = [{ type: "text", text: brand, size: "sm", weight: "bold", color: headerColor, wrap: true }];
  if (simulation) header.push({ type: "text", text: SIMULATION_LABEL, size: "sm", color: headerColor, wrap: true });
  header.push({ type: "text", text: theme.title, size: "xl", weight: "bold", color: headerColor, wrap: true });

  const origin = publicHttpsUrl(publicBaseUrl)?.origin;
  const hero = flexHero({
    simulation, simulationImageUrl, origin, levelTheme, kind,
    profile: { waterLevel, warningLevel, criticalLevel, verticalDatum, context: alertContext },
  });
  const illustrationNote = hero?.type === "box" ? "รูปทรงคลองเป็นภาพประกอบ" : "ภาพประกอบคลองบางบัว";
  let body;
  if (levelTheme) {
    body = levelBody({
      theme, waterLevel, criticalLevel, verticalDatum, alertContext, details, simulation, illustrationNote: hero && illustrationNote,
    });
  } else {
    body = [];
    if (hero && (simulation || hero.type === "box")) body.push({
      type: "text", text: illustrationNote,
      size: "xs", color: "#536576", wrap: true,
    });
    const gauge = thresholdGauge(waterLevel, warningLevel, criticalLevel);
    if (gauge) body.push(gauge);
    body.push({ type: "text", text: details || theme.title, size: "sm", color: "#20394A", wrap: true });
  }
  const contents = {
    type: "bubble", size: "mega",
    header: {
      type: "box", layout: "vertical", spacing: "xs", paddingAll: "16px",
      backgroundColor: levelTheme ? theme.accent : theme.background, contents: header,
    },
    body: { type: "box", layout: "vertical", spacing: "lg", paddingAll: "16px", contents: body },
  };

  if (hero) contents.hero = hero;
  if (origin) {
    const pageUrl = new URL(simulation ? "/simulation" : "/water", origin);
    if (simulation && Number.isInteger(simulationStageCm)) pageUrl.searchParams.set("stage", simulationStageCm);
    let buttonLabel = levelTheme ? "เปิด Live Dashboard" : "ดูระดับน้ำล่าสุด";
    if (simulation) buttonLabel = "เปิดแบบจำลอง";
    contents.footer = {
      type: "box", layout: "vertical", paddingAll: "12px",
      contents: [{
        type: "button", style: levelTheme ? "primary" : "link", height: "sm", color: levelTheme ? "#008342" : "#174560",
        action: { type: "uri", label: buttonLabel, uri: pageUrl.href },
      }],
    };
  }

  return { type: "flex", altText, contents };
}
