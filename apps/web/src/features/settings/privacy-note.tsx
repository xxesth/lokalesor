/**
 * Gizlilik bilgilendirmesi (brief #11, #22; KVKK notu). Statik metin, ayar değil.
 * Metindeki her söz kodda karşılığı olan bir kural: CLAUDE.md madde 12.
 */
const ITEMS = [
  "Telefon numaran ve e-posta adresin hiçbir ekranda gösterilmez, başka kullanıcılarla paylaşılmaz.",
  "Konumunu sormayız. Sadece şehir ve semt düzeyinde bilgi tutarız, onu da sen seçersin.",
  "Lokallerle iletişim sadece site içinden, soru ve cevaplar üzerinden olur.",
  "Arşive eklenen cevaplar adınla birlikte başka turistlere de görünür. Cevap yazarken bunu kapatabilirsin.",
  "Bir cevaptan rahatsız olursan soru sayfasından şikâyet edebilir, lokali engelleyebilirsin.",
];

export function PrivacyNote() {
  return (
    <section aria-labelledby="privacy-title" className="flex flex-col gap-3 border-t border-line pt-6">
      <h2 id="privacy-title" className="text-sm font-bold">
        Gizlilik
      </h2>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-[15px] leading-[22px] text-ink-2 marker:text-gray">
        {ITEMS.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </section>
  );
}
