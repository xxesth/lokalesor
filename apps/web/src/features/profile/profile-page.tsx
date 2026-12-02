"use client";
import type { Id } from "@lokale/contracts";
import { useRouter } from "next/navigation";
import { BackIcon } from "@/components/ui/icons";
import { ButtonLink } from "@/components/ui/button";
import { ErrorNote, Loading } from "@/components/ui/misc";
import { useSession } from "@/features/session";
import { AppHeader } from "@/features/shell";
import { useLocalProfile } from "./hooks";
import { LocalProfileFull } from "./local-profile-card";
import { TouristProfile } from "./tourist-profile";

export function ProfilePage({ id }: { id: Id }) {
  const router = useRouter();
  const { session, role } = useSession();
  const own = session?.user.id === id;
  // Turist modunda kendi profiline bakan, lokal istatistiklerini değil kendi sorularını görür.
  const touristSelf = own && role === "tourist";
  const profile = useLocalProfile(touristSelf ? null : id);
  return (
    <>
      <AppHeader hideOnMobile />
      <div className="relative">
        {/* Kendi profilin alt sekme çubuğundaki bir sekme; geri tuşu sadece başkasının profilinde. */}
        {!own && (
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Geri"
            className="absolute left-2 top-2 z-10 inline-flex h-11 w-11 items-center justify-center lg:hidden"
          >
            <BackIcon />
          </button>
        )}
        {touristSelf && (
          <TouristProfile
            actions={
              <nav aria-label="Profil işlemleri" className="flex flex-wrap gap-2 pt-1">
                <ButtonLink href="/profil/duzenle" variant="secondary" size="md">
                  Profili düzenle
                </ButtonLink>
                <ButtonLink href="/ayarlar" variant="secondary" size="md">
                  Ayarlar
                </ButtonLink>
                <ButtonLink href="/sorularim" variant="secondary" size="md">
                  Sorularım
                </ButtonLink>
              </nav>
            }
          />
        )}
        {profile.isLoading && <Loading />}
        <ErrorNote error={profile.error} onRetry={() => void profile.refetch()} />
        {profile.data && (
          <LocalProfileFull
            p={profile.data}
            own={own}
            actions={
              own && (
                <nav aria-label="Profil işlemleri" className="flex flex-wrap gap-2 pt-1">
                  <ButtonLink href="/profil/duzenle" variant="secondary" size="md">
                    Profili düzenle
                  </ButtonLink>
                  <ButtonLink href="/ayarlar" variant="secondary" size="md">
                    Ayarlar
                  </ButtonLink>
                  <ButtonLink href="/lokal/arsiv" variant="secondary" size="md">
                    Soru arşivim
                  </ButtonLink>
                </nav>
              )
            }
          />
        )}
      </div>
    </>
  );
}
