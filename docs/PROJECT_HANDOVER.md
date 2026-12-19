# คู่มือรับมอบ Flood SPU สำหรับผู้ดูแลรุ่นถัดไป

## สถานะก่อนส่งมอบ

Flood SPU เป็น dashboard สาธารณะสำหรับอ่านระดับน้ำและฝน ผู้ชมเปิด `/water` ได้โดยไม่ต้องสร้างบัญชี ส่วน `/simulation` และ `/api/simulation` ใช้ [บัญชีชื่อผู้ใช้และรหัสผ่าน](CAMPUS_FLOOD.md) หรือสิทธิ์ผู้ดูแลจาก [ระบบ Google OAuth และ Supabase](ADMIN_SETUP.md) เดียวกับ `/admin` มีไฟล์ SQL เตรียมให้ผู้ดูแลนำ CSV กรณีจำลองเข้า Supabase ได้ เมื่อเปิดระบบผู้ดูแล ให้ส่ง LINE ผ่านหน้าจัดการตามสิทธิ์ ค่าเริ่มต้นปิดการแจ้งเตือนอัตโนมัติและปิด BMA Direct [สถาปัตยกรรม](ARCHITECTURE.md) · [ตัวแปรตัวอย่าง](../.env.example)

เมื่อตรวจวันที่ 9 ธันวาคม 2569 `main` และ `origin/main` ในเครื่องชี้ที่ `1735140` ส่วนงาน refactor และไฟล์คู่มือใหม่ยังอยู่ใน working tree การ clone จาก GitHub จึงยังไม่ได้โค้ดชุดนี้ ให้บันทึก commit hash ของรุ่นรับมอบหลังตรวจ diff และรวมไฟล์ใหม่ใน branch ที่ได้รับอนุมัติ การเพิ่มสิทธิ์ GitHub, Vercel หรือบริการอื่นต้องตรวจจากหน้าเจ้าของบริการของโครงการ [ผลทดสอบและรายการไฟล์](TEST_REPORT.md)

หากยังไม่มีโฮสต์ของงานวิจัย วิธีที่ใช้ขั้นตอนน้อยคือให้เพื่อนสร้าง GitHub repository หรือ Organization, Vercel Project และ Supabase Project ที่ต้องใช้ด้วยบัญชีของเพื่อน ให้ผู้พัฒนาเข้าร่วมแค่ช่วงส่งงาน จากนั้นให้เพื่อน clone, สร้าง Preview และทดลองนำเข้า CSV ด้วยบัญชีของตนเอง หากมีบริการเดิมที่ต้องรักษา URL หรือข้อมูลไว้ ใช้การโอน Project ตามขั้นตอนของบริการนั้น [เตรียม Supabase](SUPABASE_SETUP.md)

## บัญชีรายการส่งมอบ

เก็บรายการนี้ในพื้นที่ภายในที่ทีมเข้าถึงได้ ระบุผู้ดูแลหลัก ผู้ดูแลสำรอง ทีมเจ้าของ ชื่อทรัพยากร และวันทดสอบสิทธิ์ ให้ผู้รับใช้บัญชีของตัวเอง เปิด MFA ตามที่บริการรองรับ และรับ role ที่จำเป็น เก็บเฉพาะชื่อ secret และตำแหน่งที่เก็บในรายการ ใช้ secret manager หรือระบบตั้งค่าของบริการสำหรับค่าจริง เก็บรหัสผ่าน, token, SSH private key และรหัสกู้บัญชีไว้กับเจ้าของแต่ละบัญชี

| สิ่งที่ต้องส่งมอบ | รายการที่ผู้ดูแลต้องยืนยัน |
| --- | --- |
| GitHub | URL repository, owner หรือทีม, branch และ commit hash ที่ส่งมอบ, สิทธิ์เปิด Pull Request, ผู้อนุมัติ merge และรายการ GitHub App, webhooks หรือ deploy keys ถ้ามี |
| Vercel | Team และ project, GitHub repository ที่เชื่อมอยู่, branch production, Preview URL, environment variable names แยก Preview/Production, deployment สำหรับ rollback, integrations และผู้ดู usage/billing |
| Supabase ถ้ามีโครงการเกี่ยวข้องแยกอยู่ | Organization, project ref, region, ผู้ถือ Owner, แผนและผู้จ่าย, Vercel Marketplace connection, ขอบเขต Database/Auth/Storage, ที่อยู่ backup และผลกู้คืนล่าสุด |
| Oracle Cloud ถ้าใช้ VM | Tenancy/compartment, VM และ region, กลุ่ม IAM, วิธีเข้าด้วย public key ของแต่ละคน, systemd services และ persistent volume, ผู้ดู billing และ backup |
| LINE ถ้าเปิดการแจ้งเตือน | LINE Official Account, Provider และ Messaging API channel, ผู้มีสิทธิ์ดูแลทั้งสองหน้าจอ, ผู้อนุมัติผู้รับ, ที่เก็บ `LINE_CHANNEL_ACCESS_TOKEN` และ `LINE_ALERT_API_KEY`, เจ้าของ scheduler และโควตา |
| Domain และ DNS ถ้ามี | Registrar, ทีมเจ้าของ, DNS records ปัจจุบัน, วันต่ออายุ, ผู้ดูแล TLS และค่าที่ใช้ย้อนกลับ |
| ข้อมูลต้นทางและข้อมูลสำรอง | ผู้ติดต่อและหลักฐานสิทธิ์ BMA, เงื่อนไขเครดิต POPNIX, ที่อยู่ backup ของ `MONITORING_STORE_FILE`, live `ALERT_STATE_PATH` และผลเปรียบเทียบต้นทางถ้ามี, ผู้รับผิดชอบกู้คืน |

## ส่งต่อสิทธิ์ตามบริการ

1. **GitHub** ให้ผู้รับ clone และเปิด PR ด้วยบัญชีของตนเองก่อน หากต้องการย้าย repository ไป GitHub Organization ของโครงการ ให้ผู้มีสิทธิ์ Admin ตรวจนโยบายทั้งสองฝั่งและสิทธิ์สร้าง repository ในปลายทาง ตรวจ branch protection, GitHub App และ deploy keys หลังย้าย แล้วอัปเดต `origin` ของเครื่องผู้ดูแล [GitHub repository ownership transfer](https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository)
2. **Vercel** ให้ผู้รับเข้า Team และเห็น Preview, logs และ project settings ตาม role ของตนเอง หากต้องย้าย Project ผู้ดำเนินการต้องเป็น Owner ของทีมเดิมและอยู่ในทีมปลายทาง ตรวจ Git connection, domain, variables และ billing ในหน้าสรุปก่อนยืนยัน จากนั้นตรวจ Preview และเชื่อม integrations ที่ต้องติดตั้งใหม่ ผู้ดูแล DNS ควรยืนยันการควบคุม root domain แยกต่างหาก [Vercel project transfer](https://vercel.com/docs/projects/transferring-projects) · [คู่มือ Deploy Vercel](DEPLOY_VERCEL.md)
3. **Oracle Cloud** ให้ผู้ดูแล tenancy เพิ่มบัญชีใหม่เข้า IAM group ที่เหมาะกับ compartment ทดลองเข้าด้วย SSH key ของผู้รับ ตรวจสถานะ `civil-flood.service` และ `civil-flood-worker.service` ถ้าเปิดใช้งาน และทดสอบกู้ไฟล์จาก persistent volume ใน staging [Oracle IAM policies](https://docs.oracle.com/en-us/iaas/Content/Identity/Concepts/policies.htm) · [คู่มือ Deploy Oracle](DEPLOY_ORACLE.md)
4. **LINE** ให้ผู้ดูแลเดิมเพิ่มสิทธิ์ใน LINE Official Account Manager และตรวจ role ของ Messaging API channel ใน LINE Developers Console แยกกัน ให้ผู้รับยืนยันว่าเห็นบัญชีและ channel ที่ถูกต้อง ตรวจ quota และ dry run ก่อนปรับ key หรือผู้รับจริง เมื่อหมุนคีย์ ให้ปรับ backend และ scheduler ที่ใช้คีย์นั้นในช่วงเปลี่ยนผ่านที่ตกลงกัน [LINE Official Account Manager](https://help.line.me/official_account/web/categoryId/20010173/3/pc?lang=en) · [LINE Developers roles](https://developers.line.biz/en/docs/line-developers-console/managing-roles/) · [คู่มือ LINE ของโครงการ](LINE_ALERT_SETUP.md)

### กรณีมี Supabase ที่ต้องส่งมอบแยกต่างหาก

- **ส่งมอบทั้ง Organization** ใช้กรณีส่งทุก project ใน Organization นั้น ให้ Owner เดิมเชิญผู้รับเป็น `Owner` หรือเลื่อนสมาชิกเดิม ผู้รับกดยอมรับแล้วตรวจสิทธิ์จัดการสมาชิก โปรเจกต์ และ billing ด้วยบัญชีของตนเอง ให้ทีมปลายทางยืนยันช่องทางชำระเงินและ backup และเก็บสำเนา SQL snippets หรือรายงานที่ต้องใช้ก่อน Owner เดิมออกจากทีม หาก Organization ถูกจัดการผ่าน Vercel Marketplace ให้กำหนด Owner ผ่าน Vercel Team [Supabase ownership transfer](https://supabase.com/docs/guides/platform/project-transfer/transfer-ownership)
- **ย้ายเฉพาะ Project เดิม** ผู้ดำเนินการใช้บัญชีเดียวกันที่เป็น `Owner` ใน Organization ต้นทางและมี role ระดับทั้ง Organization ในปลายทาง ตัวอย่างเช่น `Developer` แบบทั้ง Organization ตรวจ prerequisite, การเชื่อม GitHub, billing และผลตรวจของ Dashboard ก่อนใช้ **Transfer project** วิธีนี้คง project ref, URL, API keys และข้อมูลเดิม จากนั้นตรวจ access token แบบจำกัดขอบเขต, integrations และ plan ของปลายทาง [Supabase project transfer](https://supabase.com/docs/guides/platform/project-transfer) · [สิ่งที่เปลี่ยนหลังโอน](https://supabase.com/docs/guides/platform/project-transfer/what-changes)
- **กรณี Vercel Marketplace** เมื่อย้ายออกไปยัง Organization ที่ Supabase จัดการ การเชื่อม storage เดิมใน Vercel จะถูกถอดและ token ที่ Vercel ออกให้ทีมเดิมหยุดใช้ได้ ให้ตรวจการเชื่อมและตั้งค่า integration ใหม่ผ่าน Dashboard เก็บ Marketplace integration เดิมไว้จนย้ายและตรวจทุก project ที่ต้องการเก็บครบ การถอนการติดตั้งจะลบ project ที่ยังอยู่ใน Organization แบบ Marketplace [Supabase transfer from Vercel Marketplace](https://supabase.com/docs/guides/platform/project-transfer/vercel-marketplace)
- **ย้ายฐานข้อมูลไป Project ใหม่** ใช้เมื่อมีเหตุให้สร้าง Project ใหม่ เช่น เปลี่ยน region หรือทำระบบ staging แยก ทำ backup และทดลอง restore ก่อน โปรเจกต์ใหม่มี ref และ URL ใหม่ ให้ตรวจ API keys, Auth การเข้าสู่ระบบและ session, Storage objects, การตั้งค่า RLS, Functions และ integrations แยกตามสิ่งที่ใช้งาน สำรองก่อนเปลี่ยนปลายทางและตกลงวิธีจัดการข้อมูลที่ถูกเขียนระหว่างย้าย [Migrating within Supabase](https://supabase.com/docs/guides/platform/migrating-within-supabase) · [Restore to a new project](https://supabase.com/docs/guides/platform/clone-project)

## ให้ผู้รับทดลองจากเครื่องตัวเอง

1. Checkout branch หรือ commit ที่ระบุในรายการส่งมอบ ตรวจ `git status --short` และ `git rev-parse --short HEAD` ให้ได้รุ่นที่ตกลงกัน ตรวจการตั้งค่าตัวอย่างและเริ่มด้วย POPNIX, `BMA_DIRECT_ENABLED=false`, `ALERTS_ENABLED=false` และ `ALERT_DRY_RUN=true` สำหรับการตรวจทั่วไป [README](../README.md) · [ตัวแปรตัวอย่าง](../.env.example)

   ```sh
   npm ci
   npm run lint
   npm test
   npm run build
   npm start
   ```

2. เปิด `http://127.0.0.1:4173` และทดสอบ direct URL `/water`, `/history`, `/river` และ `/map` ตรวจ `/api/dashboard` และ `/api/system/status` ว่าเป็น JSON บนโฮสต์ที่ตั้งค่าระบบผู้ดูแลแล้ว ให้ตรวจว่าเมื่อเปิด `/simulation` โดยยังไม่ล็อกอิน ระบบพาไป `/admin` จากนั้นเข้าสู่ระบบด้วย Google ด้วยบัญชีของผู้รับ เลือก **ระบบสาธิตและ Debug** แล้ว [ทดลองปรับระดับน้ำ](CAMPUS_FLOOD.md) ตรวจว่า `/water` ยังแสดงข้อมูลจริง หากใช้ฐานข้อมูลกรณีจำลอง ให้ทดลองนำเข้า CSV ที่ Supabase Project สำหรับทดสอบ [สัญญา API](API_REFERENCE.md) · [เตรียม Supabase](SUPABASE_SETUP.md)
3. ใช้ staging หรือ Vercel Preview ที่ได้รับอนุญาต ตรวจ Git commit, branch, runtime logs, HTTP routing, cache headers และการเข้าถึงของผู้รับ หากใช้ Oracle ให้ตรวจการ restart และกู้ข้อมูลแบบ dry run หากใช้ LINE ให้ทดสอบคำขอไม่มีคีย์ การตรวจแบบ dry run และจังหวะ scheduler โดยปิดการส่งจริง การส่ง LINE จริงมีรอบอนุมัติแยกต่างหาก [คู่มือ LINE](LINE_ALERT_SETUP.md)
4. ให้ผู้รับบันทึกวันตรวจ ชื่อผู้ทดสอบ commit hash, URL ที่ใช้ตรวจ, ผล build/test, จุด rollback และงานที่ยังค้างไว้ในรายการส่วนตัวของทีม เมื่อผู้รับยืนยันสิทธิ์และการกู้คืนได้แล้ว จึงนัดหมายการเปลี่ยน production หรือถอนสิทธิ์ผู้ดูแลเดิมตามที่อนุมัติ [รายการก่อน production](TEST_REPORT.md#ตรวจความพร้อมก่อน-production)

## แผนย้อนกลับ

- ใช้ commit และ deployment ล่าสุดที่ตรวจแล้วเป็นจุดย้อนกลับ หากหน้าเว็บหรือ API ของ release ใหม่มีปัญหา ให้ผู้ดูแลใช้ Vercel Instant Rollback หรือเปลี่ยน symlink รุ่นเดิมบน Oracle แล้วตรวจ `/api/dashboard` และหน้าเว็บ ก่อนเปิด scheduler อีกครั้ง [Vercel Instant Rollback](https://vercel.com/docs/instant-rollback) · [Oracle rollback](DEPLOY_ORACLE.md#สำรองข้อมูลและ-rollback)
- หากเกี่ยวกับ LINE ให้หยุด writer ก่อนคืน snapshot สถานะ แล้วตรวจ schema, เวลาของ snapshot, quota และข้อมูลป้องกันการส่งซ้ำ เริ่มตรวจด้วย dry run และให้ผู้รับผิดชอบอนุมัติก่อนเปิดส่งจริง [การสำรองและกู้คืน](MAINTENANCE.md#สำรองและกู้คืน)
- หากเปลี่ยน DNS ให้ผู้ดูแลเก็บค่าก่อนเปลี่ยนและตรวจหลังย้อนกลับตาม TTL หากเป็น Supabase transfer การย้ายกลับต้องทำ transfer ใหม่และผ่านการตรวจสิทธิ์อีกครั้ง ส่วนการย้ายไปฐานข้อมูลใหม่ให้ตรวจว่าข้อมูลหลัง cutover ถูกบันทึกที่ใดก่อนย้อนปลายทาง [Supabase project transfer](https://supabase.com/docs/guides/platform/project-transfer)

การจัดทำคู่มือนี้ครอบคลุมการตรวจ repository และเอกสารทางการ ยังไม่มีการเชิญผู้ใช้ โอนบัญชี ย้ายฐานข้อมูล สลับ DNS deploy หรือส่งข้อความ LINE จริง
