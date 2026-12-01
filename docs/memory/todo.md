# Yapılacaklar

İşaretleme: `[ ]` yapılacak · `[~]` devam ediyor · `[x]` bitti. Her madde bitince `progress.md` dosyasına bir satır ekle.
Ekip: **Mali** (mimari ve çekirdek), **Fatih** (arka uç), **Ökkeş** (ön yüz).

---

## Faz 1 — Demo (1 gün · Mali)
Hedef: brief'in 5. bölümündeki senaryo iki pencerede baştan sona çalışsın. Her şey MockAdapter üzerinde.
Monorepo ilk günden kurulur, ama sadece `apps/web`, `packages/contracts`, `packages/domain` ve `packages/config` (ADR-023).
Sıra kritik yola göre belirlendi: vakit yetmezse sondaki 🟡 maddeler atlanır.

### 1.1 Kurulum
- [x] pnpm workspace + Turborepo: `pnpm-workspace.yaml`, `turbo.json`, kök `package.json` script'leri
- [x] `packages/config`: `tsconfig.base.json` (strict), ESLint (bağımlılık kuralları dahil), Vitest ayarları
- [x] `apps/web`: Next.js (App Router) + Tailwind v4, `@/` alias'ı
- [x] `tokens.css` (handoff'tan) + `globals.css` içinde `@theme` eşlemesi
- [x] Schibsted Grotesk'i `next/font/local` ile yükle (OFL.txt dahil)
- [x] `.env.example`

### 1.2 Sözleşmeler
- [x] `packages/contracts`: `entities.ts`, `enums.ts`, `api.ts` (zod şemaları + `ROUTES`), `channels.ts`, `errors.ts`
- [x] `apps/web/src/data/repository.ts`: `Repository`, `AuthPort`, `DemoControls`

### 1.3 Domain (`packages/domain`, testleriyle)
- [x] `config.ts`, `labels.ts`, `role.ts`, `countdown.ts`
- [x] `messages.ts`: tüm otomatik mesaj ve bildirim metinleri
- [x] `matching.ts`: `filterEligible`, `rankCandidates`, `pickNextLocal`
- [x] `reassignment.ts`: süre dolması ve decline durumları, deneme sınırı → açık havuz
- [x] `stats.ts`: medyan süre, yanıt oranı, Local Score, `formatEta`
- [x] `answer-templates.ts`
- [x] 🟡 `similarity.ts`

### 1.4 MockAdapter (`apps/web/src/data/mock`)
- [x] `clock.ts`, `store.ts` (bellek + localStorage + `storage` olayıyla sekme senkronu)
- [x] `seed.ts`: `seed.json` sözleşme tiplerine çevrilecek. Senaryoda eşleştirme **Mert Özçelik'i 1., Nevin Arslan'ı 2.** sıraya koymalı. Çiya metni düzeltilecek.
  - Demo kullanıcıları sadece ekibin verdiği isimler (2026-11-14): Efe Genç (senaryo turisti), Mert Özçelik, Nevin Arslan (senaryo lokalleri), Merve Güler, Çağlar Fidan, Gündüz Serkan Dağaşan, Yağmur Arpa, Melike Kaplan (İstanbul), Uzay Çetin (İzmir), Gülçin Büyüközkan Feyzioğlu (Paris), Fatih Furkan Altınkaya (Berlin), Ökkeş Donbaloğlu (Tokyo), Taylan Poyraz Kalfalar (New York), Muhammed Ali Karslı (Barselona). Eski not: Çoğu İstanbul'da farklı semtlerde lokal olacak, bir kısmı başka şehirlerden gelen turistler. Arşiv cevaplarında ve popüler sorularda da kullanılacaklar. Bu kullanıcılar senaryoda Mert'in ve Zeynep'in önüne geçmemeli.
- [x] `mock-auth.ts`: hazır kullanıcıyla giriş, oturum sessionStorage'da
- [x] `mock-repository.ts`: tüm `Repository` fonksiyonları, aktör oturumdan alınır
- [x] `scheduler.ts`: 5 sn'de bir süresi dolan atamaları işler
- [x] `data/index.ts` (`getRepository`), `query-keys.ts`, `use-channel.ts`, `use-now.ts`
- [x] Providers: TanStack Query + Session

### 1.5 UI kit + layout
- [x] `icons.tsx`: durum glifleri ve mühür SVG'leri (handoff HTML'lerinden)
- [x] `Avatar`, `Button`, `Chip`, `TopicChips`, `BudgetSegment`
- [x] `StatusGlyph`, `StatusLabel`, `Countdown`, `ProgressLine`, `VerifiedSeal`, `VerifiedBadge`, `Sheet`
- [x] `AppHeader`, `TabBar`, `DesktopTabs`, `RoleToggle`, `CitySelector`, `NotificationBell`, `FlowHeader`, `TwoColumn`
- [x] `(app)/layout.tsx`: oturum yoksa `/giris`'e yönlendir

### 1.6 Ekranlar (senaryo sırasıyla)
- [x] Giriş: `DemoUserPicker` (1-giris)
- [x] Turist ana sayfası: `AskBox`, `ActiveQuestions`, `PopularQuestions` (2-ana)
- [x] Soru sor: form + aranıyor/iletildi ara durumları (3-sor)
- [x] Soru detay: `QuestionCard`, `QuestionJourney`, `AutoMessage`, `HumanAnswerCard`, geri sayım (4-detay)
- [x] Değerlendirme: `RatingBox` + teşekkür durumu (4-detay-tesekkur)
- [x] Gelen kutusu: `CapacityMeter`, liste, bugün cevapladıkların, boş durum (5-gelen)
- [x] Cevapla: `AnswerTemplates`, arşive ekle seçeneği, "Bilmiyorum, sıradakine geçsin" (5-cevapla)
- [x] Profil: `LocalProfileCard` full / compact / sheet (6-profil)
- [x] Bildirimler: panel + okundu işaretleme (7-bildirim)
- [x] Sorularım listesi

### 1.7 Demo araçları
- [x] `/dev`: `T` ayarı, zamanı ileri sar, scheduler'ı hemen çalıştır, demoyu sıfırla, atama tablosu

### 1.8 Prova
- Otomatik prova: `apps/web/src/data/mock/scenario.test.ts` (senaryo 1-8) + headless tarayıcıda iki sekmeyle uçtan uca çalıştırıldı.
- [x] Senaryonun 1-7 adımları iki normal pencerede, `T` = 3 dk ile
- [x] Her ekranı 390 px ve 1440 px'te handoff görüntüleriyle karşılaştır (2026-11-29: yazı + yapısal farklar kapatıldı, aşağıdaki Faz 2 maddesine bakın)
- [x] Rapor ve sunum için ekran görüntüleri al

### 1.9 🟡 Vakit kalırsa
- [x] Landing sayfası (8-tanitim)
- [x] Benzer cevaplar paneli (`SimilarAnswersPanel`, senaryonun 8. adımı)

---

## Faz 2 — Ayrık arka uç ve tamamlama (üç kişi paralel)
Bağımlılıklar:
- Fatih `contracts`'taki şemalara göre api'yi yazar.
- Ökkeş mock üzerinde çalışır, arka ucu beklemez.
- Mali altyapıyı, realtime'ı, worker'ı ve `core/assignments.ts`'i yazar.
- ✅ Bloklayan işler teslim edildi (2026-11-17): şema + migration, `withTx`, yayın/kuyruk, `assignNext` / `closeAndReassign` / `declineAssignment` / `sweepExpired`, havuz ve engelleme sözleşmesi (mock'ta çalışıyor). Fatih'in `askQuestion`'ı `withTx` içinde soruyu ekleyip `assignNext(tx, id, null)` çağırır. Örnek: `packages/core/src/assignments.test.ts` → `ask()`.

### Mali — altyapı, realtime, worker
- [x] ⚠️ `apps/web/next.config.ts` → `allowedDevOrigins: ["*.trycloudflare.com"]` satırını kaldır (2026-11-30)
- [x] `docker-compose.yml` (Postgres + Redis + `lokale_test`), `.env.example` güncellemesi
- [x] `apps/web` içinde `/api` ve `/events` rewrite'ları (2026-11-30)
- [x] `turbo dev` ile servisleri birlikte çalıştırma (2026-12-01; Redis yoksa worker/realtime kenara çekilir. api `feat/backend` ile gelecek)
- [x] GitHub Actions (2026-12-01, `.github/workflows/ci.yml`): her PR'da lint, typecheck ve test; ayrıca `pnpm e2e` (Playwright, ADR-032: `pnpm --filter @lokale/web exec playwright install --with-deps chromium` sonra `pnpm e2e`)
- [x] `packages/db`: `schema.ts` (tablolar, enum'lar, kısmi index'ler, GIN, Türkçe `search_vector`), `client.ts`, `migrate.ts`, ilk migration
- [x] `packages/core`: `tx.ts` (`withTx`), `context.ts`, `create-core.ts`, `runtime.ts` (dev saat/T), `infra/redis.ts`, `infra/publish.ts`, `infra/queue.ts`, `realtime-token.ts`
- [x] `packages/core/assignments.ts`: `assignNext` (`SKIP LOCKED`), `closeAndReassign`, `declineAssignment`, `sweepExpired` + gerçek Postgres testleri (yarışlar dahil)
- [x] Sözleşme: açık havuz (ADR-027) ve engelleme (ADR-028) + mock uygulaması ve testleri
- [x] `apps/worker`: `assignment-deadline`, `sweep-expired`, düzgün kapanış (2026-12-01)
- [x] Redis tek hata noktası olmaktan çıkarıldı (ADR-037, 2026-12-01)
- [ ] worker: `refresh-stats` (Fatih'in `local_stats` görünümü gelince; yedek tarama gibi kendi döngüsünde, `pg_try_advisory_lock` ile tek kopyada)
- [x] `apps/realtime`: `GET /events`, JWT doğrulama (`jose`), kanal yetkisi, hub, Redis aboneliği, heartbeat (2026-12-01)
- [x] `apps/web/src/data/http/event-source.ts`: token al → bağlan → yeniden bağlan (2026-12-01)
- [x] Entegrasyon: `NEXT_PUBLIC_DATA_SOURCE=http` ile PostgreSQL, Redis, realtime ve worker açıkken iki Playwright senaryosu geçti. Soru-cevap, değerlendirme, tekrar güvenliği, SSE, yeniden atama ve açık havuz doğrulandı.
- [x] Yük testi (2026-12-01): k6 ile eşzamanlı soru sorma + kapasite yarışı (1/2/4 api kopyası, Caddy arkasında), 1000 ve 5000 SSE bağlantısı. Sonuçlar `docs/rapor/yuk-testi.md`. Bulunan kapasite yarışı hatası düzeltildi.
- [x] **Idempotency** (2026-12-01, ADR-038; plan aşağıda, uygulamada farklar: 409 `REQUEST_IN_PROGRESS` gerekmedi, eşzamanlı tekrarı benzersizlik kilidi çözüyor; kapsam ADR-038'de): yazma uçları tekrarlanan istekte aynı sonucu dönsün. Bugün `POST /api/questions` çift tıklama ya da ağ tekrarında iki soru açıp iki lokalin kapasitesini harcıyor; `submitAnswer` / `rateAnswer` / `answerFromPool` tekrarında ilk istek başarılıyken hata dönüyor.
  - Sözleşme: `Idempotency-Key` başlığı (istemci her yazma isteği için UUID üretir, tekrarda aynısını gönderir); hata kodları `IDEMPOTENCY_KEY_REUSED` (aynı anahtar, farklı gövde → 422) ve `REQUEST_IN_PROGRESS` (aynı anahtar hâlâ işleniyor → 409).
  - db: `idempotency_keys (user_id, key, method, path, request_hash, status_code, response, created_at)`, birincil anahtar `(user_id, key)`, 24 saat sonra temizlenir (worker).
  - core: anahtarı kaydetme ve işi aynı transaction'da yapar: ya ikisi de olur ya hiçbiri. Aynı anda gelen iki tekrar → biri işler, diğeri bekler ya da 409.
  - api: bütün POST/PATCH/DELETE uçlarında tek eklenti (plugin). web http adapter'ı anahtarı üretir ve tekrar denemede aynısını yollar.
  - Test: aynı anahtarla iki istek → tek soru, aynı cevap; farklı gövde → 422; eşzamanlı iki istek → tek işlem.
- [~] **RAG / LLM** (ADR-039, `docs/rapor/rag.md`): anlamsal arama (bge-m3 + pgvector, iki indeks), "bu soru daha önce soruldu" uyarısı, kaynaklı otomatik özet (yerel Ollama), benchmark (`bench/rag`). Arka uç, mock, testler bitti (2026-12-01).
  - [x] Özet benchmark'ı: 4 yerel model karşılaştırıldı, gemma3:4b seçildi; bütün sorgularla ekran kartında ölçüldü (sadakat %91,2, çekinme %100, p50 1,3 sn)
  - [x] Elle puanlama: 35 özet; insan %91,4 sadık, hakemle uyum κ = 0,62, fayda 4,34/5 (`rag.md` 4.2). Bulunan "Kaynak: 1." eki hatası düzeltildi.
  - [ ] Veri seti etiketlerini ekipten biri gözden geçirsin (`bench/rag/queries.json`)
  - [ ] BM ve EM'ye haber: özet, brief'teki "LLM yok" maddesinden sapma (ADR-039)
- [ ] **Eşleştirme sorgusunu lokal sayısından bağımsız yapmak** (yük testi darboğazı, `docs/rapor/yuk-testi.md`). Bugün her soruda şehirdeki bütün lokaller okunuyor, her biri için medyan süre ve günlük atama sayısı alt sorguyla yeniden hesaplanıyor (1000 lokalde: 1-2 api kopyasında api CPU'su, 4 kopyada Postgres doyuyor).
  - Günlük sayaç `users` satırında (`assigned_today`, `assigned_day`): kilit altında artırılır, `lockFirstAvailable`'daki sayım da buradan okunur. Migration + kapasite yarışı testi yeşil kalmalı.
  - SQL ön eleme: kapasitesi kalmayanlar, engelliler ve denenmiş lokaller sorguda elenir; sadece eşleştirmenin kullandığı kolonlar okunur. Sıralama `domain.rankCandidates`'te kalır (kural tek yerde).
  - Medyan süre `local_stats` materialized view'dan (worker 5 dk'da bir `REFRESH ... CONCURRENTLY`, tek kopyada `pg_try_advisory_lock`). `local_stats` Fatih'in listesinde; gecikirse Mali yazar.
  - Bitince: yük testini aynı ayarlarla tekrar koş, önce/sonra sayılarını `yuk-testi.md` ve SDD 8. bölüme yaz.
- [x] `Caddyfile` (production) (2026-12-01)
- [x] Sözleşme taleplerini karara bağlamak (2026-11-30: ad/renk, avatar, cevap düzenleme kabul; ADR-033, ADR-034)
- [x] Code review ve merge: Fatih'in `feat/backend` dalı (2026-12-01)
- [x] `docker-compose.yml`'a S3 uyumlu depo (SeaweedFS) + `lokale-avatars` kovası, `.env.example`'a `S3_*` ve `AVATAR_PUBLIC_BASE_URL` (2026-11-30)
- [x] Redis'siz mod kararı (ADR-035)
- [x] Şema: `answers.edited_at` migration'ı (`0002_answers_edited_at`, 2026-12-01). Geçici sütun kontrolü (`AnswerEditingUnavailable`, 503) kaldırıldı.
- [x] Rapor: SDD mimari bölümü: `docs/rapor/sdd-mimari.md` (2026-12-01). `feat/backend` merge'ü ve http modunda uçtan uca denemeden sonra 11. bölüm (bilinen sınırlar) güncellenmeli.

### Fatih — veritabanı, api, auth
- [x] `packages/db/auth-schema.ts`: Better Auth tabloları, veritabanı geçişi ve kullanıcı modelinin `users` tablosuna bağlanması.
- [ ] `packages/db`: `seed.ts` (mock seed'in aynısı).
- [x] `packages/db`: `local_stats` materialized view ve eşzamanlı yenileme için benzersiz indeks.
- [ ] Worker düzenli yenilemeyi sağladığında `core/assignments.ts` → `loadCandidates` medyanı `local_stats` üzerinden okusun.
- [x] `apps/api`: Fastify kurulumu, pino, zod type provider, OpenAPI (`/api/docs`), hata plugin'i
- [x] Better Auth, demo hesabıyla giriş ve çıkış, `plugins/session.ts` ve `GET/PATCH /api/me/session`.
- [ ] `packages/core`: `questions.ts`, `answers.ts`, `inbox.ts`, `profiles.ts`, `notifications.ts`, `pool.ts` (`listOpenPool`, `answerFromPool`), `blocks.ts` (transaction'lar `withTx` ile; mesaj/bildirim için `writes.ts`; kurallar mock'taki karşılığıyla aynı)
- [x] Çekirdekte `askQuestion` ve `listMyQuestions` ile bunlara karşılık gelen oturum gerektiren REST uçları.
- [x] Çekirdek ve REST API'de soru detayı, lokal gelen kutusu ve atanmış soruya cevap gönderme.
- [x] Çekirdek ve REST API'de açık havuz listesi ve ilk cevabın kabul edilmesi.
- [x] Şikâyet, engelleme, engel kaldırma ve engellenenleri listeleme. Tekrarlanan isteklerde kayıt çoğalmaz.
- [x] Kullanıcının bildirimlerini listeleme, seçili bildirimleri veya tümünü okundu işaretleme.
- [x] Oturum açan kullanıcının günlük atama limitini, semtini ve ilgi alanlarını güncelleme.
- [x] Atanan lokalin bekleyen atamasını API üzerinden reddetmesi.
- [x] Lokalin cevaplarını listeleme ve cevabı yazan kişinin arşiv durumunu değiştirmesi.
- [x] Soruyu soran kişinin cevabı değerlendirmesi ve güncel Lokal Skorun dönmesi.
- [x] Lokal profillerini getirme ve şehre göre müsait lokalleri listeleme.
- [x] `POST /api/realtime/token` dahil ortak REST tablosundaki 25 uç noktanın kaydedilmesi.
- [x] `apps/api/routes/dev.ts`: demo sıfırlama, `T` ayarı, zamanı ileri sarma, zamanlayıcı ve atama durumu.
- [x] `apps/web/src/data/http/http-auth.ts`: HTTP kimlik doğrulama adaptörü ve tarayıcıda oturum önizlemesi.
- [x] `apps/web/src/data/http/http-repository.ts`: İş uçları için `ROUTES`, `fetch` ve `RepoError` eşlemesi.
- [ ] `core` testleri: test veritabanı üzerinde transaction ve yarış durumları
- [x] PostgreSQL'in Türkçe sözlüğüyle arşivde tam metin araması.
- [x] ADR-033/034: `updateAnswer`, ad ve renk güncelleme, `POST`/`DELETE /api/me/avatar`. Metin düzenleme için `edited_at` geçişi Mali'de.
- [x] `http-repository.ts`: `findSimilarAnswers` yeni şekli (`SimilarAnswers`), `summarizeAnswers` (`POST /api/answers/summary`, 204 → `null`) (ADR-039).
- [x] `http-repository.ts`: her yazma isteğinde `Idempotency-Key`, ağ hatası sonrası güvenli otomatik tekrarda aynı anahtar (ADR-038).
- [x] `http-repository.ts`: gerçek zamanlı abonelik ve oturum kapanınca bağlantıyı kapatma.
- [x] ADR-037 uyumu: api production'da Redis'siz de açılır; `attachCore` ile `createCore` tek uygulamada (merge, 2026-12-01)
- [x] api: `API_HOST`, düzgün kapanış (SIGTERM), `dev` script'i `tsx watch` (merge, 2026-12-01)
- [ ] Rapor: SDD veri tasarımı bölümü (ER diyagramı, index'ler, OpenAPI)

### Ökkeş — ön yüzü tamamlama
- [ ] **Benzer cevaplar + özet + yinelenen uyarısı** (ADR-039; sözleşme ve mock hazır): `findSimilarAnswers` artık `{ items, duplicate }` dönüyor (`ask-form.tsx` şimdilik sadece `items`'ı kullanıyor). (1) Liste: tıklanabilir eski sorular. (2) Altında "Otomatik özet": `summarizeAnswers({ question, answerIds })` ayrı istek, yüklenirken iskelet, `null` ise hiç gösterme; her cümlenin kaynağına bağlantı (`sentences[].sources`); `AutoMessage` biçimi, robot ikonu yok (kural 10), insan cevabından ayrı. (3) `duplicate` varsa göndermeden önce "Bu soru daha önce soruldu" + o cevaba bağlantı, yine de gönderebilsin. Mock özeti her cevabın ilk cümlesi.
- [x] Faz 1'de kalan 🟡 ekranlar: landing, benzer cevaplar (Faz 1'de yapıldı)
- [x] Ayarlar: günlük limit (1-5), semt, konular, engellenenler (`listBlocked`, `unblockUser`). Rol/şehir üst menüdeki anahtar ve seçicide.
- [~] Lokalin arşivi: listele ve arşivden kaldır/ekle var, profilden erişilebilir. Kalan: cevap metnini düzenleme ekranı (`updateAnswer`, mock hazır) ve soru detayında "düzenlendi" işareti (`answer.editedAt`)
- [x] Şikâyet / engelle formu (`report` + `blockUser`)
- [x] Rol bazlı içerik: ana sayfa, Sorularım ve rol kapısı (`RoleGate`) iki rolde farklı
- [x] Profil: kendi profilinde Ayarlar ve Soru arşivim bağlantıları
- [ ] Profil düzenleme: ad, kişi rengi, avatar fotoğrafı. Sözleşme ve mock hazır (`updateSettings` `{ name, color }`, `uploadAvatar`, `removeAvatar`); sadece ekran kaldı
- [x] Açık havuz arayüzü: turist bilgilendirmesi, lokallerin havuzdan soru alması (`listOpenPool`, `answerFromPool`, kanal `pool:{city}`; seed'de İstanbul havuzunda 2 soru var)
- [x] Tüm ekranlarda yükleniyor, hata ve boş durumları (`ErrorNote` + "Tekrar dene", `app/error.tsx`, `app/not-found.tsx`)
- [x] Erişilebilirlik turu: klavye, `aria-label`, kontrast, dokunma alanı, ekran okuyucu simülasyonu ve canlı duyurular (açık: gerçek ekran okuyucuyla elle deneme ve token kontrast kararı, bkz. progress.md)
- [x] Bütün ekranlar için 390 / 1024 / 1440 px karşılaştırması: yazı stilleri handoff HTML'leriyle ölçülerek eşitlendi (iki genişlikte 192 → 0 gerçek fark, `.local-e2e/style-diff.mjs`). Yapısal farklar kapatıldı: bildirim listesi (gün başlıkları, başlık + açıklama, acil kart, masaüstü kutusu), soru detayı telefonda lokal satırı + yolculuk çubuğu + "cevabı burada görünecek" kutusu, ayrıntılı teşekkür durumu.
- [x] Popüler sorulara bütçe filtresi (brief #24, sözleşmede `budget` zaten var)
- [x] Favicon ve Open Graph meta (`icon.svg`, `opengraph-image.png`, `NEXT_PUBLIC_SITE_URL`)
- [x] `docs/demo.md`: rol anahtarı, açık havuz ve engelleme adımları
- [x] Rapor ve sunum ekran görüntüleri yenilendi: tam senaryo, 1440 ve 390 px (23'er görüntü, repoda değil, yerel `.local-e2e/sunum/`)
- [x] Gizlilik bilgilendirmesi (brief #11, #22 KVKK): Ayarlar'da statik "Gizlilik" bölümü (telefon ve e-posta gösterilmez, konum sadece şehir/semt, iletişim site içinden)
- [x] Rapor: SDD arayüz bölümü (ekran akışı, bileşen envanteri): `docs/rapor/sdd-arayuz.md`. Word'e aktarırken ekran görüntüleri `.local-e2e/sunum.mjs` ile yenilenmeli.
- [x] Uçtan uca test (Playwright, `pnpm e2e`, ADR-032). CI'a eklenmesi Mali'nin CI maddesinde.
- [x] Keşif testi (Sonnet) bulgularının ön yüz düzeltmeleri + regresyon testleri (`e2e/duzeltmeler.spec.ts`). Arka uç kararları `progress.md` sözleşme taleplerinde.

### Ortak
- [~] Ara rapor güncellemesi (brief 7. bölüm): araçlar tablosu ve "ilk sürüm web" notu. Metin hazır: `docs/rapor/ara-rapor-guncelleme.md` (Ökkeş, 2026-11-29); ekip onayı ve Word'e aktarma kaldı.
- [ ] EM'den `T`, deneme sınırı ve ağırlık değerlerini alıp `config.ts`'e işlemek

---

## Faz 3 — Sonra (brief'te ⬜ olanlar)
- [ ] Moderasyon paneli: şikâyet kuyruğu (≤ 24 saat hedefi), açık havuz görünümü
- [ ] KPI paneli: medyan yanıt süresi, 24 saatte yanıt oranı, yeniden atama sayısı
- [ ] Profil doğrulama akışı (telefon/kimlik)
- [ ] Lokallerin rotaları
- [ ] Seviye sistemi ve rozetler
- [ ] Local Partner ve sponsorlu öneriler ("Sponsorlu" etiketiyle)
- [ ] Kayıtta kişi rengi seçimi
- [ ] Ölçek: okuma replikası, şehre göre sharding planı, gerekirse realtime servisinin Rust'a taşınması
- [ ] Yayın: hedef seçimi (kendi sunucumuz ya da bulut), Docker imajları, Caddy
