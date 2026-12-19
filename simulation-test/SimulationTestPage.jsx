import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { FlaskConical } from "lucide-react";
import { PageHeading, Panel, StationStatus } from "@/components/Monitoring";
import { Button } from "@/components/ui/button";
import { BANG_BUA_ART } from "@/config";
import { formatNumber } from "@/lib/format";
import collectionUrl from "./Flood-SPU.postman_collection.json?url";
import { acceptAttempt, beginAttempt, readAttempt } from "./delivery.js";
import { TEST_SCENARIOS } from "./scenarios.js";
import "./simulation-test.css";

const hostedBuild = import.meta.env.PROD;
export const localBroadcast = !hostedBuild && /^(localhost|127(?:\.\d{1,3}){3}|\[::(?:1|ffff:7f[\da-f]{2}:[\da-f]+)\])$/i.test(window.location.hostname);
const productionOrigin = "https://civil-flood.vercel.app";
const hostedBroadcast = hostedBuild && window.location.origin === productionOrigin;
const broadcastAdminPath = "/api/simulation-test?action=broadcast-admin";

async function checkHostedBroadcastAccess() {
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.slice(1));
  const grants = hash.getAll("broadcast-admin");
  if (grants.length) {
    hash.delete("broadcast-admin");
    url.hash = hash.toString();
    window.history.replaceState(window.history.state, "", url);
  }

  if (grants.length > 1 || grants[0] === "") {
    return { authorized: false, error: "ลิงก์ผู้ดูแลไม่สมบูรณ์ กรุณาเปิดลิงก์ใหม่จากหน้าทดสอบในเครื่อง" };
  }

  try {
    const grant = grants[0];
    const response = await fetch(broadcastAdminPath, {
      method: grant ? "POST" : "GET",
      headers: grant ? { "X-BimClub-Admin-Link": grant } : undefined,
      mode: "same-origin",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      const output = await response.json().catch(() => null);
      if (response.status === 403 && grant && output?.adminRequired) {
        return { authorized: false, adminRequired: true, error: "" };
      }
      return {
        authorized: false,
        error: grant
          ? "ใช้ลิงก์ผู้ดูแลนี้ไม่ได้ กรุณาเปิดลิงก์ใหม่จากหน้าทดสอบในเครื่อง"
          : "ตรวจสอบสิทธิ์ส่ง Broadcast ไม่สำเร็จ",
      };
    }
    const output = await response.json();
    return {
      authorized: output?.authorized === true,
      adminRequired: output?.adminRequired === true,
      error: grant && output?.authorized !== true ? "เปิดสิทธิ์ผู้ดูแลไม่สำเร็จ กรุณาเปิดลิงก์ใหม่" : "",
    };
  } catch {
    return { authorized: false, error: "เชื่อมต่อระบบตรวจสอบสิทธิ์ส่ง Broadcast ไม่สำเร็จ" };
  }
}

export function useHostedBroadcastAccess() {
  const request = useRef(null);
  const [access, setAccess] = useState({ checking: hostedBroadcast || localBroadcast, authorized: false, error: "" });
  useEffect(() => {
    if (!hostedBroadcast && !localBroadcast) return undefined;
    let active = true;
    // Keep the exchange pending across React StrictMode's effect replay after removing the fragment.
    request.current ??= checkHostedBroadcastAccess();
    request.current.then((result) => {
      if (active) setAccess({ ...result, checking: false });
    });
    return () => { active = false; };
  }, []);
  return access;
}

function measurement(value, unit, decimals = 0) {
  return Number.isFinite(value) ? `${formatNumber(value, decimals)} ${unit}` : "ไม่มีข้อมูล";
}

function floodStatus(flooded) {
  if (flooded === true) return "มีน้ำท่วมที่จุดวัดสมมติ";
  if (flooded === false) return "จุดวัดสมมติแห้ง";
  return "ไม่ทราบสถานะ";
}

const lineStatusText = {
  accepted: "LINE จำลองรับข้อความ",
  idle: "ไม่มีข้อความแจ้งเตือนใหม่",
  retry: "LINE จำลองตอบผิดพลาด เข้าสถานะรอลองใหม่",
  "no-eligible-observation": "ข้ามการส่งเพราะข้อมูลน้ำใช้ไม่ได้",
};

function TestStep({ step }) {
  return (
    <li className="simulation-test-step">
      <h3>{step.label}</h3>
      <dl className="reading-meta">
        <div><dt>API น้ำจำลอง</dt><dd>HTTP {step.apiStatus} · <code>{step.dataStatus}</code></dd></div>
        <div><dt>ระดับน้ำคลอง</dt><dd>{measurement(step.waterLevel, "ม.", 2)}</dd></div>
        <div>
          <dt>สถานะน้ำ</dt>
          <dd><StationStatus station={step} stale={false} /> <code>{step.waterStatus}</code></dd>
        </div>
        <div><dt>ความสูงของน้ำที่ล้นขอบคลอง</dt><dd>{measurement(step.overflowCm, "ซม.")}</dd></div>
        <div><dt>ความลึกจุดวัดสมมติ SPU</dt><dd>{measurement(step.campusDepthCm, "ซม.")}</dd></div>
        <div><dt>สถานะจุดวัด SPU</dt><dd>{floodStatus(step.flooded)}</dd></div>
        <div>
          <dt>ผล LINE จำลอง</dt>
          <dd>
            {lineStatusText[step.lineStatus] ?? step.lineStatus}
            {" · "}<code>{step.lineStatus}</code>
            {step.lineEvent && <> · <code>{step.lineEvent}</code></>}
          </dd>
        </div>
      </dl>

      <h4>ข้อความ LINE ที่จับได้</h4>
      {step.messages.length === 0
        ? <p className="small-text">ไม่มีข้อความในขั้นนี้</p>
        : step.messages.map((message, index) => <pre key={index}>{message}</pre>)}
    </li>
  );
}

const flexSpacing = { none: 0, xs: 2, sm: 4, md: 8, lg: 12, xl: 16, xxl: 20 };
const flexTextSize = { xxs: 10, xs: 11, sm: 13, md: 14, lg: 16, xl: 20, xxl: 24, "3xl": 29, "4xl": 35, "5xl": 48 };
const flexSide = { start: "flex-start", end: "flex-end" };

function flexLength(value, keywords = flexSpacing) {
  if (typeof value !== "string") return undefined;
  return Object.hasOwn(keywords, value) ? keywords[value] : /^\d+(?:\.\d+)?(?:px|%)$/.test(value) ? value : undefined;
}

function flexGradient(background) {
  if (background?.type !== "linearGradient") return undefined;
  const { angle, startColor, centerColor, centerPosition, endColor } = background;
  const middle = centerColor ? `, ${centerColor} ${centerPosition ?? "50%"}` : "";
  return `linear-gradient(${angle}, ${startColor}${middle}, ${endColor})`;
}

function FlexPart({ part, horizontal = false, spacing, hero = false }) {
  const margin = flexLength(part.margin ?? spacing);
  const style = {
    minWidth: 0,
    marginTop: horizontal ? undefined : margin,
    marginInlineStart: horizontal ? margin : undefined,
    flex: Number.isFinite(part.flex) ? part.flex || "0 0 auto" : horizontal ? 1 : undefined,
  };
  if (part.type === "box") {
    const row = part.layout !== "vertical";
    const padding = flexLength(part.paddingAll);
    return (
      <div style={{
        ...style,
        display: "flex",
        flexDirection: row ? "row" : "column",
        alignItems: flexSide[part.alignItems] ?? part.alignItems,
        justifyContent: flexSide[part.justifyContent] ?? part.justifyContent,
        position: part.position === "absolute" ? "absolute" : "relative",
        insetInlineStart: flexLength(part.offsetStart),
        insetBlockStart: flexLength(part.offsetTop),
        insetBlockEnd: flexLength(part.offsetBottom),
        width: flexLength(part.width),
        height: flexLength(part.height),
        overflow: hero ? "hidden" : undefined,
        borderRadius: flexLength(part.cornerRadius),
        backgroundColor: part.backgroundColor,
        backgroundImage: flexGradient(part.background),
        paddingTop: flexLength(part.paddingTop) ?? padding,
        paddingBottom: flexLength(part.paddingBottom) ?? padding,
        paddingInlineStart: flexLength(part.paddingStart) ?? padding,
        paddingInlineEnd: flexLength(part.paddingEnd) ?? padding,
      }}>
        {part.contents.map((child, index) => (
          <FlexPart key={index} part={child} horizontal={row} spacing={index > 0 ? part.spacing : undefined} />
        ))}
      </div>
    );
  }
  if (part.type === "text") {
    return <div style={{
      ...style,
      color: part.color,
      fontSize: flexLength(part.size, flexTextSize) ?? flexTextSize.md,
      fontWeight: part.weight === "bold" ? 700 : undefined,
      textAlign: part.align,
      whiteSpace: part.wrap ? "pre-wrap" : "nowrap",
      overflowWrap: part.wrap ? "anywhere" : undefined,
      overflow: "hidden",
      textOverflow: "ellipsis",
    }}>{part.text}</div>;
  }
  if (part.type === "separator") {
    return <div aria-hidden="true" style={{
      ...style,
      alignSelf: "stretch",
      backgroundColor: part.color ?? "#E0E0E0",
      width: horizontal ? 1 : undefined,
      height: horizontal ? undefined : 1,
      flex: "none",
    }} />;
  }
  if (part.type === "image" && part.url?.startsWith("https://")) {
    // The production asset may not have been deployed yet when previewing a local build.
    const bundled = [BANG_BUA_ART.panorama, BANG_BUA_ART.logo].find((path) =>
      part.url === productionOrigin + path || part.url === window.location.origin + path);
    return <img
      src={bundled ?? part.url}
      alt={part.url.endsWith(BANG_BUA_ART.logo) ? "โลโก้มหาวิทยาลัยศรีปทุม" : "ภาพประกอบคลองบางบัว"}
      referrerPolicy="no-referrer"
      style={{ ...style, aspectRatio: part.aspectRatio?.replace(":", " / "), objectFit: part.aspectMode === "cover" ? "cover" : "contain" }}
    />;
  }
  if (part.type === "button" && part.action?.type === "uri" && part.action.uri?.startsWith("https://")) {
    const primary = part.style === "primary";
    return <a href={part.action.uri} target="_blank" rel="noreferrer" style={{
      ...style,
      display: "grid",
      placeItems: "center",
      minHeight: part.height === "sm" ? 36 : 44,
      padding: "4px 8px",
      textAlign: "center",
      color: primary ? "#FFFFFF" : part.color,
      backgroundColor: primary ? part.color : undefined,
      borderRadius: 8,
      fontWeight: 700,
    }}>{part.action.label}</a>;
  }
  return null;
}

export function FlexPayload({ message, label = "ตัวอย่างการ์ด Flex Message" }) {
  const bubble = message?.contents;
  if (message?.type !== "flex" || bubble?.type !== "bubble") return null;
  const blocks = [bubble.header, bubble.hero, bubble.body, bubble.footer].filter(Boolean);

  return (
    <>
      <p className="panel-note">{label} · การจัดวางอาจต่างกันเล็กน้อยตามรุ่นของแอป LINE</p>
      <article className="simulation-test-flex-card" aria-label={label} style={{
        maxWidth: bubble.size === "giga" ? 360 : 320,
        backgroundColor: "#FFFFFF",
        color: "#20394A",
        borderRadius: 16,
      }}>
        {blocks.map((block, index) => (
          <FlexPart key={index} part={block} hero={block === bubble.hero} />
        ))}
      </article>
      <details className="simulation-test-raw">
        <summary>JSON ของ Flex Message</summary>
        <pre>{JSON.stringify(message, null, 2)}</pre>
      </details>
    </>
  );
}

function savedFeedback(slot, previewId) {
  try {
    const attempt = readAttempt(localStorage, slot, previewId);
    if (!attempt) return null;
    if (attempt.state === "accepted") return { status: "accepted", historyPending: attempt.historyPending, requestId: attempt.requestId };
    if (attempt.state === "expired") return {
      status: "error", canRetry: false, message: "คำขอก่อนหน้าหมดเวลาแล้ว ตรวจประวัติก่อนเริ่มรายการใหม่",
    };
    return { status: "error", message: "มีคำขอที่ยังไม่ทราบผล ตรวจประวัติหรือใช้คำขอเดิมเพื่อป้องกันการส่งซ้ำ" };
  } catch {
    return { status: "error", canRetry: false, message: "ไม่สามารถเก็บเลขคำขอได้ กรุณาเปิดพื้นที่จัดเก็บของเบราว์เซอร์" };
  }
}

export function BroadcastConfirmation({ scenario, label, endpoint, previewId, operationId, expires, onAccepted, sample, proof, triggerLabel }) {
  const live = scenario === "live";
  const debug = scenario === "debug";
  const single = endpoint === "/api/simulation-test/send-line";
  const [expired, setExpired] = useState(() => Boolean(expires && Date.now() >= expires));
  useEffect(() => {
    if (!expires) return;
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, expires - Date.now()));
    return () => window.clearTimeout(timer);
  }, [expires]);
  const destination = endpoint ?? (hostedBroadcast ? "/api/simulation-test?action=broadcast" : "/api/simulation-test/broadcast");
  const slot = `bimclub:line:${destination}:${scenario}` + (debug ? ":" + previewId : "");
  const [feedback, setFeedback] = useState(() => savedFeedback(slot, previewId));
  const sending = useRef(false);
  const isSending = feedback?.status === "sending";
  const accepted = feedback?.status === "accepted";
  const canReset = !live && (accepted || feedback?.canRetry === false) && !feedback?.historyPending;

  function resetTest() {
    try {
      localStorage.removeItem(slot);
      setFeedback(null);
    } catch {
      setFeedback(savedFeedback(slot, previewId));
    }
  }

  async function confirmBroadcast() {
    if (sending.current || accepted || expired || !previewId || (live && !operationId)) return;
    sending.current = true;
    setFeedback({ status: "sending" });
    try {
      const attempt = beginAttempt(localStorage, slot, previewId, operationId);
      if (attempt.state !== "pending") {
        setFeedback(savedFeedback(slot, previewId));
        return;
      }
      const params = new URLSearchParams({ scenario, format: "flex" });
      if (debug) params.set("sample", sample);
      const response = await fetch(`${destination}${destination.includes("?") ? "&" : "?"}${params}`, {
        method: "POST",
        headers: { "Idempotency-Key": attempt.key, "X-BimClub-Preview": previewId,
          ...(debug && { "X-BimClub-Debug": proof }) },
        mode: "same-origin",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(23_000),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.status !== "accepted") {
        const accessExpired = Boolean(endpoint || hostedBroadcast) && (response.status === 401 || response.status === 403);
        const message = accessExpired && !endpoint
          ? "สิทธิ์ส่ง Broadcast หมดอายุ กรุณาเปิดหน้าส่งบนเว็บจริงจากหน้าทดสอบในเครื่องอีกครั้ง"
          : result?.error || `ยังยืนยันผลการส่งไม่ได้ (HTTP ${response.status})`;
        setFeedback({
          status: "error",
          message: result?.historyPending ? `${message} · บันทึกประวัติไม่ได้ กรุณาตรวจผลก่อนส่งอีกครั้ง` : message,
          canRetry: !accessExpired && result?.retryable !== false,
        });
        return;
      }
      const receipt = { status: "accepted", requestId: result.requestId, historyPending: result.historyPending };
      try {
        acceptAttempt(localStorage, slot, attempt, receipt.historyPending, receipt.requestId);
      } catch {
        receipt.storageError = true;
      }
      setFeedback(receipt);
      onAccepted?.(result);
    } catch {
      setFeedback({ status: "error", message: "ยังยืนยันผลการส่งไม่ได้ ตรวจประวัติหรือใช้คำขอเดิมเท่านั้น" });
    } finally {
      sending.current = false;
    }
  }

  return (
    <div className="simulation-test-broadcast">
      {expired && !accepted && !isSending && <p role="alert" className="data-notice">ข้อมูลหมดอายุแล้ว กรุณาโหลดตัวอย่างใหม่</p>}
      {accepted && <p role="status">LINE รับคำขอนี้แล้ว</p>}
      {feedback?.historyPending && <p role="alert" className="data-notice">ยังบันทึกผลลงประวัติไม่ได้ โปรดเก็บเลขคำขอไว้และงดส่งซ้ำ</p>}
      {feedback?.status === "error" && <p role="alert" className="data-notice">{feedback.message}</p>}
      <Dialog.Root>
        <Dialog.Trigger asChild>
          <Button variant={single ? "secondary" : "primary"} disabled={!previewId || (live && !operationId) || (expired && !accepted)}>
            {accepted ? (single ? "ดูผลการส่งเข้าแชตเดียว" : "ดูผลการส่ง Broadcast")
              : feedback?.status === "error" ? "ตรวจคำขอเดิม" : single ? "ส่งการ์ดทดสอบเข้าแชตเดียว" : (triggerLabel ?? "ส่งการ์ดนี้ถึงเพื่อนทั้งหมด")}
          </Button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="simulation-test-broadcast-overlay" />
          <Dialog.Content
            className="simulation-test-broadcast-dialog"
            onEscapeKeyDown={(event) => { if (sending.current) event.preventDefault(); }}
            onInteractOutside={(event) => { if (sending.current) event.preventDefault(); }}
          >
            <Dialog.Title>{accepted ? "ผลการส่ง LINE" : single ? "ส่งการ์ดทดสอบเข้าแชตเดียว"
              : live ? "ส่งข้อมูลตรวจวัดจริงถึงเพื่อนทั้งหมด" : "ส่งการ์ดทดสอบถึงเพื่อนทั้งหมด"}</Dialog.Title>
            <Dialog.Description>
              {live ? "คลองบางบัว" : "[ทดสอบจำลอง]"} · {label}
              <br />{single ? "ผู้รับคือแชตหรือกลุ่มทดสอบที่ตั้งไว้ในเครื่อง" : "ผู้รับคือเพื่อนทั้งหมดที่รับข้อความได้จาก LINE OA ที่ตั้งไว้"} การส่งใช้โควตาของบัญชี
            </Dialog.Description>
            {isSending && <p role="status">กำลังส่งคำขอไปยัง LINE…</p>}
            {expired && !accepted && !isSending && <p role="alert">ข้อมูลหมดอายุแล้ว ปิดหน้าต่างนี้แล้วโหลดตัวอย่างใหม่</p>}
            {feedback?.status === "error" && <p className="data-notice" role="alert">{feedback.message}</p>}
            {accepted && <p role="status">LINE รับคำขอแล้ว ยังยืนยันผลรายคนไม่ได้{feedback.requestId && <> · เลขคำขอ <code>{feedback.requestId}</code></>}</p>}
            {feedback?.historyPending && <p role="alert">ยังยืนยันการบันทึกประวัติไม่ได้ โปรดเก็บเลขคำขอและงดส่งซ้ำ</p>}
            {feedback?.storageError && <p role="alert">บันทึกผลในเครื่องไม่ได้ กรุณาตรวจประวัติก่อนส่งอีกครั้ง</p>}
            <div className="simulation-test-actions">
              <Dialog.Close asChild><Button disabled={isSending}>{accepted ? "ปิด" : "ยกเลิก"}</Button></Dialog.Close>
              {!expired && !accepted && feedback?.canRetry !== false && <Button variant="primary" disabled={isSending} onClick={confirmBroadcast}>{feedback?.status === "error" ? "ลองส่งคำขอเดิมอีกครั้ง" : "ยืนยันส่ง LINE จริง"}</Button>}
              {canReset && <Dialog.Close asChild><Button onClick={resetTest}>เตรียมทดสอบครั้งใหม่</Button></Dialog.Close>}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

function OpenHostedBroadcastButton() {
  const [isOpening, setIsOpening] = useState(false);
  const [error, setError] = useState("");

  async function openHostedBroadcast() {
    setIsOpening(true);
    setError("");
    try {
      const response = await fetch("/api/simulation-test?action=broadcast-link", {
        method: "POST",
        mode: "same-origin",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      const output = await response.json();
      if (!response.ok) {
        setError(output?.error || "สร้างลิงก์ผู้ดูแลไม่สำเร็จ");
        return;
      }
      const destination = new URL(output.url);
      const fragment = new URLSearchParams(destination.hash.slice(1));
      if (destination.origin !== productionOrigin || destination.pathname !== "/simulation-test" || destination.search
        || destination.username || destination.password || fragment.size !== 1 || !fragment.get("broadcast-admin")) {
        throw new Error("Invalid admin URL");
      }
      window.location.assign(destination.href);
    } catch {
      setError("เปิดลิงก์ผู้ดูแลบนเว็บจริงไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      setIsOpening(false);
    }
  }

  return (
    <div className="simulation-test-broadcast">
      <Button onClick={openHostedBroadcast} disabled={isOpening}>
        {isOpening ? "กำลังเปิดหน้าส่งบนเว็บจริง…" : "เปิดหน้าส่งบนเว็บจริง"}
      </Button>
      {error && <p className="data-notice" role="alert">{error}</p>}
    </div>
  );
}

function LinePreviewPanel({ onPreview, isRunning, preview, access }) {
  const flexMessage = preview?.flexMessage;
  const canBroadcast = !access.checking && !access.adminRequired && (localBroadcast || access.authorized);
  return (
    <Panel title="1. ดูตัวอย่างการ์ด LINE">
      <p className="panel-note">
        เลือกกรณีเพื่อดูตัวอย่างการ์ดจากข้อมูลจำลอง
        {canBroadcast && " เมื่อพร้อมส่งให้เพื่อนทั้งหมด ให้กดปุ่มใต้ตัวอย่าง"}
      </p>
      {access.checking && <p className="panel-note" role="status">กำลังตรวจสอบสิทธิ์ส่ง Broadcast…</p>}
      {access.error && <p className="data-notice" role="alert">{access.error}</p>}
      <div className="simulation-test-actions">
        <Button variant="primary" disabled={isRunning} onClick={() => onPreview("warning", "flex")}>ดูตัวอย่าง Flex · เฝ้าระวัง</Button>
        <Button disabled={isRunning} onClick={() => onPreview("overflow", "flex")}>ดูตัวอย่าง Flex · วิกฤต</Button>
        <Button disabled={isRunning} onClick={() => onPreview("daily", "flex")}>ดูตัวอย่าง Flex · รายงานประจำวัน</Button>
      </div>
      <FlexPayload message={flexMessage} />
      {canBroadcast && flexMessage && (
        <BroadcastConfirmation key={preview.previewId} scenario={preview.scenario} previewId={preview.previewId} label={preview.steps[0].label} />
      )}
      {localBroadcast && canBroadcast && <OpenHostedBroadcastButton />}
    </Panel>
  );
}

function PostmanTools() {
  return (
    <details className="simulation-test-raw">
      <summary>ทดสอบผ่าน Postman</summary>
      <a className="button" href={collectionUrl} download="BimClub.postman_collection.json">ดาวน์โหลด Postman Collection</a>
      <p className="panel-note">
        นำเข้าไฟล์ใน Postman แล้วตั้ง <code>baseUrl</code> เป็น <code>{window.location.origin}</code> เลือกคำขอในกลุ่มดูตัวอย่างแล้วเปิดแท็บ Visualize
        สำหรับคำขอส่งเข้าแชตที่กำหนด ให้กรอกคีย์ <code>{hostedBuild ? "LINE_TEST_API_KEY" : "LINE_ALERT_API_KEY"}</code> ในตัวแปร <code>lineAlertApiKey</code> และกด Send ทีละรายการ
      </p>
      <dl className="reading-meta simulation-test-endpoints">
        <div><dt>ดูตัวอย่าง</dt><dd><code>POST /api/simulation-test?scenario=warning&amp;format=flex</code></dd></div>
        <div><dt>ส่งเข้าแชตที่กำหนด</dt><dd><code>POST /api/simulation-test/send-line?scenario=warning&amp;format=flex</code></dd></div>
      </dl>
    </details>
  );
}

function LiveLineTestPanel() {
  const [feedback, setFeedback] = useState(null);
  const pending = useRef(new Map());
  const sending = useRef(false);
  const isSending = feedback?.status === "sending";

  async function sendTestMessage(scenario) {
    if (sending.current) return;
    sending.current = true;
    setFeedback({ status: "sending" });

    try {
      const params = new URLSearchParams({ scenario, format: "flex" });
      if (!pending.current.has(scenario)) pending.current.set(scenario, crypto.randomUUID());
      const response = await fetch(`/api/simulation-test/send-line?${params}`, {
        method: "POST",
        headers: { "Idempotency-Key": pending.current.get(scenario) },
        mode: "same-origin",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      const output = await response.json().catch(() => null);
      if (!response.ok) {
        const message = typeof output?.error === "string"
          ? output.error : `ยังยืนยันผลการส่ง LINE ไม่ได้ (HTTP ${response.status})`;
        setFeedback({ status: "error", message });
      } else if (output?.status === "accepted" && typeof output.message === "string") {
        pending.current.delete(scenario);
        setFeedback({ status: "accepted", message: output.message, flexMessage: output.flexMessage, requestId: output.requestId });
      } else {
        setFeedback({ status: "error", message: "LINE ตอบกลับในรูปแบบที่ตรวจสอบผลไม่ได้" });
      }
    } catch {
      setFeedback({ status: "error", message: "ยังยืนยันผลการส่งไม่ได้ ตรวจข้อความใน LINE ก่อนลองอีกครั้ง" });
    } finally {
      sending.current = false;
    }
  }

  return (
    <Panel title="2. ทดสอบส่งเข้าแชตเดียว" className="simulation-test-live-line">
      <p className="panel-note">
        ส่งการ์ด <code>[ทดสอบจำลอง]</code> ไปยังแชตหรือกลุ่มที่กำหนดไว้ในระบบ
      </p>
      <div className="simulation-test-actions">
        <Button disabled={isSending} onClick={() => sendTestMessage("warning")}>ส่งเข้าแชตเดียว · เฝ้าระวัง</Button>
        <Button disabled={isSending} onClick={() => sendTestMessage("overflow")}>ส่งเข้าแชตเดียว · วิกฤต</Button>
        <Button disabled={isSending} onClick={() => sendTestMessage("daily")}>ส่งเข้าแชตเดียว · รายงานประจำวัน</Button>
      </div>
      {isSending && <p className="panel-note" role="status">กำลังส่งข้อความไปยัง LINE…</p>}
      {feedback?.status === "error" && <p className="data-notice" role="alert">{feedback.message}</p>}
      {feedback?.status === "accepted" && (
        <>
          <p className="panel-note" role="status">LINE รับคำขอส่งแล้ว ให้ตรวจข้อความในแชตของผู้รับที่ตั้งไว้</p>
          {feedback.requestId && <p className="small-text">หมายเลขคำขอ LINE <code>{feedback.requestId}</code></p>}
          {feedback.flexMessage?.type === "flex"
            ? <FlexPayload message={feedback.flexMessage} label="การ์ด Flex ที่ส่ง" />
            : <pre>{feedback.message}</pre>}
        </>
      )}
    </Panel>
  );
}

export default function SimulationTestPage() {
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const broadcastAccess = useHostedBroadcastAccess();

  async function runTest(scenario, format) {
    if (isRunning) return;
    setIsRunning(true);
    setResult(null);
    setError("");
    try {
      const params = new URLSearchParams({ scenario });
      if (format) params.set("format", format);
      const response = await fetch(`/api/simulation-test?${params}`, {
        method: "POST",
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) {
        setError(`เปิดผลทดสอบไม่ได้ (HTTP ${response.status})`);
        return;
      }
      const output = await response.json();
      const steps = output?.steps;
      if (output?.scenario !== scenario || !Array.isArray(steps) || steps.length === 0
        || steps.some((step) => typeof step?.label !== "string" || !Array.isArray(step.messages))
        || (format === "flex" && output.flexMessage?.type !== "flex")) {
        setError("รูปแบบผลทดสอบจากเซิร์ฟเวอร์ไม่ถูกต้อง");
        return;
      }
      setResult(output);
    } catch {
      setError("โหลดผลทดสอบจากเซิร์ฟเวอร์ไม่สำเร็จ");
    } finally {
      setIsRunning(false);
    }
  }

  function clearResult() {
    setResult(null);
    setError("");
  }

  return (
    <div className="page-stack simulation-test">
      <PageHeading title="ทดสอบระบบจำลอง">API น้ำ → น้ำล้นและน้ำท่วมสมมติ → LINE จำลอง</PageHeading>
      <p className="simulation-banner">
        <FlaskConical size={19} aria-hidden="true" />
        <strong>หน้านี้ใช้ข้อมูลระดับน้ำจำลอง</strong>
      </p>
      {error && <p className="data-notice" role="alert">{error}</p>}
      <LinePreviewPanel onPreview={runTest} isRunning={isRunning} preview={result} access={broadcastAccess} />
      {(hostedBuild || broadcastAccess.adminRequired) && !broadcastAccess.checking && !broadcastAccess.authorized && (
        <Panel title="จัดการประกาศ LINE">
          {broadcastAccess.adminRequired ? (
            <Link className="button" to="/admin">เข้าสู่หน้าจัดการ</Link>
          ) : (
            <>
              <p className="panel-note">ผู้ดูแลสามารถส่งการ์ดจากหน้านี้เมื่อเปิดผ่านลิงก์ส่วนตัว</p>
              <p className="panel-note">หากมีสิทธิ์ส่ง ปุ่มยืนยันจะปรากฏใต้ตัวอย่างการ์ด</p>
            </>
          )}
        </Panel>
      )}
      {!hostedBuild && <LiveLineTestPanel />}
      <Panel title="ทดสอบ API และสถานการณ์น้ำ">
        <div className="simulation-test-actions">
          <Button variant="primary" disabled={isRunning} onClick={() => runTest("all")}>ทดสอบครบทุกขั้น</Button>
          <Button disabled={isRunning || (!result && !error)} onClick={clearResult}>ล้างผลทดสอบ</Button>
        </div>
        <fieldset className="simulation-test-actions simulation-test-scenarios">
          <legend>ทดสอบทีละกรณี</legend>
          {TEST_SCENARIOS.map(({ id, label }) => (
            <Button key={id} disabled={isRunning} onClick={() => runTest(id)}>{label}</Button>
          ))}
        </fieldset>
        <p className="panel-note">ความลึกที่จุดวัด SPU กำหนดแยกจากระดับคลอง เวลาวัดในข้อความเป็นเวลาจำลอง</p>
      </Panel>
      <Panel title="ผลทดสอบ">
        {isRunning && <p className="panel-note" role="status">กำลังทดสอบ…</p>}
        {!isRunning && !error && !result && <p className="panel-note">เลือกการทดสอบเพื่อดูผล</p>}
        {result && (
          <>
            <p className="panel-note" role="status">ผลทดสอบ {result.steps.length} ขั้น</p>
            <ol className="simulation-test-steps" role="list">
              {result.steps.map((step) => <TestStep key={step.id} step={step} />)}
            </ol>
            <details className="simulation-test-raw">
              <summary>ข้อมูลตอบกลับ JSON</summary>
              <pre>{JSON.stringify(result, null, 2)}</pre>
            </details>
          </>
        )}
      </Panel>
      <PostmanTools />
    </div>
  );
}
