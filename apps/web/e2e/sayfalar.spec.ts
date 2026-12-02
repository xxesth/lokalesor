// Her sayfa açılıyor mu: hata yok, yatay taşma yok, kişisel bilgi yok, axe (WCAG A/AA) ihlali yok.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { collectErrors, expectNoPersonalInfo, login } from "./helpers";

async function check(page: Page, path: string, heading: RegExp) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeAttached();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${path} yatay taşıyor`).toBeLessThanOrEqual(1);
  await expectNoPersonalInfo(page);
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), `${path} erişilebilirlik`).toEqual([]);
}

test("herkese açık sayfalar", async ({ page }) => {
  const errors = collectErrors(page);
  await check(page, "/", /Gittiğin şehrin yerlisine sor/);
  await check(page, "/giris", /Tekrar hoş geldin/);
  await check(page, "/kayit", /Hesap oluştur/);
  await check(page, "/demo", /Kim olarak devam etmek istersin/);
  await page.goto("/olmayan-bir-sayfa");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(errors.filter((e) => !e.includes("404"))).toEqual([]);
});

test("giriş yapmadan uygulama sayfası açılmaz", async ({ page }) => {
  await page.goto("/sorularim");
  await expect(page).toHaveURL(/\/giris/);
});

test("turist sayfaları", async ({ page }) => {
  const errors = collectErrors(page);
  await login(page, "Efe Genç");
  await check(page, "/ana-sayfa", /Selam Efe/);
  await check(page, "/sor", /.+/);
  await check(page, "/sorularim", /Sorularım/);
  await check(page, "/bildirimler", /Bildirimler/);
  await check(page, "/ayarlar", /Ayarlar/);
  await check(page, "/profil/duzenle", /Profili düzenle/);
  await check(page, "/profil/efe", /Efe Genç/);
  await check(page, "/profil/nevin", /Nevin Arslan/);
  expect(errors).toEqual([]);
});

test("lokal sayfaları", async ({ page }) => {
  const errors = collectErrors(page);
  await login(page, "Nevin Arslan");
  await check(page, "/lokal/gelen-kutusu", /Gelen kutusu/);
  await check(page, "/ana-sayfa", /Selam Nevin/);
  await check(page, "/lokal/arsiv", /.+/);
  await check(page, "/profil/nevin", /Nevin Arslan/);
  expect(errors).toEqual([]);
});

test("olmayan soru: hata ekranı, tekrar dene yok", async ({ page }) => {
  await login(page, "Efe Genç");
  await page.goto("/soru/yok-boyle-bir-soru");
  await expect(page.getByText(/bulunamadı|yok/i).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Tekrar dene" })).toHaveCount(0);
});
