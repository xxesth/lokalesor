# Anlamsal arama ve otomatik özet (RAG)

Tarih: 1 Aralık 2026 · Yapan: Mali (Claude ile) · Karar kaydı: ADR-039

## 1. Neden

Lokale Sor'un vaadi **insan cevabı**: turist sorar, o şehirde yaşayan biri cevaplar. Ama aynı sorular tekrar tekrar sorulur ("Kadıköy'de ucuz balık nerede?"). Her tekrar bir lokalin vaktini alır, turist de cevabı beklemek zorunda kalır. Arşivde bu soruya daha önce verilmiş bir insan cevabı varsa onu hemen göstermek hem turiste hız kazandırır hem de lokallere giden yükü azaltır.

Bunu iki parçayla yaptık. Bu yapıya literatürde RAG (Retrieval-Augmented Generation, *getirmeyle güçlendirilmiş üretim*) deniyor (Lewis vd., 2020):

1. **Getirme (retrieval):** Turist soruyu yazarken arşivde anlamca benzer sorular aranır.
   - "Benzer cevaplar" listesi gösterilir.
   - Neredeyse aynı soru zaten cevaplanmışsa göndermeden önce "Bu soru daha önce soruldu" uyarısı çıkar.
2. **Özet (generation):** Listenin altında, listedeki **insan cevaplarını** toplayan en çok 3 cümlelik bir özet gösterilir.

**Ürün vaadiyle sınır:** Özet yeni bilgi üretmez ve soruyu kendisi cevaplamaz. Her cümle hangi insan cevabından alındığını gösterir. Kaynağa bağlanamayan cümle atılır. Kaynaklar soruyla ilgili değilse özet hiç gösterilmez. Arayüzde "Otomatik özet" diye, insan cevabından ayrı biçimde durur.

## 2. Literatür

| Konu | Kaynak | Bize etkisi |
|---|---|---|
| RAG | Lewis vd. (2020), *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks*, NeurIPS; Gao vd. (2023), *Retrieval-Augmented Generation for Large Language Models: A Survey*, arXiv:2312.10997 | Üretimi getirilen belgelere dayandırmak, modelin "uydurmasını" azaltır. Biz bir adım ileri gidip özeti **sadece** getirilen insan cevaplarıyla sınırladık. |
| Kelime tabanlı arama | Robertson ve Zaragoza (2009), *The Probabilistic Relevance Framework: BM25 and Beyond* | Bugünkü tam metin aramamız bu ailedendir. Farklı kelimelerle sorulan aynı soruyu kaçırır. |
| Yoğun (vektör) arama | Karpukhin vd. (2020), *Dense Passage Retrieval for Open-Domain Question Answering*, EMNLP | Metin anlam vektörüne çevrilip benzerliğe göre aranır; eş anlamlılarda başarılıdır. |
| Arama modellerinin karşılaştırılması | Thakur vd. (2021), *BEIR*, NeurIPS Datasets & Benchmarks; Muennighoff vd. (2023), *MTEB*, EACL | Bir modelin başarısı alana göre çok değişir. Bu yüzden **kendi verimizde** ölçmek gerekir; genel sıralamaya güvenilmez. |
| Çok dilli embedding | Chen vd. (2024), *BGE M3-Embedding*, arXiv:2402.03216 | Türkçe dahil 100'den fazla dilde eğitilmiş; seçtiğimiz model. |
| Sıralama birleştirme | Cormack, Clarke ve Büttcher (2009), *Reciprocal Rank Fusion…*, SIGIR | Kelime ve vektör aramasını birleştirmenin yaygın yolu (RRF). Denedik; bizim verimizde işe yaramadı (bkz. 4.1). |
| Yaklaşık en yakın komşu | Malkov ve Yashunin (2020), *HNSW*, IEEE TPAMI | pgvector'daki index; milyonlarca vektörde de hızlı arama sağlar. |
| Yinelenen soru tespiti | Nakov vd. (2017), *SemEval-2017 Task 3: Community Question Answering* | Topluluk soru-cevap sitelerinde yeni sorunun eski bir soruyla aynı olup olmadığını bulma problemi; "bu soru daha önce soruldu" uyarısı bunun karşılığı. |
| Uydurma (hallucination) | Ji vd. (2023), *Survey of Hallucination in Natural Language Generation*, ACM Computing Surveys | Dil modelleri kaynakta olmayan bilgiyi akıcı biçimde yazabilir. Özetin her cümlesini kaynağa bağlamamızın sebebi bu. |
| Kaynağa bağlılık ölçümü | Rashkin vd. (2023), *Measuring Attribution in Natural Language Generation Models*, Computational Linguistics; Es vd. (2024), *RAGAS*, EACL Demo | Bir cümlenin kaynakta desteklenip desteklenmediğini ölçmek ("sadakat"). Benchmark'ımızın özet bölümü bu tanımı kullanır. |
| Modelin model tarafından değerlendirilmesi | Zheng vd. (2023), *Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena*, NeurIPS Datasets & Benchmarks | Hakem modeller pratik ama yanlı olabilir; özellikle kendi çıktılarını kayırabilir. Bu yüzden hakem sonucunu ekibin elle puanlamasıyla karşılaştırıyoruz. |

## 3. Yöntem

### 3.1 Veri seti
Kendi hazırladığımız, ürüne birebir uyan Türkçe veri seti (`bench/rag/`):
- **Arşiv:** İstanbul'un 10 semtinde, 6 konuda 64 soru ve yerel cevabı.
- **59 test sorusu:**
  - **32 yinelenen:** Arşivdeki bir sorunun başka kelimelerle, Türkçe karakter olmadan ya da günlük dille sorulmuş hâli.
  - **15 ilgili:** Birden fazla arşiv cevabının işe yaradığı genel sorular ("İstanbul'da kahvaltı için semt önerisi?").
  - **12 negatif:** Arşivde karşılığı olmayan sorular. Bunların bir kısmı ortak kelime içeren zor örnekler ("Kadıköy'de balık **tutmak** için olta" ile arşivdeki "Kadıköy'de balık **yemek**").

Veri seti Claude ile taslak olarak hazırlandı; etiketleri ekip gözden geçirecek.

### 3.2 Ölçüler
- **Hit@1 / Hit@3:** İlk 1 / ilk 3 sonuçta en az bir doğru cevap var mı?
- **MRR:** İlk doğru sonucun sırasının tersinin ortalaması. 1 = hep ilk sırada.
- **P@3 / R@3:** İlk 3'teki doğruların oranı ve doğruların kaçının ilk 3'e girdiği. Çoğu soruda tek doğru cevap olduğu için P@3'ün üst sınırı düşüktür; asıl ölçü Hit ve MRR.
- **Gösterim eşiği:** Bu benzerliğin altındaki sonuçlar gösterilmez. Amaç: negatif sorularda hiçbir şey göstermemek, ilgili sorularda doğru cevabı kaçırmamak.
- **Yinelenen uyarısı:** Kesinlik (uyarı verildiğinde gerçekten aynı soru mu) ve duyarlılık (aynı soruların kaçında uyarı verildi). Yanlış uyarı turisti soru sormaktan vazgeçirebileceği için kesinlik öncelikli.
- **Özet:** Sadakat (cümle kaynakta destekleniyor mu), çekinme (alakasız kaynakta özet yazmıyor mu) ve süre.

Benchmark ürünün kendi kodunu (`packages/core/src/rag`) gerçek Postgres + pgvector üzerinde çalıştırır. Ayrı bir kopya ölçülmez.

### 3.3 Ortam
Tek dizüstü bilgisayar: AMD Ryzen 5 5600H, 13 GB bellek, NVIDIA RTX 3060 Laptop (6 GB). Getirme benchmark'ı ve 4 modelli karşılaştırma sadece işlemciyle yapıldı (o sırada ekran kartı sürücüsü çalışmıyordu); seçilen modelin son ölçümü ekran kartıyla.

## 4. Sonuçlar

### 4.1 Getirme
| Yapılandırma | Hit@1 | Hit@3 | P@3 | R@3 | MRR | Yinelenen ilk sırada | Süre p50 / p95 |
|---|---|---|---|---|---|---|---|
| Tam metin (bugünkü) | 48,9 | 72,3 | 31,2 | 57,1 | 0,641 | 43,8 | 1 / 3 ms |
| **Vektör · bge-m3 · soru** | **97,9** | **100** | 46,8 | 88,7 | **0,989** | **100** | 133 / 210 ms |
| Vektör · bge-m3 · soru+cevap | 97,9 | 100 | 45,4 | 87,5 | 0,989 | 100 | 147 / 292 ms |
| Hibrit (RRF) · bge-m3 · soru | 72,3 | 95,7 | 41,8 | 82,7 | 0,839 | 71,9 | 181 / 317 ms |
| Vektör · granite-278m · soru | 78,7 | 91,5 | 39,7 | 79,7 | 0,854 | 87,5 | 58 / 102 ms |
| Hibrit (RRF) · granite-278m · soru | 70,2 | 89,4 | 38,3 | 75,4 | 0,804 | 78,1 | 73 / 164 ms |

(Yüzdeler; süre sorgu başına, sorgu vektörünün hesaplanması dahil.)

- **Vektör araması, tam metni açık farkla geçiyor.** İlk sonucun doğru olma oranı %49'dan %98'e çıkıyor. Tam metin, başka kelimelerle sorulan soruyu ve Türkçe karakter kullanılmadan yazılan soruyu çoğunlukla kaçırıyor.
- **Hibrit arama beklentinin aksine kötüleştirdi.** Literatürde hibritin çoğu zaman iyi sonuç verdiği bildiriliyor (Thakur vd., 2021). Bizim verimizde tam metin araması ortak kelimeler ("Kadıköy", "yer") üzerinden alakasız kayıtları yukarı taşıyor. Bu, kendi verimizde ölçmenin neden gerekli olduğunu gösteriyor.
- **granite-278m daha hızlı ama belirgin şekilde daha az isabetli.** bge-m3 seçildi.

**Eşikler.** İki kullanım için iki farklı yapılandırma en iyi sonucu verdi:

| Kullanım | Seçim | Sonuç |
|---|---|---|
| Benzer cevaplar listesi | soru+cevap vektörü, benzerlik ≥ 0,60 | İlgili cevap ilk 3'te: %78,7 · negatif sorularda gösterilen: %0 |
| "Bu soru daha önce soruldu" | soru vektörü, benzerlik ≥ 0,80 | Kesinlik %96,4 · duyarlılık %84,4 |

Liste için cevabın kelimeleri de işe yarıyor; uyarı için ise "aynı **soru** mu" önemli. Bu yüzden her arşiv kaydı için iki vektör saklıyoruz. Sorgu yine tek bir kez vektöre çevriliyor.

### 4.2 Özet
Dört yerel model, aynı kaynaklardan özet yazdı. Örneklem 30 sorgu: 15 ilgili, 5 yinelenen ve 10 negatif. Hakem modeli qwen2.5:7b, ekran kartı yok.

| Model | Özet yazdı (kaynağı olan pozitif sorgu) | Alakasız kaynakta çekindi | Cümle sadakati (hakem) | Tamamen kaynaklı özet | Süre p50 / p95 |
|---|---|---|---|---|---|
| qwen2.5:3b | %20 | %80 | %75,0 | %50,0 | 3,6 / 17,3 sn |
| **gemma3:4b** | **%80** | **%90** | **%93,3** | **%87,5** | 11,9 / 28,9 sn |
| qwen2.5:7b (hakemle aynı model) | %70 | %90 | %63,6 | %57,1 | 7,6 / 32,4 sn |
| qwen3:4b | %100 | **%0** | %72,2 | %50,0 | 8,9 / 27,0 sn |

- **gemma3:4b seçildi.** Hem en sadık özetleri yazıyor hem de alakasız kaynakta en tutarlı çekiniyor.
- **qwen3:4b alakasız kaynakta bile her seferinde özet yazdı.** "Diş hekimi" sorusuna Kadıköy'deki lokanta cevaplarını özetlemek, ürün için en tehlikeli davranış. Özet yazma oranının yüksek olması tek başına iyi bir işaret değil.
- **qwen2.5:3b ilgili sorularda da çoğunlukla çekindi.** Ayrıca serbest metin istendiğinde kaynak numaralarını yanlış yere koyuyordu; çıktıyı JSON şemasıyla istememizin sebebi buydu.
- **Hakem önyargısı.** qwen2.5:7b kendi özetlerini değerlendirdiği hâlde düşük puan aldı. Literatürde hakemin kendi çıktısını kayırdığı bildiriliyor (Zheng vd., 2023); burada tersi görüldü. Yine de hakem sonuçları elle puanlamayla doğrulanmalı.
- **Örneklem küçük.** 20 pozitif sorgunun sadece 10'unda liste eşiği (0,60) geçildi, özet ancak bunlarda üretilebildi. Yani karşılaştırmada model başına yaklaşık 10 özet değerlendirildi. Seçilen model bu yüzden bütün 59 sorguyla ayrıca ölçüldü:

**gemma3:4b, bütün sorgular** (59 sorgu; 37 pozitif sorgunun kaynağı var; 35 özet hakemden geçti):

| Ölçü | Değer |
|---|---|
| Özet yazdı (kaynağı olan pozitif sorgu) | %94,6 |
| Alakasız kaynakta çekindi | %100 (12/12) |
| Cümle sadakati (hakem) | %91,2 |
| Tamamen kaynaklı özet (hakem) | %82,9 |
| Süre p50 / p95, ekran kartı (RTX 3060 Laptop, 6 GB) | **1,3 / 3,4 sn** |
| Süre p50 / p95, sadece işlemci (Ryzen 5 5600H) | 9,1 / 20,2 sn |

Ekran kartı özeti yaklaşık 7 kat hızlandırıyor ve kullanılabilir hâle getiriyor. Yayında ekran kartlı bir sunucu öneriyoruz.

Modelin sıcaklık değeri düşük (0,1) olsa da sonuçlar koşudan koşuya biraz oynuyor. Aynı ayarla işlemcide yapılan koşuda çekinme %91,7, ekran kartında %100 çıktı; işlemci ile ekran kartı arasındaki sayısal farklar küçük sapmalara yol açabiliyor.

**Elle puanlama** (`bench/rag/results/summary-manual-gemma3-4b-all-2026-12-01.csv`; 35 özet; Mali puanladı, hakem sütunu gizli):

| Ölçü | Sonuç |
|---|---|
| İnsana göre kaynağa sadık özet | 32/35 (%91,4) |
| Hakeme göre kaynağa sadık özet | 29/35 (%82,9) |
| İnsan–hakem uyumu | 32/35 (%91,4), Cohen's κ = 0,62 |
| Fayda (1-5) ortalaması | 4,34 (23 özet 5 aldı) |

- **Hakem fazla katı ama hata kaçırmıyor.** İnsanın sadakatsiz bulduğu 3 özetin üçünü de yakaladı. Kaynağı neredeyse kelimesi kelimesine aktaran 3 özete ise haksız yere "sadakatsiz" dedi.
- **İnsanın bulduğu 3 hatanın türü: çarpıtma.**
  - Moda–Fenerbahçe yürüyüş süresi, Moda'ya yürüyüş süresi olarak sunulmuş.
  - "13:00'ten sonra azalıyor, erken git" bilgisi "13:00'ten sonra git" hâline gelmiş.
  - "19:00'dan sonra kalabalık" bilgisi "19:00'dan sonra yiyebilirsin" hâline gelmiş.

  Özet kaynaktaki kelimeleri kullanıyor ama anlamı değiştiriyor. Literatürde de en sık bildirilen uydurma türü bu (Ji vd., 2023).
- **Görünüşle ilgili bir hata da bulundu ve düzeltildi.** Model 35 özetin 25'inde cümlenin içine "Kaynak: 1." diye yazıyordu. Kaynak bilgisi zaten ayrı geldiği için denetim artık bunu temizliyor (`domain/summary.ts`, testli).

## 5. Mimari

- **Sağlayıcılar arayüz arkasında.** `EmbeddingProvider` ve `TextGenerator` (`packages/core/src/rag/providers.ts`). Bugün Ollama'da yerel model kullanılıyor; bir API'ye geçmek tek bir dosya eklemek demek.
- **İndeksleme worker'da.** Arşive eklenen ya da metni değişen cevaplar 10 saniyede bir vektöre çevrilir. İstek sırasında sadece turistin sorusunun vektörü hesaplanır.
- **Vektörler Postgres'te (pgvector).** Ayrı bir vektör veritabanı yok, bu da yönetilecek parça sayısını artırmıyor. Index HNSW. Her vektörün yanında model adı saklanıyor; model değiştirmek veri kaybettirmiyor.
- **Dayanıklılık.** Ollama kapalıysa arama tam metne düşer ve özet gösterilmez. Sistemin geri kalanı etkilenmez (ADR-037 ile aynı ilke).
- **Özet denetimi `domain`'de.** Model çıktıyı bir JSON şemasıyla verir: her cümle ve kaynak numaraları. Denetim geçersiz kaynağı ve kaynaksız cümleyi atar; hiçbir şey kalmazsa özet gösterilmez. Bu kural, modelden bağımsız olarak testlerle güvence altında.
- **Kişisel veri.** Model yerel çalıştığı için hiçbir metin dışarı gitmez. Modele sadece turistin sorusu ve arşivdeki herkese açık cevaplar verilir.

## 6. Ölçeklenebilirlik (devam ediyor)

- **Vektör index'i.** Liste araması için kullanılan soru+cevap vektörlerinin index'i ilk sürümde eksikti; arama bütün tabloyu tarıyordu. Eklendi. 20.000 vektörde, aramaların %90'ını eleyen şehir filtresiyle: index'siz 146 ms, index'le 16,6 ms. pgvector'un yinelemeli taraması (`hnsw.iterative_scan`), filtre yüzünden eksik sonuç dönmesini önlüyor.
- **Sorgu embedding önbelleği.** Turist yazarken aynı metin tekrar tekrar vektöre çevriliyordu. Vektörler artık Redis'te bir saat saklanıyor (float32, vektör başına 4 KB). Boşluk ve büyük/küçük harf farkı aynı kayda düşüyor; Redis yoksa doğrudan modele gidiliyor.
- **Özet önbelleği.** Aynı soru ve aynı kaynak cevaplar için özet 24 saat saklanıyor; model bir daha çalışmıyor. Bir cevap düzenlenirse anahtar değişiyor, yani eski özet kullanılmıyor. Modelin çekindiği durumlar da saklanıyor, geçici hatalar saklanmıyor.
- **Eşzamanlılık sınırı.** Her api kopyası aynı anda en çok 2 özet üretiyor (`SUMMARY_MAX_CONCURRENCY`). Fazlası beklemeden "özet yok" alıyor. Özet isteğe bağlı bir özellik; kuyrukta bekleyip zaman aşımına düşmesi kullanıcıya bir şey kazandırmaz ve modeli boğar. Liste bu sınırdan etkilenmiyor.
- **Birden fazla Ollama kopyası.** Ollama durum tutmadığı için çoğaltılabiliyor. `OLLAMA_URL` virgülle birden fazla adres alıyor; api ve worker istekleri kopyalara sırayla dağıtıyor ve hata veren kopyayı atlıyor, ayrı bir yük dengeleyici gerekmiyor. Her kopya modeli kendi belleğine yüklediği için (ekran kartıyla kopya başına bir kart) önce önbellekler devreye giriyor, kopya eklemek ikinci adım.
- **RAG yük testi** (`load/rag.js`; ilk koşu 2026-12-04, sayılar 2026-12-06 tekrar koşusundan).
  - Senaryo: her turist oturumu soruyu yazarken 3 kez benzer cevap arıyor (12 karakter, 20 karakter, tam metin), sonra özeti istiyor.
  - Yük: saniyede 2 oturum, 60 sn. Önce önbellek boşken, hemen ardından önbellek doluyken.
  - Ortam: tek api kopyası, tek Ollama (RTX 3060 Laptop), özet sınırı 2. "Özet yok" sebepleri api günlüğünden sayıldı.

| | Önbellek boş | Önbellek dolu |
|---|---|---|
| Benzer cevap araması p50 / p95 | 12 / 40 ms | 7 / 21 ms |
| Özet gösterildi | 50/78 (%64) | 66/72 (%92) |
| Gösterilmeyen özet: eşzamanlılık sınırı / model çekindi | 23 / 5 | 4 / 2 |
| Tam metne düşen arama | 0 | 0 |
| Hata | %0 | %0 |

  - Önbellek boşken tek ekran kartı gelen bütün özetlere yetişemiyor; fazlası eşzamanlılık sınırına takılıp beklemeden "özet yok" alıyor. Tasarlandığı gibi: liste ve arama yavaşlamadı.
  - Önbellek dolduğunda özetlerin %92'si gösterildi, arama p95 21 ms.
  - Düzeltme: 2026-12-04 koşusunun yazımında "özet yok"ların "58'inden 55'i sınırdan" deniyordu; 58 ve 55 iki koşunun toplamıydı. O koşunun ayrımı: önbellek boşken 48 gösterilmeyen (47 sınır, 1 çekinme), doluyken 10 (8 sınır, 2 çekinme).
  - 2026-12-06'daki ilk tekrar denemesi geçersiz sayıldı: modeller günlerdir boştaydı ve bütün embedding istekleri 3 sn zaman aşımına düştü (arama tam metne geçti, hata yok). Hemen ardından yapılan koşu temizdi (yukarıdaki tablo).
  - Daha fazla özet için Ollama kopyası eklenir (`OLLAMA_URL` virgülle); kopya başına yaklaşık 1 özet/sn eklenir. Arama tarafı ucuz ölçekleniyor, çünkü sorgu vektörü önbellekte ve vektör araması Postgres'te index'li.


## 7. Sınırlar ve sonraki adımlar
- **Veri seti küçük** (64 arşiv kaydı, 59 sorgu) ve eşikler aynı veri üzerinde seçildi. Sonuçlar iyimser olabilir. Sonraki adımlar:
  - Ayrı bir test kümesi.
  - Gerçek kullanım verisi.
  - Genel karşılaştırma için STSb-TR (Beken Fikri vd., 2021) gibi açık bir Türkçe benzerlik veri seti.
- **Veri setini aynı kişi yazdı ve test soruları arşivi bilerek yazıldı.** Elle puanlamada da görüldü: sorular cevabı arşivde olacak şekilde seçilmiş gibi. Yinelenen sorular arşivdeki sorularla aynı yazım tarzını taşıyor. Gerçek kullanımda turist arşivde karşılığı olmayan, daha dağınık sorular soracak. Bu yüzden getirme ve özet sonuçları iyimser.
- **Arşiv küçük (64 kayıt).** Genel sorularda ("İstanbul'da kahvaltı için semt?") özetin dayanacağı içerik az; özet sadık kalsa da cevap sınırlı kalıyor. Arşiv büyüdükçe özetin faydası artar.
- **Önerilen düzeltme:** Arşivi hiç görmemiş biri (ekipten ya da gerçek kullanıcılardan) bağımsız bir test kümesi yazsın, ölçüm onunla tekrarlansın.
- **Süre.** Özet ekran kartıyla 1-3 sn, sadece işlemciyle 9-20 sn. Yayında ekran kartlı sunucu gerekir. Özet listeden sonra ayrı bir istekle yüklendiği için listeyi bekletmez.

## 8. Nasıl tekrarlanır
```bash
docker compose --profile ai up -d               # Postgres (pgvector), Ollama, modeller (ilk seferde ~4 GB)
# NVIDIA kartı varsa: docker compose -f docker-compose.yml -f docker-compose.gpu.yml --profile ai up -d
pnpm --filter @lokale/bench rag:retrieval       # getirme benchmark'ı
pnpm --filter @lokale/bench rag:summary         # özet benchmark'ı (işlemcide uzun sürer)
```
Bench veritabanı (`BENCH_DATABASE_URL`, varsayılan `lokale_bench`) her çalıştırmada sıfırlanır.
