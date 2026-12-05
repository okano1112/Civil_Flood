import { ExternalLink, Wind } from "lucide-react";
import { CAMPUS, MONITORING, WINDY_ENABLED } from "@/config";
import { WINDY } from "@/data-sources";
import { useRain } from "@/data/queries";
import { distanceKm, formatDate, formatNumber, isNumber } from "@/lib/format";
import { Attribution, DataNotice, EmptyState, PageHeading, Panel, QueryState, isStaleReading } from "@/components/Monitoring";

export function RainfallPage() {
  const query = useRain();
  const stations = (query.data?.value.stations ?? [])
    .filter(({ lat, lng }) => lat !== null && lng !== null)
    .map((station) => ({ ...station, distance: distanceKm(CAMPUS, station) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, MONITORING.nearbyRainCount);
  return (
    <div className="page-stack">
      <PageHeading title="ปริมาณฝน">ฝนสะสมจากสถานีตรวจวัดบริเวณมหาวิทยาลัยศรีปทุม</PageHeading>
      <Panel title={`สถานีฝน ${MONITORING.nearbyRainCount} อันดับที่อยู่ใกล้ SPU`}>
        <DataNotice query={query} minutes={MONITORING.rainStaleMinutes} />
        {stations.length === 0 ? <QueryState query={query} emptyTitle="ไม่มีข้อมูลจากสถานีฝนในบริเวณนี้" /> : (
          <>
            <p className="panel-note">ข้อมูลต้นทางล่าสุด {formatDate(query.data.value.summary.latestAt)} · เวลาไทย</p>
            <div className="table-scroll" tabIndex={0} aria-label="ตารางปริมาณฝน เลื่อนแนวนอนเพื่อดูคอลัมน์เพิ่มเติม">
              <table className="data-table">
                <thead><tr>
                  <th scope="col">สถานี / หน่วยงาน</th><th scope="col">ระยะทาง</th>
                  <th scope="col">1 ชม. (มม.)</th><th scope="col">3 ชม. (มม.)</th><th scope="col">24 ชม. (มม.)</th><th scope="col">ตรวจวัดเมื่อ</th>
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
                        {formatDate(station.measuredAt)}
                        {isStaleReading(query, station.measuredAt, MONITORING.rainStaleMinutes) && <small className="old-text">ข้อมูลเก่า</small>}
                        {station.online === false && <small>สถานีหยุดส่งข้อมูล</small>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <Attribution extra />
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
