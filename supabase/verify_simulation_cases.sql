-- รันหลังสร้างตารางในฐานทดสอบ ผลทุกคอลัมน์ด้านล่างควรเป็น true
-- คำสั่ง rollback ท้ายไฟล์ลบข้อมูลตัวอย่างที่ insert ในรอบนี้
begin;

insert into public.simulation_cases (name, canal_level_cm, campus_depth_cm)
values ('กรณีทดสอบ น้ำต่ำกว่าขอบ', -15, 0),
       ('กรณีทดสอบ น้ำเสมอขอบ', 0, 0),
       ('กรณีทดสอบ น้ำสูงกว่าขอบ', 20, 10);

select
  not has_table_privilege('anon', 'public.simulation_cases', 'SELECT') as visitors_are_blocked,
  not has_table_privilege('authenticated', 'public.simulation_cases', 'INSERT') as browser_writes_are_blocked,
  not has_table_privilege('service_role', 'public.simulation_cases', 'SELECT') as data_api_is_blocked;

select name, canal_level_cm, campus_depth_cm, created_at
from public.simulation_cases
where name like 'กรณีทดสอบ %'
order by canal_level_cm;

rollback;
