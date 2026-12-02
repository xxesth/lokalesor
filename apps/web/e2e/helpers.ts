// Uçtan uca test yardımcıları. Mock veri katmanında:
// - veri localStorage'da, aynı tarayıcı bağlamındaki (context) sekmeler paylaşır → turist ve lokal aynı context'te iki sekme;
// - oturum sekmeye özel (sessionStorage) → her sekme ayrı kullanıcı;
// - her test yeni context alır → her test temiz seed verisiyle başlar.
import { expect, type Locator, type Page } from "@playwright/test";

export const QUESTION = "Kadıköy'de öğrenci bütçesine uygun, turistik olmayan bir akşam yemeği yeri neresi?";

/** Ekranda görünen ilk eşleşme (telefon ve masaüstü başlıkları DOM'da birlikte durur). */
export function visible(l: Locator): Locator {
  return l.filter({ visible: true }).first();
}

export async function login(page: Page, name: string) {
  await page.goto("/demo");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await expect(page).toHaveURL(/\/(ana-sayfa|lokal\/gelen-kutusu)/);
}

/** Turist soru sorar; sorunun iletildiği lokalin adını ve soru adresini döner. */
export async function ask(page: Page, text = QUESTION, topic = "Yerel yemek"): Promise<{ localName: string; url: string }> {
  await page.goto("/sor");
  await page.locator("#q-text").fill(text);
  await page.getByRole("button", { name: topic, exact: true }).click();
  // Benzer cevap paneli çıkarsa "Yine de sor" ile devam edilir.
  await page.getByRole("button", { name: "Lokale gönder" }).click();
  const again = page.getByRole("button", { name: "Yine de sor" });
  if (await again.isVisible().catch(() => false)) {
    await again.click();
    await page.getByRole("button", { name: "Lokale gönder" }).click();
  }
  // "Bu soru daha önce soruldu" çıkarsa "Yine de gönder".
  const anyway = page.getByRole("button", { name: "Yine de gönder" });
  if (await anyway.isVisible().catch(() => false)) await anyway.click();
  const heading = page.getByRole("heading", { level: 1, name: /^Sorun .+ iletildi$/ });
  await expect(heading).toBeVisible({ timeout: 20_000 });
  const localName = (await heading.innerText()).replace(/^Sorun /, "").replace(/'y?[ae] iletildi$/, "");
  await page.getByRole("link", { name: "Soruyu takip et" }).click();
  await expect(page).toHaveURL(/\/soru\//);
  return { localName, url: page.url() };
}

/** Lokal, bildirimdeki "Cevapla" ile soruyu açar (telefonda Cevapla ekranı, masaüstünde sağ panel). */
export async function openFromNotification(page: Page) {
  await page.goto("/bildirimler");
  await visible(page.getByRole("link", { name: "Cevapla", exact: true })).click();
  await expect(page).toHaveURL(/\/lokal\/gelen-kutusu\?soru=/);
  await expect(visible(page.locator("#answer-text"))).toBeVisible();
}

/** Telefon numarası ya da e-posta sayfada görünmemeli (CLAUDE.md kural 12). */
export async function expectNoPersonalInfo(page: Page) {
  const text = await page.locator("body").innerText();
  expect(text, "e-posta adresi görünüyor").not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
  expect(text, "telefon numarası görünüyor").not.toMatch(/(\+90|0)?\s?5\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/);
}

/** Sayfa hatası ve konsol hatası toplar; testin sonunda boş olmalı. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}
