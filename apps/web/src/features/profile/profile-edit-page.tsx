"use client";
import { AVATAR_MAX_BYTES, AVATAR_MIME_TYPES, PERSON_COLORS, RepoError, settingsPatch, type PersonColor } from "@lokale/contracts";
import { PERSON_COLOR_LABELS } from "@lokale/domain";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ErrorNote, FieldLabel, Input } from "@/components/ui/misc";
import { FlowHeader } from "@/components/layout/flow-header";
import { Page } from "@/components/layout/two-column";
import { getRepository } from "@/data";
import { cn } from "@/lib/cn";
import { personStyle } from "@/lib/person-color";
import { useMe, useSession } from "@/features/session";
import { AppHeader } from "@/features/shell";

const nameShape = settingsPatch.shape.name.unwrap();
const NAME_MIN = nameShape.minLength ?? 2;
const NAME_MAX = nameShape.maxLength ?? 60;

/** Profil düzenleme: ad, kişi rengi, fotoğraf (ADR-033, ADR-034). Tasarımı yok, stil rehberine göre. */
export function ProfileEditPage() {
  const { user } = useMe();
  const { refresh } = useSession();
  const qc = useQueryClient();
  const router = useRouter();
  const [name, setName] = useState(user.name);
  const [color, setColor] = useState<PersonColor>(user.color);
  const fileRef = useRef<HTMLInputElement>(null);

  const trimmed = name.trim();
  const nameError = trimmed.length < NAME_MIN ? `Adın en az ${NAME_MIN} harf olmalı.` : null;
  const changed = trimmed !== user.name || color !== user.color;
  const afterWrite = async () => {
    await refresh();
    await qc.invalidateQueries();
  };

  const save = useMutation({
    mutationFn: () =>
      getRepository().updateSettings({
        ...(trimmed !== user.name ? { name: trimmed } : {}),
        ...(color !== user.color ? { color } : {}),
      }),
    onSuccess: async () => {
      await afterWrite();
      // "Kaydedildi." kısa bir an görünsün, sonra profile dön (Ayarlar ile aynı).
      setTimeout(() => router.push(`/profil/${user.id}`), 300);
    },
  });
  const upload = useMutation({
    mutationFn: async (file: File) => {
      // Sunucu da denetler; burada erken ve Türkçe söyleyelim.
      if (!(AVATAR_MIME_TYPES as readonly string[]).includes(file.type)) throw new RepoError("VALIDATION", "Sadece JPEG, PNG ya da WebP yükleyebilirsin.");
      if (file.size > AVATAR_MAX_BYTES) throw new RepoError("VALIDATION", "Fotoğraf en çok 1 MB olabilir.");
      return getRepository().uploadAvatar(file);
    },
    onSuccess: afterWrite,
  });
  const remove = useMutation({ mutationFn: () => getRepository().removeAvatar(), onSuccess: afterWrite });
  const photoBusy = upload.isPending || remove.isPending;

  return (
    <>
      <AppHeader hideOnMobile />
      <FlowHeader backHref={`/profil/${user.id}`} title="Profili düzenle" />
      <Page className="flex max-w-[640px] flex-col gap-8">
        <h1 className="sr-only lg:not-sr-only text-h1-d font-extrabold tracking-display">Profili düzenle</h1>

        <section aria-labelledby="photo-title" className="flex flex-col gap-3">
          <h2 id="photo-title" className="text-ui font-bold">
            Fotoğraf
          </h2>
          <div className="flex items-center gap-5">
            <Avatar name={trimmed || user.name} color={color} src={user.avatarUrl} size={88} />
            <div className="flex flex-col items-start gap-1">
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="md" disabled={photoBusy} onClick={() => fileRef.current?.click()}>
                  {user.avatarUrl ? "Fotoğrafı değiştir" : "Fotoğraf yükle"}
                </Button>
                {user.avatarUrl && (
                  <Button variant="text" disabled={photoBusy} onClick={() => remove.mutate()}>
                    Kaldır
                  </Button>
                )}
              </div>
              <p className="text-meta text-gray">JPEG, PNG ya da WebP, en çok 1 MB. İsteğe bağlı; yoksa baş harflerin görünür.</p>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept={AVATAR_MIME_TYPES.join(",")}
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) upload.mutate(file);
              }}
            />
          </div>
          <p role="status" className="text-small text-ink-2 empty:hidden">
            {upload.isPending ? "Fotoğraf yükleniyor…" : upload.isSuccess ? "Fotoğrafın güncellendi." : remove.isSuccess ? "Fotoğrafın kaldırıldı." : ""}
          </p>
          <ErrorNote error={upload.error ?? remove.error} />
        </section>

        <section className="flex flex-col gap-2">
          <FieldLabel htmlFor="profile-name" hint="Eski mesajlarda önceki adın kalır">
            Adın
          </FieldLabel>
          <Input
            id="profile-name"
            autoComplete="name"
            maxLength={NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? "profile-name-error" : undefined}
          />
          {nameError && (
            <p id="profile-name-error" className="text-small font-semibold text-ink">
              {nameError}
            </p>
          )}
        </section>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 flex w-full items-baseline justify-between gap-3 text-ui font-bold">
            Kişi rengin <span className="text-meta font-normal text-gray">Avatarında ve profil bandında</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {PERSON_COLORS.map((c) => (
              <label
                key={c}
                style={personStyle(c)}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control border py-2 pl-2.5 pr-3.5 text-ui has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink",
                  color === c ? "border-ink font-bold" : "border-line-strong font-medium hover:border-ink",
                )}
              >
                <input type="radio" name="person-color" value={c} checked={color === c} onChange={() => setColor(c)} className="sr-only" />
                <span aria-hidden className="h-6 w-6 rounded-full bg-person" />
                {PERSON_COLOR_LABELS[c]}
              </label>
            ))}
          </div>
        </fieldset>

        <ErrorNote error={save.error} />
        <p role="status" className="text-small text-ink-2 empty:hidden">
          {save.isSuccess && !changed ? "Kaydedildi." : ""}
        </p>
        <div>
          <Button disabled={!changed || !!nameError || save.isPending} onClick={() => save.mutate()}>
            Kaydet
          </Button>
        </div>
      </Page>
    </>
  );
}
