# Veri Tasarımı (SDD — Veri tasarımı bölümü)

**Proje** Lokale Sor · **Bölümü yazan** Fatih (arka uç) · **Tarih** 1 Aralık 2026

PostgreSQL kullanıcıları, oturumları, soruları, atama geçmişini, cevapları ve değerlendirmeleri saklar. Drizzle şeması tablo ve sütunları TypeScript üzerinden tanımlar. Sıralı SQL migration’ları da aynı şemayı geliştirme, test ve yayın ortamlarında oluşturur. Redis, süre işlerini ve anlık bildirim sinyallerini taşır. Avatar dosyası S3 uyumlu depoda, adresi ise `users.image` alanında tutulur. [Mimari tasarım](sdd-mimari.md) · [Drizzle şeması](../../packages/db/src/schema.ts)

## 1. Varlıklar ve ilişkiler

Aynı kullanıcı, bir soruda turist ve başka bir soruda lokal olabilir. İlişkiyi sorudaki `tourist_id` ve atama veya cevaptaki `local_id` alanları kurar. Uygulamada o anda seçili şehir ve rol tercihi oturumda tutulur.

```mermaid
erDiagram
    USERS ||--o{ QUESTIONS : "sorar"
    USERS ||--o{ ASSIGNMENTS : "atama alır"
    USERS ||--o{ ANSWERS : "yazar"
    USERS ||--o{ RATINGS : "değerlendirir"
    QUESTIONS ||--o{ ASSIGNMENTS : "atama denemeleri"
    QUESTIONS ||--o| ANSWERS : "kabul edilen cevap"
    QUESTIONS ||--o{ SYSTEM_MESSAGES : "otomatik mesajlar"
    ANSWERS ||--o{ RATINGS : "değerlendirmeler"
    ANSWERS ||--o{ ANSWER_EMBEDDINGS : "modele göre vektörler"
```

| Varlık | Saklanan veri |
|---|---|
| `users` | Profil, ev şehri ve semti, ilgi alanları, günlük limit ve tarihli atama sayacı. |
| `questions` | Soran kullanıcı, şehir, semt, konu, bütçe, metin, durum, deneme sayısı ve açık havuza giriş zamanı. |
| `assignments` | Soru, lokal, deneme numarası, atama zamanı, son tarih ve kapanış durumu. |
| `answers` | Lokalin cevabı, varsa şablon, arşiv durumu ve düzenleme zamanı. |
| `ratings` | Cevap ve değerlendiren kullanıcı, faydalılık, güncellik ve güvenilirlik seçimleri. Uygulama değerlendirmeyi soruyu soran kişinin yapmasına izin verir. |
| `system_messages` | Soruya atanma, yeniden atanma ve açık havuza geçiş gibi olayların ekranda görünen metni. |
| `answer_embeddings` | Cevap ve model başına arama vektörü. `content_hash` indekslenen içeriğin değişimini saptamak için kullanılır. |

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : "oturum açar"
    USERS ||--o{ ACCOUNTS : "kimlik hesabı"
    USERS ||--o{ NOTIFICATIONS : "bildirim alır"
    USERS o|--o{ NOTIFICATIONS : "bildirimi tetikler"
    QUESTIONS ||--o{ NOTIFICATIONS : "ilgili soru"
    USERS ||--o{ REPORTS : "şikâyet gönderir"
    USERS ||--o{ BLOCKS : "engeller"
    USERS ||--o{ BLOCKS : "engellenir"
    USERS ||--o{ IDEMPOTENCY_KEYS : "işlem anahtarı"
```

| Varlık | Saklanan veri |
|---|---|
| `sessions`, `accounts`, `verifications` | Better Auth oturumları, sağlayıcı hesapları ve doğrulama kayıtları. `verifications` doğrulanan değeri `identifier` ile bulur. |
| `notifications` | Alıcı, ilgili soru, bildirim metni ve okundu işareti. İnsan kaynaklı bildirimde aktör de saklanır. |
| `reports` | Şikâyetin göndereni, hedef türü, hedef kimliği, sebebi ve durumu. Çekirdek, `target_type` ve `target_id` çiftini birlikte doğrular. |
| `blocks` | Engelleyen ve engellenen kullanıcı çifti. Eşleştirme sorgusu ilişkiyi iki yönde de kontrol eder. |
| `idempotency_keys` | Kullanıcı ve istek anahtarı başına istek özeti ve daha önce kaydedilen sonuç. Worker 24 saati aşan kayıtları temizler. |

Diyagramlar yabancı anahtar ilişkilerini gösterir. `questions.current_assignment_id` alanı, sorunun güncel atamasına işaret eder ve iki tablo arasında döngüsel yabancı anahtar oluşmaması için çekirdek tarafından aynı transaction içinde yönetilir. Zaman sütunları `timestamptz` olarak saklanır ve HTTP yanıtında Unix zaman damgası (milisaniye) olarak iletilir. [Oturum şeması](../../packages/db/src/auth-schema.ts) · [Veri sözleşmesi](../memory/contracts.md)

## 2. Veri bütünlüğü ve eşzamanlılık

- **Atama:** `(question_id, attempt)` çifti benzersizdir. Kısmi benzersiz indeks her soru için en fazla bir `pending` atamaya izin verir. Çekirdek soru satırını kilitler ve seçilen lokalin günlük sayacını kapasite koşuluyla artırır. Atama ve sayaç aynı transaction’da kaydedilir.
- **Açık havuz:** `answers.question_id` benzersizdir. İki lokal aynı anda cevap gönderdiğinde veritabanında tek cevap kalır. İkinci istek, soru kapandı hatasını alır.
- **Değerlendirme ve engelleme:** `(answer_id, tourist_id)` aynı değerlendirenin ikinci kaydını engeller. `(blocker_id, blocked_id)` aynı engellemenin tekrarını engeller.
- **Güvenli tekrar:** İlgili yazma uçlarında istemci `Idempotency-Key` gönderir. Aynı kullanıcının aynı anahtar ve istekle tekrarı ilk sonucu alır. Anahtar farklı bir istek için kullanılırsa API `422` döner. Sonuç, işlemle aynı transaction’da kaydedilir.

[Atama çekirdeği](../../packages/core/src/assignments.ts) · [Açık havuz çekirdeği](../../packages/core/src/pool.ts) · [Tekrar güvenliği](../../packages/core/src/idempotency.ts)

## 3. İndeksler ve önceden hesaplanan veriler

| Erişim yolu | İndeks veya veri yapısı | Kullanımı |
|---|---|---|
| Şehirdeki lokal adayları | `users_home_city_idx`, `users_interests_gin` | Şehir filtresi ve ilgi alanı dizisi için indeksler. Eşleştirme şehir, engeller ve kapasiteyi süzer, adayları SQL’de ön sıralar. |
| Turistin soru geçmişi | `questions_tourist_idx` | Kullanıcı ve azalan oluşturulma zamanı. |
| Açık havuz | `questions_pool_idx` | Şehir ve havuza giriş zamanı. İndeks yalnızca açık havuzdaki soruları kapsar. |
| Süresi dolan atamalar | `assignments_pending_deadline_idx` | Worker taramasında yalnızca bekleyen atamaların son tarihleri. |
| Lokalin atama geçmişi | `assignments_local_assigned_idx` | Lokal ve atama zamanı. Günlük kapasite kontrolü tarihli sayaç üzerinden yürür. |
| Arşiv ve tam metin | `answers_local_idx`, `answers_archived_idx`, `questions_search_gin` | Lokal arşivi, arşivlenmiş cevaplar ve Türkçe sözlükle üretilen `search_vector` alanı. |
| Anlamsal arama | `answer_embeddings_bge_m3_hnsw` | pgvector ile varsayılan 1024 boyutlu modelin vektörlerinde kosinüs uzaklığına göre yakın komşu araması. |
| Bildirimler | `notifications_user_idx`, `notifications_unread_user_idx` | Alıcıya göre bildirimler tarih ve kimlik sırasıyla sayfalanır. Kısmi indeks yalnızca okunmamış kayıtları kapsar. |
| Lokal istatistikleri | `local_stats`, `local_stats_local_id_uq` | Son 30 günün medyan yanıt süresi ve 24 saatlik yanıt oranı. Eşleştirme medyanı buradan okur. Worker görünümü beş dakikada bir, okumalar sürerken yeniler. |

[Migration’lar](../../packages/db/drizzle) · [Lokal istatistikleri](../../packages/db/src/local-stats.ts) · [Yenileme görevi](../../packages/core/src/stats-refresh.ts) · [Arama tasarımı](rag.md)

## 4. HTTP veri sözleşmesi ve OpenAPI

Fastify, istek ve cevaplar için tanımlanan Zod şemalarından OpenAPI 3.1 belgesi üretir. API çalışırken Swagger UI `/api/docs/` altında, makine tarafından okunabilen JSON belge `/api/docs/json` altında açılır. İş uçlarının görünmesi için API’nin oturum yapılandırmasıyla başlatılması gerekir. Demo araçları geliştirmede demo girişi açıkken kaydedilir. [Kurulum ve Swagger denemesi](../setup.md) · [Fastify kurulumu](../../apps/api/src/server.ts)

| İşlem | HTTP isteği | Başarı yanıtı |
|---|---|---|
| Soru sor | `POST /api/questions` | `201` soru özeti ve varsa güncel atama |
| Sorunun akışını gör | `GET /api/questions/{id}` | `200` soru, atama geçmişi ve varsa cevap |
| Atanmış soruyu cevapla | `POST /api/answers` | `201` cevap |
| Açık havuzdan cevapla | `POST /api/pool/{questionId}/answer` | `201` kabul edilen cevap |
| Arşivde benzer cevapları bul | `GET /api/questions/similar` | `200` benzer cevaplar ve varsa yinelenen soru |
| Kaynaklı özet iste | `POST /api/answers/summary` | `200` kaynaklı özet veya `204` boş yanıt |

İş uçları aktörü oturum çerezinden belirler. API veri aktarım şemaları yalnızca ilgili ekranın alanlarını içerir ve kimlik doğrulama tablolarındaki e-posta ve belirteçler iş yanıtlarına taşınmaz. Uygulama hatalarında makine tarafından okunabilen `code` ve kullanıcıya gösterilebilen Türkçe `message` alanları döner. [REST sözleşmesi](../../packages/contracts/src/api.ts) · [Hata kodları](../../packages/contracts/src/errors.ts)
