import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { EmptyState, PageHeading, Panel } from "@/components/Monitoring";
import { Button } from "@/components/ui/button";
import { adminJson, adminUrl, useAdminSession } from "@/data/admin";
import { AlertButton } from "./AlertButton";
import { useDebug } from "./DebugContext";
import { siteRain } from "./debugData";
import { buildDebugCard, encodeDebugSample } from "../../simulation-test/debug-card.js";
import {
  BroadcastConfirmation, FlexPayload, localBroadcast, useHostedBroadcastAccess,
} from "../../simulation-test/SimulationTestPage";
import "@/pages/admin.css";

function DebugDelivery({ sample, card, admin, broadcastEnabled }) {
  const client = useQueryClient();
  const props = { scenario: "debug", sample, label: card.label, previewId: card.previewId, proof: card.proof, expires: card.expires };
  const broadcast = card.deliveryConfigured && (!admin || broadcastEnabled);
  if (!card.proof || (!broadcast && !card.pushConfigured)) {
    return <p role="status" className="data-notice">{card.deliveryConfigured
      ? "ผู้ดูแลพักการส่ง Broadcast อยู่" : "ดูตัวอย่างได้เท่านั้น เซิร์ฟเวอร์ยังไม่ได้เปิดส่งการ์ดทดสอบ"}</p>;
  }
  return (
    <>
      <p className="panel-note">เมื่อกดยืนยัน ผู้รับจะได้รับข้อความจริงพร้อมป้าย [ทดสอบจำลอง] และใช้โควตา LINE OA</p>
      {card.pushConfigured && <BroadcastConfirmation {...props} endpoint="/api/simulation-test/send-line" />}
      {broadcast && <BroadcastConfirmation {...props} triggerLabel="ส่งค่าจำลองตอนนี้" endpoint={admin ? adminUrl("broadcast") : undefined}
        onAccepted={() => client.invalidateQueries({ queryKey: ["admin", "events"] })} />}
    </>
  );
}

export function DebugLine({ snapshot, streetDepthMm }) {
  const { alerts, canSend } = useDebug();
  const { user, session, checking, simulationSession, presenter } = useAdminSession();
  const access = useHostedBroadcastAccess();
  const admin = ["owner", "operator"].includes(user?.role);
  // The local tool also supports a separately configured single-chat test.
  const standalone = !user && presenter && simulationSession.data?.canSendLine === true && !localBroadcast;
  const adminEndpoint = admin || standalone;
  const authorized = adminEndpoint || (!access.checking && !access.error && !access.adminRequired && (localBroadcast || access.authorized));
  const rain = siteRain(snapshot, "hour1");
  const sample = encodeDebugSample({ water: snapshot?.water, river: snapshot?.river, rain: rain?.hour1, streetDepthMm });
  // A presenter always has a preview. Only separately authorized senders can
  // prepare a signed card for the separate manual action.
  const localCard = buildDebugCard(sample, window.location.origin);
  const preview = useQuery({
    queryKey: ["admin", "debug-preview", admin, standalone, sample],
    enabled: !checking && authorized && !!localCard,
    queryFn: ({ signal }) => {
      if (adminEndpoint) return adminJson(adminUrl("preview", { scenario: "debug", sample }), { signal });
      const params = new URLSearchParams({ scenario: "debug", format: "flex", sample });
      return adminJson("/api/simulation-test?" + params, { method: "POST", signal });
    },
    retry: false, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  const ready = !checking && authorized && preview.isSuccess && !preview.isFetching
    && preview.data?.scenario === "debug" && preview.data?.previewId && preview.data?.flexMessage;
  const card = ready ? preview.data : localCard;
  return (
    <div className="page-stack simulation-test">
      <PageHeading title="ส่ง LINE จากค่าจำลอง">ทุกการ์ดมีป้าย [ทดสอบจำลอง] และส่งถึงเพื่อน LINE OA จริง</PageHeading>
      <Panel title="การ์ดทดสอบ LINE" action={authorized && localCard && (
        <Button disabled={checking || preview.isFetching} onClick={() => preview.refetch()}>
          <RefreshCw size={16} /> โหลดตัวอย่างใหม่
        </Button>
      )}>
        {card ? (
          <div className="admin-line-preview">
            <FlexPayload message={card.flexMessage} label="ตัวอย่างการ์ดทดสอบ" />
            <section className="admin-delivery-details" aria-label="ตรวจสอบก่อนส่ง">
              <h3>ตรวจสอบก่อนส่ง</h3>
              <dl>
                <div><dt>แหล่งข้อมูล</dt><dd>ค่าจำลองเท่านั้น · ความลึกบนถนนเมื่อจบการจำลอง</dd></div>
                <div><dt>ค่าบนการ์ด</dt><dd>{card.label}</dd></div>
              </dl>
              {canSend && <AlertButton alerts={alerts} />}
              {checking || (!adminEndpoint && access.checking) || preview.isFetching ? <p role="status">กำลังตรวจสอบสิทธิ์และตัวอย่างการ์ด…</p>
                : !authorized ? <p className="data-notice" role="status">{access.error || "สิทธิ์นี้ดูตัวอย่างได้เท่านั้น การส่งจริงต้องมีสิทธิ์ส่ง LINE แยกต่างหาก"}</p>
                : !ready ? <p className="data-notice" role="alert">ยังเตรียมการส่งไม่ได้ กรุณาโหลดตัวอย่างใหม่</p>
                : <DebugDelivery key={card.previewId + ":" + card.expires} sample={sample} card={card}
                  admin={adminEndpoint} broadcastEnabled={standalone || session.data?.broadcastEnabled} />}
              {admin ? <Link className="text-link" to="/admin?tab=events">ตรวจประวัติส่ง LINE</Link>
                : <Link className="text-link" to="/admin?tab=line">ไปหน้าส่งค่าตรวจวัดจริง</Link>}
            </section>
          </div>
        ) : <EmptyState title="ยังสร้างการ์ดไม่ได้">ตรวจค่าระดับน้ำและฝน แล้วลองใหม่</EmptyState>}
      </Panel>
    </div>
  );
}
