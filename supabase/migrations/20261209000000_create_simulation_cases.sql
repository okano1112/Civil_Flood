-- ผลสมมติจากหน้า /simulation แยกจากข้อมูลตรวจวัดจริง
begin;

create table public.simulation_cases (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  canal_level_cm integer not null check (canal_level_cm between -40 and 40),
  campus_depth_cm integer not null check (campus_depth_cm between 0 and 100),
  created_at timestamptz not null default now()
);

-- ให้ผู้ดูแลนำเข้า CSV ผ่าน Dashboard ตารางนี้ยังไม่มี API สำหรับหน้าเว็บ
alter table public.simulation_cases enable row level security;
revoke all on table public.simulation_cases from public, anon, authenticated, service_role;

commit;
