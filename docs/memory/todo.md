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
- [x] worker: `local_stats` yenileme (5 dk, `CONCURRENTLY`, advisory kilitle tek kopyada) (2026-12-01)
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
- [x] **RAG / LLM** (ADR-039, `docs/rapor/rag.md`): anlamsal arama (bge-m3 + pgvector, iki indeks), "bu soru daha önce soruldu" uyarısı, kaynaklı otomatik özet (yerel Ollama), benchmark (`bench/rag`). Arka uç, mock, testler bitti (2026-12-01).
  - [x] Özet benchmark'ı: 4 yerel model karşılaştırıldı, gemma3:4b seçildi; bütün sorgularla ekran kartında ölçüldü (sadakat %91,2, çekinme %100, p50 1,3 sn)
  - [x] Elle puanlama: 35 özet; insan %91,4 sadık, hakemle uyum κ = 0,62, fayda 4,34/5 (`rag.md` 4.2). Bulunan "Kaynak: 1." eki hatası düzeltildi.
  - [x] Veri seti etiketleri gözden geçirildi (Mali, 2026-12-04)
  - [x] BM ve EM'ye haber verildi: özet, brief'teki "LLM yok" maddesinden sapma (ADR-039) (2026-12-04)
- [x] **RAG'i ölçeklenebilir yapmak** (2026-12-04, Mali; 5 maddenin hepsi bitti). Mimari doğru (pgvector Postgres'te, indeksleme worker'da, Ollama kapalıysa tam metne düşme), ama dört açık var ve RAG yolu hiç yük testinden geçmedi. Sırayla, her madde tek başına bitirilebilir:
  1. [x] **Eksik HNSW index (hata)** — bitti 2026-12-04: migration `0010_answer_embeddings_qa_index`, `vectorSearch` sadece mesafeye göre sıralıyor (ikinci anahtar index'i engelliyordu) ve `hnsw.iterative_scan = strict_order` ile çalışıyor. 20.000 vektörde: index'siz 146 ms (tam tarama) → 16,6 ms. Eski açıklama: `0004_answer_embeddings.sql` sadece `model = 'bge-m3'` (soru vektörü) için index açtı. Listenin kullandığı soru+cevap vektörleri `model = 'bge-m3#qa'` anahtarıyla saklanıyor (`core/rag/indexing.ts` → `keyedEmbedder`), onların index'i yok: liste araması bütün tabloyu tarıyor. Yapılacak: yeni migration (`pnpm --filter @lokale/db generate --custom --name answer_embeddings_qa_index`), içine `CREATE INDEX "answer_embeddings_bge_m3_qa_hnsw" ON "answer_embeddings" USING hnsw (("embedding"::vector(1024)) vector_cosine_ops) WHERE "model" = 'bge-m3#qa';`. Sorgu ifadesi index'le aynı olmalı (`core/rag/search.ts` → `castEmbedding` zaten `embedding::vector(N)` yazıyor). Doğrulama: birkaç bin satırla `EXPLAIN` → "Index Scan using answer_embeddings_bge_m3_qa_hnsw". Not: şehir ve `archived` filtresi index'ten SONRA uygulanır; pgvector 0.8 (imajdaki sürüm 0.8.7) `SET hnsw.iterative_scan = relaxed_order` ile filtre yüzünden eksik sonuç dönmesini önler: `vectorSearch`'ü kısa bir transaction'da `SET LOCAL` ile çalıştır.
  2. [x] **Sorgu embedding önbelleği** — bitti 2026-12-04: `core/rag/cache.ts` → `cachedEmbeddings` (Redis, float32, 1 sa, normalize anahtar, Redis yoksa doğrudan model), api'de sorgu tarafında devrede. Testte bulunan hata: Redis Buffer'ı hizasız adresten gelebiliyor, Float32Array RangeError veriyordu (arama sessizce tam metne düşerdi); kopyalanarak düzeltildi. Eski açıklama: Turist yazarken her duraklamada (web: 400 ms debounce, 12+ karakter) api Ollama'dan embedding istiyor (`core/rag/similar.ts` → `findSimilarMatches`). Yapılacak: `core/rag/cache.ts` → `cachedEmbeddings(provider, redis, ttlSec = 3600)`: anahtar `emb:{model}:{sha1(metin.trim().toLocaleLowerCase('tr'))}`, değer JSON vektör. Redis yoksa ya da hata verirse doğrudan sağlayıcıya git (ADR-037 ilkesi). api `index.ts`'te sağlayıcıyı bununla sar. Test: aynı metinle iki çağrıda sağlayıcı bir kez çağrılır; Redis hata verirse yine sonuç döner.
  3. [x] **Özet önbelleği + eşzamanlılık sınırı** — bitti 2026-12-04: `summarizeAnswers(..., cache)` Redis'te 24 sa (anahtar: model + normalize soru + kaynak id ve metinleri; çekinme saklanır, geçici hata saklanmaz); `limitedGenerator` (`SUMMARY_MAX_CONCURRENCY`, varsayılan 2) fazlasına beklemeden `GeneratorBusy` → özet yok. `turbo.json` artık `REDIS_URL`'i testlere geçiriyor (Redis testleri CI'da da çalışır). Eski açıklama: `core/rag/summarize.ts` → `summarizeAnswers` her çağrıda LLM'i çalıştırıyor (ekran kartında ~1,3 sn, işlemcide ~9 sn), sınır yok. Yapılacak: (a) önbellek: anahtar `sum:{model}:{sha256(soru normalize + answerIds + her cevabın contentHash'i)}`, değer `GeneratedSummary` ya da `null` (çekinme de saklanır), TTL 24 saat; cevap metni değişince contentHash değişir, eski kayıt kullanılmaz. (b) api kopyası başına semafor: `SUMMARY_MAX_CONCURRENCY` (varsayılan 2); dolu ise beklemeden `null` dön (arayüz özeti göstermez, liste etkilenmez). Test: önbellek isabeti üreticiyi çağırmaz; 3. eşzamanlı istek `null` alır.
  4. [x] **Birden fazla Ollama kopyası** — bitti 2026-12-04: `OLLAMA_URL` virgülle birden fazla adres (`ollamaPool`: sırayla dağıtır, hata vereni atlar, testli), `docker-compose.ollama-scale.yml` (ikinci kopya, aynı model diski), `setup.md`. Eski açıklama: Ollama durum tutmaz, çoğaltılabilir; ama api/worker tek `OLLAMA_URL` kullanıyor. En basit yol: `OLLAMA_URL` virgülle birden fazla adres alsın, `core/rag/ollama.ts` sırayla dağıtsın, hata verende sıradakini denesin (Caddy'ye ayrıca iç servis eklemeye gerek kalmaz). docker-compose'a örnek ikinci kopya (`ollama-2`, `ai` profili) ve `docs/setup.md` notu. Not: her kopya modeli kendi belleğine yükler, ekran kartıyla kopya başına bir kart gerekir; önbellek (2, 3) bu yüzden önce gelir.
  5. [x] **RAG yük testi** — bitti 2026-12-04 (`load/rag.js`, sonuçlar `rag.md` 6. bölüm): saniyede 2 oturum, tek api + tek Ollama (GPU); önbellek boş/dolu (2026-12-06 tekrar): arama p95 40/21 ms, özet gösterildi %64/%92, hata %0; gösterilmeyenlerin çoğu eşzamanlılık sınırı. Eski açıklama: `load/rag.js` (k6): gerçekçi karışım, ör. her soru için 3-4 `GET /api/questions/similar` (yazarken) + 1 `POST /api/answers/summary`. Metinler `bench/rag/queries.json`'dan, varyasyonlu. Ölç: p50/p95, hata, Ollama kartı kullanımı (`nvidia-smi`), önbellekli ve önbelleksiz. Ortam: `docker compose -f docker-compose.yml -f docker-compose.gpu.yml --profile ai up -d`, api'de `OLLAMA_URL`, `load/seed.sql` + arşive cevap (bench verisi yüklenebilir), worker indekslesin. Sonuçlar `docs/rapor/rag.md` (yeni "Ölçeklenebilirlik" bölümü) ve SDD 4.4'e.
- [x] **Eşleştirme sorgusunu lokal sayısından bağımsız yapmak** (ADR-040, 2026-12-01): `local_stats` medyanı, `users.assigned_today` sayacı, SQL ön eleme + ön sıralama (en iyi 50, sayfalı). Aynı makinede 1 kopya 67,6 → 127,6, 4 kopya 128,5 → 272,9 soru/sn; p95 2,38 sn → 16,6 ms (`yuk-testi.md`).
- [x] `Caddyfile` (production) (2026-12-01)
- [x] Sözleşme taleplerini karara bağlamak (2026-11-30: ad/renk, avatar, cevap düzenleme kabul; ADR-033, ADR-034)
- [x] Code review ve merge: Fatih'in `feat/backend` dalı (2026-12-01)
- [x] `docker-compose.yml`'a S3 uyumlu depo (SeaweedFS) + `lokale-avatars` kovası, `.env.example`'a `S3_*` ve `AVATAR_PUBLIC_BASE_URL` (2026-11-30)
- [x] Redis'siz mod kararı (ADR-035)
- [x] Şema: `answers.edited_at` migration'ı (`0002_answers_edited_at`, 2026-12-01). Geçici sütun kontrolü (`AnswerEditingUnavailable`, 503) kaldırıldı.
- [x] Rapor: SDD mimari bölümü: `docs/rapor/sdd-mimari.md` (2026-12-01). `feat/backend` merge'ü ve http modunda uçtan uca denemeden sonra 11. bölüm (bilinen sınırlar) güncellenmeli.

### Fatih — veritabanı, api, auth
- [x] `packages/db/auth-schema.ts`: Better Auth tabloları, veritabanı geçişi ve kullanıcı modelinin `users` tablosuna bağlanması.
- [x] PostgreSQL demo verisi: mock ile ortak arşiv, açık havuz ve istatistik geçmişi. Kurulum komutu ve `/dev` sıfırlaması aynı veriyi yükler.
- [x] `packages/db`: `local_stats` materialized view ve eşzamanlı yenileme için benzersiz indeks.
- [x] `loadCandidates` medyanı `local_stats` üzerinden okuyor (Mali, eşleştirme iyileştirmesiyle birlikte, ADR-040).
- [x] `apps/api`: Fastify kurulumu, pino, zod type provider, OpenAPI (`/api/docs`), hata plugin'i
- [x] Better Auth, demo hesabıyla giriş ve çıkış, `plugins/session.ts` ve `GET/PATCH /api/me/session`.
- [x] Ürün girişi: e-posta ve şifreyle kayıt, ilk profil bilgileri, e-posta doğrulama, giriş ve şifre sıfırlama. Üretim e-posta ayarları: `docs/setup.md`.
- [x] `packages/core`: soru, cevap, gelen kutusu, profil, bildirim, açık havuz ve engelleme iş akışları. İlgili işlemler `withTx` ile yürütülür, otomatik mesaj ve bildirimler ortak `writes.ts` üzerinden yazılır.
- [x] Çekirdekte `askQuestion` ve `listMyQuestions` ile bunlara karşılık gelen oturum gerektiren REST uçları.
- [x] Çekirdek ve REST API'de soru detayı, lokal gelen kutusu ve atanmış soruya cevap gönderme.
- [x] Çekirdek ve REST API'de açık havuz listesi ve ilk cevabın kabul edilmesi.
- [x] Şikâyet, engelleme, engel kaldırma ve engellenenleri listeleme. Tekrarlanan isteklerde kayıt çoğalmaz.
- [x] Kullanıcının bildirimlerini listeleme, seçili bildirimleri veya tümünü okundu işaretleme.
- [x] Bildirimleri cursor ile sayfalama, tüm okunmamış kayıtları zilde sayma ve eski bildirimleri isteğe bağlı yükleme.
- [x] Sorular, cevap arşivi, açık havuz ve engelleri imleçle sayfalama. Popüler soruların sonraki sayfasını arayüze bağlama.
- [x] Oturum açan kullanıcının günlük atama limitini, semtini ve ilgi alanlarını güncelleme.
- [x] Atanan lokalin bekleyen atamasını API üzerinden reddetmesi.
- [x] Lokalin cevaplarını listeleme ve cevabı yazan kişinin arşiv durumunu değiştirmesi.
- [x] Soruyu soran kişinin cevabı değerlendirmesi ve güncel Lokal Skorun dönmesi.
- [x] Lokal profillerini getirme ve şehre göre müsait lokalleri listeleme.
- [x] `POST /api/realtime/token` dahil ortak REST tablosundaki 25 uç noktanın kaydedilmesi.
- [x] `apps/api/routes/dev.ts`: demo sıfırlama, `T` ayarı, zamanı ileri sarma, zamanlayıcı ve atama durumu.
- [x] `apps/web/src/data/http/http-auth.ts`: HTTP kimlik doğrulama adaptörü ve tarayıcıda oturum önizlemesi.
- [x] `apps/web/src/data/http/http-repository.ts`: İş uçları için `ROUTES`, `fetch` ve `RepoError` eşlemesi.
- [x] `core` PostgreSQL testleri: rollback ve commit sonrası yan etkiler, eşzamanlı atama ve kapasite yarışı, iki worker'ın aynı süre işini yürütmesi, açık havuzda ilk cevabın kabulü ve aynı anahtarla eşzamanlı istekler. `main` CI çalışmasında doğrulandı (`a4ae477`).
- [x] PostgreSQL'in Türkçe sözlüğüyle arşivde tam metin araması.
- [x] ADR-033/034: `updateAnswer`, ad ve renk güncelleme, `POST`/`DELETE /api/me/avatar`. Metin düzenleme için `edited_at` geçişi Mali'de.
- [x] `http-repository.ts`: `findSimilarAnswers` yeni şekli (`SimilarAnswers`), `summarizeAnswers` (`POST /api/answers/summary`, 204 → `null`) (ADR-039).
- [x] `http-repository.ts`: her yazma isteğinde `Idempotency-Key`, ağ hatası sonrası güvenli otomatik tekrarda aynı anahtar (ADR-038).
- [x] `http-repository.ts`: gerçek zamanlı abonelik ve oturum kapanınca bağlantıyı kapatma.
- [x] ADR-037 uyumu: api production'da Redis'siz de açılır; `attachCore` ile `createCore` tek uygulamada (merge, 2026-12-01)
- [x] api: `API_HOST`, düzgün kapanış (SIGTERM), `dev` script'i `tsx watch` (merge, 2026-12-01)
- [x] Rapor: SDD veri tasarımı bölümü (ER diyagramları, indeksler, OpenAPI): `docs/rapor/sdd-veri-tasarimi.md`.

### Ökkeş — ön yüzü tamamlama
- [x] **Benzer cevaplar + özet + yinelenen uyarısı** (ADR-039, 2026-12-01): kartlar tıklanır (ayrıntı paneli: soru, insan cevabı, faydalı sayısı, lokal profili); altında "Otomatik özet" (ayrı istek, iskelet, `null`/hata → gizli, her cümlede `[n]` kaynak düğmesi, `AutoMessage` biçimi); `duplicate` varsa gönderirken "Bu soru daha önce soruldu" + "Cevabı gör" / "Yine de gönder".
- [x] Faz 1'de kalan 🟡 ekranlar: landing, benzer cevaplar (Faz 1'de yapıldı)
- [x] Ayarlar: günlük limit (1-5), semt, konular, engellenenler (`listBlocked`, `unblockUser`). Rol/şehir üst menüdeki anahtar ve seçicide.
- [x] Lokalin arşivi: listele, arşivden kaldır/ekle, cevap metnini düzenleme (`updateAnswer`, Soru arşivim'de satır içi) ve soru detayı + arşiv satırında "düzenlendi" işareti (`answer.editedAt`) (2026-12-01)
- [x] Şikâyet / engelle formu (`report` + `blockUser`)
- [x] Rol bazlı içerik: ana sayfa, Sorularım ve rol kapısı (`RoleGate`) iki rolde farklı
- [x] Profil: kendi profilinde Ayarlar ve Soru arşivim bağlantıları
- [x] Giriş ve kayıt ekranları (`/giris`, `/kayit`): onaylı tasarımdaki formlar http modunda Fatih'in `accountAuth`'una bağlandı (2026-12-04). Doğrulama ve şifre sıfırlama adımları `/giris?islem=…` (`AccountForm`). `/demo` sunum için kalıyor, production'da http modunda bağlantısı gizli.
- [x] Profil düzenleme (`/profil/duzenle`, 2026-12-01): ad, kişi rengi, avatar fotoğrafı yükle/kaldır; `Avatar` artık `src` ile fotoğraf gösterir. Profilde "Profili düzenle" bağlantısı (iki rolde).
- [x] Açık havuz arayüzü: turist bilgilendirmesi, lokallerin havuzdan soru alması (`listOpenPool`, `answerFromPool`, kanal `pool:{city}`; seed'de İstanbul havuzunda 2 soru var)
- [x] Tüm ekranlarda yükleniyor, hata ve boş durumları (`ErrorNote` + "Tekrar dene", `app/error.tsx`, `app/not-found.tsx`)
- [x] Erişilebilirlik turu: klavye, `aria-label`, kontrast, dokunma alanı, ekran okuyucu simülasyonu ve canlı duyurular (açık: gerçek ekran okuyucuyla elle deneme ve token kontrast kararı, bkz. progress.md)
- [x] Bütün ekranlar için 390 / 1024 / 1440 px karşılaştırması: yazı stilleri handoff HTML'leriyle ölçülerek eşitlendi (iki genişlikte 192 → 0 gerçek fark, `.local-e2e/style-diff.mjs`). Yapısal farklar kapatıldı: bildirim listesi (gün başlıkları, başlık + açıklama, acil kart, masaüstü kutusu), soru detayı telefonda lokal satırı + yolculuk çubuğu + "cevabı burada görünecek" kutusu, ayrıntılı teşekkür durumu.
- [x] Popüler sorulara bütçe filtresi (brief #24, sözleşmede `budget` zaten var)
- [x] Favicon ve Open Graph meta (`icon.svg`, `opengraph-image.png`, `NEXT_PUBLIC_SITE_URL`)
- [x] `docs/demo.md`: rol anahtarı, açık havuz ve engelleme adımları
- [x] Rapor ve sunum ekran görüntüleri yenilendi: tam senaryo, 1440 ve 390 px (23'er görüntü, repoda değil, yerel `.local-e2e/sunum/`)
- [x] Gizlilik bilgilendirmesi (brief #11, #22 KVKK): Ayarlar'da statik "Gizlilik" bölümü (telefon ve e-posta gösterilmez, konum sadece şehir/semt, iletişim site içinden)
- [x] Ekran görüntüsü betiği repoya alındı, görüntüler yeni özelliklerle yenilendi (`docs/screenshots/`, 28'er, Faz 3 özellikleri dahil)
- [x] Rapor: SDD arayüz bölümü (ekran akışı, bileşen envanteri): `docs/rapor/sdd-arayuz.md`. Word'e aktarırken ekran görüntüleri `apps/web/scripts/ekran-goruntuleri.mjs` ile yenilenmeli (çıktı `docs/screenshots/`).
- [x] Uçtan uca test (Playwright, `pnpm e2e`, ADR-032). CI'a eklenmesi Mali'nin CI maddesinde.
- [x] Keşif testi (Sonnet) bulgularının ön yüz düzeltmeleri + regresyon testleri (`e2e/duzeltmeler.spec.ts`). Arka uç kararları `progress.md` sözleşme taleplerinde.

### Ortak
- [~] Ara rapor güncellemesi (Mali üstlendi, 2026-12-04) (brief 7. bölüm): araçlar tablosu ve "ilk sürüm web" notu. Metin hazır: `docs/rapor/ara-rapor-guncelleme.md` (Ökkeş, 2026-11-29); ekip onayı ve Word'e aktarma kaldı.
- [x] EM parametreleri: mevcut değerler (T 30 dk / demo 3 dk, deneme sınırı 3, ağırlıklar 3/2/1, günlük limit 2) onaylandı, değişiklik yok (2026-12-04)

---

## Faz 3 — Sonra (brief'te ⬜ olanlar)
- [ ] Moderasyon paneli: şikâyet kuyruğu (≤ 24 saat hedefi), açık havuz görünümü
- [ ] KPI paneli: medyan yanıt süresi, 24 saatte yanıt oranı, yeniden atama sayısı
- [ ] Profil doğrulama akışı (telefon/kimlik)
- [x] Lokallerin rotaları: profilinden yayımlama, düzenleme ve silme; isteğe bağlı durak şablonu; turist ana sayfasında şehre göre ve lokal profilinde yazara göre listeleme.
- [x] Seviye sistemi ve rozetler: cevap ve faydalı oy XP'si, profil ilerlemesi ve beş rozet.
- [x] Görüntüleme yetkisi olan kullanıcıların cevapları beğenmesi ve kişi başına bir kez 5 XP kazandırması.
- [ ] Local Partner ve sponsorlu öneriler ("Sponsorlu" etiketiyle)
- [ ] Kayıtta kişi rengi seçimi
- [ ] Ölçek: okuma replikası, şehre göre sharding planı, gerekirse realtime servisinin Rust'a taşınması
- [ ] Yayın: hedef seçimi (kendi sunucumuz ya da bulut), Docker imajları, Caddy
