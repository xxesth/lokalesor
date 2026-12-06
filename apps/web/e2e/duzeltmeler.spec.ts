// Keşif testinde (2026-11-29) bulunan hataların geri gelmemesi için.
import { expect, test } from "@playwright/test";
import { ask, login, openFromNotification, visible } from "./helpers";

test("uzun metin: sınırdan fazlası yazılamaz, sayaç Türkçe ve görünür", async ({ page }) => {
  await login(page, "Efe Genç");
  await page.goto("/sor");
  const q = page.locator("#q-text");
  await q.fill("a".repeat(450));
  await expect(page.getByText("450/500")).toBeVisible();
  await q.fill("b".repeat(600));
  await expect(q).toHaveValue("b".repeat(500));
  await expect(page.getByText("500/500")).toBeVisible();
  await expect(page.getByText(/Too big|expected string/)).toHaveCount(0);
});

test("cevap yazarken süre dolarsa uyarı çıkar, yazılan metin kaybolmaz", async ({ context }) => {
  // /dev paneline (zamanı ileri sarma) dayanır; yayındaki adreste panel yoksa atlanır.
  test.skip(!!process.env.E2E_BASE_URL && !process.env.E2E_DEV_PANEL, "yayındaki adreste /dev paneli yok (E2E_DEV_PANEL=1 ile zorla)");
  const tourist = await context.newPage();
  const local = await context.newPage();
  const dev = await context.newPage();
  await login(tourist, "Efe Genç");
  const { localName } = await ask(tourist);

  await login(local, localName);
  await openFromNotification(local);
  const draft = "Yarım kalan cevabım: Moda sahilinde iskele tarafına bak";
  await visible(local.locator("#answer-text")).fill(draft);

  // Geliştirici panelinden zamanı ileri sar: atama süresi (varsayılan 3 dk) dolar, soru sıradakine geçer.
  await dev.goto("/dev");
  await dev.getByRole("button", { name: "+5 dk" }).click();
  await dev.getByRole("button", { name: "Zamanlayıcıyı şimdi çalıştır" }).click();

  await local.bringToFront();
  const alert = local.getByRole("alert").filter({ hasText: "Süren doldu, soru sıradaki lokale geçti." });
  await expect(alert).toBeVisible({ timeout: 20_000 });
  await expect(alert.getByText(draft)).toBeVisible();
  await alert.getByRole("button", { name: "Tamam" }).click();
  await expect(alert).toHaveCount(0);
});

test("turist modunda lokal arşivi rol kapısı gösterir", async ({ page }) => {
  await login(page, "Efe Genç");
  await page.goto("/lokal/arsiv");
  await expect(page.getByRole("heading", { level: 1, name: "Bu ekran Lokal modunda" })).toBeAttached();
  await expect(page.getByRole("button", { name: "Lokal moduna geç" })).toBeVisible();
});

test("rol aynı sayfada değişir ve lokal seçili şehrin havuzunu cevaplar", async ({ page }) => {
  await login(page, "Mert Özçelik");
  await page.evaluate(() => {
    const key = "lokale:mock:v1";
    const state = JSON.parse(localStorage.getItem(key)!);
    state.questions.push({
      id: "berlin-pool-test", touristId: "efe", city: "berlin", district: null,
      text: "Berlin'de sakin bir yürüyüş rotası nerede?", topic: "route", budget: "low",
      status: "open_pool", attemptCount: 0, currentAssignmentId: null, createdAt: Date.now(),
    });
    localStorage.setItem(key, JSON.stringify(state));
  });
  await page.goto("/lokal/gelen-kutusu");
  await visible(page.getByRole("combobox", { name: "Bulunduğun şehir" })).selectOption("berlin");
  await expect(page).toHaveURL(/\/lokal\/gelen-kutusu$/u);
  await expect(visible(page.getByRole("button", { name: "Lokal", exact: true }))).toHaveAttribute("aria-pressed", "true");
  const pool = page.getByRole("region", { name: /^Açık havuz · Berlin/u });
  await pool.getByRole("button", { name: "Efe Genç sorusunu cevapla" }).click();
  await pool.locator("#answer-text").fill("Kanal boyunca yürüyüp parka uğrayabilirsin.");
  await pool.getByRole("button", { name: "Gönder", exact: true }).click();
  await expect(pool.getByText("Berlin'de sakin bir yürüyüş rotası nerede?", { exact: true })).toHaveCount(0);

  await page.goto("/sorularim");
  await expect(page.getByRole("heading", { name: "Cevaplarım", exact: true })).toBeVisible();
  await visible(page.getByRole("button", { name: "Turist", exact: true })).click();
  await expect(page).toHaveURL(/\/sorularim$/u);
  await expect(page.getByRole("heading", { name: "Sorularım", exact: true })).toBeVisible();
  await visible(page.getByRole("button", { name: "Lokal", exact: true })).click();
  await expect(page).toHaveURL(/\/sorularim$/u);
  await expect(page.getByRole("heading", { name: "Cevaplarım", exact: true })).toBeVisible();
});

test("tek bildirime tıklamak onu okundu yapar", async ({ context }) => {
  const tourist = await context.newPage();
  await login(tourist, "Efe Genç");
  await ask(tourist);
  await tourist.goto("/bildirimler");
  await expect(tourist.getByText("Okunmadı").first()).toBeAttached();
  const unreadBefore = await tourist.getByText("Okunmadı").count();
  expect(unreadBefore).toBeGreaterThan(0);
  await tourist.getByRole("link", { name: /iletildi/ }).first().click();
  await expect(tourist).toHaveURL(/\/soru\//);
  await tourist.goto("/bildirimler");
  await expect(tourist.getByText("Okunmadı")).toHaveCount(unreadBefore - 1);
});

test("bildirimler sayfalanır ve tümünü okundu yapmak yüklenmemiş bildirimleri de kapsar", async ({ page }) => {
  await login(page, "Efe Genç");
  await page.evaluate(() => {
    const key = "lokale:mock:v1";
    const state = JSON.parse(localStorage.getItem(key)!);
    const now = Date.now();
    state.notifications = Array.from({ length: 45 }, (_, i) => ({
      id: `pagination-${i}`, userId: "efe", kind: "assignment_expired",
      questionId: state.questions[0].id, actor: null, text: `Örnek bildirim ${i + 1}`, read: false, createdAt: now - i * 1_000,
    }));
    localStorage.setItem(key, JSON.stringify(state));
  });
  await page.goto("/bildirimler");
  const list = page.getByRole("main");
  const loadMore = list.getByRole("button", { name: "Daha eski bildirimleri yükle" });
  await expect(list.getByText(/^Örnek bildirim \d+$/)).toHaveCount(20);
  await expect(list.getByText("Örnek bildirim 21", { exact: true })).toHaveCount(0);
  await loadMore.click();
  await expect(list.getByText(/^Örnek bildirim \d+$/)).toHaveCount(40);

  await page.getByRole("button", { name: "Tümünü okundu yap" }).click();
  await expect(list.getByText("Okunmadı")).toHaveCount(0);
  await loadMore.click();
  await expect(list.getByText(/^Örnek bildirim \d+$/)).toHaveCount(45);
  await expect(list.getByText("Okunmadı")).toHaveCount(0);
  await expect(loadMore).toBeHidden();
});

test("lokal rota yayımlar, turist şehirde ve lokal profilinde okur", async ({ context }) => {
  const local = await context.newPage();
  await login(local, "Nevin Arslan");
  await local.goto("/profil/nevin");
  await local.getByRole("button", { name: "Yeni rota" }).click();
  const form = local.getByRole("dialog");
  await form.getByLabel("Rota başlığı").fill("Moda’da iki durak");
  const template = form.getByRole("button", { name: "Durak şablonu ekle" });
  const routeText = form.getByRole("textbox", { name: "Rotan", exact: true });
  await template.click();
  await expect.poll(() => routeText.evaluate((area: HTMLTextAreaElement) => area.selectionStart)).toBe("1. Mekân: ".length);
  await template.click();
  await expect(routeText).toHaveValue(
    "1. Mekân: \nGeçirilecek süre: \nDetaylar:\n\n2. Mekân: \nGeçirilecek süre: \nDetaylar: ",
  );
  await form.getByRole("button", { name: "Rotayı yayımla" }).click();
  await expect(form.getByRole("alert")).toHaveText("Şablondaki mekân adını ve süreyi doldur.");
  await routeText.fill("1. Moda İskelesi\nGeçirilecek süre: 30 dakika\nDetaylar:\n\n2. Yoğurtçu Parkı\nGeçirilecek süre: 20 dakika");
  await form.getByRole("button", { name: "Rotayı yayımla" }).click();
  await expect(form).toBeHidden();

  const tourist = await context.newPage();
  await login(tourist, "Efe Genç");
  await tourist.getByText("Moda’da iki durak", { exact: true }).click();
  await expect(tourist.getByText(/Geçirilecek süre: 30 dakika/)).toBeVisible();
  await tourist.locator("#rotalar").getByRole("link", { name: "Nevin Arslan" }).click();
  await expect(tourist).toHaveURL(/\/profil\/nevin#rotalar/u);
  await expect(tourist.getByText("Moda’da iki durak", { exact: true })).toBeVisible();
  await expect(tourist.getByRole("button", { name: "Yeni rota" })).toHaveCount(0);

  await local.bringToFront();
  await local.getByRole("button", { name: "Moda’da iki durak: Rotayı düzenle" }).click();
  await form.getByLabel("Rota başlığı").fill("Moda’da bir öğleden sonra");
  await form.getByRole("button", { name: "Değişiklikleri kaydet" }).click();
  await local.getByRole("button", { name: "Moda’da bir öğleden sonra: Rotayı sil" }).click();
  await form.getByRole("button", { name: "Rotayı sil" }).click();
  await expect(local.getByText("Henüz bir rota yayımlamadın.")).toBeVisible();
});

test("lokal seviyesini ve rozet koşullarını görür, turist kazanılmış rozetleri okur", async ({ context }) => {
  const local = await context.newPage();
  await login(local, "Nevin Arslan");
  await local.goto("/profil/nevin");
  const own = local.getByRole("region", { name: "Seviye 1" });
  await expect(own.getByText("45 XP", { exact: true })).toBeVisible();
  await expect(own.getByText("İlk Adım", { exact: true })).toBeVisible();
  await expect(own.getByText("Tecrübe konuşuyor", { exact: true })).toBeVisible();
  await expect(own.getByText("Henüz kazanılmadı", { exact: true })).toHaveCount(4);
  const image = own.locator('img[src="/badges/first_step.webp"]');
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);

  const tourist = await context.newPage();
  await login(tourist, "Efe Genç");
  await tourist.goto("/profil/nevin");
  const publicProgress = tourist.getByRole("region", { name: "Seviye 1" });
  await expect(publicProgress.getByText("İlk Adım", { exact: true })).toBeVisible();
  await expect(publicProgress.getByText("Tecrübe konuşuyor", { exact: true })).toHaveCount(0);
});

test("bir turist başkasının arşiv cevabını beğenir ve lokal XP kazanır", async ({ context }) => {
  const tourist = await context.newPage();
  await login(tourist, "Efe Genç");
  await tourist.goto("/profil/mert");
  const card = tourist.locator("article").filter({ hasText: "Adalar'a gitmenin en pratik yolu" });
  await card.getByRole("button", { name: "Beğen · 31" }).click();
  const liked = card.getByRole("button", { name: "Beğenildi · 32" });
  await expect(liked).toBeDisabled();
  await tourist.reload();
  await expect(liked).toBeDisabled();

  const local = await context.newPage();
  await login(local, "Mert Özçelik");
  await local.goto("/profil/mert");
  const progress = local.getByRole("region", { name: "Seviye 2" });
  await expect(progress.getByText("50 XP", { exact: true })).toBeVisible();
});

test("soru geçmişi ve popüler sorular sonraki sayfayı yükler", async ({ page }) => {
  await login(page, "Efe Genç");
  await page.evaluate(() => {
    const key = "lokale:mock:v1";
    const state = JSON.parse(localStorage.getItem(key)!);
    const createdAt = Date.now();
    for (let i = 0; i < 24; i++) {
      const id = `pagination-question-${String(i).padStart(2, "0")}`;
      state.questions.push({
        id, createdAt, touristId: "efe", city: "istanbul", district: null, text: `Sayfalama sorusu ${i + 1}`,
        topic: "local_food", budget: "low", status: "answered", attemptCount: 0, currentAssignmentId: null,
      });
      state.answers.push({
        id, questionId: id, localId: "mert", createdAt, text: "Pazara yakın bir yer.", archived: true, editedAt: null, templateId: null,
      });
      state.usefulBoost[id] = 100;
    }
    localStorage.setItem(key, JSON.stringify(state));
  });

  await page.goto("/sorularim");
  const mine = page.getByText(/^Sayfalama sorusu \d+$/);
  await expect(mine).toHaveCount(20);
  await page.getByRole("button", { name: "Daha eski soruları yükle" }).click();
  await expect(mine).toHaveCount(24);
  await expect(page.getByText("Sayfalama sorusu 1", { exact: true })).toHaveCount(1);

  await page.goto("/ana-sayfa");
  const popular = page.getByText(/^Sayfalama sorusu \d+$/);
  await expect(popular).toHaveCount(8);
  await page.getByRole("button", { name: "Daha fazla popüler soru yükle" }).click();
  await expect(popular).toHaveCount(16);
});

test("benzer cevap paneli: sayfada tekrar eden id yok", async ({ page }) => {
  await login(page, "Efe Genç");
  await page.goto("/sor");
  await page.locator("#q-text").fill("Kadıköy'de akşam yemeği için uygun bir yer");
  await expect(visible(page.getByRole("heading", { name: "Benzer sorular cevaplanmış" }))).toBeVisible();
  const dupes = await page.evaluate(() => {
    const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
    return ids.filter((id, i) => ids.indexOf(id) !== i);
  });
  expect(dupes).toEqual([]);
});

test.describe("tablet (1024 px)", () => {
  test.use({ viewport: { width: 1024, height: 800 } });

  test("değerlendirme etiketi düğmeye yapışmıyor, tek satır", async ({ context }) => {
    const tourist = await context.newPage();
    const local = await context.newPage();
    await login(tourist, "Efe Genç");
    const { localName } = await ask(tourist);
    await login(local, localName);
    await openFromNotification(local);
    await visible(local.locator("#answer-text")).fill("Çarşı'nın arka sokaklarına bak, esnaf lokantaları uygun.");
    await visible(local.getByRole("button", { name: "Gönder" })).click();

    await tourist.bringToFront();
    const label = tourist.getByText("Güvenilir mi?", { exact: true });
    const thumb = tourist.getByRole("button", { name: "Güvenilir mi? evet" });
    await expect(label).toBeVisible({ timeout: 20_000 });
    const l = (await label.boundingBox())!;
    const t = (await thumb.boundingBox())!;
    expect(l.height, "etiket iki satıra bölünmüş").toBeLessThan(28);
    expect(l.x + l.width, "etiket düğmeye değiyor").toBeLessThan(t.x - 4);
  });
});

test("lokal arşivde cevabı düzenler, 'düzenlendi' işareti görünür", async ({ page }) => {
  await login(page, "Mert Özçelik");
  await page.goto("/lokal/arsiv");
  await page.getByRole("button", { name: /^Cevabı düzenle/ }).first().click();
  const box = page.getByRole("textbox", { name: "Cevabın" });
  const text = "Düzenlenmiş cevap: akşam sekizden önce git, kalabalık olmaz.";
  await box.fill(text);
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect(page.getByText(text)).toBeVisible();
  await expect(page.getByText(/düzenlendi/).first()).toBeVisible();
});

test("giriş formu: hatalar alanın altında, geçerli gönderimde demo yönlendirmesi", async ({ page }) => {
  await page.goto("/giris");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page.getByText("Geçerli bir e-posta adresi yaz.")).toBeVisible();
  await expect(page.getByLabel("E-posta")).toBeFocused();
  await page.getByLabel("E-posta").fill("deneme@ornek.com");
  await page.getByLabel("Şifre", { exact: true }).fill("gizli-sifre");
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Giriş henüz açılmadı." })).toBeVisible();
  await page.getByRole("link", { name: "Şimdilik demo hesabıyla dene" }).click();
  await expect(page).toHaveURL(/\/demo$/);
});

test("kayıt formu: zorunlu alanlar, şehir seçilince semtler gelir", async ({ page }) => {
  await page.goto("/kayit");
  await page.getByRole("button", { name: "Kayıt ol" }).click();
  await expect(page.getByText("Adın en az 2 harf olmalı.")).toBeVisible();
  await expect(page.getByText("En az bir konu seç.")).toBeVisible();
  await page.getByLabel("Adın").fill("Deniz Yılmaz");
  await page.getByLabel("E-posta").fill("deniz@ornek.com");
  await page.getByRole("textbox", { name: /^Şifre/ }).fill("12345678");
  await page.getByLabel("Yaşadığın şehir").selectOption("istanbul");
  await expect(page.getByLabel("Semtin")).toBeEnabled();
  await page.getByRole("button", { name: "Yerel yemek" }).click();
  await page.getByRole("button", { name: "Kayıt ol" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Kayıt henüz açılmadı." })).toBeVisible();
});

test("profil düzenleme: ad, renk ve fotoğraf", async ({ page }) => {
  await login(page, "Efe Genç");
  await page.goto("/profil/efe");
  await page.getByRole("link", { name: "Profili düzenle" }).click();
  await expect(page).toHaveURL(/\/profil\/duzenle$/);

  const name = page.getByRole("textbox", { name: /^Adın/ });
  await name.fill("E");
  await expect(page.getByText("Adın en az 2 harf olmalı.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Kaydet" })).toBeDisabled();
  await name.fill("Efe Genç Yeni");
  await page.getByRole("radio", { name: "Erik" }).check({ force: true });
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect(page).toHaveURL(/\/profil\/efe$/);
  await expect(page.getByRole("heading", { level: 1, name: "Efe Genç Yeni" })).toBeVisible();
  await page.goto("/profil/duzenle");

  // 1×1 PNG
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.locator('input[type="file"]').setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: png });
  await expect(page.getByText("Fotoğrafın güncellendi.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Fotoğrafı değiştir" })).toBeVisible();
  await page.getByRole("button", { name: "Kaldır" }).click();
  await expect(page.getByRole("button", { name: "Fotoğraf yükle" })).toBeVisible();

  await page.goto("/profil/efe");
  await expect(page.getByRole("heading", { level: 1, name: "Efe Genç Yeni" })).toBeVisible();
});

test("profil düzenleme: çok büyük fotoğraf Türkçe hata verir", async ({ page }) => {
  await login(page, "Efe Genç");
  await page.goto("/profil/duzenle");
  await page.locator('input[type="file"]').setInputFiles({ name: "buyuk.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(1024 * 1024 + 1) });
  await expect(page.getByRole("alert").filter({ hasText: "Fotoğraf en çok 1 MB olabilir." })).toBeVisible();
});

test("Cevaplarım: soru detayına gider, düzenleme burada da var", async ({ page }) => {
  await login(page, "Mert Özçelik");
  await page.goto("/sorularim");
  await expect(page.getByRole("heading", { level: 1, name: "Cevaplarım" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Cevabı düzenle/ }).first()).toBeVisible();
  const first = page.getByRole("heading", { level: 2 }).getByRole("link").first();
  const title = (await first.textContent())!.trim();
  await first.click();
  await expect(page).toHaveURL(/\/soru\//);
  await expect(page.getByText(title).first()).toBeVisible();
  await expect(visible(page.getByRole("link", { name: "Cevaplarım" }))).toBeVisible();
});

test("benzer cevaplar: kart ayrıntı açar, kaynaklı otomatik özet", async ({ page }) => {
  await login(page, "Efe Genç");
  await page.goto("/sor");
  await page.locator("#q-text").fill("Kadıköy'de akşam yemeği için uygun bir yer");
  const panel = visible(page.locator("section").filter({ has: page.getByRole("heading", { name: "Benzer sorular cevaplanmış" }) }));
  await expect(panel).toBeVisible();
  await expect(panel.getByText("Otomatik özet · yukarıdaki cevaplardan")).toBeVisible();
  const source = panel.getByRole("button", { name: /^Kaynak 1: / });
  await expect(source).toBeVisible();

  await source.click();
  const sheet = page.getByRole("dialog", { name: "Daha önce cevaplanmış soru" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("link", { name: "Lokalin profilini gör" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);

  const firstQuestion = panel.getByRole("heading", { level: 3 }).first();
  const title = (await firstQuestion.innerText()).trim();
  await firstQuestion.getByRole("button").click();
  await expect(sheet.getByRole("heading", { name: title })).toBeVisible();
});

test("yinelenen soru: göndermeden önce uyarı, yine de gönderilebilir", async ({ page }) => {
  await login(page, "Efe Genç");
  await page.goto("/sor");
  await page.locator("#q-text").fill("Kadıköy'de ucuz ve yerel bir akşam yemeği önerisi?");
  await expect(visible(page.getByRole("heading", { name: "Benzer sorular cevaplanmış" }))).toBeVisible();
  await page.getByRole("button", { name: "Yerel yemek", exact: true }).click();
  await page.getByRole("button", { name: "Lokale gönder" }).click();
  const note = page.getByRole("heading", { name: "Bu soru daha önce soruldu" });
  await expect(note).toBeVisible();

  await page.getByRole("button", { name: "Cevabı gör" }).click();
  await expect(page.getByRole("dialog", { name: "Daha önce cevaplanmış soru" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Yine de gönder" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /^Sorun .+ iletildi$/ })).toBeVisible({ timeout: 20_000 });
});

test("ayarlar: kaydedince profile döner", async ({ page }) => {
  await login(page, "Mert Özçelik");
  await page.goto("/ayarlar");
  await page.getByRole("button", { name: "3", exact: true }).click();
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect(page).toHaveURL(/\/profil\/mert$/);
});
