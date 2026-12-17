# BimClub · ติดตามระดับน้ำ

ระบบติดตามระดับน้ำคลองบางบัวและสภาพอากาศบริเวณมหาวิทยาลัยศรีปทุม วิทยาเขตบางเขน ใช้ React, Vite, TanStack Query, Leaflet, ECharts และ JavaScript บน Node HTTP อ่านข้อมูล POPNIX เป็นหลัก รองรับ BMA Direct แบบปิดโดยค่าเริ่มต้นและให้สลับแหล่งตามสิทธิ์ที่ได้รับ

หน้าเว็บใช้สีแดงเบอร์กันดี `#A3131A` และสีพื้น `#F5F5F7` จากหน้าแรกของเว็บไซต์ BimClub [โลโก้ BimClub จากเว็บต้นฉบับ](public/bimclub-logo.png) · [โลโก้มหาวิทยาลัยศรีปทุม](public/spu-logo.png)

## เริ่มในเครื่อง

ต้องมี Node.js 20.19 ขึ้นไปในรุ่น 20 หรือ Node.js 22.12 ขึ้นไป

```sh
npm ci
[ -e .env.local ] || cp .env.example .env.local
npm run dev
```

เปิด [http://localhost:5173](http://localhost:5173) หากพอร์ตถูกใช้ ให้เปิด URL ที่ Vite แสดงในเทอร์มินัล เมื่อทดสอบก่อนส่งงานให้รันคำสั่งต่อไปนี้

```sh
npm run lint
npm test
npm run build
npm start
```

`npm start` เสิร์ฟ `dist/` และ API ที่ [http://127.0.0.1:4173](http://127.0.0.1:4173) เปลี่ยน `HOST` และ `PORT` ได้ ส่วน `npm run preview` ใช้ตรวจ production build ในเครื่อง และใช้ API middleware ชุดเดียวกัน

## หน้าการใช้งาน

| เส้นทาง | เนื้อหา |
| --- | --- |
| `/` | ระดับน้ำล่าสุด สถานะ เวลาตรวจวัด สรุปฝนและแม่น้ำ รวมถึงกราฟ 24 ชั่วโมงเมื่อกดเปิด |
| `/water` | ฉากคลองบางบัวพร้อมระดับน้ำ คลื่น กลางวัน–กลางคืนตามเวลาไทย และฝนจากสถานีใกล้จุดวัด |
| `/river` | ฉากแม่น้ำเจ้าพระยาที่สถานีปากคลองตลาด พร้อมลิงก์ไปยัง [หน้าแม่น้ำเจ้าพระยาของ POPNIX](https://flood.pop.in.th/#river) |
| `/map` | OpenStreetMap พร้อมตำแหน่ง SPU จุดตรวจคลอง และชั้นข้อมูลแม่น้ำกับถนน |
| `/history` | กราฟย้อนหลัง 24 ชม. 72 ชม. 7 วัน และ 30 วัน |
| `/rainfall` | ฝนสะสม 1 ชม. 3 ชม. และ 24 ชม. จากสถานีใกล้ SPU |
| `/wind` | Windy Official Embed ระดับพื้นผิว หน่วย กม./ชม. |
| `/simulation` | [ระบบสาธิตและ Debug](docs/CAMPUS_FLOOD.md) ใช้หน้าจอเดียวกับเว็บจริง ผู้ดูแลและผู้นำเสนอเปลี่ยนค่าทดสอบแล้วดูผลข้ามหน้าได้ |
| `/simulation/sensors` | ปรับค่าจำลองของคลอง แม่น้ำ และฝน เปิดกรณีที่บันทึกไว้หรือส่งออก CSV |
| `/simulation/campus` | ดูน้ำท่วมถนนพหลโยธินและการไหลผ่านประตู A/B ทดสอบความลึกถนนและความสูงสันประตู |
| `/simulation/line` | ตรวจตัวอย่างการ์ด LINE จากค่าชุดเดียวกัน การส่งจริงต้องมีสิทธิ์และยืนยันแยกต่างหาก |
| `/admin` | เข้าสู่ระบบผู้ดูแล ส่ง LINE และพิมพ์รายงานตามสิทธิ์ [ตั้งค่าหน้าจัดการ](docs/ADMIN_SETUP.md) |

จอขนาดใหญ่ใช้แถบนำทางด้านซ้าย จอขนาดเล็กใช้ปุ่ม ☰ เปิดเมนู

### ลองทดสอบโดยไม่เปลี่ยนข้อมูลจริง

1. เปิด **จัดการระบบ** ที่ `/admin` แล้วใช้รหัสนำเสนอ หรือเข้าสู่ระบบ Google ด้วยบัญชีที่ได้รับสิทธิ์แล้วเลือก **ระบบสาธิตและ Debug**
2. เปิด **คลองบางบัว** ที่ `/simulation/water` กด **+25** เพื่อให้น้ำล้นตลิ่ง 25 ซม. หรือกรอกระดับน้ำแล้วกด **ใช้ค่า** เช่น ถ้าตลิ่งอยู่ที่ 0.80 ม.รทก. ให้กรอก 1.05
3. ใช้เมนูในโหมดทดสอบเพื่อดูภาพรวม แผนที่ ผัง SPU และตัวอย่าง LINE โดยไม่ต้องกรอกซ้ำ ตามสมมติฐานเริ่มต้นจะเห็นถนนมีน้ำลึก 25 ซม. น้ำผ่าน A แต่ยังไม่ผ่าน B
4. กด **คืนค่า API** เพื่อล้างค่าที่กำลังทดสอบ หรือ **ดูเว็บจริง** เพื่อออกไปดูข้อมูลสาธารณะ

หน้าสาธารณะ เช่น `/water` ยังคงใช้ข้อมูลจริง การกรอกค่าและดูตัวอย่างไม่มีการส่ง LINE อัตโนมัติ รหัสนำเสนอเพียงอย่างเดียวใช้ดูตัวอย่างได้เท่านั้น หน้า `/simulation-test` ยังคงเป็นเครื่องมือทดสอบ LINE แยกต่างหาก

## ข้อมูลสดและการแจ้งเตือน

ภาพรวม คลอง แม่น้ำ และฝนสะสมใช้ `GET /api/dashboard` ที่รวมค่าจากผู้ให้บริการ พร้อม source และเวลาวัด หน้าเว็บอัปเดตทุก 120 วินาทีขณะเปิดหน้า กราฟย้อนหลังโหลดเมื่อใช้งาน และแผนที่ยังใช้เส้นทาง POPNIX เดิม น้ำที่เก่าแสดงป้าย stale และอายุจริง เมื่อเกินเพดานจะแสดง unavailable ฝน 5 นาทีของ กทม. ใช้กับฉากคลองและแม่น้ำ ค่าจำลองตั้งจากหน้า /simulation แยกจาก live monitoring

ตั้งค่าตาม [.env.example](.env.example) ใช้ `DATA_SOURCE_MODE=hybrid`, `PRIMARY_WATER_SOURCE=popnix`, `BMA_DIRECT_ENABLED=false` เป็นค่าเริ่มต้น และเก็บข้อมูลรับรองไว้ฝั่ง backend การแจ้งเตือนอัตโนมัติปิดในค่าเริ่มต้น เมื่อตั้ง scheduler/worker และ state ถาวรแล้ว ให้ตรวจด้วย dry-run ก่อน การเรียกส่ง LINE เดิมอยู่ที่ `POST /api/alerts/line` ส่วนการตรวจเงื่อนไขหนึ่งรอบใช้ `POST /api/alerts/check` บน backend ที่มี persistent store [คู่มือ LINE](docs/LINE_ALERT_SETUP.md)

| ตัวแปร | ค่าเริ่มต้นและการใช้งาน |
| --- | --- |
| `DATA_SOURCE_MODE`, `BMA_DIRECT_ENABLED`, `PRIMARY_WATER_SOURCE` | `hybrid`, `false`, `popnix` ตามลำดับ `hybrid` เปิด failover เมื่ออนุญาต BMA Direct ส่วน `bma` และ `popnix` ใช้โหมดแหล่งเดียวสำหรับระดับน้ำคลอง |
| `WATER_REFRESH_SECONDS`, `WATER_FRESH_SECONDS`, `WATER_MAX_DISPLAY_SECONDS` | 300, 1,200 และ 3,600 วินาที ใช้แยกรอบดึงใหม่ อายุสด และเพดานแสดงค่าค้าง |
| `RAIN_REFRESH_SECONDS`, `RIVER_REFRESH_SECONDS`, `RAIN_FRESH_SECONDS`, `RIVER_FRESH_SECONDS` | รอบดึงฝน/แม่น้ำรายการละ 600 วินาที อายุสดรายการละ 3,600 วินาที |
| `HISTORY_CACHE_SECONDS` | เพดาน 900 วินาที และยึด TTL ที่สั้นกว่าของต้นทางเมื่อมี |
| `MONITORING_STORE_FILE`, `MONITORING_LOG` | เว้นไฟล์ไว้หากไม่ใช้ storage บน VM ระบบเขียน structured logs เว้นแต่กำหนด `off` |
| `ALERTS_ENABLED`, `ALERT_DRY_RUN`, `ALERT_RUNNER`, `ALERT_STATE_PATH`, `ALERT_*`, `LINE_*` | เปิด/ปิดงานแจ้งเตือน, โหมด runner, persistent state, เกณฑ์เวลาส่ง, quota และข้อมูลรับรอง ดูค่าแต่ละตัวใน [คู่มือ LINE](docs/LINE_ALERT_SETUP.md) |
| `VITE_ENABLE_WINDY`, `VITE_POPNIX_API_MODE` | เปิด official iframe และใช้ same-origin relay ตามค่าเริ่มต้น ทั้งสองค่าเป็น public |
| `HOST`, `PORT` | `127.0.0.1`, `4173` สำหรับ native Node |

## จุดเริ่มอ่านโค้ด

[คู่มือหาไฟล์และไล่โค้ดทีละขั้น](docs/CODE_GUIDE.md) อธิบายการใช้หน้าจอร่วมกัน การแทนค่าจาก API ในโหมดทดสอบ การคำนวณน้ำท่วม และการบันทึกกรณีเป็น CSV

| ส่วน | ไฟล์ |
| --- | --- |
| Routing, เมนู และสไตล์ | [src/main.jsx](src/main.jsx), [Layout.jsx](src/components/Layout.jsx), [src/index.css](src/index.css) |
| Query และสถานี | [src/data/dashboard.js](src/data/dashboard.js), [src/config.js](src/config.js), [src/data-sources.js](src/data-sources.js) |
| Provider, failover และ cache | [server/providers](server/providers), [server/monitoring.js](server/monitoring.js), [server/services](server/services) |
| API และ deployment entry points | [server/index.js](server/index.js), [api](api), [vercel.json](vercel.json), [deploy/oracle](deploy/oracle) |
| รายละเอียดภาพตัดขวางและเครดิต | [Water profile](docs/water-profile-reference.md), [ข้อมูลต้นทาง](docs/data-sources.md), [โลโก้ SPU](https://www.spu.ac.th/media/logo-spu/) |

เวลา debug ให้กรอง `api/` ใน DevTools Network ตรวจ `measuredAt`, `fetchedAt`, source และสถานะข้อมูล ถ้า API ตอบ HTML ให้ตรวจ rewrite หากได้ 403 ให้แยกว่าเป็นการป้องกันของ deployment หรือข้อจำกัดของต้นทาง ตรวจ provider logs และคงเงื่อนไขเข้าถึงของแต่ละบริการ [แนวทางบำรุงรักษา](docs/MAINTENANCE.md)

## คู่มือส่งมอบ

- [แผนรับมอบด้วยบัญชีของเพื่อน](docs/PROJECT_HANDOVER.md) · [เตรียม Supabase สำหรับผลจำลอง](docs/SUPABASE_SETUP.md)
- [สถาปัตยกรรม](docs/ARCHITECTURE.md) · [Cache strategy](docs/CACHE_STRATEGY.md)
- [API reference](docs/API_REFERENCE.md) · [ผลตรวจข้อมูล](docs/DATA_VALIDATION_REPORT.md) · [ผลเทสต์](docs/TEST_REPORT.md)
- [Deploy Vercel](docs/DEPLOY_VERCEL.md) · [Deploy Oracle](docs/DEPLOY_ORACLE.md) · [LINE setup](docs/LINE_ALERT_SETUP.md) · [การ์ดแจ้งเตือน LINE](docs/LINE_FLEX_CARD.md)
- [ตั้งค่าหน้าจัดการ BimClub](docs/ADMIN_SETUP.md)
- [Security](docs/SECURITY.md) · [Maintenance](docs/MAINTENANCE.md) · [IoT, PLC และแบบจำลอง](docs/FUTURE_EXTENSIONS.md)

ก่อนใช้ production ให้ยืนยันการเข้าถึงและสิทธิ์ BMA, station mapping และ datum, การทำงานของแคชบน Preview, ความพร้อมของ VM หากใช้, scheduler และผลทดสอบ LINE ที่ได้รับอนุญาต ตรวจเงื่อนไขที่ทำแล้วและรายการค้างใน [ผลเทสต์](docs/TEST_REPORT.md)
