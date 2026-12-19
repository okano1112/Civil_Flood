import { useEffect, useState } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, Tooltip, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { CAMPUS, MONITORING } from "@/config";
import { OPENSTREETMAP, POPNIX_PAGES } from "@/data-sources";
import { useOverview, useRiver, useRoads } from "@/data/queries";
import { formatDate, formatNumber, isNumber } from "@/lib/format";
import { useSceneClock } from "@/lib/useSceneClock";
import { useDebug } from "@/simulation/DebugContext";
import { debugMapLayer } from "@/simulation/debugMap";
import { Attribution, DataNotice, PageHeading, Panel, QueryState, StationStatus, isStaleReading } from "@/components/Monitoring";

const layers = [
  { value: "water", label: "คลองบางบัว" },
  { value: "river", label: "แม่น้ำ" },
  { value: "roads", label: "ถนน" },
];
const colors = { water: "#1679bc", river: "#008266", roads: "#bd6419" };
const sampleColor = "#711015";

function DebugFocus({ sample }) {
  const map = useMap();
  const lat = sample?.lat ?? CAMPUS.lat;
  const lng = sample?.lng ?? CAMPUS.lng;
  useEffect(() => {
    map.setView([lat, lng], 15, { animate: false });
  }, [map, lat, lng]);
  return null;
}

function DebugMarker({ sample, layer }) {
  return (
    <CircleMarker center={[sample.lat, sample.lng]} radius={10}
      pathOptions={{ fillColor: sampleColor, color: "#fff", weight: 2, fillOpacity: 1 }}>
      <Tooltip permanent direction="bottom" offset={[0, 10]}><strong>จำลอง {sample.label}</strong></Tooltip>
      <Popup>
        <div className="map-popup">
          <strong>{sample.name}</strong>
          <span>ค่าจำลอง {sample.label}</span>
          {layer === "water" && <StationStatus station={sample} />}
          {layer === "roads" ? <span>ใช้หมุดมหาวิทยาลัยเป็นจุดอ้างอิง</span>
            : isNumber(sample.measuredAt) && <span>กำหนดเมื่อ {formatDate(sample.measuredAt)}</span>}
        </div>
      </Popup>
    </CircleMarker>
  );
}

function StationMarker({ station, layer, query, now }) {
  const road = layer === "roads";
  const value = road ? station.depth : station.waterLevel;
  const unit = road ? "ซม." : "ม.รทก.";
  const staleMinutes = layer === "water" ? MONITORING.canalStaleMinutes : road ? 30 : MONITORING.riverStaleMinutes;
  const displayMinutes = layer === "river" ? 120 : 60;
  const hasMeasurement = isNumber(value) && value !== -99 && isNumber(station.measuredAt) && station.measuredAt <= now
    && now - station.measuredAt < displayMinutes * 60_000;
  const prefix = road && station.group === 2 && value === 20 ? "อย่างน้อย " : "";
  const hasSourceOutage = station.level === "off" || station.online === false;
  const stale = hasSourceOutage || isStaleReading(query, station.measuredAt, staleMinutes, now);

  return (
    <CircleMarker
      center={[station.lat, station.lng]}
      radius={7}
      pathOptions={{ fillColor: colors[layer], color: "#fff", weight: 2, fillOpacity: 1 }}
    >
      <Tooltip>{station.name}</Tooltip>
      <Popup>
        <div className="map-popup">
          <strong>{station.name}</strong>
          <span>{hasMeasurement ? `${prefix}${formatNumber(value, road ? 0 : 2)} ${unit}` : "ไม่มีข้อมูลล่าสุด"}</span>
          {hasSourceOutage && <span>สถานีหยุดส่งข้อมูล</span>}
          {layer === "water" && hasMeasurement && <StationStatus station={station} stale={stale} />}
          {hasMeasurement && stale && <span className="status-pill status-warning">ข้อมูลเก่า</span>}
          <span>ตรวจวัดเมื่อ {formatDate(station.measuredAt)}</span>
          {station.agency && <span>หน่วยงาน {station.agency}</span>}
        </div>
      </Popup>
    </CircleMarker>
  );
}

export default function MapPage() {
  const [layer, setLayer] = useState("water");
  const debug = useDebug();
  if (debug) return <StationMap layer={layer} setLayer={setLayer} debug={debug} />;
  return <LiveMap layer={layer} setLayer={setLayer} />;
}

function LiveMap({ layer, setLayer }) {
  const now = useSceneClock();
  const overview = useOverview(layer === "water");
  const river = useRiver(layer === "river");
  const roads = useRoads(layer === "roads");
  let query = overview;
  if (layer === "river") query = river;
  if (layer === "roads") query = roads;
  const points = (query.data?.value.stations ?? []).filter(({ lat, lng }) => lat !== null && lng !== null);
  return <StationMap layer={layer} setLayer={setLayer} points={points} query={query} now={now} />;
}

function StationMap({ layer, setLayer, debug, points = [], query, now }) {
  const { stations, sample } = debugMapLayer(layer, points, debug);
  const canalStations = layer === "water" && sample ? [sample, ...stations] : stations;
  const showSample = isNumber(sample?.lat);
  const campusDepth = layer === "roads" && showSample;

  return (
    <div className="page-stack">
      <PageHeading title={debug ? "แผนที่ค่าจำลอง" : "แผนที่สถานีตรวจวัด"}>
        {debug ? "แสดงเฉพาะค่าที่กำหนดในการจำลองครั้งนี้" : "ตำแหน่งมหาวิทยาลัยและพิกัดจุดตรวจวัดจาก POPNIX"}
      </PageHeading>
      <fieldset className="range-options">
        <legend className="sr-only">ชั้นข้อมูลบนแผนที่</legend>
        {layers.map((option) => (
          <button key={option.value} type="button" aria-pressed={layer === option.value} onClick={() => setLayer(option.value)}>
            {option.label}
          </button>
        ))}
      </fieldset>
      <Panel title={layers.find(({ value }) => value === layer).label}
        action={sample && <span className="body-text" role="status">
          {sample.name} · <strong>จำลอง {sample.label}</strong>{!isNumber(sample.lat) && " · ไม่มีพิกัด"}
        </span>}>
        {!debug && <DataNotice query={query} />}
        <div className="map-layout">
          <MapContainer center={[CAMPUS.lat, CAMPUS.lng]} zoom={15} className="station-map" scrollWheelZoom={false}>
            <TileLayer
              url={OPENSTREETMAP.tileUrl}
              maxZoom={19}
              attribution={`&copy; <a href="${OPENSTREETMAP.attributionUrl}">OpenStreetMap</a> contributors`}
            />
            {debug && <DebugFocus sample={sample} />}
            {!campusDepth && <CircleMarker center={[CAMPUS.lat, CAMPUS.lng]} radius={8} pathOptions={{ color: "#fff", weight: 2, fillColor: "#ac225f", fillOpacity: 1 }}>
              <Tooltip>{CAMPUS.name}</Tooltip>
              <Popup>{CAMPUS.name} · จุดอ้างอิง</Popup>
            </CircleMarker>}
            {stations.map((station) => <StationMarker key={station.id ?? station.code} station={station} layer={layer} query={query} now={now} />)}
            {showSample && <DebugMarker sample={sample} layer={layer} />}
          </MapContainer>
          <div className="map-legend" aria-label="คำอธิบายสัญลักษณ์บนแผนที่">
            {!campusDepth && <span><i style={{ "--legend-color": "#ac225f" }} /> มหาวิทยาลัยศรีปทุม</span>}
            {showSample && <span><i style={{ "--legend-color": sampleColor }} /> {campusDepth ? "น้ำจำลองบนถนน · อ้างอิงหมุด SPU" : "ค่าจำลอง"}</span>}
            {!debug && <span><i style={{ "--legend-color": colors[layer] }} /> จุดตรวจวัด</span>}
            <a className="text-link" href={OPENSTREETMAP.reportUrl} target="_blank" rel="noreferrer">แจ้งปัญหาแผนที่</a>
          </div>
        </div>
        {debug && !sample && <p className="panel-note">ยังไม่มีค่าจำลองสำหรับชั้นนี้</p>}
        {!debug && stations.length === 0 && <QueryState query={query} emptyTitle="ไม่มีจุดตรวจวัดที่มีพิกัดในชั้นนี้" />}
        {layer === "water" && canalStations.length > 0 && (
          <ul className="station-list">
            {canalStations.map((station) => (
              <li key={station.id}>
                <span><strong>{station.name}</strong> · สถานี {station.id}{station === sample && " · ค่าจำลอง"}</span>
                <span>{station.lat.toFixed(5)}, {station.lng.toFixed(5)}</span>
              </li>
            ))}
          </ul>
        )}
        <Attribution source={debug ? "simulation" : undefined} sourceUrl={layer === "river" ? POPNIX_PAGES.chaoPhraya : undefined} extra={layer === "river"} />
      </Panel>
    </div>
  );
}
