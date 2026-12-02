// Keşif testinde (2026-11-29) bulunan hataların geri gelmemesi için.
import { expect, test } from "@playwright/test";
import { ask, login, openFromNotification, visible } from "./helpers";

test("kişisel sekmenin adı turiste ve lokale göre değişir", async ({ page }) => {
  await login(page, "Efe Genç");
  const menu = page.getByRole("navigation", { name: "Ana menü", exact: true });
  const mine = (name: string) => menu.getByRole("link", { name, exact: true });

  await mine("Sorularım").click();
  await expect(page.getByRole("heading", { level: 1, name: "Sorularım" })).toBeVisible();
  await expect(mine("Sorularım")).toHaveAttribute("aria-current", "page");

  await page.getByRole("button", { name: "Lokal", exact: true }).click();
  await mine("Cevaplarım").click();
  await expect(page.getByRole("heading", { level: 1, name: "Cevaplarım" })).toBeVisible();
  await expect(mine("Cevaplarım")).toHaveAttribute("aria-current", "page");

  await page.getByRole("button", { name: "Turist", exact: true }).click();
  await expect(mine("Sorularım")).toBeVisible();
});

test("şablon uyarısı cevap alanında görünür ve boşluklar doldurulunca kalkar", async ({ page }) => {
  await login(page, "Mert Özçelik");
  await page.getByRole("button", { name: "Taylan Poyraz Kalfalar sorusunu cevapla" }).click();
  await page.getByRole("button", { name: "Bütçe dostu alternatif: …" }).click();

  const answer = page.getByRole("textbox", { name: "Cevabın", exact: true });
  const send = page.getByRole("button", { name: "Gönder", exact: true });
  const warning = page.getByText("Göndermek için şablondaki “…” boşluklarını doldur.");
  await expect(warning).toBeVisible();
  await expect(answer).toHaveAccessibleDescription(/boşluklarını doldur/);
  await expect(send).toBeDisabled();

  await answer.fill("Bütçe dostu alternatif: Çarşıdaki esnaf lokantaları.");
  await expect(warning).toBeHidden();
  await expect(send).toBeEnabled();
});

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
