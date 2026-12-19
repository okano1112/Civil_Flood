import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { adminJson, adminUrl } from "../data/admin.js";

const url = adminUrl("simulation-alerts");
const queryKey = ["admin", "simulation-alerts"];

export function useSimulationAlerts(canSend) {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const lock = useRef(false);
  const query = useQuery({
    queryKey, enabled: canSend, gcTime: 0, retry: false,
    queryFn: ({ signal }) => adminJson(url, { signal }),
    refetchOnWindowFocus: !busy,
  });
  const state = canSend && query.isSuccess ? query.data : null;
  // No effect, polling or restoration can trigger an outbound message.
  async function commit(op, sample) {
    if (!state || lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    try {
      const result = await adminJson(url, {
        method: "POST", data: { op, revision: state.revision, sample },
        keepalive: true, signal: AbortSignal.timeout(23_000),
      });
      await client.cancelQueries({ queryKey });
      client.setQueryData(queryKey, result);
      if (op === "apply") {
        setNotice(!result.triggered ? "บันทึกค่าจำลองแล้ว · ไม่มีการข้ามเกณฑ์ขาขึ้น"
          : result.last?.status === "accepted" ? "LINE รับคำขอส่งการ์ดทดสอบแล้ว" + (result.recorded ? "" : " · บันทึกผลไม่ได้")
            : result.error || "ยังยืนยันการส่งไม่ได้ โปรดตรวจสอบก่อนส่งซ้ำ");
      }
    } catch (error) {
      setNotice(error.status ? error.message : "ขาดการเชื่อมต่อ ตรวจผลล่าสุดก่อนส่งซ้ำ");
      await client.invalidateQueries({ queryKey });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { state, busy, loading: canSend && query.isFetching, enabled: !!state?.enabled,
    error: canSend && query.error?.message, notice, commit, reload: query.refetch };
}
