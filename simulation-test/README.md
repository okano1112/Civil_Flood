# หน้าทดสอบการจำลอง BimClub

รัน `npm run dev` แล้วเปิดเมนู **ทดสอบการจำลอง** หรือเข้า `/simulation-test` บน URL ที่ Vite แสดง หน้านี้ใช้ตอนพัฒนา และแยกออกจากหน้าจำลอง `/simulation` ที่ผู้ใช้ทั่วไปใช้

## ดูตัวอย่างการ์ดและส่งเข้ามือถือ

1. กด **ดูตัวอย่าง Flex · เฝ้าระวัง** เพื่อเปิดการ์ดบนหน้าเว็บ ตัวอย่างมีป้าย **[ทดสอบจำลอง]** พร้อมกราฟหน้าตัดกำกับชื่อและค่าของเส้น ระดับน้ำ 0.90 ม.รทก. และส่วนต่างต่ำกว่าเกณฑ์วิกฤต 0.10 ม. กด **JSON ของ Flex Message** หากต้องการดูข้อมูลที่ใช้สร้างการ์ด
2. เมื่อพร้อมส่ง ให้ใช้ token และผู้รับทดสอบใน `.env.local` ตั้ง `ALERT_DRY_RUN=false` คง `ALERTS_ENABLED=false` แล้วเริ่ม Vite ใหม่ กด **ส่ง LINE จริง · เฝ้าระวัง** หนึ่งครั้งเพื่อส่งตัวอย่างเดียวกันไปยังผู้รับที่ตั้งไว้
3. เมื่อ LINE รับคำขอแล้ว ให้เปิดแชตของผู้รับเพื่อดูการ์ดจริง ขนาดอักษรและการจัดวางอาจต่างจากตัวอย่างบนเว็บตามรุ่นของแอป [คู่มือการ์ดแจ้งเตือน LINE](../docs/LINE_FLEX_CARD.md)

## กดทดสอบและอ่านผล

- **ทดสอบครบทุกขั้น** ไล่จากระดับปกติ → ถึงเกณฑ์เตือน → น้ำล้นขอบคลอง → น้ำท่วมที่จุดวัดสมมติ SPU → กลับสู่ปกติ ระบบแสดง HTTP status ของ API ระดับน้ำ ค่าที่อ่านได้ ระดับเหนือตลิ่ง และข้อความที่ส่งเข้า LINE จำลอง
- **ทดสอบทีละกรณี** ใช้ดูผลของฉากเดียว รวมถึงผลเมื่อ API ระดับน้ำล่ม หรือ LINE จำลองปฏิเสธคำขอ
- **รายงานประจำวัน** ใช้เวลาจำลอง 08:00 น. หลังเวลาเริ่มส่งรายงาน 07:00 น. ตามเวลาไทย ระดับน้ำอยู่ในเกณฑ์ปกติและพยากรณ์จำลองให้โอกาสฝน 65% กับฝนสะสม 4.5 มม. ข้อความที่จับได้ใช้ตรวจรูปแบบรายงานของระบบ
- **ล้างผลทดสอบ** เคลียร์ผลบนหน้าจอ ทุกรอบใช้สถานะในหน่วยความจำของรอบนั้น และข้อมูลหายเมื่อโหลดหน้าใหม่

ข้อมูลน้ำมาจาก JSON สมมติที่ป้อนให้ตัวอ่าน API ของระบบ ข้อความ LINE วิ่งผ่านกฎแจ้งเตือนเดิมแล้วถูกจับไว้ในหน่วยความจำ ฉากน้ำล้นและค่าความลึก SPU เป็นคนละค่า ระดับคลองเกินตลิ่งจึงขึ้นว่า “น้ำล้น” ส่วนการท่วมที่จุด SPU แสดงจากความลึกสมมติที่กำหนดไว้ในแต่ละกรณี ผลหน้านี้ใช้ตรวจการทำงานของซอฟต์แวร์

ในชุดทดสอบครบทุกขั้น ระบบสร้างข้อความเมื่อถึงเกณฑ์เตือน เข้าระดับวิกฤต และกลับสู่ปกติ ข้อความเตือนและวิกฤตแสดงค่าที่วัดเทียบกับเกณฑ์ที่ใช้ตัดสิน ขั้นที่น้ำท่วมจุดวัดยังอยู่ในระดับวิกฤตเดิม จึงใช้ตรวจว่าระบบระงับแจ้งเตือนซ้ำ ส่วนการทดสอบ LINE ขัดข้องแสดงผลการตัดสินใจ `retry` ของรอบนั้น

## ทดสอบการ์ด LINE ใน Postman

1. รัน `npm run dev` แล้วเปิด `/simulation-test` กด **ดาวน์โหลด Postman Collection** หรือใช้ไฟล์ [Flood-SPU.postman_collection.json](Flood-SPU.postman_collection.json) ในโปรเจกต์
2. เปิด Postman Desktop กด **Import** แล้วเลือกไฟล์ ตรวจ `baseUrl` ใน **Variables** ของ Collection ให้ตรงกับ URL ของ Vite เช่น `http://localhost:5173` [คู่มือ Import ของ Postman](https://learning.postman.com/docs/getting-started/importing-and-exporting/importing-data/)
3. เปิด **ดูตัวอย่าง Flex → ตัวอย่าง Flex · เฝ้าระวัง** กด **Send** แล้วเปิดแท็บ **Visualize** หรือดู JSON ที่ `flexMessage` หากต้องการดูด้วยตัวเรนเดอร์ของ LINE ให้คัดลอก `flexMessage.contents` ไปที่ **View as JSON** ของ LINE Flex Message Simulator กลุ่มดูตัวอย่างใช้ข้อมูลสมมติและทำงานได้แม้ `ALERT_DRY_RUN=true` [Postman Visualizer](https://learning.postman.com/docs/use/send-requests/response-data/visualizer) · [LINE Flex Message Simulator](https://developers.line.biz/en/docs/messaging-api/using-flex-message-simulator/)
4. เมื่อพร้อมทดสอบเข้ามือถือ ตั้ง `ALERT_DRY_RUN=false` ใน `.env.local` และดูว่า `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_TARGET_ID` และ `LINE_ALERT_API_KEY` มีค่าแล้ว จากนั้นเริ่ม Dev Server ใหม่ คง `ALERTS_ENABLED=false` เพื่อทดสอบแบบส่งครั้งเดียวได้
5. ตั้งตัวแปร `lineAlertApiKey` ใน Postman เป็นค่าของ `LINE_ALERT_API_KEY` จาก `.env.local` เก็บเป็น local value บนเครื่อง ในโฟลเดอร์ **ส่ง LINE จริง · กด Send ทีละรายการ** เลือกคำขอเดียวแล้วกด **Send** คำขอใช้ Bearer key และปล่อย **Body** ว่าง หากได้ `200` กับ `status: accepted` ให้ตรวจแชตของผู้รับที่ตั้งไว้ การ์ดมีป้าย **ทดสอบจำลอง** [Postman Variables](https://learning.postman.com/docs/use/send-requests/variables/variables/)
6. หลังลองส่งจริงเสร็จ ตั้ง `ALERT_DRY_RUN=true` แล้วเริ่ม Dev Server ใหม่เพื่อปิดการส่งเข้ามือถือ

| กรณี | `scenario` | ค่าที่ใช้ทดสอบ |
| --- | --- | --- |
| เฝ้าระวัง | `warning` | 0.90 ม.รทก. เทียบเกณฑ์เตือน 0.80 ม.รทก. |
| วิกฤตและน้ำล้น | `overflow` | 1.15 ม.รทก. เทียบเกณฑ์วิกฤต 1.00 ม.รทก. |
| รายงานประจำวัน | `daily` | 0.70 ม.รทก. และพยากรณ์ฝนจำลอง 65% |

ทั้งสองเส้นทางรับ `POST` และใช้ query string เช่น `?scenario=warning&format=flex` เส้นทางดูตัวอย่างคือ `/api/simulation-test` ส่วนเส้นทางส่งจริงคือ `/api/simulation-test/send-line` คำขอส่งจริงอนุญาตเฉพาะที่อยู่ loopback ของเครื่อง Dev Server ใน Postman Desktop ให้ปล่อยส่วน `Origin` ว่างเพื่อใช้วิธีตรวจ Bearer key

การกดส่งแต่ละครั้งสร้างข้อความหนึ่งรายการ ใช้ผู้รับที่ตั้งในเครื่อง และแยกจากไฟล์สถานะของ worker จริง การทดสอบครบทุกขั้นยังใช้ mock ตามเดิม

## ภาพหน้าตัดคลองในการ์ดทดสอบ

การ์ดทดสอบใช้กราฟแบบย่อจากหัวข้อ **หน้าตัดคลองและฝนใกล้สถานี** ในหน้า `/water` โดยนำข้อมูลจำลองมาวาดเป็น Flex JSON ชื่อและค่ากำกับเส้นระบุระดับน้ำ ตลิ่ง เกณฑ์เตือน เกณฑ์วิกฤต และท้องคลองเท่าที่กรณีนั้นมี หน้าเว็บ Postman และข้อความ LINE ใช้ข้อมูลการ์ดชุดเดียวกัน [ดูวิธีเปิดกราฟต้นแบบ](../docs/LINE_FLEX_CARD.md#ดูกราฟต้นแบบบนเว็บไซต์)

- ตั้ง `LINE_PUBLIC_BASE_URL=https://flood.example.com` เพื่อเพิ่มปุ่ม **เปิดแบบจำลอง** ที่ระดับตรงกับกรณี เช่น `/simulation?stage=15` สำหรับวิกฤต
- ตั้ง `LINE_TEST_IMAGE_URL=https://images.example.com/flood/canal-cross-section.png` เมื่อต้องการใช้ไฟล์ PNG สาธารณะแทนกราฟที่วาดจาก Flex JSON ค่านี้มีผลเฉพาะการ์ดทดสอบ

หากใช้ไฟล์ภาพเอง ให้ลองเปิด URL ภาพผ่านอินเทอร์เน็ตหรือแท็บส่วนตัว ตรวจว่าตอบ `200` และ `Content-Type: image/png` โดยไม่ต้องล็อกอิน คำขอ POST จาก Postman เข้าหา Vite ในเครื่องผ่าน HTTP ได้ ส่วน LINE โหลดไฟล์ภาพจาก HTTPS สาธารณะ [LINE Flex Image](https://developers.line.biz/en/reference/messaging-api/nojs/#f-image) · [ตั้งค่าการ์ดสำหรับรายงานอัตโนมัติ](../docs/LINE_ALERT_SETUP.md)

## ถอดออกเมื่อใช้งานเสร็จ

1. ใน [src/main.jsx](../src/main.jsx) เอาการโหลด `SimulationTestPage` และ route `simulation-test` ออก
2. ใน [src/components/Layout.jsx](../src/components/Layout.jsx) เอาลิงก์เมนู `/simulation-test` ที่อยู่ในเงื่อนไข `import.meta.env.DEV` ออก
3. ใน [vite.config.js](../vite.config.js) เอา import `createSimulationTestApi`, เงื่อนไข `includeSimulation` และบรรทัดลงทะเบียน middleware ทดสอบออก ให้ `configureServer` เรียก `registerApiMiddleware(server)`
4. ลบโฟลเดอร์ `simulation-test/` แล้วรัน `npm test` และ `npm run build`

ตัวหน้าและ API ทดสอบเปิดเฉพาะ Vite dev server การดูผลจำลองใช้งานได้ทันที ส่วนปุ่มส่งจริงใช้ Token กับผู้รับใน `.env.local`
