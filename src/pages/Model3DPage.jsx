import { cloneElement, isValidElement, useState } from "react";
import { GateLab } from "../simulation/GateLab.jsx";
import { initialInput } from "../simulation/canalRoute.js";
import { useDebug } from "../simulation/DebugContext.js";
import "../simulation/campusFlood3d.css";

export default function Model3DPage() {
  const debug = useDebug();
  const [input, setInput] = useState(() => ({
    ...initialInput(null),
    roadMm: 0,
    animate: false,
  }));

  const sharedCampus = isValidElement(debug?.campus)
    ? debug.campus
    : null;

  return (
    <section className="campus3d-page">
      <header>
        <h1>จำลองน้ำท่วมมหาวิทยาลัยแบบ 3D</h1>
        <p>
          ใช้ระดับพื้น ประตู และผลคำนวณเดียวกับมุมมอง 2.5D
        </p>
      </header>

      {sharedCampus ? (
        cloneElement(sharedCampus, { initialView: "3d" })
      ) : (
        <GateLab
          input={input}
          setInput={setInput}
          initialView="3d"
        />
      )}
    </section>
  );
}
