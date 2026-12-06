// Rapor ve sunum için uygulamanın güncel ekran görüntüleri (mock veri, temiz seed).
// Senaryoyu baştan sona oynatır: turist ve lokal aynı tarayıcı bağlamında iki sekme (mock verisi localStorage'da
// paylaşılır, oturum sekmeye özel). Telefon (390 px) ve masaüstü (1440 px) için ayrı ayrı çeker.
//
// Çalıştırma (repo kökünden):
//   1) Mock modunda web'i aç:  pnpm --filter @lokale/web dev        (NEXT_PUBLIC_DATA_SOURCE=mock, http://localhost:3000)
//   2) pnpm --filter @lokale/web exec node scripts/ekran-goruntuleri.mjs
// Çıktı: docs/screenshots/{telefon,masaustu}/NN-ad.png ve docs/screenshots/README.md (liste).
// Ortam: BASE_URL (varsayılan http://localhost:3000), E2E_CHROMIUM (sistem Chromium yolu, isteğe bağlı).
// Bir adım başarısız olursa o görüntü atlanır, betik devam eder ve sonunda eksikleri listeler.
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = join(dirname(fileURLToPath(import.meta.url)), "../../../docs/screenshots");
const chromiumPath = process.env.E2E_CHROMIUM ?? (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);

const QUESTION = "Kadıköy'de öğrenci bütçesine uygun, turistik olmayan bir akşam yemeği yeri neresi?";
const REASSIGN_Q = "Moda'da gün batımını izlemek için sakin bir köşe önerir misin?";
// Seed arşivinde birebir var: "Bu soru daha önce soruldu" uyarısını ve benzer cevaplar panelini gösterir.
const DUPLICATE_Q = "Moda'da kahvaltı için turistik olmayan bir yer?";
const ANSWER = "Çarşı'nın arka sokaklarındaki esnaf lokantalarına bak, kişi başı uygun ve turist yok denecek kadar az.";

const VIEWPORTS = [
  { name: "telefon", viewport: { width: 390, height: 844 }, isMobile: true },
  { name: "masaustu", viewport: { width: 1440, height: 900 }, isMobile: false },
];

const visible = (l) => l.filter({ visible: true }).first();
const settle = (page) => page.waitForLoadState("networkidle").catch(() => {}).then(() => page.waitForTimeout(400));

async function login(page, name) {
  await page.goto(`${BASE}/demo`);
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.waitForURL(/\/(ana-sayfa|lokal\/gelen-kutusu)/);
}

/** Soruyu yazar, benzer cevap ve yinelenen uyarılarını geçer; "Sorun X'e iletildi"ye kadar götürür. */
async function ask(page, text, topic, shots) {
  await page.goto(`${BASE}/sor`);
  await page.locator("#q-text").fill(text);
  await page.getByRole("button", { name: topic, exact: true }).click();
  await settle(page);
  if (shots?.yazarken) await shots.yazarken();
  // Ekranda o an ne varsa ona göre ilerle: benzer cevaplar paneli ("Yine de sor"), yinelenen uyarısı ("Yine de gönder").
  const heading0 = page.getByRole("heading", { level: 1, name: /^Sorun .+ iletildi$/ });
  let warned = false;
  let sent = false;
  for (let i = 0; i < 8 && !(await heading0.isVisible().catch(() => false)); i++) {
    const anyway = page.getByRole("button", { name: "Yine de gönder" });
    const again = page.getByRole("button", { name: "Yine de sor" });
    const send = page.getByRole("button", { name: "Lokale gönder" });
    const dupWarning = page.getByRole("heading", { name: "Bu soru daha önce soruldu" });
    if (shots?.yinelenen && !warned && (await dupWarning.isVisible().catch(() => false))) {
      await shots.yinelenen();
      warned = true;
    }
    // isVisible beklemez; düğme yoksa hemen sıradakine geçer.
    // Önce bir kez "Lokale gönder": yinelenen uyarısı ancak o zaman çıkar; sonra "Yine de gönder" / "Yine de sor".
    if (!sent && (await send.isVisible().catch(() => false)) && (await send.isEnabled().catch(() => false))) {
      await send.click();
      sent = true;
    } else if (await anyway.isVisible().catch(() => false)) await anyway.click();
    else if (await again.isVisible().catch(() => false)) await again.click();
    else if ((await send.isVisible().catch(() => false)) && (await send.isEnabled().catch(() => false))) await send.click();
    await page.waitForTimeout(700);
  }
  const heading = page.getByRole("heading", { level: 1, name: /^Sorun .+ iletildi$/ });
  await heading.waitFor({ timeout: 20_000 });
  const localName = (await heading.innerText()).replace(/^Sorun /, "").replace(/'y?[ae] iletildi$/, "");
  if (shots?.iletildi) await shots.iletildi();
  await page.getByRole("link", { name: "Soruyu takip et" }).click();
  await page.waitForURL(/\/soru\//);
  return { localName, url: page.url() };
}

async function run({ name, viewport, isMobile }) {
  const dir = join(OUT, name);
  rmSync(dir, { recursive: true, force: true }); // eski koşudan kalan görüntüler karışmasın
  mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch(chromiumPath ? { executablePath: chromiumPath } : {});
  const context = await browser.newContext({ viewport, isMobile, hasTouch: isMobile, deviceScaleFactor: 2, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
  const tourist = await context.newPage();
  const local = await context.newPage();
  const done = [];
  const failed = [];
  let n = 0;
  // focus: telefonda ekranın dışında kalan bölümü göstermek için o öğeye kaydırır.
  const shot = async (page, slug, title, focus) => {
    const file = `${String(++n).padStart(2, "0")}-${slug}.png`;
    try {
      await settle(page);
      if (focus && isMobile) await focus.evaluate((el) => el.scrollIntoView({ block: "center" }));
      else await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(200);
      // Telefonda ekran boyutu: tam sayfa çekimde sabit alt menü sayfanın ortasında kalıyor.
      await page.screenshot({ path: join(dir, file), fullPage: !isMobile });
      done.push({ file, title });
    } catch (e) {
      failed.push(`${file}: ${e.message.split("\n")[0]}`);
    }
  };
  const step = async (label, fn) => {
    try {
      await fn();
    } catch (e) {
      failed.push(`${label}: ${e.message.split("\n")[0]}`);
    }
  };

  // Herkese açık sayfalar
  await step("tanıtım", async () => { await tourist.goto(`${BASE}/`); await shot(tourist, "tanitim", "Tanıtım sayfası"); });
  await step("giriş", async () => { await tourist.goto(`${BASE}/giris`); await shot(tourist, "giris", "Giriş"); });
  await step("kayıt", async () => { await tourist.goto(`${BASE}/kayit`); await shot(tourist, "kayit", "Kayıt"); });
  await step("demo", async () => { await tourist.goto(`${BASE}/demo`); await shot(tourist, "demo-kullanicilari", "Demo kullanıcı seçimi"); });

  // Turist: ana sayfa, benzer cevaplar + özet, yinelenen uyarısı
  await step("turist ana", async () => { await login(tourist, "Efe Genç"); await shot(tourist, "turist-ana-sayfa", "Turist ana sayfası"); });
  await step("yinelenen", async () => {
    await ask(tourist, DUPLICATE_Q, "Yerel yemek", {
      yazarken: () => shot(tourist, "sor-benzer-cevaplar-ozet", "Soru yazarken benzer cevaplar ve otomatik özet"),
      yinelenen: () => shot(tourist, "sor-yinelenen-uyari", "\"Bu soru daha önce soruldu\" uyarısı"),
    });
  });

  // Ana senaryo: soru → lokal cevaplar → turist değerlendirir
  let asked;
  await step("soru", async () => {
    asked = await ask(tourist, QUESTION, "Yerel yemek", { iletildi: () => shot(tourist, "sor-iletildi", "Soru lokale iletildi") });
    await shot(tourist, "soru-detay-bekliyor", "Soru detayı: lokalde, geri sayım");
  });
  await step("lokal", async () => {
    await login(local, asked.localName);
    await shot(local, "lokal-gelen-kutusu", "Lokal gelen kutusu, kapasite ve açık havuz");
    await local.goto(`${BASE}/bildirimler`);
    await shot(local, "lokal-bildirimler", "Lokal bildirimleri");
    await visible(local.getByRole("link", { name: "Cevapla", exact: true })).click();
    await local.waitForURL(/\/lokal\/gelen-kutusu\?soru=/);
    await visible(local.locator("#answer-text")).fill(ANSWER);
    await shot(local, "lokal-cevapla", "Lokalin cevap formu, hazır şablonlar");
    await visible(local.getByRole("button", { name: "Gönder" })).click();
    await local.getByRole("status").filter({ hasText: /Cevabın .+ gönderildi/ }).waitFor({ state: "attached" });
  });
  await step("cevaplandı", async () => {
    await tourist.bringToFront();
    await tourist.getByText(ANSWER).waitFor({ timeout: 20_000 });
    await shot(tourist, "soru-cevaplandi", "Soru detayı: insan cevabı, beğeni, değerlendirme");
    await tourist.getByRole("button", { name: "Faydalı mı? evet" }).click();
    await tourist.getByRole("button", { name: "Güvenilir mi? evet" }).click();
    await tourist.getByRole("button", { name: "Gönder" }).click();
    await tourist.getByRole("heading", { name: "Teşekkürler!" }).waitFor();
    await shot(tourist, "soru-tesekkur", "Değerlendirme sonrası teşekkür, Local Score");
  });

  // Lokalin profili (seviye, rozet, rotalar), düzenleme, arşiv, cevapları
  await step("lokal profil", async () => {
    await local.bringToFront();
    const href = await local.locator('a[href^="/profil/"]').first().getAttribute("href");
    await local.goto(`${BASE}${href}`);
    // Yeni özellik: lokal rotası. Formu doldurup yayımlar, sonra profili çeker.
    await visible(local.getByRole("button", { name: "Yeni rota" })).click();
    await visible(local.getByLabel("Rota başlığı")).fill("Kadıköy'de bir öğleden sonra");
    await visible(local.getByLabel("Rotan")).fill(
      "İskeleden başla, Çarşı'da balıkçıların arasından geç. Moda'ya yürüyüp sahilde çay iç. Akşamüstü Yeldeğirmeni'nin duvar resimlerine bak, oradaki esnaf lokantalarından birinde akşam yemeğini ye.",
    );
    await shot(local, "lokal-rota-ekle", "Lokal rota ekliyor");
    await visible(local.getByRole("button", { name: "Rotayı yayımla" })).click();
    await local.waitForTimeout(800);
    await shot(local, "lokal-profil", "Lokal profili: istatistik, seviye, rozetler, rotalar");
    await local.goto(`${BASE}/profil/duzenle`);
    await shot(local, "profil-duzenle", "Profil düzenleme");
    await local.goto(`${BASE}/lokal/arsiv`);
    await shot(local, "lokal-soru-arsivi", "Lokalin soru arşivi");
    await local.goto(`${BASE}/sorularim`);
    await shot(local, "lokal-cevaplarim", "Lokal modunda Cevaplarım");
    await local.goto(`${BASE}/ayarlar`);
    await shot(local, "ayarlar", "Ayarlar: günlük limit, semt, konular, engellenenler, gizlilik");
  });

  // Faz 3: turist ana sayfasında şehirdeki rotalar; cevabı beğenme
  await step("turist rotalar", async () => {
    await tourist.bringToFront();
    await tourist.goto(`${BASE}/ana-sayfa`);
    const route = visible(tourist.getByText("Kadıköy'de bir öğleden sonra"));
    await route.waitFor({ timeout: 10_000 });
    await shot(tourist, "turist-ana-sayfa-rotalar", "Turist ana sayfası: şehirdeki lokal rotaları", route);
    // Rotanın ayrı sayfası yok: başlığa tıklayınca metin kartın içinde açılır, yazar adı lokal profilindeki rotalara gider.
    await route.click();
    await shot(tourist, "turist-rota-acik", "Rota kartı açık: rotanın metni", route);
    await visible(tourist.locator('a[href*="#rotalar"]')).click();
    await tourist.waitForURL(/\/profil\//);
    await shot(tourist, "turist-lokal-rotalari", "Turist, lokalin profilinde rotalarını görüyor", visible(tourist.locator("#rotalar")));
  });
  await step("beğeni", async () => {
    // Soru sahibinin "faydalı" oyu zaten beğeni sayılır (düğme "Beğenildi"); bu yüzden benzer cevaplar panelinden başkasının cevabı beğenilir.
    await tourist.goto(`${BASE}/sor`);
    await tourist.locator("#q-text").fill(DUPLICATE_Q);
    await tourist.getByRole("button", { name: "Yerel yemek", exact: true }).click();
    await visible(tourist.getByRole("button", { name: /^Beğen · / })).click();
    await visible(tourist.getByRole("button", { name: /^Beğenildi · / })).waitFor();
    await shot(tourist, "cevap-begenildi", "Başka bir turistin sorusundaki cevap beğenildi (lokale XP)");
  });

  // Turist: sorularım, bildirimler, başka bir lokalin profili
  await step("turist listeler", async () => {
    await tourist.bringToFront();
    await tourist.goto(`${BASE}/sorularim`);
    await shot(tourist, "turist-sorularim", "Turistin soruları");
    await tourist.goto(`${BASE}/bildirimler`);
    await shot(tourist, "turist-bildirimler", "Turist bildirimleri");
  });

  // Yeniden atama: lokal "Bilmiyorum" der, turist yenilemeden görür
  await step("yeniden atama", async () => {
    const second = await ask(tourist, REASSIGN_Q, "Gizli mekân");
    await login(local, second.localName);
    await local.goto(`${BASE}/bildirimler`);
    await visible(local.getByRole("link", { name: "Cevapla", exact: true })).click();
    await local.waitForURL(/\/lokal\/gelen-kutusu\?soru=/);
    await visible(local.getByRole("button", { name: "Bilmiyorum, sıradakine geçsin" })).click();
    await tourist.bringToFront();
    await visible(tourist.getByText("Yeniden atandı")).waitFor({ timeout: 20_000 });
    await shot(tourist, "soru-yeniden-atandi", "Soru detayı: yeniden atandı");
  });

  await step("dev", async () => { await tourist.goto(`${BASE}/dev`); await shot(tourist, "gelistirici-paneli", "Geliştirici paneli (demo zamanı, atamalar)"); });

  await browser.close();
  return { name, done, failed };
}

const results = [];
for (const v of VIEWPORTS) {
  process.stdout.write(`${v.name}… `);
  const r = await run(v);
  results.push(r);
  process.stdout.write(`${r.done.length} görüntü${r.failed.length ? `, ${r.failed.length} sorun` : ""}` + "\n");
  for (const f of r.failed) process.stdout.write(`  - ${f}\n`);
}

const date = new Date().toISOString().slice(0, 10);
const rows = results[0].done.map((d) => `| \`${d.file}\` | ${d.title} |`);
writeFileSync(
  join(OUT, "README.md"),
  `# Uygulama ekran görüntüleri\n\nUygulamanın güncel hâli (${date}, mock veri). Onaylı tasarım görüntüleri ayrıdır: \`docs/handoff/screenshots/\`.\n` +
    `Telefon (390 px) ve masaüstü (1440 px) için aynı adlarla: \`telefon/\`, \`masaustu/\`.\n\n` +
    `**Yeniden üretmek:** \`pnpm --filter @lokale/web dev\` açıkken \`pnpm --filter @lokale/web exec node scripts/ekran-goruntuleri.mjs\` (ayrıntı: \`docs/setup.md\` → "Ekran görüntüleri").\n\n` +
    `| Dosya | Gösterdiği |\n|---|---|\n${rows.join("\n")}\n`,
);
process.stdout.write(`Çıktı: ${OUT}\n`);
