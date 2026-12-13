# สำรวจ repository ก่อนปรับระบบ

ตรวจ worktree ที่ commit `1735140` (V1.0.4) บน `main` ตรงกับ `origin/main` ตาม ref ในเครื่อง และไม่มีไฟล์ที่ผู้ใช้แก้ค้าง ณ เวลาเริ่มงาน ตรวจ entry point, ไฟล์ config และ lockfile, โค้ด server/API, กลุ่ม React pages/components/hooks, โมดูล data, เทสต์, เอกสารเดิม และไฟล์ตัวอย่าง environment

| ส่วน | สภาพก่อนเปลี่ยน |
| --- | --- |
| แอป | `src/main.jsx` สร้าง React Router และ TanStack React Query บน Vite มีหน้าภาพรวม คลอง แม่น้ำ ฝน กราฟย้อนหลัง แผนที่ Windy และแบบจำลอง |
| การอ่านข้อมูล | `src/config.js`, `src/data-sources.js` กำหนดสถานีและ URL ส่วน `src/data/` แปลง JSON ของ POPNIX ที่ฝั่งเบราว์เซอร์ ใช้ relay origin เดียวกันเป็นค่าเริ่มต้น และตั้ง direct ได้ |
| ต้นทาง | POPNIX overview/history/river/rain/roads ใช้ GET และ BMA rain ใช้ POST แบบอ่านข้อมูลเพื่อฉากฝน 5 นาที ระดับน้ำ BMA Direct ยังไม่มีใน runtime |
| การแคช | React Query และ localStorage เก็บผลตามคีย์ endpoint มี stale/fallback และ retry เมื่อเหมาะสม แต่หลายหน้าร้องขอคนละ endpoint ค่า refresh ตั้งต้น 60 วินาทีและ refetch เมื่อ focus ฝั่ง server มี Map จำกัด 64 รายการและรวมคำขอ POPNIX ตาม URL ส่วน BMA rain มี cache/pending แยก |
| ความสด | UI อิงเวลาวัดและสถานะต้นทาง ระยะคลอง 45 นาที ฝนและแม่น้ำ 60 นาที การเลือกแหล่งน้ำ แผน failover และสถานะกลางสำหรับทุก client ยังไม่อยู่ฝั่ง server |
| Platform | `server/index.js` ใช้ Node HTTP เสิร์ฟ `dist/` และ API ส่วน Vite dev/preview ลงทะเบียน middleware แยก Vercel ใช้ไฟล์ใน `api/` และ SPA rewrite เว้น API/assets กำหนด maxDuration 20 วินาที |
| LINE | `POST /api/alerts/line` ใช้ bearer key, validation, ขนาด body จำกัด และ LINE retry key ผู้เรียกเป็นคนตัดสินใจส่ง ยังไม่มี scheduler, threshold state หรือประวัติการส่งแบบถาวร |
| ความเสี่ยง | legacy relay อาศัยค่าควบคุมจากต้นทางและเคยส่ง JSON error ต้นทางถึง client โดยตรง ตัวรับข้อมูลไม่มีเพดานขนาด JSON กลาง BMA rain กำหนด public cache เอง ส่วน POPNIX 429 มี cooldown อยู่แล้ว API ใช้ URL คงที่และปิด redirect ไม่มีการเปิด CORS แบบ wildcard ที่ backend |
| สิ่งที่เก็บไว้ | ใช้ React/Vite, Node HTTP, same-origin API, สถานีหลัก 22, แม่น้ำ bma:76, ช่วงประวัติเดิม, scene rain, ที่มาแผนที่/อากาศ, แบบจำลองแยก, และ manual LINE route |

## ผลก่อนแก้โค้ด

รัน `npm run lint`, `npm test` และ `npm run build` ด้วย Node v25.4.0 และ npm 11.7.0 สำเร็จทั้งหมด เทสต์ผ่าน 30 รายการ Build แปลง 2,456 modules ด้วย Vite 7.3.8 และสร้าง `dist/` ใช้เวลา build ที่ Vite รายงาน 3.06 วินาที Node แจ้งเตือนพารามิเตอร์ localStorage จากสภาพแวดล้อมระหว่างเทสต์โดยไม่ทำให้เทสต์ล้มเหลว

ข้อกำหนด Node ใน package และ lockfile คือ `^20.19.0 || >=22.12.0` ส่วนที่เคยตรวจสอบแหล่งข้อมูลบันทึกไว้ใน [เอกสารต้นทางเดิม](data-sources.md) และ [การเปรียบเทียบเดิม](api-comparison.md)
