import { lazy, Suspense, useMemo, useState } from "react";
import { Link, Navigate, Route, Routes, useParams, useSearchParams } from "react-router-dom";
import { Loading, PageHeading } from "@/components/Monitoring";
import { useSceneClock } from "@/lib/useSceneClock";
import { bangBuaBand } from "@/lib/bangBua";
import { useSimulationAlerts } from "@/simulation/useSimulationAlerts";
import { encodeDebugSample } from "../../simulation-test/debug-card.js";
import { DebugContext } from "@/simulation/DebugContext";
import { DebugBar } from "@/simulation/DebugBar";
import { GateLab } from "@/simulation/GateLab";
import { initialInput, withStage } from "@/simulation/canalRoute";
import { simulationSnapshot, siteRain, riverReference, roadResult } from "@/simulation/debugData";
import { SENSOR_RANGE, parseSimulationCm, simulationStartStage } from "@/simulation/model";
import "./simulation.css";
import "./debug.css";

const SensorPage = lazy(() => import("@/simulation/SensorPage"));
const DebugLine = lazy(() => import("@/simulation/DebugLine").then(module => ({ default: module.DebugLine })));

// One provider for the complete private route tree. Unmounting it releases all
// unsaved test values. Public screens keep the original dashboard cache.
export default function SimulationPage({ pages, canSend }) {
  const section = useParams()["*"]?.replace(/\/$/, "") || "";
  const [params] = useSearchParams();
  const now = useSceneClock();
  const alerts = useSimulationAlerts(canSend);
  const [history, setHistory] = useState([]);
  const [startedAt] = useState(Date.now);
  const [samples, setSamples] = useState({});
  const [revision, setRevision] = useState(0);
  const [sensor, setSensor] = useState(() => parseSimulationCm(params.get("sensor"), SENSOR_RANGE) ?? SENSOR_RANGE.initial);
  const [stage, setStage] = useState(() => params.has("stage") ? simulationStartStage(params.get("stage")) : null);
  const initial = useMemo(() => initialInput(null, stage), [stage]);
  const canal = samples.water?.input ?? initial;
  const input = useMemo(() => samples.gates ? { ...canal, ...samples.gates } : canal, [canal, samples.gates]);
  const road = roadResult(input);
  const snapshot = simulationSnapshot(input, samples, startedAt);

  function reset() {
    setSamples({});
    setHistory([]);
    setStage(null);
    setSensor(SENSOR_RANGE.initial);
    setRevision(value => value + 1);
  }

  function applyCanal(next) {
    const explicit = next.source === "test";
    if (explicit && (alerts.busy || alerts.loading)) return;
    const previous = alerts.enabled ? alerts.state.band : samples.water?.band;
    const band = bangBuaBand(next.waterCm, explicit ? previous : "normal");
    const water = { input: { ...next, roadMm: null, animate: true }, band, at: Date.now() };
    const updated = { ...samples, water, gates: undefined };
    setSamples(updated);
    setHistory(old => [...old.slice(-199), { at: water.at, waterLevel: next.waterCm / 100 }]);
    if (explicit && alerts.enabled) {
      const values = simulationSnapshot(water.input, updated, startedAt);
      const sample = encodeDebugSample({ water: values.water, river: values.river,
        rain: siteRain(values)?.hour1, streetDepthMm: roadResult(water.input).depth });
      alerts.commit("apply", sample);
    }
  }

  function apply(key, value, bank) {
    const at = Date.now();
    if (key === "water") {
      applyCanal({ ...input, source: "test", waterCm: Math.round(value * 100), bankCm: Math.round(bank * 100) });
    } else if (key === "river") {
      setSamples(old => ({ ...old, river: { value, bank, at } }));
    } else if (key.startsWith("hour")) {
      setSamples(old => ({ ...old, rainfall: { values: { ...old.rainfall?.values, [key]: value }, at } }));
    } else {
      setSamples(old => ({ ...old, [key]: { mm: value, measuredAt: at } }));
    }
  }

  function clear(key) {
    if (key === "water") { setStage(null); setHistory([]); }
    setSamples(old => {
      const next = { ...old };
      if (key.startsWith("hour")) {
        const values = { ...old.rainfall?.values };
        delete values[key];
        next.rainfall = Object.keys(values).length ? { ...old.rainfall, values } : undefined;
      } else {
        delete next[key];
      }
      if (key === "water") delete next.gates;
      return next;
    });
  }

  function restore({ stageCm, sensorCm }) {
    applyCanal(withStage(input, stageCm, "saved"));
    setSensor(sensorCm);
  }

  function setGates({ roadMm, riseMm, exitRiseMm, front11RiseMm, rear10RiseMm, excluded, animate }) {
    setSamples(old => ({ ...old, gates: { roadMm, riseMm, exitRiseMm, front11RiseMm, rear10RiseMm, excluded, animate } }));
  }

  const campus = <GateLab key={revision} input={input} setInput={setGates} />;
  const dry = { mm: 0, measuredAt: startedAt };
  const debug = {
    dashboard: { query: { isSuccess: true }, snapshot, now }, snapshot, input, samples, history, alerts, canSend, isTest: true,
    riverBank: riverReference(snapshot.river),
    rain: { canal: samples.canalRain ?? dry, river: samples.riverRain ?? dry },
    roadDepthMm: road.depth, road, campus, sensor, setSensor, apply, clear, restore, reset,
  };

  // Consume the original bookmark once so Back cannot imply a preset after reset.
  if (params.has("stage") || params.has("sensor")) {
    const clean = new URLSearchParams(params);
    clean.delete("stage");
    clean.delete("sensor");
    return <Navigate to={{ pathname: "/simulation/" + (section || "campus"), search: clean.toString() }} replace />;
  }
  return (
    <DebugContext.Provider value={debug}>
      <div className="page-stack simulation-page">
        <DebugBar section={section} key={section + revision} />
        <Suspense fallback={<Loading title="กำลังเปิดหน้าทดสอบ" />}>
          <Routes>
            {pages}
            <Route path="campus" element={<>
              <PageHeading title="ผังน้ำท่วม SPU" action={<Link className="text-link" to="/simulation/water">ดูคลองบางบัว</Link>}>
                ถนนพหลโยธินและซอยบางบัว · ค่าทั้งหมดในผังใช้เพื่อสาธิต
              </PageHeading>
              {campus}
              <details className="panel flood-more">
                <summary>วิธีอ่านผังและข้อจำกัด</summary>
                <p className="body-text">สมมติให้น้ำล้นคลอง 1 ซม. ทำให้น้ำบนถนนหน้า A ลึก 1 ซม. สูงสุด 100 ซม. ยังไม่มีข้อมูลยืนยันความสัมพันธ์นี้ หรือหมุดร่วมของคลองกับแปลน</p>
                <p className="body-text">ใช้จุดถนนในแบบแทนสันชั่วคราว เมื่อเทียบจากถนนหน้า A น้ำต้องลึกเกิน 24.8 ซม. ที่ A, 30.2 ซม. ที่ B, 50.3 ซม. ที่ C หน้าอาคาร 11 และ 17.2 ซม. ที่ D หลังอาคาร 10 จึงผ่านได้ สมมติให้ซอยบางบัวมีผิวน้ำเท่าถนนพหลโยธิน ปิด D ได้เมื่อต้องการทดสอบเฉพาะฝั่งถนนใหญ่</p>
                <p className="body-text">ขยายประตูเพื่อดูแนวน้ำบนถนนฝั่งมหาวิทยาลัย เลือกอาคารเพื่อเทียบผิวน้ำด้านนอกกับพื้นชั้น 1 ภาพไม่ได้คำนวณเวลาจริง ปริมาณฝน หรือการระบายน้ำ และใช้ยืนยันน้ำเข้าอาคารไม่ได้</p>
              </details>
            </>} />
            <Route path="sensors" element={<SensorPage key={revision} />} />
            <Route path="line" element={<DebugLine snapshot={snapshot} streetDepthMm={road.depth} />} />
            <Route path="*" element={<Navigate to="/simulation" replace />} />
          </Routes>
        </Suspense>
      </div>
    </DebugContext.Provider>
  );
}
