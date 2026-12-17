# เปิดไฟล์ไหนเมื่อจะแก้ Flood SPU

เริ่มจากหน้าที่ต้องการแก้ ดูว่า route อยู่ใน `src/main.jsx` แล้วเปิดไฟล์ชื่อตรงกับหน้าใน `src/pages/` ไฟล์ใน `src/components/` คือส่วนที่หลายหน้าใช้ร่วมกัน ส่วน `server/` ทำงานฝั่ง backend และ `api/` เป็นจุดเริ่มต้นของ Vercel Functions

| อยากแก้อะไร | เริ่มที่ไฟล์นี้ |
| --- | --- |
| URL หรือเมนู | [main.jsx](../src/main.jsx) · [Layout.jsx](../src/components/Layout.jsx) |
| หน้าและปุ่มของแบบจำลอง | [SimulationPage.jsx](../src/pages/SimulationPage.jsx) · [GateLab.jsx](../src/simulation/GateLab.jsx) · [RouteControls.jsx](../src/simulation/RouteControls.jsx) |
| ค่าคลองเริ่มต้น น้ำบนถนน และลำดับภาพ | [canalRoute.js](../src/simulation/canalRoute.js) · [CanalRoadSection.jsx](../src/simulation/CanalRoadSection.jsx) |
| ระดับจากแปลน สันประตู และการกระจายน้ำบนผัง | [campusSurvey.js](../src/simulation/campusSurvey.js) · [campusFlood.js](../src/simulation/campusFlood.js) · [CampusScene.jsx](../src/simulation/CampusScene.jsx) |
| ช่วงค่าที่บันทึกได้และเซนเซอร์ทดสอบ | [simulation/model.js](../src/simulation/model.js) |
| ปุ่มบันทึก ตารางเปรียบเทียบ และดาวน์โหลด | [simulation/SavedCasesPanel.jsx](../src/simulation/SavedCasesPanel.jsx) |
| อ่านเขียนเคสในเบราว์เซอร์และจัดรูปแบบ CSV | [simulation/savedCases.js](../src/simulation/savedCases.js) |
| สี ระยะ และเลย์เอาต์ | [index.css](../src/index.css) · [หน้าจำลอง](../src/pages/simulation.css) · [หน้าตัดคลองและถนน](../src/simulation/canal-road.css) |
| หน้าภาพรวมข้อมูลจริง | [OverviewPage.jsx](../src/pages/OverviewPage.jsx) · [data/dashboard.js](../src/data/dashboard.js) |
| URL ของผู้ให้ข้อมูลและรหัสสถานี | [data-sources.js](../src/data-sources.js) · [config.js](../src/config.js) |
| URL ของ API วิ่งเข้าไฟล์ไหน | [api-router.js](../server/api-router.js) · [monitoring-api.js](../server/monitoring-api.js) |
| รวมข้อมูลคลอง ฝน และแม่น้ำเป็น Dashboard | [monitoring.js](../server/monitoring.js) |
| เหตุผลที่สลับจาก POPNIX หรือ BMA | [sourceManager.js](../server/services/sourceManager.js) · [validation.js](../server/services/validation.js) |
| แก้ข้อความ LINE และรูปแบบรายงานประจำวัน | [alerts/messages.js](../server/alerts/messages.js) |
| แก้หน้าตาการ์ด LINE สี และสเกลระดับน้ำ | [alerts/flex-message.js](../server/alerts/flex-message.js) · [ภาพคลื่นน้ำ](../public/line/water-wave.png) |
| แก้ปุ่มทดสอบ ค่าจำลอง หรือคำขอ Postman | [SimulationTestPage.jsx](../simulation-test/SimulationTestPage.jsx) · [scenarios.js](../simulation-test/scenarios.js) · [Postman Collection](../simulation-test/Flood-SPU.postman_collection.json) |
| ขั้นตอนตรวจ วันและเวลาส่ง และคิว LINE | [alerts/service.js](../server/alerts/service.js) · [alert-worker.js](../server/alert-worker.js) |
| พยากรณ์ฝนสำหรับรายงาน LINE | [rainForecast.js](../server/providers/rainForecast.js) |
| คอลัมน์ใน Supabase สำหรับกรณีจำลอง | [SQL migration](../supabase/migrations/20261209000000_create_simulation_cases.sql) · [คู่มือ Supabase](SUPABASE_SETUP.md) |

## ลองตามโค้ดหน้าจำลอง

1. [SimulationPage.jsx](../src/pages/SimulationPage.jsx) อ่าน `snapshot.water` จาก `useDashboard()` แล้วส่งให้ `canalSample()` ใน [canalRoute.js](../src/simulation/canalRoute.js) เพื่อคัดลอกระดับน้ำ ตลิ่ง และเวลาวัด `initialInput()` เลือกค่าตั้งต้นจากลิงก์ สถานี หรือตัวอย่างตามลำดับ การแก้ค่ามีผลเฉพาะหน้าจำลอง
2. `canalRoute()` ใช้ส่วนที่น้ำสูงกว่าตลิ่งจำลองความลึกถนน โดยแปลงเซนติเมตรเป็นมิลลิเมตรและจำกัดที่ 1,000 มม. โหมด **กำหนดน้ำบนถนน** ใช้ `roadMm` โดยตรง ส่วน `frame(progress)` ให้ระดับน้ำและลำดับภาพแต่ละช่วง
3. [campusFlood.js](../src/simulation/campusFlood.js) เทียบผิวน้ำบนถนนกับสัน A และ B แล้วคำนวณพื้นที่ที่น้ำเข้าได้ ลองกด **เล่นสาธิต** แล้วเปิด **ตรวจการคำนวณ** เมื่อใช้สันเริ่มต้น ลองเปลี่ยนระดับเทียบตลิ่งเป็น +15, +25 และ +40 ซม. ตามลำดับ ควรเห็นน้ำท่วมเฉพาะถนน ผ่าน A และผ่านทั้งสองประตู [วิธีทดสอบและข้อจำกัด](CAMPUS_FLOOD.md)
4. [SavedCasesPanel.jsx](../src/simulation/SavedCasesPanel.jsx) และ [savedCases.js](../src/simulation/savedCases.js) บันทึกชื่อ ระดับเทียบตลิ่ง (−40 ถึง +40 ซม.) และค่าเซนเซอร์ทดสอบ (0–100 ซม.) ใน `localStorage` และส่งออก CSV ค่าเซนเซอร์แยกจากน้ำบนผัง ค่าสันที่ปรับเองจะไม่ติดไปด้วย

หลังแก้สมการ ช่วงค่า หรือ CSV ให้รัน `npm test` แล้วลองกรณีข้างต้นใน `/simulation` ถ้าเปลี่ยนช่วงค่าที่บันทึกได้ ให้ตรวจข้อกำหนดใน SQL migration และเอกสาร Supabase ด้วย

## เมื่อต้องแก้ข้อมูลจริง

เริ่มที่ DevTools → Network → `/api/dashboard` ดูค่า `water` สำหรับคลอง, `river` สำหรับแม่น้ำ หรือ `rainfall` สำหรับฝน เวลาเจอค่าค้างให้ดู `measuredAt` ควบคู่กับ `dataStatus` แล้วเลือกไล่ตามขั้นตอนด้านล่าง [สัญญา API](API_REFERENCE.md) · [แนวทางบำรุงรักษา](MAINTENANCE.md)

1. `useDashboard()` ขอข้อมูลจาก `/api/dashboard` แล้ว `displayDashboard()` เตรียมค่าที่หน้าเว็บแสดง ถ้าค่าใน JSON ถูกและป้ายที่หน้าจอผิด ให้เริ่มที่ไฟล์นี้ [dashboard.js](../src/data/dashboard.js)
2. `apiRouter()` แยกคำขอไปตาม URL ส่วน `monitoringApi()` ตรวจว่า URL และพารามิเตอร์ใช้ได้ แล้วเรียกฟังก์ชันที่อยู่ในตาราง `routes` ถ้าต้องการรู้ว่า endpoint ไหนเรียกอะไร ให้ค้น URL ในตาราง [api-router.js](../server/api-router.js) · [monitoring-api.js](../server/monitoring-api.js)
3. `getDashboardResult()` อ่านคลอง แม่น้ำ และฝนพร้อมกัน แล้วประกอบผลเป็น JSON หมวดที่อ่านได้ยังแสดงได้แม้อีกหมวดจะมีปัญหา ถ้าค่าฝนหรือแม่น้ำผิดตั้งแต่ใน JSON ให้เริ่มที่ `loadRainfall()` หรือ `loadRiver()` [monitoring.js](../server/monitoring.js)
4. `selectWater()` ลองแหล่งน้ำที่ตั้งไว้ตามลำดับ ถ้าอ่านค่าที่ใช้ได้ไม่ได้จึงไปแหล่งถัดไปหรือใช้ค่าที่เคยอ่านได้ ถ้าสงสัยว่าทำไมสลับแหล่งหรือขึ้นป้ายข้อมูลเก่า ให้ดู `readProvider()` และ `selectWater()` [sourceManager.js](../server/services/sourceManager.js)

## เมื่อต้องแก้ LINE

เริ่มที่ `runCheck()` ซึ่งโหลดสถานะเดิม ตรวจข้อมูลน้ำ อัปเดตคิว แล้วตรวจเวลารอและโควตาก่อนส่ง `applyLineResult()` จัดการผลส่งและรอบลองใหม่ ถ้าต้องดูว่ารอบตรวจเริ่มจากไหน ให้เปิด `runWorker()` ในไฟล์ worker [alerts/service.js](../server/alerts/service.js) · [alert-worker.js](../server/alert-worker.js)

ถ้าจะแก้แค่คำในรายงานประจำวัน ให้เริ่มที่ `formatDailyReport()` ส่วนบรรทัดอธิบายว่าทำไมเข้าเกณฑ์เฝ้าระวังหรือวิกฤตอยู่ใน `formatAlertReason()` ทดสอบดูข้อความได้ที่ `/simulation-test` [alerts/messages.js](../server/alerts/messages.js) · [วิธีตั้งเวลา](LINE_ALERT_SETUP.md)

ถ้าจะแก้หน้าตาการ์ด ให้เริ่มที่ `buildLineFlex()` ส่วน `thresholdGauge()` วาดแถบสีจากค่าน้ำและเกณฑ์ทั้งสอง หน้าเว็บทดสอบและคำขอ Postman ผ่าน `simulation-test/api.js` ซึ่งเรียก `buildLineFlex()` ตัวเดียวกันเพื่อสร้าง JSON ตัวอย่างและข้อความที่จะส่ง การเรียก `createLineSender()` เป็นขั้นตอนที่ส่งผลไปยัง LINE [alerts/flex-message.js](../server/alerts/flex-message.js) · [simulation-test/api.js](../simulation-test/api.js) · [คู่มือทดสอบ](../simulation-test/README.md)

ตรวจเส้นทางหลักด้วย `npm test` หรือรันเฉพาะส่วนด้วย `node --test test/monitoring.test.js`, `node --test test/dashboard-client.test.js` และ `node --test test/alert-service.test.js`
