# Mimari Tasarım (SDD — Mimari bölümü)

**Proje:** Lokale Sor · **Bölümü yazan:** Mali (mimari ve çekirdek) · **Tarih:** 1 Aralık 2026

Bu bölüm, Lokale Sor'un arka planda nasıl çalıştığını anlatır: sistem hangi parçalardan oluşuyor, parçalar birbiriyle nasıl haberleşiyor, bir soru sorulduğunda neler oluyor ve sistem büyüdüğünde ya da bir parçası çöktüğünde ne yapıyor. Her önemli kararın yanında neden o yolu seçtiğimizi ve neyi bilerek feda ettiğimizi yazdık. Teknik terimleri geçtikleri yerde kısaca açıkladık.

---

## 1. Mimari hedefler

Hocamızın beklentisi **ölçeklenebilir ve performans odaklı bir mimari**. Bunu ürünün ihtiyaçlarıyla birleştirince altı hedef çıktı:

| Hedef | Ne demek | Nasıl sağlandı (bölüm) |
|---|---|---|
| **Doğruluk** | Bir lokale günlük limitinden fazla soru gitmez, bir soru aynı anda iki kişide olmaz, bir sorunun tek cevabı olur, tekrarlanan istek işlemi ikinci kez yapmaz | Veritabanı kilitleri, benzersizlik kuralları, tekrar güvenliği (5) |
| **Hız** | Turist sorusunun lokale iletildiğini ve cevabın geldiğini sayfayı yenilemeden görür | Anlık bildirim servisi (4.3) |
| **Ölçeklenebilirlik** | Kullanıcı artınca makine ekleyerek büyüyebilmek | Durum tutmayan servisler (6) |
| **Dayanıklılık** | Bir parça çökerse sistem yanlış çalışmaz, en fazla yavaşlar | Doğruluk tek yerde (Postgres), yedek yollar (7) |
| **Paralel geliştirme** | Üç kişilik ekip birbirini beklemeden çalışabilsin | Sözleşme paketi ve sahte arka uç (3) |
| **Test edilebilirlik** | Zamanla ilgili kurallar (süre dolması) beklemeden test edilebilsin | Zaman dışarıdan verilir, kurallar saf kod (3) |

---

## 2. Genel yapı

Sistem dört ayrı servisten ve iki veri deposundan oluşur. Kullanıcının tarayıcısı tek bir adres görür. Bu adresin arkasındaki **Caddy** (ters vekil, yani gelen isteği ilgili servise yönlendiren kapı) isteği yoluna göre dağıtır.

```mermaid
flowchart LR
    T[Tarayıcı] -->|"/"| C{Caddy}
    C -->|"/"| W[web<br/>Next.js<br/>arayüz]
    C -->|"/api"| A[api<br/>Fastify<br/>istekler + oturum]
    C -->|"/events"| R[realtime<br/>Fastify<br/>anlık bildirim]
    A --> P[(Postgres<br/>tek doğru kaynak)]
    K[worker<br/>zamanlanmış işler] --> P
    A -->|yayın, iş kuyruğu| X[(Redis)]
    K -->|yayın| X
    X -->|iş kuyruğu| K
    X -->|abonelik| R
```

| Servis | Görevi | Durum tutar mı | Nasıl çoğaltılır |
|---|---|---|---|
| **web** | Sadece arayüz. Veriyi api'den ister. | Hayır | Kopya sayısı ya da CDN |
| **api** | İsteği doğrular, oturumu kontrol eder, iş kuralını çalıştırır, sonucu döner. | Hayır | Yatay: istediğin kadar kopya, Caddy dağıtır |
| **realtime** | Açık bağlantıları tutar, "şu soru değişti" sinyalini ilgili kullanıcılara iletir. | Sadece bellekte, açık bağlantılar | Yatay: her kopya kendi bağlantılarına bakar |
| **worker** | Süresi dolan atamaları sıradaki lokale geçirir. | Hayır | Birden fazla kopya güvenli (5.4) |
| **Postgres** | Bütün veri. Sistemin tek doğru kaynağı. | Evet | Dikey; okuma replikası; ileride şehre göre bölme (6.3) |
| **Redis** | Anlık sinyallerin dağıtımı ve zamanlı iş kuyruğu. Hızlandırıcıdır, doğruluk ona bağlı değildir. | Geçici | Yedekli kurulum önerisi (10) |

**Üç temel kural:**
1. **Servisler birbirini çağırmaz.** api, worker'a "şu işi yap" demez; işi Redis kuyruğuna bırakır. Böylece bir servis çökse diğerleri çalışmaya devam eder.
2. **Doğru bilgi tek yerde durur: Postgres.** Redis'teki her şey kaybolsa bile veri doğrudur, sadece bazı şeyler gecikir.
3. **Tarayıcı sadece api'ye ve realtime'a bağlanır.** Veritabanına ve Redis'e dışarıdan erişim yoktur.

**Neden tek parça (monolit) değil?** İlk tasarımımız tek bir Next.js uygulamasıydı. Ayrık yapıya geçtik, çünkü parçaların yükü çok farklı: realtime binlerce uzun süre açık kalan bağlantı tutar, api kısa istekler işler, worker zamanlı işler çalıştırır. Ayrı olunca her biri kendi ihtiyacına göre çoğaltılabiliyor ve biri çökünce diğerleri ayakta kalıyor. Bedeli: kurulum ve hata ayıklama biraz daha zor (ADR-016).

---

## 3. Kod organizasyonu

Bütün servisler ve ortak kod tek bir depoda (monorepo) durur. Ortak kod paketlere ayrılmıştır ve paketler arasında **bağımlılık yönü sabittir**: ok yönünün tersine import yasaktır. Bu kural otomatik kontrol (ESLint) ile her değişiklikte denetlenir.

```mermaid
flowchart RL
    D[domain<br/>saf iş kuralları] --> CT[contracts<br/>tipler, şemalar]
    DB[db<br/>tablolar] --> CT
    CO[core<br/>transaction'lar] --> D
    CO --> DB
    API[api] --> CO
    WK[worker] --> CO
    RT[realtime] --> CT
    WEB[web] --> D
```

| Paket | İçinde ne var | Neden ayrı |
|---|---|---|
| **contracts** | Veri tipleri, istek doğrulama şemaları, uç nokta adresleri, hata kodları | Ön yüz ile arka ucun ortak dili. Bir taraf değişirse diğeri derlenirken hatayı görür. Değişiklik sadece mimari sorumlusunun onayıyla yapılır. |
| **domain** | Eşleştirme, süre hesabı, otomatik mesaj metinleri, istatistik | Saf kod: veritabanı, ağ ya da saat yok. "Şimdi" parametre olarak verilir, bu yüzden "30 dakika sonra ne olur" milisaniyede test edilir. |
| **db** | Tablo tanımları ve veritabanı geçişleri (migration) | Şema tek yerde |
| **core** | Transaction'lar, kilitler, yayın ve kuyruk | api ve worker aynı yeniden atama mantığını kullanır; kod iki yerde yazılmaz (ADR-026) |

**İş kuralları arayüzde değil.** Bir lokalin sıradaki aday olup olmadığı, sürenin ne zaman dolacağı, turiste gösterilen otomatik mesajın metni `domain` paketinde yazılır. Arayüz sadece gösterir. Kural değişince tek yerde değişir.

**Sözleşme ve sahte arka uç (paralel geliştirme).** Arayüz veriye tek bir arayüz (Repository) üzerinden ulaşır. Bu arayüzün iki uygulaması var:
- **Mock:** tarayıcının içinde çalışan sahte arka uç. Proje başında bir günde bütün senaryoyu, yeniden atama dahil, gösterilebilir hâle getirdik. Ön yüz geliştiricisi arka ucu beklemeden çalıştı.
- **Http:** gerçek api'ye giden uygulama.

Arayüz hangisinin kullanıldığını bilmez. Mock "hile yapmaz": gerçek arka uç gibi hata fırlatır, ID ve zamanı kendisi üretir. Bu sayede gerçek arka uca geçişte arayüz kodu değişmez (ADR-002, ADR-003).

---

## 4. Temel akışlar

### 4.1 Soru sorma ve atama

```mermaid
sequenceDiagram
    participant T as Turist
    participant A as api
    participant P as Postgres
    participant X as Redis
    participant W as worker
    participant R as realtime
    participant L as Lokal
    T->>A: POST /api/questions
    A->>P: transaction başlat
    A->>P: soruyu yaz
    A->>P: şehirdeki adayları oku
    Note over A: domain: adayları sırala<br/>(konu, semt, yanıt hızı)
    A->>P: ilk uygun adayı kilitle,<br/>kapasitesini kilit altında say
    A->>P: atama + otomatik mesaj + bildirimler
    A->>P: commit
    A->>X: süre işi (T dakika sonra)
    A->>X: "değişti" sinyali (soru, lokalin gelen kutusu)
    A-->>T: 201 (soru Mert'e iletildi)
    X-->>R: sinyal
    R-->>L: gelen kutun değişti
    L->>A: gelen kutusunu yeniden iste
```

- **Eşleştirme kuralı** (brief 2.2): aynı şehir → konu uyumu → semt uyumu → bugün kapasitesi olan → en kısa geçmiş yanıt süresi. Puan = 3 × konu + 2 × semt + 1 × hız. Ağırlıklar ayar dosyasında, kesin değerler ekipten bekleniyor.
- **Yan etkiler commit'ten sonra.** Sinyal ve süre işi ancak veri kalıcı olarak yazıldıktan sonra gönderilir. Transaction geri alınırsa hiçbiri gitmez. Böylece "bildirim geldi ama soru yok" durumu oluşmaz. Bu kural kodla zorlanır: yazma işleri sadece `withTx` içinde yapılabilir, sinyal ve iş istekleri orada toplanıp commit'ten sonra gönderilir (ADR-029).

### 4.2 Süre dolunca yeniden atama ve açık havuz

Lokale bir süre (`T`) tanınır: gerçekte 30 dakika, demoda 3 dakika. Lokal bu sürede cevaplamazsa ya da "Bilmiyorum, sıradakine geçsin" derse soru sıradaki lokale geçer. Üç deneme dolarsa soru şehrin **açık havuzuna** düşer; o şehrin bütün lokalleri görür, ilk cevaplayan alır.

```mermaid
flowchart TD
    S[Atama oluştu] --> Q{Ne oldu?}
    Q -->|Lokal cevapladı| C[Soru cevaplandı]
    Q -->|Süre doldu<br/>worker| N[Atamayı kapat]
    Q -->|"Bilmiyorum" dedi<br/>api| N
    N --> M{Deneme sayısı < 3<br/>ve uygun aday var?}
    M -->|Evet| S
    M -->|Hayır| H[Açık havuz:<br/>ilk cevaplayan alır]
```

Süre dolmasını yakalamanın iki yolu var:
1. **Tam zamanında:** Atama oluşunca Redis'teki kuyruğa "T dakika sonra çalış" diye bir iş bırakılır. worker işi zamanı gelince alır.
2. **Yedek tarama:** worker 15 saniyede bir veritabanında süresi geçmiş atama var mı diye bakar. Redis kesilirse ya da bir iş kaybolursa soru en fazla 15 saniye gecikir.

Üç tetikleyici (süre işi, yedek tarama, "Bilmiyorum") aynı fonksiyonu çağırır. Fonksiyon atamayı kilitler ve hâlâ bekliyorsa kapatır, değilse hiçbir şey yapmaz. Aynı atama için iki tetikleyici aynı anda gelse bile soru bir kez yeniden atanır.

### 4.3 Anlık güncelleme

Turist sorusunun ilerleyişini sayfayı yenilemeden görür. Bunun için **SSE** (Server-Sent Events: sunucunun açık bir bağlantı üzerinden tarayıcıya mesaj göndermesi) kullanılır.

- **Olaylar veri taşımaz, sadece sinyal taşır:** "question:42 değişti". Tarayıcı sinyali alınca ilgili veriyi api'den yeniden ister. Böylece yetki kontrolü tek yerde, api'de yapılır; sinyal sızsa bile içinde bilgi yoktur.
- **Bağlantı izni:** Tarayıcı api'den 5 dakika geçerli, imzalı bir giriş kartı (token) alır, realtime'a onunla bağlanır. realtime kartı veritabanına sormadan, sadece imzasından doğrular. Bu yüzden realtime veritabanına hiç yük bindirmez. Kişinin gelen kutusu ve bildirim kanalı sadece kendisine açıktır.
- **Tek bağlantı:** Bir sekme, dinlediği bütün kanalları tek bir bağlantıdan alır.
- **Kopma:** Bağlantı koparsa tarayıcı yeni kart alıp artan aralıklarla yeniden bağlanır. Bağlanınca arada kaçmış olabilecek değişiklikler için ekranını tazeler. Bağlanamadığı sürece 15 saniyede bir kendiliğinden tazeler.

**Neden WebSocket değil?** Bizde iletişim tek yönlü: sunucu haber verir, tarayıcı yazmayı zaten normal isteklerle yapar. SSE bunun için yeterli, düz HTTP üzerinden çalışır, ara katmanlardan kolay geçer ve yeniden bağlanma tarayıcıda hazırdır (ADR-006, ADR-019).

### 4.4 Benzer cevaplar ve otomatik özet (RAG)
Aynı sorular tekrar tekrar sorulur. Arşivde bu soruya verilmiş bir insan cevabı varsa onu hemen göstermek turiste zaman kazandırır, lokallerin yükünü de azaltır.
- **Anlamsal arama:** Turist yazarken soru bir anlam vektörüne çevrilir ve arşivdeki sorularla karşılaştırılır. Böylece kelimeler farklı olsa da aynı anlamdaki soru bulunur.
  - Listede en çok 3 benzer insan cevabı gösterilir.
  - Neredeyse aynı soru zaten cevaplanmışsa göndermeden önce "Bu soru daha önce soruldu" uyarısı çıkar.
- **Otomatik özet:** Listenin altında, listedeki insan cevaplarını toplayan en çok 3 cümle yer alır. Her cümle hangi cevaptan geldiğini gösterir. Kaynağa bağlanamayan cümle atılır; kaynaklar soruyla ilgili değilse özet gösterilmez. Özet yeni bilgi üretmez, soruyu kendisi cevaplamaz.
- **Yerel model:** Dil modeli kendi sunucumuzda çalışır (Ollama). Hiçbir metin dışarı gitmez, ücret yoktur. Model bir arayüzün arkasında olduğu için değiştirilebilir.
- **Ölçerek seçtik:** Kendi hazırladığımız Türkçe veri setinde anlamsal arama, ilk sonucun doğru olma oranını tam metin aramasındaki %49'dan %98'e çıkardı. Kelime ve anlam aramasını birleştiren hibrit yöntem bizim verimizde daha kötü sonuç verdi, kullanmadık. Ayrıntı ve literatür: `docs/rapor/rag.md`.
- **Dayanıklılık:** Dil modeli çalışmıyorsa arama tam metne düşer ve özet gösterilmez; sistemin geri kalanı etkilenmez.
- **Ölçek:**
  - Sorgu vektörleri ve özetler Redis'te önbellekleniyor.
  - Özet üretimi api kopyası başına sınırlı; fazla istek beklemeden "özet yok" alıyor, liste etkilenmiyor.
  - Ollama birden fazla kopyaya dağıtılabiliyor.
  - Yük testinde önbellek dolu olduğunda arama p95'i 21 ms ölçüldü (2026-12-06 tekrar koşusu); hata çıkmadı.

---

## 5. Doğruluk: aynı anda gelen istekler

Gerçek kullanımda aynı anda çok sayıda soru sorulur, aynı lokal birden fazla soruya aday olur. Doğruluğu uygulama koduna değil **veritabanının garantilerine** dayandırdık, çünkü api'nin birden fazla kopyası birbirinden habersiz çalışır.

### 5.1 Kapasite yarışı
Bir lokalin günlük limiti 2 ve bugün 1 soru almışsa, aynı anda gelen iki sorunun ikisi birden ona gitmemeli.
- Sıralanan adaylar **tek tek kilitlenir**. Kilitli aday beklenmez, sıradakine geçilir (`FOR UPDATE SKIP LOCKED`). Böylece şehrin bütün lokalleri kilitlenmez, istekler birbirini beklemez.
- Kilit alındıktan sonra lokalin bugünkü atama sayısı **ayrı bir sorguyla yeniden sayılır**. Limit dolmuşsa sıradaki adaya geçilir.

**Yük testinde bulunan hata.** İlk sürümde sayım, kilitle aynı sorgunun içindeydi ve "şimdiye kadarki" atamalarla sınırlıydı. Tek api kopyasında sorun görünmedi, ama 2 ve 4 kopyayla yaptığımız yük testinde 44-60 lokal limitini aştı. İki sebep vardı. Birincisi, Postgres bir sorgunun okuyacağı verinin görüntüsünü sorgu başlarken alır; kilidi az önce bırakan transaction'ın eklediği atama bu görüntüde yoktu. İkincisi, "şimdi" transaction başında alındığı için, sonradan başlayıp önce biten transaction'ın ataması "gelecekte" kalıyordu. Sayımı kilitten sonra ayrı bir sorguya taşıdık ve üst sınırı kaldırdık. Hatayı tekrar üreten bir test yazdık: 8 ayrı bağlantı havuzu (8 api kopyası gibi), farklı saatler, 400 eşzamanlı soru. Eski kodda her seferinde başarısız, yenisinde başarılı. Ayrıntı: `docs/rapor/yuk-testi.md`.

### 5.2 Veritabanının garanti ettiği kurallar
| Kural | Nasıl |
|---|---|
| Bir soru aynı anda tek lokalde bekler | `assignments` üzerinde, sadece bekleyen atamalara uygulanan benzersizlik kuralı (kısmi benzersiz index) |
| Bir sorunun tek cevabı olur (açık havuzda "ilk cevaplayan alır") | `answers(question_id)` benzersiz. Geç kalan "Bu soru cevaplandı" hatası alır. |
| Bir turist bir cevabı bir kez değerlendirir | `ratings(answer_id, tourist_id)` benzersiz |

### 5.3 Engelleme iki yönlüdür
A, B'yi engellerse ikisi birbirine hiç eşleşmez ve havuzda birbirinin sorularını görmez. Tek yönlü engel, engellenen kişinin karşı tarafa ulaşmasına izin verirdi (ADR-028).

### 5.4 Birden fazla worker
worker'ın birden fazla kopyası aynı anda süresi dolan atamaları işleyebilir. Her atama kilitlenerek işlendiği ve kilitli olan atlandığı için aynı atama iki kez yeniden atanmaz. Bu durum için de bir test var: aynı atama için iki süre işi ve bir tarama aynı anda çalışıyor, soru yalnızca bir kez sıradakine geçiyor.

### 5.5 Tekrar güvenliği (idempotency)
Aynı işlem birden fazla kez gelebilir: kullanıcı düğmeye iki kez basar, mobil ağ cevabı yolda kaybeder ve tarayıcı tekrar dener, bir kuyruk işi iki kez çalışır, bir anlık bildirim iki kez ulaşır. Her durumda sonuç tek seferdeki gibi olmalı. Sistemin her katmanında bunu sağladık:

| Nerede | Tekrar gelirse | Nasıl |
|---|---|---|
| Kullanıcı isteği (soru sor, cevapla, değerlendir…) | İşlem yeniden yapılmaz, ilk cevap döner | `Idempotency-Key` (aşağıda) |
| Süre işi, yedek tarama, "Bilmiyorum" | Soru bir kez yeniden atanır | Atama kilitlenir; hâlâ bekliyorsa kapatılır, değilse hiçbir şey yapılmaz |
| Aynı süre işinin kuyruğa ikinci kez eklenmesi | Tek iş kalır | İş kimliği = atama kimliği |
| Açık havuzda iki lokal aynı anda cevaplar | İlki kazanır, ikincisi "cevaplandı" hatası alır | Soru başına tek cevap (benzersizlik kuralı) |
| Engelle, okundu işaretle | Sonuç değişmez | İşlemin kendisi tekrar güvenli |
| Anlık bildirim iki kez ulaşır | Ekran aynı kalır | Olay veri taşımaz; istemci veriyi yeniden okur |

**Kullanıcı istekleri için `Idempotency-Key`.** Tarayıcı her yeni işlem için rastgele bir anahtar üretir ve istekle birlikte gönderir; tekrar denerken aynı anahtarı kullanır. Sunucu anahtarı ve işlemin sonucunu, işlemin kendisiyle **aynı veritabanı transaction'ında** kaydeder. Bu yüzden ya ikisi birden kalıcı olur ya hiçbiri: "soru açıldı ama anahtar kaydedilmedi" diye bir ara durum oluşamaz. Aynı anahtar tekrar gelince işlem yapılmaz, saklanan cevap döner. Aynı anahtarla aynı anda gelen iki istekte ikincisi veritabanının kilidinde ilkini bekler ve onun sonucunu alır. Aynı anahtar başka bir istekle kullanılırsa sunucu reddeder. Anahtarlar 24 saat saklanır (ADR-038).

Testlerle gösterdik: aynı anahtarla 8 eşzamanlı istek tek soru açar ve sekizi de aynı cevabı alır; işlem yarıda hata verirse anahtar da geri alınır ve tekrar deneme soruyu açar.

---

## 6. Ölçeklenebilirlik ve performans

### 6.1 Yatay büyüme
api, realtime ve worker kendi içinde kalıcı durum tutmaz. Oturumlar Postgres'te, sinyaller Redis'te. Bu yüzden bir servisin yükü artınca yeni kopya açılır, Caddy yükü dağıtır:
- api kopyaları sırayla istek alır. Sağlık kontrolünden geçemeyen kopya atlanır.
- realtime'da uzun süreli bağlantılar en az bağlantısı olan kopyaya gider. Her kopya Redis'teki bütün sinyalleri alır ve sadece kendi bağlantılarına iletir.

### 6.2 Performans için alınan önlemler
| Konu | Önlem |
|---|---|
| Eşleştirme | Aday arama için şehir ve konu üzerinde index'ler; kilitler aday başına (5.1) |
| Süre takibi | Sürekli tarama yerine tam zamanında iş. Yedek tarama sadece bekleyen atamaları kapsayan küçük bir index kullanır. |
| Anlık bildirim | Olay veri taşımaz; token doğrulaması veritabanına gitmez; yavaş istemcinin bağlantısı kapatılır, böylece sunucu belleği şişmez |
| Benzer cevap arama | Postgres'in Türkçe tam metin araması |
| Listeler | Sayfa sayfa getirme |
| Tarayıcı önbelleği | Veri tarayıcıda önbellekte tutulur; sinyal gelince sadece ilgili veri yeniden çekilir, sayfanın tamamı değil |

### 6.3 Büyüme planı (sonraki adımlar)
- **Okuma replikası:** profil ve arşiv gibi okumalar ikinci bir Postgres kopyasından yapılır.
- **Şehre göre bölme (sharding):** Sorular şehir dışına çıkmıyor; İstanbul'daki soru sadece İstanbul'daki lokallere gidiyor. Bu yüzden şehir doğal bir bölme anahtarı: ileride her şehir grubu ayrı veritabanında tutulabilir.
- **realtime'ın daha hızlı bir dile taşınması:** Gerekirse sadece bu servis yeniden yazılabilir; diğerleri etkilenmez. Şu an gerek yok (8).

---

## 7. Dayanıklılık: bir parça çökerse

Hedefimiz "bir parça çökerse sistem yanlış çalışmasın, en fazla yavaşlasın". Bunu sağlayan, doğruluğun tek yerde (Postgres) durması ve Redis'in yalnızca hızlandırıcı olması (ADR-037).

| Çöken | Ne olur | Ne telafi eder |
|---|---|---|
| **Redis** | Anlık güncelleme ve tam zamanında süre işi durur. İstekler Redis'i beklemez. | worker'ın yedek taraması (≤ 15 sn), tarayıcının tazelemesi (15 sn) |
| **realtime** | Anlık güncelleme durur | Tarayıcı 15 sn'de bir tazeler; realtime dönünce yeniden bağlanır |
| **worker** | Yeniden atama durur | Başka bir worker kopyası |
| **Bir api ya da realtime kopyası** | Caddy o kopyayı atlar | Diğer kopyalar |
| **Postgres** | Sistem durur | Yedekli Postgres (10) |

**Redis kesintisinde isteklerin beklememesi.** Redis yanıt vermezse yayın ve kuyruk istekleri en fazla 1,5 saniye beklenir. Bir hata olunca 5 saniye boyunca Redis hiç denenmez (devre kesici). Bunu gerçek Redis'i kapatarak ve dondurarak denedik:

| Durum | Soru sorma süresi | Soru sıradaki lokale geçti mi |
|---|---|---|
| Redis sağlam | 9-59 ms | Evet, tam zamanında |
| Redis kapalı | 5-43 ms | Evet, yedek taramayla birkaç saniyede |
| Redis bağlıyken donuyor | İlk istek 1 sn, sonrakiler 5-11 ms | Evet, yedek taramayla birkaç saniyede |

Bu denemede bir hata da bulduk: Redis'in toplu komut gönderme özelliği zaman aşımını hata olarak bildirmiyor, sonuç listesinin içine koyuyordu. Kod bunu başarı sanıyor ve her istek 1 saniye bekliyordu. Düzeltildi.

---

## 8. Yük testi özeti

Ayrıntılar ve yöntem: `docs/rapor/yuk-testi.md`. Bütün testler tek bir dizüstü bilgisayarda (12 çekirdek, 13 GB bellek) yapıldı; yük üreten araç, veritabanı ve servisler aynı makinede yarıştı. Gerçek sunucuda sayılar daha yüksek olur.

| Test | Sonuç |
|---|---|
| Soru sorma, 1 / 4 api kopyası (Caddy arkasında), iyileştirmeden önce | Saniyede 67,6 / 128,5 soru, hata %0, kapasite ihlali 0 |
| Aynısı, eşleştirme iyileştirmesinden sonra | Saniyede 127,6 / 272,9 soru (1,9× / 2,1×), hata %0, kapasite ihlali 0 |
| Yük kapasitenin altındayken soru sorma süresi | Ortanca 28 ms, %95'i 36 ms altında |
| Anlık bildirim, 1000 bağlantı (tek realtime) | 20.000 olayın %100'ü ulaştı, %99'u 30 ms içinde |
| Anlık bildirim, 5000 bağlantı (tek realtime) | 100.000 olayın %100'ü ulaştı, %99'u 114 ms içinde, 172 MB bellek |

**Darboğaz ve iyileştirme.** İlk ölçümde 1-2 kopyada sınır api'nin işlemcisi, 4 kopyada Postgres'ti. Sebep ikisinde de aynıydı: her soruda şehirdeki bütün lokaller okunuyor ve her biri için medyan yanıt süresi ile bugünkü atama sayısı yeniden hesaplanıyordu. Üç değişiklik yaptık:
- Medyan süre, 5 dakikada bir yenilenen hazır bir tablodan (materialized view) okunuyor.
- Günlük atama sayısı lokalin kendi satırında bir sayaçta tutuluyor.
- Uygun olmayan lokaller daha veritabanında eleniyor, en uygun 50 aday ön sıralanıyor.

Kesin sıralama kuralı değişmedi, yine `domain`'de; veritabanının aynı sırayı verdiği testle güvence altında. Sonuç: aynı makinede saniyede işlenen soru sayısı 1 kopyada 1,9, 4 kopyada 2,1 katına çıktı. Aynı yükte gecikme 2,4 saniyeden 17 milisaniyeye indi. Her soruda okunan veri artık şehirdeki lokal sayısından bağımsız.

---

## 9. Önemli kararlar ve gerekçeleri

Bütün kararlar gerekçeleriyle `docs/memory/decisions.md` dosyasında (ADR: mimari karar kaydı) tutuluyor. Mimariyi belirleyenler:

| Karar | Değerlendirilen alternatif | Neden bu |
|---|---|---|
| Dört ayrı servis (ADR-016) | Tek Next.js uygulaması | Parçaların yükü farklı; ayrı ölçeklenir, biri çökünce diğerleri ayakta kalır |
| Kendi Postgres'imiz (ADR-004, 005) | Supabase | Supabase'in kendi sunucumuzda çalışan sürümü ~10 konteyner ve 2-4 GB bellek istiyor; ölçek açısından düz Postgres'ten farkı yok, kontrol bizde kalıyor |
| İş kuralları kodda, veritabanında değil (ADR-010) | Veritabanı içinde saklı yordamlar | Kurallar test edilebilir, okunabilir ve tek dilde kalır |
| SSE + Redis + kısa ömürlü token (ADR-006, 019) | WebSocket; her istekte veritabanından oturum kontrolü | İletişim tek yönlü; token doğrulaması veritabanına yük bindirmez |
| Zamanlı iş kuyruğu + yedek tarama (ADR-020, 037) | Sadece periyodik tarama | İş tam zamanında çalışır; tarama yalnızca kesinti ve kayıp için |
| Redis hızlandırıcı, doğruluk Postgres'te (ADR-037) | Redis'i zorunlu kılmak | Redis tek hata noktası olmaz; kesintide sistem yavaşlar ama yanlış çalışmaz |
| Arka uç dili TypeScript (ADR-025) | Rust | Tipler ve kurallar ön yüzle ortak; bu ölçekte darboğaz veritabanı. Gerekirse sadece realtime taşınır. |
| REST + otomatik API dokümanı (ADR-018) | tRPC, NestJS | tRPC ön yüze sıkı bağlanıyor, NestJS bu iş için ağır |
| Otomatik mesajlar kural tabanlı (ADR-012) | Dil modeli (LLM) | Brief gereği: cevaplar insandan gelir, sistem mesajları öngörülebilir olmalı |
| Avatarlar S3 uyumlu depoda (ADR-034) | api'nin kendi diski | Diske yazmak birden fazla api kopyasında çalışmaz; depo api'yi durumsuz bırakır |
| Önce sahte arka uç (ADR-002, 003) | Arka ucu beklemek | Ekip ilk günden paralel çalıştı; geçişte arayüz değişmez |
| Anlamsal arama + kaynaklı özet, yerel model (ADR-039) | Tam metin araması; bulut dil modeli API'si; cevabı modele yazdırmak | Ölçümde açık fark; veri dışarı çıkmaz; insan cevabı vaadi korunur |
| Tekrar güvenliği: anahtar ve sonuç işle aynı transaction'da (ADR-038) | Ayrı "işleniyor/bitti" kayıtları (Stripe tarzı) | Çökme anında yarım kalmış kayıt olmaz; eşzamanlı tekrarı veritabanı kilidi çözer |

---

## 10. Yayına alma ve öneriler

**Bugünkü kurulum:**
- **Geliştirme:** Postgres, Redis ve S3 deposu Docker'da çalışır. Servisler tek komutla (`pnpm dev`) açılır, Next.js istekleri ilgili servise yönlendirir.
- **Yayın:** Caddy tek adres verir, HTTPS sertifikasını kendisi alır ve yükü kopyalara dağıtır (`Caddyfile`).
- **Sürekli entegrasyon:** Her değişiklikte otomatik olarak kod denetimi, tip kontrolü ve testler çalışır (GitHub Actions). Arka uç testleri gerçek Postgres ve Redis üzerinde koşar. CI, mock modundaki Playwright testlerini çalıştırır. Gerçek API için ayrı Playwright senaryosu yerel demo ortamında çalıştırılır.

**Öneri (proje kapsamında kurulmadı):** Bugünkü yapıda tek hata noktası olarak Postgres kalıyor; Redis ise kesintide sistemi sadece yavaşlatıyor (7). Gerçek kullanım için:
- **Yedekli Postgres:** yönetilen bir Postgres hizmeti ya da Patroni ile birincil sunucu, en az bir eşzamanlı kopya ve otomatik devralma. Kopya okumaları da taşır.
- **Yedekli Redis:** yönetilen Redis ya da Redis Sentinel ile birincil ve kopya, otomatik devralma. Kullandığımız kütüphaneler (ioredis, BullMQ) bunu destekliyor. Amaç doğruluğu değil, anlıklığı korumak.
- **Servisler:** api, realtime ve worker en az ikişer kopya. Caddy'nin önünde iki örnek ya da bir yük dengeleyici.

---

## 11. Bilinen sınırlar

- **Gerçek arka uçla uçtan uca deneme:** API, Postgres, Redis, realtime ve worker açıkken iki Playwright senaryosu geçti. Ayrı turist ve lokal oturumlarıyla soru, cevap, değerlendirme ve bağlantı koptuğunda güvenli tekrar doğrulandı. Demo saati ileri alınarak yeniden atama ve açık havuzdan cevaplama denendi. Tarayıcının SSE üzerinden soru güncellemelerini aldığı doğrulandı.
- **Parametreler:** Süre (`T`), deneme sınırı ve eşleştirme ağırlıkları için kesin değerler ekipten bekleniyor; şu an varsayılanlar kullanılıyor.

---

## 12. Kullanılan araçlar (mimari)

| Araç | Ne için |
|---|---|
| TypeScript (Node.js 22) | Bütün servisler ve paketler |
| pnpm + Turborepo | Tek depoda çoklu paket, tek komutla çalıştırma |
| Next.js | Arayüz (web) |
| Fastify | api ve realtime sunucuları |
| zod | İstek doğrulama; API dokümanı bu şemalardan üretilir |
| PostgreSQL 17 + Drizzle | Veritabanı ve sorgular |
| Redis 7 + BullMQ + ioredis | Anlık sinyal dağıtımı ve zamanlı işler |
| Better Auth | Oturum yönetimi |
| jose | Anlık bağlantı token'ı |
| Caddy | Ters vekil, HTTPS, yük dağıtımı |
| SeaweedFS (geliştirme) | S3 uyumlu dosya deposu (avatarlar) |
| pino | Servis kayıtları (JSON) |
| Vitest, Playwright | Birim, entegrasyon ve uçtan uca testler |
| k6 | Yük testi |
| Ollama, bge-m3, pgvector | Yerel dil modeli, anlamsal arama vektörleri ve Postgres içinde vektör araması (ADR-039) |
| Docker, GitHub Actions | Yerel altyapı, sürekli entegrasyon |
