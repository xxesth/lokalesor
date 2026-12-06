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
- **Anlamsal arama ve özet (isteğe bağlı, ADR-039):** `docker compose --profile ai up -d` Ollama'yı açar ve modelleri indirir (ilk seferde ~5 GB: `bge-m3` ve `gemma3:4b`). Özet benchmark'ı için hakem modeli ayrıca: `docker compose exec ollama ollama pull qwen2.5:7b`. `.env`'e `OLLAMA_URL=http://localhost:11434` ekle. Yoksa arama tam metin çalışır, özet gösterilmez.
- **NVIDIA ekran kartı varsa** özet ~7 kat hızlı (1-3 sn): `nvidia-container-toolkit` kur, `sudo nvidia-ctk runtime configure --runtime=docker && sudo systemctl restart docker`, sonra `docker compose -f docker-compose.yml -f docker-compose.gpu.yml --profile ai up -d`. Kart kullanılıyor mu: `docker compose exec ollama ollama ps` → `100% GPU`.
- **Birden fazla Ollama kopyası:** `docker compose -f docker-compose.yml -f docker-compose.ollama-scale.yml --profile ai up -d` ve `.env`'de `OLLAMA_URL=http://localhost:11434,http://localhost:11435`. api ve worker istekleri sırayla dağıtır, hata veren kopyayı atlar.
- **Postgres imajı değişti** (`pgvector/pgvector:pg17`): eski konteynerin varsa `docker compose up -d` yeni imajı çeker, veri korunur. Sonra `pnpm --filter @lokale/db migrate`.
- Makinende 5432, 6379 ya da 8333 doluysa: `POSTGRES_PORT=55432 REDIS_PORT=56379 S3_PORT=58333 docker compose up -d`. Sonra `.env` içindeki `DATABASE_URL`, `TEST_DATABASE_URL`, `REDIS_URL`, `S3_ENDPOINT` ve `AVATAR_PUBLIC_BASE_URL` portlarını da değiştir.
- `@lokale/core` testleri `TEST_DATABASE_URL`'deki veritabanını her çalıştırmada sıfırlar. Postgres açık değilse bu testler atlanır, yani docker'sız da `pnpm test` çalışır.
- Şemayı değiştirdiysen: `pnpm --filter @lokale/db generate` (yeni migration) → `migrate`.
- `pnpm dev` bütün servisleri açar: web (:3000), api (:4000), realtime (:4001), worker. `.env`'de `REDIS_URL` yoksa worker ve realtime uyarıp çıkar, web mock modunda çalışmaya devam eder.
- Tarayıcı sadece :3000'e gider: Next `/api/*` isteklerini api'ye, `/events`'i realtime'a yönlendirir (production'da aynı işi `Caddyfile` yapar).
- Tek servis: `pnpm --filter @lokale/worker dev`, `pnpm --filter @lokale/realtime dev`.

### Gerçek kayıt ve girişi yerelde dene

Demo hesaplarından ayrı bir veritabanı kullan. Postgres ve Redis açıksa aşağıdaki komutları depo kökünde çalıştır. `createdb` komutu bir defalık.

```powershell
docker compose up -d --wait postgres redis
docker compose --profile auth up -d mailpit
docker compose exec -T postgres createdb -U lokale lokale_accounts
```

Kökteki `.env` içinde aşağıdaki değerleri kullan. E-posta bağlantılarının web uygulamasını açması için `BETTER_AUTH_URL` tarayıcıdaki adresle aynı olmalı. Mevcut `BETTER_AUTH_SECRET` ve Redis ayarını kullanabilirsin.

```dotenv
DATABASE_URL=postgres://lokale:lokale@127.0.0.1:5432/lokale_accounts
BETTER_AUTH_URL=http://127.0.0.1:3000
AUTH_MAILPIT_URL=http://127.0.0.1:8025
LOKALE_DEMO_AUTH=false
```

`apps/web/.env.local` dosyasında `NEXT_PUBLIC_DATA_SOURCE=http` ve `NEXT_PUBLIC_DEMO_AUTH=false` ayarla. Ardından `pnpm --filter @lokale/db migrate` ve `pnpm dev` çalıştır.

1. [Giriş ekranında](http://127.0.0.1:3000/giris) **Hesap oluştur** seç. Ad, yaşadığın şehir, e-posta ve en az 8 karakterlik şifreyi gir. Semt, ilgi alanları ve günlük limit de kayıt sırasında ayarlanabilir.
2. [Yerel e-posta kutusunda](http://127.0.0.1:8025) doğrulama mesajını aç. Bağlantıyı izleyip **E-posta adresini doğrula** düğmesine bas. Ardından hesabınla giriş yap.
3. **Şifremi unuttum** ile aynı kutuya sıfırlama bağlantısı isteyebilirsin. Şifre değişince hesabın mevcut oturumları kapanır.

Üretimde `BETTER_AUTH_URL` sitenin HTTPS adresi olmalı. Sunucuya `RESEND_API_KEY` ve doğrulanmış gönderen adresi olarak `AUTH_EMAIL_FROM` ver. API'yi Caddy arkasındaki özel ağda çalıştır. Web derlemesi için `NEXT_PUBLIC_DATA_SOURCE=http` ayarla. Üretim e-posta gönderimini yayından önce kendi alan adınla dene.

### Demo girişini yerelde dene

Bu adımları kimlik doğrulama için gereken veritabanı geçişini içeren bir dalda, depo kökünden çalıştır. Node.js, pnpm ve PostgreSQL gerekir. Ekip varsayılan PostgreSQL kurulumu için Docker Compose kullanır. Bu denemede web uygulaması ve Redis isteğe bağlıdır.

#### 1. Paketleri kur ve API'yi yapılandır

`pnpm install --frozen-lockfile` çalıştır. PowerShell `pnpm` komutunu bulamıyorsa ve Corepack kuruluysa bu rehberdeki komutlarda `pnpm` yerine `corepack.cmd pnpm` kullan.

Depo kökünde `.env` yoksa `.env.example` dosyasından oluştur.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

```bash
[ -f .env ] || cp .env.example .env
```

Yerel bir imzalama anahtarı üret ve çıktıyı kopyala.

```text
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Bu değerleri kökteki `.env` dosyasına yaz ve anahtar için komutun çıktısını kullan.

```dotenv
DATABASE_URL=postgres://lokale:lokale@127.0.0.1:5432/lokale
REDIS_URL=
LOKALE_DEMO_AUTH=true
BETTER_AUTH_SECRET=<üretilen anahtar>
BETTER_AUTH_URL=http://127.0.0.1:4000
API_PORT=4000
```

#### 2. PostgreSQL'i ve API'yi başlat

Docker'ı başlat ve aşağıdaki komutları çalıştır.

```bash
docker compose up -d --wait postgres
pnpm --filter @lokale/db migrate
pnpm --filter @lokale/api seed:demo-users
pnpm --filter @lokale/api dev
```

`seed:demo-users` demo profilleriyle birlikte arşivi, açık havuzu ve lokal istatistiklerine temel olan geçmişi yükler. Komut mevcut demo kayıtlarını korur. `/dev` panelindeki sıfırlama aynı başlangıç verisini geri getirir. Her iki işlem de yalnızca demo hesaplarının bulunduğu veritabanında çalışır. Arşiv kartlarındaki örnek okuyucu oyları mock verisine özeldir. HTTP modunda faydalı oy sayısı PostgreSQL'deki değerlendirmelerden gelir.

`5432` portu kullanımdaysa `.env` dosyasına `POSTGRES_PORT=55432` ekle ve `DATABASE_URL` içinde `55432` kullan. Çekirdek entegrasyon testlerini de çalıştıracaksan `TEST_DATABASE_URL` içinde aynı portu kullan. Bilgisayarında zaten bir PostgreSQL sunucusu varsa yerel geliştirme veritabanı oluştur, bağlantı adresini `DATABASE_URL` olarak ayarla ve `migrate` komutundan başla.

API terminalini açık bırak. İşin bittiğinde bu terminalde `Ctrl+C` tuşlarına bas. Compose ile başlattığın veritabanını `docker compose stop postgres` komutuyla durdur.

#### 3. Oturumu Swagger'da dene

[Swagger'ı aç](http://127.0.0.1:4000/api/docs). Tarayıcının oturum çerezini göndermesi için deneme boyunca aynı adresi kullan. Her satır için uç noktayı aç, **Try it out** düğmesine tıkla, varsa JSON gövdesini gir ve **Execute** düğmesine tıkla.

| İstek | JSON gövdesi | Beklenen sonuç |
|---|---|---|
| `GET /api/auth/demo/users` | — | `200` ve Efe'nin de yer aldığı demo profil listesi |
| `GET /api/me/session` | — | `200` ve açık oturum yoksa `null` |
| `POST /api/auth/demo/sign-in` | `{"userId":"efe"}` | `200` ve Efe'nin profili. Tarayıcı oturum çerezini kaydeder. |
| `GET /api/me/session` | — | `200` ve aynı oturum |
| `PATCH /api/me/session` | `{"roleOverride":"local"}` | `200` ve `roleOverride: "local"` |
| `PATCH /api/me/session` | `{"currentCity":"izmir"}` | `200`, `currentCity: "izmir"` ve `roleOverride: null` |
| `POST /api/auth/sign-out` | — | `200` |
| `GET /api/me/session` | — | `200` ve tekrar `null` |

Swagger'da demo uçları görünmüyorsa `.env` dosyasındaki `LOKALE_DEMO_AUTH` ve `BETTER_AUTH_SECRET` değerlerini kontrol et, ardından API'yi yeniden başlat. Demo uçları yalnızca üretim dışındaki ortamlarda açılır. İki hesabı aynı anda denemek için ayrı tarayıcı profilleri kullan. Aynı profildeki sekmeler oturum çerezini paylaşır.

#### Web üzerinden girişi dene

PostgreSQL'i ve API'yi açık bırak. `apps/web/.env.local` dosyası yoksa oluştur ve aşağıdaki değeri ayarla. Git bu dosyayı izlemediği için her geliştirici kendi dosyasını oluşturur. Web uygulamasını depo kökünden `pnpm --filter @lokale/web dev` ile yeniden başlat.

```dotenv
NEXT_PUBLIC_DATA_SOURCE=http
```

[Demo girişini aç](http://127.0.0.1:3000/demo) ve Efe'yi seç. Ana sayfada bir soru oluştur. Atanan lokali ayrı bir tarayıcı profiliyle aç, gelen kutusundan soruyu cevapla ve Efe'nin penceresinde cevabı kontrol et. HTTP modunda tarayıcı oturum çerezini kullandığı için tek profildeki sekmeler aynı hesaba bağlıdır.

HTTP modunda sorular, cevaplar ve diğer işlemler PostgreSQL'e kaydedilir. Next.js geliştirme sunucusu API isteklerini varsayılan olarak `http://127.0.0.1:4000` adresine yönlendirir. API başka bir adresteyse `apps/web/.env.local` içinde `LOKALE_API_ORIGIN` değerini ayarla. Anlık bildirimler için Redis ve realtime servisini aç. Bağlantı kesilirse ekranlar düzenli aralıklarla veriyi yeniler.

#### HTTP modunda geliştirici panelini kullan

Yerel API'yi `LOKALE_DEMO_AUTH=true` ile başlat, bir demo hesabıyla giriş yap ve [geliştirici panelini aç](http://127.0.0.1:3000/dev). Panel, `GET /api/dev/state` üzerinden son atamaları gösterir. `POST /api/dev/config` atama süresini ayarlar, saati ileri alır veya zamanlayıcıyı çalıştırır. Saati ileri alma ve atama süresi ayarı Redis gerektirir. Zamanlayıcı çalıştırma PostgreSQL ile de kullanılabilir.

**Demoyu sıfırla** (`POST /api/dev/reset`) mevcut demo sorularını ve bunlara bağlı kayıtları, şikâyetleri, engelleri ve tekrar anahtarlarını siler. Hazır demo profilleri geri yüklenir. Yazma işlemleri yalnızca demo hesaplarının bulunduğu veritabanında çalışır. Üretimde geliştirici API uçları kapalıdır.

#### İsteğe bağlı otomatik oturum testleri

`docker compose exec -T postgres createdb -U lokale lokale_auth_test` ile bir defaya mahsus ayrı bir test veritabanı oluştur. Aynı terminalde test veritabanının bağlantı adresini kullanarak oturum testlerini çalıştır.

```powershell
$env:AUTH_TEST_DATABASE_URL = 'postgres://lokale:lokale@127.0.0.1:5432/lokale_auth_test'
pnpm --filter @lokale/api test
```

```bash
AUTH_TEST_DATABASE_URL=postgres://lokale:lokale@127.0.0.1:5432/lokale_auth_test pnpm --filter @lokale/api test
```

Bağlantı adresinde PostgreSQL için ayarladığın portu kullan. Oturum entegrasyon testleri veritabanı geçişlerini uygular ve kendi profillerini ekler. Çekirdek entegrasyon testleri `TEST_DATABASE_URL` ile belirtilen ayrı veritabanını kullanır.

### Swagger'da soru gönder

Demo girişi için kurduğun PostgreSQL ve API'yi kullan. [Swagger'da](http://127.0.0.1:4000/api/docs) Efe olarak giriş yap. `POST /api/questions` ucunu aç, **Try it out** düğmesine tıkla ve aşağıdaki gövdeyi gönder.

```json
{
  "city": "istanbul",
  "district": "kadikoy",
  "text": "Kadıköy'de uygun fiyatlı akşam yemeğini nerede yiyebilirim?",
  "topic": "local_food",
  "budget": "low"
}
```

`201` yanıtıyla birlikte sorunun `assigned` durumunu ve lokal atamasını görürsün. Uygun lokal yoksa soru `open_pool` durumunda döner ve `currentAssignment: null` olur. Ardından `GET /api/questions/mine` çalıştır. Yeni sorun listenin başında görünür.

`REDIS_URL=` boşken yerel API soruları, atamaları ve bildirimleri PostgreSQL'e kaydeder. Anlık mesajlar ve süre işlerini kuyruğa almak için Redis'i çalıştırırken `REDIS_URL=redis://localhost:6379` ayarını kullan. Otomatik yeniden atama için worker da çalışmalıdır.

### Swagger'da atanmış bir soruyu cevapla

Demoda lokallerin varsayılan cevap süresi üç dakikadır. Yerelde daha uzun süreyle denemek için kökteki `.env` dosyasına `LOKALE_REASSIGN_AFTER_MINUTES=10` ekle ve API'yi yeniden başlat. Ayar yeni atamalar için geçerlidir.

Efe olarak soru gönderdikten sonra yanıttaki `question.id` ve `currentAssignment.localId` değerlerini kopyala. Soru açık havuza düştüyse bir lokalin kapasitesi olduğunda İstanbul için yeni bir soru gönder.

1. `POST /api/auth/sign-out` ile çıkış yap. `POST /api/auth/demo/sign-in` isteğinde atanan lokalin kimliğini `userId` olarak kullanıp giriş yap.
2. `GET /api/inbox` çalıştır. Efe'nin sorusunu `pending` altında bul ve `assignment.id` değerini kopyala.
3. Atama süresi dolmadan `POST /api/answers` ile aşağıdaki gövdeyi gönder. `201` yanıtı gelir ve soru gelen kutusunda `pending` listesinden `answeredToday` listesine geçer.
4. Çıkış yapıp tekrar Efe olarak giriş yap. Soru oluşturma yanıtından kopyaladığın kimlikle `GET /api/questions/{id}` çalıştır. `question.status: "answered"` ve `type: "answer"` olan bir öğe görürsün.

```json
{
  "assignmentId": "<gelen kutusundaki assignment.id>",
  "text": "İskelenin yakınındaki çarşıya bakabilirsin.",
  "templateId": null,
  "archive": false
}
```

### Swagger'da atanmış bir soruyu reddet

Yeni bir soru gönder ve atanan lokal olarak giriş yap. `GET /api/inbox` yanıtındaki `assignment.id` değerini `POST /api/assignments/{id}/decline` isteğinde kullan. `204` yanıtını ve atamanın bekleyenler listesinden kalktığını kontrol et.

Soruyu soran turist olarak yeniden giriş yap ve soru kimliğiyle `GET /api/questions/{id}` çalıştır. İlk atama `declined` durumunda görünür. Başka bir uygun lokal varsa ve deneme sınırı dolmadıysa yeni atamayı görürsün. Aksi durumda soru `open_pool` durumuna geçer.

### Swagger'da açık havuzdan cevap ver

Varsayılan demo profillerinde Efe Ankara'da kayıtlı tek lokaldir ve günde iki atama alabilir.

1. Mert olarak giriş yap (`{"userId":"mert"}`). `POST /api/questions` isteğinde `"city":"ankara"` ve `"district":null` kullan. Yanıtta `question.status: "open_pool"` görene kadar tekrarla ve o sorunun kimliğini kopyala.
2. Çıkış yapıp Efe olarak giriş yap (`{"userId":"efe"}`). Soruyu bulmak için `GET /api/pool`, `capacity.used` değerini kontrol etmek için `GET /api/inbox` çalıştır.
3. Kopyaladığın kimlikle `POST /api/pool/{questionId}/answer` isteğini gönder. Gövde olarak `{"text":"Pazarın yanındaki tezgâhlara bakabilirsin.","templateId":null,"archive":false}` kullan. `201` yanıtı gelir. Soru havuzdan çıkar ve gelen kutusunda `answeredToday` altında görünür. `capacity.used` aynı kalır.
4. Aynı soruyu tekrar cevaplamayı dene. `409 QUESTION_CLOSED` yanıtı gelir.

### Swagger'da bir kullanıcıyı şikâyet et ve engelle

Efe olarak giriş yap. Aşağıdaki gövdeyle `POST /api/reports` isteğini gönder. `204` yanıtı gelir. Aynı şikâyeti tekrar gönderdiğinde yine `204` alırsın ve tek şikâyet kaydı kalır.

```json
{
  "targetType": "user",
  "targetId": "mert",
  "reason": "spam",
  "description": "Demo şikâyeti."
}
```

`POST /api/me/blocks` isteğini `{"userId":"mert"}` ile gönder ve `GET /api/me/blocks` listesinde Mert'i gör. Engel gelecekteki eşleşmeleri ve açık havuz görünürlüğünü iki yönde etkiler. Engeli kaldırmak için `DELETE /api/me/blocks/{userId}` isteğinde `mert` kullan. Şikâyet ve engelleme ayrı isteklerdir. Engelleme başarısız olursa şikâyet kaydı korunur.

### Swagger'da bildirimleri kontrol et

Yukarıdaki adımlarla Efe olarak soru gönder ve atanan lokal olarak cevapla. Tekrar Efe olarak giriş yap ve `GET /api/notifications` çalıştır. Soruna ait `answer_received` bildirimini bul ve `read` değerinin `false` olduğunu kontrol et.

`GET /api/notifications` varsayılan olarak son 20 bildirimi `items` içinde getirir. Eski bildirimler için `nextCursor` değerini `cursor` olarak gönder. `unreadCount` tüm okunmamış bildirimleri sayar.

Bildirimdeki `id` değerini `{"ids":["<bildirim kimliği>"]}` biçiminde `POST /api/notifications/read` isteğine ekle. `204` yanıtından sonra listeyi yeniden getir ve bildirimin `read: true` olduğunu kontrol et. Yüklenmemiş olanlar dahil tüm bildirimlerini okundu olarak işaretlemek için `{}` gönder.

### Swagger'da ayarlarını güncelle

Mert olarak giriş yap ve mevcut tercihlerini görmek için `GET /api/me/session` çalıştır. `PATCH /api/me/settings` isteğinde `{"dailyLimit":1,"homeDistrict":"moda","interests":["local_food"]}` gönder. `200` yanıtında güncel kullanıcıyı görürsün. `GET /api/inbox` ile `capacity.limit` değerinin `1` olduğunu doğrula.

Yalnızca değiştirmek istediğin alanları gönder. Adını ve kişi rengini denemek için `{"name":"Mert Demo","color":"deniz"}` gönder. Semti temizlemek için `"homeDistrict": null`, ilgi alanlarını temizlemek için `"interests": []` kullan. Deneme bitince ilk istekte gördüğün tercihleri tekrar göndererek demo hesabını eski ayarlarına döndür.

### Swagger'da cevap arşivini yönet

Lokal olarak bir soruyu cevapla, ardından aynı oturumla `GET /api/me/archive` çalıştır. Cevabını bul ve `answer.id` değerini kopyala. Listede hem arşivdeki hem de arşiv dışındaki cevapların yer alır.

Cevap kimliğiyle `PATCH /api/answers/{id}` çalıştır ve `{"archived":true}` gönder. `200` yanıtı güncellenen cevabı döndürür. Cevabı arşivden çıkarmak için `{"archived":false}` gönder. Cevabın listende kalır ve istediğinde yeniden arşive ekleyebilirsin.

Cevabın metnini değiştirmek için `{"text":"İskelenin yanındaki çarşıya bakabilirsin."}` gönder. Metin değiştiğinde `editedAt` güncellenir.

### Profil fotoğrafını yükle veya kaldır

Compose'daki S3 deposunu başlat ve kökteki `.env` dosyasında `S3_*` ile `AVATAR_PUBLIC_BASE_URL` değerlerinin ayarlı olduğunu kontrol et. Oturum çereziyle `POST /api/me/avatar` isteğini `multipart/form-data` olarak gönder. `file` alanına en fazla 1 MB boyutunda bir JPEG, PNG veya WebP fotoğrafı ekle. `200` yanıtındaki `avatarUrl` işlenmiş WebP görseline gider. Fotoğrafı kaldırmak için `DELETE /api/me/avatar` çalıştır ve `204` yanıtını kontrol et.

### Swagger'da bir cevabı değerlendir

Bir lokal soruyu cevapladıktan sonra soruyu soran turist olarak giriş yap. `GET /api/questions/{id}` yanıtında cevabı bul ve `answer.id` değerini kopyala. Cevap kimliğiyle `POST /api/answers/{id}/rating` çalıştır ve `{"useful":true,"upToDate":null,"trustworthy":null}` gönder.

`200` yanıtında kaydedilen değerlendirmeyi ve güncel `localScore` değerini görürsün. Boş bırakmak istediğin ölçüt için `null` kullan. Aynı cevabı tekrar değerlendirmeye çalışırsan `409 ALREADY_RATED` yanıtı gelir. Cevabı faydalı olarak işaretlediğinde lokal `answer_rated` bildirimi alır.

### Swagger'da lokal profilini ve müsait lokalleri gör

Efe olarak giriş yap ve `mert` kimliğiyle `GET /api/locals/{id}` çalıştır. Profilde yanıt süresi, yanıt oranı, Lokal Skor ve arşivdeki son üç cevaba kadar sonuç görürsün. Hesaplanamayan istatistikler `null` döner.

`city=istanbul` ile `GET /api/locals/available` çalıştır. Liste, medyan yanıt süresi hesaplanabilen ve günlük kapasitesi kalan en fazla beş lokali en hızlıdan başlayarak gösterir. Veritabanında yalnızca demo profilleri varsa yanıt geçmişi oluşturmak için atanmış bir soruyu cevapla.

### Swagger'da arşivdeki cevapları keşfet

Giriş yap ve `city=istanbul` ile Türkçe bir soru metni kullanarak `GET /api/questions/similar` çalıştır. API arşivden en fazla üç eşleşme getirir. `topic` ile konuya göre de filtreleyebilirsin. Veritabanında yalnızca demo profilleri varsa önce aramana uygun bir soruyu `archive: true` ile cevapla.

`city=istanbul` ile `GET /api/archive/popular` çalıştır. İstersen `topic` ve `budget` ile filtrele. Her sayfada faydalı oy sayısına göre sıralanmış en fazla sekiz cevap gelir. Sonraki sayfayı almak için aynı filtrelerle yanıtın `nextCursor` değerini `cursor` olarak gönder.

### Swagger'da anlık bağlantı belirteci al

Kökteki `.env` dosyasında `REALTIME_TOKEN_SECRET` için en az 32 karakterlik bir imzalama anahtarı ayarla ve API'yi yeniden başlat. Giriş yap ve `POST /api/realtime/token` çalıştır. `200` yanıtında `token` ile birlikte belirtecin beş dakika sonra sona ereceği zamanı `expiresAt` alanında görürsün. Anlık güncelleme servisi de aynı anahtarı kullanmalıdır. Anahtar ayarlanmamışsa `503 REALTIME_UNAVAILABLE` yanıtı gelir.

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
| `http-senaryo.spec.ts` | Gerçek API ile ayrı oturumlar, bağlantı koptuğunda aynı anahtarla tekrar, tek soru kaydı, cevap ve değerlendirme. Redis ve SSE açıksa süre dolması, yeniden atama ve açık havuz da denenir. |

```
pnpm e2e                                     # dev sunucusu açıksa onu kullanır, değilse başlatır
pnpm e2e --project=telefon                   # sadece telefon boyutu
E2E_BASE_URL=https://ornek.adres pnpm e2e    # yayındaki adrese karşı (deploy sonrası duman testi)
pnpm --filter @lokale/web exec playwright show-report   # hata olursa ekran görüntüsü + iz
```
- Tarayıcı: `/usr/bin/chromium` varsa o kullanılır (`E2E_CHROMIUM` ile değiştirilebilir). Yoksa bir kere `pnpm --filter @lokale/web exec playwright install chromium`. CI'da `--with-deps` ekle.
- Her test yeni bir tarayıcı bağlamıyla başlar; mock veri o yüzden her testte temiz seed'dir. Turist ve lokal aynı bağlamda iki sekmedir (veri ortak, oturum sekmeye özel).
- Deploy için öneri: önce `pnpm lint && pnpm typecheck && pnpm test`, yayına aldıktan sonra `E2E_BASE_URL=<adres> pnpm e2e`. Başarısız olursa geri al.

### Gerçek API ile Playwright testi

Yerel test kurulumu için ayrı bir PostgreSQL veritabanı kullan. HTTP modunda web uygulamasını ve `LOKALE_DEMO_AUTH=true` ile API'yi başlat. Önce veritabanı geçişlerini uygula ve `pnpm --filter @lokale/api seed:demo-users` çalıştır. Testler her senaryodan önce belirtilen sunucunun demo veritabanını sıfırlar.

```powershell
$env:E2E_HTTP = '1'
$env:E2E_BASE_URL = 'http://127.0.0.1:3000'
pnpm e2e
```

Redis, realtime ve worker da çalışıyorsa `$env:E2E_HTTP_REALTIME = '1'` ayarlayıp `pnpm e2e` komutunu tekrar çalıştır. Bu modda test gerçek SSE bağlantısı bekler ve demo saatini ileri alarak süre dolması ile açık havuza geçişi doğrular. Varsayılan `pnpm e2e` ve CI'daki mevcut test akışı mock senaryolarını çalıştırır.

## Ekran görüntüleri

Rapor ve sunum için uygulamanın güncel ekran görüntüleri tek betikle üretilir. Betik mock veriyle ana senaryoyu baştan sona oynatır: kayıt ve demo girişi, benzer cevaplar ve özet, yinelenen soru uyarısı, soru, lokal cevabı, değerlendirme, rota ekleme, profil (seviye ve rozetler), yeniden atama. Telefon (390 px) ve masaüstü (1440 px) için ayrı ayrı çeker.

```
pnpm --filter @lokale/web dev                                    # mock modunda, http://localhost:3000
pnpm --filter @lokale/web exec node scripts/ekran-goruntuleri.mjs
```

- Çıktı: `docs/screenshots/telefon/`, `docs/screenshots/masaustu/` ve liste `docs/screenshots/README.md`. Her çalıştırma eski görüntüleri siler.
- Telefonda ekran boyutunda, masaüstünde tam sayfa çeker.
- Başka adres için `BASE_URL`, başka Chromium için `E2E_CHROMIUM`.
- Bir adım başarısız olursa betik o görüntüyü atlar ve sonunda eksikleri listeler. Genelde sebep bir düğme metninin değişmesidir; betikteki metni güncelle.
- `docs/handoff/screenshots/` onaylı tasarımdır, bu betik ona dokunmaz.

## Sık karşılaşılan sorunlar
| Sorun | Çözüm |
|---|---|
| `tokens.css` ya da `globals.css` `@theme` değişti ama sınıf etkisiz | Tailwind teması sıcak yüklemede yenilenmiyor. Dev sunucusunu durdur, `apps/web/.next` klasörünü sil, yeniden başlat. |
| `PageProps` tip hatası | `pnpm typecheck` önce `next typegen` çalıştırır; tsc'yi doğrudan çalıştırma |
