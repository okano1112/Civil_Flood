# การ์ดแจ้งเตือนระดับน้ำบน LINE

BimClub ใช้ LINE Flex Message แสดงกราฟหน้าตัดคลองบางบัว ระดับน้ำ ป้ายสถานะ ส่วนต่างจากเกณฑ์วิกฤต และปุ่ม **เปิด Live Dashboard** ในข้อความเดียว LINE วาดกราฟและปุ่มจาก JSON ขนาดตัวอักษรและการจัดวางอาจต่างกันเล็กน้อยตามอุปกรณ์และรุ่นของแอป [คู่มือ Flex Message ของ LINE](https://developers.line.biz/en/docs/messaging-api/using-flex-messages/)

## ข้อมูลในการ์ด

- **สีและสถานะ** การ์ดเฝ้าระวังใช้หัวสีส้ม การ์ดวิกฤตใช้หัวสีแดง และการ์ดน้ำลดต่ำกว่าเกณฑ์ใช้หัวสีเขียว การ์ดแสดงค่าที่สถานีวัด หน่วยอ้างอิง เวลาวัด แหล่งข้อมูล และคำแนะนำตามสถานะ
- **ส่วนต่างจากเกณฑ์วิกฤต** คำนวณจากระดับน้ำและเกณฑ์บนหน่วยอ้างอิงเดียวกัน พร้อมระบุว่าต่ำกว่า แตะ หรือสูงกว่าเกณฑ์ การ์ดจริงใช้ค่าตามข้อมูลของรอบที่เกิดเหตุ
- **กราฟหน้าตัดคลองบางบัว** ย่อจากกราฟในหัวข้อ **หน้าตัดคลองและฝนใกล้สถานี** โดยกำกับชื่อและตัวเลขของระดับน้ำ ตลิ่ง เกณฑ์เฝ้าระวัง เกณฑ์วิกฤต และท้องคลองตามค่าที่มี กราฟใช้ระดับตลิ่งที่สถานีระบุก่อน แล้วเลือกตลิ่งซ้ายหรือตลิ่งขวาตามลำดับ [ข้อมูลและสเกลของกราฟ](../src/lib/waterProfile.js)
- **ปุ่มสีเขียว** เปิดหน้า `/water` ของ BimClub เมื่อกำหนดโดเมนแล้ว การ์ดทดสอบมีป้าย **[ทดสอบจำลอง]** และปุ่มเปิดหน้า `/simulation` ตามระดับของกรณีนั้น

รายงานประจำวันและข้อความแจ้งข้อมูลขาดช่วงใช้รูปแบบรายงาน Flex พร้อมรายละเอียดตามประเภทเหตุ รายงานประจำวันแสดงข้อมูลฝนเมื่อมีพยากรณ์

## ภาพคลองบางบัว

การ์ดแจ้งเตือน การ์ดค่าจริงจากหน้า Admin และรายงานประจำวันที่มีข้อมูลระดับน้ำ ตลิ่ง และท้องคลองครบ ใช้ภาพประกอบเดียวกับหน้าเว็บ [ไฟล์ภาพคลองบางบัว](../public/line/bang-bua.jpg) ภาพนี้สร้างขึ้นเพื่อสื่อบรรยากาศชุมชน ตำแหน่งอาคารและความกว้างคลองเป็นการประมาณ อ้างอิงแนวทางเดินและชุมชนจาก [MIT DUSP](https://dusp.mit.edu/news/highlighting-power-neighborhoods-more-equitable-and-resilient-future) และแนวไฟส่องสว่างจาก [คณะวิศวกรรมศาสตร์ ม.ศรีปทุม](https://www.spu.ac.th/fac/engineer/spusoe-pedestrian-routes-and-smart-lighting-systems-development/)

- ป้ายบนอาคารสีขาวใช้ [โลโก้ SPU](../public/spu-logo.png) ที่เว็บและ LINE โหลดแยกจากภาพคลอง อาคารนี้เป็นภาพประกอบของมหาวิทยาลัยศรีปทุม ไม่ได้ระบุหมายเลขอาคารจริง
- ภาพ JPEG แสดงเฉพาะฉากริมคลอง ตัวสร้างการ์ดวาดผนังคอนกรีต ท้องคลอง น้ำ และป้ายตัวเลขจากข้อมูลรอบนั้น เมื่อระดับน้ำสูงกว่าตลิ่ง ส่วนที่ล้นจะขยายเหนือขอบคลอง ถ้าระดับเท่ากัน การ์ดรวมชื่อไว้ที่เส้นเดียวกัน [ตัวสร้างหน้าตัด LINE](../server/alerts/canal-profile.js)
- หากไม่มีโดเมน HTTPS ระบบใช้ฉากเรียบที่วาดด้วย Flex เมื่อข้อมูลตลิ่งหรือท้องคลองไม่พอ การ์ดระดับน้ำจะแสดงเฉพาะเส้นที่มีข้อมูล รายงานประจำวันจะใช้ภาพคลื่นเดิมเมื่อมีโดเมน
- บนเว็บ ฉากหลักเปลี่ยนแสงตามเวลาและแสดงฝนเมื่อมีข้อมูล ส่วนหน้าตัดกับหน้าจำลองน้ำล้นใช้รูปทรงเดียวกัน [หน้าตัดบนเว็บ](../src/components/CanalSection.jsx) ไฟล์ภาพอยู่บนเว็บไซต์เดิมและไม่เพิ่ม Vercel Function

## ดูกราฟต้นแบบบนเว็บไซต์

เปิดหน้า **คลองบางบัว** (`/water`) แล้วกด **หน้าตัดคลองและฝนใกล้สถานี** ป้ายบนกราฟระบุชื่อและค่าของแต่ละเส้นตามหน่วยอ้างอิง เช่น `ม.รทก.` คือเมตรเทียบระดับน้ำทะเลปานกลาง ใต้กราฟมีข้อมูลฝนสะสม 1 ชั่วโมงจากสถานีใกล้เคียงเมื่อมีผลวัดที่ใช้ได้ ส่วนข้อมูลฝนในรายงาน LINE ประจำวันใช้พยากรณ์ของวันนั้น [หน้าเว็บคลองบางบัว](../src/pages/WaterPage.jsx)

## ตั้งค่าเพื่อใช้งาน

ตั้งค่าบน backend หรือ worker ที่มีหน้าที่ส่ง LINE ใช้ `.env.local` เมื่อลองจากเครื่องพัฒนา และใช้ environment ของบริการบน VM เมื่อ deploy จากนั้นเริ่ม process ใหม่เพื่อโหลดค่า [ตัวอย่าง environment](../.env.example) · [คู่มือติดตั้ง Oracle](DEPLOY_ORACLE.md)

| ตัวแปร | วิธีตั้งค่า |
| --- | --- |
| `LINE_MESSAGE_FORMAT` | ตั้งเป็น `flex` เพื่อให้การแจ้งเตือนอัตโนมัติและรายงานประจำวันส่งเป็น Flex |
| `LINE_PUBLIC_BASE_URL` | ใส่ origin HTTPS สาธารณะของ Dashboard เช่น `https://flood.example.org` เพื่อสร้างปุ่มเปิดเว็บและโหลดภาพคลองกับภาพคลื่นสำรอง |
| `LINE_TEST_IMAGE_URL` | ตัวเลือกให้การ์ดทดสอบใช้ URL ภาพ PNG สาธารณะผ่าน HTTPS เว้นว่างเพื่อใช้ภาพคลองพร้อมตัวเลขจาก Flex |
| `LINE_CHANNEL_ACCESS_TOKEN` | ใช้ Channel access token ของ Messaging API ที่เปิดกับ LINE Official Account ของโครงการ |
| `LINE_TARGET_ID` | ID ผู้ใช้หรือกลุ่มของระบบแจ้งเตือน ใช้เป็นผู้รับทดสอบด้วยเมื่อเว้น `LINE_TEST_TARGET_ID` |
| `LINE_TEST_TARGET_ID` | ตัวเลือกระบุ ID ผู้ใช้หรือกลุ่มสำหรับการกดส่งทดสอบโดยเฉพาะ |
| `LINE_TEST_API_KEY` | คีย์ฝั่งเซิร์ฟเวอร์สำหรับเปิดและยืนยันสิทธิ์กดส่งจากหน้าทดสอบบนเว็บ |
| `LINE_ALERT_API_KEY` | ตั้ง Bearer key ของ backend สำหรับ HTTP scheduler และ Postman แยกจาก Channel access token |
| `ALERT_DRY_RUN` | เริ่มด้วย `true` เพื่อดูผลการตรวจโดยไม่ส่ง เปิดเป็น `false` เมื่อจะใช้งานกับผู้รับที่กำหนด |

เก็บ token และ key ใน environment ฝั่ง server ดูวิธีเปิด Messaging API ออก token หา ID ผู้รับ และตั้งค่า worker หรือ scheduler ในคู่มือตั้งค่าระบบ [คู่มือ LINE Alert](LINE_ALERT_SETUP.md) · [Push Message ของ LINE](https://developers.line.biz/en/reference/messaging-api/#send-push-message)

ตัวอย่างค่าเริ่มต้นบนเครื่องพัฒนา ให้แทน `https://flood.example.org` ด้วยโดเมน Dashboard หากต้องการให้การ์ดทดสอบมีปุ่ม **เปิดแบบจำลอง**

```dotenv
LINE_MESSAGE_FORMAT=flex
LINE_PUBLIC_BASE_URL=https://flood.example.org
ALERTS_ENABLED=false
ALERT_DRY_RUN=true
```

หลัง deploy ให้เปิด `/water` และตรวจ `/line/bang-bua.jpg` จากหน้าต่างส่วนตัวบนโดเมนเดียวกัน ภาพต้องเปิดได้โดยไม่ต้องเข้าสู่ระบบและตอบ `200` พร้อม `Content-Type: image/jpeg` สำหรับโลโก้ `/spu-logo.png` และภาพคลื่น `/line/water-wave.png` ให้ตรวจ `image/png` หากได้ `text/html` ให้ตรวจไฟล์และการตั้งค่า SPA rewrite [ข้อกำหนดภาพ Flex](https://developers.line.biz/en/reference/messaging-api/nojs/#f-image) · [คู่มือ Vercel](DEPLOY_VERCEL.md)

## ดูตัวอย่างโดยไม่ส่งจริง

1. เปิด `/simulation-test` บนเว็บตามลิงก์ตรง สำหรับเครื่องพัฒนาให้รัน `npm run dev` แล้วเปิดเมนู **ทดสอบการจำลอง** [หน้าจำลอง LINE บนเว็บจริง](https://civil-flood.vercel.app/simulation-test)
2. กด **ดูตัวอย่าง Flex · เฝ้าระวัง** การ์ดใต้ปุ่มจะแสดงป้าย **[ทดสอบจำลอง]** กราฟหน้าตัดพร้อมชื่อและค่าของเส้น ระดับน้ำ **0.90 ม.รทก.** และส่วนต่าง **ต่ำกว่าเกณฑ์วิกฤต 0.10 ม.** ปุ่มนี้แสดงตัวอย่างในเว็บอย่างเดียว
3. หากใช้ Postman ให้นำเข้า Collection จาก `simulation-test` เลือก **ดูตัวอย่าง Flex → ตัวอย่าง Flex · เฝ้าระวัง** กด **Send** แล้วเปิดแท็บ **Visualize** หรือเรียกจากเทอร์มินัลด้วยคำสั่งด้านล่าง ปรับพอร์ตตามที่ Vite แสดง [คู่มือ Postman ของโครงการ](../simulation-test/README.md)

   ```bash
   curl -fsS -X POST 'http://localhost:5173/api/simulation-test?scenario=warning&format=flex'
   ```

4. เมื่อเลือกกรณีเดียวกัน ตัวอย่างและการส่งจริงใช้ JSON ของการ์ดชุดเดียวกัน เปิด **JSON ของ Flex Message** บนหน้าเว็บหรือดู `flexMessage` ใน Postman แล้วคัดลอกเฉพาะ `flexMessage.contents` ไปยัง **Flex Message Simulator** เพื่อดูด้วยตัวเรนเดอร์ของ LINE [LINE Flex Message Simulator](https://developers.line.biz/flex-simulator/)
5. เมื่อต้องการตรวจโครงสร้างกับ LINE Messaging API โดยไม่ส่งถึงผู้ติดตาม ให้ใส่ออบเจ็กต์ `flexMessage` ไว้ในอาร์เรย์ `messages` แล้วส่ง JSON ไปยัง `POST https://api.line.me/v2/bot/message/validate/broadcast` สำหรับ Broadcast หรือ `POST https://api.line.me/v2/bot/message/validate/push` สำหรับ Push พร้อม Channel access token ของ LINE และ `Content-Type: application/json` คำขอนี้ตรวจโครงสร้างข้อความและตอบ `200` เมื่อผ่าน การโหลดภาพภายนอกและการเปิดหน้าเว็บปลายทางตรวจแยกจากผลตรวจ JSON [Validate broadcast message](https://developers.line.biz/en/reference/messaging-api/nojs/#validate-message-objects-of-a-broadcast-message) · [Validate push message](https://developers.line.biz/en/reference/messaging-api/nojs/#validate-message-objects-of-a-push-message)

ชุดทดสอบอัตโนมัติของโครงการใช้ LINE จำลอง รันเฉพาะส่วนที่เกี่ยวข้องด้วยคำสั่งนี้

```bash
node --test test/flex-message.test.js test/alert-service.test.js simulation-test/send-test-line.test.js
```

## ทดสอบบนมือถือและเปิดใช้งานอัตโนมัติ

1. กด **ส่ง LINE จริง · เฝ้าระวัง** จาก Vite บนเครื่องพัฒนา หรือใช้ Postman สำหรับ API ส่งทดสอบบนเว็บ ระบบใช้ `LINE_TEST_TARGET_ID` หรือ `LINE_TARGET_ID` เมื่อเว้นว่าง ผล `accepted` หมายถึง LINE รับคำขอแล้ว ให้ตรวจการได้รับข้อความในแชตของผู้รับ [คู่มือหน้าทดสอบ LINE](../simulation-test/README.md#ส่งการ์ดทดสอบเข้ามือถือ)
2. เมื่อเปิดใช้ระบบ Admin ให้เข้า `/admin` เลือก **ส่ง LINE** แล้วเลือก **ค่าจริงจากสถานี** หรือ **ข้อมูลจำลอง** ตรวจตัวอย่างและผู้รับก่อนยืนยัน การยืนยันจะส่ง Broadcast จริงถึงเพื่อนของบัญชีที่รับข้อความได้ [คู่มือ Admin](ADMIN_SETUP.md) สำหรับการ์ดแจ้งเตือนอัตโนมัติ ใช้ `LINE_DELIVERY_MODE=broadcast` คู่กับ `LINE_MESSAGE_FORMAT=flex` ใน worker [ตั้งค่า Broadcast](LINE_ALERT_SETUP.md#broadcast-ถึงเพื่อนทั้งหมด)
3. ตั้ง `ALERT_DRY_RUN=true` และเริ่ม Dev Server ใหม่หลังทดสอบเสร็จ สำหรับระบบจริง ให้ทดสอบรอบอัตโนมัติด้วย dry run บน VM ที่มีไฟล์สถานะถาวร แล้วตั้ง `ALERTS_ENABLED=true` และ `ALERT_DRY_RUN=false` เมื่อพร้อมใช้ผู้รับจริง [เปิด worker หรือ HTTP scheduler](LINE_ALERT_SETUP.md#เลือกวิธีเรียกอัตโนมัติ)

## เส้นทางของข้อความในระบบ

1. Worker หรือ scheduler อ่านระดับน้ำจาก monitoring service ตรวจความสด สถานะ และเกณฑ์สถานีก่อนสร้างเหตุแจ้งเตือน [ตัวประเมินเหตุ](../server/alerts/service.js)
2. ตัวสร้าง Flex ประกอบ `header`, `hero`, `body` และ `footer` และเติม `altText` สำหรับการแจ้งเตือน จากนั้นระบบบันทึก payload และ retry key เดิมไว้สำหรับกรณีที่ต้องลองส่งซ้ำ [ตัวสร้างการ์ด](../server/alerts/flex-message.js)
3. ตัวส่งอัตโนมัติเรียก LINE Push API โดยใช้ `LINE_TARGET_ID` หรือเรียก LINE Broadcast API สำหรับเพื่อนของบัญชี OA ตาม `LINE_DELIVERY_MODE` เส้นทาง `POST /api/alerts/line` ใช้ Push สำหรับระบบที่ส่งข้อความ `{ "message": "..." }` โดยตรง [ตัวส่ง LINE](../server/line.js)

