import { describe, expect, it } from "vitest";
import { buildSummaryPrompt, parseSummary } from "./summary";

describe("buildSummaryPrompt", () => {
  it("kaynakları numaralar, kuralları ve şemayı verir", () => {
    const p = buildSummaryPrompt("Kadıköy'de balık?", [{ n: 1, question: "Balık nerede?", answer: "Çarşıda." }]);
    expect(p.system).toContain("SADECE");
    expect(p.user).toContain("1. Soru: Balık nerede?");
    expect(p.schema).toMatchObject({ required: ["cumleler"] });
  });
});

describe("parseSummary", () => {
  const json = (o: unknown) => JSON.stringify(o);
  it("geçerli cümleleri ve kaynakları tutar, metni [n] ile kurar", () => {
    expect(parseSummary(json({ cumleler: [{ metin: "Çarşıdan balık seç", kaynaklar: [1] }, { metin: "Akşam kalabalık olur.", kaynaklar: [2, 1] }] }), 2)).toEqual({
      sentences: [{ text: "Çarşıdan balık seç", sources: [1] }, { text: "Akşam kalabalık olur.", sources: [1, 2] }],
      citations: [1, 2],
      text: "Çarşıdan balık seç. [1] Akşam kalabalık olur. [1][2]",
    });
  });
  it("kaynaksız ya da geçersiz kaynaklı cümleyi atar, metindeki [n]'yi temizler", () => {
    expect(parseSummary(json({ cumleler: [{ metin: "Bebek'e git", kaynaklar: [7] }, { metin: "Çarşıya git [3]", kaynaklar: [1, 9] }] }), 2)).toMatchObject({
      sentences: [{ text: "Çarşıya git", sources: [1] }],
      citations: [1],
    });
  });
  it("modelin cümle içine yazdığı 'Kaynak: 1.' eklerini temizler", () => {
    const out = json({
      cumleler: [
        { metin: "İskeleden 20 dakikada Moda'ya ulaşabilirsin. Kaynak: 1.", kaynaklar: [1] },
        { metin: "Kadeh fiyatları 250 TL'den başlıyor. kaynaklar: 1, 2.", kaynaklar: [1, 2] },
        { metin: "Taksiyle 15 dakika sürer (kaynak 2)", kaynaklar: [2] },
      ],
    });
    expect(parseSummary(out, 2)?.sentences.map((s) => s.text)).toEqual([
      "İskeleden 20 dakikada Moda'ya ulaşabilirsin.",
      "Kadeh fiyatları 250 TL'den başlıyor.",
      "Taksiyle 15 dakika sürer",
    ]);
  });
  it("cümlede geçen 'kaynak' kelimesine dokunmaz", () => {
    const out = json({ cumleler: [{ metin: "Kaynak suyu içilebilir çeşmeler var.", kaynaklar: [1] }] });
    expect(parseSummary(out, 1)?.sentences[0]?.text).toBe("Kaynak suyu içilebilir çeşmeler var.");
  });
  it("ilgisiz, bozuk JSON ya da boş çıktı gösterilmez", () => {
    expect(parseSummary(json({ cumleler: [] }), 3)).toBeNull();
    expect(parseSummary("[2] YOK [3] Moda'da vejetaryen var.", 3)).toBeNull();
    expect(parseSummary("", 3)).toBeNull();
  });
});
