"use client";
import type { LocalProfile } from "@lokale/contracts";
import { ItinerarySection } from "@/features/itinerary/itinerary-section";
import { TOPIC_LABELS, cityName, districtName, formatEta, formatRate } from "@lokale/domain";
import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Tag } from "@/components/ui/chip";
import { LockIcon } from "@/components/ui/icons";
import { VerifiedBadge, VerifiedSeal } from "@/components/ui/verified";
import { cn } from "@/lib/cn";
import { personStyle } from "@/lib/person-color";
import { ArchiveItem } from "@/features/archive";
import { LocalProgressCard } from "./local-progress-card";

function place(p: LocalProfile) {
  return [cityName(p.homeCity), districtName(p.homeDistrict)].filter(Boolean).join(" · ");
}

export function LocalStatsRow({ p, size = "s" }: { p: LocalProfile; size?: "s" | "l" }) {
  const items = [
    { value: formatEta(p.stats.medianResponseMinutes) ?? "—", label: "ortalama yanıt", sub: undefined },
    { value: formatRate(p.stats.responseRate), label: "yanıt oranı", sub: "son 30 gün" },
    { value: p.stats.localScore?.toString() ?? "—", label: "Local Score", sub: undefined },
  ];
  if (size === "l") return <BigStats items={items} />;
  return (
    <dl className="grid grid-cols-3 border-y border-line">
      {items.map((i, idx) => (
        <div key={i.label} className={cn("flex flex-col py-3", idx > 0 && "border-l border-line pl-3")}>
          <dd className="tabular text-h3 font-bold tracking-title">{i.value}</dd>
          <dt className="text-caption text-gray">{i.label}</dt>
        </div>
      ))}
    </dl>
  );
}

/** Profil sayfasındaki istatistik listesi: solda etiket, sağda rakam. Lokal ve turist profili ortak kullanır. */
export function BigStats({ items }: { items: { value: string; label: string; sub?: string | undefined }[] }) {
  return (
    <dl className="flex flex-col border-t border-ink">
      {items.map((i) => (
        <div key={i.label} className="flex items-end justify-between gap-4 border-b border-line py-3.5">
          <dt className="flex flex-col text-ui text-ink-2 lg:text-body">
            <span className="first-letter:uppercase">{i.label}</span>
            {i.sub && <span className="text-meta text-gray">{i.sub}</span>}
          </dt>
          <dd className="tabular text-num-m font-bold tracking-heading lg:text-num-l">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** compact: soru detayının yan sütunu / alttan panel. */
export function LocalProfileCompact({ p }: { p: LocalProfile }) {
  return (
    <section className="overflow-hidden rounded-panel-l border border-line" style={personStyle(p.color)}>
      {/* Kişi rengi şerit; avatar ve isim şeride binmez. */}
      <div className="h-3 bg-person" />
      <div className="flex flex-col gap-4 px-5 pb-5 pt-4">
        <div className="flex items-center gap-3">
          <Avatar name={p.name} color={p.color} src={p.avatarUrl} size={56} />
          <div className="flex flex-col">
            <span className="inline-flex items-center gap-1.5 text-body-l font-bold">
              {p.name} {p.verified && <VerifiedSeal />}
            </span>
            <span className="text-meta text-gray">{place(p)} · Seviye {p.progress.level}</span>
          </div>
        </div>
        <LocalStatsRow p={p} />
        <div className="flex flex-wrap gap-1.5">
          {p.topics.map((t) => (
            <Tag key={t}>{TOPIC_LABELS[t]}</Tag>
          ))}
        </div>
        <Link href={`/profil/${p.id}`} className="-my-2.5 inline-flex min-h-11 items-center self-start text-small font-bold underline underline-offset-4">
          Profilin tamamını gör
        </Link>
      </div>
    </section>
  );
}

/**
 * full: profil sayfası. İletişim bilgisi YOK.
 * `own`: kendi profiline bakıyorsun; metinler 2. şahısla ("Cevapladığın konular"), başkasınınki 3. şahısla.
 */
export function LocalProfileFull({ p, actions, own = false }: { p: LocalProfile; actions?: ReactNode; own?: boolean }) {
  return (
    <main id="icerik" tabIndex={-1} className="focus:outline-none" style={personStyle(p.color)}>
      <div className="h-[140px] bg-person lg:h-[160px]" />
      {/* Masaüstü: solda kimlik + istatistik + konular, sağda son cevaplar (referans: 6-profil-masaustu). */}
      <div className="mx-auto flex w-full max-w-[1248px] flex-wrap items-start gap-x-14 gap-y-8 px-4 pb-28 lg:px-6 lg:pb-16">
        <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-7">
          <div className="-mt-14 flex flex-col gap-2.5 lg:-mt-[60px]">
            <Avatar name={p.name} color={p.color} src={p.avatarUrl} size={112} ring className="lg:h-[120px] lg:w-[120px]" />
            <h1 className="mt-2 text-name-m font-extrabold tracking-heading lg:text-display lg:tracking-display">{p.name}</h1>
            <div className="flex flex-wrap items-center gap-3 text-body text-ink-2 lg:text-body-l">
              {place(p)}
              {p.verified && (
                <span className="rounded-full border border-ink px-3 py-1">
                  <VerifiedBadge className="text-meta font-bold text-ink lg:text-small" />
                </span>
              )}
            </div>
            {actions}
          </div>
          <LocalStatsRow p={p} size="l" />
          <LocalProgressCard progress={p.progress} own={own} />
          <section className="flex flex-col gap-2.5">
            <h2 className="text-lead font-bold lg:text-body-l">{own ? "Cevapladığın konular" : "Cevapladığı konular"}</h2>
            <div className="flex flex-wrap gap-1.5">
              {p.topics.map((t) => (
                <span key={t} className="rounded-control bg-mist px-3 py-1.5 text-small font-medium">
                  {TOPIC_LABELS[t]}
                </span>
              ))}
            </div>
          </section>
          <ContactNote own={own} className="hidden lg:flex" />
        </div>
        <section className="flex min-w-0 flex-[999_1_520px] flex-col lg:pt-8">
          <h2 className="text-lead font-bold lg:border-b lg:border-ink lg:pb-2.5 lg:text-h3">{own ? "Son cevapların" : "Son cevapları"}</h2>
          {p.recentAnswers.length === 0 && (
            <p className="pt-3 text-small text-gray">{own ? "Henüz arşivlenmiş cevabın yok." : "Henüz arşivlenmiş cevabı yok."}</p>
          )}
          <div className="divide-y divide-line border-b border-line">
            {p.recentAnswers.map((a) => (
              <ArchiveItem key={a.answer.id} item={a} showTopic={false} showLocal={false} size="profile" />
            ))}
          </div>
          <div className="mt-8">
            <ItinerarySection scope={{ localId: p.id }} canManage={own} />
          </div>
          <ContactNote own={own} className="mt-6 lg:hidden" />
        </section>
      </div>
    </main>
  );
}

export function ContactNote({ className, own = false }: { className?: string; own?: boolean }) {
  return (
    <p className={cn("flex items-start gap-3 rounded-panel bg-mist p-4 text-small", className)}>
      <LockIcon className="mt-0.5 shrink-0" />
      <span>
        <b>İletişim sadece site içinden.</b> {own ? "Telefonun ve iletişim bilgilerin paylaşılmaz." : "Telefon ve iletişim bilgileri paylaşılmaz."}
      </span>
    </p>
  );
}
