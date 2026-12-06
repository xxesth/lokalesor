// Brief 5. bölüm senaryosu, gerçek arayüzle ve iki kullanıcıyla (turist + lokal aynı anda, iki sekme).
// Sayfa yenilenmeden güncellenmesi beklenen yerlerde reload yapılmaz: canlı güncelleme de test edilir.
import { expect, test } from "@playwright/test";
import { ask, collectErrors, login, openFromNotification, QUESTION, visible } from "./helpers";

test("sor → lokal cevaplar → turist değerlendirir", async ({ context }) => {
  const tourist = await context.newPage();
  const local = await context.newPage();
  const errors = [...collectErrors(tourist), ...collectErrors(local)];

  await login(tourist, "Efe Genç");
  const { localName } = await ask(tourist);
  const first = localName.split(" ")[0]!;
  // Telefonda üst çubukta "Lokalde · Ad", masaüstünde soru kartında "Lokalde".
  await expect(visible(tourist.getByText(`Lokalde · ${first}`, { exact: true }).or(tourist.getByText("Lokalde", { exact: true })))).toBeVisible();

  // Lokal: zilde okunmamış bildirim, acil kartta "Cevapla".
  await login(local, localName);
  await expect(visible(local.getByLabel(/Bildirimler, \d+ okunmamış/))).toBeVisible();
  await openFromNotification(local);
  const answer = "Çarşı'nın arka sokaklarındaki esnaf lokantalarına bak, kişi başı uygun ve turist yok denecek kadar az.";
  await visible(local.locator("#answer-text")).fill(answer);
  await visible(local.getByRole("button", { name: "Gönder" })).click();
  await expect(local.getByRole("status").filter({ hasText: /Cevabın .+ gönderildi/ })).toBeAttached();

  // Turist: cevap yenilemeden gelir; değerlendirir.
  await tourist.bringToFront();
  await expect(tourist.getByText(answer)).toBeVisible({ timeout: 20_000 });
  await expect(visible(tourist.getByText("Cevaplandı"))).toBeVisible();
  await tourist.getByRole("button", { name: "Faydalı mı? evet" }).click();
  await tourist.getByRole("button", { name: "Güvenilir mi? evet" }).click();
  await tourist.getByRole("button", { name: "Gönder" }).click();
  await expect(tourist.getByRole("heading", { name: "Teşekkürler!" })).toBeVisible();
  await expect(tourist.getByText(/Local Score'u$/)).toBeVisible();

  // Lokal: değerlendirme bildirimi.
  await local.bringToFront();
  await local.goto("/bildirimler");
  await expect(local.getByText("Efe Genç cevabını faydalı buldu.")).toBeVisible();

  expect(errors).toEqual([]);
});

test("Bilmiyorum: soru sıradaki lokale geçer, turist görür", async ({ context }) => {
  const tourist = await context.newPage();
  const local = await context.newPage();
  await login(tourist, "Efe Genç");
  const { localName } = await ask(tourist);

  await login(local, localName);
  await openFromNotification(local);
  await visible(local.getByRole("button", { name: "Bilmiyorum, sıradakine geçsin" })).click();
  await expect(local.getByRole("status").filter({ hasText: "Soru sıradaki lokale geçti." })).toBeAttached();

  await tourist.bringToFront();
  await expect(visible(tourist.getByText("Yeniden atandı"))).toBeVisible({ timeout: 20_000 });
  await expect(tourist.getByText(new RegExp(`${localName} şu an müsait değil`))).toBeVisible();
});

test("üç lokal geçerse açık havuz; havuzdan başka bir lokal cevaplar", async ({ context }) => {
  const tourist = await context.newPage();
  const local = await context.newPage();
  await login(tourist, "Efe Genç");
  const asked = await ask(tourist);
  let localName = asked.localName;
  const declined: string[] = [];

  for (let i = 0; i < 3; i++) {
    await login(local, localName);
    await openFromNotification(local);
    await visible(local.getByRole("button", { name: "Bilmiyorum, sıradakine geçsin" })).click();
    await expect(local.getByRole("status").filter({ hasText: "Soru sıradaki lokale geçti." })).toBeAttached();
    declined.push(localName);
    if (i < 2) {
      // Her geçişte sohbet akışına bir "…yönlendirdik" otomatik mesajı düşer (yenilemeden).
      const moves = tourist.getByText(/Sorunu .+ yönlendirdik/);
      await expect(moves).toHaveCount(i + 1, { timeout: 20_000 });
      const msg = await moves.last().innerText();
      localName = msg.match(/Sorunu (.+?)'y?[ae] yönlendirdik/)![1]!;
    }
  }

  await tourist.reload();
  await expect(visible(tourist.getByText("Açık havuz"))).toBeVisible();

  // Havuzdaki soru hâlâ cevap bekliyor: ana sayfada "Aktif sorularım", Sorularım'da "Bekleyenler" altında.
  await tourist.goto("/ana-sayfa");
  const activeSection = tourist.locator("section").filter({ has: tourist.getByRole("heading", { name: "Aktif sorularım" }) });
  await expect(activeSection.getByText(QUESTION)).toBeVisible();
  await tourist.goto("/sorularim");
  const waiting = tourist.locator("section").filter({ has: tourist.getByRole("heading", { name: "Bekleyenler" }) });
  await expect(waiting.getByText(QUESTION)).toBeVisible();
  await tourist.goto(asked.url);

  // Geçmeyen bir İstanbul lokali havuzdan cevaplar.
  const helper = ["Melike Kaplan", "Yağmur Arpa", "Çağlar Fidan", "Merve Güler"].find((n) => !declined.includes(n))!;
  await login(local, helper);
  await local.goto("/lokal/gelen-kutusu");
  await local.getByRole("button", { name: "Efe Genç sorusunu cevapla" }).first().click();
  await visible(local.locator("#answer-text")).fill("Moda sahiline in, iskele tarafındaki küçük esnaf lokantaları hem uygun hem sakin.");
  await visible(local.getByRole("button", { name: "Gönder" })).click();

  await tourist.bringToFront();
  await expect(tourist.getByText("Moda sahiline in", { exact: false })).toBeVisible({ timeout: 20_000 });
  await local.goto("/bildirimler");
  await local.getByRole("link", { name: /Yeni bir rozet kazandın!.*Tavşan/u }).click();
  await expect(local).toHaveURL(/\/profil\/[^/]+\?rozetler=1#rozetler/u);
  await expect(local.locator("#rozetler")).toBeFocused();
  await expect(local.getByText("Tavşan", { exact: true })).toBeVisible();
});
