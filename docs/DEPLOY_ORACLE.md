# รัน Flood SPU บน Oracle Cloud VM

ใช้ Node HTTP server ตัวเดียวกับเครื่องนักพัฒนา ข้อมูลแจ้งเตือนจะอยู่บน persistent volume ของ VM คู่มือนี้ใช้กับ VM, DNS และใบรับรองที่โครงการมีสิทธิ์ใช้งานแล้ว

## รูปแบบติดตั้ง

| รูปแบบ | การรับคำขอ | การแจ้งเตือนอัตโนมัติ |
| --- | --- | --- |
| Vercel ทั้ง frontend และ API | Browser → Vercel CDN → Vercel Functions | Oracle worker หรือ scheduler ที่เรียก backend ติดตั้งแยกและมี durable state |
| Vercel frontend และ Oracle backend | Browser → Vercel external rewrite → HTTPS/Nginx → Node บน VM | Oracle worker หรือ HTTP scheduler บน backend |
| Oracle ทั้ง frontend และ API | Browser → HTTPS/Nginx → Node ซึ่งเสิร์ฟ `dist/` และ API | Oracle worker หรือ HTTP scheduler บน backend |

```mermaid
flowchart LR
  U[Browser] -->|Oracle ทั้งระบบ| X[Nginx HTTPS]
  U -->|Vercel frontend| V[Vercel CDN]
  V -->|External API rewrite| X
  X --> N[Node HTTP server]
  N --> P[POPNIX และ BMA ตามการตั้งค่า]
  W[Oracle worker] --> P
  W --> S[(ไฟล์สถานะบน persistent volume)]
  W --> L[LINE Messaging API]
```

## ติดตั้งบริการ Node และ reverse proxy

1. ตรวจ `node --version` ให้ตรงกับ `package.json` ใช้ Node 20.19.x ขึ้นไปใน major 20 หรือ 22.12.0 ขึ้นไป เตรียม `systemd`, Nginx และ TLS certificate ตรวจตำแหน่ง Node ด้วย `command -v node` แล้วปรับ `ExecStart` หากต่างจาก `/usr/bin/node`
2. สร้าง Linux service account `civil-flood` และ deploy โค้ดของรุ่นที่ผ่านการตรวจสอบไว้ใน `/opt/civil-flood/releases/<release>` ให้บัญชีบริการอ่านได้ จากรุ่นนั้นรันคำสั่งด้านล่างแล้วชี้ symlink `/opt/civil-flood/current` ไปที่ release ที่ build แล้ว เก็บอย่างน้อยหนึ่งรุ่นก่อนหน้าเพื่อ rollback

   ```bash
   npm ci
   npm run lint
   npm test
   npm run build
   ```

3. เตรียม `/etc/civil-flood/flood.env` เจ้าของ `root` mode `0600` เริ่มจาก [`../.env.example`](../.env.example) ตั้ง `HOST=127.0.0.1` และ `PORT=4173` แล้วคง `ALERTS_ENABLED=false` จนกว่าจะตรวจ dry run และได้รับอนุญาต ระบบ dashboard ใช้งานได้โดยไม่มีไฟล์เก็บ observation และไม่มี LINE credentials
4. ติดตั้ง [HTTP systemd unit](../deploy/oracle/civil-flood.service) ที่ `/etc/systemd/system/civil-flood.service` แล้วเริ่มบริการ systemd สร้าง state directory `/var/lib/civil-flood` ให้ service account หากใช้ attached persistent volume ให้ mount ให้พร้อมก่อนเริ่มบริการ

   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable --now civil-flood.service
   sudo systemctl status civil-flood.service
   curl -i http://127.0.0.1:4173/api/dashboard
   ```

5. ติดตั้ง [ตัวอย่าง Nginx](../deploy/oracle/civil-flood.nginx.conf) ในที่ที่ Nginx โหลด site config เปลี่ยน `flood.example.org` และตำแหน่งใบรับรองให้ตรงกับระบบ จากนั้นรัน `sudo nginx -t` และ `sudo systemctl reload nginx` เปิด 443 และ 80 เฉพาะสำหรับ HTTPS และ redirect ตามที่อนุมัติ จำกัด SSH ให้ทีมดูแลทั้งที่ OCI Network Security Group และ firewall บน VM พอร์ต Node 4173 รับเฉพาะ loopback และไม่ต้องเปิดเข้า VM จากภายนอก [Oracle Securing Compute](https://docs.oracle.com/en-us/iaas/Content/Security/Reference/compute_security.htm)
6. เปิด `https://<domain>/water` และ `https://<domain>/river` โดยตรงเพื่อยืนยัน SPA routing แล้วตรวจ JSON ของ `/api/dashboard` และ `/api/system/status` เทียบ timestamp กับ provider หาก upstream ขัดข้องให้บันทึกสถานะและเวลา ตรวจแยกจากการตอบของ Nginx และ Node

### เมื่อตั้ง Vercel เป็น frontend

ตั้ง External Rewrite สำหรับ API บน Vercel ให้ชี้ไปที่ `https://<oracle-domain>/api/...` แล้วทดสอบ URL ผ่าน Vercel Preview โดยคงการเรียก relative `/api/...` ใน browser และคง SPA rewrite แยกจาก API ดูการตั้งค่า cache และสูตรต้นทุนใน [คู่มือ Vercel](DEPLOY_VERCEL.md) หาก VM ใช้สำหรับ API อย่างเดียว สามารถกำหนด Nginx ให้ proxy เฉพาะ `/api/` และตอบ `404` สำหรับหน้าอื่นได้

ตรวจ Headers ของ response ผ่าน Vercel และ access log ฝั่ง Oracle เพื่อยืนยันว่า rewrite ถึง VM และไม่มีการเรียก Function สำหรับเส้นทางที่ตั้งใจ proxy โครงการ Vercel รุ่นเก่าอาจต้องเปิดการเคารพ cache headers ของ external origin ให้ใช้ freshness budget จาก backend และตรวจ `x-vercel-cache` ใน Preview [Vercel External Rewrites](https://vercel.com/docs/routing/rewrites#caching-rewrites-to-external-origins)

## ตั้ง worker หรือ scheduler

- **Worker** ตั้ง `ALERT_RUNNER=worker` ใน `flood.env` และ restart HTTP service ให้โหลดค่าเดียวกัน ติดตั้ง [worker systemd unit](../deploy/oracle/civil-flood-worker.service) ที่ `/etc/systemd/system/civil-flood-worker.service` ใช้ `systemctl daemon-reload` แล้ว `sudo systemctl enable --now civil-flood-worker.service` Worker ตรวจระดับน้ำตาม `ALERT_INTERVAL_SECONDS` ทีละรอบโดยไม่ขึ้นกับ HTTP traffic เมื่อ `ALERTS_ENABLED=false` worker จะเก็บข้อมูลระดับน้ำตาม storage configuration เท่านั้น
- **HTTP scheduler** ตั้ง `ALERT_RUNNER=http` และหยุด worker ที่เคยเปิด automatic alerts แล้วให้ scheduler ส่ง `POST /api/alerts/check` พร้อม Bearer key ไปยัง VM ถ้า scheduler อยู่บน VM ให้เรียก `127.0.0.1:4173` ถ้าอยู่ภายนอก ให้เพิ่ม Nginx exact location `location = /api/alerts/check` ที่ proxy ไป Node ตามตัวอย่างใน `location /` จำกัดต้นทางถึงเครือข่ายของ scheduler ตามข้อตกลง และใช้ HTTPS ตัวอย่าง Nginx ใน repo คืน `404` สำหรับ alert routes ผ่านอินเทอร์เน็ตโดยค่าเริ่มต้น
- **ทดสอบและติดตาม** ใช้ `ALERT_DRY_RUN=true` และ `ALERT_STATE_PATH=/var/lib/civil-flood/alert-state.json` แล้วอ่าน `sudo journalctl -u civil-flood-worker.service -f` หรือ log ของ HTTP service ตามโหมด ตรวจว่าไฟล์ `.dry-run` อยู่หลัง restart และตรวจรอบจาก scheduler แยกจาก dashboard ขั้นตอนตั้งค่าและทดสอบ LINE อยู่ใน [คู่มือ LINE](LINE_ALERT_SETUP.md)

ให้ใช้ผู้เขียนไฟล์ LINE เพียงหนึ่ง process และหนึ่ง VM ต่อไฟล์ หากใช้ snapshot storage สำหรับ observation ทั้งใน HTTP service และ worker ให้ตั้ง `MONITORING_STORE_FILE` คนละไฟล์ ใช้ `/etc/civil-flood/worker.env` mode `0600` กำหนดค่าเฉพาะ worker เช่น `MONITORING_STORE_FILE=/var/lib/civil-flood/worker-observations.json` หรือ `MONITORING_STORE_FILE=` เพื่อปิดของ worker ส่วน `flood.env` ตั้ง `/var/lib/civil-flood/api-observations.json` ได้ การแยก process ทำให้แต่ละ process มี cache ในหน่วยความจำของตัวเองและอาจดึงข้อมูลจาก upstream คนละรอบ

## สำรองข้อมูลและ rollback

- สำรองไฟล์ observation และ alert state จาก persistent volume ด้วยระบบ backup ที่ได้รับอนุญาต เก็บไฟล์และ credential แบบจำกัดสิทธิ์แยกกัน ระบบ LINE เก็บเหตุล่าสุด 200 รายการ และไฟล์ observation จำกัดพื้นที่ตาม storage policy ของระบบ
- เมื่อกู้ backup ให้หยุด worker/scheduler ที่เขียนไฟล์ จากนั้นกู้ไฟล์แบบจำกัดสิทธิ์ `0600` ให้เจ้าของ `civil-flood` ตรวจ timestamp และ schema แล้วเริ่มด้วย dry run ก่อน หาก snapshot LINE เก่ากว่าเหตุที่ส่งล่าสุด ตารางการส่งซ้ำและโควตาอาจคลาดเคลื่อน ให้ตรวจประวัติจาก logs ก่อนกลับไปเปิด live
- เมื่อต้อง rollback ให้หยุด worker ชั่วคราว ชี้ `/opt/civil-flood/current` กลับรุ่นที่ทราบว่าใช้งานได้ แล้ว restart HTTP service ตรวจหน้า dashboard และ API ก่อนเปิด worker อีกครั้ง ตรวจ schema ของ persistent files ก่อนใช้กับ release เก่า
- หากบริการขึ้นไม่ครบ ให้ตรวจ `journalctl -u civil-flood.service -n 100` และ `journalctl -u civil-flood-worker.service -n 100` ตรวจ symlink, `dist/index.html`, Node version, mount และ permission ของไฟล์ หาก `502` ที่ Nginx ให้เช็ก listener ที่ `127.0.0.1:4173` และผล `nginx -t`

ไฟล์ใน `deploy/oracle/` เป็นตัวอย่าง ยังต้องตรวจ `systemd-analyze verify`, `nginx -t`, HTTPS, upstream access, การ restart และ dry run บน VM ที่ได้รับอนุญาตก่อนเปิดใช้งานจริง
