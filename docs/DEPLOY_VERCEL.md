# Deploy บน Vercel

## เตรียม Preview

1. ใช้ repository และ branch สำหรับทดสอบที่ได้รับอนุญาต เลือก Vite, Build Command `npm run build`, Output Directory `dist` และ Node.js ที่ตรงกับ `engines` เช่น 22.x
2. ตั้งตัวแปร backend จาก [.env.example](../.env.example) ใน Preview แยกจาก Production เริ่มด้วย POPNIX และปิด BMA Direct, ปิด automatic alerts, เปิด dry-run และเว้น `MONITORING_STORE_FILE` กับ `ALERT_STATE_PATH` หากไม่มี backend ถาวร
3. ใช้ `vercel.json` ที่ตั้ง `sin1`, duration 20 วินาทีและ SPA rewrite ที่เว้น API/assets คำขอ POPNIX และ BMA ฝนมี timeout 4 วินาที BMA ระดับน้ำตั้ง 7 วินาทีเนื่องจาก payload ใหญ่ การขอน้ำสองแหล่งแบบ failover ใช้เวลารอเครือข่ายรวมไม่เกินประมาณ 11 วินาที ส่วนฝนและแม่น้ำใน dashboard ทำขนานกัน ตรวจ region และ duration ใน Preview เพราะ region ไม่ใช่วิธีแก้ HTTP 403 [Region](https://vercel.com/docs/functions/configuring-functions/region) · [Duration](https://vercel.com/docs/functions/configuring-functions/duration)
4. เปิด direct URL `/water`, `/history`, `/river` และ `/map` ตรวจ `/api/dashboard`, `/api/water-level/latest`, `/api/water-level/history?stationId=22&hours=24` และ `/api/system/status` ตรวจว่า HTTP error ไม่ถูกเสิร์ฟเป็น HTML และ route เก่าที่แผนที่ใช้ยังตอบ
5. เรียก `curl -sS -D - -o /dev/null https://PREVIEW_HOST/api/dashboard` 2 ครั้งภายใน TTL จากจุดเดียวกันและตามสิทธิ์อนุญาตของ deployment สำหรับการตรวจเวลาใน JSON ให้รันโดยเอา `-o /dev/null` ออก ดู `x-vercel-cache`, Cache-Control, เวลาใน JSON และจำนวน function logs ค่า MISS อาจเกิดเมื่อข้อมูลไม่ครบ, TTL ต้นทางหมด หรือคนละ region ตรวจ no-store ของ error/alert routes แยก [Vercel CDN](https://vercel.com/docs/caching/cdn-cache)
6. ใช้ Preview ที่ตรวจผ่านก่อนขออนุมัติ Promote หากเกิด regression ใช้ Instant Rollback ไป deployment ที่อนุญาต แล้วตรวจค่าตัวแปรและ cron ใน deployment เดิมด้วย [Promote](https://vercel.com/docs/deployments/promoting-a-deployment) · [Instant Rollback](https://vercel.com/docs/instant-rollback)

การตรวจสอบ config ในเครื่องใช้ handler mocks ผลทดสอบ CDN region, upstream จาก Vercel และ usage ต้องตรวจบน Preview จริงภายหลัง

Vercel Hobby จำกัด 12 Functions ต่อ deployment สำหรับโปรเจกต์ Vite ที่ใช้ `api/` โดยตรง เส้นทางข้อมูลตรวจวัดทั้งหกใช้ rewrite ไปที่ [`api/monitoring.js`](../api/monitoring.js) เพื่อคง URL เดิม เวอร์ชันที่รวม API ทดสอบ LINE และจำลองน้ำล้นใช้ 12 Functions [ข้อจำกัด Vercel Functions](https://vercel.com/docs/functions/runtimes#functions-created-per-deployment)

### ตรวจสิทธิ์หน้าจำลอง

ก่อน Deploy ให้อัปเดต [บัญชีชื่อผู้ใช้และรหัสผ่าน](CAMPUS_FLOOD.md#ตั้งบัญชีชื่อผู้ใช้และรหัสผ่าน) โดยแทนค่า `SIMULATION_PASSWORD_HASH` เดิมด้วยค่าแบบ `scrypt-v2` และเปลี่ยน `SIMULATION_SESSION_SECRET` พร้อมกัน ตั้ง `SIMULATION_LINE_ENABLED=false` เพื่อสาธิตอย่างเดียว หรือเปิดสิทธิ์ส่งตาม [คู่มือผู้ดูแล](ADMIN_SETUP.md) แล้วจึง Deploy และทดลองเข้าที่ `/admin`

สำหรับ Google ระบบใช้ [การตั้งค่าผู้ดูแลเดิม](ADMIN_SETUP.md) และ Function `api/simulation.js` ใน deployment เดียวกับหน้าเว็บ ตรวจว่า `ADMIN_ORIGIN` และ URL สำหรับรับผลการล็อกอินตรงกับโฮสต์ที่ทดสอบก่อนเปิด `ADMIN_REQUIRE_LOGIN=true`

1. เปิดหน้าต่างส่วนตัว ตรวจว่า `/water` เปิดได้และไม่มีเมนู **ระบบสาธิตและ Debug** ทั้งบนเดสก์ท็อปและมือถือ
2. เมื่อระบบผู้ดูแลพร้อม ให้เปิด `/simulation` และ `/api/simulation?view=page` โดยยังไม่ล็อกอิน ทั้งสองลิงก์ควรพาไป `/admin` ส่วน `GET /api/simulation` ควรตอบ `401` หากยังตั้งค่าผู้ดูแลไม่ครบ API จะตอบ `503`
3. เข้าสู่ระบบด้วย Google จาก `/admin` ด้วยบัญชีที่ได้รับสิทธิ์ เลือก **ระบบสาธิตและ Debug** แล้วลอง [ปรับค่าจำลอง](CAMPUS_FLOOD.md) จากนั้นออกจากระบบและตรวจว่าเมนูหายไป

## ใช้ Oracle เป็น backend

สำหรับแบบแยก service ให้ build จาก branch สำหรับ frontend-only ที่ไม่รวม directory `api/` ใน Vercel artifact และเอาคีย์ `functions` ออกจาก config ของ branch นั้น จากนั้นเพิ่ม rewrite ต่อไปนี้ก่อน SPA rewrite เปลี่ยน hostname เป็น Oracle HTTPS ที่กำหนดเอง แล้วตรวจว่า requests ไม่มี CORS error และใช้ API ที่ VM จริง ตัวอย่าง Nginx บล็อก public alert routes โดยค่าเริ่มต้น จึงให้ scheduler เรียก VM ผ่านเครือข่ายที่อนุญาตหรือรัน worker ที่ VM [External rewrites](https://vercel.com/docs/routing/rewrites) · [คู่มือ Oracle](DEPLOY_ORACLE.md)

```json
{
  "source": "/api/:path*",
  "destination": "https://flood-api.example.edu/api/:path*"
}
```

Vercel Cron แบบ Hobby ทำงานรายวันและเวลาอาจคลาดภายในชั่วโมง จึงไม่เหมาะกับการตรวจระดับน้ำทุก 2 นาที ใช้ Oracle worker หรือ authorized scheduler แบบ POST ไปยัง Oracle หากต้องการตั้ง paid scheduling ให้ยืนยันค่าใช้จ่ายและที่เก็บ state ก่อนเปิด [Cron usage](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing) · [LINE setup](LINE_ALERT_SETUP.md)

## ประมาณการใช้ทรัพยากร

สมมติผู้ใช้เปิดพร้อมกันเฉลี่ย 100 คนเป็นเวลา 8 ชม./วัน ใช้ 2 cache regions (ผู้ใช้กระจายใกล้เคียงกัน) เทียบการ poll น้ำ ฝน และแม่น้ำ 3 endpoint ทุก 60 วินาที กับ dashboard เดียวทุก 120 วินาที สมมติ compressed dashboard 5 KB และ CDN HIT 10% ในตัวอย่าง ชุดน้ำ ฝน และแม่น้ำอาจมี cache budget เพียง 60 วินาทีในบางช่วง ผลจริงขึ้นกับความสด ตำแหน่งผู้เรียกและการกระจายคำขอ

| ตัววัดต่อวัน | วิธีคำนวณ | ผลตามสมมติฐาน |
| --- | --- | --- |
| API requests จาก browser เดิม | 100 × 8 × 60 × 3 | 144,000 |
| Dashboard browser requests ปัจจุบัน | 100 × 8 × 60 ÷ 2 | 24,000 (ลด 83.3% สำหรับชุดที่เปรียบเทียบ) |
| Edge requests เฉพาะ polling | เท่าจำนวน browser requests | 24,000 ยังไม่นับ static assets, แผนที่ และกราฟ |
| Function invocations เฉพาะ dashboard | 24,000 × (1 − 0.10) | 21,600 หาก cache HIT 0% จะเป็น 24,000 |
| Transfer ของ dashboard | 24,000 × 5 KB | 120 MB โดยประมาณก่อนนับ request/response headers |
| Upstream รอบปกติต่อ warm process | 8 ชม. ÷ 300 s + 2 × (8 ชม. ÷ 600 s) | 192 การกระจายเป็น 2 process อิสระอาจเป็น 384 เมื่อแต่ละ process รับ traffic ตลอดช่วงเวลา |

จำนวน upstream จริงเพิ่มได้เมื่อ cold start, ไม่อนุญาต cache, มี failover, query ประวัติ, ฝนฉาก, แผนที่ หรือ worker แยก ความถี่ upstream ลดลงเมื่อ cache ยังใช้ได้แม้ function ถูก invoke บันทึก `upstream` logs เพื่อวัดปริมาณจริง ใช้ Usage dashboard ดู Edge Requests, Fast Data Transfer, Fast Origin Transfer, Function Invocations, Active CPU และ Provisioned Memory พร้อมกัน ค่า CPU นับช่วงรันโค้ด ส่วน memory รวมเวลาที่ instance ถือหน่วยความจำระหว่างรอ I/O [Function usage](https://vercel.com/docs/functions/usage-and-pricing) · [CDN usage](https://vercel.com/docs/manage-cdn-usage)

Hobby มีข้อกำหนดให้ใช้ส่วนบุคคลหรือไม่ใช่เชิงพาณิชย์ ตรวจสิทธิ์ตามลักษณะงานมหาวิทยาลัยกับ Vercel และผู้ดูแลบัญชีก่อนเปิดจริง ดู quota ปัจจุบันในบัญชีและเอกสาร [Hobby](https://vercel.com/docs/plans/hobby) · [Terms](https://vercel.com/legal/terms)
