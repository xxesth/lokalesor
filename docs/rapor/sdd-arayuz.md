# Arayüz Tasarımı (SDD — Arayüz bölümü)

**Proje:** Lokale Sor · **Bölümü yazan:** Ökkeş (ön yüz) · **Tarih:** 29 Kasım 2026

Bu bölüm, Lokale Sor'un kullanıcının gördüğü kısmını anlatır: hangi ekranlar var, kullanıcı bu ekranlar arasında nasıl dolaşır, ekranlar hangi parçalardan oluşur ve arayüzün doğru çalıştığını nasıl kontrol ediyoruz. Teknik terimleri en aza indirdik; geçtikleri yerde kısaca açıkladık.

---

## 1. Genel yaklaşım

Lokale Sor bir **web uygulamasıdır**. Telefon tarayıcısında da bilgisayarda da aynı adresten açılır, kurulum gerekmez. Ekranlar önce telefon için tasarlandı, sonra geniş ekrana uyarlandı ("mobil öncelikli"). İki ölçüde kontrol edildi:

- **Telefon:** 390 piksel genişlik. Altta sekme çubuğu var, akış ekranlarında üstte geri oku ve başlık.
- **Masaüstü:** 1024 piksel ve üstü. Üstte menü ve sekmeler var, içerik iki sütuna yayılıyor (solda ana içerik, sağda yardımcı bilgi).

**Tek hesap, iki rol.** Aynı kişi hem turist (soru soran) hem lokal (cevaplayan) olabilir. Rol, üst menüdeki **Turist / Lokal** anahtarıyla değişir. Kullanıcı kendi şehrindeyken uygulama onu otomatik olarak lokal kabul eder, başka bir şehirdeyken turist. Anahtar bu otomatik seçimi değiştirmeye yarar.

**Tasarım kaynağı.** Ekranların görünümü, tasarım ekibinin teslim ettiği onaylı tasarıma (`docs/handoff/`) göre yapıldı. Her ekran telefon ve masaüstü tasarım görüntüleriyle tek tek karşılaştırıldı (bkz. 8. bölüm).

### Arayüzün beş temel ilkesi
1. **Sistem gri, insan renkli.** Arayüzün kendisi siyah, beyaz ve gri tonlarındadır. Renk yalnızca bir kişiyi temsil eden yerde kullanılır: her kullanıcının kendine ait bir rengi vardır (avatar, ilerleme çubuğu, profil bandı). Böylece ekranda renk görülen her yerde bir insan vardır.
2. **Otomatik mesaj ile insan cevabı karışmaz.** Sistemin ürettiği mesajlar ("Sorun Mert'e iletildi") kutusuz, gri ve küçük bir kare simgeyle gösterilir. Lokalin yazdığı cevap ise beyaz bir kart içinde, kişinin adı, fotoğrafı (baş harfi) ve "Doğrulanmış" işaretiyle gösterilir. Robot simgesi bilinçli olarak kullanılmadı; cevapların yapay zekâ ile üretilmediğini vurgulamak için.
3. **Kırmızı yalnızca aciliyet içindir.** Nar kırmızısı sadece süresi bitmek üzere olan geri sayımda, "Yeniden atandı" işaretinde ve okunmamış bildirim noktasında görünür. Ana düğmeler siyahtır.
4. **Hız görünür olmalı.** Bekleme süresi küçük bir rozet değil, büyük rakamlarla yazılan bir geri sayımdır ("2:55 kaldı"). Son dakikada kırmızıya döner.
5. **Kişisel bilgi gösterilmez.** Hiçbir ekranda telefon numarası ya da e-posta yoktur. Konum sadece şehir ve semt düzeyindedir. İletişim yalnızca uygulama içinden kurulur.

---

## 2. Kullanıcılar

| Kullanıcı | Ne yapar | Başlıca ekranları |
|---|---|---|
| **Turist** | Gittiği şehirle ilgili soru sorar, cevabı bekler, cevabı değerlendirir. | Ana sayfa, Soru sor, Sorularım, Soru detayı |
| **Lokal** | Kendi şehrinde gelen soruları süresi içinde cevaplar ya da sıradakine geçirir. Açık havuzdaki soruları gönüllü cevaplar. Verdiği cevapları düzenler. | Gelen kutusu, Cevapla, Cevaplarım, Lokal ana sayfa, Profil |
| **Ziyaretçi** | Giriş yapmamış kişi. Tanıtım sayfasını görür, giriş yapar, kayıt olur ya da demoya girer. | Tanıtım, Giriş, Kayıt, Demo girişi |

Giriş (e-posta ve şifre) ve kayıt ekranları hazırdır ama henüz sunucuya bağlı değildir. Demo sürümünde **Demo girişi** ekranında hazır kullanıcılardan biri seçilir (ör. turist Efe Genç, lokal Nevin Arslan).

Alttaki sekmeler role göre değişir. Turist: Ana sayfa · Soru sor · Sorularım · Profil. Lokal: Ana sayfa · Gelen kutusu · Cevaplarım · Profil. Her rol yalnızca kendi işine yarayan sekmeleri görür.

---

## 3. Ekran listesi

| # | Ekran | Adres | Kim kullanır | Ne işe yarar |
|---|---|---|---|---|
| 1 | Tanıtım | `/` | Ziyaretçi | Ürünü bir bakışta anlatır: nasıl çalışır, neden güvenilir. "Demoyu başlat" ile demo girişine gider. |
| 2 | Giriş | `/giris` | Ziyaretçi | E-posta ve şifreyle giriş. Henüz sunucuya bağlı değil; altta "Demo hesabıyla dene" bağlantısı var. |
| 3 | Kayıt | `/kayit` | Ziyaretçi | Ad, e-posta, şifre, yaşadığı şehir ve semt, ilgi alanları, günlük soru limiti. Henüz sunucuya bağlı değil. |
| 4 | Demo girişi | `/demo` | Ziyaretçi | Hazır kullanıcılardan biri seçilerek giriş yapılır. Gerçek giriş bağlanınca kalkacak. |
| 5 | Ana sayfa (turist) | `/ana-sayfa` | Turist | Hızlı soru kutusu, bekleyen soruların geri sayımı, şehrin popüler soruları (konu ve bütçe filtresiyle). |
| 6 | Ana sayfa (lokal) | `/ana-sayfa` | Lokal | Bugünkü kapasite ("Bugün 1/2 soru"), bekleyen sorular, açık havuz özeti. |
| 7 | Soru sor | `/sor` | Turist | Soru metni, konu, bütçe ve semt seçilir. Yazarken arşivdeki benzer cevaplar ve bunların otomatik özeti gösterilir. Aynı soru daha önce sorulduysa göndermeden önce uyarır. |
| 8 | Sorularım | `/sorularim` | Turist | Sorduğu bütün sorular ve durumları. |
| 9 | Cevaplarım | `/sorularim` | Lokal | Verdiği cevaplar. Soruya gider, cevabı düzenler, arşive ekler ya da kaldırır. |
| 10 | Soru detayı | `/soru/…` | Turist, cevaplayan lokal | En önemli ekran. Sorunun nerede olduğu, kalan süre, otomatik mesajlar, lokalin cevabı ve değerlendirme. |
| 11 | Gelen kutusu ve Cevapla | `/lokal/gelen-kutusu` | Lokal | Lokale atanmış sorular ve kalan süreleri. Soruya dokununca cevap formu açılır. Altta açık havuz. |
| 12 | Bildirimler | `/bildirimler` | Herkes | Olan biten her şey. Masaüstünde zile tıklayınca açılan kutu olarak da görünür. |
| 13 | Profil | `/profil/…` | Herkes | Lokalin profili: ortalama yanıt süresi, yanıt oranı, Local Score, konuları, son cevapları. Turist kendi profilinde kendi istatistiklerini görür. |
| 14 | Profili düzenle | `/profil/duzenle` | Herkes | Ad, kişi rengi ve isteğe bağlı fotoğraf. |
| 15 | Soru arşivim | `/lokal/arsiv` | Lokal | Lokalin yazdığı cevaplar; hangilerinin başkalarına örnek olarak görüneceğini seçer, metni düzenler. |
| 16 | Ayarlar | `/ayarlar` | Herkes | Günlük soru limiti, semt, ilgi alanları, engellenen kişiler, gizlilik bilgisi, çıkış. |
| — | Geliştirici paneli | `/dev` | Sadece demo | Sunumda zamanı ileri sarmak, süreyi kısaltmak ve demoyu sıfırlamak için. Gerçek kullanıcılar görmez. |

Her ekranda üç ek durum ayrıca tasarlandı: **yükleniyor**, **hata** ("Tekrar dene" düğmesiyle) ve **boş** (ör. "Şu an sana atanmış soru yok").

---

## 4. Ekran akışları

### 4.1 Ana akış: soru sorulur, cevaplanır, değerlendirilir

```mermaid
flowchart LR
  A[Turist: Soru sor] --> B{Arşivde benzer cevap var mı?}
  B -- Var, yeterli --> Z[Ana sayfa]
  B -- Aynı soru sorulmuş --> Y[Uyarı: Bu soru daha önce soruldu]
  Y -- Yine de gönder --> C
  B -- Yok / Yine de sor --> C[Aranıyor…]
  C --> D[Sorun Mert'e iletildi]
  D --> E[Soru detayı: geri sayım]
  E -. bildirim .-> F[Lokal: Gelen kutusu]
  F --> G[Cevapla]
  G --> H[Turist: cevap ekranda belirir]
  H --> I[Değerlendir: Faydalı / Güncel / Güvenilir]
  I --> J[Teşekkürler + Local Score]
```

Adım adım:
1. Turist **Soru sor** ekranında sorusunu yazar ve bir konu seçer. Yazarken arşivde benzer bir soru bulunursa "Benzer sorular cevaplanmış" kutusu çıkar (ayrıntı için bkz. 5.6). Turist "Bu yeterli" diyerek vazgeçebilir ya da "Yine de sor" ile devam eder. Aynı soru daha önce sorulup cevaplandıysa, gönderirken "Bu soru daha önce soruldu" uyarısı çıkar; turist eski cevabı açabilir ya da "Yine de gönder" diyebilir.
2. Gönderince kısa bir "Senin için uygun lokali arıyoruz…" ekranı, ardından "Sorun Mert Özçelik'e iletildi" ekranı görünür.
3. **Soru detayı** ekranında turist sorunun hangi lokalde olduğunu, kalan süreyi ve "Mert Özçelik'in cevabı burada görünecek." kutusunu görür.
4. Lokalin zilinde bildirim belirir. Bildirimdeki **Cevapla** düğmesi doğrudan o sorunun cevap formunu açar. Lokal hazır şablonlardan birine dokunarak ya da kendisi yazarak cevaplar.
5. Cevap turistin ekranına **sayfayı yenilemeye gerek kalmadan** düşer.
6. Turist cevabı üç soruyla değerlendirir: Faydalı mı, Güncel mi, Güvenilir mi (her biri evet/hayır, istenirse boş bırakılır). Ardından teşekkür ekranında lokalin güncel Local Score'unu görür.

### 4.2 Lokal cevap veremezse: yeniden atama ve açık havuz

```mermaid
flowchart LR
  A[Soru Lokal 1'de] -- süre doldu ya da 'Bilmiyorum' --> B[Lokal 2]
  B -- süre doldu ya da 'Bilmiyorum' --> C[Lokal 3]
  C -- süre doldu ya da 'Bilmiyorum' --> D[Açık havuz]
  D -- şehrin herhangi bir lokali --> E[Cevap]
```

- Lokalin süresi dolarsa ya da "Bilmiyorum, sıradakine geçsin" derse soru otomatik olarak sıradaki uygun lokale geçer.
- Turist bunu soru detayındaki **durum çubuğunda** görür: her lokalin sorunun başında geçirdiği süre, o lokalin renginde bir çizgi olarak çizilir; aralarında kırmızı bir halka "Yeniden atandı" anlamına gelir. Altında yazıyla da anlatılır ("Mert Özçelik · 5 dk", "Yeniden atandı → Nevin").
- Üç lokal geçerse soru **açık havuza** düşer. Turiste "Sorun şu an İstanbul lokallerinin hepsine açık" bilgisi gösterilir. O şehrin bütün lokalleri, gelen kutularının altında bu soruyu görür ve ilk cevaplayan kazanır.

### 4.3 Diğer akışlar
- **Şikâyet ve engelleme:** Turist, cevap kartının altındaki "Şikâyet et" ile nedeni seçer. İsterse lokali engeller; engellenen kişiyle bir daha eşleşmez. Engel Ayarlar'dan kaldırılabilir.
- **Şehir değiştirme:** Üst menüdeki "Şu an: İstanbul" seçicisinden şehir değişir. Rol, yeni şehre göre yeniden belirlenir.
- **Rol değiştirme:** Üst menüdeki Turist/Lokal anahtarıyla rol değişir; alttaki sekmeler de role göre değişir. Biri yanlış roldeki bir ekranın adresine doğrudan girerse ekran ne olduğunu açıklar ve "Lokal moduna geç" düğmesi sunar.
- **Profil düzenleme:** Kendi profilindeki "Profili düzenle" ile ad, kişi rengi ve fotoğraf değişir. Kaydedince kısa bir "Kaydedildi." notundan sonra profile dönülür. Ayarlar ekranı da aynı şekilde çalışır.
- **Cevabı düzenleme:** Lokal, Cevaplarım ya da Soru arşivim ekranında cevabının metnini düzeltebilir. Turist soru detayında cevabın yanında "düzenlendi" işaretini görür.

---

## 5. Önemli ekranların ayrıntısı

### 5.1 Soru detayı (en önemli ekran)
Turistin en çok baktığı ekran budur; "sorum ne durumda?" sorusunu tek bakışta cevaplamalıdır.

| Bölüm | Telefonda | Masaüstünde |
|---|---|---|
| Üst çubuk | Geri oku, "Sorun" ve durum ("Lokalde · Nevin") | Normal menü, "← Sorularım" |
| Soru kartı | Soru metni, konu ve bütçe etiketleri | Aynı, daha büyük yazıyla, durum sağ üstte |
| Kim, ne kadar süre | Lokalin avatarı ve adı ("Nevin Arslan'da"), yanında büyük geri sayım | Ayrı bir kartta geri sayım ve ilerleme çizgisi |
| Sorunun yolculuğu | Yatay durum çubuğu (renkli çizgiler) | Sağ sütunda dikey zaman çizelgesi |
| Lokal bilgisi | "Profil" düğmesiyle alttan açılan panel | Sağ sütunda lokal kartı (istatistikler, konular) |
| Mesajlar | Otomatik mesajlar (gri) ve lokalin cevabı (beyaz kart) | Aynı |
| Değerlendirme | Üç soru alt alta, "Gönder" | Üç soru yan yana |

Ekran beş durumda farklı görünür: **iletildi**, **lokalde (bekliyor)**, **yeniden atandı**, **açık havuzda**, **cevaplandı** ve değerlendirmeden sonra **teşekkür**.

### 5.2 Gelen kutusu ve Cevapla (lokal)
- Üstte günlük kapasite: "Bugün 1/2 soru" ve lokalin renginde bir çubuk. Lokal günlük limitini Ayarlar'dan 1 ile 5 arasında seçer.
- Her soru bir kart: konu, semt, soru metni ve kalan süre. Süresi azalan soru kırmızı kenarlıkla öne çıkar.
- **Telefonda** karta dokununca tam ekran Cevapla açılır. **Masaüstünde** e-posta programı gibi çalışır: solda liste, sağda seçili sorunun cevap formu.
- Cevap formunda altı hazır şablon vardır (ör. "Şu semte bak: … (neden: …)"). Şablon metne eklenir ve "…" boşlukları doldurulmadan gönderilemez.
- "Arşive eklensin" kutusu işaretliyse cevap, benzer soru soran diğer turistlere örnek olarak gösterilir.
- Açık havuzdaki her soru kartının içinde "Cevapla" vardır; dokununca cevap formu kartın altında açılır.

### 5.3 Bildirimler
- Bildirimler gün gün gruplanır ("Bugün", "Dün", tarih).
- Her bildirimin kalın bir başlığı ve bir açıklama satırı vardır (ör. "Mert Özçelik soruna cevap verdi." ve altında sorunun ilk satırı).
- Sistemin ürettiği bildirimler gri simgeyle ve "· Otomatik" etiketiyle, bir kişinin yaptığı şeyler (cevap, değerlendirme) o kişinin avatarıyla gösterilir.
- Lokale yeni bir soru geldiğinde bildirim kırmızı çerçeveli bir karttır: geri sayım ve siyah "Cevapla" düğmesi içerir.
- Okunmamış bildirimler hafif gri zemin ve kırmızı noktayla ayrılır. "Tümünü okundu yap" hepsini temizler.
- Masaüstünde zile tıklayınca son dört bildirim açılan bir kutuda görünür, altında "Tüm bildirimleri gör" bağlantısı vardır.

### 5.4 Profil
- **Lokalin profili:** kişinin renginde üst bant, ad ve "Doğrulanmış" işareti, üç büyük sayı (ortalama yanıt süresi, yanıt oranı, Local Score), ilgi alanları ve son cevapları. İletişim bilgisi yoktur; ekranda bunun nedeni de yazar.
- **Turistin kendi profili:** sorduğu, cevaplanan ve bekleyen soru sayısı, soru sorduğu şehirler ve son soruları.
- Kişi kendi profiline bakarken metinler "sen" diliyle ("Son cevapların"), başkasının profilinde üçüncü şahısla ("Son cevapları") yazılır.
- **Profili düzenle:** ad (2-60 karakter), beş kişi renginden biri (her rengin yanında adı yazar) ve fotoğraf (JPEG, PNG ya da WebP, en çok 1 MB). Fotoğraf yoksa baş harfler görünür.

### 5.5 Ayarlar
Günlük limit, semt, ilgi alanları, engellenen kişiler ve çıkış bu ekrandadır. Ayrıca sade bir **Gizlilik** bölümü vardır: telefon ve e-postanın gösterilmediğini, konumun yalnızca şehir/semt düzeyinde tutulduğunu ve arşive eklenen cevabın adla görüneceğini açıklar.

### 5.6 Soru sor: benzer cevaplar ve otomatik özet
Turist sorusunu yazarken lokallere gereksiz yük gitmesin diye arşiv taranır:
- **Benzer cevaplar:** en çok üç eski soru ve lokalin cevabı. Bir karta dokununca ayrıntı paneli açılır (soru, lokalin cevabı, kaç kişinin faydalı bulduğu, lokalin profili).
- **Otomatik özet:** listenin altında, yalnızca listedeki insan cevaplarından derlenen en çok üç cümle. Otomatik mesaj biçimindedir (gri, kutusuz), insan cevabıyla karışmaz. Her cümlenin sonunda kaynağı gösteren `[1]`, `[2]` bağlantıları vardır. Özet hazırlanırken iskelet görünür; özet çıkmazsa hiç gösterilmez.
- **Yinelenen soru uyarısı:** neredeyse aynı soru daha önce cevaplandıysa, gönderirken "Bu soru daha önce soruldu" kutusu çıkar (siyah çerçeve; kırmızı yalnızca aciliyet için kullanılır).

### 5.7 Giriş ve kayıt
- **Giriş:** e-posta ve şifre (göster/gizle düğmesiyle).
- **Kayıt:** ad, e-posta, şifre, yaşadığı şehir ve semt, ilgi alanları, günlük soru limiti. Ekran, yaşadığı şehirde lokal, başka şehirlerde turist olunacağını açıklar.
- Hatalar ilgili alanın hemen altında yazılır ve ilk hatalı alana gidilir.
- İki ekran da henüz sunucuya bağlı değildir; doğru doldurulunca "henüz açılmadı" notu ve demo girişine bağlantı çıkar.

---

## 6. Bileşen envanteri

Ekranlar, tekrar tekrar kullanılan küçük parçalardan (bileşen) kurulur. Bir parça bir kez yazılır ve her yerde aynı görünür. Böylece tasarımla tutarlılık korunur, bir değişiklik tek yerden yapılır.

### 6.1 Temel parçalar (her ekranda)
| Bileşen | Ne işe yarar |
|---|---|
| `Button`, `ButtonLink` | Düğmeler. Üç tür: siyah (ana işlem), çerçeveli (ikincil), altı çizili metin. |
| `Avatar` | Kişinin fotoğrafı; yoksa baş harfi, kendi renginde bir daire içinde. |
| `VerifiedSeal`, `VerifiedBadge` | "Doğrulanmış" mührü. |
| `Chip`, `Tag`, `TopicChips`, `BudgetChips` | Konu ve bütçe seçimi ile etiketler (Yerel yemek, ₺₺ …). |
| `Countdown`, `ProgressLine` | Büyük geri sayım ve kalan süre çizgisi; son dakikada kırmızı. |
| `StatusGlyph`, `StatusLabel` | Durum simgeleri: boş daire (İletildi), yarım daire (Lokalde), dolu daire (Cevaplandı), kırmızı halka (Yeniden atandı), kesikli daire (Açık havuz). Durum renkle değil şekille anlatılır. |
| `EmptyState`, `Loading`, `ErrorNote` | Boş, yükleniyor ve hata durumları. |
| `FieldLabel`, `Input`, `Textarea`, `Select`, `LimitSegment` | Form alanları; günlük soru limiti seçici (1-5). |
| `Sheet` | Telefonda alttan, masaüstünde ortada açılan panel (ör. lokal profili, şikâyet formu, eski cevap ayrıntısı). |
| `SectionTitle` | Bölüm başlıkları. |
| Simgeler (`icons.tsx`) | Zil, geri oku, beğen/beğenme, kilit, sistem karesi vb. Hepsi aynı çizgi kalınlığında. |

### 6.2 Yerleşim parçaları
| Bileşen | Ne işe yarar |
|---|---|
| `AppHeader` | Üst menü: logo, şehir seçici, rol anahtarı, zil, profil. Telefonda iki satır, masaüstünde tek satır ve sekmeler. |
| `TabBar` | Telefonda alt sekme çubuğu; role göre: turistte Ana sayfa, Soru sor, Sorularım, Profil; lokalde Ana sayfa, Gelen kutusu, Cevaplarım, Profil. |
| `CitySelector`, `RoleToggle` | "Şu an: İstanbul" seçicisi ve Turist/Lokal anahtarı. |
| `FlowHeader`, `BackLink` | Akış ekranlarında geri oku ve başlık. |
| `Page`, `TwoColumn` | Sayfa kenar boşlukları ve masaüstünde iki sütun düzeni. |
| `RoleGate` | Yanlış roldeyken açılan ekranı açıklar ve rol değiştirme düğmesi sunar. |

### 6.3 Ekrana özel parçalar
| Bileşen | Ekran | Ne işe yarar |
|---|---|---|
| `QuestionCard`, `ActiveQuestionCard` | Ana sayfa, detay | Soru kartı; bekleyen sorularda geri sayımla. |
| `QuestionJourneyBar`, `QuestionJourneyList` | Soru detayı | Sorunun yolculuğu: telefonda yatay çubuk, masaüstünde dikey çizelge. |
| `AutoMessage`, `HumanAnswerCard` | Soru detayı | Otomatik mesaj (gri) ve insan cevabı (kart). Biçimleri bilinçli olarak farklıdır. |
| `RatingBox`, `ReportForm` | Soru detayı | Değerlendirme (3 × evet/hayır), teşekkür ekranı, şikâyet formu. |
| `AskForm`, `SimilarAnswersPanel`, `DuplicateNote`, `SimilarAnswerSheet` | Soru sor | Soru formu, benzer cevaplar ve otomatik özet, "Bu soru daha önce soruldu" uyarısı, eski cevap ayrıntısı. |
| `InboxItem`, `CapacityMeter`, `AnswerForm` | Gelen kutusu | Soru kartı, günlük kapasite çubuğu, şablonlu cevap formu. |
| `PoolSection` | Gelen kutusu | Açık havuzdaki sorular. |
| `NotificationBell`, `NotificationList` | Her ekran | Zil, okunmamış sayısı ve bildirim listesi. |
| `LocalProfileFull`, `LocalProfileCompact`, `TouristProfile`, `BigStats` | Profil, detay | Profil sayfası, kısa lokal kartı, turist profili, büyük istatistikler. |
| `ArchiveItem` | Ana sayfa, arşiv | Arşivlenmiş soru-cevap satırı. |
| `MyAnswerList` | Cevaplarım, Soru arşivim | Lokalin cevapları: düzenle, arşive ekle/kaldır. |
| `ProfileEditPage` | Profili düzenle | Ad, kişi rengi, fotoğraf. |
| `PrivacyNote`, `BlockedList` | Ayarlar | Gizlilik bilgisi ve engellenenler listesi. |
| `LoginPage`, `SignupPage` | Giriş, Kayıt | E-posta/şifre formu ve kayıt formu (henüz sunucuya bağlı değil). |
| `DemoUserPicker` | Demo girişi | Hazır kullanıcı seçimi. |

### 6.4 Tasarım değerleri (token)
Renkler, yazı boyutları, boşluklar ve köşe yuvarlaklıkları tek bir dosyada (`apps/web/src/styles/tokens.css`) isimlendirilmiş değerler olarak tutulur. Bileşenler doğrudan sayı ya da renk kodu yazmaz, bu isimleri kullanır (ör. `text-ui` = 15 piksel yazı, `bg-mist` = açık gri zemin). Kural dışı bir değer yazılırsa otomatik test hata verir. Bu sayede tasarımda bir renk değişirse tek satır değiştirmek yeter.

---

## 7. Arayüz ile iş kuralları arasındaki sınır

Arayüz yalnızca **gösterir**; karar vermez. "Soruyu kime gönderelim?", "süre doldu mu?", "otomatik mesajın metni ne olsun?", "Local Score kaç?" gibi kurallar ayrı bir pakette (`@lokale/domain`) yazılır ve hem arayüz hem sunucu aynı kodu kullanır. Arayüz veriye tek bir kapıdan (`Repository`) ulaşır. Demo sürümünde bu kapının arkasında tarayıcıda çalışan sahte bir veri katmanı (mock) vardır. Gerçek sunucuya geçerken ekranlar değişmez, yalnızca bu kapının arkası değişir.

**Canlı güncelleme:** Turist ve lokal farklı pencerelerde çalışırken, birinin yaptığı işlem (cevap, yeniden atama, değerlendirme) diğerinin ekranına sayfa yenilenmeden yansır. Sunucu "şu kayıt değişti" sinyali gönderir, ekran yalnızca o kısmı yeniden yükler.

---

## 8. Erişilebilirlik

Uygulamanın görme, motor ya da bilişsel engeli olan kişilerce de kullanılabilmesi için:

- **Otomatik denetim:** Bütün ekranlar telefon ve masaüstü boyutunda, uluslararası erişilebilirlik standardının (WCAG 2.2, A ve AA düzeyi) kurallarını denetleyen axe aracıyla tarandı. Sonuç 0 ihlal.
- **Dokunma alanı:** Bütün düğme ve bağlantılar en az 44 × 44 piksel.
- **Yazı boyutu:** Telefonda form alanları en az 16 piksel (küçük olursa telefon sayfayı yakınlaştırır).
- **Ekran okuyucu:** Her sayfanın bir ana başlığı var. Önemli değişiklikler sesli duyurulur ("Cevabın Efe Genç'e gönderildi", "Soru sıradaki lokale geçti"). Simge düğmelerinin yazılı adları var. Durum çubuğu ekran okuyucuya cümleyle anlatılır ("Soru 5 dakika Mert Özçelik'te kaldı, sonra yeniden atandı…").
- **Klavye:** Bütün işlemler fareyle olduğu gibi klavyeyle de yapılabilir. Her sayfada "İçeriğe geç" bağlantısı vardır.
- **Renge bağımlı olmama:** Renk tek başına bilgi taşımaz; her renkli çizginin yanında ad, her durumun yanında yazı ve şekil vardır.

Açık kalan konu: Gerçek bir ekran okuyucuyla (NVDA, VoiceOver) elle deneme henüz yapılmadı. Ayrıca form alanlarının kenar çizgisi beyaz zemin üstünde soluk (kontrast 1,6:1; standart en az 3:1 istiyor). Daha koyu bir renk önerildi, tasarım kararı bekleniyor.

---

## 9. Arayüzün test edilmesi

| Test | Ne kontrol eder | Ne zaman çalışır |
|---|---|---|
| **Birim testleri** (vitest) | İş kuralları, Türkçe ek fonksiyonları ("Nevin Arslan'ın"), tarih biçimleri, bileşenlerde kural dışı renk/yazı değeri olmaması | Her değişiklikte: `pnpm test` |
| **Senaryo testi** (vitest) | Ana senaryonun veri tarafı: sor → süre dolar → yeniden atanır → cevap → değerlendirme; açık havuz; engelleme | Her değişiklikte: `pnpm test` |
| **Uçtan uca test** (Playwright) | Gerçek tarayıcıda, gerçek ekranlarla: turist sorar, lokal bildirimden cevaplar, turist sayfa yenilemeden cevabı görür ve değerlendirir; "Bilmiyorum" ile yeniden atama; üç geçişte açık havuz. Ayrıca her sayfada erişilebilirlik, yatay taşma ve kişisel bilgi kontrolü. Telefon ve masaüstü boyutunda, toplam 46 test (keşif testinde bulunan hataların geri gelmediğini kontrol eden testler dahil). | Yayına almadan önce ve sonra: `pnpm e2e` |
| **Tasarımla karşılaştırma** | Her ekranın yazı boyutları ve düzeni, onaylı tasarım görüntüleriyle ölçülerek karşılaştırıldı (390 ve 1440 piksel). | Ekran değiştikçe, elle |

Uçtan uca test, yayındaki adrese karşı da çalıştırılabilir (`E2E_BASE_URL=<adres> pnpm e2e`). Böylece yayına alınan sürümün temel akışı birkaç dakikada doğrulanır.

---

## 10. Kullanılan araç ve kütüphaneler (arayüz)

| Araç | Ne için |
|---|---|
| **Next.js 16** (React 19) | Sayfalar, yönlendirme ve sunucu tarafında ilk görüntünün hazırlanması |
| **TypeScript** | Kodun tür denetimi; arayüz ve sunucu aynı veri tiplerini paylaşır |
| **Tailwind CSS 4** | Stil yazımı; tasarım değerleri (token) üzerinden |
| **TanStack Query** | Veriyi sunucudan çekme, önbellekte tutma ve değişince tazeleme |
| **zod** | Form ve veri doğrulama (sunucuyla ortak şemalar) |
| **Schibsted Grotesk** | Tek yazı tipi (Türkçe karakter desteğiyle, yerel dosyadan) |
| **vitest** | Birim ve senaryo testleri |
| **Playwright + axe** | Uçtan uca test ve erişilebilirlik denetimi |

---

## 11. Tasarımdan bilinçli farklar

| Konu | Tasarımda | Uygulamada | Neden |
|---|---|---|---|
| Profil istatistik rakamları | 56 piksel | Telefonda 32, masaüstünde 40 piksel | Ekip isteğiyle küçültüldü; sayılar sayfada fazla baskın duruyordu. |
| Teşekkür ekranı | Soru ve yolculuk gizleniyor | Görünür kalıyor | Soruya sonradan dönen turist ne sorduğunu görebilsin. |
| Turistin kendi profili | Tasarımı yok | Lokal profilinin düzeniyle yapıldı | Turistin de kendi istatistiklerini görmesi istendi. |
| Ayarlar ve Soru arşivim | Tasarımı yok | Stil rehberine göre yapıldı | Demo kapsamında gerekli. |
| Alt sekmeler | İki rolde aynı beş sekme | Role göre dört sekme (turistte Soru sor ve Sorularım, lokalde Gelen kutusu ve Cevaplarım) | Diğer rolün sekmesi yalnızca "moda geç" ekranına götürüyordu; her rol kendi işini görsün. |
| Giriş | Hazır kullanıcı seçimi | E-posta/şifreli giriş ve kayıt ekranları; hazır kullanıcı seçimi `/demo`'da | Gerçek hesaplara geçişe hazırlık; ekranların tasarımı yok, stil rehberine göre yapıldı. |
| Profili düzenle, benzer cevap ayrıntısı, yinelenen uyarısı | Tasarımı yok | Stil rehberine göre yapıldı | Sonradan eklenen özellikler (fotoğraf/ad/renk değişikliği, RAG). |
| Demo isimleri | Elif, Mert, Zeynep | Efe Genç, Mert Özçelik, Nevin Arslan | Demo verisinde (seed) farklı isimler kullanıldı. |

---

## Ekler: ekran görüntüleri

Raporun Word/PDF sürümüne eklenecek görüntüler, ana senaryoyu baştan sona oynatan betikle üretilir (`apps/web/scripts/ekran-goruntuleri.mjs`, telefon ve masaüstü için 28'er görüntü, çıktı `docs/screenshots/`). Önerilen şekiller:

| Şekil | Görüntü | Gösterdiği |
|---|---|---|
| Şekil 1 | `01-tanitim` | Tanıtım sayfası |
| Şekil 2 | `03-kayit` | Kayıt ekranı |
| Şekil 3 | `05-turist-ana-sayfa` | Turist ana sayfası |
| Şekil 4 | `06-sor-benzer-cevaplar-ozet` | Soru sorarken benzer cevaplar ve otomatik özet |
| Şekil 5 | `07-sor-yinelenen-uyari` | "Bu soru daha önce soruldu" uyarısı |
| Şekil 6 | `09-soru-detay-bekliyor` | Soru detayı: lokalde, geri sayım |
| Şekil 7 | `27-soru-yeniden-atandi` | Soru detayı: yeniden atandı |
| Şekil 8 | `12-lokal-cevapla` | Lokalin cevap formu |
| Şekil 9 | `13-soru-cevaplandi` | Cevap ve değerlendirme |
| Şekil 10 | `14-soru-tesekkur` | Teşekkür ekranı |
| Şekil 11 | `11-lokal-bildirimler` | Bildirimler |
| Şekil 12 | `16-lokal-profil` | Lokal profili |
| Şekil 13 | `10-lokal-gelen-kutusu` | Açık havuz |
| Şekil 14 | `19-lokal-cevaplarim` | Lokalin cevapları |
