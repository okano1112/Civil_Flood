# เปิดไฟล์ไหนเมื่อจะแก้ Flood SPU

เริ่มจากหน้าที่ต้องการแก้ ดูว่า route อยู่ใน `src/main.jsx` แล้วเปิดไฟล์ชื่อตรงกับหน้าใน `src/pages/` ไฟล์ใน `src/components/` คือส่วนที่หลายหน้าใช้ร่วมกัน ส่วน `server/` ทำงานฝั่ง backend และ `api/` เป็นจุดเริ่มต้นของ Vercel Functions

| อยากแก้อะไร | เริ่มที่ไฟล์นี้ |
| --- | --- |
| URL หรือเมนู | [main.jsx](../src/main.jsx) · [Layout.jsx](../src/components/Layout.jsx) |
| เส้นทางและค่าที่ใช้ร่วมกันในโหมดทดสอบ | [SimulationPage.jsx](../src/pages/SimulationPage.jsx) · [DebugContext.js](../src/simulation/DebugContext.js) |
| แถบปรับค่า ปุ่มลัดเทียบตลิ่ง และหน้าค่าเซนเซอร์ | [DebugBar.jsx](../src/simulation/DebugBar.jsx) · [SensorPage.jsx](../src/simulation/SensorPage.jsx) |
| ช่วงค่าเซนเซอร์ การสร้างข้อมูลทดสอบ และเกณฑ์แจ้งเตือน | [debugData.js](../src/simulation/debugData.js) · [waterStatus.js](../src/lib/waterStatus.js) |
| ภาพคลองและแม่น้ำทั้งสองโหมด | [WaterPage.jsx](../src/pages/WaterPage.jsx) · [RiverPage.jsx](../src/pages/RiverPage.jsx) · [WaterwayScene.jsx](../src/components/WaterwayScene.jsx) |
| ฝน 5 นาทีบนฉากน้ำ และฝนสะสมใกล้ SPU | [sceneRain.js](../src/data/sceneRain.js) · [WeatherPages.jsx](../src/pages/WeatherPages.jsx) |
| หมุดและชั้นแผนที่ในโหมดทดสอบ | [MapPage.jsx](../src/pages/MapPage.jsx) · [debugMap.js](../src/simulation/debugMap.js) |
| การแปลงระดับคลองเป็นความลึกถนน และปุ่มทดสอบสันประตู | [canalRoute.js](../src/simulation/canalRoute.js) · [GateLab.jsx](../src/simulation/GateLab.jsx) |
| ระดับจากแปลน สันประตู และการกระจายน้ำบนผัง | [campusSurvey.js](../src/simulation/campusSurvey.js) · [campusFlood.js](../src/simulation/campusFlood.js) · [CampusScene.jsx](../src/simulation/CampusScene.jsx) |
| ช่วงค่าที่บันทึกได้และเซนเซอร์ทดสอบ | [simulation/model.js](../src/simulation/model.js) |
| ปุ่มบันทึก ตารางเปรียบเทียบ และดาวน์โหลด | [simulation/SavedCasesPanel.jsx](../src/simulation/SavedCasesPanel.jsx) |
| อ่านเขียนเคสในเบราว์เซอร์และจัดรูปแบบ CSV | [simulation/savedCases.js](../src/simulation/savedCases.js) |
| สี ระยะ และเลย์เอาต์ | [index.css](../src/index.css) · [ผังน้ำท่วม](../src/pages/simulation.css) · [ฉากมหาวิทยาลัย](../src/simulation/campus-scene.css) |
| หน้าภาพรวมข้อมูลจริง | [OverviewPage.jsx](../src/pages/OverviewPage.jsx) · [data/dashboard.js](../src/data/dashboard.js) |
| URL ของผู้ให้ข้อมูลและรหัสสถานี | [data-sources.js](../src/data-sources.js) · [config.js](../src/config.js) |
| URL ของ API วิ่งเข้าไฟล์ไหน | [api-router.js](../server/api-router.js) · [monitoring-api.js](../server/monitoring-api.js) |
| รวมข้อมูลคลอง ฝน และแม่น้ำเป็น Dashboard | [monitoring.js](../server/monitoring.js) |
| เหตุผลที่สลับจาก POPNIX หรือ BMA | [sourceManager.js](../server/services/sourceManager.js) · [validation.js](../server/services/validation.js) |
| แก้ข้อความ LINE และรูปแบบรายงานประจำวัน | [alerts/messages.js](../server/alerts/messages.js) |
| แก้หน้าตาการ์ด LINE สี และสเกลระดับน้ำ | [alerts/flex-message.js](../server/alerts/flex-message.js) · [ภาพคลื่นน้ำ](../public/line/water-wave.png) |
| สร้างการ์ดจากค่าในโหมด Debug และตรวจการยืนยันก่อนส่ง | [DebugLine.jsx](../src/simulation/DebugLine.jsx) · [debug-card.js](../simulation-test/debug-card.js) · [debug-preview.js](../simulation-test/debug-preview.js) · [admin/api.js](../server/admin/api.js) |
| แก้หน้าทดสอบ LINE เดิมหรือคำขอ Postman | [SimulationTestPage.jsx](../simulation-test/SimulationTestPage.jsx) · [scenarios.js](../simulation-test/scenarios.js) · [Postman Collection](../simulation-test/Flood-SPU.postman_collection.json) |
| ขั้นตอนตรวจ วันและเวลาส่ง และคิว LINE | [alerts/service.js](../server/alerts/service.js) · [alert-worker.js](../server/alert-worker.js) |
| พยากรณ์ฝนสำหรับรายงาน LINE | [rainForecast.js](../server/providers/rainForecast.js) |
| คอลัมน์ใน Supabase สำหรับกรณีจำลอง | [SQL migration](../supabase/migrations/20261209000000_create_simulation_cases.sql) · [คู่มือ Supabase](SUPABASE_SETUP.md) |

## ไล่ค่าจากช่องทดสอบไปยังหน้าต่าง ๆ

1. ใน [main.jsx](../src/main.jsx) ทั้งเว็บสาธารณะและ `/simulation/*` ใช้ `monitoringPages` ชุดเดียวกัน เส้นทางทดสอบผ่าน `RequireAdmin` ก่อนเปิด [SimulationPage.jsx](../src/pages/SimulationPage.jsx) เมื่อลิงก์จากหน้าที่ใช้ร่วมกันไปยังหน้าอื่นในระบบ ให้ใช้ `useMonitoringPath()` เพื่อคงโหมดเดิม
2. [debugData.js](../src/simulation/debugData.js) ตรวจหน่วยและช่วงค่าด้วย `parseReading()` แล้ว `debugSnapshot()` สร้างข้อมูลที่จะแสดง โดยติด `simulated: true` ให้ค่าทดสอบ ค่าคลองใช้เกณฑ์จาก [waterStatus.js](../src/lib/waterStatus.js) ชุดเดียวกับฝั่งเซิร์ฟเวอร์ คำว่า “ล้นตลิ่ง” บอกความต่างระหว่างน้ำกับตลิ่ง ส่วนสถานะแจ้งเตือนใช้เกณฑ์ที่สถานีระบุ
3. [DebugContext.js](../src/simulation/DebugContext.js) ส่งค่าร่วมกันภายในโหมดทดสอบ [useDashboard()](../src/data/dashboard.js) อ่านค่าชุดนี้เฉพาะในโหมดทดสอบ โดยไม่เขียนกลับไปยังแคชที่เว็บสาธารณะใช้
4. [useSceneRain()](../src/data/sceneRain.js) อ่านฝน 5 นาทีของฉากคลองหรือแม่น้ำแยกตามจุดวัด ฝน 1, 3 และ 24 ชั่วโมงแสดงใน `snapshot.rainfall` ที่จุดทดสอบ SPU ส่วน [debugMapLayer()](../src/simulation/debugMap.js) เตรียมหมุดจำลองแยกจากผลที่ได้จาก API แผนที่
5. [canalRoute()](../src/simulation/canalRoute.js) แปลงเฉพาะส่วนที่ล้นตลิ่งคลองเป็นมิลลิเมตร จำกัดที่ 1,000 มม. ถ้ากรอกความลึกถนนโดยตรงจะใช้ `roadMm` แทน ระบบไม่ใช้ระดับแม่น้ำหรือปริมาณฝนในการคำนวณนี้ [GateLab.jsx](../src/simulation/GateLab.jsx) เรียก `frame(progress)` เพื่อแสดงน้ำท่วมถนน แล้วส่งความลึกขณะนั้นให้ [campusFlood()](../src/simulation/campusFlood.js) คำนวณน้ำที่ผ่านสัน A–D ที่เปิดอยู่
6. [SavedCasesPanel.jsx](../src/simulation/SavedCasesPanel.jsx) กับ [savedCases.js](../src/simulation/savedCases.js) บันทึกชื่อ ระดับเทียบตลิ่ง (−40 ถึง +40 ซม.) และค่าเซนเซอร์สมมติ (0–100 ซม.) ใน `localStorage` และส่งออก CSV ส่วนค่าอื่นในหน้าทดสอบอยู่ในหน่วยความจำระหว่างเปิดใช้งาน

หลังแก้โค้ดให้รัน `npm test` แล้วทดสอบด้วยตลิ่ง 0.80 ม.รทก. และน้ำ 0.95, 1.05, 1.20 และ 1.35 ม.รทก. ตามลำดับ ควรเห็นน้ำท่วมเฉพาะถนน ผ่าน A/D ผ่าน A/B/D และผ่านทั้งสี่จุด เมื่อใช้สันเริ่มต้น ลองเปิด `/water` อีกแท็บเพื่อตรวจว่าเปลี่ยนค่าเฉพาะใน `/simulation/water` หากเปลี่ยนช่วงค่าที่บันทึกได้ ให้ตรวจข้อกำหนดใน SQL migration และเอกสาร Supabase ด้วย [วิธีทดสอบและข้อจำกัด](CAMPUS_FLOOD.md)

## เมื่อต้องแก้ข้อมูลจริง

เริ่มที่ DevTools → Network → `/api/dashboard` ดูค่า `water` สำหรับคลอง, `river` สำหรับแม่น้ำ หรือ `rainfall` สำหรับฝน เวลาเจอค่าค้างให้ดู `measuredAt` ควบคู่กับ `dataStatus` แล้วเลือกไล่ตามขั้นตอนด้านล่าง [สัญญา API](API_REFERENCE.md) · [แนวทางบำรุงรักษา](MAINTENANCE.md)

1. `useDashboard()` ขอข้อมูลจาก `/api/dashboard` แล้ว `displayDashboard()` เตรียมค่าที่หน้าเว็บแสดง ถ้าค่าใน JSON ถูกและป้ายที่หน้าจอผิด ให้เริ่มที่ไฟล์นี้ [dashboard.js](../src/data/dashboard.js)
2. `apiRouter()` แยกคำขอไปตาม URL ส่วน `monitoringApi()` ตรวจว่า URL และพารามิเตอร์ใช้ได้ แล้วเรียกฟังก์ชันที่อยู่ในตาราง `routes` ถ้าต้องการรู้ว่า endpoint ไหนเรียกอะไร ให้ค้น URL ในตาราง [api-router.js](../server/api-router.js) · [monitoring-api.js](../server/monitoring-api.js)
3. `getDashboardResult()` อ่านคลอง แม่น้ำ และฝนพร้อมกัน แล้วประกอบผลเป็น JSON หมวดที่อ่านได้ยังแสดงได้แม้อีกหมวดจะมีปัญหา ถ้าค่าฝนหรือแม่น้ำผิดตั้งแต่ใน JSON ให้เริ่มที่ `loadRainfall()` หรือ `loadRiver()` [monitoring.js](../server/monitoring.js)
4. `selectWater()` ลองแหล่งน้ำที่ตั้งไว้ตามลำดับ ถ้าอ่านค่าที่ใช้ได้ไม่ได้จึงไปแหล่งถัดไปหรือใช้ค่าที่เคยอ่านได้ ถ้าสงสัยว่าทำไมสลับแหล่งหรือขึ้นป้ายข้อมูลเก่า ให้ดู `readProvider()` และ `selectWater()` [sourceManager.js](../server/services/sourceManager.js)

## เมื่อต้องแก้ LINE

สำหรับ `/simulation/line` เริ่มที่ [debug-card.js](../simulation-test/debug-card.js) ซึ่งแปลงค่าทดสอบเป็นชุดตัวเลขและสร้างการ์ดที่มีป้าย **[ทดสอบจำลอง]** การดูตัวอย่างไม่ส่งข้อความ เมื่อผู้มีสิทธิ์กดยืนยัน ฝั่งเซิร์ฟเวอร์จะตรวจสิทธิ์และตรวจว่าการ์ดตรงกับตัวอย่างที่ยังไม่หมดอายุ ดู [debug-preview.js](../simulation-test/debug-preview.js), [admin/api.js](../server/admin/api.js) และ [simulation-test/api.js](../simulation-test/api.js) ทดสอบขั้นตอนส่งด้วยตัวส่งจำลองเพื่อหลีกเลี่ยงการกระจายข้อความถึงผู้รับจริง

สำหรับงานแจ้งเตือนอัตโนมัติ เริ่มที่ `runCheck()` ซึ่งโหลดสถานะเดิม ตรวจข้อมูลน้ำ อัปเดตคิว แล้วตรวจเวลารอและโควตาก่อนส่ง `applyLineResult()` จัดการผลส่งและรอบลองใหม่ ถ้าต้องดูว่ารอบตรวจเริ่มจากไหน ให้เปิด `runWorker()` ในไฟล์ worker [alerts/service.js](../server/alerts/service.js) · [alert-worker.js](../server/alert-worker.js)

ถ้าจะแก้แค่คำในรายงานประจำวัน ให้เริ่มที่ `formatDailyReport()` ส่วนบรรทัดอธิบายว่าทำไมเข้าเกณฑ์เฝ้าระวังหรือวิกฤตอยู่ใน `formatAlertReason()` ทดสอบดูข้อความได้ที่ `/simulation-test` [alerts/messages.js](../server/alerts/messages.js) · [วิธีตั้งเวลา](LINE_ALERT_SETUP.md)

ถ้าจะแก้หน้าตาการ์ด ให้เริ่มที่ `buildLineFlex()` ส่วน `thresholdGauge()` วาดแถบสีจากค่าน้ำและเกณฑ์ทั้งสอง หน้าเว็บทดสอบและคำขอ Postman ผ่าน `simulation-test/api.js` ซึ่งเรียก `buildLineFlex()` ตัวเดียวกันเพื่อสร้าง JSON ตัวอย่างและข้อความที่จะส่ง การเรียก `createLineSender()` เป็นขั้นตอนที่ส่งผลไปยัง LINE [alerts/flex-message.js](../server/alerts/flex-message.js) · [simulation-test/api.js](../simulation-test/api.js) · [คู่มือทดสอบ](../simulation-test/README.md)

ตรวจเส้นทางหลักด้วย `npm test` หรือรันเฉพาะส่วนด้วย `node --test test/monitoring.test.js`, `node --test test/dashboard-client.test.js` และ `node --test test/alert-service.test.js`
