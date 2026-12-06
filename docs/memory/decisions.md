# Kararlar (ADR)

Format: `ADR-NNN — Başlık` · Durum (Kabul / Değişti → ADR-xxx / İptal) · Tarih · Gerekçe.
Kabul edilmiş bir kararı değiştirmek için yeni bir ADR açılır, eskisi silinmez, durumu güncellenir.

## ADR-001 — Next.js (App Router) + TypeScript + Tailwind
Kabul (kapsamı daraldı → ADR-016) · 2026-11-13
Next.js artık **sadece ön yüz** (`apps/web`) için kullanılıyor. API route'u yok.

## ADR-002 — Repository arayüzü + adapter deseni
Kabul · 2026-11-13
UI veri kaynağını tanımaz. Mock'tan gerçek arka uca geçerken UI değişmez. Ekip sözleşme üzerinden paralel çalışabilir.

## ADR-003 — İlk faz MockAdapter ile
Kabul · 2026-11-13
1 günde arka uç kurmadan, yeniden atama dahil tüm akışı göstermek için. Mock tarayıcı içinde çalışır ve sekmeleri localStorage `storage` olayıyla senkronlar (2026-11-14: BroadcastChannel'dan geçildi; ayrı pencerelerde sinyal veriden önce gelip eski veri okunuyordu). Mock hile yapmaz: her çağrı `async`'tir, ID ve zamanı mock üretir, hataları gerçek bir arka uçtaki gibi fırlatır.

## ADR-004 — Veritabanı: kendi Postgres'imiz
Kabul · 2026-11-13 (API kısmı değişti → ADR-016)
Yerelde `docker-compose` ile çalışır. Ücretsizdir, kontrol bizdedir, standart Postgres olduğu için taşınabilir.

## ADR-005 — Supabase kullanılmıyor
İptal edilen aday · 2026-11-13
Self-host sürümü ~10 container ve 2-4 GB RAM gerektiriyor. Ekip kontrolün kendisinde olmasını istiyor. Ölçeklenebilirlik açısından düz Postgres'ten bir farkı yok.

## ADR-006 — Realtime: SSE
Kabul (yeri değişti → ADR-019) · 2026-11-13
Bize sadece sunucudan istemciye sinyal gönderilmesi yetiyor. Yazma işlemleri HTTP POST ile yapılıyor. Tarayıcı kopan bağlantıyı kendisi yeniden kuruyor. Gecikme yerelde 10 ms'nin altında, internette 50-150 ms.

## ADR-007 — ORM: Drizzle
Kabul · 2026-11-13
Hafif ve SQL'e yakın. `FOR UPDATE SKIP LOCKED` ve kısmi index gibi ince ayarları doğrudan yazdırıyor.

## ADR-008 — Auth: Better Auth
Kabul · 2026-11-13
`apps/api` içinde çalışır ve Postgres'e yazar. Demoda hazır kullanıcılar seed ile oluşturulur.

## ADR-009 — Yeniden atama `instrumentation.ts` içinde
Değişti → ADR-020 · 2026-11-13

## ADR-010 — İş mantığı veritabanına gömülmez
Kabul · 2026-11-13
Kurallar `packages/domain` içinde saf TS olarak yazılır. `packages/core` bu kuralları transaction içinde çağırır. Stored procedure ve trigger yalnızca istatistik gibi türetilmiş veriler için kullanılır.

## ADR-011 — Dil
Kabul · 2026-11-13
Kod ve veritabanı isimleri İngilizce. Arayüz metinleri ve dokümanlar Türkçe ("sen" diliyle).

## ADR-012 — Otomatik mesajlar kural tabanlı, LLM yok
Kabul · 2026-11-13
Brief gereği. İleride LLM eklenirse literatür ve benchmark ile gerekçelendirilmesi gerekiyor.

## ADR-013 — Görsel kimlik Claude Design handoff'undan alınır
Kabul · 2026-11-14
Brief 3.2'deki görsel kimlik önerisinin yerine `docs/handoff/` geçer. Brief'te lacivert, turuncu, yeşil ve Inter vardı. Handoff'ta durum şöyle:
- Gri tonlu bir sistem arayüzü kullanılıyor.
- Her kullanıcının bir kişi rengi var (kobalt, safran, yosun, erik, deniz).
- Nar kırmızısı sadece aciliyet için kullanılıyor.
- Birincil buton siyah.
- Font Schibsted Grotesk; yerelde yükleniyor, Google Fonts'a bağımlılık yok.

Gerekçe: Bu yapıda renk bir insanı temsil ediyor, sistem nötr kalıyor. "İnsan cevabı + güven" vaadini daha iyi taşıyor.

## ADR-014 — Handoff HTML'leri referanstır, kopyalanmaz
Kabul · 2026-11-14
`docs/handoff/screens/*.html` dosyalarında stiller inline yazılmış ve bileşen yapısı yok. Ölçü, renk ve metin için doğruluk kaynağı bu dosyalar, kod yapısı için `structure.md`. `data/seed.json` ise sözleşme tiplerine çevrilerek aktarılır: ID ve enum değerleri İngilizce, zamanlar epoch ms.

## ADR-015 — Tek süre modeli: `T`
Kabul · 2026-11-14
Ayrı bir "kabul süresi" ve "cevap süresi" yok, tek bir `T` (`reassignAfterMinutes`) var. Gerçek ortamda 30 dk, demoda 3 dk (2026-11-14: 1 dk → 3 dk, sunumda konuşmaya zaman kalsın diye).
Turiste gösterilen "~20 dk" değeri `T` değil, lokalin geçmişteki medyan yanıt süresi. Bu yüzden demoda ikisinin farklı görünmesi tutarlı.

## ADR-016 — Ayrık yapı: web + api + realtime + worker
Kabul · 2026-11-14
Modüler monolitin yerine dört ayrı servis kullanılır:
- `apps/web`: Next.js, sadece arayüz.
- `apps/api`: Fastify, HTTP ve auth.
- `apps/realtime`: SSE bağlantıları.
- `apps/worker`: zamanlanmış işler.

Servisler birbirini doğrudan çağırmaz, Postgres ve Redis üzerinden haberleşir. Her servis kendi yüküne göre ölçeklenir, bir servisin çökmesi diğerlerini etkilemez.
Bedeli: ~1-2 günlük kurulum ve servisler arası hata ayıklama.

## ADR-017 — Monorepo: pnpm workspaces + Turborepo
Kabul · 2026-11-14
Tipler ve domain kodu paket olarak paylaşılır. Tüm servisler tek komutla çalışır (`pnpm dev`). Build cache sağlar.

## ADR-018 — API: Fastify + REST + zod + OpenAPI
Kabul · 2026-11-14
Fastify hızlı ve hafif. İstek/cevap şemaları `@lokale/contracts` içindeki zod tanımlarından gelir, OpenAPI dokümanı bunlardan otomatik üretilir (SDD raporunda kullanılır). tRPC ön yüze sıkı bağlandığı için, NestJS de ağır olduğu için seçilmedi.

## ADR-019 — Realtime: ayrı SSE servisi + Redis pub/sub + kısa ömürlü token
Kabul · 2026-11-14
- `apps/realtime` açık SSE bağlantılarını tutar.
- `core` (api ve worker) bir değişiklikten sonra Redis'e yayın yapar, realtime bu yayını ilgili bağlantılara iletir.
- Olaylar veri taşımaz, sadece sinyal taşır.
- Bağlanmak için api'den alınan **5 dk ömürlü imzalı token (JWT)** kullanılır. realtime bu token'ı veritabanına sormadan doğrular. `inbox:` ve `notifications:` kanalları sadece token'daki kullanıcıya açıktır.

## ADR-020 — Yeniden atama: BullMQ gecikmeli işler + yedek tarama
Kabul · 2026-11-14
- Atama oluşturulduğunda `deadline` anına bir BullMQ işi planlanır (`jobId = assignmentId`).
- `worker` bu işi alınca atamayı `FOR UPDATE SKIP LOCKED` ile kilitler. Atama hâlâ `pending` ise yeniden atama yapılır, değilse iş hiçbir şey yapmadan biter (idempotent).
- Gözden kaçan atamalar için dakikada bir tarama işi çalışır.

Sürekli tarama yapmak yerine iş tam zamanında çalışır. Redis zaten var olduğu için ek bir bağımlılık getirmez.

## ADR-021 — Reverse proxy: production'da Caddy, geliştirmede Next.js rewrite'ları
Kabul · 2026-11-14
Tarayıcı açısından tek adres olur (`/`, `/api`, `/events`), CORS ve cookie sorunu çıkmaz. Caddy SSL'i otomatik yönetir.

## ADR-022 — Yerel ortam: docker-compose ile Postgres + Redis
Kabul · 2026-11-14
Servisler Docker'da değil, `pnpm dev` ile yerelde çalışır. Hızlı yeniden başlatma, kolay hata ayıklama.

## ADR-023 — Faz 1 ilk günden monorepo yapısında
Kabul · 2026-11-14
Demo `apps/web` + `packages/contracts` + `packages/domain` olarak yazılır. Faz 2'de dosya taşımak gerekmez.

## ADR-024 — Log: pino · Test: Vitest
Kabul · 2026-11-14
JSON log formatı servisler arası iz sürmeyi kolaylaştırır. Vitest bütün paketlerde kullanılır.

## ADR-025 — Arka uç dili: TypeScript (Rust değerlendirildi)
Kabul · 2026-11-14
Rust daha yüksek performans sunuyor, ama:
- tipler ve domain kodu iki dilde tutulmak zorunda kalırdı,
- Better Auth gibi hepsi bir arada bir auth çözümü yok,
- ekibin öğrenme maliyeti yüksek.

Bu ölçekte darboğaz Postgres olduğu için performans farkı hissedilmez. Gerekirse ileride sadece realtime servisi Rust'a taşınabilir.

## ADR-026 — Sunucu use-case'leri `packages/core`'da
Kabul · 2026-11-14
api (ör. `declineAssignment`) ve worker (süre dolması) aynı yeniden atama mantığını kullanır. Bu yüzden transaction, Redis yayını ve iş kuyruğu kodu servislerde değil, ortak bir pakette (`packages/core`) yazılır. Servisler sadece giriş noktasıdır: route, job handler.

## ADR-027 — Açık havuz: ilk cevap veren lokal alır, atama açılmaz
Kabul · 2026-11-17
Deneme sınırı aşılan soru şehrin açık havuzuna düşer (`questions.pooled_at`). O şehrin her lokali havuzu görür (`listOpenPool`) ve doğrudan cevaplayabilir (`answerFromPool`).
- 2026-12-06 güncellemesi. Lokal modunda havuz, şehir seçicideki şehre göre açılır. Şehir değişikliği mevcut rolü korur.
- İlk cevap kazanır. Geç kalan `QUESTION_CLOSED` alır. Bunu veritabanı garanti eder: `answers(question_id)` benzersiz.
- Havuz cevabı gönüllüdür, atama kaydı oluşturulmaz. Bu yüzden medyan süre, yanıt oranı ve günlük kapasite etkilenmez. Local Score (değerlendirme) ve cevap sayısı etkilenir.
- Havuz değişince `pool:{city}` kanalı yayınlanır.

## ADR-028 — Engelleme iki yönlü uygulanır
Kabul · 2026-11-17
A, B'yi engellediyse ikisi de birbirine eşleşmez: B'nin sorusu A'ya atanmaz, A'nın sorusu B'ye atanmaz, havuzda birbirlerinin sorularını görmezler. `listBlocked` sadece benim engellediklerimi gösterir. Engellemek idempotenttir.
Gerekçe: Taciz ve spam, lokallerin vazgeçme nedenlerinden biri (ara rapor, C3). Tek yönlü engel, engellenen kişinin karşı tarafa ulaşmasına izin verirdi.

## ADR-029 — Core bağlamı: `CoreContext` + `withTx` + çalışma zamanı kaynağı
Kabul · 2026-11-17
- Her use-case ilk parametre olarak `ctx: CoreContext` alır (`db`, `effects`, `runtime`, `log`). Aktör, api'de oturumdan alınıp ikinci parametre olarak verilir.
- Yazma işi `withTx(ctx, tx => …)` içinde yapılır. Yayın ve kuyruk sadece `tx.publish()` / `tx.scheduleDeadline()` ile istenir, commit'ten sonra gönderilir, rollback'te atılır. Commit sonrası gönderim hatası fırlatılmaz, loglanır: yedek tarama ve istemci tazelemesi telafi eder.
- "Şimdi" ve iş kuralı parametreleri `runtime.load()` ile gelir. Geliştirmede /dev paneli Redis'teki `lokale:runtime` hash'ine yazar (`offsetMs`, `reassignAfterMinutes`), production'da bu hash okunmaz.
- Testler aynı arayüzü sahte yan etki ve sabit saatle kurar, gerçek Postgres'te çalışır.
Gerekçe: Rule #7 (commit sonrası yayın) kodla zorlanır. Mock'taki "zamanı ileri sar" özelliği sunucuda da çalışır. Testler Redis'e ihtiyaç duymaz.

## ADR-030 — Kapasite yarışı: aday başına `FOR UPDATE SKIP LOCKED`
Kabul · 2026-11-17
Adaylar `domain.rankCandidates` ile sıralanır, sonra sırayla tek tek kilitlenir. Kilitli aday beklenmez, sıradakine geçilir. Kapasite kilit altında yeniden sayılır. Böylece şehrin bütün lokalleri kilitlenmez, iki eşzamanlı soru da son kapasiteyi alamaz (test: `core/assignments.test.ts`). Bir soruda aynı anda tek bekleyen atama olmasını kısmi benzersiz index garanti eder.
- **Düzeltme (2026-12-01, k6 yük testinde bulundu):** sayım kilitten **sonra, ayrı bir sorguda** ve **üst sınırsız** (`assigned_at >= gün başı`) yapılır. Aynı sorguda sayım kilitten önceki görüntüyü okuyordu; `<= now` sınırı da sonradan başlayıp önce bitiren transaction'ın atamasını dışarıda bırakıyordu. İkisi de birden fazla api kopyasında limit aşımına yol açtı (bkz. `docs/rapor/yuk-testi.md`).

## ADR-031 — Yazı ölçeği token'ları genişletildi, Tailwind'in varsayılan boyutları kapatıldı
Kabul · 2026-11-29 · Ökkeş (önerir; tasarım sahibinin onayıyla kesinleşir)
- Sorun: `tokens.css`'teki yazı ölçeği 10 basamaktı (handoff `design/tokens.css`), ama onaylı ekranlar (`screens/*.html`) 15, 17, 22, 24, 34, 52… px de kullanıyor. Kod bu boşluğu `text-[15px]` gibi sabitlerle dolduruyordu (150'den fazla yer), kural 8 ihlali.
- Karar: Ekranlarda kullanılan her boyut `--fs-<ad>` / `--lh-<ad>` olarak `tokens.css`'e eklendi (23 basamak), harf aralıkları `--ls-<ad>` (5). `globals.css` `@theme` bunları `text-<ad>` ve `tracking-<ad>` sınıflarına bağlar; `--text-*: initial` ve `--tracking-*: initial` ile Tailwind'in kendi ölçeği kapalıdır.
- Görünüm değişmedi; tek fark, satır yüksekliği yazılmamış yerlerde artık token'ın satır yüksekliğinin kullanılması (en çok 18 px, ör. Ayarlar başlığı 66 → 48).
- `apps/web/src/styles/tokens.test.ts` sabit yazı boyutu, satır yüksekliği, harf aralığı, Tailwind varsayılan boyutu ve hex rengi yakalar.
Gerekçe: Tek kaynak `tokens.css` olur; boyut değişikliği tek satırdan yapılır. Ölçeği daraltmak (15 → 14/16 gibi) onaylı tasarımı değiştireceği için yapılmadı; istenirse tasarım kararı olarak ayrıca ele alınır.

## ADR-032 — Uçtan uca test: Playwright, `apps/web/e2e/`
Kabul · 2026-11-29 · Ökkeş
- Sorun: Arayüz akışları (iki kullanıcı, canlı güncelleme, yeniden atama, açık havuz) sadece mock seviyesinde (`scenario.test.ts`) ve commit'lenmeyen yerel betiklerle (`.local-e2e/`) deneniyordu. Deploy öncesi/sonrası tekrarlanabilir bir kontrol yoktu.
- Karar: `@playwright/test` + `@axe-core/playwright`, `apps/web` geliştirme bağımlılığı. Testler `apps/web/e2e/*.spec.ts`, ayar `apps/web/playwright.config.ts`, komut `pnpm e2e`. İki proje: telefon (390) ve masaüstü (1440). `E2E_BASE_URL` ile herhangi bir adrese (yerel, önizleme, yayın) karşı çalışır.
- Testler sadece kullanıcıya görünen şeyle konuşur (rol, etiket, metin); `/dev` paneline dayanmaz, böylece yayındaki adreste de çalışabilir. Tek istisna: "cevap yazarken süre dolar" testi zamanı `/dev` ile ileri sarar; `E2E_BASE_URL` verilince atlanır (`E2E_DEV_PANEL=1` ile zorlanır).
- `.local-e2e/` yerel ekran görüntüsü ve sunum betikleri olarak kalır; kalıcı kontroller `e2e/`'ye taşınır.
Gerekçe: Playwright çoklu sekme/bağlam, otomatik bekleme ve hata izini (trace) hazır veriyor; Puppeteer'a göre test yazmak daha kısa. CI'a eklemek Mali'nin CI işinde (`todo.md`).

## ADR-033 — Profil ve cevap düzenleme
Kabul · 2026-11-30
- `PATCH /api/me/settings` ad (2-60) ve kişi rengini de alır. Geçmiş otomatik mesaj ve bildirim metinleri eski adla kalır: metinler yazıldığı anın kaydıdır, geriye dönük güncellenmez.
- `setArchived` yerine `updateAnswer(answerId, { archived?, text? })`, aynı `PATCH /api/answers/:id`. Sadece cevabı yazan lokal düzenler. Metin değişirse `answers.edited_at` dolar, arayüz "düzenlendi" gösterir. Turist cevabın sonradan değiştiğini böylece görür.
- Gerçek bir değişiklik yoksa (`text` aynıysa) `editedAt` değişmez.

## ADR-034 — Avatar: S3 uyumlu nesne deposu (geliştirmede SeaweedFS)
Kabul · 2026-11-30
- `POST /api/me/avatar` (multipart, en çok 1 MB, jpeg/png/webp) ve `DELETE /api/me/avatar`. Fotoğraf isteğe bağlı, yoksa baş harfli avatar.
- api dosyayı sunucuda yeniden kodlar (sharp: 256×256 webp). Bu adım EXIF ve konum verisini de siler (Rule #12). Ham dosya hiçbir yere yazılmaz.
- Nesne anahtarı tahmin edilemez: `avatars/{userId}/{uuid}.webp`. `users.image` tam URL'i tutar (`AVATAR_PUBLIC_BASE_URL` + anahtar). Eski nesne commit'ten sonra silinir; silme hatası loglanır, yükleme başarısız sayılmaz.
- Geliştirmede docker-compose'da SeaweedFS (`s3` servisi, kimlikler `docker/seaweedfs-s3.json`), yayında herhangi bir S3 uyumlu servis. api sadece S3 API'siyle konuşur, bu yüzden depo değiştirmek kod değiştirmez. Kova herkese okunur (listeleme kapalı), yazma sadece api'nin anahtarıyla.
- 2026-11-30 düzeltme: ilk karar MinIO'ydu, ama MinIO'nun topluluk Docker imajları artık yayınlanmıyor (`minio/minio`, `minio/mc` çekilemiyor). SeaweedFS seçildi: olgun, tek konteyner, Apache 2.0.
Gerekçe: api durumsuz kalır ve yatay ölçeklenir. Yerel diske yazmak birden fazla api örneğinde çalışmazdı. Görseller veritabanına ve api'ye yük bindirmeden doğrudan depodan (ya da önündeki CDN'den) sunulur.

## ADR-035 — Redis'siz çalışma sadece geliştirmede
Değişti → ADR-037 · 2026-12-01
`REDIS_URL` boşsa core yayını ve süre işini atlar (`attachCore`, `feat/backend`). Böylece api sadece Postgres ile denenebilir.
- Bu modda gerçek zamanlı güncelleme yoktur, süresi dolan atama da kendiliğinden yeniden atanmaz (sadece `/dev` → "scheduler'ı çalıştır" ya da worker'ın yedek taraması). Atama, kapasite, havuz ve engel kuralları aynen çalışır.
- Production'da (`NODE_ENV=production`) `REDIS_URL` zorunludur; boşsa servis açılışta hata verip durur. Sessizce Redis'siz çalışmak yeniden atamayı bozardı.
- Redis'siz modda "şimdi" `Date.now()`'dur; /dev panelinin zamanı ileri sarma ve `T` ayarı Redis ister.
Gerekçe: Ekipte herkesin ilk denemede Redis kurması gerekmez, ama sistemin asıl davranışı (commit sonrası yayın, BullMQ süre işi; ADR-029) production'da garanti kalır.

## ADR-036 — Realtime ve worker uygulama ayrıntıları
Kabul · 2026-12-01
- **Olay kaybı kabul edilir, veri kaybı edilmez.** Olay sadece "değişti" sinyalidir (ADR-019). Kaçan olayın telafisi: istemci yeniden bağlanınca kanallarını tazeler; realtime Redis'e yeniden bağlanınca bütün kanallara sinyal yollar; yavaş istemci kapatılır ve yeniden bağlanınca tazeler. Böylece realtime'da kuyruk ya da kalıcı durum tutulmaz.
- **Tek bağlantı:** tarayıcı bütün kanalları tek `EventSource` ile dinler (HTTP/1.1'de tarayıcı başına 6 bağlantı sınırı). Token sadece bağlanırken gerekir; bağlantı açıkken süresi dolsa da kesilmez, koparsa yeni token alınır.
- **realtime sadece `contracts`'a bağlıdır:** veritabanına, core'a, domain'e dokunmaz (ESLint ile zorlanır). Her kopya `evt:*` desenine abone olur, kendi bağlantılarına filtreler.
- **worker:** süre işi `jobId = assignmentId` ile tekildir; erken ya da tekrar gelen iş zararsızdır (core sadece hâlâ bekleyen ve süresi geçmiş atamayı kapatır). Yedek tarama worker'ın kendi döngüsüdür (ADR-037).
- **Geliştirmede veritabanı/Redis yoksa** (mock modu) worker ve realtime uyarıp çıkar, `pnpm dev` web ile devam eder.
Gerekçe: Doğruluk Postgres'te (`SKIP LOCKED`, benzersiz index'ler), anlıklık Redis + SSE'de. İkincisi bozulursa sistem sadece biraz gecikir, yanlış veri göstermez. Ölçek: realtime ve worker durumsuz kopyalar olarak çoğaltılır (Caddy `least_conn`).

## ADR-037 — Redis tek hata noktası değil: kesintide sistem doğru çalışır, sadece gecikir
Kabul · 2026-12-01 · ADR-035'in yerine
Redis hızlandırıcıdır (anlık yayın, tam zamanında süre işi). Doğruluk Postgres'tedir. Redis yoksa ya da düşerse:
- **api:** commit edilmiş istek Redis'i beklemez. Yayın ve kuyruk bağlantısı komutları sıraya almaz (`enableOfflineQueue: false`), her yan etki en çok 1,5 sn beklenir. Bir hata olunca devre kesici 5 sn Redis'i hiç denemez, kesinti boyunca istekler gecikmesiz biter. Hata loglanır.
- **worker:** yedek tarama BullMQ'da değil, worker'ın kendi döngüsünde (`SWEEP_INTERVAL_MS`, varsayılan 15 sn). Redis yokken yeniden atama en çok bu kadar gecikir. Birden fazla worker aynı anda tarasa da `SKIP LOCKED` sayesinde atama bir kez işlenir.
- **realtime:** Redis'e yeniden bağlanınca bütün kanallara "değişti" yollar. realtime hiç yoksa istemci 15 sn'de bir tazeler (`event-source.ts`), bağlantı gelince tazeleme durur.
- `REDIS_URL` production'da da isteğe bağlıdır; yoksa servisler uyarıp yukarıdaki yavaş yolla çalışır. realtime Redis'siz anlamsızdır, o kurulumda çalıştırılmaz.
- Denendi (2026-12-01, gerçek Postgres + Redis): Redis kapalıyken ve donmuşken soru kaydedildi, istek beklemedi (devre kesiciden sonra 5-11 ms), worker 5 sn aralıkla soruyu sıradaki lokale geçirdi, Redis gelince yeniden bağlandı.
Gerekçe: Hocanın ölçek ve dayanıklılık beklentisi. Postgres de tek hata noktasıdır; ikisinin yedekli kurulumu yayın önerisi olarak rapora yazılır (`architecture.md` → Yayın önerisi), proje kapsamında kurulmaz.

## ADR-038 — Tekrar güvenliği (idempotency): `Idempotency-Key` + sonuç işle aynı transaction'da
Kabul · 2026-12-01
Sorun: Çift tıklama ya da ağ hatası sonrası tekrar deneme, `POST /api/questions`'ta iki soru açıp iki lokalin kapasitesini harcıyordu; cevap, değerlendirme ve "Bilmiyorum" tekrarında ilk istek başarılıyken istemci hata görüyordu.
- İstemci her yeni yazma işlemi için bir anahtar (UUID) üretir, `Idempotency-Key` başlığında yollar, tekrar denemede **aynı** anahtarı kullanır. Başlık isteğe bağlıdır; yoksa istek her seferinde işlenir.
- Sunucu anahtarı (kullanıcı + anahtar) ve işin sonucunu **işle aynı transaction'da** `idempotency_keys` tablosuna yazar. Bunun için `withTx` iç içe çağrıda dıştaki transaction'a katılır (AsyncLocalStorage). Sonuç: "iş yapıldı ama anahtar kaydedilmedi" ara durumu yok; iş hata verirse anahtar da geri alınır ve tekrar deneme işi baştan yapar.
- Aynı anahtar tekrar gelirse iş yapılmaz, saklanan sonuç döner (`idempotent-replayed: true`); yayın ve süre işi de tekrar gitmez. Aynı anahtar farklı gövdeyle gelirse `IDEMPOTENCY_KEY_REUSED` (422).
- Aynı anahtarla eşzamanlı istekler: ikincisi Postgres'in benzersizlik kilidinde ilkini bekler, commit'ten sonra saklanan sonucu alır. Bu yüzden ayrı bir "işleniyor" durumu ve 409 gerekmez.
- Kapsam: soru sor, cevapla, havuzdan cevapla, değerlendir, cevabı düzenle, "Bilmiyorum", şikâyet, ayarlar. Engelle/engeli kaldır, okundu işaretle, oturum ve avatar silme zaten doğası gereği tekrar güvenli. Avatar yükleme kapsam dışı (son yükleme kazanır).
- Anahtarlar 24 saat saklanır, worker saatte bir siler.
Gerekçe: Stripe'ın yaygın deseni; ama ayrı "işleniyor/bitti" durumları yerine tek transaction kullandığımız için çökme anında tutarsızlık kalmaz.

## ADR-039 — RAG: anlamsal arama + kaynaklı özet, yerel model (Ollama)
Kabul · 2026-12-01 · Brief'ten sapma: BM ve EM'ye bildirilmeli
Hocanın beklentisi (RAG/LLM) ile ürün vaadi ("cevaplar insandan gelir") birlikte korunur:
- **Getirme (retrieval):** Turist soru yazarken arşivdeki insan cevapları anlamsal olarak aranır. İki kullanım: (1) "Benzer cevaplar" listesi, (2) göndermeden önce "Bu soru daha önce soruldu" uyarısı (lokallere giden yükü azaltır).
- **Özet (generation):** Listenin altında, SADECE listelenen insan cevaplarına dayanan en çok 3 cümlelik özet. Her cümle hangi cevaba dayandığını gösterir; kaynaksız cümle atılır; ilgisiz kaynakta model çekinir ve özet gösterilmez. "Otomatik özet" diye, insan cevabından ayrı biçimde gösterilir (kural 10). Yeni bilgi üretmez, cevap yazmaz: brief'teki "cevaplar yapay zekâ ile üretilmez" vaadi bozulmaz ama genişletilir; bu yüzden BM/EM onayı gerekir.
- **Yerel model (Ollama, docker-compose `ai` profili):** kullanıcı metni dışarı çıkmaz, API anahtarı ve ücret yok. Embedding `bge-m3`, özet modeli `gemma3:4b`: 4 yerel model karşılaştırıldı; en sadık (cümle sadakati %93,3) ve alakasız kaynakta en tutarlı çekinen (%90) oydu. qwen3:4b alakasız kaynakta da özet yazdı (çekinme %0), qwen2.5:3b ilgili sorularda çoğunlukla özet yazmadı. Sağlayıcılar arayüz arkasında (`core/rag/providers.ts`): model ya da servis değişince arama ve özet kodu değişmez.
- **Benchmark ile seçim** (`bench/rag`, kendi hazırladığımız etiketli Türkçe veri): vektör araması (bge-m3) tam metne göre Hit@1 %48,9 → %97,9. Hibrit (RRF) saf vektörden kötü çıktı, kullanılmadı. Liste için soru+cevap vektörü (eşik 0,60), yinelenen uyarısı için soru vektörü (eşik 0,80; kesinlik %96) daha iyi: her arşiv kaydı için iki vektör tutulur, sorgu bir kez vektöre çevrilir.
- **Dayanıklılık:** Ollama yoksa ya da yanıt vermezse arama tam metne düşer (ADR-037 ile aynı ilke), özet gösterilmez. İndeksleme worker döngüsünde; istek yolunda sadece sorgunun vektörü hesaplanır.
- **Veritabanı:** pgvector (Postgres imajı `pgvector/pgvector:pg17`). Vektör kolonu boyutsuz, model adı satırda; her model için boyutlu ifade index'i (HNSW). Model değiştirmek veri kaybettirmez.
- **Özet çıktısı JSON şemasıyla istenir:** küçük modeller serbest metinde kaynak numarasını yanlış yere koyuyor ve "ilgili mi" gibi evet/hayır alanı çıktıyı tek yöne çekiyordu (denendi). Denetim domain'de (`domain/summary.ts`).
Gerekçe ve literatür: `docs/rapor/rag.md`.

## ADR-040 — Eşleştirme: SQL'de ön eleme ve ön sıralama, kesin sıralama domain'de
Kabul · 2026-12-01
Sorun: Her soruda şehirdeki bütün lokaller okunuyor, her biri için medyan ve günlük atama sayısı alt sorguyla hesaplanıyordu. 1000 lokalde 1-2 api kopyasında api işlemcisi, 4 kopyada Postgres doyuyordu (`docs/rapor/yuk-testi.md`).
- Medyan `local_stats` görünümünden (worker 5 dk'da bir `REFRESH ... CONCURRENTLY`, tek kopyada advisory kilit).
- Günlük atama sayısı `users.assigned_today` + `assigned_day` sayacında; kilit altında koşullu `UPDATE` ile artırılır (kapasite yarışı güvencesi aynı: kilit sonrası ayrı sorgu, ADR-030).
- SQL uygun olmayanları eler, domain'in puan formülünü (`matchScore`) aynı ağırlıklarla hesaplayıp en iyi 50'yi getirir; hepsi kilitliyse sonraki sayfa. Kesin sıralama `domain.rankCandidates`. SQL ile domain'in aynı sırayı verdiği core testinde (rastgele veri) doğrulanır; formül değişirse test kırılır.
- Bilinen bedel: puan formülü iki yerde (TS ve SQL). Kabul edildi, çünkü test ikisinin ayrışmasını yakalar ve kazanç büyük: aynı makinede 4 kopyada 128,5 → 272,9 soru/sn.
