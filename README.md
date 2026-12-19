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
| `/simulation/campus` | ดูน้ำท่วมถนน เปิดหรือปิดทางน้ำเข้า A–D และปรับสันแต่ละจุด รวมหน้าอาคาร 11 และหลังอาคาร 10 |
| `/simulation/line` | ตรวจตัวอย่างการ์ด LINE จากค่าชุดเดียวกัน การส่งจริงต้องมีสิทธิ์และยืนยันแยกต่างหาก |
| `/admin` | เข้าสู่ระบบด้วยชื่อผู้ใช้และรหัสผ่าน หรือ [Google และ Supabase](docs/ADMIN_SETUP.md) สำหรับระบบที่เปิดใช้บัญชีตามบทบาท |
| `/admin?tab=line` | ส่งค่าจริงจากสถานีและเปิดลิงก์ไปหน้าส่งค่าจำลองแยกกัน |

จอขนาดใหญ่ใช้แถบนำทางด้านซ้าย จอขนาดเล็กใช้ปุ่ม ☰ เปิดเมนู

### ลองทดสอบโดยไม่เปลี่ยนข้อมูลจริง

ก่อนกดใช้ค่าคลอง ตรวจว่า **แจ้งเตือนจากค่าจำลอง** ที่ `/simulation/line` ปิดอยู่ เพื่อป้องกันการส่ง LINE จริง

1. ไปที่ **จัดการระบบ** (`/admin`) เข้าสู่ระบบแล้วเลือก **ระบบสาธิตและ Debug** ดูวิธีตั้งบัญชีและสิทธิ์ใน [คู่มือหน้าจำลอง](docs/CAMPUS_FLOOD.md)
2. เปิด **คลองบางบัว** (`/simulation/water`) กด **ปรับค่า** หากแถบพับอยู่ ลอง **+15** เพื่อดูน้ำท่วมเฉพาะถนน แล้วกด **+25** เพื่อดูน้ำผ่าน A ข้างอาคาร 2 และ D หลังอาคาร 10
3. เปิด **ผังน้ำท่วม SPU** ลอง **+40** เพื่อเพิ่ม B ฝั่งทางออก และ **+55** เพื่อเพิ่ม C หน้าอาคาร 11 ใช้ช่อง **เลือกทางน้ำเข้า** เพื่อทดสอบทีละจุด
4. เปิด **LINE API** ในเมนูโหมดทดสอบเพื่อดูตัวอย่างจากค่าชุดเดียวกัน กด **คืนค่าเริ่มต้น** เพื่อล้างค่าทดสอบ หรือ **ดูเว็บจริง** เพื่อกลับสู่ข้อมูลสาธารณะ

ตัวอย่างใช้สันเริ่มต้นและเปิดทั้งสี่จุด สมมติให้ความลึกบนถนนหน้า A เท่ากับส่วนที่คลองล้นตลิ่ง และให้ซอยบางบัวกับถนนพหลโยธินมีระดับผิวน้ำเดียวกัน ปิด D เพื่อสาธิตเฉพาะฝั่งถนนพหลโยธิน ผลจำลองใช้สาธิตเท่านั้น

หน้าสาธารณะ เช่น `/water` ยังคงแสดงข้อมูลจากสถานี ส่วน `/simulation-test` เป็นเครื่องมือทดสอบ LINE เดิม

### ส่ง LINE จากหน้าจัดการ

ไปที่ **จัดการระบบ → ส่ง LINE** สำหรับค่าจริงจากสถานี ส่วน `/simulation/line` ใช้ปุ่ม **ส่งค่าจำลองตอนนี้** หรือ **เปิดส่งเมื่อถึงระดับ** การส่งทั้งสองปุ่มใช้โควตา LINE จริง ค่าจำลองมีป้าย [ทดสอบจำลอง] เสมอ [เงื่อนไขการแจ้งเตือน](docs/CAMPUS_FLOOD.md#ตรวจการ์ดและสิทธิ์ส่ง-line)

บัญชีชื่อผู้ใช้และรหัสผ่านต้องเปิดสิทธิ์ส่งแยกที่เซิร์ฟเวอร์ การส่งผ่านบัญชีนี้ไม่มีประวัติใน Supabase ให้เก็บเลขคำขอไว้ หากตั้ง `ADMIN_REQUIRE_LOGIN=true` ให้ใช้บัญชี Google ที่มีสิทธิ์ส่ง [เงื่อนไขการส่งและการตั้งค่า](docs/CAMPUS_FLOOD.md#ตรวจการ์ดและสิทธิ์ส่ง-line)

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

[คู่มือหาไฟล์และไล่โค้ดทีละขั้น](docs/CODE_GUIDE.md) อธิบายการใช้หน้าจอร่วมกัน ชุดข้อมูลจำลองที่แยกจากสถานีจริง การคำนวณน้ำท่วม และการบันทึกกรณีเป็น CSV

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
