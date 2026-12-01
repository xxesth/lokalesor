-- Yük testi verisi: İstanbul'da 1000 lokal (semt, konu ve günlük limit rastgele, tekrarlanabilir).
-- Demo kullanıcıları (seed:demo-users) soru soran turistler olarak kullanılır.
-- Çalıştırma: psql "$DATABASE_URL" -f load/seed.sql
select setseed(0.42);
insert into users (id, name, email, color, home_city, home_district, interests, verified, daily_limit)
select
  'load-' || i,
  'Yük Lokali ' || i,
  'load-' || i || '@load.local',
  (array['kobalt','safran','yosun','erik','deniz'])[1 + (i % 5)]::person_color,
  'istanbul',
  (array['kadikoy','moda','besiktas','beyoglu','uskudar','sariyer','fatih','sisli','bakirkoy','atasehir'])[1 + floor(random() * 10)::int],
  array(select t from unnest(array['local_food','nightlife','route','hidden_gem','safe_places','budget']::topic[]) t where random() < 0.35),
  random() < 0.7,
  1 + floor(random() * 5)::int
from generate_series(1, 1000) as i
on conflict (id) do nothing;
analyze users;
