-- Yük testinden sonra tutarlılık kontrolleri. Her satırda "ihlal" 0 olmalı.
-- Çalıştırma: psql "$DATABASE_URL" -f load/check.sql
with today as (
  select (date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul') as start
)
select 'günlük limiti aşan lokal' as kontrol, count(*) as ihlal
from (
  select a.local_id, count(*) as n
  from assignments a, today
  where a.assigned_at >= today.start
  group by a.local_id
) x join users u on u.id = x.local_id
where x.n > u.daily_limit
union all
select 'birden fazla bekleyen ataması olan soru', count(*)
from (select question_id from assignments where status = 'pending' group by question_id having count(*) > 1) x
union all
select 'kendi sorusu kendine atanan', count(*)
from assignments a join questions q on q.id = a.question_id
where a.local_id = q.tourist_id
union all
select 'atanmış ama bekleyen ataması olmayan soru', count(*)
from questions q
where q.status = 'assigned'
  and not exists (select 1 from assignments a where a.id = q.current_assignment_id and a.status = 'pending')
union all
select 'başka şehirdeki lokale atanan', count(*)
from assignments a join questions q on q.id = a.question_id join users u on u.id = a.local_id
where u.home_city <> q.city;

select status as soru_durumu, count(*) as adet from questions group by status order by status;
