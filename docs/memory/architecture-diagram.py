# Mimari diyagramını (architecture-diagram.svg) üretir. Kutuların yeri elle verilir.
# Değiştirdikten sonra: python3 docs/memory/architecture-diagram.py docs/memory/architecture-diagram.svg
# Mimari diyagramı: elle yerleştirilmiş SVG
import html, sys
W, H = 1400, 1010
INK, GRAY, BLUE, GREEN, S3C = "#111", "#666", "#2f5bd3", "#2e7d32", "#8a6d00"
out = []
def esc(t): return html.escape(t, quote=False)
def text(x, y, s, size=13, weight="normal", fill=INK, anchor="middle", italic=False):
    st = ' font-style="italic"' if italic else ""
    out.append(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}"{st}>{esc(s)}</text>')
def box(x, y, w, h, title, lines, stroke=INK, fill="#fff", badge=None, sub=None):
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{stroke}" stroke-width="1.6"/>')
    cx = x + w / 2
    text(cx, y + 26, title, 16, "bold")
    if badge:
        out.append(f'<rect x="{x+w-46}" y="{y+10}" width="36" height="20" rx="10" fill="{stroke}"/>')
        text(x + w - 28, y + 24, badge, 12, "bold", "#fff")
    yy = y + 44
    if sub: text(cx, yy, sub, 12, "normal", GRAY, italic=True); yy += 20
    for l in lines:
        bold = l.startswith("!")
        text(cx, yy, l.lstrip("!"), 13, "bold" if bold else "normal"); yy += 18
def cyl(x, y, w, h, title, lines, stroke=INK, fill="#f6f6f6", sub=None):
    ry = 12
    out.append(f'<path d="M{x},{y+ry} A{w/2},{ry} 0 0 1 {x+w},{y+ry} V{y+h-ry} A{w/2},{ry} 0 0 1 {x},{y+h-ry} Z" fill="{fill}" stroke="{stroke}" stroke-width="1.6"/>')
    out.append(f'<path d="M{x},{y+ry} A{w/2},{ry} 0 0 0 {x+w},{y+ry}" fill="none" stroke="{stroke}" stroke-width="1.6"/>')
    cx = x + w / 2
    text(cx, y + 46, title, 16, "bold")
    yy = y + 64
    if sub: text(cx, yy, sub, 12, "bold", stroke); yy += 20
    for l in lines: text(cx, yy, l, 13); yy += 18
def path(pts, color=INK, dash=False, start=False, end=True, width=1.8):
    d = "M" + " L".join(f"{a},{b}" for a, b in pts)
    da = ' stroke-dasharray="7 5"' if dash else ""
    mk = color.strip("#")
    me = f' marker-end="url(#a{mk})"' if end else ""
    ms = f' marker-start="url(#s{mk})"' if start else ""
    out.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{width}"{da}{me}{ms} stroke-linejoin="round"/>')
def label(x, y, s, color=INK, anchor="middle"):
    lines = s.split("|")
    for i, l in enumerate(lines):
        out.append(f'<text x="{x}" y="{y + i*15}" font-size="12" fill="{color}" text-anchor="{anchor}" stroke="#fff" stroke-width="4" paint-order="stroke" stroke-linejoin="round">{esc(l)}</text>')

# --- başlık
text(30, 34, "Lokale Sor · sistem mimarisi", 20, "bold", anchor="start")
text(30, 56, "Servisler birbirini çağırmaz; Postgres ve Redis üzerinden haberleşir. ×N kutular durumsuzdur, kopya eklenerek ölçeklenir.", 13, fill=GRAY, anchor="start")

# --- tarayıcı ve caddy
box(560, 80, 280, 86, "Tarayıcı", ["Next.js uygulaması · TanStack Query", "tek EventSource bağlantısı"])
box(560, 200, 280, 86, "Caddy", ["tek adres · otomatik HTTPS", "least_conn yük dağıtımı · sağlık kontrolü"])

# --- servis paneli
out.append(f'<rect x="40" y="330" width="1320" height="250" rx="14" fill="#f3f6fe" stroke="#c9d4f4" stroke-dasharray="6 4"/>')
text(56, 352, "DURUMSUZ SERVİSLER", 12, "bold", BLUE, "start")
box(60, 365, 240, 200, "web", ["sayfa ve JS dosyalarını verir", "veri yok, iş kuralı yok", "", "ölçek: kopya ya da CDN"], BLUE, "#fff", "×N", "Next.js")
box(340, 365, 300, 200, "api", ["doğrulama, oturum, iş kuralı", "tek transaction · SKIP LOCKED", "Idempotency-Key (aynı transaction)", "RAG: sorgu vektörü + özet", "kopya başına en çok 2 özet"], BLUE, "#fff", "×N", "Fastify + core")
box(680, 365, 300, 200, "worker", ["süre işi → yeniden atama", "yedek tarama · 15 sn", "local_stats yenileme · 5 dk", "arşiv vektörleri · 10 sn", "tekrar anahtarı temizliği · 1 sa"], BLUE, "#fff", "×N", "BullMQ + core · kullanıcıyla konuşmaz")
box(1020, 365, 320, 200, "realtime", ["açık SSE bağlantılarını tutar", "JWT'yi imzadan doğrular", "veritabanına gitmez, veri taşımaz", "", "1 kopya: 5000 bağlantı, 172 MB"], BLUE, "#fff", "×N", "Fastify, Server-Sent Events")

# --- veri paneli
out.append(f'<rect x="40" y="690" width="1320" height="230" rx="14" fill="#f7f7f7" stroke="#d6d6d6" stroke-dasharray="6 4"/>')
text(56, 712, "VERİ VE MODEL KATMANI", 12, "bold", GRAY, "start")
cyl(60, 722, 230, 186, "S3 deposu", ["avatarlar (256×256 webp)", "geliştirmede SeaweedFS", "yayında S3 + CDN"], S3C, "#fffbea", "dosyalar")
box(320, 728, 250, 176, "Ollama", ["bge-m3 · embedding", "gemma3:4b · özet", "OLLAMA_URL=h1,h2,…", "sırayla dağıtır, hatalıyı atlar"], GREEN, "#f1f8ee", "×N", "yerel dil modeli")
cyl(600, 722, 320, 186, "PostgreSQL + pgvector", ["kullanıcı · soru · atama · cevap", "idempotency_keys · local_stats", "vektörler: HNSW index ×2"], INK, "#f6f6f6", "TEK DOĞRU KAYNAK")
cyl(960, 722, 380, 186, "Redis", ["① pub/sub: evt:* sinyalleri", "② BullMQ: süre işleri kuyruğu", "③ önbellek: sorgu vektörü 1 sa, özet 24 sa"], BLUE, "#eef3ff", "HIZLANDIRICI · düşerse sistem doğru çalışır")

# --- tarayıcı ↔ caddy
path([(700, 166), (700, 198)]); label(724, 186, "HTTPS", anchor="start")
# caddy → servisler (bus y=310)
path([(640, 286), (640, 308), (240, 308), (240, 363)]); label(250, 326, "/", anchor="start")
path([(690, 286), (690, 363)]); label(698, 326, "/api", anchor="start")
path([(760, 286), (760, 308), (1180, 308), (1180, 363)], BLUE, dash=True); label(1170, 326, "/events · SSE, açık kalır", BLUE, "end")
# realtime → tarayıcı (sağdan yukarı)
path([(1320, 365), (1320, 123), (842, 123)], BLUE, dash=True); label(1070, 117, "event: changed · veri taşımaz", BLUE)
# tarayıcı → S3 (soldan aşağı)
path([(558, 123), (24, 123), (24, 815), (58, 815)], S3C); label(290, 117, "avatar görselini doğrudan okur", S3C)

# --- api ve worker → veri (şeritler y=605..675)
path([(370, 565), (370, 610), (230, 610), (230, 720)], S3C); label(300, 604, "avatar yaz / sil", S3C)
path([(430, 565), (430, 726)], GREEN); label(436, 650, "sorgu vektörü, özet", GREEN, "start")
path([(610, 565), (610, 640), (700, 640), (700, 720)]); label(655, 634, "SQL", INK)
path([(590, 565), (590, 596), (1160, 596), (1160, 720)], BLUE); label(1168, 636, "commit'ten sonra:|sinyal + süre işi|önbellek", BLUE, "start")
path([(780, 565), (780, 720)]); label(788, 640, "SQL · SKIP LOCKED|advisory kilit", INK, "start")
path([(710, 565), (710, 668), (540, 668), (540, 726)], GREEN); label(625, 662, "arşiv vektörleri", GREEN)
path([(970, 567), (970, 720)], BLUE, start=True); label(978, 640, "süre işini alır|sinyal yayınlar", BLUE, "start")
path([(1300, 720), (1300, 567)], BLUE, dash=True); label(1308, 640, "evt:*|aboneliği", BLUE, "start")

# --- açıklama
ly = 950
items = [(INK, False, "istek / SQL"), (BLUE, False, "Redis: yayın, kuyruk, önbellek"), (BLUE, True, "anlık bildirim yolu"), (GREEN, False, "model çağrısı"), (S3C, False, "dosya")]
x = 40
for c, d, t in items:
    path([(x, ly), (x + 36, ly)], c, dash=d); text(x + 44, ly + 4, t, 13, anchor="start"); x += 60 + 7.2 * len(t) + 30
text(40, ly + 36, "Redis düşerse: istek beklemez (1,5 sn zaman aşımı + 5 sn devre kesici), yeniden atama worker'ın yedek taramasıyla en çok 15 sn gecikir. Ollama düşerse: tam metin arama, özet yok.", 12.5, fill=GRAY, anchor="start")

defs = "".join(
    f'<marker id="a{c.strip("#")}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="{c}"/></marker>'
    f'<marker id="s{c.strip("#")}" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M10,0 L0,5 L10,10 z" fill="{c}"/></marker>'
    for c in (INK, BLUE, GREEN, S3C))
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Helvetica, Arial, sans-serif">'
       f'<defs>{defs}</defs><rect width="{W}" height="{H}" fill="#fff"/>' + "".join(out) + "</svg>")
open(sys.argv[1], "w", encoding="utf-8").write(svg)
