# บำรุงรักษาและส่งต่องาน

## ตรวจเมื่อข้อมูลหายหรือแสดงเก่า

1. เปิด `/api/dashboard` และดู `water.dataStatus`, `measuredAt`, `fetchedAt`, `source` และสถานะฝน/แม่น้ำแยกกัน เทียบเวลาจาก JSON ด้วยเขตเวลา Asia/Bangkok
2. ดู `/api/system/status` ว่าโหมดและสถานะ provider ตรงกับ environment หรือไม่ ใช้ log ตัวอย่าง `provider_failure` และ `failover` หาเหตุผล HTTP status และ measurement age เมื่อได้ HTTP 403 ให้คง cooldown และตรวจสิทธิ์ต้นทาง เมื่อได้ 429 ให้รอ Retry-After
3. ตรวจ upstream ตาม [API reference](API_REFERENCE.md) จากเครื่องที่ได้รับอนุญาตโดยจำกัดจำนวนคำขอ แยกค่าที่วัดนานแล้วออกจากเวลาที่ API ตอบ
4. หาก LINE เงียบ ตรวจสถานะ runner, state file, `ALERT_DRY_RUN`, cooldown และ quota ดู [LINE setup](LINE_ALERT_SETUP.md) ตรวจ scheduler event โดยไม่ต้องเปิดหน้า dashboard
5. ถ้ากราฟไม่ขึ้น ตรวจ station/range และ POPNIX history จาก browser Network ถ้าหน้า refresh โดยตรงได้ 404 ให้ตรวจ SPA rewrite หลีกเลี่ยงการส่ง API กลับเป็น HTML

## สำรองและกู้คืน

- เก็บ `MONITORING_STORE_FILE` พร้อม metadata ของ deployment และสำรองไฟล์ state ของ LINE แบบเข้ารหัสตามนโยบายหน่วยงาน เก็บสำเนาแยกจาก repository เก็บไฟล์ comparison ตามระยะ retention ที่ตกลงกัน
- ก่อนกู้คืนไฟล์ ให้หยุด writer ของไฟล์นั้น ตรวจโครงสร้างเวอร์ชัน และคืน permission 0600 ให้เจ้าของ service จากนั้นเริ่ม service และตรวจสถานะ สำหรับ LINE ให้เริ่มด้วย dry-run และตรวจ dedup/quota ก่อนเปิด live state
- หลังแก้ config ให้รัน `npm run lint`, `npm test` และ `npm run build` ทดสอบ route กับ Preview ที่ได้รับอนุญาต ตรวจ CDN และ usage แล้วเก็บผลไว้พร้อม commit hash

## รายการที่ส่งต่อ

ผู้ดูแลคนถัดไปต้องได้รับสิทธิ์เข้าถึง GitHub และแพลตฟอร์ม deploy, ชื่อ environment variable และตำแหน่ง secret manager, ผู้ติดต่อ BMA/POPNIX และ LINE, ตาราง scheduler และสถานที่เก็บ backup พร้อมชื่อผู้รับผิดชอบ ตรวจสอบรุ่น Node, ความเข้ากันของสถานีและ datum, สถานะการยืนยัน cache, baseline เทสต์ และจุด rollback ในรอบรับมอบ [ภาพรวมระบบ](ARCHITECTURE.md) · [ผลเทสต์](TEST_REPORT.md)
