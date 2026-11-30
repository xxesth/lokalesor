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

API'yi tek başına başlatmak için `pnpm --filter @lokale/api dev` çalıştır. Varsayılan port `4000`. Sağlık kontrolü `/api/health`, Swagger arayüzü `/api/docs`, OpenAPI JSON belgesi `/api/docs/json` adresinde. API iskeleti bu uçlar için Postgres veya Redis'e bağlanmaz.

Veritabanı ve Redis gerektiren işler için:

```bash
cp .env.example .env
docker compose up -d                  # Postgres + Redis + S3 deposu (SeaweedFS, :8333) (+ test veritabanı lokale_test)
pnpm --filter @lokale/db migrate      # tabloları oluşturur
```
- Makinende 5432, 6379 ya da 8333 doluysa: `POSTGRES_PORT=55432 REDIS_PORT=56379 S3_PORT=58333 docker compose up -d`. Sonra `.env` içindeki `DATABASE_URL`, `TEST_DATABASE_URL`, `REDIS_URL`, `S3_ENDPOINT` ve `AVATAR_PUBLIC_BASE_URL` portlarını da değiştir.
- `@lokale/core` testleri `TEST_DATABASE_URL`'deki veritabanını her çalıştırmada sıfırlar. Postgres açık değilse bu testler atlanır, yani docker'sız da `pnpm test` çalışır.
- Şemayı değiştirdiysen: `pnpm --filter @lokale/db generate` (yeni migration) → `migrate`.

### Test demo sign-in locally

Run these steps from the repository root on a branch that contains the auth migration. The walkthrough needs Node.js, pnpm, and PostgreSQL. Docker Compose provides the team's default PostgreSQL setup. The web app and Redis are optional for this check.

#### 1. Install packages and configure the API

Run `pnpm install --frozen-lockfile`. If PowerShell cannot find `pnpm` and Corepack is installed, use `corepack.cmd pnpm` in place of `pnpm` throughout this walkthrough.

Create a root `.env` from `.env.example` if it does not already exist.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

```bash
[ -f .env ] || cp .env.example .env
```

Generate a local signing secret and copy the output.

```text
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Set these values in the root `.env`, replacing the secret placeholder with that output.

```dotenv
DATABASE_URL=postgres://lokale:lokale@127.0.0.1:5432/lokale
REDIS_URL=
LOKALE_DEMO_AUTH=true
BETTER_AUTH_SECRET=<generated secret>
BETTER_AUTH_URL=http://127.0.0.1:4000
API_PORT=4000
```

#### 2. Start PostgreSQL and the API

Start Docker, then run:

```bash
docker compose up -d --wait postgres
pnpm --filter @lokale/db migrate
pnpm --filter @lokale/api seed:demo-users
pnpm --filter @lokale/api dev
```

If port `5432` is already in use, add `POSTGRES_PORT=55432` to `.env` and use `55432` in `DATABASE_URL`. Use the same port in `TEST_DATABASE_URL` if you also run the core integration suite. If you already have your own PostgreSQL instance, create a local development database and set `DATABASE_URL` to its connection string, then begin with the migration command.

Keep the API terminal running. When you finish, press `Ctrl+C` in that terminal and use `docker compose stop postgres` to stop the Compose database.

#### 3. Exercise the session in Swagger

Open [Swagger](http://127.0.0.1:4000/api/docs). Keep the same hostname throughout the test so the browser sends the session cookie. For each row, expand the endpoint, click **Try it out**, enter the JSON body if shown, and click **Execute**.

| Request | JSON body | Expected result |
|---|---|---|
| `GET /api/auth/demo/users` | — | `200` and a list of demo profiles, including Efe |
| `GET /api/me/session` | — | `200` with `null` in a fresh browser session |
| `POST /api/auth/demo/sign-in` | `{"userId":"efe"}` | `200` and Efe's profile. The browser stores the session cookie. |
| `GET /api/me/session` | — | `200` and the same session |
| `PATCH /api/me/session` | `{"roleOverride":"local"}` | `200` and `roleOverride: "local"` |
| `PATCH /api/me/session` | `{"currentCity":"izmir"}` | `200`, `currentCity: "izmir"`, and `roleOverride: null` |
| `POST /api/auth/sign-out` | — | `200` |
| `GET /api/me/session` | — | `200` with `null` again |

If Swagger has no demo endpoints, check `LOKALE_DEMO_AUTH` and `BETTER_AUTH_SECRET` in `.env`, then restart the API. Demo routes are available only outside production. Use separate browser profiles to test two accounts at once. Tabs in the same profile share the session cookie.

#### Try the web login

Keep PostgreSQL and the API running. Create `apps/web/.env.local` if it does not exist, then set the value below. Git ignores this file, so each developer creates their own. Restart the web app with `pnpm --filter @lokale/web dev` from the repository root.

```dotenv
NEXT_PUBLIC_DATA_SOURCE=http
```

Open [the demo login](http://127.0.0.1:3000/giris) and select Efe. The page shows the API session. Change the role override, then change the city to see it reset to **Automatic**. Reload to confirm that the session and city persist, then click **Sign out**.

HTTP mode currently covers sign-in and session settings. Use `NEXT_PUBLIC_DATA_SOURCE=mock` for the full question-and-answer demo. The Next.js development proxy forwards auth requests to `http://127.0.0.1:4000` by default. If your API runs at another origin, set `LOKALE_API_ORIGIN` in `apps/web/.env.local`.

#### Optional automated auth tests

Create a separate test database once with `docker compose exec -T postgres createdb -U lokale lokale_auth_test`. Run the auth suite with the test database URL in the same terminal.

```powershell
$env:AUTH_TEST_DATABASE_URL = 'postgres://lokale:lokale@127.0.0.1:5432/lokale_auth_test'
pnpm --filter @lokale/api test
```

```bash
AUTH_TEST_DATABASE_URL=postgres://lokale:lokale@127.0.0.1:5432/lokale_auth_test pnpm --filter @lokale/api test
```

Use your configured PostgreSQL port in that URL. The auth integration suite applies migrations and seeds its own profiles. The core integration suite uses the separate `TEST_DATABASE_URL` database.

### Submit a question in Swagger

Use the same PostgreSQL and API setup as demo sign-in. Sign in as Efe in [Swagger](http://127.0.0.1:4000/api/docs), then expand `POST /api/questions`, click **Try it out**, and submit:

```json
{
  "city": "istanbul",
  "district": "kadikoy",
  "text": "Where can I find an affordable dinner in Kadikoy?",
  "topic": "local_food",
  "budget": "low"
}
```

Expect `201` and a question with status `assigned` and the local's assignment. If no local is available, expect `open_pool` and `currentAssignment: null`. Then execute `GET /api/questions/mine`. Your new question should appear first.

With `REDIS_URL=` left blank, the local API saves questions, assignments, and notifications in PostgreSQL. Set `REDIS_URL=redis://localhost:6379` when running Redis for realtime messages and queued deadlines. Automatic reassignment also requires the worker.

### Answer an assigned question in Swagger

The demo gives locals three minutes by default. For a longer local test, add `LOKALE_REASSIGN_AFTER_MINUTES=10` to the root `.env` and restart the API. The setting applies to new assignments.

After submitting a question as Efe, copy `question.id` and `currentAssignment.localId` from the response. If the question went into the open pool, submit an Istanbul question when a local has capacity.

1. Execute `POST /api/auth/sign-out`, then sign in again through `POST /api/auth/demo/sign-in` using the assigned local's ID as `userId`.
2. Execute `GET /api/inbox`. Find Efe's question under `pending` and copy its `assignment.id`.
3. Execute `POST /api/answers` with the body below before the assignment deadline. Expect `201`. The inbox should move the question from `pending` to `answeredToday`.
4. Sign out and sign back in as Efe. Execute `GET /api/questions/{id}` with the question ID copied from the create response. Expect `question.status: "answered"` and an item with `type: "answer"`.

```json
{
  "assignmentId": "<assignment.id from the inbox>",
  "text": "Try the market near the pier.",
  "templateId": null,
  "archive": false
}
```

### Decline an assigned question in Swagger

Submit a new question and sign in as the assigned local. In `POST /api/assignments/{id}/decline`, use the `assignment.id` from `GET /api/inbox`. Expect `204` and check that the assignment is gone from your pending inbox.

Sign in again as the tourist who asked the question and run `GET /api/questions/{id}` with the question ID. The first assignment should show `declined`. Expect a new assignment if another local is eligible and the attempt limit allows it, or `open_pool` otherwise.

### Answer from the open pool in Swagger

With the default demo profiles, Efe is the only local registered in Ankara and can receive two assignments per day.

1. Sign in as Mert (`{"userId":"mert"}`). Use `POST /api/questions` with `"city":"ankara"` and `"district":null`. Repeat until the response shows `question.status: "open_pool"`. Copy that question's ID.
2. Sign out, then sign in as Efe (`{"userId":"efe"}`). Execute `GET /api/pool` to find the question and `GET /api/inbox` to check `capacity.used`.
3. Execute `POST /api/pool/{questionId}/answer` with the copied ID and `{"text":"Try the stalls near the market.","templateId":null,"archive":false}`. Expect `201`. The question leaves the pool and appears under `answeredToday` in the inbox. `capacity.used` stays the same.
4. Repeat the answer request to the same question. Expect `409 QUESTION_CLOSED`.

### Report and block a user in Swagger

Sign in as Efe. Execute `POST /api/reports` with the body below. Expect `204`. Sending the same report again gives `204` and keeps one report.

```json
{
  "targetType": "user",
  "targetId": "mert",
  "reason": "spam",
  "description": "Demo report."
}
```

Execute `POST /api/me/blocks` with `{"userId":"mert"}`, then check `GET /api/me/blocks` for Mert. Future matches and open-pool visibility respect the block in both directions. Execute `DELETE /api/me/blocks/{userId}` with `mert` to unblock him. Reporting and blocking are separate requests, so a failed block leaves the report recorded.

### Check notifications in Swagger

Submit a question as Efe and answer it as the assigned local using the steps above. Sign back in as Efe and execute `GET /api/notifications`. Find the `answer_received` entry for your question and confirm that `read` is `false`.

Copy the notification's `id` into `POST /api/notifications/read` as `{"ids":["<notification-id>"]}`. Expect `204`. Run the list again and check that the entry now has `read: true`. Send `{}` to mark all of your notifications as read.

### Update your settings in Swagger

Sign in as Mert and run `GET /api/me/session` to see your current preferences. In `PATCH /api/me/settings`, send `{"dailyLimit":1,"homeDistrict":"moda","interests":["local_food"]}`. Expect `200` with the updated user. Run `GET /api/inbox` to verify that `capacity.limit` is now `1`.

Send only the fields you want to change. Use `"homeDistrict": null` to clear the district and `"interests": []` to clear interests. Use the preferences from the first request to restore the demo account when you finish.

### Manage your answer archive in Swagger

Answer a question as a local, then run `GET /api/me/archive` while signed in as that local. Find your answer and copy its `answer.id`. The list includes both archived and unarchived answers.

Run `PATCH /api/answers/{id}` with the answer ID and `{"archived":true}`. Expect `204`, then refresh the list and check that `answer.archived` is `true`. Send `{"archived":false}` to remove the answer from the archive. Your answer stays in your list so you can add it back.

### Rate an answer in Swagger

After a local answers your question, sign in as the tourist who asked it. In `GET /api/questions/{id}`, find the answer and copy its `answer.id`. Run `POST /api/answers/{id}/rating` with the answer ID and `{"useful":true,"upToDate":null,"trustworthy":null}`.

Expect `200` with the saved rating and the updated `localScore`. Use `null` for any criterion you want to skip. A repeat submission returns `409 ALREADY_RATED`. The local receives an `answer_rated` notification when you mark the answer useful.

### Check local profiles and availability in Swagger

Sign in as Efe and run `GET /api/locals/{id}` with `mert` as the ID. The profile shows response time, response rate, Local Score, and up to three recent archived answers. A stat is `null` until there is enough data to calculate it.

Run `GET /api/locals/available` with `city=istanbul`. The list shows up to five locals with a recorded median response time and remaining capacity for today, fastest first. If you only seeded the demo profiles, answer an assigned question to create response history. A local appears once they have both a recorded response time and a free assignment slot.

### Discover archived answers in Swagger

Sign in and run `GET /api/questions/similar` with `city=istanbul` and Turkish question text. The API returns up to three matches from the archive. You can also filter by `topic`. If the database only has demo profiles, answer a matching question with `archive: true` first.

Run `GET /api/archive/popular` with `city=istanbul` and optional `topic` and `budget`. Each page contains up to eight answers ranked by useful votes. To get the next page, use the returned `nextCursor` as `cursor` with the same filters.

### Request a realtime token in Swagger

Set `REALTIME_TOKEN_SECRET` in the root `.env` to a signing key of at least 32 characters and restart the API. Sign in and execute `POST /api/realtime/token`. Expect `200` with `token` and `expiresAt` five minutes after issuance. The realtime service must use the same signing key. When no key is configured, the endpoint returns `503 REALTIME_UNAVAILABLE`.

## Komutlar
| Komut | Ne yapar |
|---|---|
| `pnpm dev` | Mevcut servisleri (web ve API) geliştirme modunda başlatır |
| `pnpm build` | Production build |
| `pnpm test` | Bütün paketlerin testleri |
| `pnpm lint` | ESLint (bağımlılık yönü kuralları dahil) |
| `pnpm typecheck` | TypeScript kontrolü |
| `pnpm --filter @lokale/web dev` | Yalnızca web'i çalıştırır |
| `pnpm --filter @lokale/api dev` | Yalnızca API'yi çalıştırır |
| `pnpm e2e` | Uçtan uca test (Playwright): gerçek arayüzde turist + lokal senaryosu, her sayfada erişilebilirlik ve kişisel bilgi kontrolü. Aşağıya bak. |

Bir PR'ı birleştirmeden önce `pnpm lint && pnpm typecheck && pnpm test` geçmeli.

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
