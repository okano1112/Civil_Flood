# ผลทดสอบและรายการส่งมอบ Flood SPU

## ภาพหน้าตัดคลองในการ์ดทดสอบ

- `npm test` ผ่าน 128 จาก 128, `npm run lint`, `npm run build` และ `git diff --check` ผ่าน ตรวจว่าไฟล์ใน `dist/line/` ตรงกับภาพ PNG ขนาด 1024 × 539 พิกเซล
- คำขอตัวอย่างและส่งผ่าน mock ใช้ URL รูปเดียวกัน ทดสอบการตั้ง URL โดยตรงและตามเว็บไซต์ รวมถึงป้องกันการใช้ HTTP ในการ์ดจริง ตรวจหน้า `/simulation-test` ใน Chrome ว่าแสดงภาพจาก localhost และตรวจว่าสคริปต์ Visualize ส่งค่ารูปตัวอย่างได้
- ตรวจ URL ของภาพบนเว็บ Vercel เดิม ได้ HTTP 200 พร้อม `Content-Type: text/html` จึงยังยืนยันการส่งการ์ดพร้อมรูปไปยัง LINE จริงไม่ได้ [ตั้งค่า URL รูป](../simulation-test/README.md#ภาพหน้าตัดคลองในการ์ดทดสอบ)

## หน้า Postman และการ์ด LINE Flex

- `npm test` ผ่าน 125 จาก 125, `npm run lint`, `npm run build` และ `git diff --check` ผ่านบน Node v25.4.0
- เรียกตามคำขอทั้ง 6 รายการใน Collection กับ Vite ในเครื่องและตรวจสคริปต์ Visualize ด้วย fixture คำขอ preview ทั้งสามไม่มี outbound LINE คำขอส่งทั้งสามส่งผ่าน mock และ payload ตรงกับตัวอย่าง คำขอที่ไม่มี Bearer ถูกปฏิเสธ
- Chrome ผ่าน Playwright ตรวจลิงก์ดาวน์โหลด Collection ตัวอย่างระดับวิกฤตบนเดสก์ท็อป กดส่งรายงานประจำวันผ่าน mock บนมือถือ และเปิดฉากน้ำสูงเหนือตลิ่ง 15 ซม. จาก deep link แล้วปรับระดับได้
- ตรวจไฟล์ APNG ขนาด 540 × 180, 216,614 ไบต์, 16 เฟรม และ build คัดลอกไปที่ `dist/line/water-wave.png` ยังไม่มีผลทดสอบการ์ดในแชต LINE จริงหรือหน้า Visualize ในแอป Postman Desktop [คู่มือทดสอบ](../simulation-test/README.md)

## รายงาน LINE ประจำวันและเหตุผลแจ้งเฝ้าระวัง

- `npm test` ผ่าน 110 จาก 110, `npm run lint`, `npm run build` และ `git diff --check` ผ่าน
- ทดสอบเวลาไทยและการส่งวันละครั้ง ส่งคำเตือนก่อนรายงานเมื่อมีเหตุ ใช้ข้อความและ retry key เดิมหลัง restart และรายงานเมื่อค่าระดับน้ำหรือพยากรณ์ฝนไม่พร้อม
- Chrome ผ่าน Playwright ทั้งเดสก์ท็อปและมือถือ ตรวจข้อความรายงานและเหตุผลเทียบเกณฑ์ในหน้า `/simulation-test` ด้วยข้อมูลและ LINE จำลอง
- ตรวจปลายทาง Open-Meteo สำหรับพิกัด SPU หนึ่งครั้ง ได้ HTTP 200 และอ่านค่าทั้งสองของวันตามเวลาไทยได้ การส่ง LINE ทดสอบด้วย mock และ dry-run [วิธีตั้งค่า](LINE_ALERT_SETUP.md)

## ปรับโค้ดเส้นทางหลักให้อ่านง่าย

- ก่อนแก้ผ่าน 85 รายการ หลังแก้ `npm test` ผ่าน 87 จาก 87 และ `node --test` บน Node 24 ผ่าน 87 จาก 87
- `npm run lint`, `npm run build` และ `git diff --check` ผ่าน
- ชุดทดสอบจำลองตรวจการเลือกสถานี ฝน คำขอซ้ำและเวลา retry รวมถึงเส้นทาง Node, Vercel และ LINE [คู่มือหาไฟล์](CODE_GUIDE.md)

## ปรับหน้าจำลองและเตรียมส่งมอบ 9 ธันวาคม 2569

- `npm run lint`, `npm run build` และ `git diff --check` ผ่าน
- `npm test` ผ่าน 85 จาก 85 รวม 4 กรณีทดสอบโมเดลจำลอง ตัวอย่างทั้งสามสถานะ การบันทึก การตรวจข้อมูลเสีย และ CSV
- Chrome ผ่าน Playwright ที่ 1280 × 850 และ 390 × 844 ทดสอบ preset, ตัวเลื่อนด้วยคีย์บอร์ด, การเคลื่อนของผิวน้ำ, การปรับเซ็นเซอร์แยก, บันทึก/โหลดกลับ/ลบหลัง reload, การแจ้งเมื่อเบราว์เซอร์บล็อก storage และเปิดไฟล์ CSV ที่ดาวน์โหลดเพื่อตรวจค่ากับชื่อภาษาไทย
- ทดสอบ SQL ใน PostgreSQL แบบฝังผ่าน PGlite สร้างตาราง นำเข้า CSV 3 แถว ตรวจช่วงค่าและสิทธิ์ฐานข้อมูล และตรวจว่า rollback ของสคริปต์ทดสอบคืนจำนวนแถวเดิม [รายละเอียด Supabase](SUPABASE_SETUP.md)
- การนำเข้าผ่าน Supabase Dashboard, การเปิด Preview ของผู้รับ และการโอนสิทธิ์จริงเป็นรายการตรวจรับใน [คู่มือส่งมอบ](PROJECT_HANDOVER.md)

## ผล refactor รอบ 7 ธันวาคม 2569

ทดสอบใน worktree จาก commit `1735140` ผล baseline ก่อนแก้โค้ดอยู่ใน [Repository audit](REPOSITORY_AUDIT.md) การทดสอบอัตโนมัติให้ fetch ใช้ mock และไม่ส่ง LINE จริง ส่วนการตรวจ HTTP ของแหล่งข้อมูลจริงเป็นการตรวจแยกตาม [Data validation report](DATA_VALIDATION_REPORT.md)

| การตรวจ | ผล |
| --- | --- |
| `npm run lint` | ผ่าน ด้วย Node v25.4.0 และ npm 11.7.0 |
| `npm test` | ผ่าน 82 จาก 82, fail 0, skip 0 ด้วย Node v25.4.0 |
| `node --test` ด้วย Node v24.22.3 | ผ่าน 82 จาก 82, fail 0, skip 0 |
| `npm run build` | ผ่าน Vite 7.3.8 แปลง 2,456 modules และสร้างไฟล์ใน `dist/` เวลาที่ Vite รายงาน 3.27 วินาที |
| `npm audit --json` | ตรวจ registry สำเร็จ รายงานช่องโหว่ 0 รายการ ณ รอบตรวจ `package.json` และ lockfile ไม่มีการแก้ |
| `git diff --check` | ผ่าน |
| Native Node HTTP ผ่าน loopback | ผ่านด้วย provider mock ตรวจ full dashboard, CDN response header, history, SPA deep link, alert 401 และ unknown API 404 |
| Vercel handlers | ผ่านด้วย mock ตรวจ routing เดิม, dashboard partial, history, JSON errors และ input validation ผลระดับ handler ในเครื่อง |
| Chrome ผ่าน Playwright | ผ่านเดสก์ท็อป 1280 × 850 และมือถือ 390 × 844 ใช้ fixture ทดสอบ one dashboard request, ค่า 0, failover, partial failure, การหมดอายุระหว่างเปิดหน้า, ประวัติโหลดเมื่อเปิด, marker คลอง/แม่น้ำ/ถนน, และเส้นทาง Windy/simulation ใช้ mock map tiles และ Windy |
| Oracle worker process | ผ่านด้วย POPNIX mock และ LINE dry-run เขียน persistent state โดยไม่มี HTTP traffic และปิดงานด้วย SIGTERM |
| BMA/POPNIX/rain live snapshot | คำขอตามรูปแบบจริงตอบ HTTP 200 JSON ทดสอบ replay กับ adapter แล้ว มีหนึ่งคู่เวลาวัดตรงกัน ไม่มีผลเก็บ 24–72 ชั่วโมง |
| งานบน Vercel Preview/Production และ Oracle VM จริง | ยังไม่ดำเนินการ ต้องมีสภาพแวดล้อมที่ได้รับอนุญาตเพื่อทดสอบ cache, region, usage, Nginx/systemd และ upstream จากเครื่อง deploy |
| LINE end-to-end และการแจ้งเตือนต่อเนื่อง | ยังไม่ดำเนินการ ต้องมี token/chat ที่อนุญาต, persistent state, scheduler และสิทธิ์ทดสอบส่งข้อความ |

Node v25.4.0 แสดง environment warning เรื่อง localStorage ในชุดเทสต์เดิมโดยไม่มีผลต่อสถานะทดสอบ ทดสอบ Node 20/22 โดยตรงยังไม่ได้รันในเครื่องนี้ และคงข้อกำหนด engine เดิมไว้

## ขอบเขตเทสต์ที่เพิ่ม

- Provider และ validation ครอบคลุมสถานี BMA/POPNIX, ศูนย์, ค่าติดลบ, null, sentinel, JSON ผิดรูป, สถานีหาย, วันในปฏิทิน, เวลาอนาคตและข้อมูลเก่า
- Failover/cache ครอบคลุม HTTP 403/429/500, timeout/network, cooldown, Retry-After, expiry, HIT/MISS, single-flight, no-store, fallback, stale age และการรักษาค่าที่วัดใหม่กว่า
- Dashboard/API ครอบคลุม partial failure, ช่วงประวัติ, query ซ้ำ, CDN TTL จาก Age และ observation deadline, การป้องกัน alert จากผู้ไม่ยืนยันตัวตน, เส้นทาง Node และ Vercel
- LINE ครอบคลุม threshold crossing, hysteresis, การส่งซ้ำ, retry key หลัง restart, โควตา, dry-run, แยก outage และ worker lifecycle

## ตรวจความพร้อมก่อน production

- [x] Build, lint และ automated tests ผ่าน และเทสต์ UI ด้วย fixture
- [x] ใช้ service/adapter เดียวกันบน Node และ Vercel เพิ่ม aggregation, failover, cache และนโยบาย stale
- [x] ตรวจ endpoint จริงจากเครื่องพัฒนาและบันทึกหนึ่ง observation pair
- [x] จัดทำ LINE dry-run และ durable-state flow รวมทั้งคู่มือ Vercel/Oracle
- [ ] ยืนยันสิทธิ์ BMA Direct, ช่องวัดและ vertical datum ของทั้งสองแหล่ง และเก็บตัวอย่าง 24–72 ชั่วโมงตามสิทธิ์
- [ ] ยืนยัน cache และ region จาก Vercel Preview และทดสอบ OCI VM/HTTPS หากเลือกใช้
- [ ] ตั้ง persistent alert state และ scheduler/worker จริง พร้อมทดสอบ LINE end-to-end ที่ได้รับอนุญาตและตรวจ quota
- [ ] อนุมัติ production rollout โดยผู้ดูแลโครงการ

## บัญชีไฟล์ของ refactor รอบ 7 ธันวาคม 2569

### เพิ่ม (44)

- [api/alerts/check.js](../api/alerts/check.js)
- [api/dashboard.js](../api/dashboard.js)
- [api/rainfall/latest.js](../api/rainfall/latest.js)
- [api/river/latest.js](../api/river/latest.js)
- [api/system/status.js](../api/system/status.js)
- [api/water-level/history.js](../api/water-level/history.js)
- [api/water-level/latest.js](../api/water-level/latest.js)
- [deploy/oracle/civil-flood-worker.service](../deploy/oracle/civil-flood-worker.service)
- [deploy/oracle/civil-flood.nginx.conf](../deploy/oracle/civil-flood.nginx.conf)
- [deploy/oracle/civil-flood.service](../deploy/oracle/civil-flood.service)
- [docs/API_REFERENCE.md](API_REFERENCE.md)
- [docs/ARCHITECTURE.md](ARCHITECTURE.md)
- [docs/CACHE_STRATEGY.md](CACHE_STRATEGY.md)
- [docs/DATA_VALIDATION_REPORT.md](DATA_VALIDATION_REPORT.md)
- [docs/DEPLOY_ORACLE.md](DEPLOY_ORACLE.md)
- [docs/DEPLOY_VERCEL.md](DEPLOY_VERCEL.md)
- [docs/FUTURE_EXTENSIONS.md](FUTURE_EXTENSIONS.md)
- [docs/LINE_ALERT_SETUP.md](LINE_ALERT_SETUP.md)
- [docs/MAINTENANCE.md](MAINTENANCE.md)
- [docs/REPOSITORY_AUDIT.md](REPOSITORY_AUDIT.md)
- [docs/SECURITY.md](SECURITY.md)
- [docs/TEST_REPORT.md](TEST_REPORT.md)
- [scripts/compare-water-sources.js](../scripts/compare-water-sources.js)
- [server/alert-worker.js](../server/alert-worker.js)
- [server/alerts/check-api.js](../server/alerts/check-api.js)
- [server/alerts/service.js](../server/alerts/service.js)
- [server/alerts/store.js](../server/alerts/store.js)
- [server/api-router.js](../server/api-router.js)
- [server/app.js](../server/app.js)
- [server/monitoring-api.js](../server/monitoring-api.js)
- [server/monitoring.js](../server/monitoring.js)
- [server/providers/bma.js](../server/providers/bma.js)
- [server/providers/http.js](../server/providers/http.js)
- [server/providers/popnix.js](../server/providers/popnix.js)
- [server/services/cache.js](../server/services/cache.js)
- [server/services/config.js](../server/services/config.js)
- [server/services/sourceManager.js](../server/services/sourceManager.js)
- [server/services/storage.js](../server/services/storage.js)
- [server/services/validation.js](../server/services/validation.js)
- [src/data/dashboard.js](../src/data/dashboard.js)
- [test/alert-service.test.js](../test/alert-service.test.js)
- [test/bma-provider.test.js](../test/bma-provider.test.js)
- [test/dashboard-client.test.js](../test/dashboard-client.test.js)
- [test/monitoring.test.js](../test/monitoring.test.js)

### แก้ไข (30)

- [.env.example](../.env.example)
- [.gitignore](../.gitignore)
- [README.md](../README.md)
- [server/index.js](../server/index.js)
- [server/line.js](../server/line.js)
- [server/popnix.js](../server/popnix.js)
- [server/sceneRain.js](../server/sceneRain.js)
- [src/components/HistoryChart.jsx](../src/components/HistoryChart.jsx)
- [src/components/HistoryPanel.jsx](../src/components/HistoryPanel.jsx)
- [src/components/Monitoring.jsx](../src/components/Monitoring.jsx)
- [src/components/WaterProfile.jsx](../src/components/WaterProfile.jsx)
- [src/components/WaterwayScene.jsx](../src/components/WaterwayScene.jsx)
- [src/config.js](../src/config.js)
- [src/data-sources.js](../src/data-sources.js)
- [src/data/queries.js](../src/data/queries.js)
- [src/data/sceneRain.js](../src/data/sceneRain.js)
- [src/index.css](../src/index.css)
- [src/lib/format.js](../src/lib/format.js)
- [src/lib/useSceneClock.js](../src/lib/useSceneClock.js)
- [src/pages/HistoryPage.jsx](../src/pages/HistoryPage.jsx)
- [src/pages/MapPage.jsx](../src/pages/MapPage.jsx)
- [src/pages/OverviewPage.jsx](../src/pages/OverviewPage.jsx)
- [src/pages/RiverPage.jsx](../src/pages/RiverPage.jsx)
- [src/pages/WaterPage.jsx](../src/pages/WaterPage.jsx)
- [src/pages/WeatherPages.jsx](../src/pages/WeatherPages.jsx)
- [test/line.test.js](../test/line.test.js)
- [test/scene-rain.test.js](../test/scene-rain.test.js)
- [test/vercel.test.js](../test/vercel.test.js)
- [vercel.json](../vercel.json)
- [vite.config.js](../vite.config.js)

### เลิกใช้หลังย้ายไป shared query (1)

- `src/lib/useCanalStation.js`
