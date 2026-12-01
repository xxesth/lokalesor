# Kurulum

## Gereksinimler
| Araç | Sürüm | Not |
|---|---|---|
| Node.js | 22 veya üstü | `node -v` |
| pnpm | 12 | Arch: `sudo pacman -S pnpm` · diğer: `curl -fsSL https://get.pnpm.io/install.sh \| sh -` |
| Git | — | |
| Docker | — | Sadece Faz 2'de lazım (Postgres + Redis + S3 deposu) |

## İlk kurulum
```bash
git clone https://github.com/xxesth/lokalesor.git
cd lokalesor
pnpm install
cp .env.example apps/web/.env.local   # isteğe bağlı; varsayılan zaten mock
pnpm dev                              # http://localhost:3000
```

## Arka uç (Faz 2)
```bash
cp .env.example .env
docker compose up -d                  # Postgres + Redis + S3 deposu (SeaweedFS, :8333) (+ test veritabanı lokale_test)
pnpm --filter @lokale/db migrate      # tabloları oluşturur
```
- Makinende 5432, 6379 ya da 8333 doluysa: `POSTGRES_PORT=55432 REDIS_PORT=56379 S3_PORT=58333 docker compose up -d`. Sonra `.env` içindeki `DATABASE_URL`, `TEST_DATABASE_URL`, `REDIS_URL`, `S3_ENDPOINT` ve `AVATAR_PUBLIC_BASE_URL` portlarını da değiştir.
- `@lokale/core` testleri `TEST_DATABASE_URL`'deki veritabanını her çalıştırmada sıfırlar. Postgres açık değilse bu testler atlanır, yani docker'sız da `pnpm test` çalışır.
- Şemayı değiştirdiysen: `pnpm --filter @lokale/db generate` (yeni migration) → `migrate`.
- `pnpm dev` bütün servisleri açar: web (:3000), api (:4000), realtime (:4001), worker. `.env`'de `REDIS_URL` yoksa worker ve realtime uyarıp çıkar, web mock modunda çalışmaya devam eder.
- Tarayıcı sadece :3000'e gider: Next `/api/*` isteklerini api'ye, `/events`'i realtime'a yönlendirir (production'da aynı işi `Caddyfile` yapar).
- Tek servis: `pnpm --filter @lokale/worker dev`, `pnpm --filter @lokale/realtime dev`.

## Komutlar
| Komut | Ne yapar |
|---|---|
| `pnpm dev` | Bütün servisleri geliştirme modunda başlatır (Faz 1'de sadece web) |
| `pnpm build` | Production build |
| `pnpm test` | Bütün paketlerin testleri (domain birim testleri + mock senaryo testi) |
| `pnpm lint` | ESLint (bağımlılık yönü kuralları dahil) |
| `pnpm typecheck` | TypeScript kontrolü |
| `pnpm --filter @lokale/web dev` | Tek bir paketi çalıştırır |
| `pnpm e2e` | Uçtan uca test (Playwright): gerçek arayüzde turist + lokal senaryosu, her sayfada erişilebilirlik ve kişisel bilgi kontrolü. Aşağıya bak. |

Bir PR'ı birleştirmeden önce `pnpm lint && pnpm typecheck && pnpm test` geçmeli.

## Yük testi
Sonuçlar ve yorum: `docs/rapor/yuk-testi.md`. api, realtime ve Redis açık olmalı (`LOKALE_DEMO_AUTH=true`, demo kullanıcıları seed edilmiş).
```bash
psql "$DATABASE_URL" -f load/seed.sql            # İstanbul'a 1000 lokal
docker run --rm -i --network host -e BASE_URL=http://127.0.0.1:4000 -e PEAK_RPS=200 grafana/k6 run - < load/ask.js
psql "$DATABASE_URL" -f load/check.sql           # bütün "ihlal" satırları 0 olmalı
# SSE: tek realtime kopyasına 1000 bağlantı
REALTIME_URL=http://127.0.0.1:4001 REALTIME_TOKEN_SECRET=… CONNECTIONS=1000 pnpm --filter @lokale/realtime exec tsx scripts/sse-load.ts
```
- Birden fazla api kopyasını denemek için kopyaları farklı portlarda aç ve `Caddyfile`'ı `API_UPSTREAMS="127.0.0.1:4101 127.0.0.1:4102"` ile çalıştır; `BETTER_AUTH_URL` her kopyada Caddy'nin adresi olmalı.
- Testi tekrar koşmadan önce soruları temizle: `truncate questions, assignments, answers, system_messages, notifications cascade`.

## Uçtan uca test
Testler `apps/web/e2e/` içinde. Gerçek tarayıcıda (Chromium) iki boyutta çalışır: telefon (390 px) ve masaüstü (1440 px).

| Dosya | Ne kontrol eder |
|---|---|
| `sayfalar.spec.ts` | Her sayfa açılıyor, başlığı var, yatay taşma yok, telefon/e-posta görünmüyor, axe (WCAG A/AA) ihlali yok, konsolda hata yok. Girişsiz uygulama sayfası `/giris`'e gider. |
| `senaryo.spec.ts` | Turist sorar → lokal bildirimden "Cevapla" ile cevaplar → turist sayfa yenilemeden cevabı görür ve değerlendirir. "Bilmiyorum" ile yeniden atama. Üç lokal geçince açık havuz ve havuzdan cevap. |
| `duzeltmeler.spec.ts` | Keşif testinde bulunan hatalar geri gelmesin: uzun metin sınırı ve sayaç, cevap yazarken süre dolması (`/dev` paneliyle zaman ileri sarılır, sadece mock), rol kapısı, tek bildirimi okundu yapma, tekrar eden id, 1024 px'te değerlendirme satırı. |

```
pnpm e2e                                     # dev sunucusu açıksa onu kullanır, değilse başlatır
pnpm e2e --project=telefon                   # sadece telefon boyutu
E2E_BASE_URL=https://ornek.adres pnpm e2e    # yayındaki adrese karşı (deploy sonrası duman testi)
pnpm --filter @lokale/web exec playwright show-report   # hata olursa ekran görüntüsü + iz
```
- Tarayıcı: `/usr/bin/chromium` varsa o kullanılır (`E2E_CHROMIUM` ile değiştirilebilir). Yoksa bir kere `pnpm --filter @lokale/web exec playwright install chromium`. CI'da `--with-deps` ekle.
- Her test yeni bir tarayıcı bağlamıyla başlar; mock veri o yüzden her testte temiz seed'dir. Turist ve lokal aynı bağlamda iki sekmedir (veri ortak, oturum sekmeye özel).
- Faz 2 (HTTP adapter): testler `/giris`'teki demo kullanıcılarına dayanıyor. Gerçek arka uçta her çalıştırmadan önce demo verisi sıfırlanmalı (`/api/dev` uçları) ve turist ile lokal ayrı bağlamlarda açılmalı (çerez paylaşmasın). Bu değişiklik `e2e/helpers.ts`'te tek yerde yapılır.
- Deploy için öneri: önce `pnpm lint && pnpm typecheck && pnpm test`, yayına aldıktan sonra `E2E_BASE_URL=<adres> pnpm e2e`. Başarısız olursa geri al.

## Sık karşılaşılan sorunlar
| Sorun | Çözüm |
|---|---|
| `tokens.css` ya da `globals.css` `@theme` değişti ama sınıf etkisiz | Tailwind teması sıcak yüklemede yenilenmiyor. Dev sunucusunu durdur, `apps/web/.next` klasörünü sil, yeniden başlat. |
| `PageProps` tip hatası | `pnpm typecheck` önce `next typegen` çalıştırır; tsc'yi doğrudan çalıştırma |
