# Ara rapor güncellemesi

**Ne için:** Ara raporun (IND 496, 14 Kasım 2026) iki yerini bugünkü duruma göre düzeltmek: 2.3 kapsam tablosu ve 6. bölümdeki araçlar tablosu.
**Hazırlayan:** Ökkeş · **Tarih:** 29 Kasım 2026 · **Durum:** Ekibin onayına hazır metin. Onaylanınca Word dosyasına aynen aktarılabilir.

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
| Sunucu (API) | **Fastify + TypeScript** | Soru sorma, cevaplama, değerlendirme gibi isteklerin karşılanması | Yapılıyor |
| Veri tabanı | **PostgreSQL** | Kullanıcılar, sorular, cevaplar, değerlendirmeler | Şema hazır, test edildi |
| Kuyruk ve zamanlayıcı | **Redis + BullMQ** | Lokalin süresi dolunca sorunun otomatik olarak sıradaki lokale geçmesi | Kurallar yazıldı ve test edildi; servis yapılıyor |
| Canlı güncelleme | **SSE (Server-Sent Events)** | Cevap gelince turistin ekranının sayfa yenilenmeden güncellenmesi | Demoda çalışıyor; sunucu tarafı yapılıyor |
| Giriş | **Better Auth** | Kullanıcı girişi ve oturum | Yapılıyor (demoda hazır kullanıcılar) |
| Kod düzeni | **pnpm + Turborepo** | Arayüz, sunucu ve ortak kuralların tek bir depoda, ortak kodla tutulması | Çalışıyor |
| Yerel geliştirme | **Docker Compose** | Veri tabanı ve Redis'in her geliştiricinin bilgisayarında tek komutla açılması | Çalışıyor |
| Yayın | **Caddy** | Tek internet adresi ve otomatik güvenli bağlantı (HTTPS) | Planlandı |
| Test | **Vitest** | İş kurallarının ve senaryonun otomatik testi | Çalışıyor |
| Test | **Playwright + axe** | Gerçek tarayıcıda uçtan uca test ve erişilebilirlik denetimi | Çalışıyor |
| Tasarım | **Claude Design** | Onaylı ekran tasarımları (telefon ve masaüstü) | Tamamlandı |

### 2.3 Tablonun altına eklenebilecek kısa notlar
- **Firebase yerine kendi sunucumuz.** İlk önerilen Firebase yerine standart PostgreSQL ve kendi sunucumuzu kullanıyoruz. Böylece veri bizde kalıyor, ücretsiz çalışıyor ve ileride başka bir yere kolayca taşınabiliyor. Lokalin süresi dolunca sorunun sıradakine geçmesi de ücretli bir buluta gerek kalmadan kendi zamanlayıcımızla çalışıyor.
- **Yapay zekâ kullanılmıyor.** "Sorun Mert'e iletildi" gibi otomatik mesajlar sabit kurallarla hazırlanan şablonlardır. Cevapların hepsini gerçek insanlar yazıyor. Ürünün vaadi de bu: insan cevabı, hız ve güven.
- **Ölçeklenebilirlik.** Sistem dört küçük parçadan oluşuyor: arayüz, sunucu, canlı güncelleme ve zamanlayıcı. Her parça kendi yüküne göre ayrı büyütülebiliyor; biri çökerse diğerleri çalışmaya devam ediyor. Ayrıntısı SDD raporunun mimari bölümünde.

---

## 3. Kontrol listesi (Word'e aktarırken)
- [ ] 2.3 tablosuna "İlk sürüm: web" satırı ve açıklama eklendi.
- [ ] 6. bölümde "Flutter veya React Native" satırı değiştirildi.
- [ ] Araçlar tablosu güncel hâliyle değiştirildi (ekip onaylarsa).
- [ ] "Durum" sütunu teslimden hemen önce tekrar kontrol edildi (Faz 2 ilerledikçe "Yapılıyor" satırları değişecek).
