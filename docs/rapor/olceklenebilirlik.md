# Ölçeklenebilirlik ve performans: özet

Sunuma bakarak anlatmak için iki sayfalık özet. Ayrıntı: `yuk-testi.md` (yük testi), `rag.md` (RAG), `../memory/architecture-diagram.md` (diyagramlar).

**Tek cümle:** Sistem durumsuz servis kopyalarıyla yatay ölçekleniyor (1 → 4 api kopyası: 1,9× kapasite), yük altında hata ve tutarsızlık üretmiyor (~115.000 istekte %0 hata, 0 kapasite ihlali), Redis, bir servis kopyası ya da dil modeli düştüğünde doğru çalışmaya devam ediyor.

## 1. Neden ölçeklenebilir (mimari)
- **Durumsuz servisler:** web, api, realtime, worker hiçbir şeyi bellekte tutmaz. Kopya eklemek yeter; Caddy yükü `least_conn` ile dağıtır, düşen kopyayı sağlık kontrolüyle atlar.
- **Yük tipine göre ayrı servis:** api kısa ve çok istek (işlemci), realtime binlerce açık bağlantı (bellek), worker zamanlanmış işler. Her biri kendi darboğazına göre ayrı çoğaltılır; biri çökse diğerleri durmaz.
- **Servisler birbirini çağırmaz:** doğruluk Postgres'te (tek doğru kaynak), anlıklık Redis'te (hızlandırıcı). Redis düşerse sistem yavaşlar, yanlış veri göstermez.
- **Soru başına maliyet sabit:** eşleştirme SQL'de ön eleme yapıp en iyi 50 adayı getirir; okunan satır sayısı şehirdeki lokal sayısından bağımsız.
- **Kilitler çok kopyada güvenli:** `FOR UPDATE SKIP LOCKED` + koşullu sayaç; aynı atamayı iki kopya işleyemez.

## 2. Ölçüm ortamı
Tek dizüstü bilgisayar (Ryzen 5 5600H, 12 çekirdek, 13 GB, RTX 3060 Laptop). k6, Postgres, Redis, Caddy ve bütün kopyalar **aynı makinede yarışarak** çalıştı, yani sayılar alt sınırdır. Veri: İstanbul'da 1000 lokal (günlük toplam kapasite 2988). Her testten sonra veritabanında tutarlılık kontrolü (`load/check.sql`).

## 3. Yatay ölçekleme (doyma noktası, saniyede 600'e kadar soru)
| api kopyası | Soru/sn | Ölçekleme | Postgres işlemci | Hata | Kapasite ihlali |
|---|---|---|---|---|---|
| 1 | 134,9 | 1,0× | 0,9 çekirdek | %0 | 0 |
| 2 | 202,9 | 1,5× | 1,8 çekirdek | %0 | 0 |
| 4 | 251,9 | 1,9× | 3,0 çekirdek | %0 | 0 |

4 kopyada sınırı Postgres belirliyor (aynı makinede k6 ve 4 api ile işlemciyi paylaşıyor). Sonraki adım: Postgres'i ayrı sunucuya almak, okuma replikası.

## 4. Gecikme (4 kopya, normal yük ~126 soru/sn, 20.205 istek)
| İşlem | p50 | p95 | p99 | Hata |
|---|---|---|---|---|
| Soru sorma (eşleştirme + atama + bildirim, tek transaction) | 10,3 ms | 17,9 ms | 21,7 ms | %0 |
| Soruyu açma | 7,1 ms | 8,7 ms | 11,3 ms | %0 |

## 5. Darboğazı bulup kaldırdık (aynı gün, aynı makine, önce / sonra)
| | Önce | Sonra |
|---|---|---|
| 1 kopya kapasite | 67,6 soru/sn | 127,6 soru/sn (1,9×) |
| 4 kopya kapasite | 128,5 soru/sn | 272,9 soru/sn (2,1×) |
| 4 kopya, aynı yükte p95 | 2,38 sn | 16,6 ms |
| Postgres işlemci | 4,4 çekirdek | 1,8 çekirdek |

Ne değişti: profil, zamanın yarısının şehirdeki bütün lokalleri okumaya gittiğini gösterdi → SQL'de ön eleme ve ön sıralama (en iyi 50), medyan yanıt süresi materialized view'dan (worker 5 dk'da bir yeniler), günlük atama sayısı sayaçta. (Bu tablo ile 3. tablonun 4 kopya değeri ayrı koşulardır; dizüstünde koşudan koşuya ~%10 fark olur.)

## 6. Anlık bildirim (tek realtime kopyası)
| Bağlantı | İletilen olay | Gecikme p50 / p95 / p99 | Bellek |
|---|---|---|---|
| 1000 | 20.000 / 20.000 (%100) | 15 / 25 / 30 ms | 109 MB |
| 5000 | 100.000 / 100.000 (%100) | 61 / 105 / 114 ms | 172 MB |

Bağlantı başına ~20 KB. Daha fazla bağlantıda realtime kopyası eklenir; her kopya Redis'e abone, olay veri taşımadığı için kopyalar arası durum yok.

## 7. RAG (anlamsal arama + kaynaklı özet)
| Ölçüm | Sonuç |
|---|---|
| İlk sonuç doğru (Hit@1), 59 etiketli Türkçe soru | tam metin %48,9 → anlamsal %97,9 (MRR 0,64 → 0,99) |
| "Bu soru daha önce soruldu" uyarısının kesinliği | %96 |
| Vektör araması, 20.000 vektör | index'siz 146 ms → HNSW index'le 16,6 ms |
| Benzer cevap araması p95 (yük testi) | önbellek boş 40 ms → dolu 21 ms |
| Özet süresi p50 / p95 | ekran kartı 1,3 / 3,4 sn · işlemci 9,1 / 20,2 sn |
| İstenen özetin gösterilme oranı (yoğunlukta sınır aşılırsa özet atlanır) | önbellek boş %64 → dolu %92, hata %0 |
| Kaynağa sadakat / alakasız kaynakta çekinme | %91,4 (insan değerlendirmesi) / %100 |

Nasıl ölçekleniyor: sorgu vektörü Redis'te (1 sa), özet Redis'te (24 sa); api kopyası başına en çok 2 eşzamanlı özet, fazlası **beklemeden** "özet yok" alır, liste yavaşlamaz; Ollama kopyası eklenir (`OLLAMA_URL=h1,h2`), kopya başına ~1 özet/sn. Ollama düşerse arama tam metne geçer.

## 8. Yük altında doğruluk (tekrar güvenliği, yarış)
| Test | Sonuç |
|---|---|
| Aynı `Idempotency-Key` ile 8 eşzamanlı istek | 1 soru oluştu, 8 istek aynı cevabı aldı |
| Aynı anahtar, farklı gövde | 422, iş yapılmadı |
| İş hata verirse | anahtar da geri alınır, tekrar deneme baştan yapar |
| Aynı atama için 2 süre işi + yedek tarama | soru bir kez yeniden atandı |
| Açık havuzda aynı anda iki cevap | ilki kazandı, ikincisi 409 |
| 8 api kopyası × 400 eşzamanlı soru × 5 tur | günlük limit ihlali 0 |

## 9. Hataya dayanıklılık (denendi)
| Kesinti | Sonuç |
|---|---|
| Redis kapalı | soru sorma 5–43 ms sürdü (beklemedi); soru worker'ın yedek taramasıyla sıradaki lokale geçti |
| Redis donmuş (yanıt vermiyor) | ilk istek ~1 sn, devre kesici açılınca 5–11 ms |
| Redis geri geldi | bütün servisler kendiliğinden yeniden bağlandı |
| Bir api kopyası kapalı | Caddy diğer kopyaya yönlendirdi, 3/3 istek başarılı |
| realtime kapalı | istemci 15 sn'de bir ekranı tazeler |
| Ollama kapalı | arama tam metne düştü, özet gösterilmedi |
| Kapatma sinyali (SIGTERM) | servisler işini bitirip düzgün kapandı |

## 10. 10 kat kullanıcı gelirse ne yaparız
1. api, realtime, worker kopyası ekle (kod değişmez).
2. Postgres'i ayrı ve güçlü sunucuya al, okumaları replikaya yönlendir.
3. Şehre göre bölme (sharding): sorular şehir dışına çıkmaz, doğal bölme anahtarı.
4. Yedekli Postgres ve Redis (Sentinel) ile tek hata noktasını kaldır.
5. Özet için ekran kartlı Ollama kopyaları.

## Olası sorular, kısa cevaplar
- **Aynı istek iki kez gelirse?** `Idempotency-Key` ve sonuç işle aynı transaction'da saklanır; ikinci istek işi tekrar yapmaz, aynı cevabı alır.
- **Redis düşerse?** Doğruluk Postgres'te. İstekler beklemez (1,5 sn zaman aşımı + 5 sn devre kesici), yeniden atama yedek taramayla en çok 15 sn gecikir.
- **Neden mikroservis değil / neden monolit değil?** Kod tek depoda ve ortak paketlerde (monolit kadar kolay geliştirme), çalışma zamanında yük tipine göre ayrı servisler (ayrı ölçek). Servisler birbirini ağ üzerinden çağırmadığı için mikroservis karmaşıklığı yok.
- **Neden SSE, WebSocket değil?** Akış tek yönlü (sunucu → tarayıcı), düz HTTP, tarayıcı yeniden bağlanmayı kendisi yapar.
- **Model uydurursa?** Özet sadece listelenen insan cevaplarından; kaynaksız cümle atılır, alakasız kaynakta model çekinir ve özet gösterilmez. Cevapları her zaman insanlar yazar.
