# Ara rapor güncellemesi

**Ne için:** Ara raporun (IND 496, 14 Kasım 2026) iki yerini bugünkü duruma göre düzeltmek: 2.3 kapsam tablosu ve 6. bölümdeki araçlar tablosu.
**Hazırlayan:** Ökkeş (29 Kasım 2026) · **Güncelleyen:** Mali (4 Aralık 2026: araç durumları, yeni araçlar, yapay zekâ ve ölçeklenebilirlik notları) · **Durum:** Word dosyasına aktarılmaya hazır.

---

## 1. Kapsam tablosuna (2.3) eklenecek not

Tabloya şu satırı ekleyin:

| Konu | Karar |
|---|---|
| İlk sürüm | **Web uygulaması.** Telefon ve bilgisayar tarayıcısında aynı adresten açılır. Mobil uygulama (iOS / Android) sonraki aşamaya bırakıldı. |

Tablonun altına kısa bir açıklama:

> İlk sürümü web olarak yapmaya karar verdik. Bunun üç nedeni var. Kullanıcının bir şey indirmesi gerekmiyor, bağlantıya tıklayıp hemen deneyebiliyor. Tek bir kod hem telefonda hem bilgisayarda çalışıyor, iki ayrı uygulama yazmıyoruz. Uygulama mağazalarının onayını beklemeden yeni sürümü aynı gün yayına alabiliyoruz. Ekranlar önce telefon için tasarlandı, bu yüzden telefondan kullanım uygulama hissi veriyor. Mobil uygulama, pilot sonuçlarına göre sonraki aşamada değerlendirilecek.

---

## 2. Araçlar tablosu (6. bölüm)

### 2.1 Değişen satır
| Eski | Yeni |
|---|---|
| Flutter veya React Native / mobil istemci | React (Next.js) / responsive web istemci (mobil uygulama ileri aşama) |

### 2.2 Tablonun güncel hâli (öneri)
Ara rapordaki tablo yalnızca istemciyi değil, sistemin geri kalanını da içeriyorsa tabloyu aşağıdakiyle değiştirmenizi öneriyoruz. "Durum" sütunu, okuyanın neyin çalıştığını, neyin yapım aşamasında olduğunu görmesi için eklendi.

| Bölüm | Araç | Ne işe yarıyor | Durum |
|---|---|---|---|
| Kullanıcı arayüzü | **Next.js (React) + TypeScript** | Ekranlar; telefona ve bilgisayara uyumlu web uygulaması | Çalışıyor |
| Görünüm | **Tailwind CSS** | Renk, yazı ve boşlukların tek yerden yönetilmesi | Çalışıyor |
| Sunucu (API) | **Fastify + TypeScript** | Soru sorma, cevaplama, değerlendirme gibi isteklerin karşılanması | Çalışıyor |
| Veri tabanı | **PostgreSQL** | Kullanıcılar, sorular, cevaplar, değerlendirmeler | Çalışıyor |
| Anlamsal arama | **pgvector** (PostgreSQL eklentisi) | Arşivde anlamca benzer soruların bulunması | Çalışıyor |
| Kuyruk ve zamanlayıcı | **Redis + BullMQ** | Lokalin süresi dolunca sorunun otomatik olarak sıradaki lokale geçmesi | Çalışıyor |
| Canlı güncelleme | **SSE (Server-Sent Events)** | Cevap gelince turistin ekranının sayfa yenilenmeden güncellenmesi | Çalışıyor |
| Giriş | **Better Auth** | Kullanıcı kaydı, girişi ve oturum | Çalışıyor |
| Yerel dil modeli | **Ollama** (bge-m3, gemma3:4b) | Benzer cevap araması için anlam vektörleri; insan cevaplarına dayalı kısa özet | Çalışıyor |
| Dosya deposu | **S3 uyumlu depo** (geliştirmede SeaweedFS) | Profil fotoğrafları | Çalışıyor |
| Kod düzeni | **pnpm + Turborepo** | Arayüz, sunucu ve ortak kuralların tek bir depoda, ortak kodla tutulması | Çalışıyor |
| Yerel geliştirme | **Docker Compose** | Veri tabanı ve Redis'in her geliştiricinin bilgisayarında tek komutla açılması | Çalışıyor |
| Yayın | **Caddy** | Tek internet adresi, otomatik güvenli bağlantı (HTTPS), yükün sunucu kopyalarına dağıtılması | Hazır (yük testinde kullanıldı) |
| Test | **Vitest** | İş kurallarının ve senaryonun otomatik testi | Çalışıyor |
| Test | **Playwright + axe** | Gerçek tarayıcıda uçtan uca test ve erişilebilirlik denetimi | Çalışıyor |
| Yük testi | **k6** | Çok sayıda kullanıcının aynı anda soru sormasının ölçülmesi | Çalışıyor |
| Sürekli entegrasyon | **GitHub Actions** | Her değişiklikte testlerin otomatik çalışması | Çalışıyor |
| Tasarım | **Claude Design** | Onaylı ekran tasarımları (telefon ve masaüstü) | Tamamlandı |

### 2.3 Tablonun altına eklenebilecek kısa notlar
- **Firebase yerine kendi sunucumuz.** İlk önerilen Firebase yerine standart PostgreSQL ve kendi sunucumuzu kullanıyoruz. Böylece veri bizde kalıyor, ücretsiz çalışıyor ve ileride başka bir yere kolayca taşınabiliyor. Lokalin süresi dolunca sorunun sıradakine geçmesi de ücretli bir buluta gerek kalmadan kendi zamanlayıcımızla çalışıyor.
- **Cevapları insanlar yazıyor; yapay zekâ sadece arşivde arama ve özette.** "Sorun Mert'e iletildi" gibi otomatik mesajlar sabit kurallarla hazırlanan şablonlardır. Soruları her zaman gerçek bir lokal cevaplıyor.

  Yapay zekâyı iki yerde, yardımcı olarak kullanıyoruz:
  - **Anlamsal arama.** Turist soru yazarken arşivde anlamca benzer sorular bulunuyor, böylece daha önce verilmiş insan cevabı hemen görülebiliyor.
  - **Otomatik özet.** Bulunan insan cevaplarını toplayan kısa bir özet. Her cümle hangi cevaptan alındığını gösteriyor ve "Otomatik özet" diye insan cevabından ayrı duruyor. Kaynaklar soruyla ilgili değilse özet hiç gösterilmiyor.

  Model kendi sunucumuzda çalışıyor, yani hiçbir veri dışarı gitmiyor. Seçimi ölçerek yaptık:
  - Anlamsal arama, ilk sonucun doğru olma oranını %49'dan %98'e çıkardı.
  - Dört yerel model karşılaştırıldı.
  - Elle yapılan değerlendirmede özetlerin %91'i kaynaklarına sadık çıktı.

  Ayrıntısı `docs/rapor/rag.md`'de.
- **Ölçeklenebilirlik.** Sistem dört küçük parçadan oluşuyor: arayüz, sunucu, canlı güncelleme ve zamanlayıcı. Her parça kendi yüküne göre ayrı büyütülebiliyor; biri çökerse diğerleri çalışmaya devam ediyor. Bunu ölçtük:
  - **Soru sorma.** 4 sunucu kopyasıyla saniyede 273 soru işlendi; yanıtların %95'i 17 milisaniyenin altında döndü. İyileştirmeden önce saniyede 128 soruydu. Hiçbir koşuda hata ya da tutarsızlık görülmedi: hiçbir lokal günlük limitinden fazla soru almadı.
  - **Canlı güncelleme.** Tek bir canlı güncelleme sunucusu, 5000 eşzamanlı bağlantıya gönderilen olayların tamamını iletti.
  - **Dayanıklılık.** Önbellek ve kuyruk sunucusu (Redis) çökse bile sistem doğru çalışmaya devam ediyor, sadece birkaç saniye gecikiyor.
  - **Tekrar güvenliği.** Aynı istek iki kez gelirse (çift tıklama, bağlantı kopması) işlem bir kez yapılıyor.

  Ayrıntısı SDD raporunun mimari bölümünde ve `docs/rapor/yuk-testi.md`'de.

---

## 3. Kontrol listesi (Word'e aktarırken)
- [ ] 2.3 tablosuna "İlk sürüm: web" satırı ve açıklama eklendi.
- [ ] 6. bölümde "Flutter veya React Native" satırı değiştirildi.
- [ ] Araçlar tablosu güncel hâliyle değiştirildi (ekip onaylarsa).
- [ ] "Durum" sütunu teslimden hemen önce tekrar kontrol edildi (4 Aralık itibarıyla hepsi "Çalışıyor" ya da "Hazır").
- [ ] "Yapay zekâ kullanılmıyor" notu, yukarıdaki güncel notla değiştirildi (eski not artık yanlış).
- [ ] Ölçeklenebilirlik notu sayılarla güncellendi.
- [ ] Word dosyası: `docs/ara rapor/Lokale Sor Ara Rapor (guncel).docx`.
