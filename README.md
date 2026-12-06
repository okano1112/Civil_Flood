# Civil - EmerFlood

ระบบติดตามระดับน้ำคลองบางบัวและสภาพอากาศบริเวณมหาวิทยาลัยศรีปทุม วิทยาเขตบางเขน

## การใช้งาน

ต้องมี Node.js 20.19 ขึ้นไปในรุ่น 20 หรือ Node.js 22.12 ขึ้นไป

```sh
npm ci
npm run dev
```

เปิด [http://localhost:5173](http://localhost:5173) หากพอร์ตถูกใช้งาน ให้เปิด URL ที่ Vite แสดงในเทอร์มินัล

```sh
npm run lint
npm test
npm run build
npm start
```

`npm start` ให้บริการไฟล์ใน `dist/` และทางเชื่อมข้อมูลระดับน้ำและฝนที่ [http://127.0.0.1:4173](http://127.0.0.1:4173) ตั้ง `HOST` และ `PORT` ตามเครือข่ายของเครื่องที่ใช้รันได้ ส่วน `npm run preview` ใช้ตรวจ build ภายในเครื่อง

## หน้าการใช้งาน

| เส้นทาง | เนื้อหา |
| --- | --- |
| `/` | ระดับน้ำล่าสุด สถานะ เวลาตรวจวัด และกราฟ 24 ชั่วโมง |
| `/water` | ฉากคลองบางบัวพร้อมระดับน้ำ คลื่น กลางวัน–กลางคืนตามเวลาไทย และฝนจากสถานีใกล้จุดวัด |
| `/river` | ฉากแม่น้ำเจ้าพระยาที่สถานีปากคลองตลาด พร้อมลิงก์ไปยัง [หน้าแม่น้ำเจ้าพระยาของ POPNIX](https://flood.pop.in.th/#river) |
| `/map` | OpenStreetMap พร้อมตำแหน่ง SPU จุดตรวจคลอง และชั้นข้อมูลแม่น้ำกับถนน |
| `/history` | กราฟย้อนหลัง 24 ชม. 72 ชม. 7 วัน และ 30 วัน |
| `/rainfall` | ฝนสะสม 1 ชม. 3 ชม. และ 24 ชม. จากสถานีใกล้ SPU |
| `/wind` | Windy Official Embed ระดับพื้นผิว หน่วย กม./ชม. |
| `/simulation` | ภาพตัดขวางคลองพร้อมแถบเลื่อนระดับน้ำและเซ็นเซอร์ SPU จำลอง |

จอขนาดใหญ่ใช้แถบนำทางด้านซ้าย จอขนาดเล็กใช้ปุ่ม ☰ เปิดเมนู

## การตั้งค่า

### แก้ URL ต้นทาง

เปิด [src/data-sources.js](src/data-sources.js) แล้วแก้ค่าตามรายการด้านล่าง หากใช้เซิร์ฟเวอร์ที่รันด้วย `npm start` ให้ build ใหม่และเริ่มเซิร์ฟเวอร์ใหม่หลังแก้ไฟล์

| สิ่งที่ต้องการแก้ | ค่าที่แก้ |
| --- | --- |
| ลิงก์หน้าแม่น้ำเจ้าพระยาใน `/river` | `POPNIX_PAGES.chaoPhraya` มีค่า `https://flood.pop.in.th/#river` |
| ลิงก์สถานีในหน้าคลองบางบัว | `POPNIX_PAGES.canalStation` โดย `{id}` จะถูกแทนด้วยรหัสสถานีที่เลือก |
| URL ที่ใช้โหลดระดับน้ำแม่น้ำ | `POPNIX_API.river.url` มีค่า `https://flood.pop.in.th/api_river.php` |
| URL ที่ใช้โหลดข้อมูลคลอง ย้อนหลัง ฝนสะสม และน้ำบนถนน | `POPNIX_API` ในรายการ `overview`, `history`, `rain` และ `roads` แก้ที่ `url` ของรายการนั้น |
| ฝน 5 นาทีของ กทม. | `BANGKOK_RAIN.pageUrl` สำหรับลิงก์แหล่งข้อมูล และ `BANGKOK_RAIN.apiUrl` สำหรับโหลดข้อมูล |
| ชั้นแผนที่และแผนที่ลม | `OPENSTREETMAP` และ `WINDY` |

### ตั้งค่าการติดตามและการเชื่อมต่อ

- [src/config.js](src/config.js) กำหนดสถานีหลัก รหัสและชื่อคลองที่จะติดตาม พิกัดอ้างอิง SPU ระยะรีเฟรช และจำนวนสถานีฝนที่แสดง
- คัดลอก [.env.example](.env.example) เป็น `.env.local` แล้วกำหนด `VITE_ENABLE_WINDY=false` หากต้องการปิด iframe จากนั้นเริ่ม Vite ใหม่หรือ build ใหม่
- [src/data](src/data) ตรวจโครงสร้างข้อมูล จัดการค่าล่าสุดที่เคยได้รับ และใช้ TanStack Query ตรวจข้อมูลทุก 60 วินาทีหรือตามอายุแคชที่ต้นทางส่งมา
- [server/popnix.js](server/popnix.js) รับคำขอ GET ที่ `/api/popnix/` จากหน้าเว็บ รวมคำขอที่ซ้ำกัน และแคชตาม `Cache-Control` ของ POPNIX การใช้งานแบบโฮสต์ static ต้องจัดเส้นทางนี้ไปยังเซิร์ฟเวอร์ หรือใช้ `VITE_POPNIX_API_MODE=direct` ก่อน build เมื่อ POPNIX อนุญาต CORS สำหรับ origin ของเว็บ
- [server/sceneRain.js](server/sceneRain.js) ให้บริการ `/api/weather/rain?site=canal` และ `?site=river` ผ่านเซิร์ฟเวอร์เดียวกับหน้าเว็บ ใช้ข้อมูลวัดฝน 5 นาทีของสำนักการระบายน้ำ กทม. เมื่อโฮสต์ไฟล์แบบ static ให้ส่งเส้นทาง `/api/weather/rain` มาที่เซิร์ฟเวอร์นี้ด้วย

## Deploy บน Vercel

ใช้ Framework Preset: Vite และ Root Directory เป็นรากของ repo คงค่า build ตามปกติ (`npm run build`, output `dist`) ไม่ต้องรัน `npm start` บน Vercel

หลัง Deploy เปิด `/water` ตรงจากแท็บใหม่ แล้วตรวจว่า `/api/popnix/history?id=22&h=24` และ `/api/weather/rain?site=canal` ตอบ JSON (HTTP 200 เมื่อดึงข้อมูลสำเร็จ) โดย URL ฝั่งเว็บไม่ใช้ .php แต่ตัวกลางยังเรียก API ต้นทางเดิม สถานะผิดพลาดจากต้นทางไม่ถูกแปลงเป็น 200 และผลฝนอาจเป็น `{"observation":null}` เมื่อไม่มีข้อมูลที่ใช้ได้

การตั้งค่านี้เปิดเฉพาะ API อ่านข้อมูลน้ำและฝน ไม่ได้เปิด API ส่ง LINE บน Vercel

## ส่งแจ้งเตือนเข้า LINE

`POST /api/alerts/line` รับข้อความ JSON จากระบบที่เรียก API แล้วส่งเข้าแชต LINE ของผู้รับที่ตั้งไว้หนึ่งราย รองรับ `npm run dev`, `npm run preview` และ `npm start` ระบบตรวจระดับน้ำหรือแหล่งแจ้งเตือนอื่นสามารถเรียก API นี้เมื่อมีเหตุที่ต้องการส่งข้อความ

1. สร้าง LINE Official Account สำหรับทดสอบหรือใช้บัญชีที่มีอยู่ แล้วเปิด Messaging API ใน LINE Official Account Manager ออก Channel access token ใน LINE Developers Console และเพิ่มบัญชี Official เป็นเพื่อนใน LINE ส่วนตัวที่จะรับข้อความ [เปิดใช้ Messaging API](https://developers.line.biz/en/docs/messaging-api/getting-started/) · [ตั้งค่า token และเพิ่มเพื่อน](https://developers.line.biz/en/docs/messaging-api/building-bot/)
2. ตั้งค่าฝั่งเซิร์ฟเวอร์ใน `.env.local` ตาม [.env.example](.env.example) แล้วเริ่มเซิร์ฟเวอร์ใหม่

   | ตัวแปร | ค่าที่ใช้ |
   | --- | --- |
   | `LINE_CHANNEL_ACCESS_TOKEN` | Channel access token ของบัญชี Official ผู้ส่ง |
   | `LINE_TARGET_ID` | สำหรับแชตส่วนตัว ใช้ `Your user ID` ที่ขึ้นต้นด้วย `U` ในแท็บ Basic settings ของ Messaging API channel หากผู้รับเข้าถึง Console ด้วยบัญชี LINE ที่ผูกกับ Business ID หรือใช้ `source.userId` จาก webhook ของ channel นั้น [วิธีหา User ID](https://developers.line.biz/en/docs/messaging-api/getting-user-ids/) |
   | `LINE_ALERT_API_KEY` | คีย์ให้ระบบอื่นใช้เรียก API นี้ สร้างด้วย `node -p 'require("node:crypto").randomBytes(32).toString("hex")'` |

3. ทดสอบจากอีกเทอร์มินัลด้วยคำสั่งด้านล่าง แล้วเปิดแชตของบัญชี Official ใน LINE ส่วนตัวเพื่อดูข้อความ ตัวอย่างใช้พอร์ต 5173 สำหรับ Vite และเปลี่ยนเป็น 4173 เมื่อใช้ `npm start` ค่า `accepted` หมายถึง LINE รับคำขอแล้ว [เงื่อนไขการรับ Push Message](https://developers.line.biz/en/reference/messaging-api/#send-push-message)

   ```sh
   line_alert_key=$(node --env-file=.env.local -p 'process.env.LINE_ALERT_API_KEY')
   line_retry_key=$(node -p 'require("node:crypto").randomUUID()')
   curl -sS http://127.0.0.1:5173/api/alerts/line \
     -H "Authorization: Bearer $line_alert_key" \
     -H "Idempotency-Key: $line_retry_key" \
     -H 'Content-Type: application/json' \
     --data '{"message":"[ทดสอบ] Civil - EmerFlood เชื่อมต่อ LINE แล้ว"}'
   ```

กำหนด `message` เป็นข้อความยาวได้สูงสุด 5,000 หน่วย UTF-16 เมื่อส่งซ้ำหลังเครือข่ายขัดข้อง ให้ใช้ `Idempotency-Key` เดิมกับข้อความและผู้รับเดิมภายใน 24 ชั่วโมง ระบบตอบ `duplicate: true` หาก LINE เคยรับคำขอแล้ว หากได้ `lineStatus` ในผลลัพธ์ ให้ใช้รหัสนั้นตรวจสอบปัญหาจากฝั่ง LINE [การส่งคำขอซ้ำของ LINE](https://developers.line.biz/en/docs/messaging-api/retrying-api-request/) · [รหัสตอบกลับของ LINE](https://developers.line.biz/en/reference/messaging-api/#status-codes)

เมื่อย้ายไปบัญชี Official ของเพื่อน ให้เปลี่ยน `LINE_CHANNEL_ACCESS_TOKEN` และตรวจ `LINE_TARGET_ID` จาก channel ของบัญชีใหม่ แล้วเริ่มเซิร์ฟเวอร์ใหม่ ให้ผู้รับเพิ่มบัญชีใหม่เป็นเพื่อนด้วย User ID อาจเปลี่ยนเมื่อบัญชีใหม่อยู่คนละ provider [User ID และ provider](https://developers.line.biz/en/docs/messaging-api/getting-user-ids/)

## ข้อจำกัดที่พบ

POPNIX ส่งข้อมูล JSON แต่ response ที่ตรวจวันที่ 3 ธันวาคม 2569 ไม่มี `Access-Control-Allow-Origin` เว็บจึงเรียกผ่านเซิร์ฟเวอร์บน origin เดียวกับตัวเว็บเป็นค่าเริ่มต้น เมื่อ POPNIX ขัดข้อง ระบบจะแสดงข้อมูลจริงล่าสุดที่เคยโหลดพร้อมป้าย **ข้อมูลเก่า** หากยังไม่มีข้อมูลที่เคยโหลด ระบบจะแสดง **ไม่มีข้อมูลให้แสดง**

หน้าจำลองใช้งานได้โดยอิสระ ค่าระดับน้ำในฉากใช้เซนติเมตรสัมพัทธ์กับขอบคลองสมมติ 0 ซม. ความลึกเซ็นเซอร์ SPU จำลองปรับได้อีกชุดหนึ่ง ผลการสาธิตอธิบายเงื่อนไขที่ระดับน้ำสูงกว่าขอบคลอง การประมาณความลึก แนวไหล และเวลาที่น้ำถึงพื้นที่จริงยังต้องใช้ข้อมูลสำรวจ

ดู [แหล่งข้อมูลและเงื่อนไขการใช้งาน](docs/data-sources.md), [บันทึกการศึกษาแผนภาพระดับน้ำ](docs/water-profile-reference.md) และ [ความคืบหน้าโครงการ](docs/progress.md)
