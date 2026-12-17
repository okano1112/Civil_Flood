import { useState } from "react";
import { Panel } from "@/components/Monitoring";
import { Button } from "@/components/ui/button";
import { scenarioAt } from "./model.js";
import {
  createSavedCase, formatSavedCasesCsv, readSavedCases, SAVED_CASE_LIMIT, SAVED_CASE_NAME_LIMIT, writeSavedCases,
} from "./savedCases.js";

function loadCases() {
  try {
    return { cases: readSavedCases(), message: "", error: false };
  } catch {
    return { cases: [], message: "เปิดอ่านกรณีที่บันทึกในเบราว์เซอร์ไม่ได้", error: true };
  }
}

export function SavedCasesPanel({ stage, sensor, canSave, onRestore }) {
  const [saved, setSaved] = useState(loadCases);
  const [name, setName] = useState("");
  const { cases, message, error } = saved;
  const atLimit = cases.length >= SAVED_CASE_LIMIT;

  function showMessage(message, error = false) {
    setSaved((previous) => ({ ...previous, message, error }));
  }

  function persist(change, message) {
    try {
      const next = change(readSavedCases());
      writeSavedCases(next);
      setSaved({ cases: next, message, error: false });
      return true;
    } catch {
      showMessage("บันทึกการเปลี่ยนแปลงในเบราว์เซอร์ไม่ได้", true);
      return false;
    }
  }

  function save(event) {
    event.preventDefault();
    if (atLimit || !canSave) return;
    let item;
    try {
      item = createSavedCase({ name, stageCm: stage, sensorCm: sensor });
    } catch (error) {
      showMessage(error instanceof RangeError ? error.message : "สร้างกรณีจำลองไม่ได้", true);
      return;
    }
    if (persist((latest) => [...latest, item], `บันทึก “${item.name}” แล้ว`)) setName("");
  }

  function restore(item) {
    onRestore(item);
    showMessage(`ใช้ค่าจาก “${item.name}” แล้ว`);
  }

  function exportCsv() {
    const blob = new Blob([formatSavedCasesCsv(cases)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "bimclub-simulation-cases.csv";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return (
    <Panel
      title="เปรียบเทียบกรณีจำลอง"
      action={cases.length > 0 && <Button onClick={exportCsv}>ส่งออก CSV</Button>}
    >
      <p className="small-text">บันทึกได้สูงสุด {SAVED_CASE_LIMIT} กรณีในเบราว์เซอร์นี้</p>
      <form className="simulation-save-form" onSubmit={save}>
        <label className="field" htmlFor="simulation-case-name">ชื่อกรณี (ไม่บังคับ)</label>
        <div>
          <input
            id="simulation-case-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="off"
            maxLength={SAVED_CASE_NAME_LIMIT}
            disabled={atLimit || !canSave}
          />
          <Button type="submit" variant="primary" disabled={atLimit || !canSave}>บันทึกค่าปัจจุบัน</Button>
        </div>
      </form>
      {atLimit && <p className="small-text">บันทึกครบ {SAVED_CASE_LIMIT} กรณีแล้ว ลบกรณีเดิมเพื่อเพิ่มกรณีใหม่</p>}
      <p className="simulation-save-status" role="status" data-error={error}>{message}</p>
      {cases.length > 0 && (
        <div className="table-scroll simulation-case-table" tabIndex={0} aria-label="ตารางเปรียบเทียบกรณีจำลอง เลื่อนแนวนอนเพื่อดูคอลัมน์เพิ่มเติม">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">ชื่อกรณี</th>
                <th scope="col">ระดับเทียบขอบ (ซม.)</th>
                <th scope="col">ความลึก SPU (ซม.)</th>
                <th scope="col">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((item) => (
                <tr key={item.id}>
                  <th scope="row">{item.name}</th>
                  <td>{item.stageCm > 0 ? "+" + item.stageCm : item.stageCm}<small>{scenarioAt(item.stageCm).label}</small></td>
                  <td>{item.sensorCm}</td>
                  <td>
                    <div className="simulation-case-actions">
                      <Button onClick={() => restore(item)} aria-label={`ใช้กรณี ${item.name}`}>ใช้กรณี</Button>
                      <Button
                        onClick={() => persist((latest) => latest.filter(({ id }) => id !== item.id), `ลบ “${item.name}” แล้ว`)}
                        aria-label={`ลบกรณี ${item.name}`}
                      >ลบ</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
