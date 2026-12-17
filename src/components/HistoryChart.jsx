import { useEffect, useRef } from "react";
import { init, use as registerChartModules } from "echarts/core";
import { LineChart } from "echarts/charts";
import { AriaComponent, GridComponent, LegendComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { elevationUnit, formatChartTime, formatDate, formatNumber, isNumber } from "@/lib/format";

registerChartModules([LineChart, AriaComponent, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);

export default function HistoryChart({ data, testLevel }) {
  const container = useRef(null);
  const unit = elevationUnit(data);
  const latest = data.points.findLast(({ waterLevel }) => isNumber(waterLevel));
  const description = `กราฟแสดงระดับน้ำคลองย้อนหลัง (${unit}) จุดล่าสุด ${formatDate(latest?.at)} ${formatNumber(latest?.waterLevel)} ${unit}`;

  useEffect(() => {
    const node = container.current;
    const theme = getComputedStyle(node);
    const primary = theme.getPropertyValue("--primary").trim();
    const primarySoft = theme.getPropertyValue("--primary-soft").trim();
    const muted = theme.getPropertyValue("--muted").trim();
    const border = theme.getPropertyValue("--border").trim();
    const chart = init(node, null, { renderer: "svg", locale: "EN" });
    const series = [{
      name: data.aggregated ? "เฉลี่ย" : "ระดับน้ำ",
      type: "line",
      data: data.points.map((point) => [point.at, point.waterLevel]),
      showSymbol: data.points.filter((point) => isNumber(point.waterLevel)).length === 1,
      connectNulls: false,
      lineStyle: { width: 2.5, color: primary },
      itemStyle: { color: primary },
      areaStyle: { color: primarySoft, opacity: 0.7, origin: "start" },
    }];
    for (const [field, name, color] of [["min", "ต่ำสุด", "#286674"], ["max", "สูงสุด", "#675365"]]) {
      if (!data.aggregated || !data.points.some((point) => isNumber(point[field]))) continue;
      series.push({
        name, type: "line", data: data.points.map((point) => [point.at, point[field]]),
        showSymbol: false, connectNulls: false,
        lineStyle: { color, width: 1.4, type: "dashed" }, itemStyle: { color },
      });
    }
    if (isNumber(testLevel)) {
      const color = "#155dc2";
      series.push({
        name: "ค่าทดสอบ", type: "line", data: data.points.map(({ at }) => [at, testLevel]),
        showSymbol: data.points.length === 1, lineStyle: { width: 2, type: "dashed", color }, itemStyle: { color },
      });
    }
    chart.setOption({
      animation: false,
      aria: { enabled: true, label: { description } },
      textStyle: { fontFamily: "Noto Sans Thai Variable, sans-serif", color: muted },
      grid: { left: 56, right: 23, top: data.aggregated ? 52 : 29, bottom: 36 },
      legend: data.aggregated ? { top: 5 } : undefined,
      tooltip: {
        trigger: "axis", confine: true, renderMode: "richText",
        formatter(items) {
          if (!items.length) return "";
          return [formatDate(items[0].value[0]), ...items.map((item) => {
            const value = item.value[1];
            return `${item.seriesName}  ${isNumber(value) ? formatNumber(value, 3) + " " + unit : "ไม่มีข้อมูล"}`;
          })].join("\n");
        },
      },
      xAxis: {
        type: "time", axisLabel: { hideOverlap: true, formatter: (value) => formatChartTime(value, data.hours) },
        axisLine: { lineStyle: { color: border } },
      },
      yAxis: {
        type: "value", scale: true, name: unit, splitNumber: 4,
        splitLine: { lineStyle: { color: border } },
        axisLabel: { formatter: (value) => formatNumber(value, 2) },
      },
      series,
    });
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(node);
    return () => { observer.disconnect(); chart.dispose(); };
  }, [data, description, unit, testLevel]);

  return <div className="history-chart" ref={container} role="img" aria-label={description} />;
}
