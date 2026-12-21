import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";
import "@fontsource-variable/noto-sans-thai";
import "@/index.css";
import { Layout } from "@/components/Layout";
import { EmptyState, Loading, PageHeading } from "@/components/Monitoring";
import { useAdminSession } from "@/data/admin";
import { HistoryPage } from "@/pages/HistoryPage";
import { OverviewPage } from "@/pages/OverviewPage";
import { RiverPage } from "@/pages/RiverPage";
import { WaterPage } from "@/pages/WaterPage";
import { RainfallPage, WindPage } from "@/pages/WeatherPages";
const Model3DPage = lazy(() => import("@/pages/Model3DPage"));

const MapPage = lazy(() => import("@/pages/MapPage"));
const SimulationPage = lazy(() => import("@/pages/SimulationPage"));
const SimulationTestPage = lazy(() => import("../simulation-test/SimulationTestPage.jsx"));
const AdminPage = lazy(() => import("@/pages/AdminPage"));
const client = new QueryClient();

function RequireAdmin({ children }) {
  const { session, simulationSession, checking, canSimulate } = useAdminSession("simulation");
  if (checking) return <Loading title="กำลังตรวจสอบสิทธิ์" />;
  if (canSimulate) return children(!!(simulationSession.data?.canSendLine || session.data?.broadcastEnabled));
  if (session.isError && simulationSession.isError) {
    return (
      <EmptyState error title="ตรวจสอบสิทธิ์ไม่สำเร็จ" retry={() => Promise.all([session.refetch(), simulationSession.refetch()])}>
        <Link className="text-link" to="/admin">เปิดหน้าจัดการระบบ</Link>
      </EmptyState>
    );
  }
  return <Navigate to="/admin" replace />;
}

// The protected workspace mounts the same pages under its own data provider.
const monitoringPages = (
  <>
    <Route index element={<OverviewPage />} />
    <Route path="water" element={<WaterPage />} />
    <Route path="river" element={<RiverPage />} />
    <Route path="map" element={<MapPage />} />
    <Route path="campus-3d" element={<Model3DPage />} />
    <Route path="history" element={<HistoryPage />} />
    <Route path="rainfall" element={<RainfallPage />} />
    <Route path="wind" element={<WindPage />} />
  </>
);

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <Layout>
          <Suspense fallback={<Loading title="กำลังเปิดหน้า" />}>
            <Routes>
              {monitoringPages}
              <Route path="simulation/*" element={<RequireAdmin>{canSend => <SimulationPage pages={monitoringPages} canSend={canSend} />}</RequireAdmin>} />
              <Route path="simulation-test" element={<SimulationTestPage />} />
              <Route path="admin" element={<AdminPage />} />
              <Route path="*" element={<PageHeading title="ไม่พบหน้านี้"><Link className="text-link" to="/">กลับหน้าภาพรวม</Link></PageHeading>} />
            </Routes>
          </Suspense>
        </Layout>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
