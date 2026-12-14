# ตั้งค่าแจ้งเตือน LINE สำหรับ BimClub

สำหรับการส่งด้วยปุ่มจากเว็บเดิม ให้ดู [คู่มือ Admin และการส่งการ์ดค่าจริง](ADMIN_SETUP.md) เมื่อเปิด `ADMIN_REQUIRE_LOGIN=true` เซิร์ฟเวอร์จะสงวน Broadcast ให้หน้าผู้ดูแล การตั้งค่า Broadcast ของ API ข้อความและงานอัตโนมัติด้านล่างใช้กับระบบที่ยังไม่ได้เปิดโหมดนี้

`POST /api/alerts/line` รับข้อความที่ระบบที่ได้รับอนุญาตสร้างเอง ส่วน `POST /api/alerts/check` อ่านระดับน้ำจาก backend และประเมินหนึ่งรอบ โดยทั้งสองเส้นทางใช้ Bearer key และส่ง `Cache-Control: no-store` การแจ้งเตือนอัตโนมัติเริ่มจากปิดและต้องใช้ writable persistent storage ก่อนเปิดใช้งาน

## ข้อความที่ระบบส่ง

- **รายงานประจำวัน** สรุประดับคลองบางบัว เวลาวัด เกณฑ์ที่สถานีใช้ ความน่ากังวลจากระดับน้ำ และพยากรณ์ฝนใกล้ SPU หากข้อมูลน้ำเก่าหรือหาย จะบอกตรง ๆ ว่ายังประเมินไม่ได้ ส่วนพยากรณ์ที่ไม่มีจะแสดงว่าไม่มีข้อมูลสำหรับวันนั้น
- **เฝ้าระวังและวิกฤต** ส่งเมื่อระดับน้ำที่ตรวจได้เข้าสู่เกณฑ์ พร้อมตัวเลขระดับน้ำ เกณฑ์ และส่วนต่าง ข้อความใช้การวัดอธิบายเหตุที่ระบบแจ้งเตือน สาเหตุทางกายภาพของระดับน้ำต้องตรวจจากข้อมูลภาคสนามเพิ่มเติม

พยากรณ์มาจาก Open-Meteo สำหรับพิกัด SPU ค่าเปอร์เซ็นต์คือโอกาสฝนสูงสุดของชั่วโมงหนึ่งในวันนั้น ส่วนค่ามิลลิเมตรเป็นปริมาณสะสมตามพยากรณ์ ใช้ endpoint ฟรีเมื่อโครงการเข้าเงื่อนไขการใช้แบบไม่เชิงพาณิชย์ ข้อความที่ใช้ข้อมูลจะแสดงเครดิต [เอกสาร Forecast API](https://open-meteo.com/en/docs) · [เงื่อนไข](https://open-meteo.com/en/terms) · [สัญญาอนุญาต](https://open-meteo.com/en/licence)

## ตั้งค่า LINE Messaging API

1. ใช้ LINE Official Account ของโครงการหรือบัญชีทดสอบ เปิด Messaging API ใน LINE Official Account Manager แล้วออก Channel access token จาก LINE Developers Console [คู่มือเริ่มใช้ Messaging API](https://developers.line.biz/en/docs/messaging-api/getting-started/)
2. กรณีส่งแบบ Push ให้เพิ่ม Official Account เป็นเพื่อนของบัญชีทดสอบ แล้วตั้ง `LINE_TARGET_ID` จาก channel เดียวกัน ระบบรองรับ ID ผู้ใช้ กลุ่ม และห้องสนทนา [การหา user ID](https://developers.line.biz/en/docs/messaging-api/getting-user-ids/) · [เงื่อนไข Push Message](https://developers.line.biz/en/reference/messaging-api/#send-push-message)
3. กรณีใช้ HTTP scheduler หรือ manual API ให้สร้าง `LINE_ALERT_API_KEY` ด้วย `node -p 'require("node:crypto").randomBytes(32).toString("hex")'` แล้วเก็บไว้ที่ backend และระบบที่เรียก การรัน worker โดยตรงใช้ Channel access token ที่ฝั่งเซิร์ฟเวอร์และข้ามขั้นตอนสร้างคีย์นี้ได้

| ตัวแปร | ค่าเริ่มต้น | การใช้งาน |
| --- | --- | --- |
| `LINE_CHANNEL_ACCESS_TOKEN` | ว่าง | Token ของ channel ที่ใช้ส่งจริง |
| `LINE_DELIVERY_MODE` | `push` | ตั้ง `broadcast` เพื่อให้ระบบอัตโนมัติและ manual API ส่งถึงเพื่อนของ OA |
| `LINE_TARGET_ID` | ว่าง | ผู้รับ Push หนึ่งรายการ ใช้กับ manual API และเป็นตัวสำรองสำหรับผู้รับการ์ดทดสอบ |
| `LINE_ALERT_API_KEY` | ว่าง | Bearer key สำหรับเส้นทาง LINE ทั้งสอง ใช้คีย์คนละตัวกับ Channel access token |
| `LINE_MESSAGE_FORMAT` | `text` | ตั้ง `flex` เพื่อใช้การ์ดกราฟิกกับรายงานประจำวันและแจ้งเตือนอัตโนมัติ |
| `LINE_PUBLIC_BASE_URL` | ว่าง | Origin HTTPS สาธารณะของเว็บสำหรับปุ่มเปิดเว็บ ภาพคลองบางบัว และภาพคลื่นสำรอง |
| `LINE_TEST_IMAGE_URL` | ว่าง | URL ภาพ PNG สาธารณะผ่าน HTTPS สำหรับใช้แทนกราฟหน้าตัดในการ์ดทดสอบ |
| `ALERTS_ENABLED` | `false` | เปิดระบบตรวจเงื่อนไขอัตโนมัติด้วย `true` |
| `ALERT_DRY_RUN` | `true` สำหรับอัตโนมัติ | `true` บันทึกผลโดยไม่ส่งข้อความ และใช้ไฟล์ `.dry-run` แยกจาก live ระบบ manual และระบบทดสอบจะไม่ส่งจริงหากไม่ได้ตั้ง `false` อย่างชัดเจน |
| `ALERT_RUNNER` | `http` | `http` ใช้ scheduler เรียก API หรือ `worker` ให้ process บน VM ตรวจเอง |
| `ALERT_STATE_PATH` | ว่าง | Absolute path บน persistent volume เช่น `/var/lib/civil-flood/alert-state.json` |
| `ALERT_INTERVAL_SECONDS` | `120` | คาบรอบ worker หน่วยวินาที (30–3600) คาบ HTTP ตั้งที่ scheduler |
| `ALERT_DAILY_REPORT_ENABLED` | ปิดถ้าไม่ตั้ง | ตั้ง `true` เพื่อเพิ่มรายงานประจำวันเมื่อเปิดระบบอัตโนมัติ |
| `ALERT_DAILY_REPORT_TIME` | `07:00` | เวลาไทยในรูป `HH:mm` |
| `ALERT_RAIN_FORECAST_ENABLED` | ปิดถ้าไม่ตั้ง | ตั้ง `true` เพื่ออ่าน Open-Meteo เมื่อเตรียมรายงาน |
| `WATER_FRESH_SECONDS` | `1200` | อายุการวัดน้ำสูงสุดสำหรับตัดสินใจร่วมกับสถานะจาก monitoring service |
| `ALERT_COOLDOWN_SECONDS` | `900` | ระยะพักการแจ้งซ้ำต่อประเภท (0–86400 วินาที) ระดับ warning ยังขึ้นเป็น critical ได้ในช่วงพัก |
| `ALERT_HYSTERESIS_METRES` | `0.03` | ระยะใต้เกณฑ์ที่ยืนยันว่าระดับลดลงแล้ว (0–1 เมตร) |
| `ALERT_RECOVERY_ENABLED` | `false` | ส่งข้อความเมื่อระดับกลับมาต่ำกว่าเกณฑ์ หลังเคยแจ้ง warning/critical |
| `ALERT_OUTAGE_ENABLED` | `false` | เปิดการแจ้งเรื่องข้อมูลขาดช่วงแยกจากระดับน้ำ |
| `ALERT_OUTAGE_SECONDS` | `1200` | ระยะตั้งแต่ตรวจรอบแรกแล้วไม่พบข้อมูลสด ก่อนสร้างเหตุข้อมูลขาดช่วง (60–86400 วินาที) |
| `ALERT_MAX_MESSAGES_PER_DAY` | `10` | จำนวนเหตุที่สำรองสิทธิ์ส่งต่อวันของระบบอัตโนมัติ (1–1000) |
| `ALERT_MAX_MESSAGES_PER_MONTH` | `100` | จำนวนเหตุที่สำรองสิทธิ์ส่งต่อเดือนของระบบอัตโนมัติ (1–10000) |

## Broadcast ถึงเพื่อนทั้งหมด

**ส่งการ์ดจากหน้าจำลองในเครื่อง** เปิด `/simulation-test` ใน Vite เลือกดูตัวอย่าง Flex แล้วกด **ส่งการ์ดนี้ถึงเพื่อนทั้งหมด** และยืนยัน เซิร์ฟเวอร์ใช้ Channel access token ที่ตั้งไว้ ขั้นตอนนี้ทำงานเมื่อกดและใช้การ์ดติดป้าย **[ทดสอบจำลอง]** [วิธีกดส่ง Broadcast](../simulation-test/README.md#ส่ง-broadcast-ถึงเพื่อนทั้งหมด)

**ส่งจาก LINE Official Account Manager** เปิด Manager → เลือก LINE OA ของโครงการ → **สร้างบรอดแคสต์** → **เพื่อนทั้งหมด** → ตรวจตัวอย่างและจำนวนผู้รับก่อนส่ง ใช้สิทธิ์ผู้ดูแล LINE OA ที่มีอยู่ หน้า `/simulation-test` บน Vercel มีลิงก์ไปที่ Manager และดูตัวอย่าง Flex ได้ [LINE Official Account Manager](https://manager.line.biz/) · [คู่มือ LINE เรื่องบรอดแคสต์](https://lineforbusiness.com/th/helpcenter/line-oa/manual/sales)

**ให้ BimClub ส่งอัตโนมัติ** ตั้งค่าต่อไปนี้ใน environment ของ Node worker บน VM ที่มีไฟล์สถานะถาวร นำ Channel access token ของบัญชี BimClub มาใส่ใน `LINE_CHANNEL_ACCESS_TOKEN` ฝั่งเซิร์ฟเวอร์ครั้งเดียว หากมี token ของ channel นี้อยู่แล้วให้ใช้ค่าเดิม

```dotenv
LINE_DELIVERY_MODE=broadcast
LINE_MESSAGE_FORMAT=flex
ALERT_RUNNER=worker
ALERTS_ENABLED=true
ALERT_DRY_RUN=true
```

ตั้ง `ALERT_STATE_PATH` เป็นไฟล์สถานะแบบ absolute path ที่ worker เขียนได้ เริ่ม worker แล้วตรวจผล `dry-run` สำหรับรอบที่มีเหตุ เมื่อพร้อมให้ส่งจริง ค่อยตั้ง `ALERT_DRY_RUN=false` แล้วเริ่ม worker ใหม่ LINE จะส่งถึงเพื่อนที่รับข้อความจาก OA ได้ ระบบ Broadcast อัตโนมัติไม่ต้องใช้ `LINE_TARGET_ID` และ worker ไม่ต้องใช้ `LINE_ALERT_API_KEY` หากยังทดสอบส่งเข้าแชตเดียว ให้คง `LINE_TEST_TARGET_ID` ไว้สำหรับการทดสอบ

LINE นับโควตาตามจำนวนผู้รับและอาจปฏิเสธทั้งรอบหากโควตาคงเหลือไม่พอ เพดาน `ALERT_MAX_MESSAGES_PER_*` ใน BimClub นับรอบแจ้งเตือน ให้ตรวจโควตา LINE OA ตามจำนวนเพื่อนก่อนเปิดส่งจริง เมื่อสลับระหว่าง Push และ Broadcast เหตุเดิมที่เริ่มส่งไปแล้วจะไม่ retry ไปยังกลุ่มใหม่ [Broadcast API](https://developers.line.biz/en/reference/messaging-api/#send-broadcast-message) · [โควตาและ HTTP 429](https://developers.line.biz/en/docs/messaging-api/handling-http-429-errors/)

## เลือกวิธีเรียกอัตโนมัติ

รายงานใช้รอบ scheduler หรือ worker เดียวกับการเฝ้าระวัง เมื่อเลยเวลาที่ตั้งไว้ ระบบจะส่งเมื่อถึงรอบที่ส่งได้ในวันนั้นตามเวลาไทย เหตุเฝ้าระวังที่รอส่งมีลำดับก่อน รายงานและการแจ้งเตือนใช้โควตาเดียวกัน ระบบบันทึกวันและคีย์เดิมเพื่อป้องกันรายงานซ้ำแม้ restart

- **Oracle worker** ตั้ง `ALERT_RUNNER=worker` ใน environment ของ VM แล้วใช้ `node server/alert-worker.js` หรือ systemd unit ตามคู่มือ Oracle บริการ HTTP จะไม่เปิดการประเมินอัตโนมัติในโหมดนี้ จึงมีผู้เขียนไฟล์สถานะ LINE เพียง process เดียว
- **HTTP scheduler** ตั้ง `ALERT_RUNNER=http` บน Node VM และให้ scheduler ที่ได้รับอนุญาตส่ง `POST /api/alerts/check` ผ่าน HTTPS พร้อม `Authorization: Bearer …` โดยไม่ส่ง body คำตอบ `busy` หมายถึงรอบก่อนหน้ายังทำงานอยู่ บริการตรวจหนึ่งครั้งต่อคำขอและมี LINE timeout 4 วินาที เพิ่มจากเวลาของ monitoring provider
- **Vercel** ใช้ dashboard และ manual API ได้ เส้นทาง automatic check ตอบ `503` เพราะ local filesystem ไม่คงทนข้าม instances ให้ scheduler เรียก Node VM ที่มี storage หรือใช้ worker บน VM หากเลือกบริการจัดตารางที่มีค่าใช้จ่าย ให้ตรวจความถี่ วิธีส่ง POST และราคาในแผนที่อนุมัติแล้ว Cron แบบเดิมบน Hobby ทำงานได้วันละครั้ง จึงไม่เหมาะกับคาบแจ้งเตือนตามเอกสารนี้ [Vercel Cron usage and pricing](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing)

## ทดสอบโดยไม่ส่งจริง

รัน `npm run dev` เปิด **ทดสอบการจำลอง** แล้วกด **ดูตัวอย่าง Flex · เฝ้าระวัง** การ์ดจะแสดงบนหน้าเว็บจาก JSON ชุดเดียวกับปุ่ม **ส่ง LINE จริง · เฝ้าระวัง** การดูตัวอย่างไม่ส่งเข้าแชต หากใช้ Postman ให้เปิดกลุ่ม **ดูตัวอย่าง Flex** แล้วเลือกแท็บ **Visualize** หลังเรียกคำขอ [คู่มือดูตัวอย่างและส่งการ์ดทดสอบ](LINE_FLEX_CARD.md#ดูตัวอย่างโดยไม่ส่งจริง) · [คู่มือ Postman](../simulation-test/README.md#ทดสอบการ์ด-line-ใน-postman)

การ์ดเฝ้าระวัง วิกฤต และน้ำลดแสดงกราฟหน้าตัดคลองบางบัวพร้อมชื่อและค่าของแต่ละเส้น ระดับน้ำ เกณฑ์วิกฤต และส่วนต่าง เมื่อกำหนด `LINE_PUBLIC_BASE_URL` การ์ดมีปุ่ม **เปิด Live Dashboard** และโหลดฉากจาก `/line/bang-bua.jpg` เมื่อมีข้อมูลตลิ่งและท้องคลองครบ โดยใช้ Flex JSON วาดระดับน้ำและป้ายกำกับ รายงานประจำวันใช้ภาพคลองเช่นกันและสำรองด้วยภาพคลื่น `/line/water-wave.png` เมื่อไม่มีข้อมูลพอวาดหน้าตัด การเคลื่อนไหวขึ้นกับการตั้งค่า Auto-play GIFs ของ LINE [คู่มือการ์ดแจ้งเตือน LINE](LINE_FLEX_CARD.md) · [LINE Flex Image](https://developers.line.biz/en/reference/messaging-api/nojs/#f-image)

Local smoke test ใช้ `LINE_ALERT_API_KEY` สำหรับทดสอบและค่าใน `.env.local` ดังนี้ เปลี่ยน `ALERT_STATE_PATH` ให้เป็น absolute path นอก Git checkout แล้วรัน `npm run build` และ `npm start`

```dotenv
ALERTS_ENABLED=true
ALERT_DRY_RUN=true
ALERT_RUNNER=http
ALERT_DAILY_REPORT_ENABLED=true
ALERT_DAILY_REPORT_TIME=07:00
ALERT_RAIN_FORECAST_ENABLED=true
ALERT_STATE_PATH=/absolute/private/path/flood-alert-state.json
```

```bash
flood_alert_key=$(node --env-file=.env.local -p 'process.env.LINE_ALERT_API_KEY')
printf 'header = "Authorization: Bearer %s"\n' "$flood_alert_key" |
  curl -fsS --config - -X POST http://127.0.0.1:4173/api/alerts/check
unset flood_alert_key
```

`idle` หมายถึงรอบนั้นยังไม่มีเหตุที่ต้องส่ง `no-eligible-observation` หมายถึงข้อมูลยังไม่เข้าเงื่อนไขประเมินหรือยังไม่ถึงเกณฑ์แจ้งข้อมูลขาดช่วง `dry-run` หมายถึงมีเหตุที่ระบบบันทึกแล้ว ไฟล์ dry-run ลงท้ายด้วย `.dry-run` และไม่ใช้ token หรือส่งข้อความจริง

## การส่งและตรวจสอบสถานะ

- ระบบประเมิน threshold เฉพาะค่าของสถานีคลองบางบัวที่ผ่าน validation มี vertical datum และ timestamp ยังอยู่ในช่วงสด ค่าที่เก่ากว่ารอบก่อนหน้าหรือเกณฑ์ที่หายจะไม่ทำให้แจ้งว่ากลับสู่สภาพปกติ
- ข้อความระบุผลประเมินเกณฑ์ของ BimClub เวลาที่สถานีตรวจวัด และเครดิตผู้ให้ข้อมูลพร้อมลิงก์ตาม source เช่น POPNIX Flood หรือสำนักการระบายน้ำ กรุงเทพมหานคร
- ระบบเขียน pending event และ `X-Line-Retry-Key` ถึงดิสก์ก่อนพยายามส่ง กรณี timeout, network error, `429` ที่ยัง retry ได้ หรือ `5xx` จะรอรอบถัดไปหลัง exponential backoff และใช้ข้อความและคีย์เดิม รวมไม่เกินสามครั้ง พร้อมเคารพ `Retry-After` หากได้รับ คำตอบ `409` ที่ LINE ยืนยันว่าเคยรับคีย์นี้จะนับเป็น accepted [LINE Retry Key](https://developers.line.biz/en/docs/messaging-api/retrying-api-request/)
- ระบบจำกัดจำนวนเหตุแบบรายวันและรายเดือนตามเวลาไทย สถานะ `quota` คือถึงเพดานภายใน หาก LINE แจ้งว่าโควตารายเดือนหมด ระบบพักจนถึงเดือนถัดไปและเก็บเหตุ `line-monthly-quota` ให้ผู้ดูแลตรวจ LINE Official Account Manager ตรวจโควตาตามจำนวนผู้รับจริงและข้อความจากระบบอื่นด้วย [แก้ปัญหา LINE HTTP 429](https://developers.line.biz/en/docs/messaging-api/handling-http-429-errors/)
- สถานะต่อเนื่องและเหตุการณ์ล่าสุด 200 รายการอยู่ในไฟล์ JSON ส่วนตัว JSON logs บันทึกชนิดเหตุ สถานะ จำนวนครั้ง และเหตุขัดข้อง โดยไม่เก็บ LINE token หรือผู้รับ หากไฟล์เสีย ระบบหยุดประเมินและตอบ `503` ให้ตรวจสิทธิ์หรือกู้จาก backup ตามคู่มือ Oracle
- Manual API รับเพียง JSON `{"message":"ข้อความ"}` และรับ `Idempotency-Key` แบบ UUID หากต้องส่งซ้ำ ผู้เรียกต้องส่ง UUID และข้อความเดิม ตั้ง `LINE_DELIVERY_MODE=broadcast` เพื่อส่งถึงเพื่อน OA โดยไม่ต้องกำหนด `LINE_TARGET_ID` หรือตั้ง `push` เพื่อคงผู้รับรายเดียว โควตาภายในและ threshold state มีผลกับระบบอัตโนมัติ ผู้เรียก manual ต้องจัดการความถี่ของตัวเอง

ไฟล์สถานะเวอร์ชัน 1 เก็บ `band` และ `lastMeasuredAt` เพื่อป้องกันการแจ้งซ้ำและการประเมินข้อมูลย้อนเวลา เก็บ `pending.water`, `pending.outage` และ `pending.daily` พร้อม retry key สำหรับเหตุที่ยังรอส่ง ส่วน `dailyReportDate` เก็บวันที่ตามเวลาไทยที่ระบบจองรายงานแล้ว และ `blockedUntil` กับ `quota` ใช้จำกัด LINE requests การแก้ไฟล์ระหว่าง service ทำงานอาจลบข้อมูลที่ใช้ป้องกันการส่งซ้ำ ให้หยุดผู้เขียนก่อนกู้ไฟล์

ก่อนส่งจริง ให้ผู้ดูแลอนุมัติบัญชี ผู้รับ และเวลาทดสอบ ยืนยัน scheduler ทำงานและเก็บสถานะได้หลัง restart แล้วจึงตั้ง `ALERT_DRY_RUN=false` สำหรับ production การตอบ `accepted` ยืนยันว่า LINE รับคำขอ ให้ตรวจแชตทดสอบหลังการทดสอบที่ได้รับอนุญาตเพื่อยืนยันการรับข้อความจริง
