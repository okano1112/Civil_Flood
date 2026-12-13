# นโยบายแคชและความสด

```mermaid
flowchart TD
    View["หน้าที่เปิดใช้อยู่"] --> Query["React Query 120 วินาที"]
    Query --> CDN{"CDN มีผลที่ยังใช้ได้"}
    CDN -->|HIT| Return["คืนค่าพร้อมเวลาและ deadline เดิม"]
    CDN -->|MISS| Api["Node หรือ Vercel Function"]
    Api --> Shared{"มี observation ที่ยังสดใน process"}
    Shared -->|มี| Return
    Shared -->|ไม่มี| Flight["คำขอคีย์เดียวกันรอ Promise เดียว"]
    Flight --> Upstream["ขอต้นทางตาม cooldown และ Retry-After"]
    Upstream --> Return
```

| ชั้น | นโยบาย |
| --- | --- |
| React Query | ใช้ key เดียวสำหรับ dashboard, stale time/poll 120 วินาทีเมื่อหน้าใช้งานอยู่, ยกเลิก request ที่เลิกใช้, retry ชั่วคราวได้ 1 ครั้ง, window focus และ background polling ปิด กราฟโหลดเมื่อเปิด แผนที่และฝนฉากมี query เฉพาะ |
| CDN | `Vercel-CDN-Cache-Control` ให้ TTL ไม่เกินเพดาน endpoint, เวลาที่เหลือจาก upstream cache หลังหัก Age และเวลาที่เหลือก่อน observation เปลี่ยนสถานะ เลือกค่าที่ต่ำสุดใน snapshot |
| Raw relay | เก็บ HTTP response ที่แคชได้ตาม max-age/s-maxage หลังหัก Age คีย์เป็น URL ต้นทางที่ระบบสร้างเอง รวมคำขอพร้อมกัน ลบรายการเมื่อหมดอายุ จำกัด 64 รายการ และจำกัด POPNIX upstream ต่อ client ที่ 8 คำขอพร้อมกันและ 60 คำขอต่อ 60 วินาที |
| Backend observation | น้ำ 300 วินาที ฝนและแม่น้ำ 600 วินาที คือรอบขอ observation ใหม่ต่อ process ที่ยังมีค่าซึ่งต้นทางอนุญาตให้เก็บ รูปแบบ normalized จะใช้ observation เดิมพร้อมเวลาวัดเดิมระหว่างรอรอบ เก็บประวัติไม่เกิน 900 วินาทีหรือตามเพดาน upstream แล้วแต่อันใดสั้นกว่า |
| Freshness | น้ำสด 20 นาที แสดงค่าค้างได้ถึง 60 นาที สถานะ stale ใช้เมื่อ upstream ระบุ stale หรือไม่มีการอ่านใหม่ที่ใช้ได้ แยกจาก threshold status ฝนและแม่น้ำสดเริ่มต้น 60 นาที มีเพดานแสดงสองเท่าของค่า fresh |
| Distributed | interface สำหรับ cache/store อยู่ที่ `server/services/` Redis หรือฐานข้อมูลต้องมี lock ข้าม process สำหรับ single-flight และนโยบาย TTL สอดคล้องกับต้นทาง |

CDN เพดาน dashboard และน้ำล่าสุด 120 วินาที ฝนและแม่น้ำ 300 วินาที และประวัติ 900 วินาที หาก POPNIX ให้ max-age 60 วินาที CDN จะใช้ได้ไม่เกิน 60 วินาที ข้อมูลที่มี อายุ 50 วินาทีจาก HTTP cache เหลือ budget 10 วินาที ค่า partial, stale, unavailable, คำขอที่มี Authorization, และ endpoint สถานะ/แจ้งเตือนจะไม่ถูกแชร์ใน CDN ฝนฉาก BMA เคารพ private/no-store ใช้ค่าร่วมกันได้เฉพาะคำขอที่รอผลเดียวกันในเวลาเดียวกัน ระหว่างที่ต้นทางให้ header ดังกล่าว

หากได้ HTTP 403 จะพักผู้ให้ข้อมูล 1 ชั่วโมงเป็นอย่างน้อย หากได้ 429 จะพักอย่างน้อย 60 วินาที และไม่น้อยกว่า Retry-After ข้อผิดพลาดอื่นใช้ exponential backoff เริ่ม 15 วินาที สูงสุด 300 วินาทีในแต่ละหมวด ดู `getSystemStatus()` เพื่อดูสถานะ process และ cache counters ดู log `upstream`, `cache`, `provider_failure`, `failover` เพื่อแยกการขอจริงจาก cache hit

cache ใน process ไม่แชร์ข้าม Vercel Functions, instance หรือการ deploy และสูญหายได้เมื่อ cold start การ HIT ที่ backend ยังเกิด Function Invocation ค่า cache hit จริงจึงต้องวัดจาก `x-vercel-cache`, logs, และ Usage dashboard ใน Preview ที่ได้รับอนุญาต [เอกสาร Vercel CDN](https://vercel.com/docs/caching/cdn-cache) · [Cache-Control](https://vercel.com/docs/caching/cache-control-headers)
