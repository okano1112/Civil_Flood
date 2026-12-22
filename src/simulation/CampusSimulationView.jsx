import { lazy, Suspense, useState } from "react";
import { CampusScene } from "./CampusScene.jsx";
import "./campusFlood3d.css";

const CampusFlood3D = lazy(() => import("./CampusFlood3D.jsx"));

export function CampusSimulationView({
  initialView = "2.5d",
  ...props
}) {
  const [view, setView] = useState(
    initialView === "3d" ? "3d" : "2.5d"
  );

  return (
    <div
      className={
        "campus3d-wrapper" +
        (view === "3d" ? " campus3d-active" : "")
      }
    >
      <div
        className="campus3d-switch"
        role="group"
        aria-label="รูปแบบการแสดงผล"
      >
        <button
          type="button"
          aria-pressed={view === "2.5d"}
          onClick={() => setView("2.5d")}
        >
          2.5D
        </button>
        <button
          type="button"
          aria-pressed={view === "3d"}
          onClick={() => setView("3d")}
        >
          3D
        </button>
      </div>

      {view === "3d" ? (
        <Suspense fallback={<p role="status">กำลังเปิดมุมมอง 3D…</p>}>
          <CampusFlood3D {...props} />
        </Suspense>
      ) : (
        <CampusScene {...props} />
      )}
    </div>
  );
}
