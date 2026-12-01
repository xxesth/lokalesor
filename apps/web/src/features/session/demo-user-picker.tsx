"use client";
import type { User } from "@lokale/contracts";
import { TOPIC_LABELS, cityName, districtName, locativeSuffix } from "@lokale/domain";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getAuth, isHttpMode } from "@/data";
import { qk } from "@/data/query-keys";
import { Avatar } from "@/components/ui/avatar";
import { Tag } from "@/components/ui/chip";
import { ErrorNote, Loading } from "@/components/ui/misc";
import { VerifiedSeal } from "@/components/ui/verified";
import { useSession } from "./session-provider";

/** Pilot şehir İstanbul: İstanbullular lokal, diğerleri turist olarak gelir. */
const isLocal = (u: User) => u.homeCity === "istanbul";

function describe(u: User): string {
  if (isLocal(u)) return [cityName(u.homeCity), districtName(u.homeDistrict)].filter(Boolean).join(" · ");
  const city = cityName(u.homeCity);
  return `${city}${locativeSuffix(city)}n · şu an İstanbul${locativeSuffix("İstanbul")}`;
}

export function DemoUserPicker() {
  const { session, role, loading, loadError, refresh } = useSession();
  const router = useRouter();
  const retry = useMutation({ mutationFn: refresh });
  useEffect(() => {
    if (isHttpMode && session) router.replace(role === "local" ? "/lokal/gelen-kutusu" : "/ana-sayfa");
  }, [router, role, session]);

  if (isHttpMode) {
    if (loading || retry.isPending) return <main id="icerik"><Loading label="Oturumun kontrol ediliyor…" /></main>;
    if (loadError) {
      return (
        <main id="icerik" className="mx-auto w-full max-w-xl px-4 py-10">
          <ErrorNote error={loadError} onRetry={() => retry.mutate()} />
        </main>
      );
    }
    if (session) return <main id="icerik"><Loading /></main>;
  }

  return <DemoUserList />;
}

function DemoUserList() {
  const { signIn } = useSession();
  const router = useRouter();
  const users = useQuery({ queryKey: qk.demoUsers(), queryFn: () => getAuth().listDemoUsers() });
  const selectUser = useMutation({
    async mutationFn(u: User) {
      const s = await signIn(u.id);
      if (!isHttpMode) router.push(s.user.homeCity === s.currentCity ? "/lokal/gelen-kutusu" : "/ana-sayfa");
    },
  });

  return (
    <main id="icerik" tabIndex={-1} className="mx-auto flex w-full max-w-[1248px] flex-col gap-8 px-4 py-10 focus:outline-none lg:flex-row lg:items-start lg:gap-14 lg:px-6 lg:py-16">
      <div className="flex flex-col gap-5 lg:w-[340px] lg:shrink-0">
        <h1 className="text-question-l leading-8.5 font-extrabold tracking-heading lg:text-display lg:leading-13.5 lg:tracking-display">
          Kim olarak devam etmek istersin?
        </h1>
        {isHttpMode ? (
          <p className="text-ui text-ink-2 lg:text-lead lg:leading-6.5">Soru sormak veya cevap vermek için bir demo hesabı seç.</p>
        ) : (
          <>
            <p className="text-ui text-ink-2 lg:text-lead lg:leading-6.5">Bir kişi seç, uygulamayı onun gözünden dene. Turistler soru sorar, lokaller cevaplar.</p>
            <p className="rounded-panel bg-mist p-4 text-meta leading-4.75 text-ink-2 lg:text-small lg:leading-5.25">
              <b className="text-ink">Demo modu.</b> İki pencerede farklı kullanıcı seçebilirsin. Birinde Efe Genç olarak sor, ötekinde Mert Özçelik olarak cevapla.
            </p>
          </>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <ErrorNote error={selectUser.error} />
        <ErrorNote error={users.error} onRetry={() => void users.refetch()} />
        {users.isLoading && <Loading />}
        <ul className="grid content-start gap-3 sm:grid-cols-2">
          {users.data?.map((u) => (
            <li key={u.id}>
              <button
                type="button"
                disabled={selectUser.isPending}
                onClick={() => selectUser.mutate(u)}
                className="flex h-full w-full items-start gap-4 rounded-card border border-line bg-paper p-4 text-left transition-colors hover:border-ink disabled:opacity-50"
              >
                <Avatar name={u.name} color={u.color} src={u.avatarUrl} size={56} />
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="flex items-start justify-between gap-2">
                    <span className="text-lead font-bold leading-6 lg:text-lead-l">
                      {u.name}
                      {u.verified && (
                        <span className="ml-1.5 inline-block align-middle">
                          <VerifiedSeal />
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 pt-1 text-caption font-semibold text-gray">{isLocal(u) ? "Lokal" : "Turist"}</span>
                  </span>
                  <span className="text-small text-ink-2">{describe(u)}</span>
                  <span className="flex flex-wrap gap-1">
                    {u.interests.map((t) => (
                      <Tag key={t}>{TOPIC_LABELS[t]}</Tag>
                    ))}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
