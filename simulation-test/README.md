# หน้าทดสอบการจำลอง BimClub

หลังเผยแพร่เวอร์ชันนี้ เปิดหน้าทดสอบบนเว็บจริงผ่านลิงก์ตรง ในเครื่องพัฒนาให้รัน `npm run dev` แล้วเปิดเมนู **ทดสอบการจำลอง** หรือไปที่ `/simulation-test` บน URL ที่ Vite แสดง [หน้าทดสอบ BimClub บน Vercel](https://civil-flood.vercel.app/simulation-test)

## ดูตัวอย่างการ์ด

กด **ดูตัวอย่าง Flex · เฝ้าระวัง** เพื่อเปิดการ์ดในหน้าเว็บ ตัวอย่างมีป้าย **[ทดสอบจำลอง]** พร้อมกราฟหน้าตัดกำกับชื่อและค่าของเส้น ระดับน้ำ 0.70 ม.รทก. และส่วนต่างต่ำกว่าเกณฑ์วิกฤต 0.10 ม. กด **JSON ของ Flex Message** หากต้องการดูข้อมูลที่ใช้สร้างการ์ด การดูตัวอย่างใช้ข้อมูลจำลองและแสดงผลในเบราว์เซอร์ทันที

## ส่ง Broadcast ถึงเพื่อนทั้งหมด

1. ใน `.env.local` ใช้ `LINE_CHANNEL_ACCESS_TOKEN` ของ LINE OA **SPU เตือนระดับ** (`@618gedwt`) ที่ตั้งไว้ แล้วกำหนด `LINE_TEST_BROADCAST_ENABLED=true` และ `ALERT_DRY_RUN=false` เปิด Vite ด้วย `npm run dev -- --host 127.0.0.1` จากนั้นเปิด `/simulation-test` ที่พอร์ตที่ Vite แสดง
2. หากส่งจากเว็บจริง กด **เปิดหน้าส่งบนเว็บจริง** จากหน้าในเครื่อง ระบบจะเปิดลิงก์ผู้ดูแลบน `civil-flood.vercel.app/simulation-test` ในเบราว์เซอร์เดิม เปิดลิงก์ภายใน 5 นาทีเพื่อรับสิทธิ์ส่งในเบราว์เซอร์เป็นเวลา 8 ชั่วโมง สำหรับการส่งจากเครื่องให้ใช้หน้า Vite ต่อได้เลย
3. เลือก **ดูตัวอย่าง Flex** ของกรณีที่ต้องการ กด **ส่งการ์ดนี้ถึงเพื่อนทั้งหมด** ตรวจกรณีและผู้รับ แล้วกด **ยืนยันส่ง LINE จริง** ระบบใช้โทเคนฝั่งเซิร์ฟเวอร์โดยไม่ต้องกรอกคีย์หรือระบุ `LINE_TARGET_ID`

โปรเจกต์ `civil-flood` บน Vercel ใช้ `LINE_CHANNEL_ACCESS_TOKEN` ค่าเดียวกับเครื่อง ตั้งเป็น Secret ใน Production และตั้ง `LINE_TEST_BROADCAST_ENABLED=true` กับ `ALERT_DRY_RUN=false` ใน Production แล้ว Redeploy เพื่อให้เว็บยืนยันลิงก์และส่งจาก OA เดียวกัน หน้าเว็บจริงเปิดให้ทุกคนดูตัวอย่างได้ และแสดงปุ่มส่งเฉพาะในเบราว์เซอร์ที่ได้รับสิทธิ์ ลิงก์ผู้ดูแลใช้เปิดสิทธิ์ส่ง จึงควรเก็บไว้กับผู้ดูแลเท่านั้น [หน้าจำลองบนเว็บจริง](https://civil-flood.vercel.app/simulation-test) · [การตั้ง Environment Variables บน Vercel](https://vercel.com/docs/environment-variables)

### เมื่อเพื่อนไม่ได้รับการ์ด

- ให้เพื่อนเปิด LINE บนมือถือ เพิ่ม **SPU เตือนระดับ** (`@618gedwt`) เป็นเพื่อนก่อนส่ง และตรวจว่าไม่ได้บล็อกบัญชี หาก LINE ไม่มีเสียงแจ้งเตือน ให้ลองเปิดแชตของ OA โดยตรง [เปิดบัญชี SPU เตือนระดับ](https://line.me/R/ti/p/%40618gedwt)
- ใช้ **ส่งการ์ดนี้ถึงเพื่อนทั้งหมด** จากใต้ตัวอย่างการ์ด การกด **ส่งเข้าแชตเดียว** เป็น Push ไปยังผู้รับที่ตั้งค่าไว้ ส่วนการ์ดจาก Broadcast จะมีป้าย **[ทดสอบจำลอง]** [LINE Broadcast API](https://developers.line.biz/en/reference/messaging-api/#send-broadcast-message)
- **LINE รับคำขอ Broadcast แล้ว** หมายถึง LINE รับคำขอส่ง ให้ตรวจการ์ดในแชตของผู้รับเพื่อยืนยันผลรายคน หากระบบแจ้งโควตาไม่พอ ให้ตรวจโควตาที่เหลือใน LINE Official Account Manager เพราะ LINE คิดจำนวนข้อความตามจำนวนผู้รับ [การนับโควตา LINE](https://developers.line.biz/en/docs/messaging-api/pricing/)

การส่งตามเงื่อนไขและตารางเวลาของ worker ตั้งค่าแยกจากปุ่มนี้ [คู่มือ LINE OA และ worker](../docs/LINE_ALERT_SETUP.md#broadcast-ถึงเพื่อนทั้งหมด)

## ส่งการ์ดทดสอบเข้ามือถือ

1. **เครื่องพัฒนา** ตั้ง `LINE_CHANNEL_ACCESS_TOKEN` และ `ALERT_DRY_RUN=false` ใน `.env.local` แล้วกำหนดผู้รับและเริ่ม Vite ใหม่ เปิดหน้าผ่าน `localhost` หรือ `127.0.0.1` เพื่อส่งจากเบราว์เซอร์โดยไม่กรอกคีย์
2. กด **ส่งเข้าแชตเดียว · เฝ้าระวัง** เพื่อส่งการ์ด **[ทดสอบจำลอง]** ไปยังแชตที่ตั้งไว้ ผล `accepted` หมายถึง LINE รับคำขอ ให้ตรวจดูในแชตของผู้รับ [เงื่อนไข Push Message ของ LINE](https://developers.line.biz/en/reference/messaging-api/#send-push-message)

การส่งการ์ดทดสอบเข้าแชตเดียวผ่าน Postman บนเว็บใช้ `LINE_TEST_API_KEY`, `ALERT_DRY_RUN=false` และผู้รับที่ตั้งไว้ฝั่งเซิร์ฟเวอร์ หากต้องการส่งถึงเพื่อนทั้งหมด ให้ใช้ [ปุ่ม Broadcast](#ส่ง-broadcast-ถึงเพื่อนทั้งหมด)

การส่งทดสอบแบบแชตเดียวใช้ `LINE_TEST_TARGET_ID` ก่อน หากเว้นว่างจะใช้ `LINE_TARGET_ID` เลือก User ID ของเพื่อนใน Messaging API สำหรับส่งส่วนตัว หรือ Group ID ของกลุ่มที่มีทั้งเพื่อนและ LINE Official Account สำหรับส่งให้ทีม [การหา User ID](https://developers.line.biz/en/docs/messaging-api/getting-user-ids/) · [การส่งเข้าแชตกลุ่ม](https://developers.line.biz/en/docs/messaging-api/group-chats/)

## กดทดสอบและอ่านผล

- **ทดสอบครบทุกขั้น** ไล่จากระดับปกติ → ถึงเกณฑ์เตือน → น้ำล้นขอบคลอง → น้ำท่วมที่จุดวัดสมมติ SPU → กลับสู่ปกติ ระบบแสดง HTTP status ของ API ระดับน้ำ ค่าที่อ่านได้ ระดับเหนือตลิ่ง และข้อความที่ส่งเข้า LINE จำลอง
- **ทดสอบทีละกรณี** ใช้ดูผลของฉากเดียว รวมถึงผลเมื่อ API ระดับน้ำล่ม หรือ LINE จำลองปฏิเสธคำขอ
- **รายงานประจำวัน** ใช้เวลาจำลอง 08:00 น. หลังเวลาเริ่มส่งรายงาน 07:00 น. ตามเวลาไทย ระดับน้ำอยู่ในเกณฑ์ปกติและพยากรณ์จำลองให้โอกาสฝน 65% กับฝนสะสม 4.5 มม. ข้อความที่จับได้ใช้ตรวจรูปแบบรายงานของระบบ
- **ล้างผลทดสอบ** เคลียร์ผลบนหน้าจอ ทุกรอบใช้สถานะในหน่วยความจำของรอบนั้น และข้อมูลหายเมื่อโหลดหน้าใหม่

ข้อมูลน้ำมาจาก JSON สมมติที่ป้อนให้ตัวอ่าน API ของระบบ ข้อความ LINE วิ่งผ่านกฎแจ้งเตือนเดิมแล้วถูกจับไว้ในหน่วยความจำ ฉากน้ำล้นและค่าความลึก SPU เป็นคนละค่า ระดับคลองเกินตลิ่งจึงขึ้นว่า “น้ำล้น” ส่วนการท่วมที่จุด SPU แสดงจากความลึกสมมติที่กำหนดไว้ในแต่ละกรณี ผลหน้านี้ใช้ตรวจการทำงานของซอฟต์แวร์

ในชุดทดสอบครบทุกขั้น ระบบสร้างข้อความเมื่อถึงเกณฑ์เตือน เข้าระดับวิกฤต และกลับสู่ปกติ ข้อความเตือนและวิกฤตแสดงค่าที่วัดเทียบกับเกณฑ์ที่ใช้ตัดสิน ขั้นที่น้ำท่วมจุดวัดยังอยู่ในระดับวิกฤตเดิม จึงใช้ตรวจว่าระบบระงับแจ้งเตือนซ้ำ ส่วนการทดสอบ LINE ขัดข้องแสดงผลการตัดสินใจ `retry` ของรอบนั้น

## ทดสอบการ์ด LINE ใน Postman

1. เปิด `/simulation-test` กด **ดาวน์โหลด Postman Collection** หรือใช้ [ไฟล์ Collection ในโปรเจกต์](Flood-SPU.postman_collection.json) จากนั้นเปิด Postman Desktop และกด **Import** [คู่มือ Import ของ Postman](https://learning.postman.com/docs/getting-started/importing-and-exporting/importing-data/)
2. ตั้ง `baseUrl` ใน **Variables** เป็น origin ของเว็บที่ใช้ทดสอบ เช่น `https://civil-flood.vercel.app` สำหรับเว็บจริง หรือ `http://localhost:5173` สำหรับ Vite
3. เปิด **ดูตัวอย่าง Flex → ตัวอย่าง Flex · เฝ้าระวัง** กด **Send** แล้วเปิดแท็บ **Visualize** หรือดู JSON ที่ `flexMessage` หากต้องการดูด้วยตัวเรนเดอร์ของ LINE ให้คัดลอก `flexMessage.contents` ไปที่ **View as JSON** ของ LINE Flex Message Simulator [Postman Visualizer](https://learning.postman.com/docs/use/send-requests/response-data/visualizer) · [LINE Flex Message Simulator](https://developers.line.biz/en/docs/messaging-api/using-flex-message-simulator/)
4. เมื่อพร้อมส่งจริง ให้ตั้งตัวแปร `lineAlertApiKey` เป็นค่า `LINE_TEST_API_KEY` สำหรับเว็บจริง หรือค่า `LINE_ALERT_API_KEY` จาก `.env.local` สำหรับ Vite เก็บเป็น local value บนเครื่อง แล้วเลือกคำขอหนึ่งรายการในโฟลเดอร์ **ส่ง LINE จริง · กด Send ทีละรายการ** [Postman Variables](https://learning.postman.com/docs/use/send-requests/variables/variables/)
5. ปล่อย **Body** ว่าง สำหรับ Vite ให้ปล่อย `Origin` ว่างเพื่อให้เซิร์ฟเวอร์ตรวจ Bearer key จาก Postman กด **Send** หากได้ `200` กับ `status: accepted` ให้ตรวจแชตของผู้รับที่ตั้งไว้

| กรณี | `scenario` | ค่าที่ใช้ทดสอบ |
| --- | --- | --- |
| เฝ้าระวัง | `warning` | 0.70 ม.รทก. เทียบเกณฑ์เตือน 0.70 ม.รทก. |
| วิกฤตและน้ำล้น | `overflow` | 0.95 ม.รทก. เทียบเกณฑ์วิกฤต 0.80 ม.รทก. |
| รายงานประจำวัน | `daily` | 0.50 ม.รทก. และพยากรณ์ฝนจำลอง 65% |

ทั้งสองเส้นทางรับ `POST` และใช้ query string เช่น `?scenario=warning&format=flex` เส้นทางดูตัวอย่างคือ `/api/simulation-test` และเส้นทางส่งจริงคือ `/api/simulation-test/send-line` การส่งจริงผ่าน Vite ใช้ loopback ของเครื่อง Dev Server ส่วนบนเว็บจริงใช้ Bearer `LINE_TEST_API_KEY`

คำขอส่งจริงใน Postman สร้างข้อความหนึ่งรายการสำหรับผู้รับที่ตั้งไว้ฝั่งเซิร์ฟเวอร์ การทดสอบครบทุกขั้นใช้ข้อมูลและ LINE จำลองในหน่วยความจำ

## ภาพหน้าตัดคลองในการ์ดทดสอบ

การ์ดทดสอบใช้กราฟแบบย่อจากหัวข้อ **หน้าตัดคลองและฝนใกล้สถานี** ในหน้า `/water` โดยนำข้อมูลจำลองมาวาดเป็น Flex JSON ชื่อและค่ากำกับเส้นระบุระดับน้ำ ตลิ่ง เกณฑ์เตือน เกณฑ์วิกฤต และท้องคลองเท่าที่กรณีนั้นมี หน้าเว็บ Postman และข้อความ LINE ใช้ข้อมูลการ์ดชุดเดียวกัน [ดูวิธีเปิดกราฟต้นแบบ](../docs/LINE_FLEX_CARD.md#ดูกราฟต้นแบบบนเว็บไซต์)

- ตั้ง `LINE_PUBLIC_BASE_URL=https://flood.example.com` เพื่อเพิ่มปุ่ม **เปิดแบบจำลอง** ที่ระดับตรงกับกรณี เช่น `/simulation?stage=15` สำหรับวิกฤต
- ตั้ง `LINE_TEST_IMAGE_URL=https://images.example.com/flood/canal-cross-section.png` เมื่อต้องการใช้ไฟล์ PNG สาธารณะแทนกราฟที่วาดจาก Flex JSON ค่านี้มีผลเฉพาะการ์ดทดสอบ

หากใช้ไฟล์ภาพเอง ให้ลองเปิด URL ภาพผ่านอินเทอร์เน็ตหรือแท็บส่วนตัว ตรวจว่าตอบ `200` และ `Content-Type: image/png` โดยไม่ต้องล็อกอิน คำขอ POST จาก Postman เข้าหา Vite ในเครื่องผ่าน HTTP ได้ ส่วน LINE โหลดไฟล์ภาพจาก HTTPS สาธารณะ [LINE Flex Image](https://developers.line.biz/en/reference/messaging-api/nojs/#f-image) · [ตั้งค่าการ์ดสำหรับรายงานอัตโนมัติ](../docs/LINE_ALERT_SETUP.md)

## ปิดการส่งทดสอบเข้ามือถือ

- หากต้องการปิดการส่งจริงทุกแบบจากเว็บ ให้ตั้ง `ALERT_DRY_RUN=true` ใน Production ของโปรเจกต์ Vercel แล้ว deploy ใหม่ หากต้องการปิดเฉพาะการส่งเข้าแชตเดียวผ่าน Postman ให้เอา `LINE_TEST_API_KEY` ออก หรือปิดเฉพาะ Broadcast ด้วย `LINE_TEST_BROADCAST_ENABLED=false` แล้ว deploy ใหม่
- หากต้องการหยุดสร้างลิงก์ผู้ดูแลและปิด Broadcast ในเครื่อง ให้ตั้ง `LINE_TEST_BROADCAST_ENABLED=false` แล้วเริ่ม Vite ใหม่ สิทธิ์บนเว็บของเบราว์เซอร์ที่เปิดลิงก์ไว้จะหมดอายุตามกำหนด
- ในเครื่องพัฒนา ให้ตั้ง `ALERT_DRY_RUN=true` แล้วเริ่ม Vite ใหม่
