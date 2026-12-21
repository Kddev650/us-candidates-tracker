-- 1. Ensure profiles has role & email (default viewer)
alter table public.profiles
  add column if not exists email text,
  add column if not exists full_name text,
  add column if not exists role text not null default 'viewer';

-- 2. Helper check for super_admin
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and lower(role) = 'super_admin'
  );
$$;

-- 3. Daily interviews by POC (IST date fallback)
create or replace view public.v_poc_daily_interviews as
select
  coalesce(nullif(trim(poc_name), ''), 'Unassigned') as poc_name,
  coalesce(
    nullif(trim(interview_date::text), ''),
    to_char((created_at at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD')
  ) as day_ist,
  count(*)::int as total_interviews,
  count(*) filter (where lower(coalesce(status, '')) = 'completed')::int as completed_interviews
from public.interviews
group by 1, 2;

-- 4. Interviews by Applying Employee
create or replace view public.v_employee_interviews as
select
  coalesce(
    nullif(trim(i.applying_employee), ''),
    nullif(trim(c.applying_employee), ''),
    'Unassigned'
  ) as applying_employee,
  count(*)::int as total_interviews,
  count(*) filter (where lower(coalesce(i.status, '')) = 'completed')::int as completed_interviews,
  count(distinct coalesce(i.candidate_id::text, lower(trim(i.candidate_name))))::int as unique_candidates
from public.interviews i
left join public.candidates c on c.id = i.candidate_id
group by 1;
