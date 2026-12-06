# Klasör yapısı — hangi kod nereye yazılır

Yeni bir dosya ya da klasör açtığında bu dosyayı güncelle. Dosya isimleri kebab-case olur (bkz. `conventions.md`).
`(F2)` işareti, o parçanın Faz 2'de ekleneceğini gösterir.

```
/
├─ CLAUDE.md · README.md · LICENSE · .gitignore
├─ package.json                 # kök: sadece script'ler + devDependencies
├─ pnpm-workspace.yaml          # apps/*, packages/*
├─ turbo.json                   # dev, build, test, lint, typecheck pipeline'ları
├─ tsconfig.base.json           # ortak strict ayarlar
├─ .env.example                 # tüm servislerin ortam değişkenleri
├─ docker-compose.yml           # Postgres + Redis + S3 deposu (portlar POSTGRES_PORT / REDIS_PORT / S3_PORT ile değişir)
├─ docker-compose.ollama-scale.yml # isteğe bağlı: ikinci Ollama kopyası (OLLAMA_URL virgülle iki adres)
├─ docker-compose.gpu.yml       # isteğe bağlı: Ollama'yı NVIDIA kartıyla çalıştırır (ADR-039)
├─ docker/postgres-init.sql     # ilk açılışta lokale_test veritabanını oluşturur
├─ docker/seaweedfs-s3.json     # S3 kimlikleri: api yazar, anonim sadece lokale-avatars'ı okur (ADR-034)
├─ Caddyfile                    # production proxy: /events → realtime, /api/* → api, diğerleri → web (ADR-021)
├─ bench/                       # @lokale/bench — RAG benchmark: rag/corpus.json, rag/queries.json (etiketli Türkçe), src/retrieval.ts, src/summary.ts, rag/results/
├─ load/                        # yük testi: ask.js (k6), seed.sql (1000 lokal), check.sql (tutarlılık kontrolleri)
├─ .github/workflows/ci.yml     # her PR'da lint, typecheck, test (Postgres + Redis servisli) ve Playwright e2e
├─ claude-design-prompts.md
├─ docs/setup.md                # kurulum ve komutlar
├─ docs/demo.md                 # sunumda demo adımları
├─ docs/
│  ├─ brief.md                  # ürün brief'i (EM). Görsel kimlik bölümü geçersiz → handoff
│  ├─ memory/                   # ekip hafızası (architecture-diagram.md/.svg/.py: mimari diyagramları ve SVG üreticisi)
│  ├─ rapor/                    # rapor metinleri (sade dil): sdd-arayuz.md, sdd-mimari.md, sdd-veri-tasarimi.md, ara-rapor-guncelleme.md, yuk-testi.md, rag.md, olceklenebilirlik.md/.pdf (2 sayfalık sunum özeti)
│  └─ handoff/                  # Claude Design teslimi (salt okunur referans)
│     ├─ README.md · design/ (tokens.css, fonts) · data/seed.json · screens/*.html · screenshots/*.png
│  ├─ screenshots/              # uygulamanın güncel ekran görüntüleri (telefon/, masaustu/, README.md); apps/web/scripts/ekran-goruntuleri.mjs üretir
│  ├─ sunum/mimari/             # 5 dk mimari ve performans sunumu (LaTeX beamer: sunum.tex, sunum.pdf)
├─ apps/
│  ├─ web/                      # @lokale/web       — Next.js arayüz
│  ├─ api/                      # @lokale/api       — (F2) Fastify REST + auth
│  ├─ realtime/                 # @lokale/realtime  — SSE gateway (sadece contracts'a bağlı)
│  └─ worker/                   # @lokale/worker    — BullMQ işleri (core üzerinden)
└─ packages/
   ├─ contracts/                # @lokale/contracts — tipler, zod şemaları, kanallar, hata kodları
   ├─ domain/                   # @lokale/domain    — saf iş kuralları
   ├─ db/                       # @lokale/db        — Drizzle şeması + client + migration'lar
   ├─ core/                     # @lokale/core      — sunucu use-case'leri (api + worker ortak)
   └─ config/                   # @lokale/config    — ortak tsconfig / eslint / vitest ayarları
```

---

## `packages/contracts/src/`: SÖZLEŞME (bağımlılığı yok)
| Dosya | İçerik |
|---|---|
| `entities.ts` | Tüm varlık ve görünüm modeli tipleri (`User`, `Question`, `QuestionThread`, `InboxView`…) |
| `enums.ts` | `TOPICS`, `BUDGETS`, `PERSON_COLORS`, durum enum'ları |
| `api.ts` | İstek/cevap zod şemaları + `ROUTES` tablosu (yöntem, yol, şema). api doğrulamada, web `HttpAdapter`'da kullanır. |
| `channels.ts` | `Channel` tipi, `channel.question(id)` gibi üreticiler, `ChannelEvent` |
| `errors.ts` | `RepoErrorCode`, `RepoError`, HTTP durum kodu eşlemesi |
| `index.ts` | Dışa aktarım |

## `packages/domain/src/`: saf TS, testli (sadece `contracts`'a bağımlı)
| Dosya | İçerik |
|---|---|
| `config.ts` | İş kuralı parametreleri (`T`, deneme sınırı, ağırlıklar) |
| `labels.ts` | `TOPIC_LABELS`, `BUDGET_LABELS`, şehir/semt adları (Türkçe görünen isimler) |
| `countdown.ts` | `remaining()`, `isUrgent()` |
| `role.ts` | `resolveRole(user, currentCity, override?)` |
| `demo-people.ts` | Mock ve PostgreSQL için ortak demo profilleri |
| `demo-seed.ts` | Ortak demo arşivi, açık havuz kayıtları ve lokal istatistiklerine temel olan geçmiş |
| `matching.ts` | `filterEligible()`, `rankCandidates()`, `pickNextLocal()` |
| `reassignment.ts` | `isExpired()`, `planNextStep()` → `reassign` / `open_pool` (süre dolması ve decline için ortak) |
| `messages.ts` | Otomatik mesaj ve bildirim metinleri |
| `answer-templates.ts` | Lokal için hazır cevap şablonları |
| `stats.ts` | `computeLocalStats()`: medyan süre, yanıt oranı, Local Score; `formatEta()` |
| `local-progress.ts` | Cevap ve faydalı oy XP'si, seviye eşikleri ve rozet koşulları |
| `similarity.ts` | Benzer soru bulma (mock için kelime eşleşmesi, `scoreSimilar`) |
| `summary.ts` | Otomatik özet: komut metni, JSON şeması, çıktı denetimi (`parseSummary`; kaynaksız cümle atılır) (ADR-039) |
| `*.test.ts` | Her dosyanın yanında birim testi |

## `packages/db/src/`
| Dosya | İçerik |
|---|---|
| `schema.ts` | Tablolar, enum'lar, kısmi index'ler, GIN index'leri, Türkçe `search_vector` (Mali) |
| `auth-schema.ts` | Better Auth oturum, hesap ve doğrulama tabloları |
| `local-stats.ts` | Her kullanıcı için son 30 günün medyan yanıt süresini ve 24 saatlik yanıt oranını tutan `local_stats` görünümü. `local_id` benzersiz indeksi eşzamanlı yenilemeyi sağlar. |
| `client.ts` | `createDb(url)` → `{ db, pool }`; `Db`, `DbTx` tipleri |
| `migrate.ts` | `runMigrations(url)`; `pnpm --filter @lokale/db migrate` |
| `../drizzle/` | Migration dosyaları. Şemayı değiştirince `pnpm --filter @lokale/db generate`, elle düzenlenmez |

## `packages/core/src/`: sadece sunucu, web import edemez
| Dosya | İçerik |
|---|---|
| `questions.ts` | Soru oluşturma, kendi sorularını listeleme ve katılımcılara özel soru detayı |
| `local-summary.ts` | Herkese açık lokal özeti ve eşleştirme ile soru listelerinde kullanılan medyan yanıt süresi |
| `questions.test.ts` | Soru, gelen kutusu ve eşzamanlı cevap gönderimi için PostgreSQL testleri |
| `local-day.ts` | Eşleştirme ve gelen kutusu kapasitesi için yerel gün sınırı ve bugünkü atama sayısı |
| `pool.ts` | Yaşanılan şehrin açık havuzunu görme ve ilk cevabın kabul edilmesi |
| `archive.ts` | Lokal cevap geçmişi, arşiv durumu, benzer cevaplar ve sayfalı popüler cevaplar |
| `pool.test.ts` | Havuz yetkileri, sıralama ve eşzamanlı cevaplar için PostgreSQL testleri |
| `blocks.ts` | Engellenenleri listeleme, engel yönetimi ve etkilenen şehir havuzlarını yenileme |
| `reports.ts` | Şikâyet hedefini doğrulama ve tekrar kayıtları önleme |
| `moderation.test.ts` | Engel görünürlüğü ve eşzamanlı şikâyet tekrarları için PostgreSQL testleri |
| `assignments.ts` | `assignNext(tx, questionId, prev)`, `closeAndReassign(ctx, id, reason)`, `declineAssignment(ctx, actorId, id)`, `sweepExpired(ctx)`, `blockedWith(tx, userId)` |
| `answers.ts` | Cevap gönderme, değerlendirme ve cevabı yazan kişinin düzenlemesi |
| `answer-likes.ts` | Beğeni yetkisi, kayıt işlemi ve tekrar oyları birleştiren toplam |
| `answer-like-count.ts` | Beğeni ve faydalı oyu aynı kullanıcı için tek oy olarak sayan SQL ifadesi |
| `question-access.ts` | Özel soru konuşması için ortak görüntüleme yetkisi |
| `avatars.ts` | Avatar adresini kaydetme ve önceki nesneyi commit sonrasında silme |
| `inbox.ts` | `getInbox` |
| `profiles.ts` | Lokal profilleri, müsait lokaller ve hesap ayarları |
| `local-stats.ts` | Profiller ve değerlendirme API'si için oy sayıları ve yanıt oranları |
| `itineraries.ts` | Lokal rotalarının şehir ve yazara göre sayfalanması, yayımlama ve sahiplik denetimi |
| `local-progress.ts` | Profil için soru, cevap, faydalı oy, açık havuz ve farklı turist sayılarını okur |
| `sessions.ts` | Oturum tercihlerini değiştirme, demo profillerini ekleme ve sorgulama |
| `account-profile.ts` | Kayıt şehri ve semtini doğrular, doğrulanmamış e-posta hesaplarını eşleştirme dışında tutar |
| `demo-seed.ts` | Ortak demo senaryosunu demo veritabanına transaction içinde yazar |
| `notifications.ts` | Bildirimleri en yeniden en eskiye listeleme ve okundu işaretleme |
| `list-page.ts` | Zaman ve kimlik imlecini okuyup SQL sayfasının bir sonraki imlecini üretir |
| `infra/redis.ts` | `createRedis(url, "producer" \| "blocking")`: producer bekletmez (ADR-037), blocking BullMQ worker'ı için |
| `infra/publish.ts` | `publish(channels[])`: sadece commit'ten sonra çağrılır |
| `infra/queue.ts` | `QUEUES`, `createDeadlineQueue`, `scheduleDeadlines` (jobId = assignmentId) |
| `tx.ts` | `withTx(ctx, fn)`: transaction + commit sonrası yayın ve kuyruk (ADR-029); iç içe çağrıda dıştakine katılır (ADR-038) |
| `stats-refresh.ts` | `refreshLocalStats`: `local_stats` görünümünü `CONCURRENTLY` yeniler, advisory kilitle tek kopyada (ADR-040) |
| `idempotency.ts` | `idempotent(ctx, req, run)`: anahtar + sonuç işle aynı transaction'da; `purgeIdempotencyKeys` (ADR-038) |
| `rag/providers.ts` | `EmbeddingProvider`, `TextGenerator`, `RagProviders` arayüzleri (ADR-039) |
| `rag/ollama.ts` | Ollama uygulamaları (`/api/embed`, `/api/chat` + JSON şeması), zaman aşımlı |
| `rag/indexing.ts` | `indexArchive`: arşivi iki vektörle indeksler (soru; soru+cevap), metin değişince yeniler |
| `rag/search.ts` | `fulltextSearch`, `vectorSearch`, `searchArchive` (fulltext / vector / hybrid-RRF; benchmark için) |
| `rag/similar.ts` | `findSimilarMatches`: liste + yinelenen; model yoksa tam metne düşer |
| `rag/summarize.ts` | `summarizeAnswers`: sadece arşivdeki kaynaklardan, denetlenmiş özet |
| `context.ts` | `CoreContext`, `EffectSink`, `RuntimeSource`, `Logger` arayüzleri |
| `create-core.ts` | `createCore(env)`: servis başlangıcında bağlamı kurar, `close()`. `redisUrl` isteğe bağlı; yan etkiler zaman aşımı + devre kesiciyle (ADR-037) |
| `runtime.ts` | "şimdi" + config; dev ofseti ve `T` (Redis `lokale:runtime`); `fixedRuntime` (test) |
| `dev.ts` | Demo verisini doğrulayıp sıfırlar, demo saatini yönetir ve atama durumunu okur |
| `writes.ts` | `addSystemMessage`, `notify`: mesaj/bildirim yazar, kanalı yayına ekler |
| `mappers.ts` | Satır → sözleşme tipi (Date → epoch ms, e-posta dışarı çıkmaz) |
| `ids.ts` | `newId()` |
| `realtime-token.ts` | `signRealtimeToken(secret, userId)` (HS256, 5 dk) |
| `test/harness.ts` | Test DB sıfırlama, sahte yan etkiler, sabit saat, `insertUser` |

---

## `apps/web/` — Next.js
```
apps/web/
├─ next.config.ts        # geliştirmede /api → :4000, /events → :4001 rewrite'ları
└─ src/
   ├─ app/ · data/ · features/ · components/ · lib/ · styles/
```

### `src/app/`: sadece route'lar (sayfalar ince tutulur)
| Dosya | Adres | Yerleştirdiği bileşen |
|---|---|---|
| `layout.tsx` | — | Font (`next/font/local`), `tokens.css`, `Providers` |
| `fonts/*.woff2` | — | Schibsted Grotesk (handoff'tan, OFL.txt dahil) |
| `(public)/page.tsx` | `/` | `features/landing` |
| `(public)/giris/page.tsx` | `/giris` | `features/auth` → `LoginPage` (bağlantısız, sözleşme talebi bekliyor) |
| `(public)/kayit/page.tsx` | `/kayit` | `features/auth` → `SignupPage` (bağlantısız) |
| `(public)/demo/page.tsx` | `/demo` | `DemoUserPicker` (gerçek giriş bağlanınca kalkacak) |
| `(app)/layout.tsx` | — | `AppHeader`, `TabBar`, oturum yoksa `/giris`'e yönlendirme |
| `(app)/ana-sayfa/page.tsx` | `/ana-sayfa` | `features/home` |
| `(app)/sor/page.tsx` | `/sor` | `features/ask` |
| `(app)/sorularim/page.tsx` | `/sorularim` | `MyQuestions` |
| `(app)/soru/[id]/page.tsx` | `/soru/:id` | `features/question` + `features/rating` |
| `(app)/lokal/gelen-kutusu/page.tsx` | `/lokal/gelen-kutusu` | `features/inbox` + `features/answer` |
| `(app)/lokal/arsiv/page.tsx` | `/lokal/arsiv` | `features/archive` |
| `(app)/profil/[id]/page.tsx` | `/profil/:id` | `features/profile` |
| `(app)/profil/duzenle/page.tsx` | `/profil/duzenle` | `features/profile` → `ProfileEditPage` (ad, renk, fotoğraf) |
| `(app)/ayarlar/page.tsx` | `/ayarlar` | `features/settings` |
| `(app)/bildirimler/page.tsx` | `/bildirimler` | `features/notifications` (telefon görünümü) |
| `error.tsx`, `not-found.tsx` | beklenmeyen hata ve 404 sayfaları (tüm rotalar) | `components/ui` |
| `icon.svg`, `opengraph-image.png` | favicon ve paylaşım önizleme görseli (Next dosya kuralı, elle bağlanmaz) | : |
| `dev/page.tsx` | `/dev` | `features/dev-panel` (sadece geliştirme ortamında) |

### `src/data/`: istemcinin veri katmanı
| Dosya | İçerik |
|---|---|
| `repository.ts` | **Sözleşme.** `Repository`, `AuthPort`, `DemoControls` arayüzleri |
| `index.ts` | `NEXT_PUBLIC_DATA_SOURCE` değerine göre oturum, veri ve demo araçları adaptörlerini seçer |
| `source.ts` | Detects whether the web app is running in HTTP mode |
| `query-keys.ts` | TanStack Query anahtarlarının hepsi |
| `use-cursor-list.ts` | İmleçli Repository listelerinin sayfalarını TanStack Query ile yükler |
| `use-channel.ts` | `useChannel(channel, keysToInvalidate)` |
| `use-now.ts` | Tek bir interval ile saniyelik saat |
| `mock/clock.ts` | İleri sarılabilen saat |
| `mock/store.ts` | Bellek içi durum + localStorage; sekmeler `storage` olayıyla senkron, Web Locks + `rev` ile kayıp güncelleme yok |
| `mock/seed.ts` | Demo verisi (kullanıcılar, arşiv, sentetik geçmiş). **İçeriği değiştirince `SEED_VERSION`'ı artır**, tarayıcılardaki eski veri kendiliğinden yenilenir. |
| `mock/mock-auth.ts` | Hazır kullanıcıyla giriş, oturum sessionStorage'da |
| `mock/mock-repository.ts` | `Repository` arayüzünün mock uygulaması (`@lokale/domain` fonksiyonlarını çağırır) |
| `mock/scheduler.ts` | 2 sn'de bir süresi dolan atamaları işler; Web Locks ile sadece bir sekme (lider) çalıştırır |
| `mock/scenario.test.ts` | Brief 5. bölüm senaryosu uçtan uca (vitest) |
| `http/http-repository.ts` | İş uçlarına giden HTTP veri adaptörü ve anlık abonelikler |
| `http/http-request.ts` | HTTP istekleri, hata eşlemesi ve otomatik tekrarda aynı UUID anahtarı |
| `http/http-dev-controls.ts` | Demo paneli istekleri ve tarayıcı saatinin demo saatiyle eşitlenmesi |
| `http/account-auth.ts` | Gerçek kayıt, giriş ve hesap e-postası işlemlerinin HTTP çağrıları |
| `http/http-auth.ts` | `AuthPort`'un çerez tabanlı HTTP uygulaması |
| `http/http-auth.test.ts` | Oturum istekleri ve api hata dönüşümü testleri |
| `http/event-source.ts` | `createRealtimeClient({ fetchToken })`: bütün abonelikler tek `EventSource`'ta, kopunca yeni token + geri çekilme, yeniden açılınca kanalları tazeler (ADR-036) |

### `src/features/`: ekran bazlı özellikler
Her feature'ın içinde `components/`, `hooks/` ve `index.ts` bulunur. Bir feature başka bir feature'ın sadece `index.ts`'inden import eder. Referans ekranlar parantez içinde verilmiştir.

| Klasör | Bileşenler |
|---|---|
| `session/` | `SessionProvider`, `useSession()`, `DemoUserPicker`, and `DemoSessionPanel` for HTTP mode |
| `auth/` | `LoginPage`, `SignupPage`, `AuthShell`, `schema.ts` (geçici form şemaları; talep onaylanınca `contracts`'a taşınır). Tasarımı yok, stil rehberine göre |
| `landing/` | `LandingPage` (8-tanitim) |
| `home/` | `AskBox`, `ActiveQuestions`, `PopularQuestions` (2-ana) |
| `ask/` | `AskForm`, `AskProgress` (3-sor-*); `similar-panel.tsx`: `SimilarAnswersPanel` (tıklanır kartlar + kaynaklı otomatik özet), `DuplicateNote` ("Bu soru daha önce soruldu"), `SimilarAnswerSheet` (eski soru ayrıntısı) |
| `question/` | `QuestionCard`, `ActiveQuestionCard`, `QuestionJourney`, `AutoMessage`, `HumanAnswerCard`, `ThreadView`, `MyQuestions` (lokalde `MyAnswers`) (4-detay-*) |
| `rating/` | `RatingBox` (teşekkür durumu dahil), `ReportForm` (şikâyet) (4-detay-tesekkur) |
| `inbox/` | `InboxList`, `InboxItem`, `CapacityMeter`, `AnsweredToday`, `InboxEmpty` (5-gelen-*) |
| `home/` | (yukarıdakine ek) `LocalHome`: lokal rolünün ana sayfası (kapasite, bekleyenler, havuz özeti) |
| `answer/` | `AnswerForm` (`assignmentId` varsa atamayı cevaplar + "Bilmiyorum, sıradakine geçsin"; yoksa açık havuzdan cevaplar), `AnswerTemplates` (5-cevapla), `AnswerLikeButton` (cevap beğenisi) |
| `pool/` | `PoolSection` (gelen kutusunun altında açık havuz, yerinde cevap formu), `useOpenPool` (`pool:{şehir}` kanalı). Tasarımı yok, stil rehberine göre |
| `profile/` | `LocalProfileCard` (`full | compact | sheet`), `LocalStatsRow`, `BigStats` (6-profil-*); `TouristProfile`: turist modunda kendi profilin (tasarımı yok); `ProfileEditPage` (tasarımı yok) |
| `profile/local-progress-card.tsx` | Lokalin seviyesi ve rozetleri. Rozet görselleri `apps/web/public/badges/` altında |
| `archive/` | `ArchiveItem` (`href` ile başlık bağlantı olur), `MyAnswerList` (düzenle + arşive ekle/kaldır; Cevaplarım ve Soru arşivim ortak), `MyArchivePage` (lokalin arşivi) |
| `itinerary/` | Profil ve turist ana sayfasında rota listesi, düzenleme formu, numaralı durak şablonu ve sorgu kancaları |
| `notifications/` | `NotificationBell` (masaüstünde açılır kutu: ilk 4 + "Tüm bildirimleri gör", telefonda `/bildirimler`), `NotificationList` (`variant` page/popover, gün başlıkları, acil kart), `MarkAllReadButton`, `useNotifications` (7-bildirim-*) |
| `settings/` | `SettingsPage`: günlük limit, semt, ilgi alanları, `BlockedList` (engellenenler), çıkış, `PrivacyNote` (statik gizlilik bilgisi) (tasarımı yok, stil rehberine göre) |
| `shell/` | `AppHeader`, `TabBar`, `Logo`, `RoleGate` (ekran tek role aitse geçiş butonu), `nav.ts`: oturuma bağlı kabuk (bu yüzden `components/layout`'ta değil) |
| `dev-panel/` | `T` ayarı, zamanı ileri sar, sıfırla, atama tablosu |

### `src/components/`: ortak, iş mantığından bağımsız
| Klasör | Bileşenler |
|---|---|
| `ui/` | `Button`, `Chip`, `TopicChips`, `BudgetSegment`, `Avatar`, `VerifiedSeal`, `VerifiedBadge`, `StatusGlyph`, `StatusLabel`, `Countdown`, `ProgressLine`, `Sheet`, `EmptyState`, `Input`, `Textarea`, `Select`, `LimitSegment`, `icons.tsx` |
| `layout/` | `RoleToggle`, `CitySelector`, `FlowHeader` + `BackLink`, `Page` + `TwoColumn` (oturumdan bağımsız görünüm bileşenleri) |

`ui/load-more.tsx`, sonraki sayfa düğmesini ve yeniden deneme durumunu gösterir.

Referans: `0-stil-rehberi`. SVG ikonları ekran HTML'lerinden alınıp `icons.tsx` dosyasında toplanır.

### `apps/web` test dosyaları
| Dosya | İçerik |
|---|---|
| `src/**/*.test.ts` | vitest birim testleri (`pnpm test`); `data/mock/scenario.test.ts` mock senaryosu, `styles/tokens.test.ts` token kuralı |
| `e2e/*.spec.ts` | Playwright testleri (`pnpm e2e`, ADR-032): mock için `sayfalar`, `senaryo` ve `duzeltmeler`. `E2E_HTTP=1` ile gerçek API için `http-senaryo`. `e2e/helpers.ts` giriş, soru sorma ve bildirimden açma yardımcısı. |
| `playwright.config.ts` | Telefon + masaüstü projeleri, `E2E_BASE_URL`, sistem Chromium'u |

### `src/lib/` ve `src/styles/`
| Dosya | İçerik |
|---|---|
| `lib/cn.ts` | className birleştirme |
| `lib/format.ts` | Süre ve tarih biçimlendirme (Türkçe) |
| `lib/use-media-query.ts` | `useMediaQuery` (SSR güvenli), `MOBILE_QUERY` (`lg` altı) |
| `lib/person-color.ts` | `personStyle(color)` → `--person` / `--person-on` CSS değişkenleri |
| `styles/tokens.css` | `docs/handoff/design/tokens.css` kopyası + ekranlardan eklenen yazı ölçeği (ADR-031); CSS değişkenlerinin tek kaynağı |
| `styles/tokens.test.ts` | Bileşenlerde sabit yazı boyutu, satır yüksekliği, harf aralığı ve hex renk olmadığını denetler |
| `styles/globals.css` | `@import "tailwindcss"` + `tokens.css` + `@theme inline` eşlemesi (renk, köşe, yazı, harf aralığı; Tailwind'in varsayılan yazı ölçeği kapalı) |

`@theme` eşlemesi: renkler `ink`, `ink-2`, `gray`, `gray-soft`, `line-strong`, `line`, `mist`, `paper`, `nar`, `person` (+ `person-on`); köşeler `chip`, `control`, `card`, `panel`, `panel-l`, `sheet`; gölge `pop`.

---

## `apps/api/src/` (F2) — Fastify
| Dosya | İçerik |
|---|---|
| `index.ts` | API'yi `API_PORT` üzerinde başlatır |
| `server.ts` | Fastify kurulumu, pino, zod type provider, OpenAPI (`/api/docs`) |
| `server.test.ts` | Sağlık kontrolü, OpenAPI, doğrulama ve HTTP hata yanıtları |
| `auth.ts` | Better Auth oturumları, hesap doğrulaması ve demo girişi |
| `account-mail.ts` | Hesap e-postalarını yerelde Mailpit'e, üretimde Resend'e gönderir |
| `avatar-storage.ts` | S3 uyumlu avatar deposu istemcisi |
| `plugins/session.ts` | Oturum açan kullanıcıyı oturum çerezinden bulur |
| `routes/session.ts` | Oturum bilgisi, oturum tercihleri, demo hesapları ve çıkış |
| `routes/account-auth.ts` | Kayıt, giriş, e-posta doğrulama ve şifre sıfırlama uçları |
| `routes/questions.ts` | Oturum gerektiren soru oluşturma, listeleme ve detay uçları |
| `routes/inbox.ts` | Oturum açan lokalin gelen kutusu |
| `routes/locals.ts` | Lokal profilleri ve şehre göre müsait lokaller |
| `routes/answers.ts` | Cevap gönderme, değerlendirme ve arşiv durumunu değiştirme |
| `routes/archive.ts` | Oturum açan lokalin cevapları ve arşivde cevap keşfi |
| `routes/assignments.ts` | Atanan lokalin bekleyen atamasını reddetmesi |
| `routes/pool.ts` | Uygun açık havuz sorularını listeleme ve cevaplama |
| `routes/blocks.ts` | Oturum açan kullanıcının engellerini listeleme, ekleme ve kaldırma |
| `routes/reports.ts` | Kullanıcı ve cevap şikâyetlerini kaydetme |
| `routes/notifications.ts` | Oturum açan kullanıcının bildirimlerini listeleme ve güncelleme |
| `routes/itineraries.ts` | Oturumlu rota listesi, yayımlama, düzenleme ve silme uçları |
| `routes/settings.ts` | Oturum açan kullanıcının günlük limitini, semtini ve ilgi alanlarını kaydetme |
| `routes/avatar.ts` | Profil fotoğrafı yükleme, WebP'ye dönüştürme ve silme |
| `schemas/questions.ts` | Soru, gelen kutusu, cevap ve açık havuz için OpenAPI yanıt şemaları |
| `schemas/users.ts` | Ortak kullanıcı ve lokal özeti yanıt şemaları |
| `schemas/archive.ts` | Ortak arşiv cevabı yanıt şeması |
| `session.test.ts` | Ayrı PostgreSQL veritabanıyla çalışan oturum entegrasyon testleri |
| `seed-demo-users.ts` | Yerel demo girişi açıksa demo profillerini ve senaryo kayıtlarını ekler |
| `plugins/errors.ts` | `RepoError` ve HTTP hatalarını ortak JSON biçimine çevirir |
| `routes/questions.ts` · `answers.ts` · `inbox.ts` · `assignments.ts` · `locals.ts` · `archive.ts` · `notifications.ts` · `me.ts` · `reports.ts` | İnce handler: şema → `core` → cevap |
| `routes/realtime-token.ts` | Oturum açan kullanıcıya kısa ömürlü anlık bağlantı belirteci verir |
| `routes/dev.ts` | Geliştirmede demo oturumuyla sıfırlama, saat, süre ve atama uçları |

## `apps/realtime/src/` — SSE gateway
| Dosya | İçerik |
|---|---|
| `index.ts` | Ortam, Redis aboneliği, 25 sn heartbeat, düzgün kapanış (bağlantıları kapatır, istemci başka kopyaya bağlanır) |
| `server.ts` | `buildServer({ hub, key })`: `GET /events` (401/403/400 → `ErrorBody`), `GET /healthz` |
| `token.ts` | `verifyRealtimeToken` (`jose`, HS256; veritabanına gitmez) |
| `channels.ts` | `authorizeChannels`: kanal biçimi, en çok 20 kanal, `inbox`/`notifications` sadece sahibi |
| `hub.ts` | Bellek içi kanal → bağlantı haritası, `dispatch`, `resyncAll`, yavaş istemciyi kapatma (64 KB) |
| `redis-subscriber.ts` | `evt:*` aboneliği → `hub.dispatch()`; Redis kopup gelince `resyncAll` |
| `realtime.test.ts` | Kanal yetkisi, hub, gerçek HTTP üzerinden SSE akışı |
| `../scripts/sse-load.ts` | SSE yük testi: N bağlantı, Redis'ten olay, iletim oranı ve gecikme |

## `apps/worker/src/` — BullMQ
| Dosya | İçerik |
|---|---|
| `index.ts` | Yedek tarama döngüsü + (Redis varsa) BullMQ süre işi worker'ı, düzgün kapanış (10 sn) |
| `env.ts` | `readEnv()`: `DATABASE_URL` zorunlu; `REDIS_URL`, `WORKER_CONCURRENCY`, `SWEEP_INTERVAL_MS` isteğe bağlı |
| `sweep-loop.ts` | Yedek tarama döngüsü (BullMQ'dan bağımsız, turlar üst üste binmez) |
| `jobs/assignment-deadline.ts` | `core.closeAndReassign(id, "expired")` |
| `jobs/sweep-expired.ts` | `core.sweepExpired()` (döngüden çağrılır) |

---

## Ortam değişkenleri (`.env.example`)
| Ad | Kullanan | Örnek |
|---|---|---|
| `NEXT_PUBLIC_DATA_SOURCE` | web | `mock` / `http` |
| `NEXT_PUBLIC_SITE_URL` | web | isteğe bağlı; Open Graph görsel adresi için sitenin dış adresi (varsayılan `http://localhost:3000`) |
| `DATABASE_URL` | api, worker, db | `postgres://lokale:lokale@localhost:5432/lokale` |
| `TEST_DATABASE_URL` | core testleri | `postgres://lokale:lokale@localhost:5432/lokale_test` |
| `REDIS_URL` | api, worker, realtime | `redis://localhost:6379` |
| `LOKALE_CONFIG` | api, worker | `demo` (T = 3 dk) / `default` (T = 30 dk) |
| `LOKALE_REASSIGN_AFTER_MINUTES` | Yerel API | Yeni atamaların süresini dakika cinsinden değiştiren isteğe bağlı ayar |
| `LOKALE_TZ` | api, worker | `Europe/Istanbul` ("bugün" sınırı) |
| `BETTER_AUTH_SECRET` | api | — |
| `REALTIME_TOKEN_SECRET` | api, realtime | — |
| `API_PORT` / `REALTIME_PORT` | api / realtime | `4000` / `4001` |
| `REALTIME_HOST` | realtime | `127.0.0.1` (konteynerde `0.0.0.0`) |
| `WORKER_CONCURRENCY` | worker | `10` |
| `SWEEP_INTERVAL_MS` | worker | `15000` (Redis yokken yeniden atamadaki en büyük gecikme) |
| `LOKALE_API_ORIGIN` / `LOKALE_REALTIME_ORIGIN` | web (geliştirme rewrite'ları) | `http://127.0.0.1:4000` / `http://127.0.0.1:4001` |
| `S3_*`, `AVATAR_PUBLIC_BASE_URL` | api | avatar deposu (ADR-034), bkz. `.env.example` |
