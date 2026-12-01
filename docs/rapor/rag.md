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
Tek dizüstü bilgisayar, sadece işlemci: AMD Ryzen 5 5600H, 13 GB bellek. Ekran kartının sürücüsü ölçüm sırasında çalışmıyordu. Dil modeli süreleri ekran kartıyla birkaç kat kısalır.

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
*(Benchmark çalışıyor; sonuçlar bu bölüme eklenecek.)*

## 5. Mimari

- **Sağlayıcılar arayüz arkasında.** `EmbeddingProvider` ve `TextGenerator` (`packages/core/src/rag/providers.ts`). Bugün Ollama'da yerel model kullanılıyor; bir API'ye geçmek tek bir dosya eklemek demek.
- **İndeksleme worker'da.** Arşive eklenen ya da metni değişen cevaplar 10 saniyede bir vektöre çevrilir. İstek sırasında sadece turistin sorusunun vektörü hesaplanır.
- **Vektörler Postgres'te (pgvector).** Ayrı bir vektör veritabanı yok, bu da yönetilecek parça sayısını artırmıyor. Index HNSW. Her vektörün yanında model adı saklanıyor; model değiştirmek veri kaybettirmiyor.
- **Dayanıklılık.** Ollama kapalıysa arama tam metne düşer ve özet gösterilmez. Sistemin geri kalanı etkilenmez (ADR-037 ile aynı ilke).
- **Özet denetimi `domain`'de.** Model çıktıyı bir JSON şemasıyla verir: her cümle ve kaynak numaraları. Denetim geçersiz kaynağı ve kaynaksız cümleyi atar; hiçbir şey kalmazsa özet gösterilmez. Bu kural, modelden bağımsız olarak testlerle güvence altında.
- **Kişisel veri.** Model yerel çalıştığı için hiçbir metin dışarı gitmez. Modele sadece turistin sorusu ve arşivdeki herkese açık cevaplar verilir.

## 6. Sınırlar ve sonraki adımlar
- **Veri seti küçük** (64 arşiv kaydı, 59 sorgu) ve eşikler aynı veri üzerinde seçildi. Sonuçlar iyimser olabilir. Sonraki adımlar:
  - Ayrı bir test kümesi.
  - Gerçek kullanım verisi.
  - Genel karşılaştırma için STSb-TR (Beken Fikri vd., 2021) gibi açık bir Türkçe benzerlik veri seti.
- **Veri setini aynı kişi yazdı.** Yinelenen sorular, arşivdeki sorularla aynı yazım tarzını taşıyabilir.
- **Süre.** Dil modeli işlemcide yavaş. Yayında ekran kartlı bir sunucu ya da daha küçük bir model gerekir. Özet listeden sonra ayrı bir istekle yüklendiği için listeyi bekletmez.
- **Elle puanlama.** Hakem modelin önyargısını ölçmek için 30 özetin ekip tarafından puanlanması gerekiyor (`bench/rag/results/summary-manual-*.csv`).

## 7. Nasıl tekrarlanır
```bash
docker compose --profile ai up -d               # Postgres (pgvector), Ollama, modeller (ilk seferde ~4 GB)
pnpm --filter @lokale/bench rag:retrieval       # getirme benchmark'ı
pnpm --filter @lokale/bench rag:summary         # özet benchmark'ı (işlemcide uzun sürer)
```
Bench veritabanı (`BENCH_DATABASE_URL`, varsayılan `lokale_bench`) her çalıştırmada sıfırlanır.
