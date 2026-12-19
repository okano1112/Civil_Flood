import * as Dialog from "@radix-ui/react-dialog";
import { Bell, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WARNING_CM, CRITICAL_CM, RELEASE_CM } from "@/lib/bangBua";

const metres = cm => (cm / 100).toFixed(2);
const status = { normal: "ปกติ", warning: "เฝ้าระวัง", critical: "วิกฤต" };

export function AlertButton({ alerts }) {
  const { state, enabled, busy, loading, commit, error, reload } = alerts;
  const last = state?.last;
  return (
    <div className="simulation-alerts" data-active={enabled}>
      <strong>แจ้งเตือนจากค่าจำลอง · {error ? "ไม่พร้อม" : enabled ? "เปิดอยู่" : state ? "ปิดอยู่" : "กำลังตรวจสอบ"}</strong>
      <p>เฝ้าระวัง {metres(WARNING_CM)} · วิกฤต {metres(CRITICAL_CM)} · ปลดวิกฤตเมื่อเหลือ {metres(RELEASE_CM)} ม.รทก.</p>
      {error ? <><p role="alert">{error}</p><Button onClick={() => reload()}>ตรวจอีกครั้ง</Button></>
        : enabled ? <Button disabled={busy || loading} onClick={() => commit("disable")}><BellOff size={17} /> หยุดส่งเมื่อถึงระดับ</Button>
          : <Dialog.Root>
            <Dialog.Trigger asChild>
              <Button disabled={busy || loading || !state?.available}><Bell size={17} /> เปิดส่งเมื่อถึงระดับ</Button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="admin-dialog-overlay" />
              <Dialog.Content className="admin-dialog">
                <Dialog.Title>เปิดส่ง LINE เมื่อปรับค่าจำลองถึงเกณฑ์?</Dialog.Title>
                <Dialog.Description>
                  เมื่อกดใช้ค่าคลองบางบัว หรือส่งค่าจำลองผ่าน API จนถึงเฝ้าระวังหรือวิกฤตขาขึ้น
                  เพื่อนทั้งหมดของ LINE OA จะได้รับการ์ด [ทดสอบจำลอง] ทันทีและใช้โควตาจริง
                  การเปิดมีผลกับผู้ส่งทุกคนจนกดหยุด แม้ปิดเว็บ ระบบจะรอค่าจำลองครั้งถัดไปเท่านั้น
                </Dialog.Description>
                <div className="admin-actions">
                  <Dialog.Close asChild><Button>ยกเลิก</Button></Dialog.Close>
                  <Dialog.Close asChild><Button variant="primary" onClick={() => commit("enable")}>ยืนยันเปิดส่งจริง</Button></Dialog.Close>
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>}
      {enabled && Number.isInteger(state.canalCm) && <p>ค่าที่ระบบรับล่าสุด {metres(state.canalCm)} ม.รทก. · {status[state.band]}</p>}
      {last && <p>แจ้งเตือนจำลองล่าสุด · {status[last.band]} {metres(last.canalCm)} ม.รทก. · {new Date(last.at).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}
        {" · "}{last.status === "accepted" ? "LINE รับคำขอแล้ว" : last.status === "rejected" ? "LINE ปฏิเสธ" : "ยังไม่ยืนยันผล"}
        {last.requestId && <> · เลขคำขอ {last.requestId}</>}</p>}
    </div>
  );
}
