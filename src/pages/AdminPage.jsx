import { useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { Download, FlaskConical, History, LogOut, Printer, Send, Users, Waves } from "lucide-react";
import { EmptyState, Loading, PageHeading, Panel } from "@/components/Monitoring";
import { Button } from "@/components/ui/button";
import { HISTORY_RANGES } from "@/config";
import { adminJson, adminResponse, adminUrl, loginSimulation, logoutAdmin, useAdminSession } from "@/data/admin";
import { elevationUnit, formatDate, formatNumber, timestampMs } from "@/lib/format";
import { BroadcastConfirmation, FlexPayload } from "../../simulation-test/SimulationTestPage.jsx";
import "./admin.css";

const roleLabels = { owner: "ผู้ดูแลระบบ", operator: "ผู้ส่ง LINE", viewer: "ผู้ดูรายงาน" };
const sections = [
  { id: "line", label: "ส่ง LINE", icon: Send, roles: ["owner", "operator"] },
  { id: "events", label: "ประวัติส่ง LINE", icon: History },
  { id: "measurements", label: "รายงานข้อมูลตรวจวัด", icon: Waves },
  { id: "members", label: "จัดการบัญชี", icon: Users, roles: ["owner"] },
];
const scenarios = { live: "ข้อมูลตรวจวัดจริง", warning: "เฝ้าระวัง", overflow: "วิกฤต", daily: "รายงานประจำวัน" };
const eventStatuses = {
  accepted: ["LINE รับคำขอแล้ว", "normal"],
  rejected: ["LINE ปฏิเสธคำขอ", "critical"],
  pending: ["รอผลตอบกลับ", "warning"],
  unknown: ["ยังยืนยันผลไม่ได้", "warning"],
  updated: ["บันทึกสิทธิ์แล้ว", "normal"],
  removed: ["ถอนสิทธิ์แล้ว", "neutral"],
};
const signInErrors = {
  denied: "บัญชีนี้ยังไม่ได้รับสิทธิ์ กรุณาติดต่อผู้ดูแล BimClub",
  failed: "เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง",
  expired: "การเข้าสู่ระบบหมดเวลา กรุณาเริ่มใหม่",
};
const emptyFilters = { from: "", to: "", status: "" };
const bangkokDate = new Intl.DateTimeFormat("th-TH-u-ca-gregory-nu-latn", {
  day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok",
});

function useAdminQuery(action, params) {
  return useQuery({
    queryKey: ["admin", action, params],
    queryFn: ({ signal }) => adminJson(adminUrl(action, params), { signal }),
    retry: false,
    gcTime: 0,
  });
}

function RequestNotice({ query, loading }) {
  if (query.isPending) return <EmptyState title={loading} loading />;
  if (query.isError) {
    if (query.error.status === 401) {
      return <EmptyState title="เซสชันหมดอายุ" error><a className="text-link" href="/admin">กลับไปเข้าสู่ระบบ</a></EmptyState>;
    }
    return <EmptyState title="เปิดข้อมูลไม่สำเร็จ" error retry={() => query.refetch()}>{query.error.message}</EmptyState>;
  }
  return null;
}

function ReportActions({ onPrint, onDownload, disabled }) {
  const [working, setWorking] = useState("");
  const [error, setError] = useState("");
  async function run(action, operation) {
    setWorking(action);
    setError("");
    try {
      await operation();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setWorking("");
    }
  }
  return (
    <div className="admin-report-actions">
      <div className="admin-actions">
        <Button onClick={() => run("print", onPrint)} disabled={disabled || Boolean(working)}>
          <Printer size={17} aria-hidden="true" /> {working === "print" ? "กำลังเตรียมรายงาน…" : "พิมพ์ / บันทึก PDF"}
        </Button>
        <Button onClick={() => run("csv", onDownload)} disabled={disabled || Boolean(working)}>
          <Download size={17} aria-hidden="true" /> {working === "csv" ? "กำลังดาวน์โหลด…" : "ดาวน์โหลด CSV"}
        </Button>
      </div>
      {error && <p role="alert" className="admin-error">{error}</p>}
    </div>
  );
}

async function downloadReport(url, name) {
  const response = await adminResponse(url);
  if (!response.headers.get("content-type")?.startsWith("text/csv")) {
    throw new Error("เซิร์ฟเวอร์ไม่ได้ส่งไฟล์ CSV");
  }
  const href = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

function usePrintReport() {
  const [document, setDocument] = useState(null);
  const afterPrint = useRef(null);
  useEffect(() => () => {
    if (afterPrint.current) window.removeEventListener("afterprint", afterPrint.current);
  }, []);

  function print(title, source, children) {
    if (afterPrint.current) window.removeEventListener("afterprint", afterPrint.current);
    const close = () => {
      afterPrint.current = null;
      setDocument(null);
    };
    afterPrint.current = close;
    window.addEventListener("afterprint", close, { once: true });
    flushSync(() => {
      setDocument(
        <main className="admin-print-document">
          <header><p>BimClub · ติดตามระดับน้ำ</p><h1>{title}</h1><p>{source}</p></header>
          {children}
          <footer>จัดทำเมื่อ {formatDate(Date.now())} · เวลาไทย</footer>
        </main>,
      );
    });
    try {
      window.print();
    } catch (error) {
      window.removeEventListener("afterprint", close);
      close();
      throw error;
    }
  }
  return { print, portal: document && createPortal(document, window.document.body) };
}

function LineSection({ broadcastEnabled, standalone }) {
  const [scenario, setScenario] = useState(standalone ? "warning" : "live");
  const queryClient = useQueryClient();
  const preview = useQuery({
    queryKey: ["admin", "preview", scenario, standalone],
    queryFn: ({ signal }) => adminJson(adminUrl("preview", { scenario }), { signal }),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const live = scenario === "live";
  const card = preview.isSuccess && !preview.isFetching && preview.data?.scenario === scenario ? preview.data : null;
  const ready = card?.deliveryConfigured && broadcastEnabled;
  return (
    <Panel title="ส่งการ์ด LINE" className="admin-delivery">
      <div className="admin-card-source">
        <fieldset className="range-options admin-fields">
          <legend className="sr-only">แหล่งข้อมูลการ์ด LINE</legend>
          <button type="button" aria-pressed={live} onClick={() => setScenario("live")}>ค่าจริงจากสถานี</button>
          <button type="button" aria-pressed={!live} onClick={() => setScenario("warning")}>ข้อมูลจำลอง</button>
        </fieldset>
        <Button disabled={preview.isFetching} onClick={() => preview.refetch()}>โหลดตัวอย่างใหม่</Button>
      </div>
      {!live && (
        <fieldset className="range-options admin-fields">
          <legend className="sr-only">สถานการณ์จำลอง</legend>
          {Object.entries(scenarios).filter(([id]) => id !== "live").map(([id, label]) => (
            <button type="button" aria-pressed={scenario === id} onClick={() => setScenario(id)} key={id}>{label}</button>
          ))}
        </fieldset>
      )}
      {preview.isFetching ? <EmptyState title="กำลังเตรียมตัวอย่างการ์ด" loading />
        : preview.isError ? <RequestNotice query={preview} /> : card?.flexMessage && card.previewId ? (
          <div className="admin-line-preview">
            <FlexPayload message={card.flexMessage} label={live ? "ตัวอย่างจากสถานี" : "ตัวอย่างจำลอง"} />
            <section className="admin-delivery-details" aria-label="ตรวจสอบก่อนส่ง">
              <h3>ตรวจสอบก่อนส่ง</h3>
              <dl>
                <div><dt>แหล่งข้อมูล</dt><dd>{live ? `คลองบางบัว · ${card.source === "bma" ? "กทม." : "POPNIX"}` : "ข้อมูลจำลอง มีป้าย [ทดสอบจำลอง]"}</dd></div>
                <div><dt>{live ? "ค่าที่จะส่ง" : "สถานการณ์"}</dt><dd>{card.label}</dd></div>
                <div><dt>ผู้รับ</dt><dd>เพื่อนทั้งหมดของ LINE OA ที่รับข้อความได้</dd></div>
              </dl>
              <p className="panel-note">{live ? "ถ้าค่าสถานีเปลี่ยน ระบบจะหยุดให้ตรวจตัวอย่างใหม่" : "เมื่อยืนยัน เพื่อนจะได้รับการ์ดทดสอบจริง"} การส่งใช้โควตา LINE OA</p>
              {ready ? (
                <BroadcastConfirmation
                  key={card.previewId}
                  scenario={scenario}
                  label={card.label}
                  previewId={card.previewId}
                  operationId={card.operationId}
                  expires={card.expires}
                  endpoint={adminUrl("broadcast")}
                  onAccepted={standalone ? undefined : () => queryClient.invalidateQueries({ queryKey: ["admin", "events"] })}
                />
              ) : <p role="status" className="data-notice">{card.deliveryConfigured
                ? "ผู้ดูแลพักการส่ง Broadcast อยู่" : "ดูตัวอย่างได้เท่านั้น เซิร์ฟเวอร์ยังไม่ได้เปิดส่งการ์ดประเภทนี้"}</p>}
              {standalone
                ? <p className="panel-note">บัญชีนี้ไม่มีประวัติการส่งในฐานข้อมูล กรุณาเก็บเลขคำขอหลังส่ง</p>
                : <Link className="text-link" to="/admin?tab=events">ตรวจประวัติส่ง LINE</Link>}
              {!live && <Link className="text-link" to="/simulation/line">กำหนดค่าทดสอบเองใน LINE API</Link>}
            </section>
          </div>
        ) : <EmptyState error title="ไม่มีตัวอย่างการ์ด" retry={() => preview.refetch()} />}
    </Panel>
  );
}

function EventTable({ events }) {
  return (
    <div className="admin-table-wrap" role="region" aria-label="รายการส่ง LINE และการจัดการสิทธิ์" tabIndex={0}>
      <table className="admin-table">
        <thead><tr><th scope="col">วันเวลา (ไทย)</th><th scope="col">ผู้ดำเนินการ</th><th scope="col">รายการ</th><th scope="col">สถานะ</th><th scope="col">เลขคำขอ LINE</th></tr></thead>
        <tbody>{events.map((event) => {
          const [label, tone] = eventStatuses[event.status] ?? [event.status ?? "ไม่ทราบสถานะ", "neutral"];
          return (
            <tr key={event.id}>
              <td>{formatDate(timestampMs(event.created_at))}</td>
              <td>{event.actor_email ?? "—"}</td>
              <td>
                {event.kind === "setting" ? (
                  <>ตั้งค่า LINE<small>{event.setting_enabled ? "เปิดการส่ง Broadcast" : "ปิดการส่ง Broadcast"}</small></>
                ) : event.member_email ? (
                  <>{event.status === "removed" ? "ถอนสิทธิ์บัญชี" : "ตั้งสิทธิ์บัญชี"}<small>{event.member_email}{event.member_role && ` · ${roleLabels[event.member_role] ?? event.member_role}`}</small></>
                ) : (
                  <>{scenarios[event.scenario] ?? event.scenario ?? "ส่งการ์ด"}
                    <small>{event.kind === "push" ? "Push" : "Broadcast"}{event.scenario !== "live" && " · ทดสอบจำลอง"}</small>
                    {(event.scenario === "live" || event.summary?.startsWith("[ทดสอบจำลอง] BimClub Debug")) && event.summary && <small>{event.summary}</small>}</>
                )}
              </td>
              <td><span className={`status-pill status-${tone}`}>{label}</span>{event.error && <small>{event.error}</small>}</td>
              <td className="admin-request-id">{event.line_request_id ?? "—"}</td>
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}

function reportPeriod(from, to) {
  const label = (value) => bangkokDate.format(new Date(`${value}T00:00:00+07:00`));
  if (from && to) return `ตั้งแต่ ${label(from)} ถึง ${label(to)}`;
  if (from) return `ตั้งแต่ ${label(from)}`;
  if (to) return `ถึง ${label(to)}`;
  return "ทุกวันที่มีบันทึก";
}

function EventsSection() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState("");
  const [selection, setSelection] = useState({ ...emptyFilters, page: 1 });
  const query = useAdminQuery("events", selection);
  const printer = usePrintReport();
  const { page, ...filters } = selection;
  const events = query.data?.events ?? [];
  const ready = query.isSuccess && events.length > 0;
  const appliedFilters = [reportPeriod(filters.from, filters.to), eventStatuses[filters.status]?.[0]].filter(Boolean);
  async function printEvents() {
    const data = await adminJson(adminUrl("events", { ...filters, format: "print" }));
    const summary = [...appliedFilters, `${data.events.length} รายการ`].join(" · ");
    printer.print("ประวัติส่ง LINE", summary, (
      <>
        {data.hasMore && <p>รายงานนี้แสดง 500 รายการล่าสุดตามตัวกรอง เลือกช่วงวันที่สั้นลงเพื่อพิมพ์หรือส่งออกครบทุกแถว</p>}
        <EventTable events={data.events} />
      </>
    ));
  }
  return (
    <Panel title="ประวัติส่ง LINE และการจัดการสิทธิ์">
      <form className="admin-filters" onSubmit={(event) => {
        event.preventDefault();
        setSelection({ from, to, status, page: 1 });
      }}>
        <label>ตั้งแต่วันที่<input type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} /></label>
        <label>ถึงวันที่<input type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} /></label>
        <label>สถานะ
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">ทุกสถานะ</option>
            {Object.entries(eventStatuses).map(([value, [label]]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <Button type="submit" variant="primary">ค้นหา</Button>
      </form>
      <RequestNotice query={query} loading="กำลังโหลดประวัติ" />
      {query.isSuccess && (ready ? (
        <>
          <p className="panel-note">{appliedFilters.join(" · ")} · เวลาไทย</p>
          <ReportActions onPrint={printEvents} onDownload={() => downloadReport(
            adminUrl("events", { ...filters, format: "csv" }), "bimclub-line-history.csv",
          )} />
          <EventTable events={events} />
        </>
      ) : <EmptyState title="ไม่พบรายการตามเงื่อนไข" />)}
      {query.isSuccess && (page > 1 || query.data.hasMore) && (
        <nav className="admin-pager" aria-label="หน้าผลประวัติ">
          <Button disabled={page === 1} onClick={() => setSelection({ ...selection, page: page - 1 })}>หน้าก่อน</Button>
          <span>หน้า {page}</span>
          <Button disabled={!query.data.hasMore} onClick={() => setSelection({ ...selection, page: page + 1 })}>หน้าถัดไป</Button>
        </nav>
      )}
      {printer.portal}
    </Panel>
  );
}

function MeasurementsTable({ report }) {
  const unit = elevationUnit(report);
  const showRange = report.points.some((point) => Number.isFinite(point.min) || Number.isFinite(point.max));
  return (
    <div className="admin-table-wrap" role="region" aria-label="รายการค่าตรวจวัดย้อนหลัง" tabIndex={0}>
      <table className="admin-table">
        <thead><tr><th scope="col">เวลาวัด (ไทย)</th><th scope="col" className="admin-number">ระดับน้ำ {unit && `(${unit})`}</th>
          {showRange && <><th scope="col" className="admin-number">ต่ำสุด</th><th scope="col" className="admin-number">สูงสุด</th></>}
        </tr></thead>
        <tbody>{report.points.map((point) => (
          <tr key={point.measuredAt}>
            <td>{formatDate(timestampMs(point.measuredAt))}</td>
            <td className="admin-number">{formatNumber(point.waterLevel)}</td>
            {showRange && <><td className="admin-number">{formatNumber(point.min)}</td><td className="admin-number">{formatNumber(point.max)}</td></>}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function MeasurementsSection() {
  const [hours, setHours] = useState(24);
  const query = useAdminQuery("measurements", { hours });
  const printer = usePrintReport();
  const report = query.data;
  const source = report?.source === "popnix" ? "POPNIX Flood" : report?.source === "bma" ? "สำนักการระบายน้ำ กทม." : report?.source;
  const range = HISTORY_RANGES.find((item) => item.hours === hours)?.label;
  const summary = report && [
    `สถานี ${report.stationId}`, `ย้อนหลัง ${range}`, source, `${report.points.length} รายการ`,
    report.aggregated && "รวมค่าตามช่วงเวลา", report.dataStatus === "stale" && "ข้อมูลเก่า",
  ].filter(Boolean).join(" · ");
  return (
    <Panel title="รายงานระดับน้ำคลองบางบัว">
      <fieldset className="range-options admin-fields">
        <legend className="sr-only">ช่วงเวลาย้อนหลัง</legend>
        {HISTORY_RANGES.map((item) => (
          <button type="button" key={item.hours} aria-pressed={hours === item.hours} onClick={() => setHours(item.hours)}>{item.label}</button>
        ))}
      </fieldset>
      <RequestNotice query={query} loading="กำลังโหลดค่าตรวจวัด" />
      {query.isSuccess && (report.points.length ? (
        <>
          <p className="panel-note">{summary}</p>
          <ReportActions
            onPrint={() => printer.print("รายงานระดับน้ำคลองบางบัว", summary, <MeasurementsTable report={report} />)}
            onDownload={() => downloadReport(adminUrl("measurements", { hours, format: "csv" }), `bimclub-water-${hours}h.csv`)}
          />
          <MeasurementsTable report={report} />
        </>
      ) : <EmptyState title="ไม่มีค่าตรวจวัดในช่วงที่เลือก" />)}
      {printer.portal}
    </Panel>
  );
}

function RemoveMember({ email, action, busy }) {
  const [open, setOpen] = useState(false);
  async function remove() {
    await action();
    setOpen(false);
  }
  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!busy) setOpen(next); }}>
      <Dialog.Trigger asChild><Button disabled={busy}>ถอนสิทธิ์<span className="sr-only"> {email}</span></Button></Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="admin-dialog-overlay" />
        <Dialog.Content className="admin-dialog">
          <Dialog.Title>ถอนสิทธิ์บัญชีนี้</Dialog.Title>
          <Dialog.Description>บัญชี {email} จะไม่สามารถเข้าหน้าจัดการ BimClub ได้</Dialog.Description>
          <div className="admin-actions">
            <Dialog.Close asChild><Button disabled={busy}>ยกเลิก</Button></Dialog.Close>
            <Button variant="primary" onClick={remove} disabled={busy}>{busy ? "กำลังบันทึก…" : "ยืนยันถอนสิทธิ์"}</Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function MembersSection({ user }) {
  const query = useAdminQuery("members");
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("viewer");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  async function update(member, nextRole) {
    setBusy(true);
    setNotice(null);
    try {
      await adminJson(adminUrl("members"), { method: "POST", data: { email: member, role: nextRole } });
      setNotice({ message: nextRole ? "บันทึกสิทธิ์แล้ว" : "ถอนสิทธิ์แล้ว" });
      void queryClient.invalidateQueries({ queryKey: ["admin", "events"] });
      await query.refetch();
      return true;
    } catch (error) {
      setNotice({ message: error.message, error: true });
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title="จัดการบัญชี">
      <form className="admin-filters" onSubmit={async (event) => {
        event.preventDefault();
        if (await update(email.trim(), role)) setEmail("");
      }}>
        <label>อีเมล Google<input id="bimclub-admin-email" type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} disabled={busy} /></label>
        <label>สิทธิ์
          <select value={role} onChange={(event) => setRole(event.target.value)} disabled={busy}>
            {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <Button type="submit" variant="primary" disabled={busy}>{busy ? "กำลังบันทึก…" : "บันทึกสิทธิ์"}</Button>
      </form>
      {notice && <p className={notice.error ? "admin-error" : "panel-note"} role={notice.error ? "alert" : "status"}>{notice.message}</p>}
      <RequestNotice query={query} loading="กำลังโหลดรายชื่อบัญชี" />
      {query.isSuccess && (
        <div className="admin-table-wrap" role="region" aria-label="บัญชีที่ได้รับสิทธิ์" tabIndex={0}>
          <table className="admin-table">
            <thead><tr><th scope="col">บัญชี</th><th scope="col">สิทธิ์</th><th scope="col">จัดการ</th></tr></thead>
            <tbody>{query.data.members.map((member) => (
              <tr key={member.email}>
                <td>{member.email}</td>
                <td>{roleLabels[member.role] ?? member.role}</td>
                <td>{member.protected || member.email === user.email ? (
                  <span className="small-text">{member.email === user.email ? "บัญชีที่ใช้งานอยู่" : "บัญชีผู้ดูแลหลัก"}</span>
                ) : (
                  <div className="admin-actions">
                    <Button disabled={busy} onClick={() => { setEmail(member.email); setRole(member.role); document.getElementById("bimclub-admin-email")?.focus(); }}>
                      เปลี่ยนสิทธิ์<span className="sr-only"> {member.email}</span>
                    </Button>
                    <RemoveMember email={member.email} busy={busy} action={() => update(member.email, null)} />
                  </div>
                )}</td>
              </tr>
            ))}</tbody>
          </table>
          {!query.data.members.length && <EmptyState title="ยังไม่มีบัญชีในรายการ" />}
        </div>
      )}
    </Panel>
  );
}

function LineSettings() {
  const query = useAdminQuery("settings");
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const settings = query.data;

  async function changeBroadcast() {
    setSaving(true);
    setError("");
    const broadcastEnabled = !settings.broadcastEnabled;
    try {
      await adminJson(adminUrl("settings"), { method: "POST", data: { broadcastEnabled } });
      queryClient.setQueryData(["admin", "settings", undefined], { ...settings, broadcastEnabled });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "session"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "events"] }),
        queryClient.invalidateQueries({ queryKey: ["admin", "settings"] }),
      ]);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel title="ตั้งค่า LINE">
      <RequestNotice query={query} loading="กำลังโหลดการตั้งค่า LINE" />
      {query.isSuccess && (
        <>
          <p className="panel-note" role="status">
            {settings.broadcastEnabled && settings.liveAvailable ? "เปิดส่ง Broadcast อยู่" : settings.broadcastEnabled
              ? "เปิดสิทธิ์ส่งแล้ว แต่การส่งจริงยังไม่พร้อมบนเซิร์ฟเวอร์" : "ปิดการส่ง Broadcast อยู่"}
          </p>
          <p className="panel-note">เมื่อเปิด ผู้มีสิทธิ์ส่ง LINE จะกดยืนยันการ์ดเพื่อส่งถึงเพื่อนของ OA ได้</p>
          <Button onClick={changeBroadcast} disabled={saving || (!settings.broadcastEnabled && !settings.liveAvailable)}>
            {saving ? "กำลังบันทึก…" : settings.broadcastEnabled ? "ปิดส่ง Broadcast" : "เปิดส่ง Broadcast"}
          </Button>
          {error && <p className="admin-error" role="alert">{error}</p>}
        </>
      )}
    </Panel>
  );
}

function PresentationLogin() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const { username, password } = event.currentTarget.elements;
    setBusy(true);
    setMessage("");
    try {
      await loginSimulation(client, username.value, password.value);
      navigate("/admin?tab=line", { replace: true });
    } catch (error) {
      setMessage(error.status === 401 ? "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง กรุณาลองอีกครั้ง"
        : error.status === 429 ? "ลองหลายครั้งเกินไป กรุณารอ 1 นาที" : "เข้าสู่ระบบไม่ได้ กรุณาลองอีกครั้ง");
    } finally {
      password.value = "";
      setBusy(false);
    }
  }

  return (
    <Panel className="admin-sign-in" title="เข้าสู่ระบบผู้ดูแล">
      <p>ส่ง LINE และจำลองน้ำท่วมตามสิทธิ์บัญชี · ใช้งานได้ 2 ชั่วโมง</p>
      <form className="admin-presentation" method="post" onSubmit={submit}>
        <label htmlFor="presentation-user">ชื่อผู้ใช้</label>
        <input name="username" id="presentation-user" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={128} disabled={busy} />
        <label htmlFor="presentation-pass">รหัสผ่าน</label>
        <input type="password" name="password" id="presentation-pass" autoComplete="current-password" required maxLength={256} disabled={busy} />
        {message && <p className="admin-error" role="alert">{message}</p>}
        <Button type="submit" variant="primary" disabled={busy}>{busy ? "กำลังตรวจสอบ…" : "เข้าสู่ระบบ"}</Button>
      </form>
    </Panel>
  );
}

export default function AdminPage() {
  const [params] = useSearchParams();
  const { session, checking, user, simulationSession, presenter } = useAdminSession();
  const hasPassword = simulationSession.isSuccess && simulationSession.data?.configured === true;
  const queryClient = useQueryClient();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const standalone = !user && presenter;
  const canSendLine = standalone && simulationSession.data?.canSendLine === true;
  const sectionList = sections.filter((section) => standalone ? section.id === "line"
    : !section.roles || section.roles.includes(user?.role));
  const activeSection = sectionList.find((section) => section.id === params.get("tab")) ?? sectionList[0];

  async function logout() {
    setLoggingOut(true);
    setLogoutError("");
    try {
      await logoutAdmin(queryClient, { user, presenter });
    } catch (error) {
      setLogoutError(error.message);
    } finally {
      setLoggingOut(false);
    }
  }

  if (checking) return <Loading title="กำลังตรวจสอบสิทธิ์" />;
  return (
    <div className="page-stack admin-page">
      <PageHeading title="จัดการ BimClub" action={(user || presenter) && (
        <Button onClick={logout} disabled={loggingOut}><LogOut size={17} aria-hidden="true" /> ออกจากระบบ</Button>
      )}>
        {user && <span>{user.email} · {roleLabels[user.role]}</span>}
      </PageHeading>
      {logoutError && <p className="admin-error" role="alert">{logoutError}</p>}
      {!user && hasPassword && !presenter && <PresentationLogin />}
      {simulationSession.isError && !user && <RequestNotice query={simulationSession} loading="กำลังตรวจสอบสิทธิ์หน้าจำลอง" />}
      {hasPassword && session.error?.status === 503 ? null : session.isError && [404, 503].includes(session.error.status) ? (
        <Panel className="admin-sign-in" title="ระบบผู้ดูแลยังไม่พร้อม">
          <p role="alert">{session.error.status === 404 ? "เว็บรุ่นนี้ยังไม่มี API สำหรับผู้ดูแล" : session.error.message}</p>
          <Link className="text-link" to="/simulation-test">ดูตัวอย่างการ์ดทดสอบ LINE</Link>
          <Button onClick={() => session.refetch()}>ตรวจอีกครั้ง</Button>
        </Panel>
      ) : <RequestNotice query={session} loading="กำลังตรวจสอบสิทธิ์" />}
      {session.isSuccess && session.data?.googleEnabled !== false && !user && (
        <Panel className="admin-sign-in" title="เข้าสู่ระบบผู้ดูแล">
          <p>ใช้บัญชี Google ที่ได้รับอนุญาตจาก BimClub</p>
          {signInErrors[params.get("auth")] && <p className="admin-error" role="alert">{signInErrors[params.get("auth")]}</p>}
          <form action={adminUrl("login")} method="post"><Button type="submit" variant="primary">เข้าสู่ระบบด้วย Google</Button></form>
        </Panel>
      )}
      {(user || standalone) && (
        <>
          <nav className="admin-tabs" aria-label="หน้าจัดการ BimClub">
            {sectionList.map(({ icon, id, label }) => {
              const Icon = icon;
              return (
                <Link key={id} to={`/admin?tab=${id}`} aria-current={activeSection.id === id ? "page" : undefined}>
                  <Icon size={18} aria-hidden="true" /> {label}
                </Link>
              );
            })}
            <Link to="/simulation"><FlaskConical size={18} aria-hidden="true" /> ระบบสาธิตและ Debug</Link>
          </nav>
          {activeSection.id === "line" && (standalone && !canSendLine ? (
            <Panel title="ส่งการ์ด LINE">
              <p>บัญชีนี้ดูตัวอย่างได้ การส่งจริงต้องใช้บัญชีที่ได้รับสิทธิ์ส่ง LINE</p>
              <Link className="text-link" to="/simulation/line">ดูตัวอย่างการ์ด LINE</Link>
            </Panel>
          ) : <LineSection standalone={standalone} broadcastEnabled={canSendLine || session.data?.broadcastEnabled} />)}
          {activeSection.id === "events" && <EventsSection />}
          {activeSection.id === "measurements" && <MeasurementsSection />}
          {activeSection.id === "members" && <><MembersSection user={user} /><LineSettings /></>}
        </>
      )}
    </div>
  );
}
