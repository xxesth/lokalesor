# Yük testi sonuçları

Tarih: 2026-12-01 · Yapan: Mali (Claude ile)

## Ne ölçtük
1. **Eşzamanlı soru sorma ve kapasite yarışı:** Turistler aynı anda soru soruyor. Her soru bir transaction içinde en uygun lokale atanıyor. Lokallerin günlük kapasitesi test sırasında doluyor, sonraki sorular açık havuza düşüyor. Her döngüde turist sorusunu bir de açıyor.
2. **Yatay ölçekleme:** Aynı yükü Caddy arkasında 1, 2 ve 4 api kopyasıyla tekrarladık.
3. **Anlık bildirim (SSE):** Tek realtime kopyasına 1000 ve 5000 eşzamanlı bağlantı açıp Redis'ten olay yayınladık.

Her testten sonra veritabanında tutarlılık kontrolü yaptık (`load/check.sql`): günlük limitini aşan lokal, aynı soruda iki bekleyen atama, kendi sorusunu alan kişi, başka şehre giden soru, takılı kalan soru.

## Ortam
- Tek dizüstü bilgisayar: 12 çekirdek, 13 GB bellek. k6, Postgres 17, Redis 7, Caddy ve bütün api kopyaları aynı makinede, birbiriyle yarışarak çalıştı. Gerçek sunucularda sayılar daha yüksek olur.
- Veri: İstanbul'da 1000 lokal (günlük toplam kapasite 2988) + 14 demo kullanıcısı. Soru soranlar İstanbul dışındaki 7 demo kullanıcısı.
- Yük: k6, saniyede 300 soruya kadar artan istek (`load/ask.js`).

## Sonuçlar

### Soru sorma ve yatay ölçekleme
| api kopyası | Saniyede işlenen soru | Ölçekleme | Hata | Tutarlılık ihlali |
|---|---|---|---|---|
| 1 | 63 | 1× | %0 | 0 |
| 2 | 106 | 1,7× | %0 | 0 |
| 4 | 123 | 1,9× | %0 | 0 |

- Her soru iki istektir (sor + aç). 4 kopyada saniyede yaklaşık 250 istek işlendi.
- Hiçbir istek hata vermedi. Kapasite tam doldu ama hiçbir lokal limitini aşmadı.
- Yük kapasitenin altındayken (saniyede 30 soru) soru sorma süresi p50 28 ms, p95 36 ms.

### Anlık bildirim (tek realtime kopyası)
| Bağlantı | Açılış süresi | İletilen olay | Gecikme p50 / p95 / p99 | Bellek |
|---|---|---|---|---|
| 1000 | 0,8 sn | 20.000 / 20.000 (%100) | 15 / 25 / 30 ms | 109 MB |
| 5000 | 1,8 sn | 100.000 / 100.000 (%100) | 61 / 105 / 114 ms | 172 MB |

Bağlantı başına yaklaşık 20 KB bellek. realtime durum tutmadığı için daha fazla bağlantıda kopya eklenir (Caddy `least_conn`).

## Testte bulunan ve düzeltilen hata
2 ve 4 api kopyasıyla ilk denemede 44-60 lokal günlük limitini aştı. İki sebep vardı (`core/assignments.ts` → `lockFirstAvailable`):
1. Lokal satırı kilitlenirken bugünkü atama sayısı **aynı sorguda** sayılıyordu. Postgres sorgunun görüntüsünü kilitten önce aldığı için, kilidi az önce bırakan transaction'ın eklediği atama görünmüyordu. Çözüm: kilit ve sayım ayrı sorgular.
2. Sayım "şimdiye kadar" (`<= now`) diye sınırlanıyordu. `now` transaction başında alındığından, sonra başlayıp önce bitiren transaction'ın ataması "gelecekte" kalıp sayılmıyordu. Kopyalar arası saat farkı da aynı etkiyi yapar. Çözüm: üst sınır kaldırıldı.

Düzeltmeden sonra bütün denemelerde ihlal 0. Hatayı yakalayan test `core/assignments.test.ts`'e eklendi: 8 ayrı bağlantı havuzu (8 api kopyası gibi), farklı saatler, 400 eşzamanlı soru, 5 tur. Eski kodda her seferinde kırmızı, yenisinde yeşil.

## Darboğaz

- **1-2 kopyada darboğaz api'nin işlemcisiydi.** Node tek çekirdekte çalışıyor. Profile göre zamanın yarısından fazlası, veritabanı satırlarını JS nesnelerine çevirmeye gidiyordu. Sebep: her soruda şehirdeki **bütün lokaller** okunuyor, sıralama JS'te yapılıyordu.
- **4 kopyada darboğaz Postgres'e kaydı** (4,4 çekirdek). Sebep: her soruda her lokal için medyan yanıt süresi ve bugünkü atama sayısı alt sorguyla yeniden hesaplanıyordu. Bu maliyet lokal sayısı ve geçmiş veriyle birlikte büyür.

## İyileştirme ve önce/sonra (2026-12-01)

Değişiklikler (`core/assignments.ts`):
- **Medyan süre** her soruda hesaplanmıyor. Fatih'in yazdığı `local_stats` materialized view'dan okunuyor; worker bu tabloyu 5 dakikada bir, okumaları kesmeden yeniliyor.
- **Bugünkü atama sayısı** `users` satırındaki bir sayaçta tutuluyor. Sayaç kilit altında koşullu artırılıyor, böylece kapasite yarışı güvencesi korunuyor.
- **Kapasitesi dolan, soran kişi, daha önce denenmiş ve engelli lokaller** SQL'de eleniyor.
- **Ön sıralama SQL'de.** SQL, domain'deki puanı aynı ağırlıklarla hesaplıyor ve en iyi 50 adayı getiriyor. Kesin sıralama yine `domain.rankCandidates`'te. Bir test, rastgele verilerde SQL'in domain ile aynı sırayı verdiğini doğruluyor. İlk 50 adayın hepsi kilitliyse sonraki 50'ye geçiliyor; bunun da testi var.

Aynı makinede, aynı veriyle, arka arkaya ölçüldü (Caddy arkasında api kopyaları, en fazla saniyede 300 soru, 30 sn):

| | Önce | Sonra | Kat |
|---|---|---|---|
| 1 api kopyası | 67,6 soru/sn | 127,6 soru/sn | 1,9× |
| 4 api kopyası | 128,5 soru/sn | 272,9 soru/sn (*) | 2,1× |
| 4 kopya, aynı yükte soru sorma p95 | 2,38 sn | 16,6 ms | — |
| 4 kopya, aynı yükte Postgres işlemci kullanımı | 4,4 çekirdek | 1,8 çekirdek | — |
| Hata / tutarlılık ihlali | %0 / 0 | %0 / 0 | — |

(*) Saniyede 300'e kadar yükte 4 kopya hiç doymadı: hiç istek düşmedi, p95 16,6 ms. Sınırı bulmak için yük iki katına (saniyede 600'e kadar) çıkarıldı; 272,9 bu koşudan.

Her soruda okunan satır sayısı artık şehirdeki lokal sayısından bağımsız (en fazla 50). Lokaller çoğaldıkça soru sorma maliyeti eskisi gibi büyümüyor.

## Nasıl tekrarlanır
`docs/setup.md` → "Yük testi".
