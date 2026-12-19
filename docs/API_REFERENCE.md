# อ้างอิง API ของ Flood SPU

Frontend เรียก API ของแอปบน origin เดียวกัน Native Node.js, Vite dev middleware และ Vercel ใช้ business logic ชุดเดียวกัน แหล่งภายนอกใช้ hostname และ endpoint ที่กำหนดในโค้ด

## API ของแอป

| Method และ path | พารามิเตอร์ | ผลตอบกลับ |
| --- | --- | --- |
| `GET /api/dashboard` | ไม่มี | `generatedAt`, `status`, `water`, `river`, `rainfall` และ `retryAt` เมื่อระบุเวลารอได้ |
| `GET /api/water-level/latest` | ไม่มี | ระดับน้ำคลองบางบัวหนึ่งรายการในโครงสร้าง `water` |
| `GET /api/water-level/history` | `stationId=22`, `hours=24\|72\|168\|720` เป็น optional ทั้งคู่ ค่าเริ่มต้น 22 และ 24 | `stationId`, `hours`, `source`, `unit`, `verticalDatum`, `fetchedAt`, `aggregated`, `points[]` เรียงตาม `measuredAt` |
| `GET /api/rainfall/latest` | ไม่มี | `source`, `unit`, `fetchedAt`, `dataStatus`, `stations[]` ใกล้มหาวิทยาลัย |
| `GET /api/river/latest` | ไม่มี | โครงสร้างชุดข้อมูลเหมือนฝน พร้อม `selectedStationCode`, `verticalDatum` และสถานีปากคลองตลาด |
| `GET /api/system/status` | ไม่มี | โหมดและผู้ให้ข้อมูลที่เลือก สถานะผู้ให้ข้อมูลแบบย่อ และตัวนับแคชใน process |
| `GET /api/weather/rain` | `site=canal` หรือ `site=river` | `{ "observation": { "measuredAt": ..., "mm": ... } }` หรือ `observation: null` สำหรับเอฟเฟกต์ฝนในฉาก ค่า `measuredAt` ของ route เดิมเป็น epoch milliseconds |
| `GET /api/popnix/{overview,history,rain,river,roads}` | `overview` รับ `w=30,60,180,360,1440` ค่าเริ่มต้น 60 และ `history` รับ `id` เป็นจำนวนเต็มบวกไม่เกิน 9 หลักกับ `h=24,72,168,720` ค่าเริ่มต้น 24 | JSON รูปแบบ POPNIX เดิม รองรับ alias ชื่อ `api_*.php` ตาม routing ของแต่ละ runtime |
| `POST /api/alerts/check` | Bearer token และ body ว่าง | ตรวจข้อมูลและประเมิน alert ครั้งเดียวบน host ที่มี persistent state |
| `POST /api/alerts/line` | Bearer token, body JSON มี `message` และ optional header `Idempotency-Key` แบบ UUID | ส่งข้อความผ่าน LINE ตาม `LINE_DELIVERY_MODE` เมื่อ `ALERT_DRY_RUN=false` หรือคืนผล dry-run |
| `GET /api/simulation` | คุกกี้เซสชันผู้ดูแล ระดับเทียบขอบคลอง `stage=-40…40` และความลึกสมมติ `sensor=0…100` เป็นจำนวนเต็มหน่วย ซม. | ผลน้ำล้นแบบ JSON หรือเปลี่ยนเส้นทางไปหน้าจำลองเมื่อระบุ `view=page` |
| `POST /api/simulation-test` | `scenario=warning` และเพิ่ม `format=flex` สำหรับตัวอย่างการ์ด, body ว่าง | ผลและข้อมูล LINE จำลองใน `steps` และ `flexMessage` เมื่อขอ Flex |
| `POST /api/simulation-test/send-line` | Bearer `LINE_TEST_API_KEY` บนเว็บ, `scenario=warning\|overflow\|daily`, optional `format=flex`, body ว่าง | ส่งข้อความ **[ทดสอบจำลอง]** ไปยังผู้รับที่ตั้งไว้ฝั่งเซิร์ฟเวอร์และคืน `status: accepted` เมื่อ LINE รับคำขอ |
| `POST /api/simulation-test/broadcast` | เบราว์เซอร์ same-origin บน Vite loopback, `scenario=warning\|overflow\|daily`, `format=flex`, header `Idempotency-Key` แบบ UUID, body ว่าง | ส่งการ์ด **[ทดสอบจำลอง]** ถึงเพื่อนทั้งหมดของ LINE OA ที่ตั้งไว้และคืน `status: accepted` เมื่อ LINE รับคำขอ |
| `POST /api/simulation-test?action=broadcast-link` | เบราว์เซอร์ same-origin บน Vite loopback, body ว่าง | สร้างลิงก์ผู้ดูแลของ Production ซึ่งหมดอายุใน 5 นาที |
| `GET\|POST /api/simulation-test?action=broadcast-admin` | GET ตรวจคุกกี้ และ POST ใช้ลิงก์จากปุ่มเปิดหน้าส่งบนเว็บจริง | `{ "authorized": true\|false }` เมื่อ GET และตั้งคุกกี้ `Secure` และ `HttpOnly` อายุ 8 ชั่วโมงเมื่อ POST ผ่าน |
| `POST /api/simulation-test?action=broadcast` | เบราว์เซอร์ same-origin บน `civil-flood.vercel.app` พร้อมคุกกี้ผู้ดูแล, `scenario=warning\|overflow\|daily`, `format=flex`, header `Idempotency-Key` แบบ UUID, body ว่าง | ส่งการ์ด **[ทดสอบจำลอง]** ถึงเพื่อนของ LINE OA และคืน `status: accepted` เมื่อ LINE รับคำขอ |
| `GET /api/admin?action=preview` | ต้องมีเซสชัน owner, operator หรือบัญชีเดี่ยวที่เปิดสิทธิ์ส่ง และระบุ `scenario=live\|warning\|overflow\|daily` | ตัวอย่าง Flex, `previewId`, `deliveryConfigured` และสำหรับค่าจริงมี `operationId`, `expires` แบบ epoch ms และ `source` |
| `POST /api/admin?action=broadcast` | เซสชันผู้ส่ง, same-origin, `scenario` ตรงกับตัวอย่าง, `format=flex`, body ว่าง, header `X-BimClub-Preview` จาก `previewId` และ `Idempotency-Key` เป็น `operationId` สำหรับค่าจริงหรือ UUID ของรอบทดสอบ | ตรวจข้อมูลซ้ำก่อนติดต่อ LINE เฉพาะโหมด Google จองรายการใน Supabase ถ้า `historyPending=true` ให้ตรวจประวัติและเก็บเลขคำขอ |
| `GET /api/admin?action=events` | บัญชีที่ได้รับสิทธิ์ กรองด้วย `from`, `to`, `status`, `page` และ `format=json\|print\|csv` | ประวัติและสรุปการ์ดที่ส่งผ่าน Admin |

เมื่อเปิด `ADMIN_REQUIRE_LOGIN=true` ให้ส่ง Broadcast ผ่าน [หน้าผู้ดูแล](ADMIN_SETUP.md) เท่านั้น ระบบปิดการส่ง Broadcast ด้วยลิงก์ส่วนตัวและเส้นทางข้อความเดิมในเซิร์ฟเวอร์ที่ใช้ค่านี้

เมื่อยังใช้ลิงก์ส่วนตัว หน้า `/simulation-test` สร้างคำขอ Broadcast เมื่อกดยืนยัน ทั้งบน Vite และ Vercel Production ต้องเปิด `LINE_TEST_BROADCAST_ENABLED=true` และตั้ง `ALERT_DRY_RUN=false` การส่งจาก Production ใช้สิทธิ์จากลิงก์ส่วนตัวที่เปิดจากเครื่อง และใช้ `LINE_CHANNEL_ACCESS_TOKEN` ค่าเดียวกันฝั่งเซิร์ฟเวอร์ [วิธีกดส่ง Broadcast](../simulation-test/README.md#ส่ง-broadcast-ถึงเพื่อนทั้งหมด)

`/api/dashboard` คืน HTTP 200 และ `status` เป็น `fresh`, `partial` หรือ `unavailable` เพื่อให้หน้าเว็บใช้ชุดที่ยังตอบได้ เมื่อทั้งสามชุด unavailable และมี cooldown ที่ระบุได้ทุกชุด จะคืน `retryAt` แบบ ISO 8601 UTC และ header `Retry-After` เป็นจำนวนวินาที Endpoint รายข้อมูลคืน 503 เมื่อใช้งานไม่ได้ และ 200 พร้อม `dataStatus: "stale"` เมื่อมีข้อมูลที่ยังแสดงได้ Query ที่ผิดคืน 400 และ method ที่ผิดคืน 405 พร้อม `Allow` รายละเอียดการตั้งค่า LINE อยู่ใน [คู่มือ LINE](LINE_ALERT_SETUP.md)

### แจ้งเตือนจากค่าจำลองคลองบางบัว

ใช้ `/api/admin?action=simulation-alerts` ผ่านเซสชันผู้ส่งและ origin เดิมเท่านั้น ข้อมูลจำลองแยกจากการส่งค่าจริงที่ `scenario=live` เส้นทางนี้ไม่ได้อ่านข้อมูลสถานี ทุกข้อความมีป้าย **[ทดสอบจำลอง]** และส่งถึงเพื่อน LINE OA จริง

- `GET` อ่าน `available`, `enabled`, `revision`, `band`, `canalCm` และ `last` โดยไม่ส่งข้อความ เมื่อยังไม่มีข้อมูล `revision` จะเป็น `null`
- `POST` ส่ง JSON ที่มี `revision` ล่าสุดและ `op` เป็น `enable` หลังยืนยันเปิดส่ง หรือ `disable` เพื่อหยุด ทั้งสองคำสั่งไม่ส่งการ์ด
- เมื่อเปิดแล้ว `POST` ที่มี `op` เป็น `apply` ต้องมี `revision` และ `sample` จาก [encodeDebugSample](../simulation-test/debug-card.js) ใช้ข้อมูลชุดเดียวกับตัวอย่างการ์ดจำลอง เซิร์ฟเวอร์คำนวณสถานะใหม่จากระดับคลองและสถานะที่บันทึกไว้ ค่าล่าสุดที่ผ่านการตรวจสอบใช้แทนค่าก่อนหน้า หากข้อมูลซ้ำจากหลายแท็บ HTTP 409 ให้โหลดสถานะล่าสุดก่อนทำรายการใหม่ ห้ามส่งซ้ำอัตโนมัติ
- เฝ้าระวังขาขึ้นที่ 0.70 วิกฤตเมื่อแตะ 0.80 ปลดวิกฤตเมื่อถึง 0.75 ม.รทก. หรือต่ำกว่า แจ้งเฉพาะเมื่อเปลี่ยนไปยังระดับที่สูงขึ้น กระโดดจากปกติไปวิกฤตส่งครั้งเดียว คำตอบ `triggered` ระบุว่าถึงเงื่อนไข ส่วน `last.status` เป็น `accepted` เมื่อ LINE รับคำขอแล้ว หาก `recorded` เป็น false ให้เก็บเลขคำขอและตรวจสอบก่อนส่งซ้ำ
- ค่าที่รับและสถานะการเปิดเก็บใน Vercel Blob ส่วนตัวผ่าน `BLOB_STORE_ID` บน Production แม้ปิดเว็บ ระบบทำงานเมื่อมีคำขอเข้ามาเท่านั้น การปิดแท็บก่อนส่งคำขอถึงเซิร์ฟเวอร์อาจทำให้คำขอไม่สำเร็จ

### จำลองน้ำล้น

ที่ `/admin` ให้ใช้ชื่อผู้ใช้และรหัสผ่านหรือบัญชี Google ที่ได้รับสิทธิ์ แล้วเปิดลิงก์ในเบราว์เซอร์เดียวกัน เซิร์ฟเวอร์ตรวจคุกกี้และสิทธิ์ปัจจุบันทุกครั้ง

- `GET /api/simulation?action=session` ตรวจสถานะบัญชีเดี่ยวและคืน `canSendLine: true` เมื่อมีสิทธิ์เตรียมการส่ง `POST /api/simulation?action=login` รับ JSON ที่มี `username` และ `password` สองฟิลด์เท่านั้น และ `POST /api/simulation?action=logout` ออกจากระบบ ทั้งสองคำขอ POST ต้องมาจาก origin ของเว็บไซต์
- `/api/simulation?view=page&stage=15&sensor=20` ตอบ `302` ไปยัง `/simulation?stage=15&sensor=20` หลังยืนยันสิทธิ์ เว็บเปิด [ผังน้ำท่วม SPU](CAMPUS_FLOOD.md) ที่ `/simulation/campus` และรับค่าจากลิงก์เดิมครั้งเดียว
- `/api/simulation?stage=15&sensor=20` คืนผลเปรียบเทียบระดับน้ำกับขอบคลองในรูป JSON มี `overflow: true`, `overflowCm: 15` และ `simulation: true` โดยส่งค่า `sensor` ที่ระบุกลับใน `sensorCm` แยกจากการคำนวณน้ำล้น
- หากละพารามิเตอร์ API ใช้ `stage=-15` เทียบขอบสมมติ 0 ซม. และ `sensor=0`
- หากไม่มีเซสชันที่ใช้ได้ คำขอ JSON ตอบ `401` ส่วน `view=page` ตอบ `302` ไปที่ `/admin` หากยังตั้งค่าระบบผู้ดูแลไม่ครบหรือตรวจสอบสิทธิ์ไม่ได้ API ตอบ `503`

### ฟิลด์ที่ใช้ใน Dashboard

- คลองบางบัวหมายเลข 22 หน่วย ม.รทก. ใช้ `warningLevel` 0.70, `criticalLevel` 0.80 และ `criticalReleaseLevel` 0.75 ตามเกณฑ์ BimClub ระดับอ้างอิงเดิมอยู่ใน `providerWarningLevel` และ `providerCriticalLevel`
- `water` มี `stationId` แบบ string สำหรับระบุสถานีในแอป, `providerStationId`, `stationName`, `latitude`, `longitude`, `source`, `preferredSource` และ `failover` ค่า `waterLevel`, `warningLevel`, `criticalLevel`, `bankLevel`, `leftBankLevel`, `rightBankLevel`, `bedLevel` ใช้ `unit` และ `verticalDatum` ของรายการเดียวกัน โดยแต่ละค่าอาจเป็น `null`
- `measuredAt` คือเวลาวัด, `fetchedAt` คือเวลาที่ backend อ่านผล, `lastSuccessfulAt` คือเวลาที่ backend อ่านผลสดสำเร็จ และ `ageSeconds` คืออายุ ณ เวลาประกอบ response ให้คำนวณอายุขณะแสดงผลจาก `measuredAt` กับเวลาปัจจุบัน วันที่ใช้ ISO 8601 UTC และแสดงแก่ผู้ใช้ด้วยเขตเวลา `Asia/Bangkok`
- `dataStatus` เป็น `fresh`, `stale` หรือ `unavailable` ส่วน `waterStatus` แยกสถานะระดับน้ำ เช่น `normal`, `warning`, `critical` หรือ `unknown` ข้อมูล stale ไม่มีสถานะความปลอดภัยปัจจุบัน เส้นตาย `freshUntil` และ `expiresAt` ใช้ปรับสถานะระหว่างรอ refresh
- `river.stations[]` ใช้ `code`, `name`, `lat`, `lng`, `waterLevel`, `bank`, `measuredAt` และ `dataStatus` ส่วน `rainfall.stations[]` ใช้ `hour1`, `hour3`, `hour24` ในหน่วย มม. พร้อมรหัส ชื่อ พิกัด เวลา และสถานะข้อมูล แต่ละสถานีมี `freshUntil` และ `expiresAt`
- `points[]` ในประวัติใช้ `measuredAt`, `waterLevel`, `min` และ `max` โดย `min` และ `max` อาจเป็น `null` และช่วงมากกว่า 72 ชม. ใช้ค่าที่ผู้ให้ข้อมูลรวมเป็นช่วงมาแล้ว

```sh
curl -i http://127.0.0.1:4173/api/dashboard
curl -i 'http://127.0.0.1:4173/api/water-level/history?stationId=22&hours=24'
curl -i 'http://127.0.0.1:4173/api/weather/rain?site=canal'
```

## ผลตรวจแหล่งภายนอก

ตรวจจากเครื่องพัฒนาเมื่อ 7 ธ.ค. 2569 เวลาไทย ขนาดและเวลาคือผลจากคำขอ `curl` รอบเดียวของแต่ละชุด ค่าเหล่านี้เปลี่ยนได้ตาม payload, cache และเส้นทางเครือข่าย ทุกแถวในตารางตอบ `application/json; charset=utf-8` และไม่มี `Retry-After` ในคำตอบ 200 ยังไม่มีผลตรวจจาก Vercel Function หรือ Oracle Cloud VM

| ผู้ให้ข้อมูลและคำขอ | HTTP | Bytes | เวลารวม | `Cache-Control` | `X-Cache` |
| --- | --- | ---: | ---: | --- | --- |
| BMA `GET /Klongmap/GetDataForUpdate` | 200 | 2,053,273 | 3.976 s | `private` | — |
| BMA `POST /rain/PageMap/GetDataForUpdate` body ว่าง | 200 | 96,116 | 0.950 s | `private` | — |
| POPNIX `GET /api_overview.php?w=60` คู่เวลา 08:25 | 200 | 97,624 | 0.070 s | `public, max-age=60` | HIT |
| POPNIX `GET /api_history.php?id=22&h=24` | 200 | 5,548 | 0.062 s | `public, max-age=60` | MISS |
| POPNIX `GET /api_rain.php` | 200 | 91,653 | 0.059 s | `public, max-age=60` | HIT |
| POPNIX `GET /api_river.php` | 200 | 30,204 | 0.044 s | `public, max-age=60` | HIT |
| POPNIX `GET /api_roads.php` | 200 | 86,717 | 0.057 s | `public, max-age=60` | HIT |

### BMA Direct ระดับน้ำ

[หน้า KlongMap](https://weather.bangkok.go.th/KlongMap) เรียก `GET /Klongmap/GetDataForUpdate` โดยไม่ส่งพารามิเตอร์ ผลจริงมี `waterStation[]` 423 รายการ รวมข้อมูลวาดแผนผังที่แอปไม่ใช้ จาก source ของหน้าเว็บพบ URL iframe กราฟรายสถานี ซึ่งเป็นหน้าแสดงผลและยังไม่ได้รับการตรวจเป็น API JSON หน้า [ตารางน้ำ](https://weather.bangkok.go.th/water) ยืนยันรหัส `WL.BBU.01`, ช่องวัดด้านใน และขอบฝั่งซ้าย/ขวา จนถึงรอบนี้ยังไม่พบสัญญา API JSON รายสถานีที่ประกาศรองรับหรือ query ที่ลด payload ได้

| ตำแหน่งใน JSON | ความหมายและผลยืนยัน |
| --- | --- |
| `waterStation[].water_station_info` | เลือก `water_code = "WL.BBU.01"` ตรวจ `water_id = 22` ใช้ `water_name`, `latitude`, `longitude` จาก object นี้ |
| `water_station_info.warning`, `critical`, `left_bank`, `right_bank`, `bed_bank` | เกณฑ์ด้านใน ขอบฝั่งซ้าย ขอบฝั่งขวา และท้องคลองตามลำดับ พบครบในสถานีเป้าหมาย เก็บแต่ละฟิลด์แยกกัน |
| `waterStation[].water_level_last` | ตรวจ `water_id` ตรงสถานี ใช้ `wl_in` และ `site_timestamp` แบบ Microsoft JSON Date ค่า `wl_in` รอบนี้ติดลบและใช้ได้ |
| `water_level_last.wl_out01`, `wl_out02` | พบค่า sentinel `-99` พร้อมฟิลด์คู่ `*_DB` เป็น `null` แอปอ่านช่องด้านในและคัดค่า missing/sentinel ออกจากระดับน้ำ |
| `waterStation[].water_status_connection` | พบ `1` ที่สถานีเป้าหมาย Adapter ใช้ `0` เป็นสัญญาณขัดข้องร่วมกับเวลาวัด ยังไม่มีเอกสาร upstream ยืนยันชุดรหัสทั้งหมด |

หน้า กทม. รายงานระดับเป็น ม.รทก. และแสดงค่าทศนิยมสองตำแหน่ง ยังไม่ได้ยืนยัน benchmark หรือความละเอียดจริงของเซ็นเซอร์ Adapter ระดับน้ำ BMA ใช้ timeout 7 วินาทีและจำกัดขนาด JSON 4 MiB ให้คง `BMA_DIRECT_ENABLED=false` จนยืนยันสิทธิ การเผยแพร่ต่อ ข้อจำกัดความถี่ และเงื่อนไขแคชกับสำนักการระบายน้ำ ตอบ 403 ให้เข้าสู่ cooldown ตามการตั้งค่าระบบและใช้ POPNIX เมื่ออยู่ในโหมด hybrid ห้ามเปลี่ยน region หรือ header เพื่อเลี่ยงข้อจำกัด ให้เครดิตสำนักการระบายน้ำ กรุงเทพมหานครเมื่อได้สิทธิใช้โดยตรง [เว็บไซต์สำนักการระบายน้ำ](https://dds.bangkok.go.th/) · [ชุดข้อมูลย้อนหลังใน data.go.th ที่ยังไม่ระบุ license](https://data.go.th/th/dataset/flood)

### POPNIX Flood

Base URL คือ `https://flood.pop.in.th` API เป็น GET ปลายทางสาธารณะไม่ต้องใช้ key ตามคู่มือผู้ให้บริการกำหนด 300 คำขอต่อนาทีต่อ IP รวมทุกปลายทางและแนะนำแคชที่ backend และเรียกปลายทางเดิมไม่เกินประมาณหนึ่งครั้งต่อนาทีตามรอบข้อมูล ให้ตรวจ `Cache-Control`, `X-Cache`, เวลาวัด, `stale` และ `scrape_failing` ทุกครั้ง `X-Cache: STALE` แสดงว่าต้นทางส่งผลเก่าจาก cache เวลาเป็น `YYYY-MM-DD HH:mm:ss` ใน UTC+7 โดยไม่มี offset และ `null` คือไม่มีค่า รักษาค่าศูนย์และค่าติดลบที่เป็นระดับอ้างอิงไว้ [เอกสาร POPNIX Flood](https://flood.pop.in.th/api/)

| Endpoint | รูปแบบที่พบจริงและการใช้งาน |
| --- | --- |
| `/api_overview.php?w=60` | `window`, `at`, `range`, `summary`, `stations[]` พบ 203 สถานี แอปใช้ `id=22`, `name`, `river`, `lat`, `lng`, `wl`, `warn`, `crit`, `bed`, `bank`, `measured_at`, `online`, `delta`, `trend` ระดับเป็น ม.รทก. และฝั่งของ `bank` ยังไม่ระบุ |
| `/api_history.php?id=22&h=24` | `id`, `hours`, `points[]` พบ 144 จุด แถวใช้ `t` และ `wl` ส่วน `mn` / `mx` และการรวมช่วงเกิน 72 ชม. มีในคู่มือ ช่วงที่ตรวจสดคือ 24 ชม. |
| `/api_rain.php` | `summary`, `stations[]` พบ 308 สถานี แถวมี `code`, `name`, `agency`, `district`, `lat`, `lng`, `measured_at`, `r1h`, `r3h`, `r24h`, `online` ฝนสะสมหน่วย มม. |
| `/api_river.php` | `summary`, `stations[]`, `notes`, `flows` พบ 45 สถานี แอปใช้ `code=bma:76` แม่น้ำเจ้าพระยา สถานีปากคลองตลาด รหัสเดิม `WL.PKG.01` มี `wl`, `bank`, `measured_at`, `river`, `agency`, พิกัด และสถานะ ช่องวัดที่ใช้กับ POPNIX ยังไม่ได้ทดสอบเทียบ กทม. แบบเดียวกับคลองบางบัว |
| `/api_roads.php` | `summary`, `roads[]` พบ 248 จุด แถวใช้ `code`, `name`, `lat`, `lng`, `depth`, `measured_at`, `level`, `grp` ความลึกหน่วย ซม. คู่มือระบุว่าค่า 20 ของ `grp=2` หมายถึงอย่างน้อย 20 ซม. |

แสดงเครดิตใกล้ข้อมูลและลิงก์กลับ POPNIX Flood ตามข้อความที่ผู้ให้บริการกำหนด ใช้ชื่อสำนักการระบายน้ำ กรุงเทพมหานคร ผ่าน POPNIX Flood และเพิ่มสถาบันสารสนเทศทรัพยากรน้ำ (สสน.) สำหรับฝนและแม่น้ำ ตัวเลขจากแอปเป็นข้อมูลติดตามเฉพาะจุด ส่วนประกาศทางการให้ติดตามหน่วยงานต้นทาง คำตอบจริงที่ตรวจไม่ได้ส่ง CORS header กลับมาในชุดคำขอที่ไม่ใส่ `Origin` ขณะที่คู่มือระบุ `Access-Control-Allow-Origin: *` และผลตรวจเดิมใน repo ที่ใส่ Origin ไม่พบ header ดังกล่าว แอปจึงใช้ same-origin relay [เงื่อนไขและเครดิต POPNIX](https://flood.pop.in.th/api/#attribution) · [ผลตรวจเดิม](api-comparison.md)

### BMA ฝน 5 นาที

การอ่านจาก backend ใช้ `POST /rain/PageMap/GetDataForUpdate` พร้อม body ว่างจริง การลอง POST แบบไม่ได้ส่งความยาว body คืน 411 ผลรอบ 200 เป็น array 130 รายการ ตัวเลือก `canal` จับคู่ `rain_code=RF.BKA.02` และ `river` จับคู่ `RF.PNK.03` ทั้งสองแถวมี `adjust=1`, `status=1`, `site_timestamp` แบบ Microsoft JSON Date และ `rf5min=0` มม. ระบบแยกค่า 0 ออกจาก missing และใช้ข้อมูลภายในหน้าต่างอายุ 15 นาทีในฉาก [แผนที่และตารางฝน กทม.](https://weather.bangkok.go.th/rain/) · [ตัวเลือกจุดวัดในโค้ด](../src/lib/sceneRain.js)

```sh
curl -i 'https://flood.pop.in.th/api_overview.php?w=60'
curl -i 'https://weather.bangkok.go.th/Klongmap/GetDataForUpdate'
curl -i --data '' 'https://weather.bangkok.go.th/rain/PageMap/GetDataForUpdate'
```

### Windy

หน้าแผนที่ลมใช้ iframe จาก `embed.windy.com` ที่มีเครดิตและลิงก์ Windy.com หากเงื่อนไขของการเผยแพร่จริงไม่ครอบคลุมการฝัง ตั้ง `VITE_ENABLE_WINDY=false` เพื่อแสดงลิงก์ออกไปยัง Windy คู่มือของ Windy กำหนดให้โลโก้ใน embed มองเห็นและกดได้ และมีข้อจำกัดการใช้งานกับแอปสภาพอากาศและเว็บไซต์เชิงพาณิชย์ ตรวจตามลักษณะเว็บไซต์มหาวิทยาลัยที่นำไปใช้จริง [ตัวสร้าง embed](https://embed.windy.com/config/map) · [คำชี้แจงจาก Windy](https://community.windy.com/topic/29015/inquiries-about-using-the-page-widget/2)
