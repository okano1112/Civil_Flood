import { useEffect, useRef, useState } from "react";
import { MODEL_3D_URL } from "../config.js";
import {
  createFloodModelViewer,
  fitAlignment,
  LANDMARKS,
} from "../three/campusFloodViewer.js";
import { FOOTPRINTS, PERIMETER } from "./campusPlan.js";

const STORAGE_KEY = "civil-flood:alignment:v1:" + MODEL_3D_URL;

function loadAlignment() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? fitAlignment(JSON.parse(saved)) : null;
  } catch {
    return null;
  }
}

function CalibrationPlan({ current }) {
  return (
    <svg
      className="campus3d-plan"
      viewBox="200 50 1700 1320"
      role="img"
      aria-label="ตำแหน่งจุดอ้างอิง A B และ D"
    >
      <polygon
        points={PERIMETER.map(p => p.join(",")).join(" ")}
        fill="#edf2eb"
        stroke="#75816f"
        strokeWidth="4"
      />

      {Object.entries(FOOTPRINTS).map(([id, points]) => {
        const x = points.reduce((sum, p) => sum + p[0], 0) /
          points.length;
        const y = points.reduce((sum, p) => sum + p[1], 0) /
          points.length;

        return (
          <g key={id}>
            <polygon
              points={points.map(p => p.join(",")).join(" ")}
              fill="#c7ced5"
              stroke="#6b7280"
              strokeWidth="2"
            />
            <text
              x={x}
              y={y}
              textAnchor="middle"
              fontSize="28"
              fill="#111827"
            >
              {id}
            </text>
          </g>
        );
      })}

      {LANDMARKS.map(({ code, site }, index) => (
        <g key={code}>
          <circle
            cx={site.inside[0]}
            cy={site.inside[1]}
            r="15"
            fill={index === current ? "#dc2626" : "#2563eb"}
            stroke="white"
            strokeWidth="4"
          />
          <text
            x={site.inside[0] + 24}
            y={site.inside[1] - 18}
            fontSize="32"
            fontWeight="bold"
            fill="#111827"
          >
            {index + 1} · {code}
          </text>
        </g>
      ))}
    </svg>
  );
}

export default function CampusFlood3D({
  flood,
  paused,
  children,
}) {
  const mountRef = useRef(null);
  const viewerRef = useRef(null);
  const pointerStart = useRef(null);

  const [status, setStatus] = useState("loading");
  const [percent, setPercent] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [alignment, setAlignment] = useState(loadAlignment);
  const [picks, setPicks] = useState(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let viewer;
    let alive = true;

    try {
      viewer = createFloodModelViewer(
        mountRef.current,
        MODEL_3D_URL,
        {
          onProgress: value => {
            if (alive) setPercent(value);
          },
          onLoad: () => {
            if (alive) setStatus("ready");
          },
          onError: () => {
            if (alive) setStatus("error");
          },
        }
      );
      viewerRef.current = viewer;
    } catch (error) {
      console.error(error);
      // แจ้งผลผ่าน microtask หลังสร้าง viewer ไม่สำเร็จ
      queueMicrotask(() => {
        if (alive) setStatus("error");
      });
    }

    return () => {
      alive = false;
      if (viewerRef.current === viewer) viewerRef.current = null;
      viewer?.dispose();
    };
  }, [attempt]);

  useEffect(() => {
    viewerRef.current?.setFrame(flood, paused);
  }, [flood, paused, attempt]);

  useEffect(() => {
    viewerRef.current?.setAlignment(alignment);
  }, [alignment, attempt]);

  function startCalibration() {
    setAlignment(null);
    setPicks([]);
    setMessage("");
    viewerRef.current?.setMarkers([]);

    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ยังจับคู่ในหน้านี้ได้ แม้ browser ไม่อนุญาตให้บันทึก
    }
  }

  function pointerDown(event) {
    pointerStart.current =
      event.isPrimary && event.button === 0
        ? [event.clientX, event.clientY]
        : null;
  }

  function pointerUp(event) {
    const start = pointerStart.current;
    pointerStart.current = null;

    if (
      !start ||
      picks === null ||
      status !== "ready" ||
      !event.isPrimary ||
      event.button !== 0
    ) return;

    // การลากหมุนกล้องไม่นับเป็นการเลือกจุด
    if (
      Math.hypot(
        event.clientX - start[0],
        event.clientY - start[1]
      ) > 6
    ) return;

    const point = viewerRef.current?.pickPoint(
      event.clientX,
      event.clientY
    );

    if (!point) {
      setMessage("คลิกไม่โดนโมเดล กรุณาเลือกบนพื้นถนน");
      return;
    }

    const next = [...picks, point];
    viewerRef.current?.setMarkers(next);
    setMessage("");

    if (next.length < LANDMARKS.length) {
      setPicks(next);
      return;
    }

    try {
      const result = fitAlignment(next);
      setAlignment(result);
      setPicks(null);
      viewerRef.current?.setMarkers([]);

      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        setMessage("จับคู่พิกัดแล้ว และบันทึกไว้ใน browser นี้");
      } catch {
        setMessage(
          "จับคู่แล้ว แต่ browser ไม่ให้บันทึก ต้องจับคู่ใหม่เมื่อเปิดหน้าอีกครั้ง"
        );
      }
    } catch (error) {
      setMessage(error.message);
      setPicks([]);
      viewerRef.current?.setMarkers([]);
    }
  }

  function retry() {
    setStatus("loading");
    setPercent(null);
    setPicks(null);
    setAttempt(value => value + 1);
  }

  return (
    <div className="campus-scene campus3d-root">
      <div className="campus3d-tools">
        <button
          type="button"
          disabled={status !== "ready"}
          onClick={() => viewerRef.current?.resetView()}
        >
          รีเซ็ตมุมมอง
        </button>

        <button
          type="button"
          disabled={status !== "ready"}
          onClick={startCalibration}
        >
          {alignment ? "จับคู่พิกัดใหม่" : "จับคู่แปลนกับโมเดล"}
        </button>

        {picks !== null && (
          <button
            type="button"
            onClick={() => {
              setPicks(null);
              viewerRef.current?.setMarkers([]);
            }}
          >
            ยกเลิกการเลือกจุด
          </button>
        )}
      </div>

      {picks !== null && (
        <div className="campus3d-calibration">
          <div>
            <strong>
              เลือกจุด {picks.length + 1}/3 ·{" "}
              {LANDMARKS[picks.length].code} ·{" "}
              {LANDMARKS[picks.length].name}
            </strong>
            <p>
              ดูจุดสีแดงบนแปลน แล้วคลิกตำแหน่งเดียวกันบนพื้นถนน
              ในโมเดลด้านล่าง ไม่เลือกหลังคาหรือขอบทาง
              ลากปรับมุมกล้องก่อนคลิกได้
            </p>
          </div>
          <CalibrationPlan current={picks.length} />
        </div>
      )}

      <div
        className="campus3d-stage"
        onPointerDownCapture={pointerDown}
        onPointerUpCapture={pointerUp}
        onPointerCancel={() => {
          pointerStart.current = null;
        }}
      >
        <div ref={mountRef} className="campus3d-canvas" />

        {status !== "ready" && (
          <div className="campus3d-overlay" role="status">
            {status === "loading"
              ? "กำลังโหลดโมเดล" +
                (percent === null ? "…" : " " + percent + "%")
              : "โหลดโมเดลไม่ได้ หรืออุปกรณ์ไม่รองรับ WebGL"}
          </div>
        )}
      </div>

      {status === "error" && (
        <button
          type="button"
          className="campus3d-retry"
          onClick={retry}
        >
          ลองโหลดใหม่
        </button>
      )}

      {!alignment && picks === null && status === "ready" && (
        <p className="campus3d-notice">
          กดจับคู่แปลนกับโมเดลก่อน ระบบยังไม่แสดงน้ำ
          เพื่อป้องกันตำแหน่งและระดับน้ำคลาดเคลื่อน
        </p>
      )}

      {alignment && (
        <p className="campus3d-note">
          RMS จุดจับคู่: แนวราบ {alignment.errorXY.toFixed(2)} ม.
          {" · "}แนวดิ่ง {alignment.errorY.toFixed(2)} ม.
          {" "}ค่านี้ไม่ใช่การรับรองความแม่นยำทั้งพื้นที่
        </p>
      )}

      {message && (
        <p className="campus3d-notice" role="status">
          {message}
        </p>
      )}

      <p className="campus3d-note">
        น้ำภายในมหาวิทยาลัยใช้ผลคำนวณเดียวกับ 2.5D
        สีและระลอกเป็นเอฟเฟกต์ภาพ ไม่ใช่ค่าความเร็วการไหล
        หากเปลี่ยนไฟล์ GLB ต้องจับคู่พิกัดใหม่
      </p>

      {children}
    </div>
  );
}
