# Mimari diyagramı

`architecture.md`'nin görsel hâli. Genel yapı SVG, akış diyagramları Mermaid (GitHub'da doğrudan çizilir).
`×N` olan kutular durumsuzdur, kopya sayısı artırılarak yatay ölçeklenir.

## 1. Genel yapı

![Lokale Sor sistem mimarisi](architecture-diagram.svg)

Kaynak: `architecture-diagram.py` (kutuların yeri elle verilir; değiştirince `python3 docs/memory/architecture-diagram.py docs/memory/architecture-diagram.svg`).

**Okuma:** düz ok istek ya da sorgu, kesikli ok anlık bildirim yolu. Tarayıcı sadece Caddy'ye ve (avatar için) depoya bağlanır. Servisler birbirini çağırmaz; api ile worker'ın realtime'a mesajı Redis üzerinden gider.

## 2. Bir cevabın turiste ulaşması (yazma + anlık bildirim)

```mermaid
sequenceDiagram
  autonumber
  participant L as Lokal (tarayıcı)
  participant A as api
  participant P as PostgreSQL
  participant R as Redis
  participant RT as realtime
  participant T as Turist (tarayıcı)

  T->>RT: GET /events?token=…&channels=question:42 (açık kalır)
  L->>A: POST /api/answers (Idempotency-Key)
  A->>P: BEGIN · cevap + mesaj + bildirim + tekrar anahtarı · COMMIT
  A-->>L: 200
  A->>R: PUBLISH evt:question:42 (commit'ten sonra)
  R-->>RT: sinyal (her realtime kopyası abone)
  RT-->>T: event: changed {channel: question:42}
  T->>A: GET /api/questions/42 (yetki kontrolüyle)
  A->>P: SELECT
  A-->>T: yeni cevap
```

Sinyal kaybolursa veri kaybolmaz: istemci yeniden bağlanınca, realtime yoksa da 15 sn'de bir ekranı tazeler.

## 3. Süre dolunca yeniden atama (iki yol)

```mermaid
flowchart LR
  ASK["api: soru atandı<br/>(commit)"] -- "BullMQ işi<br/>jobId = atama id" --> Q[("Redis kuyruğu")]
  Q -- "tam süre dolunca" --> W1["worker kopyası"]
  SWEEP["worker döngüsü<br/>15 sn'de bir yedek tarama"] --> W2["worker kopyası"]
  W1 --> CR["core.closeAndReassign<br/>FOR UPDATE SKIP LOCKED<br/>hâlâ bekliyorsa kapat"]
  W2 --> CR
  CR -- "sıradaki lokal" --> NEW["yeni atama + yeni süre işi"]
  CR -- "deneme sınırı aşıldı" --> POOL["açık havuz"]
  CR -- "zaten kapalı" --> NOOP["hiçbir şey yapma<br/>(tekrar güvenli)"]
```

Redis düşerse sadece üst yol durur; yedek tarama yeniden atamayı en çok 15 sn geciktirir. Birden fazla worker aynı atamayı alamaz (`SKIP LOCKED`).

## 4. RAG: arama ve özet nasıl ölçeklenir

```mermaid
flowchart TB
  U["Turist soru yazıyor"] --> A["api ×N"]
  A -- "1. normalize edilmiş metin" --> C{"Redis'te<br/>vektör var mı?"}
  C -- "var (1 sa önbellek)" --> V["sorgu vektörü"]
  C -- "yok" --> O["Ollama ×N<br/>bge-m3"]
  O --> V
  V -- "2. vektör araması" --> PG[("pgvector HNSW<br/>soru+cevap ≥ 0,60 → liste<br/>soru ≥ 0,80 → yinelenen uyarısı")]
  PG --> LIST["benzer cevaplar listesi<br/>(özet beklenmez)"]
  LIST -- "3. ayrı istek" --> S{"Redis'te<br/>özet var mı?"}
  S -- "var (24 sa)" --> SUM["kaynaklı özet"]
  S -- "yok" --> LIM{"bu api kopyasında<br/>2'den az özet mi?"}
  LIM -- "evet" --> G["Ollama ×N<br/>gemma3:4b, JSON şeması<br/>domain denetler"]
  LIM -- "hayır" --> NONE["özet yok<br/>(istek beklemez)"]
  G --> SUM

  ARCH["Cevap arşive eklendi"] --> WK["worker (10 sn)"] -- "vektörler" --> O2["Ollama"] --> PG

  O -. "Ollama düştü" .-> FT["Postgres tam metin araması<br/>özet gösterilmez"]
```

| Darboğaz | Önlem | Ölçek yolu |
|---|---|---|
| Sorgu vektörü | Redis önbelleği, aynı metin 1 sa tekrar hesaplanmaz | Ollama kopyası ekle (`OLLAMA_URL` listesine) |
| Vektör araması | HNSW index (iki tane), `iterative_scan = strict_order` | Postgres okuma replikası |
| Özet üretimi (en pahalı adım) | Önbellek 24 sa; api kopyası başına en çok 2 eşzamanlı, fazlası beklemeden "özet yok" | Ekran kartlı Ollama kopyaları |
| Arşiv indeksleme | İstek yolunda değil, worker döngüsünde | worker kopyası |

Ölçülen: önbellek dolu arama p95 16 ms; özet p50 1,3 sn (ekran kartı). Ayrıntı `docs/rapor/rag.md`.

## 5. Bileşen bileşen ölçek ve kesinti

| Bileşen | Durum tutar mı | Nasıl ölçeklenir | Düşerse |
|---|---|---|---|
| Caddy | Hayır | Önüne ikinci örnek / yük dengeleyici | Giriş durur (yayında yedekli) |
| web | Hayır | Kopya veya CDN | Sayfa açılmaz, diğer kopyalar devam eder |
| api | Hayır | Kopya ekle (1 → 4 kopya: 135 → 252 soru/sn) | Caddy o kopyayı atlar |
| realtime | Sadece açık bağlantılar | Kopya ekle; her kopya `evt:*`'e abone (1 kopya: 5000 bağlantı, 172 MB) | İstemci 15 sn'de bir tazeler |
| worker | Hayır | Kopya ekle; `SKIP LOCKED` ve advisory kilit çift işi önler | Diğer kopya; yoksa yeniden atama bekler |
| PostgreSQL | Evet (tek doğru kaynak) | Dikey, okuma replikası; ileride şehre göre bölme | Sistem durur (yayında yedekli Postgres) |
| Redis | Hayır (her şey yeniden üretilebilir) | Tek örnek yeterli; yayında Sentinel | Anlıklık durur, doğruluk korunur (1,5 sn zaman aşımı + 5 sn devre kesici, yedek tarama) |
| S3 deposu | Evet (görseller) | Yönetilen S3 + CDN | Avatar görselleri açılmaz, geri kalan her şey çalışır |
| Ollama | Hayır | Kopya ekle (`OLLAMA_URL`), ekran kartı | Tam metin arama, özet yok |
