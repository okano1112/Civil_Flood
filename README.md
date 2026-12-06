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

## ขึ้น Vercel

ใช้โปรเจกต์ Vercel ที่เชื่อมกับ repo นี้และเลือกโฟลเดอร์รากของ repo เป็น Root Directory ไฟล์ [vercel.json](vercel.json) ตั้ง Framework เป็น Vite, build ด้วย `npm run build` และใช้โฟลเดอร์ `dist` ไฟล์ใน [api](api) เปิดเส้นทาง API บนโดเมนเดียวกับหน้าเว็บ เช่น `/api/popnix/river` และ `/api/weather/rain?site=river` [เอกสาร Vite บน Vercel](https://vercel.com/docs/frameworks/frontend/vite)

ข้อมูลระดับน้ำและฝนใช้ได้โดยไม่ต้องใส่ API key หากเคยตั้ง `VITE_POPNIX_API_MODE=direct` ใน Vercel ให้เปลี่ยนเป็น `relay` หรือลบค่านั้นแล้ว deploy ใหม่ จาก Preview ให้เปิด `/water` และ `/river` โดยตรง แล้วเช็กว่า API ตอบ `200` แบบ JSON ตามตัวอย่างด้านล่าง ส่วน `LINE_*` ตั้งเฉพาะเมื่อเปิดใช้ LINE

หากหน้าเว็บขึ้น HTTP 403 ให้ดูคำขอ `/api/popnix/` ในแท็บ Network ของเบราว์เซอร์ หากเห็น `x-vercel-mitigated: challenge` ให้ตรวจจากเบราว์เซอร์ที่เปิดหน้าเว็บและผ่านการตรวจของ Vercel แล้ว คำขอข้อมูลใช้ `credentials: "same-origin"` เพื่อส่งคุกกี้เซสชันไปยัง API ของเว็บ [การตรวจคำขอ API ของ Vercel](https://vercel.com/docs/vercel-firewall/firewall-concepts#challenge-subrequests-and-apis)

| URL บนโดเมนเดียวกับเว็บ | ค่าที่ควรเจอใน JSON |
| --- | --- |
| `/api/popnix/overview?w=60` | `stations` มีคลองบางบัว รหัส `22` |
| `/api/popnix/history?id=22&h=24` | `id` เป็น `22`, `hours` เป็น `24` และมี `points` |
| `/api/popnix/river` | `stations` มีปากคลองตลาด รหัส `bma:76` |
| `/api/popnix/rain` และ `/api/popnix/roads` | รายการ `stations` หรือ `roads` ตามเส้นทาง |
| `/api/weather/rain?site=canal` | `observation` มีค่า `measuredAt` และ `mm` เมื่อสถานีรายงาน หรือเป็น `null` เมื่อไม่มีค่าที่ใช้ได้ |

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

## จุดเริ่มอ่านและ Debug

| สิ่งที่จะแก้หรือเช็ก | เปิดไฟล์ |
| --- | --- |
| เมนูและเส้นทางหน้าเว็บ | [Layout.jsx](src/components/Layout.jsx) และ [main.jsx](src/main.jsx) |
| หน้าภาพรวม คลอง แม่น้ำ และย้อนหลัง | [OverviewPage.jsx](src/pages/OverviewPage.jsx), [WaterPage.jsx](src/pages/WaterPage.jsx), [RiverPage.jsx](src/pages/RiverPage.jsx) และ [HistoryPage.jsx](src/pages/HistoryPage.jsx) |
| สีหลักและป้าย SPU บนตึก | ตัวแปรสีด้านบนของ [index.css](src/index.css) และป้ายใน [WaterwayBackdrop.jsx](src/components/WaterwayBackdrop.jsx) [แหล่งไฟล์โลโก้ SPU](https://www.spu.ac.th/media/logo-spu/) |
| URL ต้นทางและรหัสสถานี | [data-sources.js](src/data-sources.js) และ [config.js](src/config.js) |

เวลาตามข้อมูล ให้เริ่มที่หน้าที่มีปัญหา เช่น `/river` เรียก `useRiver()` ใน [queries.js](src/data/queries.js) แล้ว [popnix.js ฝั่งหน้าเว็บ](src/data/popnix.js) เรียก `/api/popnix/river` จากนั้น [popnix.js ฝั่งเซิร์ฟเวอร์](server/popnix.js) ส่งคำขอต่อไปที่ POPNIX และ [adapters.js](src/data/adapters.js) แปลงฟิลด์อย่าง `wl` ให้เป็น `waterLevel` ก่อนแสดงผล

เปิด DevTools แท็บ Network แล้วกรอง `api/` เพื่อดู URL, สถานะ และ Response ถ้าได้ HTML ให้ตรวจการตั้งค่าเส้นทางบนโฮสต์ ถ้าได้ JSON แต่หน้าไม่มีข้อมูล ให้เช็กรหัสสถานี เวลา `measured_at` และค่าที่แปลงใน `adapters.js`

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
- [server/popnix.js](server/popnix.js) รับคำขอ GET ที่ `/api/popnix/` จากหน้าเว็บ รวมคำขอที่ซ้ำกัน และแคชตาม `Cache-Control` ของ POPNIX หน้าเว็บใช้เส้นทางแบบไม่มี `.php` เช่น `/api/popnix/river` ถ้าโฮสต์เฉพาะไฟล์ static ให้ส่งต่อเส้นทางเหล่านี้ไปยังเซิร์ฟเวอร์ของแอป
- [server/sceneRain.js](server/sceneRain.js) ให้บริการ `/api/weather/rain?site=canal` และ `?site=river` ผ่านเซิร์ฟเวอร์เดียวกับหน้าเว็บ ใช้ข้อมูลวัดฝน 5 นาทีของสำนักการระบายน้ำ กทม. เมื่อโฮสต์ไฟล์แบบ static ให้ส่งเส้นทาง `/api/weather/rain` มาที่เซิร์ฟเวอร์นี้ด้วย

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

POPNIX ส่งข้อมูล JSON แต่ผลตรวจวันที่ 6 ธันวาคม 2569 ไม่พบ `Access-Control-Allow-Origin` สำหรับโดเมน Vercel ของแอป เว็บจึงเรียกผ่านเซิร์ฟเวอร์บน origin เดียวกัน เมื่อ POPNIX ขัดข้อง ระบบจะแสดงข้อมูลจริงล่าสุดที่เคยโหลดพร้อมป้าย **ข้อมูลเก่า** หากยังไม่มีข้อมูลที่เคยโหลด ระบบจะแสดง **ไม่มีข้อมูลให้แสดง**

หน้าจำลองใช้งานได้โดยอิสระ ค่าระดับน้ำในฉากใช้เซนติเมตรสัมพัทธ์กับขอบคลองสมมติ 0 ซม. ความลึกเซ็นเซอร์ SPU จำลองปรับได้อีกชุดหนึ่ง ผลการสาธิตอธิบายเงื่อนไขที่ระดับน้ำสูงกว่าขอบคลอง การประมาณความลึก แนวไหล และเวลาที่น้ำถึงพื้นที่จริงยังต้องใช้ข้อมูลสำรวจ

ดู [ผลตรวจและแผนเปรียบเทียบ API กทม. กับ POPNIX](docs/api-comparison.md), [แหล่งข้อมูลและเงื่อนไขการใช้งาน](docs/data-sources.md), [บันทึกการศึกษาแผนภาพระดับน้ำ](docs/water-profile-reference.md) และ [ความคืบหน้าโครงการ](docs/progress.md)
