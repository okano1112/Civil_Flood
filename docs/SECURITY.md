# Security และ reliability review

ตรวจ JavaScript, React/Vite, native Node HTTP, เส้นทาง Vercel และ LINE Messaging API ตามขอบเขตของ repository ผลนี้รวม code review และ automated tests การยืนยันบน infrastructure จริงอยู่ใน [TEST_REPORT](TEST_REPORT.md)

| ระดับ | สิ่งที่ตรวจและการแก้ไข |
| --- | --- |
| สูง S-01 | `server/alerts/check-api.js` รับ POST พร้อม bearer key และจำกัด body การตรวจอัตโนมัติปิดในค่า default ใช้ state ถาวร และรองรับ dry-run แยก state ของการส่งจริง |
| สูง S-02 | คง token, target ID และ API key ฝั่ง server เท่านั้น dotenv ถูก ignore ตัวแปร public มีเฉพาะ `VITE_` ที่ระบุในตัวอย่าง ห้ามเขียนค่าจริงลง repo, log หรือคำสั่งที่แชร์ได้ |
| กลาง S-03 | `server/providers/http.js` จำกัดปลายทางตาม allowlist, รองรับแค่ HTTPS, ไม่ตาม redirect, จำกัด JSON 2 MiB สำหรับ POPNIX และ BMA ฝน, 4 MiB สำหรับ BMA ระดับน้ำ, ตรวจ Content-Type, timeout และคืนข้อความ generic บน API การเปลี่ยน upstream ทำผ่านการแก้ adapter |
| กลาง S-04 | `server/monitoring-api.js` รับ GET และตรวจ query ซ้ำ/แปลกปลอม น้ำย้อนหลังจำกัดสถานี 22 และ 4 ช่วงเดิม route legacy มีช่วงและรูปแบบ ID คงที่ ป้องกัน cache poisoning ด้วยคีย์ canonical และ validation ก่อนให้ CDN |
| กลาง S-05 | cache มีขนาดจำกัดและ coalescing, POPNIX จำกัด upstream concurrent ต่อ client, provider cooldown เคารพ Retry-After, error/partial/alert/admin ไม่ถูก CDN แชร์ ปริมาณ HTTP จากผู้ใช้ยังขึ้นกับ edge หรือ reverse proxy ของผู้ดูแล |
| กลาง S-06 | ข้อมูลจาก upstream ถูกใส่ในองค์ประกอบ React ตาม field ที่อนุญาต URL สำหรับแหล่งข้อมูล แผนที่และ iframe มาจาก config แอปใช้ same-origin backend และไม่เปิด CORS wildcard |
| ต่ำ S-07 | provider และ alert logs ใช้ field คงที่โดยไม่รวม secret, upstream error body, ผู้รับ LINE หรือข้อมูลผู้เข้าชม `npm audit --json` ตรวจ lockfile กับ registry แล้วรายงาน 0 advisory ณ รอบตรวจ |

## สิทธิ์เข้าถึงแบบจำลอง

หน้า `/water` ใช้ข้อมูลสถานีสาธารณะ ส่วน `/simulation` ตรวจเซสชันก่อนแสดงเมนูและหน้าจำลองในทุกสภาพแวดล้อม ผู้ดูแลทุกบทบาทที่ได้รับอนุญาตสามารถเข้าใช้หลัง [ล็อกอินด้วย Google](ADMIN_SETUP.md)

[บัญชีเดี่ยว](CAMPUS_FLOOD.md#ตั้งบัญชีชื่อผู้ใช้และรหัสผ่าน) ใช้แฮช scrypt ของชื่อผู้ใช้และรหัสผ่านร่วมกันและคุกกี้ลงนามอายุ 2 ชั่วโมง ใช้ได้กับหน้าจำลอง เมื่อเปิด `SIMULATION_LINE_ENABLED=true` และไม่ได้บังคับ Google จะเข้าถึง preview และ broadcast ตามสวิตช์ส่งที่เปิดไว้ โดยไม่มีสิทธิ์จัดการสมาชิก ดูประวัติ หรือแก้การตั้งค่าบัญชีอื่น

`GET /api/simulation` รับสิทธิ์นำเสนอข้างต้น หรือถ้าใช้ Google จะตรวจคุกกี้ที่เซิร์ฟเวอร์ลงลายเซ็นและตรวจสิทธิ์ปัจจุบันด้วย `server/admin/access.js` เช่นเดียวกับ `/api/admin` คำขอที่ไม่มีสิทธิ์จะไม่ได้รับผลจำลอง แม้เปิดลิงก์ตรงหรือระบุ `view=page` หากตรวจสิทธิ์ไม่ได้ ระบบจะปิดการเข้าถึง ผลตอบกลับกำหนด `private, no-store` และปิดแคชของ Vercel CDN ดู [สถานะ HTTP](API_REFERENCE.md#จำลองน้ำล้น)

## เมื่อเปิดสภาพแวดล้อมจริง

จำกัดการเข้าถึงเครือข่ายของ scheduler และปลายทาง LINE ให้ใช้ HTTPS พร้อมกติกาขนาด request และ rate limit ของ Nginx/Vercel ตามภาระงาน ดู [Oracle](DEPLOY_ORACLE.md) และ [Vercel](DEPLOY_VERCEL.md) กำหนดไฟล์เก็บข้อมูลของแต่ละ service แยกกันและตั้งสิทธิ์เจ้าของบัญชี service หมุน API key/token หากรั่วและตรวจ used quota ใน LINE Official Account

Public GET ใช้เพื่ออ่านข้อมูล cache และ log ที่คืนเป็นสถานะระดับ process คง `cache-control: no-store` สำหรับ status แม้เป็น public หากต้องเปิด dashboard ให้โดเมนอื่นใช้ ให้ใช้ same-origin reverse proxy หรือพิจารณานโยบาย CORS ตามโดเมนที่ระบุ ตรวจข้อกำหนด CSP ใน Preview พร้อม Leaflet, ECharts และ Windy ก่อนบังคับใช้ตามนโยบายของมหาวิทยาลัย
