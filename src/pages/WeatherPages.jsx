import { ExternalLink, Wind } from "lucide-react";
import { CAMPUS, MONITORING, WINDY_ENABLED } from "@/config";
import { WINDY } from "@/data-sources";
import { nearbyRainfall, useDashboard } from "@/data/dashboard";
import { useDebug } from "@/simulation/DebugContext";
import { formatDate, formatNumber, isNumber } from "@/lib/format";
import { Attribution, EmptyState, LiveDataNotice, PageHeading, Panel, QueryState } from "@/components/Monitoring";

export function RainfallPage() {
  const debug = useDebug();
  const { query, snapshot } = useDashboard();
  const stations = nearbyRainfall(debug ? snapshot?.rainfall?.filter(station => station.simulated) : snapshot?.rainfall, CAMPUS);
  const available = stations.filter(({ dataStatus }) => dataStatus !== "unavailable");
  const observations = available.filter(station => !station.simulated);
  const freshness = available.some(({ dataStatus }) => dataStatus === "fresh")
    ? (stations.every(({ dataStatus }) => dataStatus === "fresh") ? "fresh" : "partial")
    : "stale";
  return (
    <div className="page-stack">
      <PageHeading title="ปริมาณฝน">{debug ? "ฝนสะสมจำลองบริเวณมหาวิทยาลัยศรีปทุม" : "ฝนสะสมจากสถานีตรวจวัดบริเวณมหาวิทยาลัยศรีปทุม"}</PageHeading>
      <Panel title={debug ? "จุดจำลองฝนใกล้ SPU" : `สถานีฝน ${MONITORING.nearbyRainCount} อันดับที่อยู่ใกล้ SPU`}>
        {available.length > 0 && <LiveDataNotice query={query} status={freshness} />}
        {available.length === 0 ? <QueryState query={query} emptyTitle={debug ? "ยังไม่ได้กำหนดค่าฝนจำลอง" : "ไม่มีข้อมูลฝนล่าสุดจากสถานีในบริเวณนี้"} /> : (
          <>
            {observations.length > 0 && <p className="panel-note">เวลาตรวจวัดล่าสุด {formatDate(Math.max(...observations.map(({ measuredAt }) => measuredAt)))} · เวลาไทย</p>}
            {!debug && isNumber(snapshot.lastRainUpdate) && <p className="panel-note">รับข้อมูลสำเร็จล่าสุด {formatDate(snapshot.lastRainUpdate)} · เวลาไทย</p>}
            <div className="table-scroll" tabIndex={0} aria-label="ตารางปริมาณฝน เลื่อนแนวนอนเพื่อดูคอลัมน์เพิ่มเติม">
              <table className="data-table">
                <thead><tr>
                  <th scope="col">สถานี / หน่วยงาน</th><th scope="col">ระยะทาง</th>
                  <th scope="col">1 ชม. (มม.)</th><th scope="col">3 ชม. (มม.)</th><th scope="col">24 ชม. (มม.)</th><th scope="col">{debug ? "กำหนดเมื่อ" : "ตรวจวัดเมื่อ"}</th>
                </tr></thead>
                <tbody>
                  {stations.map((station) => (
                    <tr key={station.code}>
                      <th scope="row"><strong>{station.name}</strong><small>{[station.district, station.agency].filter(Boolean).join(" · ")}</small></th>
                      <td>{formatNumber(station.distance, 1)} กม.</td>
                      {[station.hour1, station.hour3, station.hour24].map((value, index) => (
                        <td key={index}>{isNumber(value) ? formatNumber(value, 1) : "ไม่มีข้อมูล"}</td>
                      ))}
                      <td>
                        {station.simulated && <small>ทดสอบเมื่อ</small>}{formatDate(station.measuredAt)}
                        {station.dataStatus === "stale" && <small className="old-text">ข้อมูลเก่า</small>}
                        {station.dataStatus === "unavailable" && <small>ยังไม่มีข้อมูลฝนล่าสุด</small>}
                        {station.online === false && <small>สถานีหยุดส่งข้อมูล</small>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <Attribution extra source={debug ? "simulation" : snapshot?.rainfallSource ?? "popnix"} />
      </Panel>
    </div>
  );
}

const embedUrl = new URL(WINDY.embedUrl);
embedUrl.search = new URLSearchParams({
  type: "map", location: "coordinates", zoom: "10", overlay: "wind", product: "ecmwf",
  level: "surface", metricWind: "km/h", metricTemp: "°C", lat: CAMPUS.lat, lon: CAMPUS.lng,
  detailLat: CAMPUS.lat, detailLon: CAMPUS.lng, detail: "false", marker: "true",
});
const windyLink = new URL(WINDY.pageUrl);
windyLink.search = `wind,${CAMPUS.lat},${CAMPUS.lng},10`;

export function WindPage() {
  const debug = useDebug();
  if (debug) return (
    <div className="page-stack">
      <PageHeading title="แผนที่ลม"><Wind size={18} aria-hidden="true" /> ระบบสาธิต</PageHeading>
      <Panel><EmptyState title="ยังไม่มีข้อมูลลมจำลอง">หน้าจำลองไม่ดึงพยากรณ์ลมจริง และไม่มีการนำลมมาคำนวณระดับน้ำ</EmptyState></Panel>
    </div>
  );
  return (
    <div className="page-stack">
      <PageHeading title="แผนที่ลม"><Wind size={18} aria-hidden="true" /> ลมระดับพื้นผิว · วิทยาเขตบางเขน · กม./ชม.</PageHeading>
      <Panel title="แผนที่พยากรณ์ลม" action={<a className="text-link" href={windyLink.href} target="_blank" rel="noreferrer">เปิด Windy.com <ExternalLink size={15} /></a>}>
        {WINDY_ENABLED ? (
          <iframe className="windy-frame" src={embedUrl.href} title="Windy.com แผนที่ลมระดับพื้นผิวบริเวณศรีปทุม" loading="lazy" allowFullScreen />
        ) : <EmptyState title="ปิดการแสดงแผนที่ลมในเว็บไซต์นี้">เปิดลิงก์ Windy.com เพื่อดูแผนที่ได้โดยตรง</EmptyState>}
        <p className="attribution">ข้อมูลพยากรณ์และแผนที่จาก <a href={WINDY.pageUrl} target="_blank" rel="noreferrer">Windy.com</a></p>
      </Panel>
    </div>
  );
}
