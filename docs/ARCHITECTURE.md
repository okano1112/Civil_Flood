# สถาปัตยกรรม Flood SPU

ระบบติดตามระดับน้ำที่คลองบางบัวและสถานีปากคลองตลาด พร้อมข้อมูลฝนใกล้ SPU กราฟย้อนหลัง แผนที่และ Windy ใช้ React, Vite, TanStack Query, Leaflet และ ECharts ฝั่งหน้าเว็บ ใช้ JavaScript และ Node HTTP ฝั่ง API โดยไม่มี framework เพิ่ม `npm run dev` และ `npm run preview` ลงทะเบียน middleware ชุดเดียวกับ native HTTP

```mermaid
flowchart LR
    Browser["React และ TanStack Query"] --> Dashboard["GET /api/dashboard"]
    Browser --> History["ประวัติเมื่อเปิดกราฟ"]
    Browser --> Legacy["แผนที่และฝน 5 นาที"]
    Dashboard --> Monitor["Monitoring service"]
    History --> Monitor
    Monitor --> Select["Source manager และ validation"]
    Select --> Pop["POPNIX"]
    Select --> Bma["BMA Direct · เปิดเมื่อได้รับอนุญาต"]
    Monitor --> Pop
    Select --> Store["ไฟล์ observation/health บน VM แบบเลือกใช้"]
    Legacy --> Pop
    Legacy --> Scene["BMA ฝนในฉาก"]
    Schedule["Oracle worker หรือ scheduler ที่ยืนยันตัวตน"] --> Select
    Schedule --> Alert["Alert engine และ persistent alert state"]
    Alert --> Line["LINE Messaging API"]
```

| จุดเริ่มอ่าน | หน้าที่ |
| --- | --- |
| `src/main.jsx`, `src/pages/`, `src/data/dashboard.js` | Routing, UI เดิม, query key ของภาพรวม, เวลาเปลี่ยนสถานะและข้อมูลย้อนหลัง |
| `server/monitoring-api.js` | ตรวจ method และ parameter, แปลงผลเป็น HTTP และกำหนด CDN TTL |
| `server/monitoring.js` | ประกอบ provider และ cache, โหลดน้ำ ฝน และแม่น้ำขนานกัน, เลือกสถานีใกล้ SPU |
| `server/services/sourceManager.js` | เลือกผู้ให้ข้อมูลตามโหมด, validate, cooldown, failover, เก็บค่าล่าสุดและให้สถานะจากเวลาวัด |
| `server/services/validation.js` | ตรวจสถานี หน่วย ค่า เวลาและเกณฑ์ระดับน้ำ แปลง Bangkok local time และ Microsoft epoch เป็น ISO |
| `server/providers/` | Adapter, fixed URLs และ transport อ่าน JSON โดยจำกัดเวลาและขนาดข้อมูล |
| `server/api-router.js`, `server/app.js`, `api/` | ต่อโมดูลเข้ากับ Vite, native Node และ Vercel Functions |
| `server/sceneRain.js`, `server/popnix.js` | รองรับเส้นทางเดิมของแผนที่และฝนประกอบฉาก |
| `server/services/storage.js`, `server/alerts/` | ตัวเก็บ observation/health แบบเลือกใช้ และ engine/ไฟล์ state แยกของ LINE |

API ภาพรวมคืนคลอง ฝน และแม่น้ำเป็นหมวด แสดงค่าของหมวดที่ยังอ่านได้ในช่วงอีกหมวดล้มเหลว ใช้ `measuredAt` ตัดสินความสดและ `fetchedAt` ระบุเวลารับข้อมูล ค่า null หมายถึงไม่มีข้อมูลที่ใช้ได้ หน่วยและ datum เป็นข้อมูลประกอบที่ต้องตรวจสอบก่อนใช้คำนวณ ค่าฝนศูนย์และระดับน้ำศูนย์เป็นตัวเลขที่ใช้ได้เมื่อมาจากต้นทาง

เมื่อแหล่งหลักล้มเหลวหรือหมดความสด ระบบลองแหล่งสำรองที่เปิดใช้ หากมีค่าล่าสุดที่ใหม่กว่าจากรอบก่อน ระบบรักษาลำดับเวลาของค่าที่เลือก ค่าที่ค้างอยู่จะมีสถานะ stale และระบุความสดแยกจากระดับอันตราย หากเกินเพดานอายุ จะได้ unavailable เก็บ POPNIX เป็นที่มาของประวัติ ฝนสะสม แม่น้ำ และแผนที่ ค่าจำลองจาก `src/simulation/` ทำงานในหน้าของตนเอง

## ที่เก็บข้อมูลทางเลือก

Basic dashboard ทำงานในหน่วยความจำได้ ตั้ง `MONITORING_STORE_FILE` บน VM เพื่อเปิด snapshot JSON รุ่น 1 ที่มี `lastKnown`, `health`, `observations` เก็บได้ไม่เกิน 2,000 observation และตัดข้อมูลที่อายุเกิน 30 วันเมื่อบันทึก observation ใหม่ จัดกลุ่มจาก `stationId + measuredAt` และเก็บค่าของแต่ละ source ใน `readings` เพื่อคง provenance และมีเมธอด `readLatest`, `readHistory`, `readProviderHealth`, `record` รองรับการเปลี่ยน storage ในอนาคต กราฟที่ใช้งานอยู่ยังอ่าน POPNIX และไฟล์นี้เป็นสมุดบันทึกข้อมูลที่ผ่าน validation ไม่ใช่แหล่งย้อนหลังทดแทน API

เขียนไฟล์แบบ atomic rename และใช้หนึ่ง process ผู้เขียนต่อไฟล์ ตั้งไฟล์ worker กับ API แยกกัน ผลเปรียบเทียบต้นทางและ LINE ใช้ที่เก็บของตนเอง ดูนโยบายสำรองและกู้คืนที่ [การบำรุงรักษา](MAINTENANCE.md)
